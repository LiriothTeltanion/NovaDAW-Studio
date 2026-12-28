// How a sound is, in a few numbers, to find others like it and to place it on a map.
// It listens to the shape and the colour, never to the name or to how loud it is.

/** Raise it when the numbers change: older ones are worked out again. */
export const PRINT = 1;
const SIZE = 1024;
const BANDS = 10;
const LOW = 50;
const HIGH = 16000;
const unit = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
const log = (v, a, b) => unit(Math.log(Math.max(v, 1e-6)), Math.log(a), Math.log(b));

/** In-place radix-2 transform. */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    for (let k = 0; k < len / 2; k++) {
      const a = (-2 * Math.PI * k) / len;
      const wr = Math.cos(a);
      const wi = Math.sin(a);
      for (let i = k; i < n; i += len) {
        const j = i + len / 2;
        const r = re[j] * wr - im[j] * wi;
        const m = re[j] * wi + im[j] * wr;
        re[j] = re[i] - r; im[j] = im[i] - m;
        re[i] += r; im[i] += m;
      }
    }
  }
}

/** @returns {{ v, seconds, bright, noise, attack, tail, busy, bands } | null} everything 0…1 except seconds; null for silence */
export function fingerprint({ channels, sampleRate }) {
  const n = channels[0].length;
  const at = (i) => { let s = 0; for (const c of channels) s += c[i] ?? 0; return s / channels.length; };
  // Level every 5 ms: from it come the attack, the tail and how many hits there are.
  const hop = Math.max(1, Math.round(sampleRate * 0.005));
  const level = new Float32Array(Math.ceil(n / hop));
  for (let i = 0; i < n; i++) level[Math.floor(i / hop)] += at(i) ** 2;
  let top = 0;
  for (let i = 0; i < level.length; i++) { level[i] = Math.sqrt(level[i] / hop); if (level[i] > level[top]) top = i; }
  const peak = level[top];
  if (!(peak > 1e-4)) return null;
  const first = Math.max(0, level.findIndex((v) => v > peak * 0.05));
  let rise = first;
  while (level[rise] < peak * 0.9) rise++;
  let last = level.length - 1;
  while (last > rise && level[last] < peak * 0.1) last--;
  let hits = 0;
  for (let i = first, floor = 0; i < level.length; i++) {
    if (level[i] > floor * 1.8 && level[i] > peak * 0.25) { hits++; floor = level[i]; } else floor = Math.max(level[i], floor * 0.94);
  }
  // Colour: up to 24 looks spread over the part that sounds.
  const from = first * hop;
  const span = Math.max(SIZE, (last + 1) * hop - from);
  const looks = Math.min(24, Math.max(1, Math.floor(span / SIZE)));
  const bands = new Float64Array(BANDS);
  let weight = 0;
  let total = 0;
  let flat = 0;
  for (let k = 0; k < looks; k++) {
    const start = from + Math.floor((k * (span - SIZE)) / Math.max(1, looks - 1));
    const re = new Float64Array(SIZE);
    const im = new Float64Array(SIZE);
    for (let i = 0; i < SIZE; i++) re[i] = at(start + i) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
    fft(re, im);
    let sum = 0;
    let logs = 0;
    let count = 0;
    for (let b = 1; b < SIZE / 2; b++) {
      const hz = (b * sampleRate) / SIZE;
      if (hz > HIGH) break;
      const power = re[b] ** 2 + im[b] ** 2;
      bands[Math.min(BANDS - 1, Math.floor(log(hz, LOW, HIGH) * BANDS))] += power;
      weight += power * Math.log2(Math.max(hz, LOW));
      sum += power;
      logs += Math.log(power + 1e-12);
      count++;
    }
    total += sum;
    flat += sum * Math.min(1, Math.exp(logs / count) / (sum / count + 1e-12));
  }
  const round = (v) => Math.round(v * 1000) / 1000;
  return {
    v: PRINT, seconds: round(n / sampleRate),
    bright: round(log(2 ** (weight / total), 60, 9000)), noise: round(Math.sqrt(flat / total)),
    attack: round(log((rise - first + 1) * 0.005, 0.005, 1)), tail: round(log((last - rise + 1) * 0.005, 0.02, 6)), busy: round(log(hits, 1, 32)),
    bands: [...bands].map((x) => round(unit(10 * Math.log10(x / total + 1e-9), -45, 0))),
  };
}

/** 1 for the same sound, near 0 for one that has nothing to do with it. */
export function likeness(a, b) {
  if (!a || !b) return 0;
  const d = (x, y, w) => w * (x - y) ** 2;
  const colour = a.bands.reduce((s, x, i) => s + (x - b.bands[i]) ** 2, 0) / BANDS;
  const gap = d(a.bright, b.bright, 1.6) + d(a.noise, b.noise, 0.8) + d(a.attack, b.attack, 0.7) + d(a.tail, b.tail, 1.2) + d(a.busy, b.busy, 0.8) + 2.4 * colour;
  return Math.exp(-3.2 * Math.sqrt(gap));
}

/** Samples like one, best first: [{ sample, like }…] */
export const alike = (print, list, skip) => list.filter((s) => s.id !== skip && s.print?.v === PRINT).map((sample) => ({ sample, like: likeness(print, sample.print) })).sort((a, b) => b.like - a.like);

/** Places on the map, 0…1: dark to bright and short to long, with a little room between neighbours. */
export function placesOf(list) {
  const dots = list.filter((s) => s.print?.v === PRINT).map((s) => ({ id: s.id, x: s.print.bright, y: s.print.tail * 0.8 + s.print.busy * 0.2 }));
  const wide = (key) => { const v = dots.map((d) => d[key]); const lo = Math.min(...v); const hi = Math.max(...v); for (const d of dots) d[key] = hi - lo > 0.02 ? (d[key] - lo) / (hi - lo) : 0.5; };
  if (dots.length) { wide('x'); wide('y'); }
  const room = Math.min(0.09, 0.62 / Math.sqrt(Math.max(1, dots.length)));
  for (let turn = 0; turn < 24; turn++) {
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        let dx = dots[j].x - dots[i].x;
        const dy = dots[j].y - dots[i].y;
        const far = Math.hypot(dx, dy);
        if (far >= room) continue;
        if (far < 1e-6) dx = 1e-3 * (i + 1);
        const push = (room - far) / 2 / Math.max(far, 1e-3);
        dots[i].x -= dx * push; dots[j].x += dx * push;
        dots[i].y -= dy * push; dots[j].y += dy * push;
      }
    }
  }
  for (const d of dots) { d.x = Math.min(1, Math.max(0, d.x)); d.y = Math.min(1, Math.max(0, d.y)); }
  return dots;
}
