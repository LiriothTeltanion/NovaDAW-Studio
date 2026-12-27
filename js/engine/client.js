// The page's side of the engine: orders, the waiting line and the audio it leaves. The list lives on the server,
// so this only watches it; reloading the page changes nothing.
import { SINGLE_FILE } from '../assets.js';
import { LOCAL_SERVER } from '../runtime.js';

const OFF = 'Para crear con modelos necesitas abrir Nova DAW desde su servidor local.';

export async function call(path, body) {
  if (SINGLE_FILE || !LOCAL_SERVER) throw new Error(OFF);
  let res;
  try {
    res = await fetch(`/__ai/${path}`, body === undefined ? {} : body instanceof Blob ? { method: 'POST', body } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('La app no encuentra su servidor local.');
  }
  const data = await res.json().catch(() => null);
  if (!data) throw new Error('Este servidor no tiene motores de IA.');
  if (!res.ok) throw new Error(data.error ?? `error ${res.status}`);
  return data;
}

const watchers = new Set();
export const line = { jobs: [], info: null, state: SINGLE_FILE || !LOCAL_SERVER ? 'off' : 'unknown' };
let timer = null;
let last = '';
let seen = null; // ids that were still open the last time

/** Tell `fn({ finished })` every time the list changes. Returns a function that stops it. */
export function watch(fn) {
  watchers.add(fn);
  look();
  return () => watchers.delete(fn);
}
export const openJobs = () => line.jobs.filter((j) => j.state === 'waiting' || j.state === 'running');

export async function look() {
  clearTimeout(timer);
  if (line.state === 'off') return;
  try {
    const { jobs } = await call('queue');
    line.jobs = jobs;
    line.state = 'ready';
  } catch { line.state = 'lost'; }
  const open = new Set(openJobs().map((j) => j.id));
  const finished = seen ? line.jobs.filter((j) => seen.has(j.id) && !open.has(j.id)) : [];
  seen = open;
  const now = JSON.stringify([line.jobs, line.state]);
  if (now !== last) {
    last = now;
    for (const fn of watchers) fn({ finished });
  }
  // Quick while something happens, slow or stopped when nobody is waiting.
  if (open.size) timer = setTimeout(look, document.hidden ? 6000 : 1200);
  else if (line.state === 'lost' && watchers.size) timer = setTimeout(look, 15000);
}
/** What this computer has: card, memory and models. */
export async function readEngine() {
  if (line.state === 'off') return null;
  try { line.info = { ...await call('status'), ...await call('engine') }; } catch { line.info = null; }
  for (const fn of watchers) fn({ finished: [] });
  return line.info;
}

export async function order(kind, title, params, more = {}) {
  const job = await call('queue', { kind, title, params, ...more });
  await look();
  return job;
}
export async function cancel(id) { await call('cancel', { id }); await look(); }
export async function forget(id) { await call('forget', { id }); await look(); }
export const sendAudio = async (bytes) => (await call('source', new Blob([bytes], { type: 'audio/wav' }))).source;
export const audioUrl = (id, file) => `/__ai/audio?id=${encodeURIComponent(id)}&file=${encodeURIComponent(file)}`;
export async function audioFile(id, file, name) {
  const res = await fetch(audioUrl(id, file));
  if (!res.ok) throw new Error('El audio ya no está disponible.');
  return new File([await res.blob()], `${name}.wav`, { type: 'audio/wav' });
}
/** Wait for one job of the list. */
export function whenDone(id, signal) {
  return new Promise((done, fail) => {
    const check = () => {
      const j = line.jobs.find((x) => x.id === id);
      if (!j || j.state === 'waiting' || j.state === 'running') return;
      stop();
      j.state === 'done' ? done(j) : fail(Object.assign(new Error(j.error ?? 'Cancelado'), { cancelled: j.state === 'cancelled' }));
    };
    const stop = watch(check);
    signal?.addEventListener('abort', () => { stop(); fail(new Error('Cancelado')); }, { once: true });
    check();
  });
}
