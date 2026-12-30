// Compiles the little program that plays an instrument without a host, one per plugin. See native/nova-vst/probe.cpp.
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const NATIVE = join(fileURLToPath(new URL('..', import.meta.url)), 'native', 'nova-vst');
const { NOVA_LLVM: LLVM } = process.env;
if (!LLVM) { console.error('Set NOVA_LLVM to the folder of llvm-mingw.'); process.exit(1); }
const ENGINES = { synth: ['synth', 'waves', 'operators'], drums: ['drums'], sampler: ['sampler'], amp: ['amp'], space: ['space'] };
await Promise.all(Object.entries(ENGINES).map(([id, files]) => run(join(LLVM, 'bin', 'clang++.exe'), ['--target=x86_64-w64-mingw32', '-std=c++20', '-O2', '-DNDEBUG', '-DUNICODE', '-D_UNICODE', '-municode', '-Wall', '-Wextra', ...['probe', 'nova', ...files].map((f) => join(NATIVE, `${f}.cpp`)), '-o', join(NATIVE, 'build', `probe-${id}.exe`), '-static', '-lole32'], { maxBuffer: 1e8 })
  .then(({ stderr }) => console.log(id, stderr.split('\n').filter((l) => /warning|error/.test(l)).slice(0, 5).join('\n') || 'ok'), (e) => console.log(id, String(e.stderr).split('\n').filter((l) => /error/.test(l)).slice(0, 8).join('\n')))));
