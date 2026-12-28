// The user's own samples, shared by every song. The audio lives with the takes, so any song can use it by id;
// here only what is needed to list and find it.
import { fingerprint } from './likeness.js';
import { getTake, putTake, newTakeId } from './store.js';

export const SAMPLE_KINDS = [['golpe', 'Golpes'], ['bucle', 'Bucles'], ['nota', 'Notas'], ['voz', 'Voces'], ['efecto', 'Efectos']];

let db = null;
const open = () => (db ??= new Promise((resolve, reject) => {
  const req = indexedDB.open('nova-daw-samples', 1);
  req.onupgradeneeded = () => { req.result.createObjectStore('samples', { keyPath: 'id' }); req.result.createObjectStore('extras'); };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
}));
async function run(store, mode, fn) {
  const tx = (await open()).transaction(store, mode);
  return new Promise((resolve, reject) => {
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const listSamples = async () => (await run('samples', 'readonly', (s) => s.getAll())).sort((a, b) => b.at - a.at);
export const saveSample = (meta) => run('samples', 'readwrite', (s) => s.put(meta));
/** Takes it out of the list. The audio stays: a song may be using it. */
export const forgetSample = (id) => run('samples', 'readwrite', (s) => s.delete(id));
export const putExtra = (key, value) => run('extras', 'readwrite', (s) => s.put(value, key));
export const getExtra = (key) => run('extras', 'readonly', (s) => s.get(key));

/** Loudest point of each of `n` slices, 0–1, for the small drawing. */
export function outline(channels, n = 96) {
  const size = channels[0].length / n;
  return Array.from({ length: n }, (_, i) => {
    let m = 0;
    for (const c of channels) for (let j = Math.floor(i * size); j < (i + 1) * size; j++) m = Math.max(m, Math.abs(c[j] ?? 0));
    return Math.round(Math.min(1, m) * 100) / 100;
  });
}

/** What a sample looks like from its name and length: enough to file it, and it can be changed. */
export function guessKind(name, seconds) {
  if (/vo[xz]|vocal|adlib|shout|coro/i.test(name)) return 'voz';
  if (/loop|bucle|\d{2,3}\s?bpm|groove/i.test(name)) return 'bucle';
  if (/fx|riser|sweep|impact|noise|efecto|ambient/i.test(name)) return 'efecto';
  if (/kick|snare|clap|hat|perc|tom|crash|808|rim|bombo|caja|shaker/i.test(name)) return 'golpe';
  return seconds < 1.2 ? 'golpe' : seconds > 3.5 ? 'bucle' : 'nota';
}
export const bpmIn = (name) => { const n = Number(/(\d{2,3})\s?bpm/i.exec(name)?.[1]); return n >= 40 && n <= 220 ? n : null; };

/** Store audio as a sample. @param take { sampleRate, channels, name } */
export async function addSample(take, more = {}) {
  const id = newTakeId();
  await putTake(id, { ...take, createdAt: new Date().toISOString() });
  const seconds = take.channels[0].length / take.sampleRate;
  const meta = { id, name: take.name, seconds, kind: guessKind(take.name, seconds), bpm: bpmIn(take.name), at: Date.now(), fav: false, shape: outline(take.channels), print: fingerprint(take), ...more };
  await saveSample(meta);
  return meta;
}

/** Cut, turn around and level a copy; the original is never touched. */
export function shaped({ channels, sampleRate, name }, { from = 0, to = 1, reverse = false, level = false, fade = 0.004 } = {}) {
  const a = Math.floor(from * channels[0].length);
  const b = Math.max(a + 64, Math.floor(to * channels[0].length));
  const out = channels.map((c) => { const x = c.slice(a, b); return reverse ? x.reverse() : x; });
  const n = out[0].length;
  const f = Math.min(Math.floor(fade * sampleRate), n >> 1);
  const peak = level ? Math.max(1e-4, ...out.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0))) : 1;
  const gain = level ? 0.89 / peak : 1;
  for (const c of out) for (let i = 0; i < n; i++) c[i] *= gain * (i < f && from > 0 ? i / f : 1) * (n - i < f ? (n - i) / f : 1);
  return { channels: out, sampleRate, name };
}

/** Where each hit of a loop starts, in seconds: jumps of energy over what came just before. */
export function hits({ channels, sampleRate }, { most = 16, sense = 0.5 } = {}) {
  const hop = Math.round(sampleRate * 0.005);
  const env = [];
  for (let i = 0; i + hop <= channels[0].length; i += hop) { let e = 0; for (const c of channels) for (let j = i; j < i + hop; j++) e += c[j] * c[j]; env.push(Math.sqrt(e / hop / channels.length)); }
  const top = Math.max(...env, 1e-6);
  const need = top * (0.3 - 0.24 * sense);
  const found = [];
  for (let i = 0; i < env.length; i++) {
    const before = Math.max(...env.slice(Math.max(0, i - 6), i), 0);
    const last = found.at(-1);
    if (env[i] - before > need && (!last || i - last.i > 12)) found.push({ i, jump: env[i] - before });
  }
  const kept = found.length > most ? [...found].sort((a, b) => b.jump - a.jump).slice(0, most).sort((a, b) => a.i - b.i) : found;
  return kept.map((x) => (x.i * hop) / sampleRate);
}

export const sampleAudio = (id) => getTake(id);
