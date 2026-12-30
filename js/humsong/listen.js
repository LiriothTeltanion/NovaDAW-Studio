// From the line of a voice to notes with their expression: when they start, how loud, vibrato, slides and breaths.
import { snapToScale } from '../theory.js';
import { HOP } from './pitch.js';

const TAU = 2 * Math.PI;
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const mean = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);
const db = (v) => 20 * Math.log10(Math.max(1e-5, v));

/** How steady each instant is, 0–1: slides say little about which note is meant. */
function steadiness(midi) {
  return Float32Array.from(midi, (v, i) => {
    if (!v) return 0;
    const a = midi[i - 2] || midi[i - 1] || v;
    const b = midi[i + 2] || midi[i + 1] || v;
    const slope = (b - a) / 4;
    return 1 / (1 + (slope / 0.11) ** 2);
  });
}

/**
 * Nobody sings exactly at 440 Hz, and long takes sink or rise: how far the singer is from the piano, instant by instant,
 * in semitones.
 */
export function tuningCurve(line, steady = steadiness(line.midi)) {
  const { midi, level } = line;
  const n = midi.length;
  const vector = (from, to) => {
    let c = 0;
    let s = 0;
    for (let i = Math.max(0, from); i < Math.min(n, to); i++) {
      if (!midi[i]) continue;
      const w = steady[i] ** 2 * Math.sqrt(level[i]);
      c += w * Math.cos(TAU * midi[i]);
      s += w * Math.sin(TAU * midi[i]);
    }
    return [c, s];
  };
  const [gc, gs] = vector(0, n);
  const whole = Math.atan2(gs, gc) / TAU;
  const every = 50;
  const nodes = [];
  for (let at = 0; at <= n + every; at += every) {
    const [c, s] = vector(at - 300, at + 300);
    // The whole take weighs in, so a stretch with few notes does not wander off.
    const own = Math.atan2(s + 0.25 * gs, c + 0.25 * gc) / TAU;
    nodes.push(own - Math.round(own - (nodes.at(-1) ?? whole)));
  }
  return Float32Array.from(midi, (_, i) => { const k = Math.floor(i / every); const x = i / every - k; return nodes[k] * (1 - x) + nodes[k + 1] * x; });
}

/** Most likely note at every instant (0 = silence): staying is free, changing costs, sliding hardly counts. */
function stairs(line, tuning, steady, change) {
  const { midi } = line;
  const n = midi.length;
  const heard = midi.filter(Boolean);
  if (!heard.length) return new Int16Array(n);
  const low = Math.floor(Math.min(...heard)) - 1;
  const size = Math.ceil(Math.max(...heard)) + 2 - low;
  const CHANGE = change;
  const BREATH = 1.6;
  let cost = new Float64Array(size + 1).fill(1e6);
  cost[size] = 0;
  const from = Array.from({ length: n }, () => new Int16Array(size + 1));
  for (let i = 0; i < n; i++) {
    let best = 0;
    for (let s = 1; s < size; s++) if (cost[s] < cost[best]) best = s;
    const next = new Float64Array(size + 1);
    const v = midi[i] ? midi[i] - tuning[i] - low : 0;
    for (let s = 0; s < size; s++) {
      let c = cost[s];
      let f = s;
      if (cost[best] + CHANGE < c) { c = cost[best] + CHANGE; f = best; }
      if (cost[size] + BREATH < c) { c = cost[size] + BREATH; f = size; }
      next[s] = c + (midi[i] ? Math.min(1.6, Math.abs(v - s)) * (0.12 + 0.88 * steady[i]) : 0.45);
      from[i][s] = f;
    }
    next[size] = Math.min(cost[size], cost[best] + BREATH) + (midi[i] ? 0.75 : 0);
    from[i][size] = cost[best] + BREATH < cost[size] ? best : size;
    cost = next;
  }
  const out = new Int16Array(n);
  let at = cost.indexOf(Math.min(...cost));
  for (let i = n - 1; i >= 0; i--) { out[i] = at === size ? 0 : at + low; at = from[i][at]; }
  return out;
}

/** Instants where the sound falls and comes back: a syllable on the same note. */
function dips(level, floor) {
  const d = Float32Array.from(level, (v) => db(Math.max(v, floor / 2)));
  const out = [];
  for (let i = 2; i < d.length - 2; i++) {
    if (d[i] > d[i - 1] || d[i] >= d[i + 1]) continue;
    let left = d[i];
    let right = d[i];
    for (let k = 1; k <= 12; k++) { left = Math.max(left, d[i - k] ?? left); right = Math.max(right, d[i + k] ?? right); }
    if (Math.min(left, right) - d[i] < 4) continue;
    let back = i;
    while (d[back] < d[i] + (right - d[i]) * 0.5) back++;
    if (out.length && i - out.at(-1).at < 6) { if (d[i] < d[out.at(-1).at]) out[out.length - 1] = { at: i, back }; } else out.push({ at: i, back });
  }
  return out;
}

/** Vibrato of a stretch: { cents, rate } from the strongest swing between 3.5 and 8.5 Hz. */
function vibratoOf(values) {
  const n = values.length;
  if (n < 24) return { cents: 0, rate: 0 };
  // Take out where the note was going, keep how it swings.
  const flat = values.map((v, i) => v - mean(values.slice(Math.max(0, i - 11), i + 12)));
  let best = { cents: 0, rate: 0 };
  let power = 0;
  for (const v of flat) power += v * v;
  for (let hz = 3.5; hz <= 8.5; hz += 0.25) {
    let c = 0;
    let s = 0;
    flat.forEach((v, i) => { c += v * Math.cos(TAU * hz * i * HOP); s += v * Math.sin(TAU * hz * i * HOP); });
    const depth = (2 * Math.hypot(c, s)) / n;
    if (depth * 100 > best.cents) best = { cents: depth * 100, rate: hz, share: (depth * depth * n) / 2 / (power || 1) };
  }
  return best.cents >= 9 && best.share > 0.42 ? { cents: Math.round(best.cents), rate: best.rate } : { cents: 0, rate: 0 };
}

/** Where the voice goes inside a note: cents from the middle of the note, at evenly spaced instants. */
function contour(line, tuning, a, b, pitch, centre) {
  const { midi } = line;
  const n = Math.max(3, Math.min(24, Math.round((b - a) / 4)));
  const at = (i) => { for (let d = 0; d < b - a; d++) for (const k of [i - d, i + d]) if (k >= a && k < b && midi[k]) return midi[k] - tuning[k] - pitch - centre; return 0; };
  const out = Array.from({ length: n }, (_, k) => {
    const i = Math.round(a + ((b - a - 1) * k) / (n - 1));
    return Math.round(((at(i - 1) + 2 * at(i) + at(i + 1)) / 4) * 100);
  });
  return out.map((v) => Math.max(-1200, Math.min(1200, v)));
}

/** Everything that can be said about one note from its stretch of the line. */
function describe(line, tuning, a, b, pitch) {
  const { midi, level } = line;
  const own = [];
  for (let i = a; i < b; i++) if (midi[i]) own.push(midi[i] - tuning[i] - pitch);
  const core = own.slice(Math.floor(own.length * 0.25), Math.ceil(own.length * 0.85));
  const centre = median(core.length ? core : own);
  const loud = [...level.slice(a, b)].sort((x, y) => x - y);
  // A slide in: how far the first instants are from where the note settles, and how long it takes.
  let slide = 0;
  if (own.length >= 9) {
    const first = median(own.slice(0, 3)) - centre;
    let settle = 0;
    while (settle < own.length && Math.abs(own[settle] - centre) > Math.max(0.3, Math.abs(first) * 0.3)) settle++;
    if (Math.abs(first) > 0.45 && settle >= 3 && settle < own.length * 0.7) slide = Math.round(first * 100);
  }
  let drop = 0;
  if (own.length >= 16) {
    const last = median(own.slice(-3)) - centre;
    const before = median(own.slice(-12, -7)) - centre;
    if (Math.abs(last) > 0.7 && Math.abs(last) > Math.abs(before) + 0.35) drop = Math.round(last * 100);
  }
  const open = line.bright ? mean([...line.bright.slice(a, b)].filter((_, i) => midi[a + i])) : 0;
  return { line: contour(line, tuning, a, b, pitch, centre), open, start: a * HOP, end: b * HOP, midi: pitch + centre, pitch, level: loud[Math.floor(loud.length * 0.8)] ?? 0, vibrato: vibratoOf(own.slice(8, -3)), bend: slide, fall: drop };
}

/** How the voice is heard: `detail` 0 only long notes … 1 every ornament; `shortest` ms; `quiet` share of the loudest note. */
export const EAR = { detail: 0.5, shortest: 50, quiet: 0.05 };

/**
 * Notes of a line, in seconds: [{ start, end, pitch, midi, level, vibrato: { cents, rate }, bend, fall, phraseEnd }].
 * `pitch` is the nearest piano key once the singer's own tuning is taken out; `midi` keeps the decimals.
 */
export function heardNotes(line, ear = {}) {
  const { detail, shortest, quiet } = { ...EAR, ...ear };
  const steady = steadiness(line.midi);
  const tuning = tuningCurve(line, steady);
  const path = stairs(line, tuning, steady, 3.4 * 2.2 ** (1 - 2 * detail));
  const cuts = dips(line.level, line.floor);
  let parts = [];
  for (let i = 0; i < path.length;) {
    let j = i + 1;
    while (j < path.length && path[j] === path[i]) j++;
    if (path[i]) {
      let a = i;
      for (const c of cuts) if (c.at > a + 4 && c.at < j - 4) { parts.push({ a, b: c.at, pitch: path[i], cut: true }); a = Math.min(c.back, j - 1); }
      parts.push({ a, b: j, pitch: path[i], cut: false });
    }
    i = j;
  }
  parts = joinSlides(parts, line, tuning, steady);
  const top = Math.max(...line.level, 0);
  let notes = parts.filter((p) => p.b - p.a >= Math.max(3, shortest / 10)).map((p) => describe(line, tuning, p.a, p.b, p.pitch)).filter((n) => n.level > top * quiet);
  if (line.trained) notes = singerOnly(notes);
  const usual = median(notes.map((n) => n.open));
  notes.forEach((n, i) => { const next = notes[i + 1]; n.open = Math.max(-1, Math.min(1, (n.open - usual) / 14)); n.phraseEnd = !next || next.start - n.end > 0.22; });
  return notes;
}

/** The network hears so well that it also catches the song in the room when the singer breathes: softer and far away. */
function singerOnly(notes) {
  if (notes.length < 5) return notes;
  const weight = (n) => n.level * (n.end - n.start);
  const sorted = [...notes].sort((a, b) => a.pitch - b.pitch);
  let half = sorted.reduce((s, n) => s + weight(n), 0) / 2;
  const home = sorted.find((n) => (half -= weight(n)) <= 0).pitch;
  const usual = median(notes.map((n) => n.level));
  return notes.filter((n) => {
    const far = Math.abs(n.pitch - home);
    return n.level > usual * (far > 14 ? 0.75 : far > 9 ? 0.5 : 0.22) || (far <= 9 && n.end - n.start > 0.3);
  });
}

/** A short step on the way to a longer note is a slide, not a note of its own. */
function joinSlides(parts, line, tuning, steady) {
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const next = parts[i + 1];
    const last = out.at(-1);
    const long = p.b - p.a;
    let still = 0;
    for (let k = p.a; k < p.b; k++) still += steady[k] / long;
    const passing = long <= 14 && still < 0.45;
    if (passing || long < 5) {
      const near = next && next.a - p.b <= 2 && !p.cut && Math.abs(next.pitch - p.pitch) <= 3 && next.b - next.a > long;
      const tail = last && p.a - last.b <= 2 && !last.cut && Math.abs(last.pitch - p.pitch) <= 3 && last.b - last.a > long;
      if (near) { next.a = p.a; continue; }
      if (tail) { last.b = p.b; continue; }
    }
    // The same note again without a new attack is the same note.
    if (last && last.pitch === p.pitch && !last.cut && p.a - last.b <= 3) { last.b = p.b; last.cut = p.cut; continue; }
    out.push(p);
  }
  return out;
}

/** Notes sung between two keys go to the one that belongs to the scale. Notes corrected by hand (`fixed`) stay. */
export function inKey(notes, key, mode, force = false) {
  return notes.map((n) => {
    const snapped = snapToScale(n.pitch, key, mode);
    if (n.fixed || snapped === n.pitch) return n;
    if (force) return { ...n, pitch: snapped };
    const off = n.midi - n.pitch;
    const other = off >= 0 ? n.pitch + 1 : n.pitch - 1;
    return Math.abs(off) > 0.2 && snapToScale(other, key, mode) === other ? { ...n, pitch: other } : n;
  });
}
