// Audio work behind scripts/build-library.mjs: decode, tidy, loop and encode one recorded note.
import { spawn } from 'node:child_process';

export const RATE = 48000;

function ffmpeg(args, input = null) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-threads', '1', ...args], { stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    const out = [];
    let err = '';
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', reject);
    p.on('close', (code) => (code ? reject(new Error(err.slice(0, 300))) : resolve(Buffer.concat(out))));
    if (input) {
      p.stdin.on('error', () => {});
      p.stdin.end(input);
    }
  });
}

/** Two channels of 32-bit samples at 48 kHz. */
export async function decode(file) {
  const raw = await ffmpeg(['-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-']);
  const all = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~7)));
  const n = all.length / 2;
  const ch = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) { ch[0][i] = all[2 * i]; ch[1][i] = all[2 * i + 1]; }
  return ch;
}

export async function encode(ch, file, kbps, mono) {
  const n = ch[0].length;
  const all = new Float32Array(mono ? n : n * 2);
  if (mono) for (let i = 0; i < n; i++) all[i] = (ch[0][i] + ch[1][i]) / 2;
  else for (let i = 0; i < n; i++) { all[2 * i] = ch[0][i]; all[2 * i + 1] = ch[1][i]; }
  await ffmpeg(['-y', '-f', 'f32le', '-ar', String(RATE), '-ac', mono ? '1' : '2', '-i', '-', ...(file.endsWith('.flac') ? ['-c:a', 'flac', '-sample_fmt', 's32', '-bits_per_raw_sample', '24', '-compression_level', '8'] : ['-c:a', 'libopus', '-b:a', `${kbps}k`, '-vbr', 'on']), '-map_metadata', '-1', '-fflags', '+bitexact', file], Buffer.from(all.buffer));
}

/** RMS of both channels in windows of `ms`. */
export function levels(ch, ms = 10) {
  const w = Math.round((RATE * ms) / 1000);
  const out = new Float32Array(Math.floor(ch[0].length / w));
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let j = i * w; j < (i + 1) * w; j++) s += ch[0][j] ** 2 + ch[1][j] ** 2;
    out[i] = Math.sqrt(s / w / 2);
  }
  return out;
}

export const peakOf = (ch) => { let p = 0; for (const c of ch) for (const v of c) p = Math.max(p, Math.abs(v)); return p; };

/** Loudest third of a second, in dB: what the ear takes as the level of the note. */
export function loudest(ch) {
  const e = levels(ch, 10);
  const span = Math.min(33, e.length);
  let sum = 0;
  let best = 0;
  for (let i = 0; i < e.length; i++) {
    sum += e[i] ** 2;
    if (i >= span) sum -= e[i - span] ** 2;
    best = Math.max(best, sum);
  }
  return 10 * Math.log10(best / Math.max(1, span) + 1e-12);
}

/** Cut the silence before the attack (keeping a few milliseconds) and what follows once the note has faded. */
export function trim(ch, { max = 8, lead = 0.004, floor = 58, fade = 0.12, front = true } = {}) {
  const e = levels(ch, 2);
  const top = Math.max(...e);
  if (top < 1e-5) return null;
  const on = e.findIndex((v) => v > top * 0.035);
  const from = front ? Math.max(0, Math.round(on * 0.002 * RATE - lead * RATE)) : 0;
  let last = e.length - 1;
  while (last > on && e[last] < top * 10 ** (-floor / 20)) last--;
  const to = Math.min(ch[0].length, Math.round((last + 1) * 0.002 * RATE + 0.05 * RATE), from + Math.round(max * RATE));
  const out = ch.map((c) => c.slice(from, to));
  const f = Math.min(out[0].length, Math.round(fade * RATE));
  for (const c of out) {
    for (let i = 0; i < f; i++) c[c.length - 1 - i] *= Math.sin((Math.PI / 2) * (i / f));
    for (let i = 0; i < 48; i++) c[i] *= i / 48;
  }
  return out;
}

/**
 * Seamless loop for a sustained note: the two most alike places of its steady part, joined with a crossfade
 * that is written into the audio. Returns { ch, ls, le } in seconds, or null when the note is not steady.
 */
export function makeLoop(ch, { cross = 0.25 } = {}) {
  const e = levels(ch, 20);
  const sorted = [...e].sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length * 0.6)];
  let end = e.length - 1;
  while (end > 0 && e[end] < mid * 0.6) end--;
  let start = 0;
  while (start < end && e[start] < mid * 0.6) start++;
  const from = start * 0.02 + 0.35;
  const to = end * 0.02 - 0.08;
  if (to - from < 1.1) return null;
  const x = Float32Array.from(ch[0], (v, i) => v + ch[1][i]);
  const xf = Math.round(Math.min(cross, (to - from) / 5) * RATE);
  const le = Math.round(to * RATE);
  const win = Math.round(0.05 * RATE);
  const a0 = Math.round(from * RATE) + xf;
  const a1 = Math.round((from + (to - from) * 0.5) * RATE);
  let best = { c: -2, at: a0 };
  const score = (at, step) => {
    let xy = 0; let xx = 0; let yy = 0;
    for (let i = -win; i < win; i += step) { const p = x[at + i]; const q = x[le + i] ?? 0; xy += p * q; xx += p * p; yy += q * q; }
    return xy / Math.sqrt(xx * yy + 1e-12);
  };
  for (let at = a0; at < a1; at += 12) { const c = score(at, 8); if (c > best.c) best = { c, at }; }
  const rough = best.at;
  for (let at = rough - 14; at <= rough + 14; at++) { const c = score(at, 2); if (c >= best.c || at === rough - 14) best = { c, at }; }
  const ls = best.at;
  const out = ch.map((c) => c.slice(0, le + 64));
  // Alike signals add up in a straight line; unlike ones need equal power.
  const alike = Math.max(0, best.c);
  for (const c of out) {
    const src = c.slice();
    for (let i = 0; i < xf; i++) {
      const t = i / xf;
      const up = alike * t + (1 - alike) * Math.sin((Math.PI / 2) * t);
      const down = alike * (1 - t) + (1 - alike) * Math.cos((Math.PI / 2) * t);
      c[le - xf + i] = src[le - xf + i] * down + src[ls - xf + i] * up;
    }
    for (let i = 0; i < 64; i++) c[le + i] = c[ls + i];
  }
  return { ch: out, ls: ls / RATE, le: le / RATE, like: best.c };
}

/** Cents the note is away from `midi`, from its autocorrelation around the expected period; null when unclear. */
export function pitchError(ch, midi) {
  const f = 440 * 2 ** ((midi - 69) / 12);
  const at = Math.round(Math.min(0.35, (ch[0].length / RATE) * 0.3) * RATE);
  const n = Math.min(ch[0].length - at, Math.round(0.35 * RATE));
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = ch[0][at + i] + ch[1][at + i];
  // Several periods at once: more precise for high notes.
  const many = Math.max(1, Math.round(0.02 * f));
  const base = (RATE / f) * many;
  if (base * 1.1 > n * 0.6) return null;
  let best = { c: -1, lag: 0 };
  const corr = [];
  const lo = Math.floor(base * 2 ** (-70 / 1200));
  const hi = Math.ceil(base * 2 ** (70 / 1200));
  for (let lag = lo - 1; lag <= hi + 1; lag++) {
    let xy = 0; let xx = 0; let yy = 0;
    for (let i = 0; i < n - hi - 1; i += 2) { xy += x[i] * x[i + lag]; xx += x[i] ** 2; yy += x[i + lag] ** 2; }
    const c = xy / Math.sqrt(xx * yy + 1e-12);
    corr.push(c);
    if (lag >= lo && lag <= hi && c > best.c) best = { c, lag, i: corr.length - 1 };
  }
  if (best.c < 0.75 || !(best.i > 0 && best.i < corr.length - 1)) return null;
  const [a, b, c] = [corr[best.i - 1], corr[best.i], corr[best.i + 1]];
  const lag = best.lag + (a - c) / (2 * (a - 2 * b + c) || 1);
  return 1200 * Math.log2(base / lag);
}
