// Separated tracks to editable notes, only where the ear of the app can be trusted. Each answer says how sure it is.
import { notesFromAudio, pitchTrack } from '../hum.js';
import { voiceTrack } from '../ear/track.js';
import { heardNotes } from '../humsong/listen.js';
import { voiceLine } from '../humsong/pitch.js';
import { inScale } from '../theory.js';

export const TRUST = 0.6;

/** One line at a time (bass or voice): [{ pitch, step, length, velocity }] and a figure from 0 to 1. */
export function lineNotes(channels, sampleRate, { bpm, key, mode, low = false, first = 0 }) {
  const skip = Math.max(0, Math.round(first * sampleRate));
  const cut = channels.map((c) => c.subarray(skip));
  // A bass reaches below what the ear searches: read it an octave up and write it where it belongs.
  const rate = low ? sampleRate * 2 : sampleRate;
  const options = { bpm: low ? bpm * 2 : bpm, key, mode, grid: 1, scale: false, octave: low ? -1 : 0 };
  const notes = notesFromAudio(cut, rate, options).filter((n) => n.velocity > 0.2);
  const late = first < 0 ? Math.round(-first / (60 / bpm / 4)) : 0;
  for (const n of notes) n.step += late;
  if (notes.length < 4) return { notes: [], sure: 0 };
  const frames = pitchTrack(cut, rate);
  const top = Math.max(...frames.map((f) => f.level));
  const loud = frames.filter((f) => f.level > top * 0.1);
  const clear = loud.filter((f) => f.midi).length / Math.max(1, loud.length); // instants with one clear pitch
  const tuned = notes.filter((n) => inScale(n.pitch, key, mode)).length / notes.length;
  const long = notes.filter((n) => n.length >= 1).length / notes.length;
  const jumps = notes.slice(1).filter((n, i) => Math.abs(n.pitch - notes[i].pitch) > 12).length / notes.length;
  const sure = clear * (0.35 + 0.65 * tuned) * (0.7 + 0.3 * long) * (1 - Math.min(0.7, jumps * 2));
  return { notes, sure: Math.round(sure * 100) / 100 };
}

/** The melody of a separated voice, heard by the network of `js/ear`. Same answer as `lineNotes`. */
export function voiceNotes(ear, channels, sampleRate, { bpm, key, mode, first = 0 }) {
  const track = voiceTrack(ear, channels, sampleRate);
  const line = voiceLine(channels, sampleRate, track);
  const perStep = 60 / bpm / 4;
  const found = heardNotes(line, { shortest: 70, quiet: 0.08 });
  if (found.length < 4) return { notes: [], sure: 0 };
  const top = Math.max(...found.map((n) => n.level));
  const notes = [];
  for (const n of found) {
    const step = Math.round((n.start - first) / perStep);
    if (step < 0) continue;
    const last = notes.at(-1);
    if (last && step <= last.step) continue; // two syllables in the same sixteenth: the first one stays
    if (last && step < last.step + last.length) last.length = step - last.step;
    notes.push({ pitch: n.pitch, step, length: Math.max(1, Math.round((n.end - n.start) / perStep)), velocity: Math.round((0.4 + 0.55 * Math.sqrt(n.level / top)) * 100) / 100 });
  }
  let loud = 0;
  let clear = 0;
  track.sure.forEach((v, i) => { if (line.level[Math.min(line.level.length - 1, Math.round((i * track.hop) / line.hop))] > top * 0.12) { loud++; clear += v > 0.5 ? 1 : 0; } });
  const tuned = notes.filter((n) => inScale(n.pitch, key, mode)).length / (notes.length || 1);
  const jumps = notes.slice(1).filter((n, i) => Math.abs(n.pitch - notes[i].pitch) > 12).length / (notes.length || 1);
  return { notes, sure: Math.round((clear / (loud || 1)) * (0.35 + 0.65 * tuned) * (1 - Math.min(0.7, jumps * 2)) * 100) / 100 };
}

/** Low, middle and high energy of each hit of a drum track: kick, snare or hi-hat on the grid. */
export function drumHits(channels, sampleRate, { bpm, first = 0 }) {
  const n = channels[0].length;
  const hop = Math.round(sampleRate / 200);
  const cutLow = 1 - Math.exp((-2 * Math.PI * 130) / sampleRate), cutHigh = 1 - Math.exp((-2 * Math.PI * 5500) / sampleRate);
  const lead = 4; // a moment of silence before, or a hit on the very first instant has nothing to rise from
  const bands = [0, 1, 2].map(() => new Array(lead).fill(0));
  let a = 0, a2 = 0, b = 0, b2 = 0, sums = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    let x = 0;
    for (const c of channels) x += c[i];
    x /= channels.length;
    a += (x - a) * cutLow; a2 += (a - a2) * cutLow;
    b += (x - b) * cutHigh; b2 += (b - b2) * cutHigh;
    sums[0] += a2 * a2; sums[2] += (x - b2) ** 2; sums[1] += (b2 - a2) ** 2;
    if ((i + 1) % hop === 0) { sums.forEach((s, k) => bands[k].push(Math.sqrt(s / hop))); sums = [0, 0, 0]; }
  }
  const tops = bands.map((x) => Math.max(1e-6, ...x));
  const perStep = 60 / bpm / 4;
  const out = [];
  let onGrid = 0;
  for (const [k, kind] of [[0, 'kick'], [1, 'snare'], [2, 'hat']]) {
    const e = bands[k];
    let last = -99;
    for (let i = 2; i < e.length - 2; i++) {
      const before = Math.min(e[i - 1], e[i - 2]);
      const rise = Math.max(e[i], e[i + 1]) - before;
      if (rise < tops[k] * 0.28 || Math.max(e[i], e[i + 1]) < before * 1.8 || i - last < 12) continue;
      // A snare needs its own body: skip the middle of a kick and the hiss of a snare counted as a hat.
      if (kind === 'snare' && (e[i + 1] / tops[1] < 0.35 || bands[2][i + 1] / tops[2] < 0.12)) continue;
      last = i;
      const step = ((i - lead) * hop / sampleRate - first) / perStep;
      if (step < -0.4) continue;
      const near = Math.max(0, Math.round(step));
      if (Math.abs(step - near) < 0.3) onGrid++;
      out.push({ kind, step: near, velocity: Math.round(Math.min(1, 0.4 + 0.6 * (Math.max(e[i], e[i + 1]) / tops[k])) * 100) / 100 });
    }
  }
  const unique = [...new Map(out.map((h) => [`${h.kind}:${h.step}`, h])).values()].sort((x, y) => x.step - y.step);
  const kinds = new Set(unique.map((h) => h.kind)).size;
  return { hits: unique, sure: unique.length < 8 ? 0 : Math.round((onGrid / out.length) * (kinds > 1 ? 1 : 0.6) * 100) / 100 };
}
