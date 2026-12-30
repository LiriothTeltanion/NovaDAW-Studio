// IndexedDB storage for recorded or imported audio takes (too large for localStorage).
// Takes are never deleted automatically: removing a take from a pattern only unlinks it.

const DB_NAME = 'nova-daw';
const STORE = 'takes';
let dbPromise = null;

function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Save a take: { sampleRate, channels: Float32Array[], name, createdAt }. */
export function putTake(id, take) {
  return run('readwrite', (s) => s.put(take, id));
}

/** A take with its sound. The songs of the studio are kept compressed (`packed`) and open here, at the rate they were made. */
export async function getTake(id) {
  const take = await run('readonly', (s) => s.get(id));
  if (!take?.packed) return take;
  const { packed, ...rest } = take;
  const sound = await new OfflineAudioContext(1, 1, take.sampleRate).decodeAudioData(packed);
  return { ...rest, sampleRate: sound.sampleRate, channels: Array.from({ length: sound.numberOfChannels }, (_, c) => sound.getChannelData(c)) };
}

export function newTakeId() {
  return `take-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Turn a stored take into an AudioBuffer usable by any context (live or offline). */
export function takeToBuffer(take) {
  const buffer = new AudioBuffer({ length: take.channels[0].length, numberOfChannels: take.channels.length, sampleRate: take.sampleRate });
  take.channels.forEach((data, c) => buffer.copyToChannel(data, c));
  return buffer;
}

/** Every stored take id (used by the backup and the audio library). */
export function takeIds() {
  return run('readonly', (s) => s.getAllKeys());
}

// ---------- song library ----------
// A separate database: 0.2.0 can still open its own one if the app is ever rolled back.

let songsPromise = null;
function openSongs() {
  songsPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('nova-daw-songs', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('songs', { keyPath: 'id' });
      req.result.createObjectStore('versions', { keyPath: 'n', autoIncrement: true }).createIndex('song', 'song');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return songsPromise;
}

async function runSongs(store, mode, fn) {
  const db = await openSongs();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode, { durability: 'strict' });
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

const summary = (p) => ({ name: p.name, bpm: p.bpm, tracks: p.tracks.length, sections: p.sections.length, clips: p.clips.length, ...(p.cover && { cover: structuredClone(p.cover) }) });

export function saveSong(p) {
  return runSongs('songs', 'readwrite', (s) => s.put({ id: p.id, at: Date.now(), ...summary(p), project: structuredClone(p) }));
}
export const getSong = (id) => runSongs('songs', 'readonly', (s) => s.get(id));

/** Library list, newest first, without the heavy project data. */
export async function listSongs() {
  const all = await runSongs('songs', 'readonly', (s) => s.getAll());
  return all.map(({ project, ...x }) => x).sort((a, b) => b.at - a.at);
}

const KEEP_AUTO = 60;
/** Keep a restorable copy. Automatic ones rotate (last 60 per song); named ones stay. */
export async function saveVersion(p, reason, { auto = true } = {}) {
  await runSongs('versions', 'readwrite', (s) => s.add({ song: p.id, at: Date.now(), reason, auto, ...summary(p), project: structuredClone(p) }));
  const old = (await listVersions(p.id)).filter((v) => v.auto).slice(KEEP_AUTO);
  if (old.length) await runSongs('versions', 'readwrite', (s) => { old.forEach((v) => s.delete(v.n)); });
}
export async function listVersions(song) {
  const all = await runSongs('versions', 'readonly', (s) => s.index('song').getAll(song));
  return all.map(({ project, ...x }) => x).sort((a, b) => b.at - a.at);
}
export const getVersion = (n) => runSongs('versions', 'readonly', (s) => s.get(n));
