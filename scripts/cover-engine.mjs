// Pictures for covers from an image model on this computer, for the local server only. One order at a time; it waits
// for the graphics card and never takes it from anybody. Paths live in nova-engines.json, out of Git:
//   { "gpuLock": "…", "cover": { "python": "…/python.exe", "script": "…/generate.py", "model": "FLUX.2 klein 4B" } }
// The script receives --job-file with { jobs: [{ id, prompt, output, width, height, seed }] } and writes a PNG.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { imagePrompt } from '../js/cover/prompt.js';
import { normalizeTraits } from '../js/cover/shape.js';

const isFile = (p) => (p ? stat(p).then((i) => i.isFile(), () => false) : false);
const json = (res, code, value) => res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(value));
async function body(req, limit = 100_000) {
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(new Error('Es demasiado grande'), { status: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

/** Creates the lock file, or waits until nobody has it. Another job's lock is never touched. */
async function takeTurn(lock, { signal, wait, note }) {
  const token = `nova-daw-cover pid=${process.pid} job=${randomUUID()}`;
  for (;;) {
    signal.throwIfAborted();
    try { await writeFile(lock, token, { flag: 'wx' }); return token; } catch (err) { if (err.code !== 'EEXIST') throw err; }
    note('La tarjeta gráfica está ocupada con otro trabajo. Espero turno.');
    await wait();
  }
}

function generator(python, script, file, signal) {
  return new Promise((done, fail) => {
    const child = spawn(python, ['-I', script, '--job-file', file], { windowsHide: true, signal, stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    const add = (d) => { log = (log + d).slice(-4000); };
    child.stdout.on('data', add); child.stderr.on('data', add);
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? done() : fail(Object.assign(new Error('El generador de imágenes falló.'), { log }))));
  });
}
const explain = (e) => {
  const t = `${e?.message ?? e} ${e?.log ?? ''}`;
  if (e?.name === 'AbortError') return 'Cancelado.';
  if (/out of memory|CUDA out/i.test(t)) return 'La tarjeta gráfica se quedó sin memoria. Cierra lo que la use y vuelve a probar.';
  return String(e?.message ?? 'No se pudo dibujar').split('\n')[0].slice(0, 200);
};

export function coverEngine(root, { run = generator, pause = 5000 } = {}) {
  const home = join(root, 'data', 'caratulas');
  const jobs = new Map();
  let last = null;
  let line = Promise.resolve();

  async function config() {
    let c = {};
    try { c = JSON.parse(await readFile(join(root, 'nova-engines.json'), 'utf8')); } catch { /* not set up */ }
    const at = (p) => (p ? (isAbsolute(p) ? p : resolve(root, p)) : null);
    return { python: at(c.cover?.python), script: at(c.cover?.script), model: String(c.cover?.model ?? 'un modelo de imagen').slice(0, 60), size: [512, 768, 1024].includes(c.cover?.size) ? c.cover.size : 1024, lock: at(process.env.NOVA_GPU_LOCK || c.gpuLock || c.stems?.gpuLock) ?? join(home, 'tarjeta.lock') };
  }
  async function make(job, c) {
    const note = (message) => { job.message = message; };
    await mkdir(home, { recursive: true });
    const { signal } = job.stop;
    const token = await takeTurn(c.lock, { signal, note, wait: () => new Promise((done) => setTimeout(done, pause)) });
    try {
      note('Dibujando la imagen…');
      job.state = 'running';
      const output = join(home, `${job.id}.png`);
      const file = join(home, `${job.id}.json`);
      await writeFile(file, JSON.stringify({ jobs: [{ id: job.id, prompt: job.prompt, output, width: c.size, height: c.size, seed: job.seed }] }));
      await run(c.python, c.script, file, signal);
      if (!await isFile(output)) throw new Error('El generador no devolvió ninguna imagen.');
      Object.assign(job, { state: 'done', message: 'Imagen lista.', output });
    } finally {
      if (await readFile(c.lock, 'utf8').catch(() => null) === token) await unlink(c.lock);
    }
  }
  const shown = (j) => j && { id: j.id, state: j.state, message: j.message, error: j.error ?? null };

  return {
    async get(req, res, url) {
      const what = url.pathname.slice('/__cover/'.length);
      const c = await config();
      if (what === 'status') return json(res, 200, { ready: await isFile(c.python) && await isFile(c.script), model: c.model });
      if (what === 'job') return json(res, 200, { job: shown(jobs.get(url.searchParams.get('id')) ?? last) });
      if (what === 'file') {
        const j = jobs.get(url.searchParams.get('id') ?? '');
        if (j?.state !== 'done') return json(res, 404, { error: 'Esa imagen ya no está.' });
        return res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' }).end(await readFile(j.output));
      }
      return json(res, 404, { error: 'No existe.' });
    },
    async post(req, res, url) {
      const what = url.pathname.slice('/__cover/'.length);
      try {
        if (what === 'cancel') { last?.stop.abort(); return json(res, 200, { ok: true }); }
        if (what !== 'image') return json(res, 404, { error: 'No existe.' });
        const c = await config();
        if (!await isFile(c.python) || !await isFile(c.script)) return json(res, 409, { error: 'Este PC no tiene el generador de imágenes preparado.' });
        const p = await body(req);
        const traits = normalizeTraits(p.traits);
        if (!traits) return json(res, 400, { error: 'Falta la lectura de la canción.' });
        const colors = (Array.isArray(p.colors) ? p.colors : []).filter((x) => /^#[0-9a-f]{6}$/i.test(x)).slice(0, 5);
        const job = { id: randomUUID(), state: 'waiting', message: 'En la cola.', prompt: imagePrompt(traits, colors, p.picture), seed: Math.abs(Math.trunc(Number(p.seed) || 1)) % 2 ** 31, stop: new AbortController() };
        jobs.set(job.id, job);
        if (jobs.size > 20) jobs.delete(jobs.keys().next().value);
        last = job;
        line = line.then(() => make(job, c)).catch((e) => { Object.assign(job, { state: 'failed', error: explain(e), message: '' }); });
        return json(res, 200, { id: job.id });
      } catch (e) { return json(res, e.status ?? 400, { error: e instanceof SyntaxError ? 'La petición no se entiende.' : e.message }); }
    },
    /** For tests: resolves when the line is empty. */
    idle: () => line,
  };
}
