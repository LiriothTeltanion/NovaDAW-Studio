// Runs the music generators already installed on this computer (ACE-Step for audio, Demucs for stems).
// Optional: without nova-engines.json, or with missing programs, the app says so and everything else works.
import { withDeviceLock } from './gpu-lock.mjs';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, readFile, readdir, stat, statfs, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

const STEMS = ['drums', 'bass', 'other', 'vocals'];
const KEEP_JOBS = 12;
const MIN_FREE = 1.5 * 1024 ** 3;
const TIMEOUT = 12 * 60 * 1000;
const exists = (p) => access(p).then(() => true, () => false);

export function aiEngine(root) {
  const jobs = new Map();
  let busy = null;

  async function config() {
    try {
      return JSON.parse(await readFile(join(root, 'nova-engines.json'), 'utf8'));
    } catch {
      return {};
    }
  }

  async function status() {
    const c = await config();
    return {
      music: Boolean(c.music?.launcher && c.music.output && await exists(c.music.launcher)),
      stems: Boolean(c.stems?.demucs && await exists(c.stems.demucs)),
      busy: busy ? { id: busy.id, kind: busy.kind, seconds: Math.round((Date.now() - busy.startedAt) / 1000) } : null,
    };
  }

  /** Run one program to the end without a shell, so nothing in the arguments can be read as a command. */
  function run(job, file, args) {
    return new Promise((done, fail) => {
      const child = spawn(file, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      job.child = child;
      let out = '';
      let err = '';
      const timer = setTimeout(() => child.kill(), TIMEOUT);
      child.stdout.on('data', (d) => { out = (out + d).slice(-20000); });
      child.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
      child.on('error', fail);
      child.on('close', (code) => {
        clearTimeout(timer);
        code === 0 ? done(out) : fail(new Error(err || out || `código ${code}`));
      });
    });
  }

  function start(kind, work) {
    if (busy) throw Object.assign(new Error('Ya hay un trabajo de IA en marcha.'), { code: 409 });
    const job = { id: randomUUID(), kind, state: 'working', startedAt: Date.now(), files: {} };
    jobs.set(job.id, job);
    while (jobs.size > KEEP_JOBS) jobs.delete(jobs.keys().next().value);
    busy = job;
    work(job).then(() => { job.state = 'done'; }, (e) => { job.state = 'error'; job.error = explain(e.message); console.error(`[ai] ${kind}: ${e.message}`); }).
      finally(() => { job.child = null; busy = null; });
    return { id: job.id };
  }

  /** What the person can do about it, in plain words. */
  function explain(message) {
    if (/Close the active DAW/.test(message)) return 'Cierra FL Studio o Cubase y vuelve a intentarlo: comparten la memoria con el generador.';
    if (/free commit/.test(message)) return 'Falta memoria libre. Cierra programas pesados y vuelve a intentarlo.';
    if (/GPU lock path required/.test(message)) return 'Para usar la GPU, configura stems.gpuLock o NOVA_GPU_LOCK con la ruta del archivo de bloqueo compartido.';
    if (/owns the local media GPU/.test(message)) return 'La tarjeta gráfica está ocupada con otro trabajo tuyo. Espera a que acabe.';
    if (/disk/i.test(message)) return 'Queda poco espacio en el disco.';
    return 'El generador se detuvo. El detalle está en la ventana del servidor.';
  }

  async function room(dir) {
    await mkdir(dir, { recursive: true });
    const disk = await statfs(dir);
    if (disk.bavail * disk.bsize < MIN_FREE) throw Object.assign(new Error('disk almost full'), { code: 507 });
  }

  async function music(body) {
    const c = (await config()).music;
    if (!(await status()).music) throw Object.assign(new Error('Music engine not installed'), { code: 501 });
    const caption = String(body.caption ?? '').replace(/[^\p{L}\p{N} ,.;:'()/&+-]/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^-+/, '').slice(0, 600);
    const lyrics = String(body.lyrics ?? '').slice(0, 3000).trim();
    const seconds = Math.min(120, Math.max(10, Number(body.seconds) || 20));
    const bpm = Math.round(Math.min(200, Math.max(50, Number(body.bpm) || 100)));
    const seed = Math.floor(Math.min(2147483647, Math.max(0, Number(body.seed) || 0)));
    const key = /^[A-G]#? (major|minor)$/.test(body.key) ? body.key : 'C minor';
    if (caption.length < 3) throw Object.assign(new Error('Describe the music'), { code: 400 });
    const dir = join(resolve(c.output), new Date().toLocaleDateString('sv'), 'segments');
    await room(dir);
    return start('music', async (job) => {
      const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-File', c.launcher, '-Caption', caption, '-Title', 'Nova DAW', '-Seconds', String(seconds), '-Seed', String(seed), '-Bpm', String(bpm), '-Key', key, '-WorkOutput', dir];
      if (lyrics) {
        const file = join(dir, `${job.id}.txt`);
        await writeFile(file, lyrics, 'utf8');
        args.push('-LyricsFile', file, '-Language', ['es', 'en', 'he'].includes(body.lang) ? body.lang : 'es');
      }
      const receipt = JSON.parse((await run(job, c.shell ?? 'pwsh', args)).trim().split('\n').at(-1));
      if (!receipt.success || !await exists(receipt.file)) throw new Error('no audio file');
      job.files.mix = receipt.file;
    });
  }

  async function stems(body) {
    const c = (await config()).stems;
    const source = jobs.get(body.id)?.files.mix;
    if (!source) throw Object.assign(new Error('Unknown audio'), { code: 404 });
    if (!(await status()).stems) throw Object.assign(new Error('Stem splitter not installed'), { code: 501 });
    const out = join(source, '..', 'stems');
    await room(out);
    return start('stems', async (job) => {
      await withDeviceLock(c, () => run(job, c.demucs, ['-n', 'htdemucs', '-d', c.device ?? 'cpu', '-o', out, source]));
      const dir = join(out, 'htdemucs', basename(source).replace(/\.\w+$/, ''));
      for (const f of await readdir(dir)) {
        const name = f.replace(/\.wav$/, '');
        if (STEMS.includes(name)) job.files[name] = join(dir, f);
      }
      if (!Object.keys(job.files).length) throw new Error('no stems');
    });
  }

  const json = (res, code, data) => res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(data));
  const view = (j) => ({ id: j.id, kind: j.kind, state: j.state, error: j.error, seconds: Math.round((Date.now() - j.startedAt) / 1000), files: Object.keys(j.files) });

  return {
    async get(req, res, url) {
      if (url.pathname === '/__ai/status') return json(res, 200, await status());
      const job = jobs.get(url.searchParams.get('id'));
      if (!job) return json(res, 404, { error: 'Ese trabajo ya no existe.' });
      if (url.pathname === '/__ai/job') return json(res, 200, view(job));
      const file = Object.hasOwn(job.files, url.searchParams.get('file')) && job.files[url.searchParams.get('file')];
      if (url.pathname !== '/__ai/audio' || !file) return json(res, 404, { error: 'No existe.' });
      res.writeHead(200, { 'Content-Type': 'audio/wav', 'Content-Length': (await stat(file)).size, 'Cache-Control': 'no-store' });
      createReadStream(file).on('error', () => res.destroy()).pipe(res);
    },
    async post(req, res, url) {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 20000) return json(res, 413, { error: 'Demasiado texto.' });
        chunks.push(chunk);
      }
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
        if (url.pathname === '/__ai/music') return json(res, 202, await music(body));
        if (url.pathname === '/__ai/stems') return json(res, 202, await stems(body));
        json(res, 404, { error: 'No existe.' });
      } catch (e) {
        json(res, e.code >= 400 ? e.code : 400, { error: e.code === 409 ? e.message : explain(e.message) });
      }
    },
  };
}
