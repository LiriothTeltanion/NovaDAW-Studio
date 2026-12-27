// Tools for the notes of a pattern: quantize, arpeggiate, chop, strum and force. Pure functions:
// they take the note list and the indexes to work on, and return a new list plus the new indexes.
// All randomness comes from a seed, so what is previewed is exactly what gets applied.
import { rngFrom } from './rand.js';
import { MAX_STEPS, TICKS } from './project.js';
import { clamp } from './util.js';

export const MAX_NOTES = 4096;
const TOP = 96; // highest note the piano roll can show
const EPS = 1e-6;
const tick = (v) => Math.round(v * TICKS) / TICKS;
const spread = (random) => random() * 2 - 1;

const tidy = (n, total) => ({
  ...n,
  step: tick(clamp(n.step, 0, total - 0.25)),
  length: tick(clamp(n.length, 0.25, MAX_STEPS)),
  velocity: Math.round(clamp(n.velocity, 0.05, 1) * 1000) / 1000,
});

/** Replace the picked notes by the ones `make` returns; the rest stay where they are. */
function rebuild(notes, picks, total, make) {
  const chosen = new Set(picks);
  const rest = notes.filter((_, i) => !chosen.has(i));
  const made = make(picks.map((i) => notes[i]).filter(Boolean)).map((n) => tidy(n, total));
  const list = [...rest.map((n) => ({ ...n })), ...made];
  return { notes: list, picks: made.map((_, i) => rest.length + i), full: list.length > MAX_NOTES };
}

/** Change the picked notes one by one, keeping their order. */
function each(notes, picks, total, change) {
  const chosen = new Set(picks);
  return { notes: notes.map((n, i) => (chosen.has(i) ? tidy(change({ ...n }), total) : { ...n })), picks: [...picks], full: false };
}

/** Nearest line of a grid whose every second line is delayed by `swing` (0–0.5 of a cell). */
export function gridTarget(step, grid, swing = 0) {
  const near = Math.round(step / grid);
  let best = near * grid;
  let distance = Infinity;
  for (const k of [near - 1, near, near + 1]) {
    if (k < 0) continue;
    const line = (k + (k % 2 ? swing : 0)) * grid;
    if (Math.abs(line - step) < distance - EPS) [best, distance] = [line, Math.abs(line - step)];
  }
  return best;
}

/**
 * Pull notes towards the grid.
 * @param {object} o grid (steps), strength 0–1, swing 0–0.5, ends (also the note ends), margin (steps
 *   around the line that are left alone), time (looseness, in steps), force (looseness, 0–1), seed
 */
export function quantize(notes, picks, { grid, strength = 1, swing = 0, ends = false, margin = 0, time = 0, force = 0, seed = 1, total }) {
  const random = rngFrom(seed);
  const pull = (v) => {
    const to = gridTarget(v, grid, swing);
    return Math.abs(to - v) <= margin + EPS ? v : v + (to - v) * strength;
  };
  return each(notes, picks, total, (n) => {
    const loose = spread(random) * time;
    const touch = spread(random) * force;
    const start = Math.max(0, pull(n.step));
    // A short note must not vanish when both of its sides go to the same line.
    if (ends) n.length = Math.max(Math.min(n.length, grid) * 0.5, pull(n.step + n.length) - start);
    n.step = start + loose;
    n.velocity += touch;
    return n;
  });
}

export const ARP_ORDERS = { up: 'Subir', down: 'Bajar', updown: 'Subir y bajar', random: 'Al azar' };

/** Notes that belong together: each group is a run of notes that overlap in time. */
function overlapping(notes) {
  const groups = [];
  for (const n of [...notes].sort((a, b) => a.step - b.step || a.pitch - b.pitch)) {
    const last = groups.at(-1);
    if (last && n.step < last.end - EPS) {
      last.notes.push(n);
      last.end = Math.max(last.end, n.step + n.length);
    } else groups.push({ start: n.step, end: n.step + n.length, notes: [n] });
  }
  return groups;
}

/** Turn chords into a line that runs through the pitches held at each moment. */
export function arpeggiate(notes, picks, { rate, order = 'up', octaves = 1, gate = 0.8, seed = 1, total }) {
  const random = rngFrom(seed);
  return rebuild(notes, picks, total, (own) => {
    const out = [];
    const sung = new Set();
    for (const g of overlapping(own)) {
      let held = '';
      let line = [];
      let at = 0;
      let last = null;
      const end = Math.min(g.end, total);
      for (let k = 0; g.start + k * rate < end - 0.2; k++) {
        const step = g.start + k * rate;
        // Notes of a strummed chord arrive slightly apart: they count from the first hit.
        const now = g.notes.filter((n) => n.step <= step + Math.min(rate / 2, 0.5) && n.step + n.length > step + 0.05);
        if (!now.length) continue;
        const key = now.map((n) => `${n.pitch}:${n.step}`).join();
        if (key !== held) {
          held = key;
          at = 0;
          const unique = [...new Map(now.map((n) => [n.pitch, n])).values()].sort((a, b) => a.pitch - b.pitch);
          line = Array.from({ length: octaves }, (_, o) => unique.map((n) => ({ from: n, pitch: n.pitch + 12 * o }))).flat().filter((x) => x.pitch <= TOP);
          if (!line.length) line = unique.map((n) => ({ from: n, pitch: n.pitch }));
          if (order === 'down') line.reverse();
          if (order === 'updown' && line.length > 2) line = [...line, ...line.slice(1, -1).reverse()];
        }
        let next = line[at++ % line.length];
        if (order === 'random') {
          const choice = line.length > 1 ? line.filter((x) => x !== last) : line;
          next = choice[Math.floor(random() * choice.length)];
        }
        last = next;
        const { syl, ...note } = next.from;
        // A syllable is sung once, on the first note that comes from it.
        if (syl && !sung.has(next.from)) note.syl = syl;
        sung.add(next.from);
        out.push({ ...note, pitch: next.pitch, step, length: Math.max(0.25, Math.min(rate, end - step) * gate) });
      }
    }
    return out;
  });
}

/** Cut each note into equal pieces, with an accent every `accent` pieces (0 = all the same). */
export function chop(notes, picks, { rate, accent = 0, gate = 1, total }) {
  return rebuild(notes, picks, total, (own) => own.flatMap((n) => {
    const { syl, ...rest } = n;
    const end = Math.min(n.step + n.length, Math.max(total, n.step + 0.25));
    const out = [];
    for (let k = 0; k === 0 || n.step + k * rate < end - 0.2; k++) {
      const step = n.step + k * rate;
      out.push({ ...rest, step, length: Math.max(0.25, Math.min(rate, end - step) * gate), velocity: accent && k % accent ? n.velocity * 0.7 : n.velocity });
    }
    if (syl) out[0].syl = syl;
    return out;
  }));
}

export const STRUM_WAYS = { down: 'Hacia abajo', up: 'Hacia arriba', alternate: 'Alternar' };

/**
 * Spread the notes of each chord like a hand across the strings.
 * @param {object} o span (steps from first to last), way (down: low to high), curve -1–1
 *   (starts slow or fast), fade 0–1 (how much force the last string loses)
 */
export function strum(notes, picks, { span, way = 'down', curve = 0, fade = 0, total }) {
  const chords = [];
  for (const i of [...picks].filter((k) => notes[k]).sort((a, b) => notes[a].step - notes[b].step)) {
    const last = chords.at(-1);
    if (last && notes[i].step - notes[last[0]].step <= 0.5 + EPS) last.push(i);
    else chords.push([i]);
  }
  const moves = new Map();
  let turn = 0;
  for (const c of chords) {
    if (c.length < 2) continue;
    const up = way === 'up' || (way === 'alternate' && turn % 2 === 1);
    turn += 1;
    const from = notes[c[0]].step;
    c.sort((a, b) => (notes[a].pitch - notes[b].pitch) * (up ? -1 : 1)).forEach((i, k) => {
      const x = k / (c.length - 1);
      moves.set(i, { step: from + span * x ** (2 ** -curve), force: 1 - fade * x });
    });
  }
  const out = notes.map((n, i) => {
    const m = moves.get(i);
    if (!m) return { ...n };
    return tidy({ ...n, step: m.step, length: n.step + n.length - m.step, velocity: n.velocity * m.force }, total);
  });
  return { notes: out, picks: [...picks], full: false, chords: turn };
}

/** Random force inside a range. */
export function randomForce(notes, picks, { from, to, seed = 1, total }) {
  const random = rngFrom(seed);
  const [low, high] = from < to ? [from, to] : [to, from];
  return each(notes, picks, total, (n) => ({ ...n, velocity: low + random() * (high - low) }));
}
