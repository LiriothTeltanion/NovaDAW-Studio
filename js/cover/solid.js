// Gives a flat drawing weight: its parts become a relief, the relief gets light, and the light says what it is made of.
import { canvasOf, mixHex, ramp } from './paint.js';
import { rgbOf } from './palette.js';

export const MATERIALS = ['volumen', 'piedra', 'cromo', 'contraluz', 'cristal'];
const LIMIT = 820;

/** Brightness times presence of every pixel, 0–1. */
function heights(c) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
  const out = new Float32Array(c.width * c.height);
  for (let i = 0; i < out.length; i++) out[i] = (d[i * 4] * d[i * 4 + 3]) / 65025;
  return out;
}

/** Soft copy of a height map. Worked out in fractions: eight bits per pixel would leave steps in the light. */
function softened(src, w, radius) {
  const r = Math.max(1, Math.round(radius / 1.6));
  let from = src;
  for (let pass = 0; pass < 2; pass++) for (const across of [true, false]) {
    const to = new Float32Array(from.length);
    const [step, jump] = across ? [1, w] : [w, 1];
    for (let j = 0; j < w; j++) {
      const at = j * jump;
      let sum = 0;
      for (let i = 0; i < r; i++) sum += from[at + i * step];
      for (let i = 0; i < w; i++) {
        if (i + r < w) sum += from[at + (i + r) * step];
        if (i - r - 1 >= 0) sum -= from[at + (i - r - 1) * step];
        to[at + i * step] = sum / (2 * r + 1);
      }
    }
    from = to;
  }
  return from;
}

/**
 * @param sheet (px, tones) → canvas with the drawing in those four colours
 * @param px size wanted; the light is worked out on a smaller sheet and the edge stays sharp
 * @param o { material, inks, colors: { deep, mid, hot, light }, sun: [x, y] towards the light, noise }
 */
export function modelled(sheet, px, { material, inks, colors, sun = [-0.55, -0.7], noise }) {
  const w = Math.min(px, LIMIT);
  const flat = sheet(w, inks);
  const relief = heights(sheet(w, { b: '#9c9c9c', d: '#6e6e6e', l: '#c4c4c4', a: '#d8d8d8' }));
  const body = heights(sheet(w, { b: '#fff', d: '#fff', l: '#fff', a: '#fff' }));
  const [round, soft, fine] = [softened(body, w, w / 9), softened(relief, w, w / 42), softened(relief, w, w / 170)];
  const g = flat.getContext('2d', { willReadFrequently: true });
  const img = g.getImageData(0, 0, w, w);
  const d = img.data;
  const stone = material === 'piedra';
  const chrome = material === 'cromo';
  const glass = material === 'cristal';
  const back = material === 'contraluz';
  const [deep, mid, hot, light] = [colors.deep, colors.mid, colors.hot, colors.light].map(rgbOf);
  const [lx, ly] = sun;
  const long = Math.hypot(lx, ly, 0.75);
  const L = [lx / long, ly / long, 0.75 / long];
  const side = Math.hypot(lx, ly) || 1;
  const [sx, sy] = [lx / side, ly / side];
  // Polished metal mirrors a horizon that does not exist: dark ground, a bright line and the sky.
  const mirror = chrome && ramp([[0, mixHex(colors.light, '#ffffff', 0.5)], [0.2, colors.hot], [0.4, mixHex(colors.mid, colors.deep, 0.3)], [0.52, colors.deep], [0.56, '#ffffff'], [0.68, colors.light], [0.85, colors.mid], [1, colors.deep]]);
  const h = new Float32Array(w * w);
  for (let i = 0; i < h.length; i++) h[i] = round[i] * 0.34 + soft[i] * 0.085 + fine[i] * 0.022;
  if (stone) for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) h[y * w + x] += noise.fbm((x / w) * 26, (y / w) * 26, 4) * 0.0042;
  for (let y = 1; y < w - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const q = i * 4;
    const here = d[q + 3];
    if (here < 4) continue;
    let nx = -(h[i + 1] - h[i - 1]) * w * 0.62;
    let ny = -(h[i + w] - h[i - w]) * w * 0.62;
    const nl = Math.hypot(nx, ny, 1);
    nx /= nl; ny /= nl;
    const nz = 1 / nl;
    const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
    const edge = (1 - nz) ** 1.5;
    const rim = Math.max(0, nx * sx + ny * sy) * edge;
    let base = [d[q], d[q + 1], d[q + 2]];
    let out;
    if (chrome) {
      const v = Math.min(0.999, Math.max(0, 0.5 + ny * 0.78 + nx * 0.16 + noise.fbm(x / w * 2.2 + nx, y / w * 2.2 + ny, 2) * 0.14));
      const j = Math.floor(v * (mirror.length / 3 - 1)) * 3;
      const grey = (base[0] + base[1] + base[2]) / 765;
      out = [0, 1, 2].map((c) => mirror[j + c] * (0.62 + grey * 0.5) + 200 * diff ** 26);
    } else if (stone) {
      const grey = (base[0] * 0.3 + base[1] * 0.59 + base[2] * 0.11) / 255;
      const spot = 0.86 + noise.fbm((x / w) * 9 + 4, (y / w) * 9, 4) * 0.5;
      base = [0, 1, 2].map((c) => (light[c] * 0.62 + mid[c] * 0.38) * (0.34 + grey * 0.8) * spot);
      out = [0, 1, 2].map((c) => base[c] * (0.16 + diff * 1.12) + deep[c] * 0.35 * (1 - diff) + hot[c] * rim * 0.5);
    } else if (back) {
      out = [0, 1, 2].map((c) => deep[c] * 0.6 + base[c] * 0.2 * diff + mid[c] * 0.1 + (hot[c] * 0.5 + light[c] * 0.75) * Math.min(1, rim * 3.2));
    } else if (glass) {
      out = [0, 1, 2].map((c) => base[c] * 0.35 + hot[c] * 0.25 + light[c] * (edge * 0.75 + rim * 0.6) + 255 * diff ** 34);
    } else {
      out = [0, 1, 2].map((c) => base[c] * (0.3 + diff * 0.86) + deep[c] * 0.3 * (1 - diff) + light[c] * rim * 0.62 + 95 * diff ** 30);
    }
    for (let c = 0; c < 3; c++) d[q + c] = out[c];
    d[q + 3] = glass ? here * Math.min(1, 0.3 + edge * 0.95 + diff ** 20) : 255;
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.putImageData(img, 0, 0);
  if (glass && w === px) return flat;
  // The sharp outline at full size, with the light poured inside.
  const sharp = sheet(px, inks);
  const p = sharp.getContext('2d');
  p.setTransform(1, 0, 0, 1, 0, 0);
  p.globalCompositeOperation = glass ? 'source-in' : 'source-atop';
  p.imageSmoothingQuality = 'high';
  p.drawImage(flat, 0, 0, px, px);
  return sharp;
}

/** The drawing of `sheet` in one colour, for shadows and hazes. */
export function tinted(src, color) {
  const c = canvasOf(src.width, src.height);
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  return c;
}
