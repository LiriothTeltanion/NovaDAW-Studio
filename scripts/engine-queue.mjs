// The engine's waiting line. One heavy job at a time; each waits for its turn and for the card, and the list
// lives on disk, so closing the page or restarting the server loses nothing.
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { appendFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const GUARD = fileURLToPath(new URL('./engine-guard.mjs', import.meta.url));
const KEEP = 60; // finished jobs on the list
const OPEN = new Set(['waiting', 'running']);

/** What the page sees of a job. */
const card = (j) => ({ id: j.id, kind: j.kind, title: j.title, state: j.state, created: j.created, started: j.started, ended: j.ended, waiting: j.waiting, progress: j.progress, error: j.error, result: j.result, parent: j.parent ?? null, ask: j.ask ?? null });

/**
 * @param {object} o
 * @param {string} o.dir folder for the list and each job's files
 * @param {Record<string, { ways: Function, run: Function, explain?: Function }>} o.kinds
 *   ways(job) → [{ card, lock, vram, memory, name }], best first: the first one the computer can take now is used
 *   run(job, tools) → result
 * @param {(job: object, way: object) => Promise<string|null>} [o.crowd] asked while a job runs: who else is in the way
 * @param {(need: object) => Promise<{code, text}|null>} o.busyWith
 */
export function createQueue({ dir, kinds, busyWith, take, release, every = 5000, clock = Date.now, crowd = null, beat = 6000 }) {
  const file = join(dir, 'cola.json');
  let jobs = [];
  let active = null; // { job, abort }
  let timer = null;
  let looking = false;
  let writing = Promise.resolve();

  const save = () => {
    // Aside and rename: a power cut never leaves half a list. One write after another, always the latest state.
    writing = writing.catch(() => {}).then(async () => {
      const temp = `${file}.${randomUUID().slice(0, 8)}.tmp`;
      await writeFile(temp, JSON.stringify(jobs));
      for (let i = 0; ; i++) {
        try { return await rename(temp, file); } catch (e) {
          if (i > 8 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) { await rm(temp, { force: true }); throw e; }
          await new Promise((r) => { setTimeout(r, 40 * (i + 1)); });
        }
      }
    });
    return writing;
  };

  const ready = (async () => {
    await mkdir(dir, { recursive: true });
    const text = await readFile(file, 'utf8').catch(() => null);
    if (text) try {
      jobs = JSON.parse(text).filter((j) => j?.id && kinds[j.kind]);
    } catch {
      await rename(file, `${file}.roto-${clock()}`); // kept aside, never thrown away
    }
    for (const j of jobs) if (j.state === 'running') {
      // The server closed in the middle. The card is freed only if the lock still carries this job's own token.
      if (j.token) await release?.(j.lock, j.token);
      j.tries = (j.tries ?? 0) + 1;
      Object.assign(j, j.tries > 2 ? { state: 'error', ended: clock(), error: 'El estudio se cerró tres veces mientras se hacía.' } : { state: 'waiting', started: null, progress: null, waiting: { code: 'again', text: 'Se cortó al cerrar el estudio. Vuelve a empezar solo.' } });
      delete j.token;
    }
    await save();
    look();
  })();

  /** Commands run through the guard. Lines that start with «@@ » carry progress; the rest goes to the job's own log. */
  function command(job, signal, note) {
    return (exe, args, { cwd, env = {}, onLine } = {}) => new Promise((done, fail) => {
      if (signal.aborted) return fail(signal.reason);
      const guard = fork(GUARD, [], { silent: true, windowsHide: true, execArgv: [] });
      const log = createWriteStream(join(dir, job.id, 'registro.txt'), { flags: 'a' });
      const tail = [];
      let over = false;
      const gone = new Promise((ok) => { guard.once('exit', ok); });
      const finish = async (error, value) => {
        if (over) return;
        over = true;
        signal.removeEventListener('abort', stop);
        log.end();
        if (guard.connected) guard.disconnect();
        // The card is not handed over until the program has really left it.
        await Promise.race([gone, new Promise((r) => { setTimeout(r, 10000).unref(); })]);
        error ? fail(Object.assign(error, { log: tail.join('\n') })) : done(value);
      };
      const stop = () => finish(signal.reason ?? new Error('Cancelado'));
      signal.addEventListener('abort', stop, { once: true });
      let said = null;
      const read = (stream) => createInterface({ input: stream }).on('line', (line) => {
        if (line.startsWith('@@ ')) {
          try {
            const m = JSON.parse(line.slice(3));
            if (m.result) said = m.result; else note(m);
          } catch { /* a cut line */ }
          return;
        }
        onLine?.(line);
        log.write(`${line}\n`);
        tail.push(line);
        if (tail.length > 40) tail.shift();
      });
      const lines = [read(guard.stdout), read(guard.stderr)].map((r) => new Promise((ok) => { r.on('close', ok); }));
      guard.on('message', async (m) => {
        if (m.error) return finish(new Error(m.error));
        await Promise.race([Promise.all(lines), new Promise((r) => { setTimeout(r, 1500); })]);
        m.code === 0 || said ? finish(null, said ?? { log: tail.join('\n') }) : finish(new Error(`El programa terminó con el código ${m.code}`));
      });
      guard.on('exit', () => setTimeout(() => finish(new Error('El programa se cerró antes de tiempo')), 1600));
      guard.send({ command: exe, args, cwd, env });
    });
  }

  async function start(job, way) {
    const abort = new AbortController();
    active = { job, abort };
    let token = null;
    let end = null;
    let watch = null;
    try {
      if (way.lock && way.card !== false && way.takesLock !== false) {
        token = await take(way.lock);
        if (!token) { job.waiting = { code: 'card', text: 'Otro trabajo acaba de coger la tarjeta gráfica.' }; return; }
        Object.assign(job, { token, lock: way.lock });
      }
      Object.assign(job, { state: 'running', started: clock(), ended: null, waiting: null, error: null, way: way.name ?? null, progress: { step: 'Empezando', fraction: null } });
      await mkdir(join(dir, job.id), { recursive: true });
      await save();
      const note = (m) => { job.progress = { ...job.progress, ...m }; };
      if (crowd) watch = setInterval(async () => { const text = await crowd(job, way).catch(() => null); if (watch) note({ crowd: text }); }, beat);
      const result = await kinds[job.kind].run(job, { dir: join(dir, job.id), way, note, signal: abort.signal, command: command(job, abort.signal, note) });
      if (abort.signal.aborted) throw abort.signal.reason;
      end = { state: 'done', progress: null, result };
    } catch (e) {
      const cancelled = abort.signal.aborted;
      if (!cancelled) await appendFile(join(dir, job.id, 'registro.txt'), `${e?.stack ?? e}\n`).catch(() => {});
      end = { state: cancelled ? 'cancelled' : 'error', progress: null, error: cancelled ? null : kinds[job.kind].explain?.(e) ?? String(e?.message ?? e).slice(0, 300) };
    } finally {
      clearInterval(watch);
      watch = null;
      // First the card, then the news: whoever sees the job finished can count on it.
      if (token) { await release(way.lock, token).catch(() => {}); delete job.token; }
      if (end) Object.assign(job, end);
      if (!OPEN.has(job.state)) job.ended = clock();
      active = null;
      await save().catch(() => {});
    }
  }

  /** Give the turn to the first job that can run now. A job that only writes text may go ahead of one that waits for the card. */
  async function look() {
    clearTimeout(timer);
    if (active || looking) return;
    looking = true;
    let chosen = null;
    try {
      for (const job of jobs.filter((j) => j.state === 'waiting').sort((a, b) => a.created - b.created)) {
        const ways = await kinds[job.kind].ways(job);
        let reason = null;
        for (const way of ways) {
          const why = way.missing ? { code: 'none', text: way.missing } : await busyWith(way);
          if (!why) { chosen = { job, way }; break; }
          reason ??= why;
        }
        if (chosen) break;
        if (reason.code === 'none') Object.assign(job, { state: 'error', ended: clock(), error: reason.text, waiting: null });
        else job.waiting = reason;
      }
    } catch (e) {
      console.error('Cola del motor:', e.message);
    } finally {
      looking = false;
    }
    if (chosen && chosen.job.state === 'waiting') {
      start(chosen.job, chosen.way).then(look);
      return;
    }
    if (jobs.some((j) => j.state === 'waiting')) { timer = setTimeout(look, every); timer.unref?.(); }
  }

  const find = (id) => jobs.find((j) => j.id === id);
  return {
    ready,
    dirOf: (id) => join(dir, id),
    async add(kind, title, params, { parent = null, ask = null } = {}) {
      await ready;
      if (!kinds[kind]) throw new Error('Trabajo desconocido');
      if (jobs.filter((j) => OPEN.has(j.state)).length >= 20) throw new Error('La cola ya tiene 20 trabajos. Espera a que termine alguno.');
      const job = { id: randomUUID().slice(0, 12), kind, title: String(title ?? '').slice(0, 90), params, state: 'waiting', created: Math.max(clock(), (jobs.at(-1)?.created ?? 0) + 1), started: null, ended: null, waiting: null, progress: null, error: null, result: null, parent, ask };
      jobs.push(job);
      const old = jobs.filter((j) => !OPEN.has(j.state)).slice(0, -KEEP);
      jobs = jobs.filter((j) => !old.includes(j)); // their audio stays on disk until the person deletes it
      await save();
      look();
      return card(job);
    },
    async cancel(id) {
      await ready;
      const job = find(id);
      if (!job || !OPEN.has(job.state)) return null;
      if (active?.job === job) active.abort.abort(new Error('Cancelado'));
      else { Object.assign(job, { state: 'cancelled', ended: clock(), waiting: null }); await save(); }
      return card(job);
    },
    /** Remove a finished job and its files. Only the person asks for this. */
    async forget(id) {
      await ready;
      const job = find(id);
      if (!job || OPEN.has(job.state)) return false;
      jobs = jobs.filter((j) => j !== job);
      await rm(join(dir, job.id), { recursive: true, force: true });
      await save();
      return true;
    },
    async list() {
      await ready;
      let place = 0;
      return jobs.map((j) => ({ ...card(j), place: j.state === 'waiting' ? ++place : null })).sort((a, b) => b.created - a.created);
    },
    async get(id) {
      await ready;
      const j = find(id);
      return j ? { ...card(j), params: j.params } : null;
    },
    look,
    /** Stop everything this server started. Waiting jobs stay on the list for the next time. */
    async close() {
      clearTimeout(timer);
      if (active) {
        const { job, abort } = active;
        abort.abort(new Error('El estudio se cierra'));
        while (active) await new Promise((r) => { setTimeout(r, 20); });
        Object.assign(job, { state: 'waiting', ended: null });
      }
      clearTimeout(timer);
      await save();
    },
  };
}
