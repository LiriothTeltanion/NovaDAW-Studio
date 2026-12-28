// What a song keeps about a VST3 plugin, and the work list its notes turn into. Pure data, no audio here.
import { centsOf } from '../tuning.js';
import { frozenAt } from '../frozen.js';
import { clamp, stepSeconds } from '../util.js';
import { layersOf, usable } from './expression.js';

export const RATE = 48000;
export const TAIL = 8; // seconds a sound may ring after its last bar
export const MAX_EFFECTS = 4;
const STEPS_PER_BAR = 16;
const GATE = 0.95;

const short = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
export const isPluginId = (v) => typeof v === 'string' && /^[0-9A-F]{32}$/.test(v);
export const isHash = (v) => typeof v === 'string' && /^[0-9a-f]{28}$/.test(v);

/** A plugin inside a song: which one it is and the fingerprint of its saved sound. */
export function normalizeRef(raw) {
  if (!isPluginId(raw?.id)) return null;
  return { id: raw.id, name: short(raw.name, 80) || 'Plugin', vendor: short(raw.vendor, 80), state: isHash(raw.state) ? raw.state : null };
}

export function normalizeEffects(raw) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const list = raw.map((x) => {
    const ref = normalizeRef(x);
    if (!ref || !/^[\w-]{1,40}$/.test(x.uid ?? '') || seen.has(x.uid)) return null;
    seen.add(x.uid);
    return { uid: x.uid, ...ref, on: x.on !== false };
  }).filter(Boolean).slice(0, MAX_EFFECTS);
  return list.length ? list : null;
}

export const effectsOf = (t) => (t.vstfx ?? []).filter((x) => x.on);
export const usesPlugin = (t) => t.synth?.engine === 'vst' || Boolean(t.vstfx?.length);
/** Every plugin of a song, instruments and effects. */
export const pluginsOf = (p) => p.tracks.flatMap((t) => [t.synth?.engine === 'vst' ? t.synth.vst : null, ...(t.vstfx ?? [])]).filter(Boolean);

// ---------- fingerprints ----------

function mix(h, data) {
  let [a, b] = h;
  for (let i = 0; i < data.length; i++) {
    const c = typeof data === 'string' ? data.charCodeAt(i) : data[i];
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return [a, b];
}
const settle = ([x, y]) => {
  let a = Math.imul(x ^ (x >>> 16), 2246822507) ^ Math.imul(y ^ (y >>> 13), 3266489909);
  const b = Math.imul(y ^ (y >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  a >>>= 0;
  return a.toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
};
/** Fingerprint of a text or some bytes: 28 hexadecimal digits. It names things; it does not protect them. */
export function fingerprint(data) {
  const one = settle(mix([0xdeadbeef, 0x41c6ce57], data));
  const two = settle(mix([0x9e3779b9 ^ data.length, 0x2545f491], data));
  return one + two.slice(0, 12);
}

// ---------- notes → work ----------

const swingOf = (step, swing, sps) => (step % 2 === 1 ? swing * sps : 0); // the same rule as the sequencer

/** One turn of a pattern on an instrument track, or null when it has no notes. `end` is where its clip stops. */
function turnOf(p, t, pattern, start, local, steps, end, silent) {
  const sps = stepSeconds(p.bpm);
  const octave = 12 * (t.synth?.octave ?? 0);
  const notes = [];
  for (const n of pattern.notes[t.id] ?? []) {
    const into = n.step - local;
    if (into < 0 || into >= steps) continue;
    const step = start + Math.floor(into);
    if (silent(step)) continue;
    const time = into * sps + swingOf(step, p.swing, sps);
    const length = Math.min(n.length, end - start - into);
    const pitch = n.pitch + octave;
    if (pitch < 0 || pitch > 127) continue;
    notes.push([Math.round(time * RATE), Math.round((time + Math.max(0.05, length * GATE) * sps) * RATE), pitch, Math.round(clamp(n.velocity, 0.01, 1, 0.8) * 1e4) / 1e4]);
    const off = centsOf(t.tuning, n.pitch);
    const x = usable(off ? { ...n.x, off } : n.x);
    if (x) notes.at(-1).push(x);
  }
  return notes.length ? { start, steps, notes: notes.sort((a, b) => a[0] - b[0] || a[2] - b[2]) } : null;
}

/**
 * What an instrument track plays, one entry per turn of a pattern:
 * { start (step), steps, notes: [[from, to, pitch, velocity, expression?]…] in frames from that step }.
 * Turns with the same notes share their audio, wherever they are in the song.
 */
export function turnsOf(p, t, mode) {
  const out = [];
  const turn = (...where) => { const x = turnOf(p, t, ...where); if (x) out.push(x); };
  if (mode === 'pattern') {
    const pattern = p.patterns[p.currentPattern];
    if (pattern) turn(pattern, 0, 0, pattern.bars * STEPS_PER_BAR, Infinity, () => false);
    return out;
  }
  for (const c of p.clips) {
    const pattern = c.track === t.id && !c.mute && !c.takes ? p.patterns[c.pattern] : null;
    if (!pattern) continue;
    const size = pattern.bars * STEPS_PER_BAR;
    const end = c.start + c.length;
    let local = (c.offset ?? 0) % size;
    for (let step = c.start; step < end;) {
      const steps = Math.min(size - local, end - step);
      turn(pattern, step, local, steps, end, (at) => frozenAt(p, t, at));
      step += steps;
      local = 0;
    }
  }
  return out;
}

/** Turn of a looping clip that sounds at a step: where it starts, and the step of the pattern it starts from. */
export function turnAt(p, clip, step) {
  if (clip.takes) return { start: clip.start, local: 0, steps: clip.length };
  const size = p.patterns[clip.pattern].bars * STEPS_PER_BAR;
  const offset = (clip.offset ?? 0) % size;
  const into = step - clip.start;
  return into < size - offset ? { start: clip.start, local: offset, steps: size - offset } : { start: step - ((into + offset) % size), local: 0, steps: size };
}
/** Notes of a turn that nobody has cut yet: a loop launched by hand goes on until another one takes its place. */
export const openTurn = (p, t, pattern, { start, local, steps }) => turnOf(p, t, pattern, start, local, steps, Infinity, () => false);

/** The order for the plugin and the name its audio is kept under. With expression, one order per layer. */
export function instrumentWork(p, t, { steps, notes }) {
  const { id: plugin, state } = t.synth.vst;
  const work = (list, cents) => {
    const job = { plugin, tempo: p.bpm, rate: RATE, frames: Math.round(steps * stepSeconds(p.bpm) * RATE), tail: TAIL, notes: list, ...(cents ? { cents } : {}) };
    return { job, state, key: fingerprint(JSON.stringify(['i1', job, state])) };
  };
  if (!notes.some((n) => n[4])) return work(notes);
  const layers = layersOf(notes, RATE).map(({ notes: list, cents, marks }) => ({ ...work(list, cents), ...(marks ? { marks } : {}) }));
  return { layers, state, key: fingerprint(JSON.stringify(['x1', layers.map((l) => [l.key, l.marks ?? 0])])) };
}

/** The same text for the same settings: a song that was saved and opened again keeps its order of keys, or its blanks, no longer. */
const steady = (key, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).filter((k) => x[k] !== null && x[k] !== false && x[k] !== undefined).sort().map((k) => [k, x[k]])) : x);

/** Everything that changes what a track sends to its effects, as text. Other tracks and its mixer do not matter. */
export function trackSignature(p, t, mode) {
  const own = (o) => o?.[t.id] ?? null;
  const ids = new Set(mode === 'pattern' ? [p.currentPattern] : p.clips.filter((c) => c.track === t.id).map((c) => c.pattern));
  const { mixer, fx, vstfx, name, color, icon, group, ...source } = t;
  return JSON.stringify([
    'e2', mode, p.bpm, p.swing, p.tracks.indexOf(t), source, // the place among the tracks seeds the small random touches
    vstfx.filter((x) => x.on).map((x) => [x.id, x.state]),
    [...ids].sort().map((id) => { const x = p.patterns[id]; return x && [id, x.bars, own(x.notes), own(x.drums), own(x.rolls), own(x.detail), x.automation.filter((l) => l.target.startsWith(`${t.id}.`))]; }),
    mode === 'song' && [p.clips.filter((c) => c.track === t.id), p.curves.filter((c) => c.target.startsWith(`${t.id}.`)), Math.max(0, ...p.clips.map((c) => c.start + c.length))],
    ...(t.synth?.engine === 'vst' && [...ids].some((id) => p.patterns[id]?.notes[t.id]?.some((n) => usable(n.x))) ? ['x1'] : []), // its slides reach the plugin since 0.5.1
    ...(t.synth?.engine === 'vst' && t.tuning ? ['t1'] : []), // and its tuning since 0.7.0
  ], steady);
}
