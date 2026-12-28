// Painting tools shared by every composition: seeded noise, pixel fields, soft light, paper, print and grain.
// Compositions draw in design units: the short side of the picture always measures 1000.
import { rngFrom } from '../rand.js';
import { clamp } from '../util.js';
import { rgbOf } from './palette.js';

export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1, 0); return t * t * (3 - 2 * t); };

export function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Gradient noise in -1..1, always the same for the same seed. */
export function noiseFrom(seed) {
  const r = rngFrom(seed);
  const perm = new Uint8Array(512);
  const order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = order[i & 255];
  const gx = Float32Array.from({ length: 256 }, (_, i) => Math.cos((i / 256) * TAU));
  const gy = Float32Array.from({ length: 256 }, (_, i) => Math.sin((i / 256) * TAU));
  const noise = (x, y) => {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const fx = x - X;
    const fy = y - Y;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = perm[(X & 255) + perm[Y & 255]];
    const b = perm[((X + 1) & 255) + perm[Y & 255]];
    const c = perm[(X & 255) + perm[(Y + 1) & 255]];
    const d = perm[((X + 1) & 255) + perm[(Y + 1) & 255]];
    const p = gx[a] * fx + gy[a] * fy;
    const q = gx[b] * (fx - 1) + gy[b] * fy;
    const s = gx[c] * fx + gy[c] * (fy - 1);
    const t = gx[d] * (fx - 1) + gy[d] * (fy - 1);
    const top = p + (q - p) * u;
    return (top + (s + (t - s) * u - top) * v) * 1.41;
  };
  const fbm = (x, y, octaves = 5) => {
    let sum = 0;
    let amp = 0.5;
    for (let i = 0; i < octaves; i++) { sum += noise(x, y) * amp; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; amp *= 0.5; }
    return sum;
  };
  /** Sharp crests, for stone and mountains (0..1). */
  const ridge = (x, y, octaves = 5) => {
    let sum = 0;
    let amp = 0.55;
    for (let i = 0; i < octaves; i++) { const n = 1 - Math.abs(noise(x, y)); sum += n * n * amp; x = x * 2.1 + 5.3; y = y * 2.1 + 31.7; amp *= 0.47; }
    return sum;
  };
  return { noise, fbm, ridge };
}

/** 256 colours between the given stops: [[0, '#…'], …, [1, '#…']]. */
export function ramp(stops) {
  const out = new Float32Array(256 * 3);
  const list = stops.map(([at, c]) => [at, typeof c === 'string' ? rgbOf(c) : c]);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < list.length - 2 && t > list[k + 1][0]) k++;
    const [a, A] = list[k];
    const [b, B] = list[k + 1];
    const x = clamp((t - a) / Math.max(1e-6, b - a), 0, 1, 0);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = A[c] + (B[c] - A[c]) * x;
  }
  return out;
}
export function shade(out, lut, t) {
  const i = Math.max(0, Math.min(255, Math.round(t * 255))) * 3;
  out[0] = lut[i];
  out[1] = lut[i + 1];
  out[2] = lut[i + 2];
}

/** A picture worked out point by point. paint(x, y, out) receives design units and writes red, green, blue, alpha (0–255). */
export function field(W, H, res, paint) {
  const w = Math.round(W >= H ? (res * W) / H : res);
  const h = Math.round(W >= H ? res : (res * H) / W);
  const c = canvasOf(w, h);
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const d = img.data;
  const out = [0, 0, 0, 255];
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    out[3] = 255;
    paint(((x + 0.5) / w) * W, ((y + 0.5) / h) * H, out);
    // Half a level of noise hides the steps of long gradients.
    const n = (((x * 7919 + y * 104729) ^ (x * y)) & 255) / 255 - 0.5;
    d[i] = out[0] + n; d[i + 1] = out[1] + n; d[i + 2] = out[2] + n; d[i + 3] = out[3];
  }
  g.putImageData(img, 0, 0);
  return c;
}

export const rgba = (hex, a) => { const [r, g, b] = rgbOf(hex); return `rgba(${r},${g},${b},${a})`; };
export function mixHex(a, b, t) {
  const A = rgbOf(a);
  const B = rgbOf(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** Vertical (or any) gradient from stops [[0, colour], …]. */
export function sweep(g, [x0, y0, x1, y1], stops) {
  const r = g.createLinearGradient(x0, y0, x1, y1);
  for (const [at, c] of stops) r.addColorStop(at, c);
  return r;
}
/** Soft round light. */
export function glow(g, x, y, r, color, alpha = 1, { sx = 1, sy = 1, blend = 'screen' } = {}) {
  g.save();
  g.globalCompositeOperation = blend;
  g.translate(x, y);
  g.scale(sx, sy);
  const k = g.createRadialGradient(0, 0, 0, 0, 0, r);
  // An eased fall: a straight one leaves a visible ring at its edge.
  for (let i = 0; i <= 10; i++) { const t = i / 10; k.addColorStop(t, rgba(color, alpha * (1 - t) ** 2.6)); }
  g.fillStyle = k;
  g.fillRect(-r, -r, r * 2, r * 2);
  g.restore();
}

/** Blur by going down and up in size: works in every browser and costs the same at any strength. */
export function blurred(src, radius) {
  let c = src;
  const steps = Math.max(1, Math.round(Math.log2(Math.max(2, radius))));
  const sizes = [];
  for (let i = 0; i < steps && c.width > 4 && c.height > 4; i++) {
    sizes.push([c.width, c.height]);
    const n = canvasOf(c.width / 2, c.height / 2);
    const g = n.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, 0, 0, n.width, n.height);
    c = n;
  }
  for (const [w, h] of sizes.reverse()) {
    const n = canvasOf(w, h);
    const g = n.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(c, 0, 0, w, h);
    c = n;
  }
  return c;
}

/** Smooth line through points [[x, y], …]. */
export function curve(g, pts, close = false) {
  const n = pts.length;
  const at = (i) => (close ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  g.moveTo(...pts[0]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
  }
  if (close) g.closePath();
}

/** Value of a list of 0–100 levels at t (0–1), with soft steps between them. */
export function level(list, t) {
  const x = clamp(t, 0, 1, 0) * (list.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  return lerp(list[i], list[Math.min(list.length - 1, i + 1)], f * f * (3 - 2 * f)) / 100;
}

/** The same levels told in a few smooth steps, for outlines that must not tremble. */
export const calm = (list, n = 9) => Array.from({ length: n }, (_, i) => { const a = Math.floor((i * list.length) / n); const b = Math.max(a + 1, Math.floor(((i + 1) * list.length) / n)); return list.slice(a, b).reduce((s, v) => s + v, 0) / (b - a); });

/**
 * Room left by the letters for a centred emblem that reaches `reach` units from its middle.
 * `usual` is the height it has when nothing gets in the way; `least` how small it may become.
 */
export function roomFor(s, reach, usual, least = 0.6) {
  const cy = s.H * usual;
  if (!s.text) return { cy, k: 1 };
  const under = s.text.y + s.text.h / 2 > cy;
  const tall = s.H > s.W * 1.2;
  const [from, to] = under ? [tall ? s.H * 0.06 : 24, s.text.y - 22] : [s.text.y + s.text.h + 22, s.H - 24];
  if (under ? cy + reach <= to : cy - reach >= from) return { cy, k: 1 };
  const k = Math.max(least, Math.min(1, (to - from) / 2 / reach));
  return { cy: under ? Math.min(cy, to - reach * k) : Math.max(cy, from + reach * k), k };
}

const grains = new Map();
/** Film grain, the same picture at any size. */
export function grain(g, w, h, amount, seed = 7) {
  if (amount <= 0) return;
  let tile = grains.get(seed);
  if (!tile) {
    tile = canvasOf(512, 512);
    const r = rngFrom(seed);
    const t = tile.getContext('2d');
    const img = t.createImageData(512, 512);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = 128 + ((r() + r() + r()) / 3 - 0.5) * 330;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    t.putImageData(img, 0, 0);
    grains.set(seed, tile);
  }
  const k = Math.max(0.5, Math.min(w, h) / 1100);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = clamp(amount, 0, 1, 0) * 0.55;
  g.imageSmoothingEnabled = k > 1;
  const pattern = g.createPattern(tile, 'repeat');
  pattern.setTransform(new DOMMatrix().scale(k));
  g.fillStyle = pattern;
  g.fillRect(0, 0, w, h);
  g.restore();
}

/** Darkness of a picture in cells, for printing it as dots: at(x, y) in 0–1 of the picture gives 0 (black) – 1 (white). */
export function tones(img, cells = 200) {
  const w = cells;
  const h = Math.max(1, Math.round((cells * (img.naturalHeight ?? img.height)) / (img.naturalWidth ?? img.width)));
  const c = canvasOf(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const v = new Float32Array(w * h);
  const a = new Float32Array(w * h);
  for (let i = 0; i < v.length; i++) { v[i] = (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255; a[i] = d[i * 4 + 3] / 255; }
  const sorted = [...v].filter((_, i) => a[i] > 0.5).sort((x, y) => x - y);
  const lo = sorted[Math.floor(sorted.length * 0.04)] ?? 0;
  const hi = sorted[Math.floor(sorted.length * 0.97)] ?? 1;
  // Dark photographs would print as one black block: bring their middle grey to the middle.
  const middle = clamp(((sorted[Math.floor(sorted.length / 2)] ?? 0.5) - lo) / Math.max(0.05, hi - lo), 0.04, 0.96, 0.5);
  const gamma = clamp(Math.log(0.56) / Math.log(middle), 0.3, 1.8, 1);
  const read = (list) => (x, y) => {
    const X = clamp(x * w - 0.5, 0, w - 1.001, 0);
    const Y = clamp(y * h - 0.5, 0, h - 1.001, 0);
    const i = Math.floor(X);
    const j = Math.floor(Y);
    const p = list[j * w + i];
    const q = list[j * w + i + 1] ?? p;
    const r = list[(j + 1) * w + i] ?? p;
    const s = list[(j + 1) * w + i + 1] ?? r;
    return lerp(lerp(p, q, X - i), lerp(r, s, X - i), Y - j);
  };
  const raw = read(v);
  return { at: (x, y) => clamp((raw(x, y) - lo) / Math.max(0.05, hi - lo), 0, 1, 0) ** gamma, alpha: read(a), ratio: w / h };
}

/** Paper with fibres, lit from one side. */
export function paper(W, H, n, color, strength = 1, res = 700) {
  const [r, g, b] = rgbOf(color);
  return field(W, H, res, (x, y, out) => {
    const v = (n.fbm(x / 180, y / 180, 3) * 9 + n.noise(x / 2.6, y / 9) * 5 + n.noise(x / 7, y / 2.4) * 5 + n.noise(x * 1.1, y * 1.1) * 4) * strength;
    out[0] = r + v; out[1] = g + v; out[2] = b + v * 0.9;
  });
}
