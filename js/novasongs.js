// The songs that come with the studio: sung, finished, with every track to open and change. The list is one small
// file; the sound of a song (about 12 MB) only comes down the first time somebody opens it, and then stays here.
import { normalizeProject } from './project.js';
import { getSong, putTake, takeIds } from './store.js';

const HOME = 'songs/';
const SAFE = /^[a-z0-9-]{1,40}$/;
const place = (path) => new URL(HOME + path, document.baseURI).href;
let list = null;
let ready = [];

/** What the list says, without anything a page could not trust. Pure. */
export function readList(raw) {
  return (Array.isArray(raw) ? raw : []).filter((s) => SAFE.test(s?.id ?? '') && typeof s.name === 'string' && Number(s.bpm) > 0 && Array.isArray(s.stems) && s.stems.length > 0 && s.stems.every((x) => SAFE.test(x.file) && Number(x.bytes) > 0)).map((s) => ({
    ...s, bytes: s.stems.reduce((sum, x) => sum + x.bytes, 0), cover: place(`${s.id}/portada.webp`), sample: place(`${s.id}/muestra.ogg`),
  }));
}
/** The songs of the studio, or an empty list when they are not at hand (the page in one single file). */
export function novaSongs() {
  list ??= fetch(place('index.json')).then((r) => (r.ok ? r.json() : [])).then(readList).then((rows) => (ready = rows)).catch(() => { list = null; return []; });
  return list;
}
/** The list if it is already here: a menu cannot wait. */
export const songsAtHand = () => ready;

/**
 * Who changes their mind twice gets the last thing they asked for. Each request takes a turn; `finish` waits for the one
 * that is already going in, and runs nothing if a newer request came meanwhile.
 */
export function lastWins() {
  let last = 0;
  let inside = Promise.resolve();
  return () => {
    const mine = ++last;
    const stale = () => mine !== last;
    return { stale, finish: async (job) => {
      while (true) { const before = inside; await before; if (before === inside) break; }
      if (stale()) return false;
      const run = Promise.resolve(job());
      inside = run.catch(() => {});
      await run;
      return true;
    } };
  };
}

/** Download telling how much has arrived. */
async function bring(url, tell) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`no encuentro el audio (${r.status})`);
  if (!r.body?.getReader) { const all = await r.arrayBuffer(); tell(all.byteLength); return all; }
  const reader = r.body.getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.length;
    tell(value.length);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out.buffer;
}

/**
 * A song of the studio, ready to open. Whatever was changed here before wins over the original.
 * @param {object} song a row of `novaSongs`
 * @param {{ onProgress?: (share: number) => void, fresh?: boolean }} o `fresh`: the original, as a new song
 */
export async function bringSong(song, { onProgress = null, fresh = false } = {}) {
  const kept = fresh ? null : (await getSong(song.id).catch(() => null))?.project;
  const here = new Set(await takeIds());
  const missing = song.stems.filter((s) => !here.has(s.take));
  const total = missing.reduce((sum, s) => sum + s.bytes, 0) || 1;
  let got = 0;
  const tell = (n) => { got += n; onProgress?.(Math.min(1, got / total)); };
  const original = async () => normalizeProject(await fetch(place(`${song.id}/proyecto.json`)).then((r) => { if (!r.ok) throw new Error(`no encuentro la canción (${r.status})`); return r.json(); }));
  const [project] = await Promise.all([
    kept ? normalizeProject(kept) : original(),
    ...missing.map(async (s) => {
      const packed = await bring(place(`${song.id}/${s.file}.ogg`), tell);
      // Kept as it came, twenty times smaller; it opens when the song needs it.
      await putTake(s.take, { packed, sampleRate: 48000, channels: [], name: `${song.name} · ${s.name}`, seconds: song.seconds, createdAt: new Date().toISOString() });
    }),
  ]);
  if (fresh) project.id = `${song.id}-${Date.now().toString(36)}`;
  return project;
}
