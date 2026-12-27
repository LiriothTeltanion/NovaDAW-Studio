// Finds the VST3 plugins installed on this computer and checks, one process each, which of them really work.
//   node scripts/vst-scan.mjs [--again] [name]   prints the table
import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIST_TIME = 60_000;
const PROBE_TIME = 150_000; // the first start after a restart of Windows can take half a minute
const TOGETHER = 3;
const CACHE_VERSION = 2;

export const HELPER = 'native/vst-bridge/build/nova-vst.exe';
/** Folders the VST3 standard reserves on Windows. */
export const systemFolders = (env = process.env) => [
  env.CommonProgramFiles && join(env.CommonProgramFiles, 'VST3'),
  env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs', 'Common', 'VST3'),
].filter(Boolean);

/** Run the helper once and collect its JSON lines. Never through a shell. */
export function runHelper(helper, args, { time, input = null, onLine = null, job = null } = {}) {
  const [file, ...first] = [helper].flat();
  return new Promise((done) => {
    const child = spawn(file, [...first, ...args], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    if (job) job.child = child;
    const lines = [];
    let rest = '';
    let err = '';
    let late = false;
    const timer = time ? setTimeout(() => { late = true; child.kill(); }, time) : null;
    const take = (text) => {
      let value;
      try { value = JSON.parse(text); } catch { return; } // some plugins print their own notes
      if (value && typeof value === 'object') { lines.push(value); onLine?.(value); }
    };
    child.stdout.setEncoding('utf8').on('data', (d) => {
      const parts = (rest + d).split('\n');
      rest = parts.pop().slice(-1e6);
      parts.forEach(take);
    });
    child.stderr.setEncoding('utf8').on('data', (d) => { err = (err + d).slice(-2000); });
    child.stdin.on('error', () => {});
    child.stdin.end(input ?? '');
    child.on('error', (e) => { clearTimeout(timer); done({ code: -1, lines, late, error: e.message }); });
    child.on('close', (code) => { clearTimeout(timer); if (rest) take(rest); done({ code, lines, late, error: err.trim() }); });
  });
}

/** Every .vst3 below the folder: single files and bundles, also inside vendor folders. */
export async function findModules(folders) {
  const out = [];
  const walk = async (dir, depth) => {
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const e of entries) {
      const path = join(dir, e.name);
      if (/\.vst3$/i.test(e.name)) out.push(path);
      else if (e.isDirectory() && depth < 4) await walk(path, depth + 1);
    }
  };
  for (const f of folders) await walk(f, 0);
  return out.sort((a, b) => a.localeCompare(b));
}

const stamp = async (path) => { const s = await stat(path); return `${Math.round(s.mtimeMs)}-${s.size}`; };
const words = (v, n = 80) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** What the trial says, in one word the interface can explain. */
export function verdict(kind, probe) {
  if (!probe || probe.type !== 'probe') return 'error';
  if (probe.windows?.length) return 'setup'; // it asked for something before anybody opened it
  if (probe.peak > 1e-4) return 'ready';
  return kind === 'instrument' ? 'empty' : 'silent';
}

async function check(helper, path) {
  let listed;
  for (let i = 0; i < 2; i++) { // a plugin can fail the first time it runs after an update
    listed = await runHelper(helper, ['scan', path], { time: LIST_TIME });
    if (listed.lines.some((l) => l.type === 'done')) break;
  }
  const classes = listed.lines.filter((l) => l.type === 'class' && /^[0-9A-F]{32}$/i.test(l.id));
  if (!classes.length) {
    const said = listed.lines.find((l) => l.type === 'error')?.error;
    return [{ id: null, name: basename(path).replace(/\.vst3$/i, ''), vendor: '', version: '', kind: 'unknown', categories: [], status: listed.late ? 'timeout' : said ? 'error' : 'crash', detail: words(said ?? listed.error, 200) }];
  }
  const out = [];
  for (const c of classes) {
    let r;
    for (let i = 0; i < 2; i++) {
      r = await runHelper(helper, ['scan', path, c.id], { time: PROBE_TIME });
      const said = r.lines.find((l) => l.type === 'probe' || l.type === 'error');
      if (said && verdict(c.kind, said) !== 'empty') break; // some instruments load their first sound late
    }
    const probe = r.lines.find((l) => l.type === 'probe') ?? r.lines.find((l) => l.type === 'error');
    out.push({
      id: c.id.toUpperCase(), name: words(c.name), vendor: words(c.vendor), version: words(c.version, 40), kind: c.kind === 'instrument' ? 'instrument' : 'effect',
      categories: (Array.isArray(c.categories) ? c.categories : []).map((x) => words(x, 30)).slice(0, 8),
      status: probe ? verdict(c.kind, probe) : r.late ? 'timeout' : 'crash',
      detail: words(probe?.windows?.join(' · ') || probe?.error || (probe ? '' : r.error), 200),
      ...(probe?.type === 'probe' ? { peak: probe.peak, load: probe.load, settle: probe.settle, latency: probe.latency, state: probe.state, wheel: probe.wheel === true, expression: probe.expression ?? [], programs: (probe.programs ?? []).map((x) => words(x)) } : {}),
    });
  }
  return out;
}

/** Scan with a cache: only new or changed files are opened again. `onStep({ done, total, name })` reports progress. */
export async function scanPlugins({ helper, folders, cacheFile, again = false, only = null, onStep = null }) {
  let cache = {};
  try {
    const saved = JSON.parse(await readFile(cacheFile, 'utf8'));
    if (saved.version === CACHE_VERSION) cache = saved.modules;
  } catch { /* first time */ }
  const paths = await findModules(folders);
  const modules = {};
  const wanted = [];
  for (const path of paths) {
    const mark = await stamp(path).catch(() => null);
    if (!mark) continue;
    const old = cache[path];
    const chosen = !only || basename(path).toLowerCase().includes(only.toLowerCase());
    if (old?.mark === mark && !(again && chosen)) modules[path] = old;
    else if (chosen) wanted.push({ path, mark });
    else if (old) modules[path] = old;
  }
  let done = 0;
  const queue = [...wanted];
  await Promise.all(Array.from({ length: TOGETHER }, async () => {
    while (queue.length) {
      const { path, mark } = queue.shift();
      onStep?.({ done, total: wanted.length, name: basename(path).replace(/\.vst3$/i, '') });
      modules[path] = { mark, classes: await check(helper, path) };
      done += 1;
    }
  }));
  if (wanted.length || Object.keys(cache).length !== Object.keys(modules).length) {
    await mkdir(resolve(cacheFile, '..'), { recursive: true });
    await writeFile(`${cacheFile}.tmp`, JSON.stringify({ version: CACHE_VERSION, modules }, null, 1));
    await rename(`${cacheFile}.tmp`, cacheFile);
  }
  const seen = new Set();
  const plugins = [];
  for (const path of paths) for (const c of modules[path]?.classes ?? []) {
    if (c.id && seen.has(c.id)) continue;
    if (c.id) seen.add(c.id);
    plugins.push({ ...c, path });
  }
  return plugins;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
  const args = process.argv.slice(2);
  const plugins = await scanPlugins({
    helper: join(root, HELPER), folders: systemFolders(), cacheFile: join(root, 'data', 'vst', 'plugins.json'),
    again: args.includes('--again'), only: args.find((a) => !a.startsWith('--')) ?? null,
    onStep: ({ done, total, name }) => console.log(`${done + 1}/${total} ${name}`),
  });
  console.table(plugins.map((p) => ({ plugin: p.name, vendor: p.vendor, version: p.version, kind: p.kind, status: p.status, peak: p.peak, load: p.load, settle: p.settle, latency: p.latency, detail: p.detail.slice(0, 60) })));
}
