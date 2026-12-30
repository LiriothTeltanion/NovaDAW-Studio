// How well does the app hear a sung melody? Sings known tunes with a made-up voice, spoils them the way real rooms do
// and counts the notes that come back right. `node tests/lab/ear-report.mjs [room] [--missed]`: one room at a time can run side by side.
import { readFileSync } from 'node:fs';
import { heardNotes } from '../../js/humsong/listen.js';
import { voiceLine } from '../../js/humsong/pitch.js';

const SR = 44100;
function dice(seed) { let r = seed; return () => { r = (r * 16807) % 2147483647; return r / 2147483647; }; }

/** A voice: pulses through three formants, breath, a consonant before some notes, vibrato, scoops and a slow drift. */
export function sing(notes, { seed = 7, breath = 0.02, vibrato = 0.35, drift = 0.25 } = {}) {
  const rand = dice(seed);
  const total = notes.at(-1).end + 0.4;
  const out = new Float32Array(Math.ceil(total * SR));
  const vowels = [[730, 1090, 2440], [530, 1840, 2480], [570, 840, 2410], [300, 870, 2240], [390, 1990, 2550]];
  let phase = 0;
  let last = 0;
  for (const n of notes) {
    const shape = vowels[Math.floor(rand() * vowels.length)];
    const state = shape.map(() => [0, 0]);
    const from = Math.round(n.start * SR);
    const to = Math.round(n.end * SR);
    const scoop = last && rand() < 0.5 ? (last - n.pitch) * 0.6 : -0.5 * rand();
    const tapped = rand() < 0.6;
    for (let i = from; i < to; i++) {
      const t = (i - from) / SR;
      const left = (to - i) / SR;
      const wob = t > 0.25 ? vibrato * Math.min(1, (t - 0.25) * 4) * Math.sin(2 * Math.PI * 5.4 * t) : 0;
      const midi = n.pitch + scoop * Math.exp(-t / 0.03) + wob + drift * Math.sin(i / SR / 3);
      const hz = 440 * 2 ** ((midi - 69) / 12);
      phase += hz / SR;
      if (phase >= 1) phase -= 1;
      const glottis = phase < 0.6 ? 0.5 - 0.5 * Math.cos((Math.PI * phase) / 0.4) : 0;
      const source = (glottis - 0.4) * 0.6 + (rand() - 0.5) * breath * 6;
      let v = source * 0.25;
      shape.forEach((f, k) => {
        const r = Math.exp((-Math.PI * (70 + 40 * k)) / SR);
        const y = source * (1 - r) * [3, 2, 1][k] + 2 * r * Math.cos((2 * Math.PI * f) / SR) * state[k][0] - r * r * state[k][1];
        state[k][1] = state[k][0];
        state[k][0] = y;
        v += y;
      });
      const env = Math.min(1, t / (tapped ? 0.015 : 0.05)) * Math.min(1, left / 0.05);
      out[i] += v * env * 0.12;
    }
    if (tapped) for (let i = 0; i < 900; i++) if (from - 900 + i > 0) out[from - 900 + i] += (rand() - 0.5) * 0.02 * (i / 900);
    last = n.pitch;
  }
  return out;
}
/** Random tune in a scale: [{ start, end, pitch }]. */
export function tune(seed, { low = 55, count = 18, tempo = 100 } = {}) {
  const rand = dice(seed);
  const scale = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15];
  const beat = 60 / tempo;
  let at = 0.3;
  let step = 4;
  return Array.from({ length: count }, () => {
    const length = beat * [0.5, 0.5, 1, 1, 1.5, 2][Math.floor(rand() * 6)];
    const n = { start: at, end: at + length * (rand() < 0.25 ? 0.75 : 0.96), pitch: low + scale[step] };
    at += length + (rand() < 0.15 ? beat : 0);
    let move = Math.round((rand() - 0.5) * 6);
    if (step + move < 0 || step + move > 9) move = -move;
    step += move;
    return n;
  });
}
const add = (x, make) => Float32Array.from(x, (v, i) => v + make(i));
const power = (x) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
export const ROOMS = {
  limpia: (x) => x,
  ventilador: (x) => { const r = dice(5); const p = power(x); let slow = 0; return add(x, () => { slow += (r() - 0.5 - slow) * 0.08; return slow * p * 3.4 + (r() - 0.5) * p * 0.35; }); },
  zumbido: (x) => { const p = power(x); return add(x, (i) => p * 0.35 * (Math.sin((2 * Math.PI * 50 * i) / SR) + 0.7 * Math.sin((2 * Math.PI * 150 * i) / SR) + 0.4 * Math.sin((2 * Math.PI * 250 * i) / SR))); },
  'música de fondo': (x) => { const p = power(x); return add(x, (i) => { const t = i / SR; const root = [45, 41, 48, 43][Math.floor(t / 2) % 4]; let v = 0; for (const k of [0, 7, 12, 16, 19]) v += Math.sin(2 * Math.PI * 440 * 2 ** ((root + k - 69) / 12) * t) + 0.4 * Math.sin(4 * Math.PI * 440 * 2 ** ((root + k - 69) / 12) * t); const hit = (t * 2) % 1; return p * (0.11 * v + 0.5 * Math.exp(-hit * 18) * Math.sin(2 * Math.PI * 70 * hit)); }); },
  portátil: (x) => { let a = 0; const r = dice(9); const p = power(x); return x.map((v) => { a += (v - a) * 0.04; return Math.max(-2.2 * p, Math.min(2.2 * p, (v - a) * 1.4)) + (r() - 0.5) * p * 0.4; }); },
  susurrada: (x) => x,
};
/** Share of notes heard right (same pitch class of octave included, start within 90 ms) and how many were made up. */
export function score(real, found) {
  const free = new Set(found);
  let right = 0;
  let octave = 0;
  for (const n of real) {
    const hit = [...free].find((f) => f.pitch === n.pitch && Math.abs(f.start - n.start) < 0.09);
    if (hit) { right++; free.delete(hit); } else if (found.some((f) => f.pitch !== n.pitch && (f.pitch - n.pitch) % 12 === 0 && Math.abs(f.start - n.start) < 0.12)) octave++;
  }
  return { right, octave, extra: free.size, all: real.length, f: (2 * right) / (real.length + found.length) };
}

if (process.argv[1]?.endsWith('ear-report.mjs')) {
  let ear = null;
  try {
    const { SwiftF0 } = await import('../../js/ear/swift-f0.js');
    const file = readFileSync(new URL('../../models/swift-f0/model.onnx', import.meta.url));
    ear = new SwiftF0(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  } catch (err) { console.log('sin red:', err.message); }
  const { voiceTrack } = await import('../../js/ear/track.js');
  const sum = {};
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const missed = process.argv.includes('--missed');
  for (const [room, spoil] of Object.entries(ROOMS)) {
    if (only.length && !only.includes(room)) continue;
    for (const [seed, low] of [[11, 43], [23, 50], [37, 57], [41, 62]]) {
      const real = tune(seed, { low });
      const x = spoil(sing(real, { seed, breath: room === 'susurrada' ? 0.16 : 0.02 }));
      const old = score(real, heardNotes(voiceLine([x], SR)));
      (sum[room] ??= { antes: [], ahora: [] }).antes.push(old);
      if (!ear) continue;
      const found = heardNotes(voiceLine([x], SR, voiceTrack(ear, [x], SR)));
      sum[room].ahora.push(score(real, found));
      if (missed) for (const n of real) if (!found.some((f) => f.pitch === n.pitch && Math.abs(f.start - n.start) < 0.09)) console.log(room, seed, 'falta', n.pitch, n.start.toFixed(2), '-', n.end.toFixed(2), '| oído:', found.filter((f) => f.end > n.start - 0.1 && f.start < n.end + 0.05).map((f) => `${f.pitch} ${f.start.toFixed(2)}-${f.end.toFixed(2)}`).join(', '));
    }
  }
  const line = (list) => (list.length ? `${((100 * list.reduce((s, r) => s + r.f, 0)) / list.length).toFixed(0)} % · bien ${list.reduce((s, r) => s + r.right, 0)}/${list.reduce((s, r) => s + r.all, 0)} · otra octava ${list.reduce((s, r) => s + r.octave, 0)} · de más ${list.reduce((s, r) => s + r.extra, 0)}` : '—');
  for (const [room, r] of Object.entries(sum)) console.log(room.padEnd(16), 'antes', line(r.antes).padEnd(56), '| ahora', line(r.ahora));
}
