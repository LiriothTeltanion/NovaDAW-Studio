// What makes a cover breathe: the subject set apart from its scene, light that follows the kick, mist, water, and what
// falls or rises in the air. Everything is a function of the point of the loop, t from 0 to 1, with whole turns only, so
// that the last picture meets the first.
import { TAU, blurred, canvasOf, glow, noiseFrom, rgba, smooth } from './paint.js';
import { GRID, subjectBox, subjectMap } from './subject.js';
import { pictureOf } from './prompt.js';
import { rngFrom } from '../rand.js';

const HAS = {
  rain: 'lluvia gota rain storm temporal paraguas', snow: 'copo winter snow december january ice',
  embers: 'fuego llama volcan burning ashes cerilla', candle: 'vela farol',
  water: 'ola barco barcopapel ancla faro isla pez ballena medusa delfin cisne harbour beach river lake island underwater marea abismo',
  stars: 'estrella cometa constelacion planeta luna lunallena fases night midnight satelite cohete limbo',
  petals: 'rosa amapola tulipan hoja spring autumn garden arbol', mist: 'fog cave hill north montana espesura smoke',
};
const SETS = Object.entries(HAS).map(([id, words]) => [id, new Set(words.split(' '))]);
/** What moves in the air of a song's scene. Only its own words decide it. */
export function airOf(recipe) {
  const p = pictureOf(recipe.traits, recipe.title ?? '');
  const ids = [...p.things, p.place, ...p.said];
  return new Set(SETS.filter(([, set]) => ids.some((id) => set.has(id))).map(([id]) => id));
}

/** Two copies of something that travels, half a turn apart: one fades in as the other fades out, so any speed can loop. */
export const relay = (t, turns = 1) => [0, 0.5].map((half) => { const p = (t * turns + half) % 1; return { at: p - 0.5, alpha: Math.sin(p * Math.PI) ** 2 }; });

/** How bright a picture is, from 0 to 1. */
function brightness(canvas) {
  const c = canvasOf(32, 32);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(canvas, 0, 0, 32, 32);
  const d = g.getImageData(0, 0, 32, 32).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
  return sum / (d.length / 4) / 255;
}
/** True when a layer covers the page up to its edges: such a layer may not show them when it moves. */
export function bleeds(canvas) {
  const c = canvasOf(24, 24);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(canvas, 0, 0, 24, 24);
  const d = g.getImageData(0, 0, 24, 24).data;
  let [full, all] = [0, 0];
  for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) if (!x || !y || x === 23 || y === 23) { all++; if (d[(y * 24 + x) * 4 + 3] > 40) full++; }
  return full / all > 0.2;
}

/**
 * A photograph in two planes: the subject cut out softly, and the scene behind it with the hole filled in from around.
 * @returns {{ plate, figure, base: [number, number], horizon: number, apart: boolean }} positions in shares of the page
 */
export function planes(canvas) {
  const [w, h] = [canvas.width, canvas.height];
  const read = canvasOf(256, 256);
  const rg = read.getContext('2d', { willReadFrequently: true });
  rg.imageSmoothingQuality = 'high';
  rg.drawImage(canvas, 0, 0, 256, 256);
  const map = subjectMap(rg.getImageData(0, 0, 256, 256).data, 256, 256);
  const box = subjectBox(map) ?? { x: 0.4, y: 0.4, w: 0.2, h: 0.2 };
  const horizon = Math.min(0.9, box.y + box.h * 0.8);
  // A row of houses or a wood is the scene itself, not something in front of it.
  if (box.w > 0.72 || box.w * box.h > 0.55 || box.w * box.h < 0.004) return { plate: canvas, figure: null, base: [0.5, horizon], horizon, apart: false };
  const small = canvasOf(GRID, GRID);
  const sg = small.getContext('2d');
  const data = sg.createImageData(GRID, GRID);
  for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
    // Room around it, more above: a mast, a flame or a chimney ends in something too thin to be measured.
    let v = 0;
    for (let y = -2; y <= 5; y++) for (let x = -2; x <= 2; x++) {
      const [a, b] = [r + y, c + x];
      if (a >= 0 && b >= 0 && a < GRID && b < GRID) v = Math.max(v, smooth(0.05, 0.26, map[a * GRID + b]) * (Math.abs(x) === 2 || y === -2 || y > 3 ? 0.75 : 1));
    }
    data.data[(r * GRID + c) * 4 + 3] = 255 * Math.min(1, v * 1.3);
  }
  sg.putImageData(data, 0, 0);
  const mask = canvasOf(w, h);
  const mg = mask.getContext('2d');
  mg.imageSmoothingQuality = 'high';
  mg.drawImage(blurredUp(small), 0, 0, w, h);
  const figure = canvasOf(w, h);
  const fg = figure.getContext('2d');
  fg.drawImage(canvas, 0, 0);
  fg.globalCompositeOperation = 'destination-in';
  fg.drawImage(mask, 0, 0);
  const holed = canvasOf(w, h);
  const hg = holed.getContext('2d');
  hg.drawImage(canvas, 0, 0);
  hg.globalCompositeOperation = 'destination-out';
  hg.drawImage(mask, 0, 0); hg.drawImage(mask, 0, 0);
  const plate = canvasOf(w, h);
  const pg = plate.getContext('2d');
  pg.imageSmoothingQuality = 'high';
  pg.drawImage(filled(canvas, mask), 0, 0, w, h);
  pg.drawImage(holed, 0, 0);
  return { plate, figure, base: [box.x + box.w / 2, Math.min(1, box.y + box.h)], horizon, apart: true };
}
/** The picture without what the mask covers: every row goes on from one side to the other, so that a horizon stays straight. */
function filled(canvas, mask) {
  const [w, h] = [128, Math.min(480, canvas.height)];
  const read = (src) => { const c = canvasOf(w, h); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, w, h); return [c, g, g.getImageData(0, 0, w, h)]; };
  const [out, g, img] = read(canvas);
  const hole = read(mask)[2].data;
  const d = img.data;
  bridge(d, (i) => hole[i * 4 + 3] > 6, w, h);
  g.putImageData(img, 0, 0);
  return out;
}
/** Joins both sides of every hole of RGBA rows. `open(i)` tells whether pixel `i` is missing. */
export function bridge(d, open, w, h) {
  const side = (y, x, step) => {
    // The mean of a few pixels at the edge of the hole, or null at the end of the page.
    const sum = [0, 0, 0];
    let n = 0;
    for (let q = Math.max(0, y - 1); q <= Math.min(h - 1, y + 1); q++) for (let i = 0, c = x; i < 4 && c >= 0 && c < w; i++, c += step) { if (open(q * w + c)) continue; const j = (q * w + c) * 4; for (let k = 0; k < 3; k++) sum[k] += d[j + k]; n++; }
    return n ? sum.map((v) => v / n) : null;
  };
  const jobs = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!open(y * w + x)) continue;
    const from = x;
    while (x < w && open(y * w + x)) x++;
    jobs.push([y, from, x, side(y, from - 1, -1), side(y, x, 1)]);
  }
  let last = null;
  for (const [y, from, to, left, right] of jobs) {
    const [a, b] = [left ?? right ?? last, right ?? left ?? last];
    if (!a) continue;
    last = a;
    for (let x = from; x < to; x++) { const t = (x - from + 1) / (to - from + 1); const i = (y * w + x) * 4; for (let k = 0; k < 3; k++) d[i + k] = a[k] + (b[k] - a[k]) * t; d[i + 3] = 255; }
  }
}
/** A tiny mask made bigger without its squares. */
function blurredUp(small) {
  const c = canvasOf(small.width * 8, small.height * 8);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, c.width, c.height);
  return blurred(c, 8);
}

/** Paints the scene behind: what is near moves more than what is far, and water ripples. */
export function drawPlate(g, plate, { horizon, base }, w, h, { side, zoom, tall, ripple, t }) {
  const step = Math.max(2, Math.round(h / 360));
  const k = Math.min(w, h) / 1000;
  const grow = 1.035 * zoom;
  // It opens around what stands on it.
  const [cx, cy] = [Math.min(0.72, Math.max(0.28, base[0])) * w, base[1] * h];
  for (let y = 0; y < h; y += step) {
    const near = Math.max(0, (y / h - horizon) / Math.max(0.1, 1 - horizon));
    const wave = ripple ? Math.sin(y / (9 * k) / (0.6 + near) + t * TAU * 3) * (0.8 + 5 * near) * k * Math.min(1, near * 12) : 0;
    const x = side * (0.35 + near) + wave;
    const from = cy + (y - cy) / tall;
    g.drawImage(plate, 0, from, w, step / tall, cx - cx * grow + x, y, w * grow, step + 0.5);
  }
}

/** Light and air over a cover. `paint(g, t, hit)` goes over the scene and below the letters. */
export function atmosphere(recipe, still, w, h, colors, { made, photo }) {
  const k = Math.min(w, h) / 1000;
  const bright = brightness(still);
  const dark = 1 - smooth(0.32, 0.66, bright);
  const air = photo && !made ? new Set() : airOf(recipe);
  const r = rngFrom(recipe.seed + 77);
  // Mist: one soft cloud wider than the page.
  const n = noiseFrom(recipe.seed + 9);
  const mist = canvasOf(160, 90);
  const mg = mist.getContext('2d');
  const d = mg.createImageData(160, 90);
  for (let y = 0; y < 90; y++) for (let x = 0; x < 160; x++) {
    const v = n.fbm ? n.fbm(x / 34, y / 17, 4) : 0;
    const i = (y * 160 + x) * 4;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
    d.data[i + 3] = 255 * smooth(-0.05, 0.75, v) * Math.sin((y / 89) * Math.PI) * Math.min(1, x / 24, (159 - x) / 24);
  }
  mg.putImageData(d, 0, 0);
  const bloom = canvasOf(w / 8, h / 8);
  const bg = bloom.getContext('2d');
  const many = (count) => Array.from({ length: count }, () => ({ x: r(), y: r(), z: 0.35 + r() * 0.65, phase: r(), wave: r() * TAU, lean: r() - 0.5 }));
  const drops = air.has('rain') ? many(150) : [];
  const flakes = air.has('snow') && !air.has('rain') ? many(110) : [];
  const sparks = air.has('embers') ? many(70) : air.has('candle') ? many(14) : [];
  const leaves = air.has('petals') && !drops.length && !flakes.length ? many(18) : [];
  const stars = air.has('stars') && dark > 0.4 ? many(46) : [];
  const motes = !drops.length && !flakes.length && !sparks.length ? many(34) : [];
  const flake = canvasOf(32, 32);
  glow(flake.getContext('2d'), 16, 16, 15, '#ffffff', 1, { blend: 'source-over' });

  const paint = (g, t, hit, calm) => {
    g.save();
    // The lights of the picture itself bloom with the kick.
    if (dark > 0.05) {
      bg.globalCompositeOperation = 'copy'; bg.drawImage(g.canvas, 0, 0, bloom.width, bloom.height);
      bg.globalCompositeOperation = 'multiply'; bg.drawImage(bloom, 0, 0); bg.drawImage(bloom, 0, 0);
      const soft = blurred(bloom, 6);
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = dark * Math.min(1, (calm ? 0.18 + 0.12 * Math.sin(t * TAU) : 0.16 + 0.62 * hit));
      g.imageSmoothingQuality = 'high';
      g.drawImage(soft, 0, 0, w, h);
    }
    // A breath of light crosses the page once in every loop.
    const at = -0.8 + 2.6 * t;
    const beam = g.createLinearGradient((at - 0.35) * w, 0, (at + 0.35) * w, h * 0.35);
    beam.addColorStop(0, rgba('#ffffff', 0)); beam.addColorStop(0.5, rgba('#ffffff', 0.34 + 0.12 * (1 - dark))); beam.addColorStop(1, rgba('#ffffff', 0));
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 1;
    g.fillStyle = beam; g.fillRect(0, 0, w, h);
    if (calm) { g.restore(); return; }
    g.globalCompositeOperation = dark > 0.5 ? 'screen' : 'soft-light';
    for (const [y, tall, speed, strength] of [[0.05, 0.5, 0.55, 1], [0.5, 0.42, -0.42, air.has('mist') || air.has('rain') || air.has('water') ? 1 : 0.4]]) for (const { at: p, alpha } of relay(t)) {
      g.globalAlpha = alpha * strength * (dark > 0.5 ? (air.has('mist') ? 0.24 : 0.12) : 0.5);
      g.drawImage(mist, (-0.35 + p * speed) * w, y * h, w * 1.7, tall * h);
    }
    g.globalCompositeOperation = 'screen';
    for (const s of stars) {
      const a = Math.sin(t * TAU * (1 + Math.floor(s.z * 3)) + s.wave);
      if (a > 0) glow(g, s.x * w, s.y * h * 0.5, (3 + 6 * s.z) * k, '#ffffff', a * (0.45 + 0.5 * hit));
    }
    for (const s of motes) {
      const p = (s.phase + t) % 1;
      glow(g, s.x * w + Math.sin(p * TAU + s.wave) * 34 * k, (s.y + 0.09 * (0.5 - p)) * h, (4 + 8 * s.z) * k, colors[4], Math.sin(p * Math.PI) * 0.5 * s.z);
    }
    for (const s of sparks) {
      const p = (s.phase + t * (1 + Math.round(s.z))) % 1;
      const x = (0.5 + (s.x - 0.5) * (0.35 + 0.75 * p)) * w + Math.sin(p * TAU + s.wave) * 26 * k;
      glow(g, x, h * (0.98 - p * 1.02), (3 + 6 * s.z) * k * (1 + 0.5 * hit), p < 0.3 ? '#ffd27a' : '#ff7a2c', Math.sin(p * Math.PI) ** 0.7 * 0.95);
    }
    g.globalCompositeOperation = 'source-over';
    if (drops.length) {
      g.lineCap = 'round'; g.strokeStyle = dark > 0.5 ? '#dfeaf5' : '#eef5fb';
      for (const s of drops) {
        const p = (s.phase + t * (5 + Math.round(s.z * 6))) % 1;
        const long = (26 + 46 * s.z) * k;
        const [x, y] = [(s.x * 1.2 - 0.1) * w - p * 0.05 * w, (p * 1.2 - 0.1) * h];
        g.globalAlpha = 0.1 + 0.34 * s.z; g.lineWidth = (0.8 + 1.5 * s.z) * k;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - long * 0.045, y + long); g.stroke();
      }
    }
    for (const s of flakes) {
      const p = (s.phase + t * (1 + Math.floor(s.z * 1.9))) % 1;
      const size = (5 + 13 * s.z ** 2) * k;
      g.globalAlpha = 0.35 + 0.6 * s.z;
      g.drawImage(flake, s.x * w + Math.sin(p * TAU * 2 + s.wave) * 20 * k * s.z - size, (p * 1.1 - 0.05) * h - size, size * 2, size * 2);
    }
    for (const s of leaves) {
      const p = (s.phase + t) % 1;
      g.save();
      g.translate((s.x + (p - 0.5) * 0.24) * w + Math.sin(p * TAU * 2 + s.wave) * 30 * k, (p * 1.12 - 0.06) * h);
      g.rotate(s.wave + p * TAU * (s.lean > 0 ? 1 : -1)); g.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(p * TAU * 2 + s.wave)));
      g.globalAlpha = 0.75; g.fillStyle = colors[s.lean > 0 ? 3 : 2];
      const q = (6 + 7 * s.z) * k;
      g.beginPath(); g.moveTo(0, -q); g.quadraticCurveTo(q, -q * 0.3, 0, q); g.quadraticCurveTo(-q, -q * 0.3, 0, -q); g.fill();
      g.restore();
    }
    g.restore();
  };
  paint.has = (id) => air.has(id);
  return paint;
}
