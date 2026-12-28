// Beatbox: finds every hit of a recording and says whether it sounds like a kick, a snare or a hat.
import { colourOf, nameHits } from './mouth.js';
import { snapStep, stepper } from './pulse.js';

const HOP = 0.004;
const BANDS = [[0, 220], [220, 3600], [5200, 0]];

/** Second-order low-pass or high-pass, run twice for a clean cut. */
function filtered(x, rate, hz, high) {
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate;
  const alpha = Math.sin(w) / 1.4142;
  const cos = Math.cos(w);
  const a0 = 1 + alpha;
  const side = (high ? 1 + cos : 1 - cos) / 2 / a0;
  const b1 = (high ? -(1 + cos) : 1 - cos) / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  let from = x;
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(from.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < from.length; i++) {
      const v = side * from[i] + b1 * x1 + side * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = from[i]; y2 = y1; y1 = v;
      out[i] = v;
    }
    from = out;
  }
  return from;
}

/** Energy of each band every 4 ms. */
function bands(channels, rate) {
  const x = new Float32Array(channels[0].length);
  for (const c of channels) for (let i = 0; i < x.length; i++) x[i] += c[i] / channels.length;
  const size = Math.round(rate * HOP);
  return BANDS.map(([low, high]) => {
    let y = x;
    if (low) y = filtered(y, rate, low, true);
    if (high) y = filtered(y, rate, high, false);
    const out = new Float32Array(Math.floor(y.length / size));
    for (let i = 0; i < out.length; i++) { let e = 0; for (let j = i * size; j < (i + 1) * size; j++) e += y[j] * y[j]; out[i] = e / size; }
    return out;
  });
}

/**
 * Hits of a take: [{ start, kind, level, colour }], times in seconds. Without examples of the person's own sounds
 * (see mouth.js) a hit is a kick, a snare or a hat; with them, whatever was taught.
 */
export function heardHits(channels, rate, mouth = null) {
  const parts = bands(channels, rate);
  const n = parts[0].length;
  const all = Float32Array.from({ length: n }, (_, i) => parts.reduce((s, b) => s + b[i], 0));
  const top = Math.max(...all, 1e-9);
  if (top < 1e-6) return [];
  const sorted = [...all].sort((a, b) => a - b);
  const floor = Math.max(top * 0.0004, sorted[Math.floor(n * 0.1)] * 4);
  // A hit is a jump over what sounded in the last 30 ms, in any band.
  const jump = Float32Array.from(all, (v, i) => {
    let sum = 0;
    for (const b of parts) {
      let before = 0;
      for (let k = 2; k <= 9; k++) before = Math.max(before, b[i - k] ?? 0);
      sum = Math.max(sum, Math.log10((Math.max(b[i], b[i + 1] ?? 0) + floor / 4) / (before + floor / 4)));
    }
    return v > floor ? sum : 0;
  });
  const found = [];
  for (let i = 1; i < n - 1; i++) {
    if (jump[i] < 0.55) continue;
    let best = i;
    for (let k = i; k < Math.min(n, i + 10); k++) if (jump[k] > jump[best]) best = k;
    let start = i;
    while (start < best && all[start] < all[best] * 0.08) start++;
    found.push(start);
    i = best + 14;
  }
  const hits = found.map((at, k) => {
    const stop = Math.min(n, at + 20, found[k + 1] ?? n);
    const sum = parts.map((b) => { let s = 0; for (let i = at; i < stop; i++) s += b[i]; return s; });
    const total = sum[0] + sum[1] + sum[2] || 1;
    let peak = 0;
    for (let i = at; i < stop; i++) peak = Math.max(peak, all[i]);
    let ring = at;
    while (ring < Math.min(n, found[k + 1] ?? n) && (ring < at + 5 || all[ring] > peak * 0.04)) ring++;
    return { start: at * HOP, low: sum[0] / total, high: sum[2] / total, level: Math.sqrt(peak), ring: (ring - at) * HOP };
  });
  // Small microphones hardly hear the bottom, so «deep» is measured against the deepest hits of the same take.
  const usual = hits.map((h) => h.level).sort((a, b) => a - b)[hits.length >> 1] ?? 0;
  const real = hits.filter((h) => h.level > usual * 0.12); // the tail of a loud hit is not another hit
  const deepest = Math.max(...real.map((h) => h.low), 0);
  const deep = Math.max(0.1, Math.min(0.42, deepest * 0.5));
  const named = real.map((h) => ({ start: h.start, level: h.level, colour: colourOf(channels, rate, h.start, h.ring), kind: h.low > deep ? 'kick' : h.high > 0.5 ? (h.ring > 0.15 ? 'openhat' : 'hat') : 'snare' }));
  return mouth ? nameHits(named, mouth) : named;
}

/** Does this sound like beatbox instead of a tune? Share of the sound that has no pitch. */
export function looksLikeBeats(line) {
  let sound = 0;
  let sung = 0;
  line.level.forEach((v, i) => { if (v > line.floor * 1.6) { sound++; if (line.midi[i] && line.clear[i] > 0.75) sung++; } });
  return sound > 0 && sung / sound < 0.45;
}

/** Hits on the grid as lanes of steps: { kick: number[], snare: … } with loudness 0–1, and how many steps they last. */
export function beatPattern(hits, clock) {
  const at = stepper(clock);
  const secs = clock.beat / 4;
  const loud = {};
  for (const h of hits) loud[h.kind] = Math.max(loud[h.kind] ?? 0, h.level);
  const placed = hits.map((h) => ({ ...h, step: snapStep(at(h.start), secs) })).filter((h) => h.step >= 0);
  const last = Math.max(0, ...placed.map((h) => h.step));
  const bars = Math.max(1, Math.ceil((last + 1) / 16));
  const lanes = {};
  for (const h of placed) {
    lanes[h.kind] ??= new Array(bars * 16).fill(0);
    lanes[h.kind][h.step] = Math.max(lanes[h.kind][h.step], Math.round((0.45 + 0.55 * (h.level / loud[h.kind])) * 100) / 100);
  }
  return { lanes, bars, hits: placed };
}
