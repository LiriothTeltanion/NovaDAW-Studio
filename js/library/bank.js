// Bank of recorded instruments: which ones exist, which notes are in memory and which one answers to a key.
import { LOCAL_SERVER } from '../runtime.js';
import { CATALOG as ALL, FAMILIES } from './catalog.js';
import { roomOf } from './room.js';

export const CATALOG = ALL;
/** The single-file edition carries no recordings: it asks the public web edition for the ones a song uses. */
const HOME = globalThis.NOVA_ASSETS ? 'https://liriothteltanion.github.io/NovaDAW-Studio/' : null;
export { FAMILIES };
const own = new Map(); // instruments the user brought: id → { entry, zones, blob(file) }
const loaded = new Map(); // id → { zones }
const loading = new Map();
const samples = new Map(); // «id/file» → { buffer, bytes, used }
const pending = new Map();
const failed = new Set();
let KEEP = 900 * 1024 * 1024; // decoded audio kept in memory
export const setLibraryMemory = (mb) => { KEEP = mb * 1024 * 1024; };
let clock = 0;
let decoder = null;

export const libraryEntries = () => [...CATALOG, ...[...own.values()].map((x) => x.entry)];
export const libraryEntry = (id) => own.get(id)?.entry ?? CATALOG.find((x) => x.id === id) ?? null;
export function addOwnInstrument(entry, zones, blob) {
  own.set(entry.id, { entry, zones, blob });
  loaded.set(entry.id, { zones });
}
export function removeOwnInstrument(id) {
  own.delete(id);
  loaded.delete(id);
  for (const key of samples.keys()) if (key.startsWith(`${id}/`)) samples.delete(key);
}

const address = (path, folder = 'library') => new URL(`${folder}/${path}`, HOME ?? globalThis.document?.baseURI ?? 'http://localhost/').href;
/** The local studio can keep a lossless edition with more strengths and takes beside the one that travels. */
let studio = null;
let wantStudio = true;
const studioList = () => (studio ??= LOCAL_SERVER ? fetch(address('list.json', 'library-hq')).then((r) => (r.ok ? r.json() : [])).then((x) => new Set(x), () => new Set()) : Promise.resolve(new Set()));
export const studioSounds = async () => (await studioList()).size;
export function useStudioSounds(on) {
  if (on === wantStudio) return;
  wantStudio = on;
  for (const id of [...loaded.keys()]) if (!own.has(id)) loaded.delete(id);
  samples.clear();
}
async function bytesOf(id, file) {
  const mine = own.get(id);
  if (mine) return (await mine.blob(file)).arrayBuffer();
  const packed = globalThis.NOVA_ASSETS?.[`library/${id}/${file}`];
  if (packed) return Uint8Array.from(atob(packed), (c) => c.charCodeAt(0)).buffer;
  const r = await fetch(address(`${id}/${file}`, wantStudio && (await studioList()).has(id) ? 'library-hq' : 'library'), { priority: file.endsWith('.json') ? 'auto' : 'low' }); // what is on screen goes first
  if (!r.ok) throw new Error(`No se encuentra ${id}/${file}`);
  return r.arrayBuffer();
}

/** The list of notes of an instrument (small: the audio comes later). */
export function openInstrument(id) {
  if (loaded.has(id)) return Promise.resolve(loaded.get(id));
  if (!libraryEntry(id)) return Promise.resolve(null);
  if (!loading.has(id)) {
    loading.set(id, bytesOf(id, 'index.json').then((b) => {
      const inst = { zones: JSON.parse(new TextDecoder().decode(b)).zones };
      loaded.set(id, inst);
      return inst;
    }).finally(() => loading.delete(id)));
  }
  return loading.get(id);
}
/** For tests and tools: hand over an instrument and its audio directly. */
export function putInstrument(id, zones, buffers = {}) {
  loaded.set(id, { zones });
  for (const [file, buffer] of Object.entries(buffers)) samples.set(`${id}/${file}`, { buffer, bytes: 0, used: 0 });
}

const inBand = (z, v) => v >= z.v0 && (v < z.v1 || z.v1 >= 1);

/**
 * Notes that may answer to a key and a strength, one list per microphone (one take each).
 * A key outside the recorded range uses the closest recorded note.
 */
export function zonesFor(zones, { art, piece, midi, vel }) {
  let list = piece ? zones.filter((z) => z.p === piece) : zones.filter((z) => z.a === art);
  if (!list.length && !piece) list = zones.filter((z) => z.a === zones[0]?.a);
  if (!list.length) return [];
  if (!piece) {
    let hit = list.filter((z) => midi >= z.lo && midi <= z.hi);
    if (!hit.length) {
      const near = list.reduce((a, b) => (Math.abs(b.k - midi) < Math.abs(a.k - midi) ? b : a)).k;
      hit = list.filter((z) => z.k === near);
    }
    list = hit;
  }
  const strong = list.filter((z) => inBand(z, vel));
  if (strong.length) return strong;
  const top = list.reduce((a, b) => (Math.abs(b.v0 - vel) < Math.abs(a.v0 - vel) ? b : a)).v0;
  return list.filter((z) => z.v0 === top);
}

export const sampleOf = (id, file) => {
  const s = samples.get(`${id}/${file}`);
  if (s) s.used = ++clock;
  return s?.buffer ?? null;
};
/** Makes the worked-out room as loud beside the close microphone as the rooms that were really recorded (see tests). */
const ROOM_LEVEL = 0.75;
/**
 * The room of one hit for kits recorded without room microphones, made from the microphones they do have.
 * It is worked out once for each recorded hit and kept with the other samples.
 */
export function roomSample(id, zones) {
  const parts = zones.map((z) => [sampleOf(id, z.f), z]).filter(([b]) => b);
  if (!parts.length) return null;
  const file = `~sala/${parts.map(([, z]) => z.f).sort().join('+')}`;
  const known = sampleOf(id, file);
  if (known) return known;
  const rate = parts[0][0].sampleRate;
  const dry = new Float32Array(Math.max(...parts.map(([b]) => b.length)));
  for (const [b, z] of parts) {
    const gain = (10 ** (z.g / 20) * (z.m === 'aire' && parts.length > 1 ? 0.75 : 1) * ROOM_LEVEL) / b.numberOfChannels;
    for (let c = 0; c < b.numberOfChannels; c++) {
      const x = b.getChannelData(c);
      for (let i = 0; i < x.length; i++) dry[i] += x[i] * gain;
    }
  }
  const wet = roomOf(dry, rate);
  const buffer = new AudioBuffer({ numberOfChannels: 2, length: wet[0].length, sampleRate: rate });
  wet.forEach((x, c) => buffer.copyToChannel(x, c));
  samples.set(`${id}/${file}`, { buffer, bytes: buffer.length * 8, used: ++clock });
  return buffer;
}
/** Whether a piece of a kit was recorded with room microphones. */
export const hasRoom = (zones, piece) => zones.some((z) => z.p === piece && z.m === 'sala');

export const zonesOf = (id) => loaded.get(id)?.zones ?? null;

/** Load one recorded note. Resolves to its buffer, or null when it cannot be read. */
export function loadSample(id, file) {
  const key = `${id}/${file}`;
  if (samples.has(key)) return Promise.resolve(sampleOf(id, file));
  if (failed.has(key)) return Promise.resolve(null);
  if (!pending.has(key)) {
    pending.set(key, (async () => {
      try {
        decoder ??= new OfflineAudioContext(2, 1, 48000);
        const buffer = await decoder.decodeAudioData(await bytesOf(id, file));
        samples.set(key, { buffer, bytes: buffer.length * buffer.numberOfChannels * 4, used: ++clock });
        return buffer;
      } catch {
        failed.add(key);
        return null;
      } finally {
        pending.delete(key);
      }
    })());
  }
  return pending.get(key);
}
/** Forget past failures: the network or the folder may be back. */
export const retryLibrary = () => failed.clear();

async function loadAll(list, onProgress) {
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < list.length) {
      const [id, file] = list[next++];
      await loadSample(id, file);
      onProgress?.(++done / list.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, list.length) }, worker));
}

/** Audio files a song needs right now, from the notes and hits written in it. */
export async function neededSamples(p) {
  const files = new Map();
  const want = (id, zones) => zones.forEach((z) => files.set(`${id}/${z.f}`, [id, z.f]));
  for (const t of p.tracks) {
    if (t.type === 'synth' && t.synth.engine === 'library') {
      const inst = await openInstrument(t.synth.lib).catch(() => null);
      if (!inst) continue;
      const seen = new Set();
      for (const pattern of Object.values(p.patterns)) {
        for (const n of pattern.notes[t.id] ?? []) {
          const midi = n.pitch + 12 * t.synth.octave;
          const art = n.x?.art ?? t.synth.art;
          const key = `${art}:${midi}:${Math.round(n.velocity * 50)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          want(t.synth.lib, zonesFor(inst.zones, { art, midi, vel: n.velocity }));
          // The bands beside this one: their loudness is needed to go from one to the other without a step.
          if (t.synth.fraseo > 0) for (const z of zonesFor(inst.zones, { art, midi, vel: n.velocity }).slice(0, 1)) for (const vel of [z.v0 - 0.02, Math.min(1, z.v1) + 0.02]) if (vel > 0 && vel < 1) want(t.synth.lib, zonesFor(inst.zones, { art, midi, vel }).slice(0, 1));
          if (t.synth.seccion > 0) for (const by of [-4, -3, -2, -1, 1, 2, 3, 4]) want(t.synth.lib, zonesFor(inst.zones, { art, midi: midi + by, vel: n.velocity }));
          if (t.synth.double > 0) want(t.synth.lib, zonesFor(inst.zones, { art, midi: midi + 1, vel: n.velocity }));
        }
      }
    } else if (t.type === 'drum' && t.drumParams.kit) {
      const inst = await openInstrument(t.drumParams.kit).catch(() => null);
      const piece = t.drumParams.piece ?? t.kind;
      if (!inst) continue;
      const hits = new Set(Object.values(p.patterns).flatMap((x) => (x.drums[t.id] ?? []).filter((v) => v > 0)));
      for (const v of hits) for (let k = 0; k <= 4; k++) want(t.drumParams.kit, zonesFor(inst.zones, { piece, vel: v * (1 - (t.drumParams.humanVel * k) / 4) }));
      if (t.drumParams.vivo > 0) for (const v of hits) for (const d of [-0.09, 0.09]) want(t.drumParams.kit, zonesFor(inst.zones, { piece, vel: Math.min(0.99, Math.max(0.02, v + d)) }));
      want(t.drumParams.kit, zonesFor(inst.zones, { piece, vel: 0.9 }));
    }
  }
  return [...files.values()];
}

/** Work out the rooms a song asks for before it plays, a few milliseconds at a time. */
async function prepareRooms(p, need) {
  const here = new Set(need.map(([id, file]) => `${id}/${file}`));
  let last = performance.now();
  for (const t of p.tracks) {
    const { kit, simulada, aplaste, piece = t.kind } = t.drumParams ?? {};
    const zones = kit && (simulada > 0 || aplaste > 0) ? zonesOf(kit) : null;
    if (!zones || hasRoom(zones, piece)) continue;
    const takes = new Map();
    for (const z of zones) if (z.p === piece && here.has(`${kit}/${z.f}`)) takes.set(`${z.v0}:${z.r}`, [...(takes.get(`${z.v0}:${z.r}`) ?? []), z]);
    for (const hit of takes.values()) {
      roomSample(kit, hit);
      if (performance.now() - last > 12) { await new Promise((ok) => setTimeout(ok)); last = performance.now(); }
    }
  }
}

/** Get everything a song plays into memory. */
export async function prepareLibrary(p, onProgress) {
  const need = await neededSamples(p);
  const missing = need.filter(([id, file]) => !samples.has(`${id}/${file}`));
  if (missing.length) await loadAll(missing, onProgress);
  await prepareRooms(p, need);
  tidy(new Set(need.map(([id, file]) => `${id}/${file}`)));
  return { total: need.length, missing: need.filter(([id, file]) => !samples.has(`${id}/${file}`)).length };
}

/** Everything one articulation or drum piece may play, so that a keyboard finds it ready. */
export async function warmUp(id, { art, piece } = {}, onProgress) {
  const inst = await openInstrument(id).catch(() => null);
  if (!inst) return false;
  const list = inst.zones.filter((z) => (piece ? z.p === piece : z.a === (art ?? inst.zones[0].a)));
  // The middle strength of every key first: the instrument plays at once and gets richer as the rest arrives.
  const order = [...list].sort((a, b) => Number(!inBand(a, 0.8)) - Number(!inBand(b, 0.8)) || a.r - b.r);
  await loadAll(order.map((z) => [id, z.f]), onProgress);
  return true;
}

/** Drop what has not been used for longest once the memory limit is passed. */
function tidy(keep) {
  let total = 0;
  for (const s of samples.values()) total += s.bytes;
  if (total <= KEEP) return;
  for (const [key, s] of [...samples].filter(([key]) => !keep.has(key)).sort((a, b) => a[1].used - b[1].used)) {
    samples.delete(key);
    total -= s.bytes;
    if (total <= KEEP * 0.8) break;
  }
}

/** Whether something can sound right now for a key and a strength. */
export function zonesReady(id, want) {
  const zones = zonesOf(id);
  return Boolean(zones) && zonesFor(zones, want).some((z) => samples.has(`${id}/${z.f}`));
}
/** Bring what one note needs. Resolves true when at least one recording arrived. */
export async function fetchZones(id, want) {
  const inst = await openInstrument(id).catch(() => null);
  if (!inst) return false;
  const got = await Promise.all(zonesFor(inst.zones, want).map((z) => loadSample(id, z.f)));
  return got.some(Boolean);
}
