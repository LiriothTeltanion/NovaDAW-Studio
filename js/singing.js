// «Cantar» in the piano roll: from the line of a voice to notes of the pattern. Pure: no page, no microphone.
import { understand } from './humsong.js';
import { heardNotes } from './humsong/listen.js';
import { bestOctave, registerOf } from './humsong/play.js';
import { libraryEntry } from './library/bank.js';
import { normalizeExpression } from './notedetail.js';
import { MAX_BARS, MAX_STEPS, STEPS_PER_BAR, TICKS } from './project.js';
import { clamp } from './util.js';

const RANGE = { bass: [24, 60, 28, 48], pad: [36, 96, 52, 76], keys: [28, 100, 52, 80], arp: [36, 100, 57, 84], bells: [48, 108, 67, 91], guitar: [40, 88, 50, 76] };
const tick = (v) => Math.round(v * TICKS) / TICKS;

/** Where the instrument of a track sounds best, described the way `bestOctave` reads it. */
export function seatOf(track) {
  const own = track.synth?.engine === 'library' ? libraryEntry(track.synth.lib) : null;
  if (own) return own;
  const [lo, hi, low, high] = RANGE[track.kind] ?? [36, 100, 60, 84];
  return { id: track.id, lo, hi, best: [low, high] };
}

export const SING = { grid: 1, scale: true, octave: 'auto', feeling: true };

/**
 * @param {object} line from `hearLine`
 * @param {{ bpm: number, key: number, mode: string, lead?: number, steps?: number, track: object }} song `lead`: seconds of the recording before the first step
 * @param {{ grid?: number, scale?: boolean, octave?: 'auto'|number, feeling?: boolean }} how `grid` 0 keeps it as it was sung
 * @returns {{ pitch: number, step: number, length: number, velocity: number, x?: object }[]}
 */
export function sungNotes(line, { bpm, key, mode, lead = 0, steps = MAX_STEPS, track }, how = {}) {
  const { grid, scale, octave, feeling } = { ...SING, ...how };
  const heard = heardNotes(line).filter((n) => n.end > lead);
  if (!heard.length) return [];
  const found = scale ? heard : heard.map((n) => ({ ...n, fixed: true })); // «fixed» notes stay out of the scale's reach
  const got = understand(line, found, { bpm, first: lead, key, mode, grid, strict: scale });
  const seat = seatOf(track);
  const up = 12 * (octave === 'auto' ? bestOctave(got.notes, seat) : octave);
  const top = Math.max(...got.notes.map((n) => n.level), 1e-6);
  const out = [];
  for (const n of got.notes) {
    const step = tick(n.step);
    if (step >= steps) break;
    let pitch = n.pitch + up;
    while (octave === 'auto' && pitch < seat.lo) pitch += 12;
    while (octave === 'auto' && pitch > seat.hi) pitch -= 12;
    const under = clamp(20 * Math.log10(n.level / top), -24, 0);
    const note = { pitch: clamp(pitch, 21, 108), step, length: Math.max(0.25, tick(Math.min(n.length, steps - step))), velocity: feeling ? Math.round(clamp(0.95 + under * 0.024, 0.3, 1) * 100) / 100 : 0.8 };
    const x = feeling ? normalizeExpression({ vib: Math.min(60, n.vibrato?.cents ?? 0), bend: n.bend, fall: n.phraseEnd ? n.fall : 0 }) : null;
    if (x) note.x = x;
    out.push(note);
  }
  return out;
}

/** Make a pattern longer; what it already had goes round again, so the band does not stop under the new bars. */
export function growPattern(pattern, bars, except = null) {
  const before = pattern.bars * STEPS_PER_BAR;
  const after = Math.min(MAX_BARS, bars) * STEPS_PER_BAR;
  if (after <= before) return pattern;
  for (const [id, list] of Object.entries(pattern.drums)) if (id !== except) for (let s = before; s < after; s++) list[s] = list[s % before] ?? 0;
  // Rolls and the detail of a hit are kept by step number, only where there is something to say.
  for (const [id, own] of [...Object.entries(pattern.rolls ?? {}), ...Object.entries(pattern.detail ?? {})]) {
    if (id === except) continue;
    for (const [k, v] of Object.entries(own)) for (let s = Number(k) + before; Number(k) < before && s < after; s += before) own[s] = structuredClone(v);
  }
  for (const [id, notes] of Object.entries(pattern.notes)) {
    if (id === except) continue;
    const own = notes.filter((n) => n.step < before);
    for (let at = before; at < after; at += before) for (const n of own) if (n.step + at < after) notes.push({ ...structuredClone(n), step: tick(n.step + at), length: Math.min(n.length, after - n.step - at) });
  }
  for (const lane of pattern.automation ?? []) if (Array.isArray(lane.values)) for (let s = before; s < after; s++) lane.values[s] = lane.values[s % before];
  pattern.bars = after / STEPS_PER_BAR;
  return pattern;
}
