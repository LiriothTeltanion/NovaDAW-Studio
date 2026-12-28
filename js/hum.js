// From a sung, hummed or played line to notes: follows the pitch of a recording with one sound at a time.
import { snapToScale } from './theory.js';

const RATE = 12000;
const HOP = 120; // 10 ms
const WINDOW = 480; // 40 ms: two periods of the lowest note it looks for (50 Hz needs 240 samples)
const LOW = 60;
const HIGH = 1100;

/** Mono copy at 12 kHz. A short average before each kept sample is filter enough for finding the pitch. */
function slim(channels, sampleRate) {
  const step = sampleRate / RATE;
  const out = new Float32Array(Math.floor(channels[0].length / step));
  for (let i = 0; i < out.length; i++) {
    const from = Math.floor(i * step);
    const to = Math.max(from + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (const c of channels) for (let j = from; j < to; j++) sum += c[j] ?? 0;
    out[i] = sum / ((to - from) * channels.length);
  }
  return out;
}

/** Pitch of every 10 ms: [{ midi (fractional) or 0, level }]. Cumulative mean normalised difference, the idea behind YIN. */
export function pitchTrack(channels, sampleRate) {
  const x = slim(channels, sampleRate);
  const most = Math.floor(RATE / LOW);
  const least = Math.floor(RATE / HIGH);
  const frames = [];
  const diff = new Float32Array(most + 2);
  for (let at = 0; at + WINDOW + most + 2 < x.length; at += HOP) {
    let energy = 0;
    for (let i = 0; i < WINDOW; i++) energy += x[at + i] ** 2;
    const level = Math.sqrt(energy / WINDOW);
    if (level < 0.0015) { frames.push({ midi: 0, level }); continue; }
    let run = 0;
    let lag = 0;
    let best = 1;
    for (let d = 1; d <= most + 1; d++) {
      let s = 0;
      for (let i = 0; i < WINDOW; i++) { const e = x[at + i] - x[at + i + d]; s += e * e; }
      run += s;
      diff[d] = run ? (s * d) / run : 1;
    }
    for (let d = least; d <= most; d++) {
      if (diff[d] < 0.16 && diff[d] <= diff[d + 1]) { lag = d; best = diff[d]; break; }
      if (diff[d] < best) { best = diff[d]; lag = d; }
    }
    // A strong second harmonic makes half a vibration look like a whole one: the real one repeats much better.
    const deep = (d) => { const [a, b, c] = [diff[d - 1], diff[d], diff[d + 1]]; const k = a - 2 * b + c; return k > 1e-9 ? Math.max(0, b - (a - c) ** 2 / (8 * k)) : b; };
    if (lag > least && lag * 2 <= most && deep(lag) > 0.03) {
      let twice = lag * 2;
      for (let d = lag * 2 - 2; d <= Math.min(most, lag * 2 + 2); d++) if (diff[d] < diff[twice]) twice = d;
      if (deep(twice) < deep(lag) * 0.35) { lag = twice; best = diff[twice]; }
    }
    if (best > 0.32 || !lag) { frames.push({ midi: 0, level }); continue; }
    const [a, b, c] = [diff[lag - 1] ?? diff[lag], diff[lag], diff[lag + 1]];
    const bend = a - 2 * b + c;
    const fine = lag + (bend > 1e-9 ? (a - c) / (2 * bend) : 0);
    frames.push({ midi: 69 + 12 * Math.log2(RATE / fine / 440), level });
  }
  // One stray frame inside a steady note is a misreading, not a note.
  return frames.map((f, i) => {
    const near = [frames[i - 2], frames[i - 1], f, frames[i + 1], frames[i + 2]].filter((v) => v?.midi).map((v) => v.midi).sort((a, b) => a - b);
    return near.length >= 3 ? { ...f, midi: near[Math.floor(near.length / 2)] } : { ...f, midi: 0 };
  });
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** Sung notes in seconds: [{ start, end, midi, level }]. */
export function heardNotes(frames) {
  const loud = Math.max(...frames.map((f) => f.level), 0);
  const notes = [];
  let now = null;
  const close = (i) => { if (now && i - now.from >= 6) notes.push({ start: now.from / 100, end: i / 100, midi: median(now.list), level: now.top }); now = null; };
  let away = 0;
  frames.forEach((f, i) => {
    const on = f.midi && f.level > loud * 0.06;
    if (!on) { if (++away > 4) close(i - away + 1); return; }
    if (now) {
      const mid = median(now.list.slice(-12));
      const left = Math.abs(f.midi - mid) > 0.7;
      // A syllable on the same pitch: the level falls and comes back.
      const dip = i - now.from > 8 && frames[i - 4] && f.level > 1.7 * Math.min(frames[i - 2].level, frames[i - 3].level, frames[i - 4].level) && f.level > now.top * 0.35;
      now.out = left ? now.out + 1 : 0;
      if (dip || now.out >= 5) { const back = dip ? 0 : 4; close(i - back); now = { from: i - back, list: [f.midi], top: f.level, out: 0 }; }
    }
    away = 0;
    now ??= { from: i, list: [], top: 0, out: 0 };
    if (!now.out) now.list.push(f.midi);
    now.top = Math.max(now.top, f.level);
  });
  close(frames.length);
  return notes;
}

/**
 * Notes ready for a pattern: [{ pitch, step, length, velocity }].
 * @param {number} grid in steps: 0 keeps the timing as it was sung.
 */
export function notesFromAudio(channels, sampleRate, { bpm, key, mode, grid = 1, scale = true, octave = 0, total = Infinity }) {
  const heard = heardNotes(pitchTrack(channels, sampleRate));
  if (!heard.length) return [];
  // People rarely sing at exactly 440 Hz: measure how far off the whole line is and take it out.
  const angle = heard.reduce((s, n) => { const a = 2 * Math.PI * n.midi; const w = n.end - n.start; return [s[0] + w * Math.cos(a), s[1] + w * Math.sin(a)]; }, [0, 0]);
  const off = Math.atan2(angle[1], angle[0]) / (2 * Math.PI);
  const perStep = 60 / bpm / 4;
  const loud = Math.max(...heard.map((n) => n.level));
  const fit = (s) => (grid ? Math.round(s / grid) * grid : Math.round(s * 100) / 100);
  const out = [];
  for (const n of heard) {
    let pitch = Math.round(n.midi - off);
    if (scale) pitch = snapToScale(pitch, key, mode);
    const step = fit(n.start / perStep);
    const end = Math.max(step + (grid || 0.25), fit(n.end / perStep));
    if (step >= total) break;
    const last = out.at(-1);
    if (last && step < last.step + last.length) last.length = step - last.step;
    if (last && last.length <= 0) out.pop();
    out.push({ pitch: Math.min(108, Math.max(21, pitch + 12 * octave)), step, length: Math.min(end, total) - step, velocity: Math.round((0.45 + 0.5 * Math.sqrt(n.level / loud)) * 100) / 100 });
  }
  return out;
}
