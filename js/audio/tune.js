// Move the notes of a voice without changing its speed or its colour. The recording is cut into single
// vibrations and laid out again closer or further apart (pitch-synchronous overlap-add): the mouth that shaped
// each one stays as it was, so a word moved two semitones still sounds like the same person.
import { pitchTrack } from '../hum.js';

const FRAME = 0.01; // one reading of the pitch every 10 ms
const CENTRE = 0.026; // where the window of each reading looks, from its start
const GLIDE = 0.03; // from one correction to the next, so that notes keep joined

/** Pitch readings turned into stretches of steady voice: [{ from, to, f(t) }] in seconds. */
export function voicedParts(frames) {
  const parts = [];
  for (let i = 0; i < frames.length;) {
    if (!frames[i].midi) { i++; continue; }
    let j = i;
    // A jump of more than a fifth between two readings is another voice, or a mistake.
    while (j + 1 < frames.length && frames[j + 1].midi && Math.abs(frames[j + 1].midi - frames[j].midi) < 7) j++;
    if (j - i >= 4) parts.push({ from: i * FRAME + CENTRE - FRAME, to: j * FRAME + CENTRE + FRAME, first: i, last: j });
    i = j + 1;
  }
  return parts;
}

const midiAt = (frames, part, t) => {
  const x = Math.max(part.first, Math.min(part.last, (t - CENTRE) / FRAME));
  const i = Math.floor(x);
  const a = frames[i].midi;
  return a + ((frames[Math.min(part.last, i + 1)].midi) - a) * (x - i);
};

/** One mark per vibration, always on the same point of its shape. */
function marksOf(mono, sampleRate, frames, part) {
  const period = (n) => sampleRate / (440 * 2 ** ((midiAt(frames, part, n / sampleRate) - 69) / 12));
  const lo = Math.max(0, Math.round(part.from * sampleRate));
  const hi = Math.min(mono.length - 1, Math.round(part.to * sampleRate));
  // Start on the strongest point of the loudest reading and walk both ways.
  let loud = part.first;
  for (let i = part.first; i <= part.last; i++) if (frames[i].level > frames[loud].level) loud = i;
  const middle = Math.min(hi, Math.max(lo, Math.round((loud * FRAME + CENTRE) * sampleRate)));
  const T = period(middle);
  let start = middle;
  for (let i = Math.max(lo, Math.round(middle - T / 2)); i < Math.min(hi, middle + T / 2); i++) if (Math.abs(mono[i]) > Math.abs(mono[start])) start = i;
  const walk = (dir) => {
    const out = [];
    let at = start;
    for (;;) {
      const t = period(at);
      const ideal = at + dir * t;
      if (ideal < lo || ideal > hi) return out;
      const reach = Math.max(2, Math.round(t * 0.15));
      const half = Math.round(t * 0.5);
      let best = Math.round(ideal);
      let top = -Infinity;
      for (let c = Math.round(ideal) - reach; c <= Math.round(ideal) + reach; c++) {
        let ab = 0;
        let bb = 1e-9;
        for (let k = -half; k < half; k++) { const y = mono[c + k] ?? 0; ab += (mono[at + k] ?? 0) * y; bb += y * y; }
        const s = ab / Math.sqrt(bb) - 1e-7 * Math.abs(c - ideal);
        if (s > top) { top = s; best = c; }
      }
      if ((best - at) * dir < t * 0.5) best = Math.round(ideal);
      out.push(best);
      at = best;
    }
  };
  return [...walk(-1).reverse(), start, ...walk(1)];
}

/** How far to move the pitch at a moment, in semitones. Every note glides into the next one. */
export function shiftAt(notes, t, sung) {
  let sum = 0;
  let weight = 0;
  for (const n of notes) {
    if (t < n.a - GLIDE || t > n.b + GLIDE) continue;
    const w = Math.min(1, Math.max(0, (t - n.a + GLIDE / 2) / GLIDE)) * Math.min(1, Math.max(0, (n.b + GLIDE / 2 - t) / GLIDE));
    // `flat` takes out the trembling and the drift inside the note; a slide of more than two semitones is left alone.
    const away = n.midi - sung;
    sum += w * (n.by + (Math.abs(away) < 2 ? away * n.flat : 0));
    weight += w;
  }
  return weight > 1 ? sum / weight : sum;
}

/** The same recording with its notes moved. @param notes [{ a, b, midi, by, flat }] seconds and semitones */
export function tuneVoice(channels, sampleRate, notes, known = null) {
  const work = notes.filter((n) => n.by || n.flat);
  if (!work.length) return channels.map((c) => c.slice());
  const frames = known ?? pitchTrack(channels, sampleRate);
  const length = channels[0].length;
  let mono = channels[0];
  if (channels.length > 1) { mono = new Float32Array(length); for (const c of channels) for (let i = 0; i < length; i++) mono[i] += c[i] / channels.length; }
  const out = channels.map((c) => c.slice());
  for (const part of voicedParts(frames)) {
    if (!work.some((n) => n.b > part.from && n.a < part.to)) continue;
    const marks = marksOf(mono, sampleRate, frames, part);
    if (marks.length < 4) continue;
    const gap = (i) => marks[Math.min(marks.length - 1, i + 1)] - marks[Math.min(marks.length - 2, i)];
    const wet = channels.map(() => new Float32Array(0));
    const base = marks[0] - gap(0);
    const span = marks.at(-1) + gap(marks.length - 1) - base + 2;
    channels.forEach((_, c) => { wet[c] = new Float32Array(span); });
    let at = marks[0];
    let near = 0;
    let lastAt = at;
    let lastRight = gap(0);
    while (at <= marks.at(-1)) {
      while (near + 1 < marks.length && Math.abs(marks[near + 1] - at) <= Math.abs(marks[near] - at)) near++;
      const left = near ? marks[near] - marks[near - 1] : gap(0);
      const right = gap(near);
      const t = at / sampleRate;
      const move = 2 ** (-shiftAt(work, t, midiAt(frames, part, t)) / 12);
      const step = right * move;
      const gain = Math.sqrt(move); // fewer or more vibrations per second carry the same energy
      const to = Math.round(at) - base;
      for (let c = 0; c < channels.length; c++) {
        const x = channels[c];
        const y = wet[c];
        for (let k = -left + 1; k < right; k++) {
          const w = 0.5 + 0.5 * Math.cos((Math.PI * k) / (k < 0 ? left : right));
          const j = to + k;
          if (j >= 0 && j < span) y[j] += (x[marks[near] + k] ?? 0) * w * gain;
        }
      }
      lastAt = Math.round(at);
      lastRight = right;
      at += Math.max(8, step);
    }
    // The recording hands over during the first vibration and takes over again in the last one.
    const lead = gap(0);
    for (let c = 0; c < channels.length; c++) {
      for (let i = Math.max(0, base); i < Math.min(length, lastAt + lastRight); i++) {
        const dry = i < marks[0] ? 0.5 + 0.5 * Math.cos((Math.PI * (i - base)) / lead) : i > lastAt ? 0.5 - 0.5 * Math.cos((Math.PI * (i - lastAt)) / lastRight) : 0;
        out[c][i] = channels[c][i] * dry + (wet[c][i - base] ?? 0);
      }
    }
  }
  return out;
}
