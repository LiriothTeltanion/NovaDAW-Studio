// Tempo, first beat and key of a sung line, and its notes on the grid of the song.
import { chordMode } from '../chords.js';
import { scaleClasses } from '../theory.js';

const pc = (n) => ((n % 12) + 12) % 12;
/** Where attacks fall inside a beat, in quarters of it: most on the beat, many on the half. */
const PLACES = [0.52, 0.09, 0.28, 0.09];
const SPREAD = 0.024; // seconds a careful singer misses the beat by
const LOOSE = 0.02; // share of attacks that fall anywhere

/** How well a beat explains some attacks: log-likelihood of a steady stream of notes with that beat. */
function beatScore(times, weights, beat, first) {
  let score = 0;
  const quarter = beat / 4;
  for (let i = 0; i < times.length; i++) {
    const at = (times[i] - first) / quarter;
    const near = Math.round(at);
    const off = (at - near) * quarter;
    const place = ((near % 4) + 4) % 4;
    score += weights[i] * Math.log(PLACES[place] * Math.exp(-0.5 * (off / SPREAD) ** 2) / SPREAD / 2.507 + LOOSE / beat);
  }
  return score;
}

/**
 * Tempo and beat of a list of attacks in seconds.
 * @returns {{ bpm: number, beat: number, first: number, sure: number }} `first` is one beat; `sure` 0–1
 */
export function findPulse(times, { low = 58, high = 190, weights = times.map(() => 1), fixed = null, hint = null } = {}) {
  if (times.length < 2) return { bpm: fixed ?? 100, beat: 60 / (fixed ?? 100), first: times[0] ?? 0, sure: 0 };
  const span = times.at(-1) - times[0];
  const start = times[0];
  // Humming over an open song: its tempo wins when both explain what was sung.
  const home = (bpm) => (hint ? 5 * Math.exp(-0.5 * (Math.log2(bpm / hint) / 0.07) ** 2) : 0);
  let best = null;
  let other = -Infinity;
  const look = (bpm) => {
    const beat = 60 / bpm;
    // A melody has about one note per beat; very fast or slow beats need better proof.
    const prior = -(0.95 * span) / beat + times.length * Math.log(0.95) - 2.2 * (Math.log2(bpm / 112) / 0.6) ** 2 + home(bpm);
    let top = null;
    for (let k = 0; k < 20; k++) {
      const first = start + (k / 20) * beat;
      const score = beatScore(times, weights, beat, first) + prior;
      if (!top || score > top.score) top = { bpm, beat, first, score };
    }
    return top;
  };
  if (fixed) best = look(fixed);
  else {
    const step = 1 + Math.min(0.006, 0.012 / Math.max(2, span));
    for (let bpm = low; bpm <= high; bpm *= step) {
      const r = look(bpm);
      if (!best || r.score > best.score) { if (best && Math.abs(r.bpm / best.bpm - 1) > 0.05) other = Math.max(other, best.score); best = r; } else if (Math.abs(r.bpm / best.bpm - 1) > 0.05) other = Math.max(other, r.score);
    }
  }
  // Fine adjustment around the winner.
  for (let size = 0.004; size > 0.0001; size /= 2) for (const [db, df] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const bpm = fixed ?? best.bpm * (1 + db * size);
    const first = best.first + df * size * best.beat * 4;
    const score = beatScore(times, weights, 60 / bpm, first) - 2.2 * (Math.log2(bpm / 112) / 0.6) ** 2 - (0.95 * span * bpm) / 60 + times.length * Math.log(0.95) + home(bpm);
    if (score > best.score) best = { bpm, beat: 60 / bpm, first, score };
  }
  const sure = Number.isFinite(other) ? Math.max(0, Math.min(1, (best.score - other) / 8)) : fixed ? 1 : 0;
  return { bpm: best.bpm, beat: best.beat, first: best.first, sure };
}

/** Which beat starts the bar: long, loud notes and beginnings of phrases mark it. Returns the time of a bar line. */
export function findBar(notes, { beat, first }) {
  const top = Math.max(...notes.map((n) => n.level ?? 1), 1e-6);
  const score = [0, 0, 0, 0];
  notes.forEach((n, i) => {
    const at = (n.start - first) / beat;
    const near = Math.round(at);
    if (Math.abs(at - near) > 0.2) return;
    const place = ((near % 4) + 4) % 4;
    const held = Math.min(3, ((notes[i + 1]?.start ?? n.end + beat) - n.start) / beat);
    const accent = held * (0.6 + 0.4 * ((n.level ?? 1) / top));
    score[place] += accent;
    score[(place + 2) % 4] += accent * 0.35;
    if (i && notes[i - 1].phraseEnd) score[place] += 0.6;
  });
  const start = Math.round((notes[0].start - first) / beat);
  const place = ((start % 4) + 4) % 4;
  const norm = notes.length ** 0.5;
  score[place] += 1.15 * norm;
  score[(place + 3) % 4] -= 0.2 * norm;
  const bar = score.indexOf(Math.max(...score));
  let t = first + bar * beat;
  while (t > notes[0].start + beat * 0.3) t -= 4 * beat;
  while (t + 4 * beat <= notes[0].start + beat * 0.3) t += 4 * beat;
  return t;
}

/** Beats that follow the singer: the clock leans a little towards every attack it recognises. */
export function followBeats(times, { beat, first }) {
  const marks = [];
  let period = beat;
  let at = first;
  while (at > times[0] - beat / 2) at -= beat;
  at += beat;
  for (const end = times.at(-1) + 2 * beat; at < end; at += period) {
    let pull = 0;
    let weight = 0;
    for (const t of times) {
      for (const [part, w] of [[0, 1], [0.5, 0.5]]) {
        const off = t - (at + part * period);
        if (Math.abs(off) < period * 0.16) { pull += off * w; weight += w; }
      }
    }
    if (weight) { at += (pull / weight) * 0.55; period += (pull / weight) * 0.12; period = Math.min(beat * 1.35, Math.max(beat * 0.74, period)); }
    marks.push(at);
  }
  return marks;
}

/** Position in steps of a moment, on a steady clock or on beats that were followed. */
export function stepper({ beat, first, beats = null }) {
  if (!beats || beats.length < 2) return (t) => ((t - first) / beat) * 4;
  const zero = beats.reduce((b, t, i) => (Math.abs(t - first) < Math.abs(beats[b] - first) ? i : b), 0);
  const shift = Math.round((first - beats[zero]) / beat);
  return (t) => {
    let i = 0;
    while (i < beats.length - 2 && beats[i + 1] <= t) i++;
    return (i - zero - shift + (t - beats[i]) / (beats[i + 1] - beats[i])) * 4;
  };
}

/** Nearest place of the grid; the beat and its half win when the singer is between two places. */
export function snapStep(step, stepSeconds, grid = 1) {
  if (!grid) return Math.round(step * 24) / 24;
  let best = null;
  const base = Math.floor(step / grid) * grid;
  for (const s of [base - grid, base, base + grid, base + 2 * grid]) {
    const off = (step - s) * stepSeconds;
    const place = Number.isInteger(s) ? PLACES[((s % 4) + 4) % 4] : 0.04;
    const score = Math.log(place) - 0.5 * (off / 0.034) ** 2;
    if (!best || score > best.score) best = { s, score };
  }
  return best.s;
}

/**
 * Notes on the grid: [{ ...note, step, length, exact }] with `exact` the step as it was sung.
 * Two notes never share a place, and a short breath between two notes is closed.
 */
export function onGrid(notes, clock, { grid = 1 } = {}) {
  const at = stepper(clock);
  const secs = clock.beat / 4;
  const out = [];
  for (const n of notes) {
    const exact = at(n.start);
    let step = Math.max(0, snapStep(exact, secs, grid));
    const last = out.at(-1);
    if (last && step <= last.step) step = last.step + (grid || 0.25);
    out.push({ ...n, step, exact });
  }
  out.forEach((n, i) => {
    const next = out[i + 1];
    const g = grid || 0.25;
    const end = at(n.end);
    n.exactEnd = end;
    const gap = next ? next.start - n.end : Infinity;
    let stop = Math.round(end / g) * g;
    if (gap < 0.12) stop = next.step;
    n.length = Math.max(g, (next ? Math.min(stop, next.step) : stop) - n.step);
  });
  return out;
}

// ---------- key ----------

/** How well each degree fits a key, from listening experiments by Krumhansl and Kessler. */
const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function likeness(weight, profile, key) {
  const a = weight.reduce((s, v) => s + v, 0) / 12;
  const b = profile.reduce((s, v) => s + v, 0) / 12;
  let top = 0;
  let wa = 0;
  let wb = 0;
  for (let i = 0; i < 12; i++) {
    const x = weight[pc(i + key)] - a;
    const y = profile[i] - b;
    top += x * y;
    wa += x * x;
    wb += y * y;
  }
  return top / (Math.sqrt(wa * wb) || 1);
}

/** Key and mode of some notes ({ pitch, start, end } or { pitch, step, length }): { key, mode, sure }. */
export function findKey(notes) {
  if (!notes.length) return { key: 0, mode: 'ionian', sure: 0 };
  const weight = new Array(12).fill(0);
  notes.forEach((n, i) => { weight[pc(n.pitch)] += Math.min(1.2, n.end !== undefined ? n.end - n.start : n.length / 8) ** 0.7 * (n.phraseEnd ? 1.35 : 1) * (i === 0 ? 1.2 : 1); });
  const total = weight.reduce((a, b) => a + b, 0);
  const last = pc(notes.at(-1).pitch);
  const list = [];
  for (let key = 0; key < 12; key++) for (const [mode, profile] of [['ionian', MAJOR], ['aeolian', MINOR]]) {
    const own = scaleClasses(key, mode);
    const outside = weight.reduce((s, w, n) => s + (own.has(n) ? 0 : w), 0) / total;
    // Tunes end at home: the last note is the best witness there is.
    list.push({ key, mode, score: likeness(weight, profile, key) - 0.9 * outside + (last === key ? 0.3 : 0) + (pc(notes[0].pitch) === key ? 0.04 : 0) });
  }
  list.sort((a, b) => b.score - a.score);
  const [best, second] = list;
  const has = (degree) => weight[pc(best.key + degree)] / total;
  let mode = best.mode;
  if (mode === 'aeolian') {
    if (has(11) > 0.03 && has(10) < has(11) * 0.5) mode = 'harmonicMinor';
    else if (has(9) > 0.03 && has(8) < has(9) * 0.4) mode = 'dorian';
    else if (has(1) > 0.04 && has(2) < has(1) * 0.4) mode = 'phrygian';
  } else if (has(10) > 0.03 && has(11) < has(10) * 0.4) mode = 'mixolydian';
  else if (has(6) > 0.05 && has(5) < has(6) * 0.35) mode = 'lydian';
  return { key: best.key, mode, sure: Math.max(0, Math.min(1, (best.score - second.score) / 0.25)) };
}

/** True for a mode that sounds sad: its third is minor. */
export const isMinor = (mode) => scaleClasses(0, chordMode(mode)).has(3);
