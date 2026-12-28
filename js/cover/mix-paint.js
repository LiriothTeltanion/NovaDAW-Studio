// The materials of the layered engine: ways to print a drawing, places to put it, light, wear and frames.
import { blurred, canvasOf, curve, glow, level, lerp, mixHex, rgba, sweep, TAU } from './paint.js';
import { MATERIALS, modelled } from './solid.js';
import { SYMBOLS } from './symbols.js';

// ---------- the drawing, printed in many ways ----------

const paths = new Map();
function partsOf(id) {
  if (!paths.has(id)) paths.set(id, SYMBOLS[id][2].map(([tone, d, width]) => ({ tone, path: new Path2D(d), width })));
  return paths.get(id);
}
/** All parts in their inks, in the 100 × 100 box. `only` keeps some tones. */
function inked(g, id, inks, only = 'bdla') {
  g.lineCap = g.lineJoin = 'round';
  for (const { tone, path, width } of partsOf(id)) {
    if (!only.includes(tone)) continue;
    if (width) { g.strokeStyle = inks[tone]; g.lineWidth = width; g.stroke(path); } else { g.fillStyle = inks[tone]; g.fill(path); }
  }
}
const outline = (g, id, width, color) => {
  g.strokeStyle = color; g.lineJoin = g.lineCap = 'round';
  for (const p of partsOf(id)) { g.lineWidth = width * 2 + (p.width ?? 0); g.stroke(p.path); }
};
/** The drawing on a sheet of its own, `px` pixels per side, with room around it. */
export const PAD = 14;
export function plate(id, px, inks, only) {
  const c = canvasOf(px, px);
  const g = c.getContext('2d');
  const q = px / (100 + PAD * 2);
  g.setTransform(q, 0, 0, q, PAD * q, PAD * q);
  inked(g, id, inks, only);
  return c;
}
const GREY = { b: '#4a4a4a', d: '#141414', l: '#ececec', a: '#9a9a9a' };
/** Darkness and presence of the drawing at any point of its padded box (0–1). */
function reader(id, px = 200) {
  const c = plate(id, px, GREY);
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
  return (u, v) => {
    const x = Math.floor(u * c.width);
    const y = Math.floor(v * c.height);
    if (x < 0 || y < 0 || x >= c.width || y >= c.height) return [0, 0];
    const i = (y * c.width + x) * 4;
    return [1 - d[i] / 255, d[i + 3] / 255];
  };
}
/** One ink: the body prints, the light is left out and the shade is cut with a fine line. */
function single(g, id, ink) {
  const c = canvasOf(g.px, g.px);
  const q = c.getContext('2d');
  const s = c.width / (100 + PAD * 2);
  q.setTransform(s, 0, 0, s, PAD * s, PAD * s);
  inked(q, id, { b: ink, a: ink, l: ink, d: ink });
  q.globalCompositeOperation = 'destination-out';
  q.lineJoin = q.lineCap = 'round';
  for (const { tone, path, width } of partsOf(id)) {
    if (tone === 'l') { if (width) { q.lineWidth = Math.max(1.4, width); q.stroke(path); } else q.fill(path); }
    if (tone === 'd' || tone === 'a') { q.lineWidth = width ? Math.max(1.2, width * 0.5) : 1.5; q.stroke(path); }
  }
  return c;
}

/**
 * Ways to print a drawing: [name, needs, paint]. `g` works in the 100 box, already in place; `o` has inks, noise, random and scale.
 * needs: 'oscuro' only over dark grounds, 'claro' only over light ones, '' anywhere.
 */
export const STYLES = {
  plano: ['Tintas planas', '', (g, id, o) => inked(g, id, o.inks)],
  linograbado: ['Grabado a una tinta', '', (g, id, o) => { g.drawImage(single({ px: o.px }, id, o.inks.b), -PAD, -PAD, 100 + PAD * 2, 100 + PAD * 2); }],
  linea: ['Solo línea', '', (g, id, o) => {
    g.lineJoin = g.lineCap = 'round';
    for (const { tone, path, width } of partsOf(id)) {
      const ink = tone === 'a' ? o.inks.a : o.inks.b;
      if (width) {
        if (width < 2.6) { g.strokeStyle = ink; g.lineWidth = 1.1; g.stroke(path); continue; }
        // A thick stroke becomes a tube: ink outside, ground inside.
        g.strokeStyle = ink; g.lineWidth = width; g.stroke(path);
        g.strokeStyle = o.ground; g.lineWidth = width - 2.2; g.stroke(path);
      } else { g.fillStyle = tone === 'a' ? rgba(o.inks.a, 0.9) : o.ground; g.fill(path); g.strokeStyle = ink; g.lineWidth = 1.3; g.stroke(path); }
    }
  }],
  trama: ['Trama de puntos', '', (g, id, o) => {
    const at = reader(id);
    const cell = 2.1;
    g.fillStyle = o.inks.b;
    g.beginPath();
    for (let i = -46; i <= 46; i++) for (let j = -46; j <= 46; j++) {
      const x = 50 + (i * 0.924 - j * 0.383) * cell;
      const y = 50 + (i * 0.383 + j * 0.924) * cell;
      const [dark, here] = at((x + PAD) / (100 + PAD * 2), (y + PAD) / (100 + PAD * 2));
      if (here < 0.4) continue;
      const r = Math.sqrt(Math.max(0.05, dark)) * cell * 0.7;
      g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU);
    }
    g.fill();
  }],
  grabado: ['Grabado a buril', '', (g, id, o) => {
    const at = reader(id, 260);
    g.fillStyle = o.inks.b;
    for (let y = -6; y < 107; y += 1.55) {
      let open = null;
      for (let x = -10; x <= 110; x += 0.75) {
        const bend = Math.sin(x / 13 + o.phase) * 1.7 + Math.sin(y / 9) * 0.6;
        const [dark, here] = at((x + PAD) / (100 + PAD * 2), (y + bend + PAD) / (100 + PAD * 2));
        const w = here > 0.5 ? Math.max(0.12, dark * 1.42) : 0;
        if (w && !open) open = [];
        if (w) open.push([x, y + bend, w / 2]);
        if ((!w || x > 109) && open) {
          if (open.length > 1) {
            g.beginPath();
            open.forEach(([a, b, h], i) => (i ? g.lineTo(a, b - h) : g.moveTo(a, b - h)));
            open.reverse().forEach(([a, b, h]) => g.lineTo(a, b + h));
            g.fill();
          }
          open = null;
        }
      }
    }
    outline(g, id, 0.35, o.inks.b);
  }],
  eco: ['Ecos de color', '', (g, id, o) => {
    const bands = [o.inks.a, o.ground, o.inks.b, o.ground, o.inks.d === o.ground ? o.inks.a : o.inks.d, o.ground, o.inks.a];
    bands.forEach((c, i) => outline(g, id, (bands.length - i) * 3.1, c));
    inked(g, id, o.inks);
  }],
  relieve: ['Con luz y sombra', '', (g, id, o) => {
    const c = plate(id, o.px, o.inks);
    const q = c.getContext('2d');
    const w = c.width;
    q.setTransform(1, 0, 0, 1, 0, 0);
    q.globalCompositeOperation = 'source-atop';
    q.globalAlpha = 0.5; q.fillStyle = sweep(q, [0, 0, w, w], [[0, '#ffffff'], [0.45, rgba('#ffffff', 0)]]); q.fillRect(0, 0, w, w);
    q.globalAlpha = 0.65; q.fillStyle = sweep(q, [0, 0, w, w], [[0.45, rgba('#000000', 0)], [1, '#000000']]); q.fillRect(0, 0, w, w);
    const shadow = canvasOf(w, w);
    const h = shadow.getContext('2d');
    h.drawImage(c, 0, 0); h.globalCompositeOperation = 'source-in'; h.fillStyle = '#000'; h.fillRect(0, 0, w, w);
    const box = [-PAD, -PAD, 100 + PAD * 2, 100 + PAD * 2];
    g.globalAlpha = 0.5; g.drawImage(blurred(shadow, w / 26), box[0] + 3, box[1] + 5, box[2], box[3]);
    g.globalAlpha = 1; g.drawImage(c, ...box);
  }],
  pixel: ['En píxeles', '', (g, id, o) => {
    const n = 40;
    const c = plate(id, n, o.inks);
    const d = c.getContext('2d', { willReadFrequently: true });
    const img = d.getImageData(0, 0, c.width, c.height);
    for (let i = 3; i < img.data.length; i += 4) img.data[i] = img.data[i] > 110 ? 255 : 0;
    d.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = false;
    g.drawImage(c, -PAD, -PAD, 100 + PAD * 2, 100 + PAD * 2);
    g.imageSmoothingEnabled = true;
  }],
  cortes: ['Cortado en tiras', '', (g, id, o) => {
    const c = plate(id, o.px, o.inks);
    const full = 100 + PAD * 2;
    const n = 9 + Math.floor(o.r() * 8);
    for (let i = 0; i < n; i++) {
      const y = i / n;
      const dx = (o.r() - 0.5) * (i % 2 ? 22 : 9);
      g.drawImage(c, 0, y * c.height, c.width, c.height / n, -PAD + dx, -PAD + y * full, full, full / n - 0.5);
    }
  }],
  puntillismo: ['Puntillismo', '', (g, id, o) => {
    const at = reader(id, 260);
    g.fillStyle = o.inks.b;
    g.beginPath();
    for (let i = 0; i < 15000; i++) {
      const x = o.r() * 104 - 2;
      const y = o.r() * 104 - 2;
      const [dark, here] = at((x + PAD) / (100 + PAD * 2), (y + PAD) / (100 + PAD * 2));
      if (here < 0.5 || o.r() > 0.06 + dark * 1.05) continue;
      const r = 0.24 + o.r() * 0.3;
      g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU);
    }
    g.fill();
    outline(g, id, 0.22, o.inks.b);
  }],
  papel: ['Papel recortado', '', (g, id, o) => {
    for (const p of partsOf(id)) {
      g.save();
      g.shadowColor = 'rgba(0,0,0,.42)'; g.shadowBlur = 3.4 * o.k; g.shadowOffsetX = 0.9 * o.k; g.shadowOffsetY = 1.7 * o.k;
      g.lineCap = g.lineJoin = 'round';
      if (p.width) { g.strokeStyle = o.inks[p.tone]; g.lineWidth = p.width; g.stroke(p.path); } else { g.fillStyle = o.inks[p.tone]; g.fill(p.path); }
      g.restore();
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 0.35; if (!p.width) g.stroke(p.path);
    }
  }],
  sobreimpreso: ['Dos tintas corridas', '', (g, id, o) => {
    const two = [[o.inks.a, -2.6, -1.4], [o.inks.b, 2.2, 1.2]];
    for (const [ink, dx, dy] of two) {
      g.save(); g.translate(dx, dy); g.globalCompositeOperation = o.light ? 'multiply' : 'screen';
      g.drawImage(single({ px: o.px }, id, ink), -PAD, -PAD, 100 + PAD * 2, 100 + PAD * 2);
      g.restore();
    }
  }],
  neon: ['Tubo de neón', 'oscuro', (g, id, o) => {
    g.lineJoin = g.lineCap = 'round';
    for (const { tone, path, width } of partsOf(id)) {
      if (tone === 'l' && !width) continue;
      const ink = tone === 'a' ? o.inks.b : o.inks.a;
      g.save();
      g.shadowColor = ink; g.strokeStyle = ink; g.lineWidth = 1.7;
      for (const b of [13, 5]) { g.shadowBlur = b * o.k; g.stroke(path); }
      g.shadowBlur = 0; g.strokeStyle = mixHex(ink, '#ffffff', 0.72); g.lineWidth = 0.8; g.stroke(path);
      g.restore();
    }
  }],
  mosaico: ['Teselas', '', (g, id, o) => {
    const c = plate(id, 300, o.inks);
    const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
    const full = 100 + PAD * 2;
    const n = 46;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [u, v] = [(i + 0.5) / n, (j + 0.5) / n];
      const q = (Math.floor(v * c.height) * c.width + Math.floor(u * c.width)) * 4;
      if (d[q + 3] < 130) continue;
      const m = o.r() * 0.22;
      g.fillStyle = mixHex(`#${[0, 1, 2].map((z) => d[q + z].toString(16).padStart(2, '0')).join('')}`, o.r() < 0.5 ? '#ffffff' : '#000000', m);
      g.save(); g.translate(u * full - PAD, v * full - PAD); g.rotate((o.r() - 0.5) * 0.3); const s = (full / n) * 0.43; g.fillRect(-s, -s, s * 2, s * 2); g.restore();
    }
  }],
  desenfocado: ['Desenfocado', '', (g, id, o) => {
    const c = plate(id, Math.min(420, o.px), o.inks);
    g.drawImage(blurred(c, c.width / 34), -PAD, -PAD, 100 + PAD * 2, 100 + PAD * 2);
    g.globalAlpha = 0.5; g.drawImage(blurred(c, c.width / 90), -PAD + 1.6, -PAD, 100 + PAD * 2, 100 + PAD * 2); g.globalAlpha = 1;
  }],
  ...Object.fromEntries([['volumen', 'Con volumen'], ['piedra', 'Tallado en piedra'], ['cromo', 'Metal pulido'], ['contraluz', 'A contraluz'], ['cristal', 'De cristal']].map(([id0, name]) => [id0, [name, '', (g, id, o) => g.drawImage(modelled((px, tones) => plate(id, px, tones), o.px, { material: id0, inks: o.inks, colors: o.colors, sun: o.sun, noise: o.n }), -PAD, -PAD, 100 + PAD * 2, 100 + PAD * 2)]])),
};
export const isSolid = (style) => MATERIALS.includes(style);

/** Paint a drawing at (x, y), `size` units tall. */
export function stamp(g, id, e, { x, y, size, rot = 0, flip = false, style = e.mix.style, inks = e.inks, ground = e.ground, alpha = 1 } = {}) {
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y); g.rotate(rot); g.scale((flip ? -1 : 1) * (size / 100), size / 100); g.translate(-50, -50);
  const scale = (size / 100) * e.k;
  // Solid drawings are remembered, so that a title can go behind them.
  if (alpha > 0.9) e.stamps?.push({ id, at: g.getTransform(), size });
  STYLES[style][2](g, id, { inks, ground, light: e.light, r: e.r, k: scale, px: Math.round(Math.max(90, Math.min(1800, (100 + PAD * 2) * scale))), phase: e.phase, n: e.n, colors: e.c, sun: e.sun });
  g.restore();
}
/** The solid shape of a drawing as a mask on its own sheet of W × H units. */
export function maskOf(e, id, { x, y, size, rot = 0 }) {
  const c = canvasOf(e.W * e.k, e.H * e.k);
  const g = c.getContext('2d');
  g.scale(e.k, e.k);
  g.translate(x, y); g.rotate(rot); g.scale(size / 100, size / 100); g.translate(-50, -50);
  inked(g, id, { b: '#000', d: '#000', l: '#000', a: '#000' });
  return c;
}

const tops = new Map();
/** Where the ink of a drawing begins, from 0 (the top of its square) to 100. */
export function topOf(id) {
  if (!tops.has(id)) {
    const g = canvasOf(50, 50).getContext('2d', { willReadFrequently: true });
    g.scale(0.5, 0.5);
    inked(g, id, { b: '#000', d: '#000', l: '#000', a: '#000' });
    const d = g.getImageData(0, 0, 50, 50).data;
    let y = 0;
    const wide = () => { let n = 0; for (let x = 0; x < 50; x++) if (d[(y * 50 + x) * 4 + 3] > 100) n++; return n; };
    while (y < 49 && wide() < 5) y++;
    tops.set(id, y * 2);
  }
  return tops.get(id);
}
const feet = new Map();
/** Where the ink of a drawing ends: 100 is the foot of its square. */
export function footOf(id) {
  if (!feet.has(id)) {
    const g = canvasOf(50, 50).getContext('2d', { willReadFrequently: true });
    g.scale(0.5, 0.5);
    inked(g, id, { b: '#000', d: '#000', l: '#000', a: '#000' });
    const d = g.getImageData(0, 0, 50, 50).data;
    let y = 49;
    const any = () => { for (let x = 0; x < 50; x++) if (d[(y * 50 + x) * 4 + 3] > 100) return true; return false; };
    while (y > 0 && !any()) y--;
    feet.set(id, (y + 1) * 2);
  }
  return feet.get(id);
}
/** The solid shape of the biggest remembered drawing, on a sheet of w × h pixels; null when there is none. */
export function shapeOf(stamps, w, h) {
  const best = [...stamps].sort((a, b) => b.size - a.size)[0];
  if (!best) return null;
  const c = canvasOf(w, h);
  const g = c.getContext('2d');
  g.setTransform(best.at);
  inked(g, best.id, { b: '#000', d: '#000', l: '#000', a: '#000' });
  return c;
}

// ---------- places ----------

const ridge = (g, e, y, tall, rough, seed, fill, end) => {
  g.fillStyle = fill; g.beginPath(); g.moveTo(-20, end);
  for (let x = -20; x <= e.W + 20; x += 5) g.lineTo(x, y - (e.n.fbm(x / rough + seed, seed * 1.7, 4) + 0.35) * tall);
  g.lineTo(e.W + 20, end); g.fill();
};
const skyOf = (g, e, y = e.H) => { g.fillStyle = sweep(g, [0, 0, 0, y], [[0, e.c.bg], [0.6, mixHex(e.c.bg, e.c.mid, 0.4)], [1, mixHex(e.c.mid, e.c.hot, 0.55)]]); g.fillRect(0, 0, e.W, e.H); };

/** Grounds and landscapes: [name, busy, paint]. `busy` 0 lets any drawing stand over it, 2 asks for a strong one. */
export const SCENES = {
  liso: ['Color liso', 0, (g, e) => { g.fillStyle = e.c.bg; g.fillRect(0, 0, e.W, e.H); }],
  degradado: ['Degradado', 0, (g, e) => { const a = e.phase; g.fillStyle = sweep(g, [e.W * (0.5 - Math.cos(a) / 2), e.H * (0.5 - Math.sin(a) / 2), e.W * (0.5 + Math.cos(a) / 2), e.H * (0.5 + Math.sin(a) / 2)], [[0, e.c.bg], [0.55, mixHex(e.c.bg, e.c.mid, 0.6)], [1, e.light ? mixHex(e.c.bg, e.c.hot, 0.6) : mixHex(e.c.mid, e.c.hot, 0.5)]]); g.fillRect(0, 0, e.W, e.H); }],
  dunas: ['Dunas', 1, (g, e) => {
    skyOf(g, e, e.horizon);
    for (let i = 0; i < 5; i++) {
      const y = lerp(e.horizon, e.H * 1.02, i / 4.2);
      const crest = [];
      for (let x = -20; x <= e.W + 20; x += 22) crest.push([x, y - Math.sin(x / (170 + i * 60) + i * 2.1 + e.phase) * (16 + i * 13) - e.n.noise(x / 300, i * 4) * 34]);
      g.fillStyle = sweep(g, [0, y - 60, e.W * 0.4, y + 190], [[0, mixHex(e.c.hot, e.c.light, 0.35 - i * 0.05)], [0.5, mixHex(e.c.mid, e.c.hot, 0.6 - i * 0.12)], [1, mixHex(e.c.deep, e.c.mid, 0.6 - i * 0.1)]]);
      g.beginPath(); curve(g, crest); g.lineTo(e.W + 20, e.H + 40); g.lineTo(-20, e.H + 40); g.fill();
    }
  }],
  mar: ['Mar', 1, (g, e) => {
    skyOf(g, e, e.horizon);
    g.fillStyle = sweep(g, [0, e.horizon, 0, e.H], [[0, mixHex(e.c.mid, e.c.deep, 0.35)], [1, e.c.deep]]); g.fillRect(0, e.horizon, e.W, e.H);
    for (let i = 0; i < 70; i++) {
      const t = (i / 70) ** 1.7;
      const y = lerp(e.horizon + 2, e.H, t);
      g.strokeStyle = rgba(i % 5 ? e.c.hot : e.c.light, 0.16 + 0.3 * (1 - t)); g.lineWidth = 0.8 + t * 5;
      g.beginPath();
      let x = -e.r() * 200;
      while (x < e.W) { const w = 20 + e.r() * (60 + 260 * t); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 2 - t * 13, x + w, y); x += w + e.r() * 260 + 14; }
      g.stroke();
    }
  }],
  sierra: ['Sierra', 1, (g, e) => { skyOf(g, e, e.H * 0.75); for (let i = 0; i < 5; i++) ridge(g, e, lerp(e.horizon + 10, e.H * 0.98, i / 4), 210 - i * 24, 230 - i * 22, i * 9.3 + e.phase, mixHex(mixHex(e.c.mid, e.c.hot, 0.35), e.c.deep, i / 4), e.H + 10); }],
  estrellas: ['Cielo estrellado', 0, (g, e) => {
    g.fillStyle = sweep(g, [0, 0, 0, e.H], [[0, e.c.deep], [1, mixHex(e.c.deep, e.c.mid, 0.5)]]); g.fillRect(0, 0, e.W, e.H);
    for (let i = 0; i < 520; i++) { g.globalAlpha = 0.15 + e.r() * 0.85; g.fillStyle = e.r() < 0.12 ? e.c.hot : e.c.light; g.beginPath(); g.arc(e.r() * e.W, e.r() * e.H, 0.6 + e.r() ** 9 * 4, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  }],
  bosque: ['Bosque', 2, (g, e) => {
    skyOf(g, e, e.H * 0.9);
    for (let p = 0; p < 4; p++) {
      const ink = mixHex(mixHex(e.c.mid, e.c.hot, 0.3), e.c.deep, 0.25 + p * 0.25);
      const n = 26 - p * 6;
      for (let i = 0; i < n; i++) {
        const x = ((i + e.r() * 0.8) / n) * (e.W + 80) - 40;
        const w = 5 + p * 9 + e.r() * 6;
        g.fillStyle = ink;
        g.beginPath(); g.moveTo(x - w * 0.42, -10); g.lineTo(x + w * 0.42, -10); g.lineTo(x + w * 0.62, e.H + 10); g.lineTo(x - w * 0.62, e.H + 10); g.fill();
      }
    }
  }],
  ciudad: ['Ciudad', 2, (g, e) => {
    skyOf(g, e, e.H * 0.9);
    for (let p = 0; p < 3; p++) {
      let x = -20;
      while (x < e.W) {
        const w = 34 + e.r() * (50 + p * 26);
        const h = (level(e.t.energy, Math.min(1, Math.max(0, x / e.W))) * 0.62 + 0.2 + e.r() * 0.22) * e.H * (0.62 - p * 0.13);
        g.fillStyle = mixHex(mixHex(e.c.mid, e.c.hot, 0.2), e.c.deep, 0.35 + p * 0.3); g.fillRect(x, e.H - h, w, h);
        g.fillStyle = rgba(e.c.light, 0.2 + p * 0.28);
        for (let a = x + 6; a < x + w - 6; a += 10) for (let b = e.H - h + 9; b < e.H - 6; b += 14) if (e.r() < 0.26) g.fillRect(a, b, 4.4, 6.4);
        x += w + 2;
      }
    }
  }],
  nubes: ['Nubes', 1, (g, e) => {
    skyOf(g, e, e.H);
    for (let i = 0; i < 26; i++) { const t = i / 26; const x = e.r() * e.W; const y = lerp(e.H * 0.35, e.H, t); const c = mixHex(e.c.light, mixHex(e.c.hot, e.c.mid, 0.4), 1 - t * 0.8 - e.r() * 0.15); for (let j = 0; j < 7; j++) glow(g, x + (e.r() - 0.5) * 230, y + (e.r() - 0.5) * 46, 60 + e.r() * 74, c, 0.75, { blend: 'source-over', sy: 0.62 }); }
  }],
  rayos: ['Rayos', 1, (g, e) => {
    g.fillStyle = e.c.bg; g.fillRect(0, 0, e.W, e.H);
    const n = e.rep * 6;
    g.fillStyle = e.light ? mixHex(e.c.bg, e.c.hot, 0.32) : mixHex(e.c.bg, e.c.mid, 0.72);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + e.phase; g.beginPath(); g.moveTo(e.at.x, e.at.y); g.arc(e.at.x, e.at.y, 1700, a, a + TAU / n / 2); g.fill(); }
  }],
  ondas: ['Ondas', 1, (g, e) => {
    g.fillStyle = e.c.bg; g.fillRect(0, 0, e.W, e.H);
    const n = 9 + e.rep * 2;
    for (let i = n; i > 0; i--) { g.fillStyle = i % 2 ? e.c.bg : i % 4 ? mixHex(e.c.bg, e.c.mid, 0.6) : mixHex(e.c.bg, e.c.hot, 0.6); g.beginPath(); g.arc(e.at.x, e.at.y, (i / n) * 860 * (0.82 + level(e.t.energy, i / n) * 0.24), 0, TAU); g.fill(); }
  }],
  manchas: ['Manchas de color', 0, (g, e) => {
    const c = canvasOf(e.W / 4, e.H / 4);
    const q = c.getContext('2d');
    q.fillStyle = e.c.bg; q.fillRect(0, 0, c.width, c.height);
    const set = e.light ? [mixHex(e.c.bg, e.c.hot, 0.7), mixHex(e.c.bg, e.c.mid, 0.45), e.c.light] : [e.c.mid, mixHex(e.c.mid, e.c.hot, 0.7), mixHex(e.c.bg, e.c.mid, 0.5)];
    for (let i = 0; i < 9; i++) glow(q, e.r() * c.width, e.r() * c.height, (90 + e.r() * 260) / 2, set[i % 3], 0.9, { blend: 'source-over', sx: 0.6 + e.r(), sy: 0.6 + e.r() });
    g.drawImage(blurred(c, 6), 0, 0, e.W, e.H);
  }],
  ajedrez: ['Suelo de baldosas', 1, (g, e) => {
    skyOf(g, e, e.horizon);
    const hz = e.horizon;
    for (let r = 0; r < 14; r++) {
      const [a, b] = [hz + (e.H - hz) * (r / 14) ** 2.1, hz + (e.H - hz) * ((r + 1) / 14) ** 2.1 + 0.6];
      const [ka, kb] = [(a - hz) / (e.H - hz) + 0.03, (b - hz) / (e.H - hz) + 0.03];
      for (let i = -14; i < 14; i++) { g.fillStyle = (i + r) % 2 ? mixHex(e.c.deep, e.c.mid, 0.25 + ka * 0.2) : mixHex(e.c.light, e.c.mid, 0.45 - ka * 0.4); g.beginPath(); g.moveTo(e.W / 2 + i * 190 * ka, a); g.lineTo(e.W / 2 + (i + 1) * 190 * ka + 0.6, a); g.lineTo(e.W / 2 + (i + 1) * 190 * kb + 0.6, b); g.lineTo(e.W / 2 + i * 190 * kb, b); g.fill(); }
    }
  }],
  franjas: ['Franjas', 1, (g, e) => { const n = e.rep + 3; const set = [e.c.bg, e.c.mid, e.c.hot, e.c.light, e.c.deep]; for (let i = 0; i < n; i++) { const [a, b] = [i / n, (i + 1) / n]; g.fillStyle = set[(i + Math.floor(e.phase * 3)) % 5]; g.fillRect(0, a * e.H, e.W, (b - a) * e.H + 1); } }],
  contornos: ['Curvas de nivel', 1, (g, e) => {
    g.fillStyle = e.c.bg; g.fillRect(0, 0, e.W, e.H);
    const [cx, cy] = [e.W * 0.5, e.H * 0.5];
    for (let i = 1; i < 34; i++) { const pts = Array.from({ length: 64 }, (_, j) => { const a = (j / 64) * TAU; const R = i * 24 * (1 + e.n.noise(Math.cos(a) * 1.4 + i * 0.05 + e.phase, Math.sin(a) * 1.4) * 0.6); return [cx + Math.cos(a) * R, cy + Math.sin(a) * R]; }); g.strokeStyle = i % 5 ? rgba(e.c.soft, 0.42) : rgba(e.c.soft, 0.85); g.lineWidth = i % 5 ? 1.2 : 2.2; g.beginPath(); curve(g, pts, true); g.stroke(); }
  }],
  puntos: ['Lunares', 1, (g, e) => { g.fillStyle = e.c.bg; g.fillRect(0, 0, e.W, e.H); const s = 520 / (e.rep + 4); g.fillStyle = e.light ? mixHex(e.c.bg, e.c.hot, 0.45) : mixHex(e.c.bg, e.c.mid, 0.85); for (let j = 0; j * s * 0.87 < e.H + s; j++) for (let i = 0; i * s < e.W + s; i++) { g.beginPath(); g.arc((i + (j % 2) / 2) * s, j * s * 0.87, s * (0.14 + level(e.t.energy, Math.min(1, (j * s * 0.87) / e.H)) * 0.2), 0, TAU); g.fill(); } }],
  papeltapiz: ['Papel pintado', 1, (g, e) => { g.fillStyle = e.c.bg; g.fillRect(0, 0, e.W, e.H); const w = 1000 / (e.rep + 2); g.fillStyle = e.light ? mixHex(e.c.bg, e.c.mid, 0.16) : mixHex(e.c.bg, e.c.mid, 0.5); for (let x = 0; x < e.W; x += w * 2) g.fillRect(x, 0, w, e.H); g.fillStyle = mixHex(e.c.deep, e.c.mid, 0.35); g.fillRect(0, e.H * 0.8, e.W, e.H); g.fillStyle = mixHex(e.c.light, e.c.mid, 0.3); g.fillRect(0, e.H * 0.785, e.W, e.H * 0.016); }],
  llanura: ['Llanura', 0, (g, e) => { skyOf(g, e, e.horizon); g.fillStyle = sweep(g, [0, e.horizon, 0, e.H], [[0, mixHex(e.c.mid, e.c.deep, 0.3)], [1, e.c.deep]]); g.fillRect(0, e.horizon, e.W, e.H); }],
};

// ---------- light, wear and frames ----------

/** These are poured with a blend that keeps the picture below. */
export const LIGHT_BLEND = { alto: 'soft-light', lateral: 'soft-light', persiana: 'soft-light', halo: 'screen', fuga: 'screen' };
export const LIGHTS = {
  plana: ['Sin luz', () => {}],
  alto: ['Desde arriba', (g, W, H) => { g.fillStyle = sweep(g, [0, 0, 0, H], [[0, 'rgba(255,255,255,.6)'], [0.6, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.4)']]); g.fillRect(0, 0, W, H); }],
  lateral: ['De lado', (g, W, H) => { g.fillStyle = sweep(g, [0, 0, W, 0], [[0, 'rgba(255,255,255,.65)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,.6)']]); g.fillRect(0, 0, W, H); }],
  halo: ['Halo', (g, W, H, c) => { glow(g, W / 2, H * 0.45, 560, c[3], 0.42); }],
  fuga: ['Fuga de luz', (g, W, H, c, r) => { for (let i = 0; i < 3; i++) glow(g, r() < 0.5 ? 0 : W, r() * H, 320 + r() * 260, i ? c[3] : c[4], 0.5, { sx: 0.7, sy: 1.6 }); }],
  foco: ['Foco', (g, W, H) => { const v = g.createRadialGradient(W / 2, H * 0.45, 120, W / 2, H * 0.5, Math.hypot(W, H) * 0.56); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, 'rgba(0,0,0,.12)'); v.addColorStop(1, 'rgba(0,0,0,.72)'); g.fillStyle = v; g.fillRect(0, 0, W, H); }],
  persiana: ['A través de una persiana', (g, W, H) => { g.translate(W / 2, H / 2); g.rotate(-0.34); for (let i = -14; i < 14; i++) { g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-W * 0.38, i * 62, W * 0.8, 30); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-W, i * 62 + 30, W * 2, 32); } }],
};

const speck = (g, W, H, r, n, color, size) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i < n; i++) { const [x, y, s] = [r() * W, r() * H, 0.4 + r() ** 6 * size]; g.moveTo(x + s, y); g.arc(x, y, s, 0, TAU); if (i % 240 === 239) { g.fill(); g.beginPath(); } } g.fill(); }; // in handfuls: one huge path is very slow without a graphics card
export const TEXTURES = {
  ninguna: ['Ninguna', () => {}],
  polvo: ['Polvo y rayas', (g, W, H, r) => { speck(g, W, H, r, 700, 'rgba(255,255,255,.5)', 3); speck(g, W, H, r, 260, 'rgba(0,0,0,.4)', 3); g.lineCap = 'round'; for (let i = 0; i < 16; i++) { const [x, y, a] = [r() * W, r() * H, r() * TAU]; g.strokeStyle = `rgba(255,255,255,${0.1 + r() * 0.3})`; g.lineWidth = 0.4 + r() * 0.7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * 60, y + Math.sin(a) * 60 + 8, x + Math.cos(a) * (90 + r() * 220), y + Math.sin(a) * (90 + r() * 220)); g.stroke(); } }],
  pliegues: ['Papel doblado', (g, W, H, r) => {
    for (const [vertical, t] of [[true, 0.5], [false, 0.5], ...(r() < 0.5 ? [[false, 0.25], [false, 0.75]] : [])]) {
      const p = (vertical ? W : H) * (t + (r() - 0.5) * 0.02);
      const span = vertical ? H : W;
      const put = (d, w, s) => { g.fillStyle = s; if (vertical) g.fillRect(p + d, 0, w, span); else g.fillRect(0, p + d, span, w); };
      g.fillStyle = vertical ? sweep(g, [p - 60, 0, p, 0], [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.2)']]) : sweep(g, [0, p - 60, 0, p], [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.2)']]);
      if (vertical) g.fillRect(p - 60, 0, 60, span); else g.fillRect(0, p - 60, span, 60);
      put(0, 1.3, 'rgba(255,255,255,.5)'); put(1.3, 14, 'rgba(255,255,255,.07)');
      for (let i = 0; i < 70; i++) { const q = r() * span; const s = 0.6 + r() * 2.4; g.fillStyle = 'rgba(255,255,255,.55)'; if (vertical) g.fillRect(p - s / 2, q, s, 1 + r() * 9); else g.fillRect(q, p - s / 2, 1 + r() * 9, s); }
    }
  }],
  rozado: ['Funda gastada', (g, W, H, r) => {
    const R = Math.min(W, H) * 0.46;
    g.strokeStyle = 'rgba(255,255,255,.5)';
    for (let i = 0; i < 520; i++) { const a = r() * TAU; const d = R + (r() + r() - 1) * 13; g.globalAlpha = r() * 0.5; g.lineWidth = 0.5 + r() * 1.6; g.beginPath(); g.arc(W / 2, H / 2, d, a, a + 0.01 + r() * 0.09); g.stroke(); }
    g.globalAlpha = 1;
    for (let i = 0; i < 900; i++) { const side = Math.floor(r() * 4); const d = r() ** 3 * 16; const p = r(); const [x, y] = [[p * W, d], [p * W, H - d], [d, p * H], [W - d, p * H]][side]; g.fillStyle = `rgba(255,255,255,${0.2 + r() * 0.5})`; const s = r() * 2.4; g.fillRect(x, y, s * (side < 2 ? 3 : 1), s * (side < 2 ? 1 : 3)); }
  }],
  lienzo: ['Lienzo', (g, W, H) => { g.globalAlpha = 0.09; for (let y = 0; y < H; y += 3.2) { g.fillStyle = '#fff'; g.fillRect(0, y, W, 1.2); g.fillStyle = '#000'; g.fillRect(0, y + 1.6, W, 1.2); } for (let x = 0; x < W; x += 3.2) { g.fillStyle = '#fff'; g.fillRect(x, 0, 1.1, H); g.fillStyle = '#000'; g.fillRect(x + 1.6, 0, 1.1, H); } }],
  fotocopia: ['Fotocopia', (g, W, H, r) => { speck(g, W, H, r, 5200, 'rgba(0,0,0,.42)', 1.4); speck(g, W, H, r, 3600, 'rgba(255,255,255,.5)', 1.2); for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},.07)`; g.fillRect(r() * W, 0, 1 + r() * 26, H); } }],
  barrido: ['Líneas de pantalla', (g, W, H, r) => { g.fillStyle = 'rgba(0,0,0,.17)'; for (let y = 0; y < H; y += 5) g.fillRect(0, y, W, 2.1); g.fillStyle = 'rgba(255,255,255,.06)'; const y = r() * H; g.fillRect(0, y, W, 46); }],
  tramado: ['Trama de imprenta', (g, W, H) => {
    // Two rows of dots on a tile: a single path with every dot of the page takes seconds without a graphics card.
    const tile = canvasOf(62, 88);
    const t = tile.getContext('2d');
    t.fillStyle = 'rgba(0,0,0,.13)';
    t.beginPath();
    for (const [x, y] of [[0, 0], [62, 0], [0, 88], [62, 88], [31, 44]]) { t.moveTo(x + 15, y); t.arc(x, y, 15, 0, TAU); }
    t.fill();
    g.save(); g.scale(0.1, 0.1); g.fillStyle = g.createPattern(tile, 'repeat'); g.fillRect(0, 0, W * 10, H * 10); g.restore();
  }],
};

const inset = (g, W, H, d) => { g.beginPath(); g.rect(d, d, W - d * 2, H - d * 2); };
export const FRAMES = {
  sin: ['Sin marco', () => {}],
  fino: ['Filete', (g, W, H, c) => { g.strokeStyle = c; g.lineWidth = 2.6; inset(g, W, H, 34); g.stroke(); }],
  doble: ['Filete doble', (g, W, H, c) => { g.strokeStyle = c; g.lineWidth = 6; inset(g, W, H, 26); g.stroke(); g.lineWidth = 1.6; inset(g, W, H, 37); g.stroke(); }],
  grueso: ['Paspartú', (g, W, H, c) => { g.fillStyle = c; g.beginPath(); g.rect(0, 0, W, H); g.rect(44, 44, W - 88, H - 88); g.fill('evenodd'); }],
  redondo: ['Esquinas redondas', (g, W, H, c) => { g.fillStyle = c; g.beginPath(); g.rect(0, 0, W, H); g.roundRect(32, 32, W - 64, H - 64, 60); g.fill('evenodd'); }],
  esquinas: ['Marcas de esquina', (g, W, H, c) => { g.strokeStyle = c; g.lineWidth = 3.4; g.beginPath(); for (const [x, y, a, b] of [[36, 36, 1, 1], [W - 36, 36, -1, 1], [36, H - 36, 1, -1], [W - 36, H - 36, -1, -1]]) { g.moveTo(x + a * 54, y); g.lineTo(x, y); g.lineTo(x, y + b * 54); } g.stroke(); }],
  sello: ['Dentado de sello', (g, W, H, c, hole) => { g.fillStyle = c; g.beginPath(); g.rect(0, 0, W, H); g.rect(46, 46, W - 92, H - 92); g.fill('evenodd'); g.save(); g.fillStyle = hole; g.beginPath(); for (const n of [Math.round(W / 40)]) for (let i = 0; i <= n; i++) for (const y of [0, H]) { g.moveTo((i / n) * W + 11, y); g.arc((i / n) * W, y, 11, 0, TAU); } for (const n of [Math.round(H / 40)]) for (let i = 0; i <= n; i++) for (const x of [0, W]) { g.moveTo(x + 11, (i / n) * H); g.arc(x, (i / n) * H, 11, 0, TAU); } g.fill(); g.restore(); }],
  arcos: ['Marco de carta', (g, W, H, c) => { g.strokeStyle = c; for (const [d, w, r] of [[28, 5, 40], [42, 1.6, 30]]) { g.lineWidth = w; g.beginPath(); g.roundRect(d, d, W - d * 2, H - d * 2, r); g.stroke(); } g.fillStyle = c; for (const [x, y] of [[W / 2, 35], [W / 2, H - 35], [35, H / 2], [W - 35, H / 2]]) { g.beginPath(); g.moveTo(x, y - 13); g.lineTo(x + 13, y); g.lineTo(x, y + 13); g.lineTo(x - 13, y); g.fill(); } }],
};
