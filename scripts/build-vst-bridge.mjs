// Builds native/vst-bridge into build/nova-vst.exe (Windows only). Nothing is installed system-wide.
//   node scripts/build-vst-bridge.mjs [--tools D:/tools] [--fetch]
// The tools folder holds llvm-mingw and the VST3 SDK, both at the versions pinned below; --fetch downloads
// whatever is missing. NOVA_VST_TOOLS works like --tools.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { access, mkdir, readFile, readdir, stat } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const COMPILER = {
  name: 'llvm-mingw-20261215-ucrt-x86_64',
  url: 'https://github.com/mstorsjo/llvm-mingw/releases/download/20261215/llvm-mingw-20261215-ucrt-x86_64.zip',
  sha256: '3a8a99a53ba23f48e8f9c41214e3170a97aeb1b0b7d9dd2eb4e2c514669a2797',
};
// VST 3 SDK 3.8.1 (MIT license, also in the submodules it uses).
const SDK = { url: 'https://github.com/steinbergmedia/vst3sdk.git', tag: 'v3.8.1_build_84', commit: '3cdf9ca5d1f5b1b21e0a86832aa4abe55607bd96', parts: ['base', 'pluginterfaces', 'public.sdk'] };
const SDK_SOURCES = [
  ...['conststringtable', 'coreiids', 'funknown', 'ustring'].map((x) => `pluginterfaces/base/${x}.cpp`),
  ...['fdebug', 'fobject', 'fstreamer', 'fstring', 'fbuffer', 'updatehandler', 'baseiids'].map((x) => `base/source/${x}.cpp`), 'base/thread/source/flock.cpp',
  ...['commoniids', 'commonstringconvert', 'memorystream', 'threadchecker_win32'].map((x) => `public.sdk/source/common/${x}.cpp`),
  ...['connectionproxy', 'eventlist', 'hostclasses', 'module', 'module_win32', 'parameterchanges', 'pluginterfacesupport', 'processdata'].map((x) => `public.sdk/source/vst/hosting/${x}.cpp`),
  ...['vstinitiids', 'vstpresetfile', 'utility/stringconvert'].map((x) => `public.sdk/source/vst/${x}.cpp`),
];

const root = resolve(fileURLToPath(new URL('../native/vst-bridge', import.meta.url)));
const option = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const tools = resolve(option('--tools') ?? process.env.NOVA_VST_TOOLS ?? join(root, 'tools'));
const fetching = process.argv.includes('--fetch');
const exists = (p) => access(p).then(() => true, () => false);
const run = (file, args, options = {}) => {
  const r = spawnSync(file, args, { stdio: 'inherit', windowsHide: true, ...options });
  if (r.status !== 0) throw new Error(`${basename(file)} ended with code ${r.status}`);
};

async function compiler() {
  const bin = join(tools, 'llvm-mingw', COMPILER.name, 'bin');
  if (await exists(join(bin, 'clang++.exe'))) return bin;
  if (!fetching) throw new Error(`The compiler is not in ${bin}. Run again with --fetch to download it (191 MB).`);
  const zip = join(tools, `${COMPILER.name}.zip`);
  await mkdir(join(tools, 'llvm-mingw'), { recursive: true });
  console.log('Downloading the compiler…');
  await pipeline(Readable.fromWeb((await fetch(COMPILER.url)).body), createWriteStream(zip));
  if (createHash('sha256').update(await readFile(zip)).digest('hex') !== COMPILER.sha256) throw new Error('The compiler download does not match its published hash.');
  run(join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', zip, '-C', join(tools, 'llvm-mingw')]);
  return bin;
}

async function sdk() {
  const dir = join(tools, 'vst3sdk');
  if (!await exists(join(dir, 'public.sdk', 'source'))) {
    if (!fetching) throw new Error(`The VST3 SDK is not in ${dir}. Run again with --fetch to download it.`);
    run('git', ['clone', '--depth', '1', '--branch', SDK.tag, SDK.url, dir]);
    run('git', ['-C', dir, 'submodule', 'update', '--init', '--depth', '1', ...SDK.parts]);
  }
  const head = spawnSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  if (head !== SDK.commit) throw new Error(`The VST3 SDK is at ${head || 'an unknown commit'}; this helper is built with ${SDK.commit}.`);
  return dir;
}

if (process.platform !== 'win32') {
  console.error('The VST3 helper only exists for Windows.');
  process.exit(1);
}
const bin = await compiler();
const sources = await sdk();
const out = join(root, 'build');
const objects = join(out, 'obj');
await mkdir(objects, { recursive: true });
const flags = ['--target=x86_64-w64-mingw32', '-std=c++20', '-O2', '-DNDEBUG', '-DRELEASE=1', '-DUNICODE', '-D_UNICODE', '-DNOMINMAX', '-D_WIN32_WINNT=0x0A00', '-ffp-contract=off', '-isystem', sources, `-I${root}`];
const own = (await readdir(root)).filter((f) => f.endsWith('.cpp')).map((f) => join(root, f));
const headers = Math.max(...await Promise.all((await readdir(root)).filter((f) => f.endsWith('.h')).map(async (f) => (await stat(join(root, f))).mtimeMs)));
const jobs = [];
for (const file of [...own, ...SDK_SOURCES.map((f) => join(sources, f))]) {
  const mine = own.includes(file);
  const object = join(objects, `${mine ? 'nova' : 'sdk'}-${file.slice((mine ? root : sources).length + 1).replace(/[\\/]/g, '-')}.o`);
  const made = await stat(object).then((s) => s.mtimeMs, () => 0);
  jobs.push({ object, needed: (await stat(file)).mtimeMs > made || (mine && headers > made), args: [...flags, ...(mine ? ['-Wall', '-Wno-unknown-pragmas', '-Wno-pragma-pack'] : ['-w']), '-c', file, '-o', object] });
}
const waiting = jobs.filter((j) => j.needed);
let failed = false;
await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 2)) }, async () => {
  while (waiting.length && !failed) {
    const job = waiting.shift();
    const code = await new Promise((done) => spawn(join(bin, 'clang++.exe'), job.args, { stdio: 'inherit', windowsHide: true }).on('close', done));
    if (code !== 0) failed = true;
  }
}));
if (failed) process.exit(1);
const exe = join(out, 'nova-vst.exe');
run(join(bin, 'clang++.exe'), ['--target=x86_64-w64-mingw32', '-municode', '-static', '-s', ...jobs.map((j) => j.object), '-o', exe, '-lole32', '-loleaut32', '-luuid', '-luser32', '-lgdi32', '-lshell32', '-lpsapi', '-lwinmm', '-lwindowscodecs', '-ldwmapi']);
console.log(`Ready: ${exe}`);
