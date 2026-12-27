// Instruments the user brings: an SFZ library or a folder of recordings named by note. They stay in this browser.
import { addOwnInstrument, removeOwnInstrument } from './bank.js';
import { joinPath, readSfz, sfzKey } from './sfz.js';
import { libraryPreset, LIBRARY_PRESETS } from './presets.js';

const AUDIO = /\.(wav|flac|ogg|opus|mp3|m4a|aif|aiff)$/i;
const MAX_BYTES = 3 * 1024 ** 3;

let db = null;
const open = () => (db ??= new Promise((resolve, reject) => {
  const req = indexedDB.open('nova-daw-library', 1);
  req.onupgradeneeded = () => { req.result.createObjectStore('instruments', { keyPath: 'id' }); req.result.createObjectStore('files'); };
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => { db = null; reject(req.error); };
}));
async function run(store, mode, fn) {
  const base = await open();
  return new Promise((resolve, reject) => {
    const tx = base.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

/** «Flute_A#4_mf_rr2.wav» → { key, layer, take }, or null when the name says no note. */
export function noteOfName(name) {
  const base = name.replace(/\.\w+$/, '');
  const words = base.split(/[\s_\-.()[\]]+/);
  let key = null;
  let layer = null;
  let take = 0;
  for (const w of words) {
    const note = w.match(/^([A-Ga-g][#b♯♭s]?)(-?\d)$/);
    if (note && key === null) { key = sfzKey(note[1].replace(/s$/, '#') + note[2]); continue; }
    if (/^(ppp|pp|p|mp|mf|f|ff|fff)$/i.test(w)) layer = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'].indexOf(w.toLowerCase());
    else if (/^(v|vel|vl)\d+$/i.test(w)) layer = Number(w.replace(/\D/g, ''));
    else if (/^(rr|r|take|t)\d+$/i.test(w)) take = Number(w.replace(/\D/g, ''));
  }
  if (key === null) { const n = words.find((w) => /^\d{2,3}$/.test(w) && Number(w) >= 21 && Number(w) <= 108); if (n) key = Number(n); }
  return key === null ? null : { key, layer, take };
}

/** Zones of the bank from the zones of an SFZ file. */
export function zonesFromSfz({ zones, arts }) {
  const first = arts[0]?.id ?? 'normal';
  const turn = new Map();
  return zones.map((z) => {
    const spot = [z.art, z.lo, z.hi, z.vlo, z.vhi].join();
    const r = z.rr ?? (turn.set(spot, (turn.get(spot) ?? -1) + 1), turn.get(spot));
    return { f: z.file, a: z.art ?? first, lo: z.lo, hi: z.hi, k: z.root, v0: z.vlo <= 1 / 127 ? 0 : z.vlo, v1: z.vhi >= 0.999 ? 1 : z.vhi + 1 / 127, r, g: Math.max(-60, Math.min(24, z.gain)), ...(z.tune ? { t: z.tune } : {}) };
  });
}

/** Zones for loose recordings: each one covers the keys up to halfway to its neighbours. */
export function zonesFromNames(names) {
  const list = names.map((f) => ({ f, ...noteOfName(f.split('/').at(-1)) })).filter((x) => x.key !== undefined);
  const keys = [...new Set(list.map((x) => x.key))].sort((a, b) => a - b);
  return list.map((x) => {
    const i = keys.indexOf(x.key);
    const layers = [...new Set(list.filter((y) => y.key === x.key).map((y) => y.layer))].sort((a, b) => (a ?? 0) - (b ?? 0));
    const l = layers.indexOf(x.layer);
    return { f: x.f, a: 'normal', lo: i ? Math.floor((keys[i - 1] + x.key) / 2) + 1 : 0, hi: i < keys.length - 1 ? Math.floor((x.key + keys[i + 1]) / 2) : 127, k: x.key, v0: l / layers.length, v1: (l + 1) / layers.length, r: x.take, g: 0 };
  });
}

const slug = (s) => s.normalize('NFD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'instrumento';

function register({ entry, zones }) {
  addOwnInstrument(entry, zones, async (file) => {
    const blob = await run('files', 'readonly', (s) => s.get(`${entry.id}/${file}`));
    if (!blob) throw new Error('missing');
    return blob;
  });
  LIBRARY_PRESETS[`lib:${entry.id}`] = libraryPreset(entry);
  return entry;
}

/** Bring back what was added on other days. @returns {Promise<object[]>} entries */
export async function loadOwn(presets) {
  const list = await run('instruments', 'readonly', (s) => s.getAll()).catch(() => []);
  return list.map((x) => { const entry = register(x); presets[`lib:${entry.id}`] = LIBRARY_PRESETS[`lib:${entry.id}`]; return entry; });
}

/** What a chosen folder holds: [{ name, path|null, count }]. One entry per .sfz, or one for the loose recordings. */
export function instrumentsIn(files) {
  const all = [...files].map((file) => ({ file, path: joinPath(file.webkitRelativePath || file.name) }));
  const sfz = all.filter((x) => /\.sfz$/i.test(x.path));
  const audio = all.filter((x) => AUDIO.test(x.path));
  if (sfz.length) return sfz.map((x) => ({ name: x.file.name.replace(/\.sfz$/i, ''), path: x.path }));
  const named = audio.filter((x) => noteOfName(x.file.name));
  return named.length ? [{ name: named[0].path.includes('/') ? named[0].path.split('/').at(-2) : 'Mi instrumento', path: null, count: named.length }] : [];
}

/** Read one instrument of the folder, keep its audio and make it playable. */
export async function addInstrument(files, { name, path }, presets, onProgress) {
  const byPath = new Map([...files].map((f) => [joinPath(f.webkitRelativePath || f.name).toLowerCase(), f]));
  let zones;
  let arts = [];
  if (path) {
    const read = await readSfz(path, (p) => { const f = byPath.get(p.toLowerCase()); if (!f) throw new Error(`Falta el archivo ${p.split('/').at(-1)}`); return f.text(); });
    zones = zonesFromSfz(read);
    ({ arts } = read);
  } else zones = zonesFromNames([...byPath.keys()].filter((p) => AUDIO.test(p)));
  const there = zones.filter((z) => byPath.has(z.f.toLowerCase()) && AUDIO.test(z.f));
  const lost = new Set(zones.filter((z) => !there.includes(z)).map((z) => z.f)).size;
  if (!there.length) throw new Error(zones.length ? 'La carpeta no trae las grabaciones que pide este instrumento. Elige la carpeta principal de la librería' : 'No hay notas que se puedan leer en este archivo');
  const wanted = [...new Set(there.map((z) => z.f))];
  const bytes = wanted.reduce((s, f) => s + byPath.get(f.toLowerCase()).size, 0);
  if (bytes > MAX_BYTES) throw new Error('Pesa más de 3 GB. Elige un instrumento más pequeño de la librería');
  const id = `mio-${slug(name)}-${Date.now().toString(36)}`;
  const entry = { id, name: name.slice(0, 60), family: 'tuyas', kind: 'lead', desc: `Instrumento tuyo: ${wanted.length} grabaciones.`, set: {}, arts: arts.length ? arts : [{ id: 'normal', name: 'Normal' }], lo: Math.min(...there.map((z) => z.k)), hi: Math.max(...there.map((z) => z.k)), notes: wanted.length, mb: Math.round(bytes / 104857.6) / 10, own: true };
  let done = 0;
  for (const f of wanted) {
    const file = byPath.get(f.toLowerCase());
    const copy = new Blob([await file.arrayBuffer()]);
    await run('files', 'readwrite', (s) => s.put(copy, `${id}/${f}`));
    onProgress?.(++done / wanted.length);
  }
  await run('instruments', 'readwrite', (s) => s.put({ id, entry, zones: there }));
  register({ entry, zones: there });
  presets[`lib:${id}`] = LIBRARY_PRESETS[`lib:${id}`];
  return { entry, lost };
}

/** Take one out of the browser for good. */
export async function forgetInstrument(id, presets) {
  await run('files', 'readwrite', (s) => s.delete(IDBKeyRange.bound(`${id}/`, `${id}/\uffff`)));
  await run('instruments', 'readwrite', (s) => s.delete(id));
  removeOwnInstrument(id);
  delete LIBRARY_PRESETS[`lib:${id}`];
  delete presets[`lib:${id}`];
}
