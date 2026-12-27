// Saved sounds of the plugins and the audio they made, in a database of their own.
// Sounds are never deleted. Audio is a cache: the oldest goes first, except what arrived inside a song file.
const KEEP = 1200 * 1024 * 1024;
let opening = null;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('nova-daw-vst', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('states');
      req.result.createObjectStore('audio');
      req.result.createObjectStore('facts'); // size and age of each audio, to tidy up without reading it
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { opening = null; reject(req.error); };
  });
  return opening;
}
async function run(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const req = fn(tx);
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const putState = (hash, bytes) => run(['states'], 'readwrite', (tx) => tx.objectStore('states').put({ bytes, at: Date.now() }, hash));
export const getState = async (hash) => (await run(['states'], 'readonly', (tx) => tx.objectStore('states').get(hash)))?.bytes ?? null;

/** audio: { channels: [Float32Array, Float32Array], sampleRate } */
export async function putAudio(key, audio, { kept = false } = {}) {
  const size = audio.channels.reduce((n, c) => n + c.byteLength, 0);
  await run(['audio', 'facts'], 'readwrite', (tx) => {
    tx.objectStore('audio').put(audio, key);
    return tx.objectStore('facts').put({ size, at: Date.now(), kept }, key);
  });
  await tidy(key);
}
export const getAudio = (key) => run(['audio'], 'readonly', (tx) => tx.objectStore('audio').get(key));

async function tidy(current) {
  const [keys, facts] = await Promise.all([run(['facts'], 'readonly', (tx) => tx.objectStore('facts').getAllKeys()), run(['facts'], 'readonly', (tx) => tx.objectStore('facts').getAll())]);
  let total = facts.reduce((n, f) => n + f.size, 0);
  const old = keys.map((key, i) => ({ key, ...facts[i] })).filter((x) => !x.kept && x.key !== current).sort((a, b) => a.at - b.at);
  const out = [];
  while (total > KEEP && old.length) { const x = old.shift(); total -= x.size; out.push(x.key); }
  if (out.length) await run(['audio', 'facts'], 'readwrite', (tx) => { for (const key of out) { tx.objectStore('audio').delete(key); tx.objectStore('facts').delete(key); } });
}
