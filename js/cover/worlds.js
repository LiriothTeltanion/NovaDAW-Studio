// Deep places for the layered engine: sky, distance, middle and foreground, with the drawing standing in the same light as everything else.
// Same shape as layouts.js: [name, principle, rules, draw]. Extra rules: deep, own (drawings the place already shows by itself), kin (what feels at home in it).
import { tinted } from './solid.js';
import { blurred, canvasOf, field, glow, level, lerp, mixHex, ramp, rgba, shade, smooth, sweep, TAU } from './paint.js';
import { footOf, PAD, stamp, topOf } from './mix-paint.js';

const FULL = (100 + PAD * 2) / 100;
const ALL = 'metal rock synthwave pop hiphop latin reggae house techno dnb soul mundo ambient orquesta';

/** The hour of a place, told with the five colours of the cover: sky from top to horizon, haze, near ground, the light and its edge. */
function hourOf(s, e) {
  const [deep, dark, mid, hot, light] = s.c;
  if (e.mix.ground === 'claro') return { sky: [mixHex(mid, light, 0.62), mixHex(mixHex(hot, light, 0.72), '#ffffff', 0.12), mixHex(light, '#ffffff', 0.35)], haze: mixHex(light, mid, 0.22), near: mixHex(deep, dark, 0.35), disc: '#ffffff', edge: light, day: 1 };
  if (e.mix.ground === 'color') return { sky: [mixHex(dark, mid, 0.55), mixHex(mid, hot, 0.62), mixHex(hot, light, 0.62)], haze: mixHex(mid, hot, 0.55), near: mixHex(deep, '#000000', 0.15), disc: mixHex(light, '#ffffff', 0.3), edge: light, day: 0.5 };
  return { sky: [mixHex(deep, '#000000', 0.25), mixHex(deep, dark, 0.75), mixHex(mid, hot, 0.34)], haze: mixHex(dark, mid, 0.62), near: mixHex(deep, '#000000', 0.45), disc: light, edge: mixHex(hot, light, 0.5), day: 0 };
}
/** Sky down to `y`, with light around (lx, ly) and slow weather. */
function sky(s, q, y, lx, ly, weather = 0.16) {
  const lut = ramp([[0, q.sky[0]], [0.55, q.sky[1]], [1, q.sky[2]]]);
  const { W, H } = s;
  s.layer({ z: 0.03 }, (g) => g.drawImage(field(W, H, 440, (x, v, o) => {
    const near = Math.exp(-(((x - lx) / (W * 0.62)) ** 2 + ((v - ly) / (H * 0.4)) ** 2));
    shade(o, lut, Math.min(1, v / y) ** 1.35 * 0.72 + near * 0.34 + s.n.fbm(x / 460, v / 130, 5) * weather);
  }), 0, 0, W, H));
}
const starry = (s, q, bottom, n = 300) => { if (q.day < 1) s.layer({ z: 0.04, twinkle: true }, (g) => { for (let i = 0; i < n * (1 - q.day); i++) { g.globalAlpha = 0.15 + s.r() * 0.85; g.fillStyle = s.r() < 0.15 ? s.c[3] : s.c[4]; g.beginPath(); g.arc(s.r() * s.W, s.r() ** 1.3 * bottom, 0.5 + s.r() ** 9 * 3, 0, TAU); g.fill(); } }); };
/** Sun or moon. A song that names the moon gets its craters. */
function disc(s, e, q, x, y, R) {
  const moon = e.ids[0].startsWith('luna') || (e.ids[0] !== 'sol' && q.day === 0 && e.side > 0);
  s.layer({ z: 0.07, pulse: 0.4, blend: q.day === 1 ? 'source-over' : 'screen' }, (g) => { glow(g, x, y, R * 5, s.c[3], q.day === 1 ? 0.3 : 0.5, { blend: 'source-over' }); glow(g, x, y, R * 2.3, q.disc, 0.6, { blend: 'source-over' }); });
  s.layer({ z: 0.08, pulse: 0.4 }, (g) => {
    g.save(); g.beginPath(); g.arc(x, y, R, 0, TAU); g.clip();
    g.fillStyle = sweep(g, [x, y - R, x, y + R], [[0, mixHex(q.disc, '#ffffff', 0.4)], [1, moon ? q.disc : mixHex(q.disc, s.c[3], 0.5)]]); g.fillRect(x - R, y - R, R * 2, R * 2);
    if (moon) g.drawImage(field(R * 2, R * 2, 240, (u, v, o) => { const m = smooth(-0.02, 0.3, s.n.fbm(u / R * 1.9 + 3, v / R * 1.9, 5)); const d = Math.hypot(u - R, v - R) / R; o[0] = o[1] = o[2] = 20; o[3] = 80 * m + 60 * d ** 4; }), x - R, y - R, R * 2, R * 2);
    g.restore();
  });
}
/** Drifting mist: noise that thins out away from its height. */
function mist(s, color, y, tall, alpha = 0.8, z = 0.3) {
  s.layer({ z, drift: 0.6 }, (g) => { const [r, gr, b] = rgbNum(color); g.drawImage(field(s.W, s.H, 240, (x, v, o) => { o[0] = r; o[1] = gr; o[2] = b; o[3] = 255 * alpha * Math.exp(-(((v - y) / tall) ** 2)) * smooth(-0.35, 0.5, s.n.fbm(x / 300 + y, v / 80, 4)); }), 0, 0, s.W, s.H); });
}
const rgbNum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** The drawing on its own sheet, made of its material and lit from (lx, ly). */
function figure(e, q, id, size, { sun = [-0.5, -0.7], style = e.mix.style, inks = e.inks, px = 1 } = {}) {
  // By day a dark ink would be a hole in the air: the drawing takes the middle colours of the cover.
  if (inks === e.inks && e.light && style !== 'contraluz') inks = { b: mixHex(e.c.mid, e.c.hot, e.mix.ground === 'color' ? 0 : 0.4), d: mixHex(e.c.deep, e.c.mid, 0.45), l: mixHex(e.c.light, '#ffffff', 0.4), a: e.mix.ground === 'color' ? e.c.light : mixHex(e.c.hot, e.c.light, 0.25) };
  const c = canvasOf(size * FULL * e.k * px, size * FULL * e.k * px);
  const g = c.getContext('2d');
  g.scale(e.k * px, e.k * px);
  stamp(g, id, { ...e, stamps: null, sun, k: e.k * px }, { x: (size * FULL) / 2, y: (size * FULL) / 2, size, style, inks });
  return c;
}
const lay = (g, c, x, y, size) => g.drawImage(c, x - (size * FULL) / 2, y - (size * FULL) / 2, size * FULL, size * FULL);
/** Middle height of a drawing of `size` whose foot rests on `ground`. */
const seat = (id, size, ground) => ground + size * (0.5 - footOf(id) / 100);
/** Real height of what is drawn, 0–1 of its square. */
const tallOf = (id) => (footOf(id) - topOf(id)) / 100;
const sunTo = (x, y, lx, ly) => { const d = Math.hypot(lx - x, ly - y) || 1; return [((lx - x) / d) * 0.95, ((ly - y) / d) * 0.95]; };

/** Shadow on the floor, away from the light. */
function shadow(g, c, id, x, ground, size, skew, squash, color, alpha, soft = 8) {
  const flat = blurred(tinted(c, color), soft * Math.max(0.6, size / 400));
  g.save();
  g.globalAlpha = alpha;
  g.transform(1, 0, skew, -squash, x, ground);
  g.drawImage(flat, (-size * FULL) / 2, -(footOf(id) / 100 + PAD / 100) * size, size * FULL, size * FULL);
  g.restore();
}
/** Mirror on water or on a wet street: the picture upside down, broken in waves. */
function mirror(g, s, c, id, x, ground, size, { alpha = 0.6, wave = 7, squash = 0.8 } = {}) {
  const tall = (footOf(id) / 100 + PAD / 100) * size;
  const rows = Math.round(tall / 4);
  for (let i = 0; i < rows; i++) {
    const t = i / rows;
    const from = (1 - t - 1 / rows) * (tall / (size * FULL)) * c.height;
    g.globalAlpha = alpha * (1 - t) ** 1.2;
    const dx = (Math.sin(i * 0.9 + s.n.noise(i * 0.35, 4) * 5) * wave + s.n.noise(i * 0.8, 9) * wave) * (0.3 + t * 1.6);
    g.drawImage(c, 0, Math.max(0, from), c.width, c.height / rows * (tall / (size * FULL)) + 1, x - (size * FULL) / 2 + dx, ground + t * tall * squash, size * FULL, (tall * squash) / rows + 0.8);
  }
  g.globalAlpha = 1;
}
/** Ridge that follows the energy of the song. */
function crest(s, list, { base, tall, rough = 0.5, scale = 190, seed = 0, step = 5, soft = false }) {
  const out = [];
  for (let x = -30; x <= s.W + 30; x += step) { const v = soft ? s.n.fbm(x / scale + seed, seed, 2) + 0.4 : s.n.ridge(x / scale + seed, seed * 3.1, 5) - 0.2; out.push([x, base - tall * (level(list, (x / s.W + seed * 0.13 + 2) % 1) * (1 - rough) + rough * v)]); }
  return out;
}
const fillUnder = (g, s, line, fill) => { g.beginPath(); g.moveTo(-60, s.H + 60); for (const p of line) g.lineTo(...p); g.lineTo(s.W + 60, s.H + 60); g.closePath(); g.fillStyle = fill; g.fill(); };
const own = (e, id) => (WORLDS[e.mix.layout][2].own ?? '').split(' ').includes(id);
/** Room for the drawing and a horizon that leaves the letters over calm ground. */
function plan(s, e, at = 0.72) {
  const { W, H } = s;
  const low = e.room.y < 90 && e.room.h < H - 130;
  const hz = low ? Math.min(H * at, e.room.y + e.room.h - H * 0.055) : H * Math.min(0.8, at + 0.04);
  /** Where a drawing rests, `k` of the way from the horizon to the foot of the picture, and never on the letters. */
  const floor = (k) => (low ? Math.min(hz + (H - hz) * k, e.room.y + e.room.h - 6) : hz + (H - hz) * k);
  return { W, H, hz, floor, low, top: e.room.y, cx: W * (0.5 + e.side * (e.r() * 0.05)), free: hz - e.room.y };
}

// ---------- pieces of the places ----------

function water(s, e, q, hz, lx, strength = 1) {
  const { W, H } = s;
  const lut = ramp([[0, mixHex(q.sky[2], q.near, 0.25)], [0.3, mixHex(q.sky[1], q.near, 0.45)], [1, q.near]]);
  const [r, gr, b] = rgbNum(q.edge);
  s.layer({ z: 0.12, floor: hz / H }, (g) => g.drawImage(field(W, H, 760, (x, y, o) => {
    if (y < hz) { o[3] = 0; return; }
    const d = (y - hz) / (H - hz);
    const p = 1 / (d + 0.035);
    const wave = s.n.fbm((x - W / 2) * p * 0.0055 + 7, p * 5.2, 3) + s.n.noise((x - W / 2) * p * 0.02, p * 15) * 0.35;
    shade(o, lut, Math.max(0, d ** 0.62 - wave * 0.2));
    const path = Math.exp(-(((x - lx) / (50 + d * 330)) ** 2)) * smooth(0.02, 0.34, wave) * (1 - d * 0.55) * strength;
    const glint = smooth(0.42, 0.62, wave) * 0.3 * (1 - d);
    o[0] += (r - o[0]) * Math.min(1, path + glint); o[1] += (gr - o[1]) * Math.min(1, path + glint); o[2] += (b - o[2]) * Math.min(1, path + glint);
  }), 0, 0, W, H));
}
function towers(s, e, q, hz, rows = 3) {
  const { W } = s;
  const paintRow = (g, p) => {
    const t = p / (rows - 1 || 1);
    let x = -30;
    while (x < W + 20) {
      const w = lerp(38, 92, t) * (0.7 + s.r() * 0.8);
      const h = (level(s.t.energy, Math.min(1, Math.max(0, x / W))) * 0.75 + 0.3 + s.r() * 0.45) * hz * lerp(0.62, 0.4, t);
      const ink = mixHex(q.haze, q.near, 0.3 + t * 0.62);
      g.fillStyle = sweep(g, [0, hz - h, 0, hz], [[0, ink], [1, mixHex(ink, q.haze, 0.5 - t * 0.2)]]);
      g.fillRect(x, hz - h, w, h + 2);
      if (s.r() < 0.4) g.fillRect(x + w * 0.45, hz - h - 26 * s.r(), 2.4, 40);
      const cell = lerp(7, 13, t);
      for (let a = x + cell * 0.7; a < x + w - cell * 0.8; a += cell) for (let b = hz - h + cell; b < hz - cell; b += cell * 1.45) {
        const on = s.r();
        if (on < (q.day === 1 ? 0.12 : 0.3)) { g.globalAlpha = 0.25 + s.r() * 0.75; g.fillStyle = on < 0.09 ? s.c[4] : on < 0.2 ? s.c[3] : mixHex(s.c[2], s.c[3], 0.5); g.fillRect(a, b, cell * 0.5, cell * 0.72); g.globalAlpha = 1; }
      }
      x += w + s.r() * 7;
    }
  };
  return paintRow;
}
function grass(g, s, y0, color, tip, n, tall) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = s.r() * (s.W + 60) - 30;
    const y = y0 + s.r() ** 0.7 * (s.H - y0) * 1.1 + 10;
    const near = (y - y0) / (s.H - y0 + 1);
    const h = tall * (0.35 + near) * (0.6 + s.r() * 0.7);
    const lean = s.n.noise(x / 230, y / 300) * h * 0.7 + (s.r() - 0.5) * h * 0.3;
    g.strokeStyle = mixHex(color, tip, s.r() ** 2.4 * (0.75 - near * 0.4));
    g.lineWidth = 0.8 + near * 3.4;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.2, y - h * 0.6, x + lean, y - h); g.stroke();
  }
}
function trunk(g, s, x, w, ink, rim, side) {
  const lean = (s.r() - 0.5) * 60;
  const pts = Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [x + lean * t + s.n.noise(x, t * 3) * w * 0.5, s.H * (1.02 - t * 1.08), w * (1.15 - t * 0.5) * (t < 0.1 ? 1.5 - t * 5 : 1)]; });
  const outline = () => { g.beginPath(); pts.forEach(([a, b, z], i) => g[i ? 'lineTo' : 'moveTo'](a - z / 2, b)); [...pts].reverse().forEach(([a, b, z]) => g.lineTo(a + z / 2, b)); g.closePath(); };
  outline(); g.fillStyle = sweep(g, [x - w, 0, x + w, 0], side > 0 ? [[0.2, ink], [0.95, rim]] : [[0.05, rim], [0.8, ink]]); g.fill();
  g.strokeStyle = ink; g.lineCap = 'round';
  for (let i = 0; i < 5; i++) { const p = pts[5 + Math.floor(s.r() * 6)]; const d = s.r() < 0.5 ? -1 : 1; const l = w * (1.5 + s.r() * 3); g.lineWidth = w * (0.12 + s.r() * 0.16); g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo(p[0] + d * l * 0.5, p[1] - l * 0.15, p[0] + d * l, p[1] - l * (0.4 + s.r() * 0.5)); g.stroke(); }
}
/** Clouds with a lit side: thick noise shaded by its own slope towards the light. */
function clouds(s, q, { top, bottom, lx, ly, cover = 0.1, z = 0.2, dark = 0.3, scale = 300, alpha = 1, seed = 0 }) {
  const { W, H } = s;
  const lut = ramp([[0, mixHex(q.near, q.sky[1], 0.55 - dark * 0.4)], [0.45, mixHex(q.sky[1], q.haze, 0.55)], [0.78, mixHex(q.haze, q.edge, 0.55)], [1, mixHex(q.edge, '#ffffff', q.day * 0.6)]]);
  const at = (x, y) => s.n.fbm(x / scale + seed, y / (scale * 0.52) + seed * 2, 5);
  s.layer({ z, drift: 0.8 }, (g) => g.drawImage(field(W, H, 520, (x, y, o) => {
    const inside = smooth(top - 90, top + 130, y) * (1 - smooth(bottom - 60, bottom + 160, y));
    const v = at(x, y) + (inside - 0.62) * 1.05 + cover;
    if (v < -0.05) { o[3] = 0; return; }
    const d = Math.hypot(lx - x, ly - y) || 1;
    const up = v - (at(x + ((lx - x) / d) * 30, y + ((ly - y) / d) * 30) + (inside - 0.62) * 1.05 + cover);
    shade(o, lut, Math.max(0, Math.min(1, 0.42 + up * 1.55 + Math.exp(-((d / 420) ** 2)) * 0.4 - v * 0.16)));
    o[3] = 255 * smooth(-0.05, 0.2, v) * alpha;
  }), 0, 0, W, H));
}
/** Lightning: a line that keeps splitting. */
function bolt(g, s, x, y, tx, ty, w, color, core, depth = 0) {
  const pts = [[x, y]];
  const n = 15;
  for (let i = 1; i <= n; i++) { const t = i / n; pts.push([lerp(x, tx, t) + (i < n ? (s.r() - 0.5) * Math.min(78, Math.abs(ty - y) * 0.19) : 0), lerp(y, ty, t)]); }
  const line = (width, style, alpha) => { g.globalAlpha = alpha; g.strokeStyle = style; g.lineWidth = width; g.lineJoin = 'miter'; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.stroke(); };
  for (const [k, a] of [[13, 0.05], [7, 0.1], [3.4, 0.3]]) line(w * k, color, a);
  line(w, core, 1);
  g.globalAlpha = 1;
  if (depth < 3) for (let i = 2; i < n - 1; i++) { const l = ((n - i) / n) * (ty - y); if (l < 60 || s.r() > 0.24 - depth * 0.04) continue; const d = s.r() < 0.5 ? -1 : 1; bolt(g, s, ...pts[i], pts[i][0] + d * l * (0.25 + s.r() * 0.6), pts[i][1] + l * (0.35 + s.r() * 0.4), w * 0.5, color, core, depth + 1); }
}

// ---------- the places ----------

export const WORLDS = {
  marea: ['Sobre el agua', 'La luz abre un camino en el mar', { place: 'arriba abajo', scenes: '', sense: 'lm', deep: 1, likes: 'ambient synthwave soul reggae latin orquesta rock pop mundo', kin: 'mar agua viaje noche luna verano cielo amor tristeza', own: 'ola luna lunallena sol' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, cx, free, floor } = plan(s, e, 0.66);
    const id = e.ids[0]; const plain = own(e, id); const R = Math.min(free * (plain ? 0.34 : 0.27), 210); const ly = plain ? hz - R * 1.25 : hz - R * 0.72;
    sky(s, q, hz, cx, ly); starry(s, q, hz * 0.8); disc(s, e, q, cx, ly, R); clouds(s, q, { top: hz - 190, bottom: hz - 60, lx: cx, ly, cover: -0.28, scale: 380, alpha: 0.75, z: 0.1 });
    water(s, e, q, hz, cx);
    if (id === 'ola') { // The wave itself: it curls over the water, and the swell hides where it rises.
      const wide = Math.min(W * 0.78, free * 1.05); const x = W * (0.5 + e.side * 0.08); const foot = floor(0.3); const y = seat(id, wide, foot);
      const c = figure(e, q, id, wide, { sun: sunTo(x, y, cx, ly) });
      s.layer({ z: 0.26, sway: 0.1 }, (g) => { mirror(g, s, c, id, x, foot - 6, wide, { alpha: 0.4 }); lay(g, c, x, y, wide); });
      const ink = mixHex(q.near, s.c[1], 0.35); const foam = rgba(mixHex(s.c[4], '#ffffff', 0.5), 0.8);
      for (let k = 0; k < 3; k++) {
        const from = lerp(foot - wide * 0.03, H * 0.98, k / 2); const long = 150 + k * 90;
        // Sharp crests and round valleys, as water has them.
        const line = []; for (let u = -30; u <= W + 30; u += 6) { const w = Math.abs(Math.sin(u / long + k * 1.9 + e.phase)); line.push([u, from + w ** 0.75 * (16 + k * 18) + s.n.noise(u / 34, k * 5) * 4]); }
        s.layer({ z: 0.32 + k * 0.06, sway: 0.16 + k * 0.05 }, (g) => {
          fillUnder(g, s, line, sweep(g, [0, from, 0, from + 120 + k * 50], [[0, rgba(mixHex(ink, s.c[3], 0.3), k ? 0.94 : 0.8)], [1, rgba(ink, k ? 0.97 : 0.5)]]));
          g.strokeStyle = foam; g.lineWidth = 1.4 + k; g.beginPath(); line.forEach((p, n) => g[n ? 'lineTo' : 'moveTo'](...p)); g.stroke();
          g.fillStyle = foam; for (const [u, v] of line) if (s.r() < 0.3) { g.globalAlpha = s.r() * 0.7; g.beginPath(); g.arc(u + (s.r() - 0.5) * 20, v - s.r() * 9 + 3, 0.8 + s.r() * (1.4 + k), 0, TAU); g.fill(); } g.globalAlpha = 1;
        });
      }
      return;
    }
    if (plain) return;
    const size = Math.min(free * 0.62, W * 0.42) / Math.max(0.55, tallOf(id)); const x = W * (0.5 + e.side * 0.13); const base = floor(0.16); const y = seat(id, size, base);
    const c = figure(e, q, id, size, { sun: sunTo(x, y, cx, ly) });
    s.layer({ z: 0.24, sway: 0.12 }, (g) => { mirror(g, s, c, id, x, base - 4, size, { alpha: 0.62 }); lay(g, c, x, y, size); g.fillStyle = rgba(q.edge, 0.55); for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(x, base - 2 + i * 7, size * (0.2 + i * 0.07), 1.5, 0, 0, TAU); g.globalAlpha = 0.5 - i * 0.06; g.fill(); } g.globalAlpha = 1; });
  }],
  cordillera: ['Entre montañas', 'Lo lejano se borra, lo cercano pesa', { place: 'arriba abajo', scenes: '', sense: 'lm', deep: 1, likes: 'ambient metal orquesta rock mundo soul', kin: 'bosque tierra frio noche animal cielo soledad montana niebla libertad', own: 'montana pino luna lunallena sol' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, cx, top, free } = plan(s, e, 0.78);
    const id = e.ids[0]; const plain = own(e, id); const lx = plain ? cx : W * (0.5 - e.side * 0.16); const ly = top + free * 0.3; const giant = !plain && e.r() < 0.55 && !(e.light && tallOf(id) < 0.8);
    sky(s, q, hz, lx, ly, 0.2); starry(s, q, hz * 0.7); disc(s, e, q, lx, ly, plain ? 128 : 78);
    const size = giant ? Math.min(free * 1.02, W * 0.76) / Math.max(0.6, tallOf(id)) : Math.min(W * 0.36, free * 0.56) / Math.max(0.6, tallOf(id));
    const gx = giant ? W * (0.5 + e.side * 0.06) : W * (0.5 + e.side * 0.17);
    const lists = [s.t.high, s.t.mid, s.t.energy, s.t.low, s.t.energy]; const n = 5;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1); const base = lerp(hz - free * 0.16, H * 0.99, t ** 1.05);
      if (giant && i === 2) { const y = seat(id, size, base + size * 0.05); const c = figure(e, q, id, size, { sun: sunTo(gx, y, lx, ly) }); s.layer({ z: 0.2 }, (g) => { lay(g, c, gx, y, size); g.globalAlpha = e.light ? 0.06 : 0.28; lay(g, tinted(c, q.haze), gx, y, size); g.globalAlpha = 1; }); mist(s, mixHex(q.haze, q.edge, 0.25), base - 4, 60, e.light ? 0.6 : 0.85, 0.21); }
      const line = crest(s, lists[i], { base, tall: H * lerp(0.16, 0.12, t), rough: 0.62, scale: lerp(260, 170, t), seed: 3 + i * 7.3 }); const ink = mixHex(q.haze, q.near, t ** 0.85);
      s.layer({ z: 0.1 + t * 0.35 }, (g) => {
        fillUnder(g, s, line, sweep(g, [0, base - H * 0.15, 0, base + H * 0.12], [[0, ink], [1, mixHex(ink, q.haze, 0.55 * (1 - t))]]));
        g.strokeStyle = rgba(q.edge, 0.4 * (1 - t) + 0.12); g.lineWidth = 1.6; g.beginPath(); line.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](...p)); g.stroke();
        if (i > 1) { g.fillStyle = mixHex(ink, q.near, 0.4); for (let k = 0; k < 170 - i * 22; k++) { const p = line[Math.floor(s.r() * line.length)]; const h = lerp(14, 84, t ** 1.5) * (0.5 + s.r()); if (s.n.noise(p[0] / 130, i * 3) > -0.1 && !(i >= 3 && !giant && !plain && Math.abs(p[0] - gx) < size * 0.46)) { g.beginPath(); g.moveTo(p[0], p[1] - h); for (const d of [1, -1]) for (let j = 0; j < 6; j++) { const u = d > 0 ? (j + 1) / 6 : (6 - j) / 6; g.lineTo(p[0] + d * h * 0.18 * u * (0.7 + s.r() * 0.5), p[1] - h * (1 - u) + 5); } g.closePath(); g.fill(); } } }
      });
      if (!giant && !plain && i === 3) { const near = line.filter((p) => Math.abs(p[0] - gx) < size * 0.18); const base2 = Math.max(...near.map((p) => p[1])) + 3; const y = seat(id, size, base2); const c = figure(e, q, id, size, { sun: sunTo(gx, y, lx, ly) }); s.layer({ z: 0.4, sway: 0.04 }, (g) => lay(g, c, gx, y, size)); }
      if (i < n - 1) mist(s, mixHex(q.haze, q.edge, 0.3), base + 34, 58, 0.62 - t * 0.2, 0.11 + t * 0.35);
    }
  }],
  dunas: ['Sombra larga', 'Una cosa sola y el sol muy bajo', { place: 'arriba abajo', scenes: '', sense: 'lm', deep: 1, likes: 'latin mundo rock synthwave reggae hiphop orquesta', kin: 'desierto sol viaje dia soledad tiempo tierra camino historia', own: 'dunas sol' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, free, floor, low } = plan(s, e, 0.62);
    const id = e.ids[0]; const plain = own(e, id); const lx = plain ? W / 2 : W * (0.5 - e.side * 0.2); const R = Math.min(plain ? 190 : 130, free * 0.36); const ly = hz - R * (plain ? 0.9 : 0.75);
    sky(s, q, hz, lx, ly, 0.08); starry(s, q, hz * 0.6, 160); disc(s, e, q, lx, ly, R);
    const size = (Math.min(free * 0.7, W * 0.44) + 40) / Math.max(0.6, tallOf(id)); const x = W * (0.5 + e.side * 0.1); const n = 5;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1); const base = lerp(hz + 6, H * 1.0, t ** 1.15); const tall = 26 + t * 62;
      const line = []; for (let v = -30; v <= W + 30; v += 6) { const u = v / (300 + t * 260) + i * 1.9 + e.phase; line.push([v, base - (Math.abs(Math.sin(u)) ** 1.5) * tall - s.n.noise(v / 260, i * 3) * 12]); }
      const lit = mixHex(mixHex(s.c[3], s.c[4], 0.45), q.haze, 0.35 * (1 - t)); const dim = mixHex(mixHex(s.c[2], s.c[0], 0.35 + t * 0.3), q.haze, 0.45 * (1 - t));
      s.layer({ z: 0.12 + t * 0.4 }, (g) => {
        g.save(); g.beginPath(); g.moveTo(-60, H + 60); for (const p of line) g.lineTo(...p); g.lineTo(W + 60, H + 60); g.closePath(); g.clip();
        const [a, b] = [rgbNum(lit), rgbNum(dim)];
        g.drawImage(field(W, H, 520, (u, v, o) => { if (v < base - tall - 30 || v > base + 330) { o[0] = b[0]; o[1] = b[1]; o[2] = b[2]; o[3] = v > base ? 255 : 0; return; } const slope = Math.sin(2 * (u / (300 + t * 260) + i * 1.9 + e.phase)) * -e.side; const deepness = (v - base + tall) / 300; const wave = Math.sin(v * (0.55 - t * 0.3) + s.n.fbm(u / 90, v / 60 + i, 3) * 7); const k = Math.max(0, Math.min(1, 0.5 + slope * 0.42 + wave * 0.075 - deepness * 0.42)); for (let c = 0; c < 3; c++) o[c] = b[c] + (a[c] - b[c]) * k; }), 0, 0, W, H);
        if (t === 1) { g.fillStyle = sweep(g, [0, base - 40, 0, H], [[0, rgba(q.near, 0)], [1, rgba(q.near, 0.75)]]); g.fillRect(-30, base - 60, W + 60, H); }
        g.restore();
        g.strokeStyle = rgba(s.c[4], 0.5 - t * 0.2); g.lineWidth = 1.4; g.beginPath(); line.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](...p)); g.stroke();
      });
      if (!plain && i === (low ? 1 : 2)) { const at = line.reduce((a, p) => (Math.abs(p[0] - x) < Math.abs(a[0] - x) ? p : a)); const ground = Math.min(at[1] + 26, floor(1)); const y = seat(id, size, ground); const c = figure(e, q, id, size, { sun: sunTo(x, y, lx, ly) }); s.layer({ z: 0.34 }, (g) => { shadow(g, c, id, x, ground - 4, size, -e.side * 1.15, 0.5, mixHex(q.near, s.c[1], 0.3), 0.62); lay(g, c, x, y, size); }); }
    }
  }],
  calle: ['Calle mojada', 'La ciudad se repite en el suelo', { place: 'arriba abajo', scenes: '', sense: 'lm', deep: 1, likes: 'synthwave hiphop house techno dnb soul rock pop', kin: 'ciudad noche lluvia viaje casa mensaje maquina musica fiesta poder azar', own: 'edificio lluvia farola' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, cx, free, floor } = plan(s, e, 0.7);
    const id = e.ids[0]; sky(s, q, hz, cx, hz, 0.22); clouds(s, q, { top: 40, bottom: hz * 0.5, lx: cx, ly: hz, cover: -0.12, scale: 420, alpha: 0.6, z: 0.05 });
    const city = canvasOf(W * e.k, hz * e.k); const cg = city.getContext('2d'); cg.scale(e.k, e.k); const row = towers(s, e, q, hz); for (let p = 0; p < 3; p++) { row(cg, p); glow(cg, W * s.r(), hz, W * 0.55, s.c[3], 0.34, { sy: 0.45, blend: 'screen' }); }
    s.layer({ z: 0.12 }, (g) => g.drawImage(city, 0, 0, W, hz));
    s.layer({ z: 0.2, floor: hz / H }, (g) => { g.fillStyle = sweep(g, [0, hz, 0, H], [[0, mixHex(q.haze, q.near, 0.55)], [1, q.near]]); g.fillRect(0, hz, W, H - hz); const soft = blurred(city, 7); const rows = Math.round((H - hz) / 4); for (let i = 0; i < rows; i++) { const t = i / rows; g.globalAlpha = 0.8 * (1 - t) ** 1.1; const dx = s.n.noise(i * 0.5, 3) * (4 + t * 40); g.drawImage(soft, 0, Math.max(0, city.height * (1 - (t + 1 / rows) * 0.62)), city.width, (city.height / rows) * 0.62 + 1, dx, hz + i * 4, W, 4.6); } g.globalAlpha = 1; });
    s.layer({ z: 0.32, blend: 'screen' }, (g) => { for (let i = 0; i < 26; i++) { const r = 12 + s.r() * 44; const [x, y] = [s.r() * W, hz + (s.r() - 0.62) * 330]; g.globalAlpha = 0.1 + s.r() * 0.2; g.fillStyle = s.r() < 0.4 ? s.c[4] : s.c[3]; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.globalAlpha *= 1.6; g.strokeStyle = g.fillStyle; g.lineWidth = 1.4; g.stroke(); } g.globalAlpha = 1; });
    if (id !== 'edificio' && id !== 'lluvia') {
      const size = Math.min(free * 0.72, W * 0.5) / Math.max(0.6, tallOf(id)); const x = W * (0.5 + e.side * 0.1); const ground = floor(0.24); const y = seat(id, size, ground); const c = figure(e, q, id, size, { sun: [-e.side * 0.85, -0.45] });
      s.layer({ z: 0.42, sway: 0.05 }, (g) => { glow(g, x, y, size * 0.85, s.c[3], q.day === 1 ? 0.25 : 0.5, { blend: 'screen' }); mirror(g, s, c, id, x, ground - 3, size, { alpha: 0.66, wave: 4, squash: 0.85 }); lay(g, c, x, y, size); });
    }
    if (id === 'lluvia' || e.r() < 0.6) s.layer({ z: 0.6, fall: 1 }, (g) => { g.strokeStyle = s.c[4]; for (let i = 0; i < 260; i++) { const [x, y, l] = [s.r() * W * 1.1, s.r() * H, 16 + s.r() * 46]; g.globalAlpha = 0.05 + s.r() * 0.24; g.lineWidth = 0.6 + s.r() * 1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.16, y + l); g.stroke(); } g.globalAlpha = 1; });
  }],
  cuarto: ['La luz de la ventana', 'Un objeto quieto y la hora que pasa', { place: 'arriba abajo', scenes: '', sense: 'lm', deep: 1, likes: 'soul rock pop ambient orquesta hiphop latin', kin: 'casa ausencia espera manana recuerdo amor tiempo musica mensaje identidad secreto sueno familia', own: '' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, free, floor } = plan(s, e, 0.7); const id = e.ids[0];
    const wall = q.day === 1 ? mixHex(s.c[4], s.c[2], 0.22) : q.day ? mixHex(s.c[2], s.c[3], 0.45) : mixHex(s.c[0], s.c[2], 0.42); const dim = mixHex(wall, s.c[0], q.day === 1 ? 0.42 : 0.72); const lit = mixHex(mixHex(wall, s.c[4], 0.72), s.c[3], 0.22);
    const [A, B, L] = [wall, dim, lit].map(rgbNum); const lean = e.side * 0.42; const x = W * 0.5; const wy = e.room.y + free * 0.5; const [ww, wh] = [W * 0.3, Math.min(free * 0.52, 330)];
    const pane = (u, v) => { const px = u - (v - wy) * lean - x; const py = v - wy - px * 0.2 * e.side; if (Math.abs(px) > ww || Math.abs(py) > wh) return 0; const mx = Math.min(Math.abs(px), Math.abs(Math.abs(px) - ww)); const my = Math.min(Math.abs(py + wh * 0.25), wh - Math.abs(py)); return smooth(7, 17, mx) * smooth(7, 17, my); };
    s.layer({ z: 0.05 }, (g) => g.drawImage(field(W, H, 620, (u, v, o) => { const floor = v > hz; const d = Math.hypot((u - x) / W, (v - wy) / H); const k = Math.min(1, 0.12 + d * 1.35 + (floor ? 0.2 : 0)) + s.n.fbm(u / 12, v / 12, 2) * 0.035; const p = floor ? 0 : pane(u, v) * (0.9 - d * 0.4) * (0.86 + s.n.fbm(u / 60, v / 60, 3) * 0.5); for (let c = 0; c < 3; c++) { const w = A[c] + (B[c] - A[c]) * k; o[c] = w + (L[c] - w) * Math.min(1, p); } if (floor) { const plank = Math.abs(((u - x) / (0.35 + (v - hz) / (H - hz)) / 110 + 40) % 1 - 0.5); const grain = s.n.fbm((u - x) / (0.35 + (v - hz) / (H - hz)) / 20, v / 130, 3) * 0.2; const m = (plank > 0.485 ? 0.55 : 0.94) + grain; for (let c = 0; c < 3; c++) o[c] *= m; } }), 0, 0, W, H));
    s.layer({ z: 0.06 }, (g) => { g.fillStyle = mixHex(dim, s.c[0], 0.3); g.fillRect(0, hz - 26, W, 26); g.fillStyle = rgba(lit, 0.35); g.fillRect(0, hz - 26, W, 2); });
    const size = Math.min(free * 0.7, W * 0.5) / Math.max(0.6, tallOf(id)); const ground = floor(0.26); const y = seat(id, size, ground); const c = figure(e, q, id, size, { sun: [-e.side * 0.8, -0.6] });
    s.layer({ z: 0.3, sway: 0.03 }, (g) => { g.save(); g.beginPath(); g.rect(0, 0, W, hz - 26); g.clip(); g.globalAlpha = 0.42; lay(g, blurred(tinted(c, mixHex(s.c[0], '#000000', 0.3)), 7), x + e.side * size * 0.24, y + size * 0.03, size * 1.04); g.restore(); shadow(g, c, id, x, ground - 5, size, -e.side * 1.1, 0.34, mixHex(s.c[0], '#000000', 0.4), 0.6); lay(g, c, x, y, size); });
    s.layer({ z: 0.5, blend: 'screen', drift: 0.3 }, (g) => { g.fillStyle = s.c[4]; for (let i = 0; i < 130; i++) { const [u, v] = [s.r() * W, s.r() * hz]; const p = pane(u, v); g.globalAlpha = p * (0.1 + s.r() * 0.5); g.beginPath(); g.arc(u, v, 0.7 + s.r() ** 3 * 2.6, 0, TAU); g.fill(); } g.globalAlpha = 1; });
  }],
  sobrenubes: ['Por encima de las nubes', 'Lo que pesa flota', { place: 'arriba abajo', scenes: '', sense: 'lm', deep: 1, likes: 'ambient pop orquesta synthwave house soul mundo', kin: 'cielo libertad sueno viaje infancia idea amor paz luz subida amanecer', own: 'nube sol luna lunallena' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, cx, top, free } = plan(s, e, 0.74); const id = e.ids[0]; const plain = own(e, id); const ly = plain ? top + free * 0.42 : hz - free * 0.35;
    sky(s, q, H, cx, ly, 0.12); starry(s, q, hz * 0.7); disc(s, e, q, cx, ly, plain ? 165 : Math.min(230, free * 0.36));
    clouds(s, q, { top: hz - 170, bottom: H + 300, lx: cx, ly, cover: -0.1, scale: 360, z: 0.12, seed: 2 });
    if (!plain) { const size = Math.min(free * 0.92, W * 0.62) / Math.max(0.66, tallOf(id)); const y = seat(id, size, hz + 78); const c = figure(e, q, id, size, { sun: [-e.side * 0.6, -0.7] }); s.layer({ z: 0.25, sway: 0.12 }, (g) => lay(g, c, cx, y, size)); }
    clouds(s, q, { top: hz + 6, bottom: H + 400, lx: cx, ly, cover: 0.16, scale: 270, z: 0.4, dark: 0.5, seed: 9 });
  }],
  abismo: ['Bajo el agua', 'La luz llega de muy arriba', { place: 'abajo arriba', scenes: '', sense: 'lm', deep: 1, dark: true, likes: 'ambient techno soul dnb orquesta house rock', kin: 'mar agua tristeza sueno soledad secreto inmenso espera perdida', own: '' }, (s, e) => {
    const { W, H, top, free } = plan(s, e, 0.8); const [deep, dark, mid, hot, light] = s.c; const lx = W * (0.5 - e.side * 0.14); const id = e.ids[0]; const lut = ramp([[0, mixHex(deep, '#000000', 0.45)], [0.35, mixHex(deep, dark, 0.7)], [0.7, mixHex(dark, mid, 0.75)], [0.9, mixHex(mid, hot, 0.6)], [1, light]]);
    s.layer({ z: 0.03 }, (g) => g.drawImage(field(W, H, 480, (x, y, o) => { const d = Math.hypot((x - lx) / W, (y + 60) / H); const a = Math.atan2(x - lx, y + 130); const beam = smooth(-0.1, 0.5, s.n.fbm(a * 7 + 5, 1.5, 3)) * Math.exp(-(y / H) * 1.9); const top1 = Math.exp(-y / 46) * smooth(-0.1, 0.35, s.n.fbm(x / 60, y / 16, 3)) * 0.35; shade(o, lut, Math.max(0, 0.8 - d * 0.95 + beam * 0.24 + top1 + s.n.fbm(x / 240, y / 240, 3) * 0.05)); }), 0, 0, W, H));
    const size = Math.min(free * 0.76, W * 0.62) / Math.max(0.66, tallOf(id)); const cx = W * (0.5 + e.side * 0.04); const y = top + free * 0.52; const c = figure(e, null, id, size, { sun: [-e.side * 0.35, -0.9] });
    s.layer({ z: 0.28, sway: 0.2 }, (g) => { glow(g, cx, y, size * 0.9, mid, 0.5, { blend: 'screen' }); g.save(); g.translate(cx, y); g.rotate(e.side * 0.09); lay(g, c, 0, 0, size); g.globalAlpha = 0.26; lay(g, tinted(c, mixHex(dark, mid, 0.6)), 0, 0, size); g.restore(); });
    s.layer({ z: 0.3 }, (g) => { const line = crest(s, s.t.low, { base: H * 1.0, tall: H * 0.13, seed: 4, scale: 210, soft: true }); fillUnder(g, s, line, sweep(g, [0, H * 0.84, 0, H], [[0, mixHex(deep, dark, 0.45)], [1, mixHex(deep, '#000000', 0.5)]])); });
    s.layer({ z: 0.45, drift: 0.8, blend: 'screen' }, (g) => { for (let i = 0; i < 240; i++) { const [x, v] = [s.r() * W, s.r() * H]; const r = 0.7 + s.r() ** 5 * 7; g.globalAlpha = (0.12 + s.r() * 0.5) * (1 - v / H * 0.5) * (r > 4 ? 0.45 : 1); g.fillStyle = s.r() < 0.5 ? light : hot; g.beginPath(); g.arc(x, v, r, 0, TAU); g.fill(); } g.globalAlpha = 1; for (let i = 0; i < 16; i++) { const r = 4 + s.r() * 12; const [x, v] = [cx + (s.r() - 0.5) * size * 0.9, y - size * 0.3 - s.r() * free * 0.4]; g.strokeStyle = rgba(light, 0.6); g.lineWidth = 1.4; g.beginPath(); g.arc(x, v, r, 0, TAU); g.stroke(); glow(g, x - r * 0.35, v - r * 0.35, r * 0.6, '#ffffff', 0.8); } });
  }],
  limbo: ['Sobre un planeta', 'Muy lejos de cualquier casa', { place: 'abajo arriba', scenes: '', sense: 'lm', deep: 1, dark: true, likes: 'synthwave ambient techno orquesta metal house dnb', kin: 'espacio cielo noche soledad futuro idea inmenso extrano maquina sueno', own: 'planeta estrella constelacion destello' }, (s, e) => {
    const { W, H, top, free } = plan(s, e, 0.8); const [deep, dark, mid, hot, light] = s.c; const id = e.ids[0]; const plain = own(e, id); const R = plain ? Math.min(W * 0.33, free * 0.42) : W * 1.15; const [px, py] = plain ? [W / 2, top + free * 0.52] : [W * (0.5 - e.side * 0.3), top + free * 0.86 + R]; const sun = [-e.side * 0.75, -0.62, 0.35];
    const neb = ramp([[0, mixHex(deep, '#000000', 0.62)], [0.45, mixHex(deep, '#000000', 0.2)], [0.72, mixHex(dark, mid, 0.55)], [0.92, mixHex(mid, hot, 0.7)], [1, light]]);
    s.layer({ z: 0.02 }, (g) => g.drawImage(field(W, H, 500, (x, y, o) => { const band = Math.exp(-((((x - W / 2) * 0.55 * e.side + (y - H * 0.38)) / 250) ** 2)); shade(o, neb, 0.12 + band * (0.42 + s.n.fbm(x / 210, y / 210, 6) * 0.95)); }), 0, 0, W, H));
    s.layer({ z: 0.04, twinkle: true }, (g) => { for (let i = 0; i < 720; i++) { g.globalAlpha = 0.12 + s.r() * 0.88; g.fillStyle = s.r() < 0.2 ? hot : light; g.beginPath(); g.arc(s.r() * W, s.r() * H, 0.4 + s.r() ** 14 * 3.4, 0, TAU); g.fill(); } g.globalAlpha = 1; for (let i = 0; i < 5; i++) { const [x, y] = [s.r() * W, s.r() * H]; glow(g, x, y, 60, light, 0.9, { sy: 0.03 }); glow(g, x, y, 60, light, 0.9, { sx: 0.03 }); glow(g, x, y, 9, '#ffffff', 1); } });
    const land = ramp([[0, mixHex(deep, '#000000', 0.7)], [0.3, mixHex(deep, dark, 0.7)], [0.6, mid], [0.85, mixHex(mid, hot, 0.7)], [1, light]]);
    s.layer({ z: 0.1, pulse: 0.2, blend: 'screen' }, (g) => { g.strokeStyle = hot; for (const [w, a] of [[70, 0.06], [38, 0.1], [16, 0.22]]) { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(px, py, R, 0, TAU); g.stroke(); } g.globalAlpha = 1; });
    s.layer({ z: 0.11 }, (g) => g.drawImage(field(W, H, 640, (x, y, o) => { const [u, v] = [(x - px) / R, (y - py) / R]; const d = u * u + v * v; if (d > 1) { o[3] = 0; return; } const z = Math.sqrt(1 - d); const f = plain ? 2.6 : 7; const belt = plain ? s.n.fbm(v * 7 + s.n.fbm(u * 2, v * 3, 4) * 1.6, 3, 4) * 0.35 : s.n.ridge(u * f / (z + 0.35), v * f, 5) * 0.26 - 0.12; const l = Math.max(0, u * sun[0] + v * sun[1] + z * sun[2]); shade(o, land, Math.min(1, l * (0.72 + belt) + (1 - z) ** 4 * 0.5 * Math.min(1, l * 5))); o[3] = 255 * smooth(0, 0.012, 1 - d); }), 0, 0, W, H));
    if (id === 'planeta') s.layer({ z: 0.13 }, (g) => { g.save(); g.translate(px, py); g.rotate(-0.38 * e.side); for (let i = 0; i < 26; i++) { const rr = R * (1.35 + i * 0.026); g.strokeStyle = rgba(i % 5 ? hot : light, 0.18 + 0.4 * Math.abs(s.n.noise(i * 0.7, 2))); g.lineWidth = R * 0.017; g.beginPath(); g.ellipse(0, 0, rr, rr * 0.24, 0, 0.08, Math.PI - 0.08); g.stroke(); g.beginPath(); g.ellipse(0, 0, rr, rr * 0.24, 0, Math.PI + 0.72, TAU - 0.72); g.stroke(); } g.restore(); });
    if (!plain) { const size = Math.min(free * 0.72, W * 0.6) / Math.max(0.66, tallOf(id)); const cx = W * (0.5 + e.side * 0.05); const y = top + free * 0.45; const c = figure(e, null, id, size, { sun: [sun[0], sun[1]] }); s.layer({ z: 0.3, sway: 0.2 }, (g) => { glow(g, cx, y, size, mid, 0.42, { blend: 'screen' }); g.save(); g.translate(cx, y); g.rotate(e.side * 0.12); lay(g, c, 0, 0, size); g.restore(); }); }
  }],
  pradera: ['En mitad del campo', 'Mucho cielo y algo que espera', { place: 'arriba abajo', scenes: '', sense: 'lm', deep: 1, likes: 'rock mundo soul ambient latin orquesta pop metal', kin: 'campo flor bosque animal casa viaje raices infancia tierra primavera soledad comienzo historia', own: 'trigo luna sol' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, free } = plan(s, e, 0.68); const id = e.ids[0]; const plain = own(e, id); const lx = W * (0.5 - e.side * 0.12); const R = plain && id !== 'trigo' ? 130 : 74; const ly = hz - R * 0.8;
    sky(s, q, hz, lx, ly, 0.1); starry(s, q, hz * 0.6, 200); disc(s, e, q, lx, ly, R); clouds(s, q, { top: e.room.y, bottom: hz - free * 0.24, lx, ly, cover: -0.2, scale: 430, z: 0.09, alpha: 0.85 });
    const line = crest(s, s.t.energy, { base: hz + 14, tall: 54, seed: 6, scale: 420, soft: true, rough: 0.7 }); const soil = mixHex(q.near, q.haze, 0.3); s.layer({ z: 0.2 }, (g) => { fillUnder(g, s, crest(s, s.t.low, { base: hz - 6, tall: 60, seed: 11, scale: 300, soft: true, rough: 0.7 }), mixHex(q.haze, q.near, 0.42)); fillUnder(g, s, line, sweep(g, [0, hz - 30, 0, H], [[0, soil], [1, q.near]])); });
    if (!plain) { const size = Math.min(free * 0.7, W * 0.46) / Math.max(0.6, tallOf(id)); const x = W * (0.5 + e.side * 0.11); const ground = hz + 32; const y = seat(id, size, ground); const c = figure(e, q, id, size, { sun: sunTo(x, y, lx, ly) }); s.layer({ z: 0.28, sway: 0.04 }, (g) => { shadow(g, c, id, x, ground - 4, size, -e.side * 0.9, 0.36, q.near, 0.55); lay(g, c, x, y, size); }); }
    s.layer({ z: 0.45, sway: 0.1 }, (g) => { grass(g, s, hz + 26, mixHex(soil, q.near, 0.35), mixHex(s.c[3], s.c[4], 0.35), 2600, id === 'trigo' ? 120 : 62); if (id === 'trigo') for (let i = 0; i < 120; i++) { const [x, y] = [s.r() * W, hz + 30 + s.r() * 130]; g.fillStyle = mixHex(s.c[3], s.c[4], s.r()); g.beginPath(); g.ellipse(x, y - 60, 3.4, 13, (s.r() - 0.5) * 0.7, 0, TAU); g.fill(); } });
    s.layer({ z: 0.6, drift: 1, blend: 'screen' }, (g) => { for (let i = 0; i < 70; i++) glow(g, s.r() * W, hz - 120 + s.r() * 300, 3 + s.r() ** 4 * 13, s.c[4], 0.8); });
  }],
  espesura: ['Claro del bosque', 'Entre los árboles hay alguien', { place: 'abajo arriba', scenes: '', sense: 'lm', deep: 1, likes: 'metal ambient mundo rock orquesta soul', kin: 'bosque animal noche raices peligro secreto miedo flor extrano niebla fuerza silencio', own: 'arbol arbolseco pino raices' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, cx, top, free } = plan(s, e, 0.8); const id = e.ids[0]; const plain = own(e, id); const ly = top + free * 0.36; const lut = ramp([[0, q.near], [0.45, mixHex(q.sky[1], q.haze, 0.4)], [0.8, mixHex(q.haze, q.edge, 0.55)], [1, mixHex(q.edge, '#ffffff', 0.25)]]);
    s.layer({ z: 0.03 }, (g) => g.drawImage(field(W, H, 420, (x, y, o) => { const d = Math.hypot((x - cx) / (W * 0.52), (y - ly) / (H * 0.55)); const a = Math.atan2(x - cx, y - ly + 420); shade(o, lut, Math.max(0, 1 - d * 0.78 + s.n.fbm(x / 230, y / 160, 4) * 0.2 + smooth(0.05, 0.5, s.n.fbm(a * 9, 2, 2)) * 0.12)); }), 0, 0, W, H));
    for (let p = 0; p < 4; p++) { const t = p / 3; const ink = mixHex(mixHex(q.haze, q.edge, 0.15), q.near, 0.2 + t * 0.78); const n = 17 - p * 4;
      s.layer({ z: 0.08 + t * 0.4 }, (g) => { for (let i = 0; i < n; i++) { let x = ((i + s.r()) / n) * (W + 160) - 80; const clear = (0.12 + t * 0.2) * W; if (Math.abs(x - cx) < clear) x = cx + Math.sign(x - cx || 1) * (clear + s.r() * 90); trunk(g, s, x, lerp(9, 66, t ** 1.3) * (0.7 + s.r() * 0.6), ink, mixHex(ink, q.edge, 0.34 * (1 - t * 0.55)), x < cx ? 1 : -1); } });
      if (p === 1) { mist(s, mixHex(q.haze, q.edge, 0.5), hz, 120, 0.8, 0.2); s.layer({ z: 0.24 }, (g) => fillUnder(g, s, crest(s, s.t.low, { base: hz + 40, tall: 40, seed: 5, scale: 200, soft: true }), sweep(g, [0, hz, 0, H], [[0, mixHex(q.haze, q.near, 0.62)], [0.6, q.near]])));
        const size = Math.min(free * (plain ? 0.92 : 0.74), W * (plain ? 0.6 : 0.46)) / Math.max(0.62, tallOf(id)); const ground = hz + 34; const y = seat(id, size, ground); const c = figure(e, q, id, size, { sun: [0, -0.8], ...(plain && { style: 'contraluz' }) }); s.layer({ z: 0.3 }, (g) => { shadow(g, c, id, cx, ground - 4, size, 0.12, -0.55, q.near, 0.5, 14); lay(g, c, cx, y, size); }); } }
    s.layer({ z: 0.5 }, (g) => grass(g, s, hz + 60, q.near, mixHex(q.near, q.edge, 0.4), 900, 70)); s.layer({ z: 0.6, drift: 1, blend: 'screen' }, (g) => { for (let i = 0; i < 46; i++) glow(g, cx + (s.r() - 0.5) * W * 0.8, top + s.r() * H * 0.7, 3 + s.r() ** 4 * 15, s.c[4], 0.85); });
  }],
  plato: ['En el estudio', 'Un solo objeto con toda la luz', { place: 'abajo arriba', scenes: '', sense: 'lm', deep: 1, likes: 'pop hiphop house latin techno soul reggae dnb', kin: ALL, own: '' }, (s, e) => {
    const [deep, dark, mid, hot, light] = s.c; const { W, H, hz, top, free } = plan(s, e, 0.74); const id = e.ids[0]; const g0 = e.mix.ground; const wall = g0 === 'claro' ? mixHex(light, '#ffffff', 0.25) : g0 === 'color' ? hot : mixHex(dark, mid, 0.45); const lit = g0 === 'claro' ? '#ffffff' : mixHex(wall, light, 0.55); const dim = g0 === 'claro' ? mixHex(light, mid, 0.45) : mixHex(wall, deep, 0.62); const lut = ramp([[0, dim], [0.55, wall], [1, lit]]); const lx = W * (0.5 - e.side * 0.22); const ly = top + free * 0.3;
    s.layer({ z: 0.03 }, (g) => g.drawImage(field(W, H, 460, (x, y, o) => { const wallLight = 1 - Math.hypot((x - lx) / W, (y - ly) / H) * 1.25; const floor = smooth(hz - 80, hz + 60, y); const pool = Math.exp(-(((x - W / 2) / (W * 0.42)) ** 2 + ((y - hz - 50) / 130) ** 2)); shade(o, lut, Math.max(0, wallLight * (1 - floor * 0.55) + pool * floor * 0.62 - 0.09 * Math.exp(-(((y - hz) / 44) ** 2)))); }), 0, 0, W, H));
    const size = Math.min(free * 0.9, W * 0.7) / Math.max(0.7, tallOf(id)); const ground = hz + 46; const several = e.r() < 0.3 && e.rep > 3; const spots = several ? [[-0.27, 0.5, -34], [0.27, 0.56, -22], [0, 0.78, 8]] : [[0, 1, 0]];
    for (const [dx, k, dy] of spots) { const z = size * k; const [x, gy] = [W * (0.5 + dx), ground + dy]; const y = seat(id, z, gy); const c = figure(e, null, id, z, { sun: [-e.side * 0.62, -0.72], inks: e.inks }); s.layer({ z: 0.2 + k * 0.1, sway: 0.05 }, (g) => { shadow(g, c, id, x, gy - 3, z, -e.side * 0.75, 0.3, mixHex(dim, deep, 0.7), 0.5, 12); g.fillStyle = rgba(mixHex(deep, '#000000', 0.3), 0.4); g.beginPath(); g.ellipse(x, gy - 1, z * 0.2, 5, 0, 0, TAU); g.fill(); lay(g, c, x, y, z); }); }
  }],
  plaza: ['Plaza vacía', 'Arcos, un disco y ninguna prisa', { place: 'arriba abajo', scenes: '', sense: 'lm', deep: 1, likes: 'pop soul orquesta house mundo latin ambient hiphop', kin: 'historia tiempo idea paso teatro cuerpo identidad extrano ausencia encuentro casa memoria duda subida', own: 'arco columna' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, free, floor } = plan(s, e, 0.68); const [deep, dark, mid, hot, light] = s.c; const id = e.ids[0]; const lx = W * (0.5 - e.side * 0.1); sky(s, q, hz, lx, hz - free * 0.4, 0.03); disc(s, e, q, lx, hz - free * 0.42, Math.min(140, free * 0.24));
    const face = q.day === 1 ? mixHex(light, hot, 0.35) : mixHex(mixHex(mid, hot, 0.62), light, 0.12); const inner = mixHex(deep, dark, 0.35); const floorA = mixHex(mixHex(hot, light, 0.4), q.haze, 0.2); const floorB = mixHex(deep, mid, 0.42);
    s.layer({ z: 0.1 }, (g) => { g.fillStyle = sweep(g, [0, hz, 0, H], [[0, mixHex(floorA, floorB, 0.15)], [0.55, mixHex(floorA, floorB, 0.45)], [1, mixHex(floorB, deep, 0.6)]]); g.fillRect(0, hz, W, H - hz); g.strokeStyle = rgba(deep, 0.16); g.lineWidth = 1.4; for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(W / 2 + i * 46, hz); g.lineTo(W / 2 + i * 260, H + 40); g.stroke(); } for (let i = 1; i < 9; i++) { const y = hz + (H - hz) * (i / 8) ** 1.9; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } });
    // An arcade in perspective on each side; the one against the light throws its shadow on the square.
    const arcade = (g, side, n, tall) => { const X = (t) => W / 2 + side * lerp(W * 0.6, W * 0.13, t); const Ytop = (t) => hz - lerp(tall, tall * 0.24, t); const Ybase = (t) => hz + lerp(H * 0.13, 6, t); const dark1 = side === e.side; g.fillStyle = sweep(g, [X(0), 0, X(1), 0], [[0, dark1 ? face : mixHex(face, deep, 0.62)], [1, mixHex(dark1 ? face : mixHex(face, deep, 0.62), q.haze, 0.35)]]); g.beginPath(); g.moveTo(X(0), Ytop(0)); g.lineTo(X(1), Ytop(1)); g.lineTo(X(1), Ybase(1)); g.lineTo(X(0), Ybase(0)); g.fill(); g.strokeStyle = rgba(light, 0.4); g.lineWidth = 3; g.beginPath(); g.moveTo(X(0), Ytop(0)); g.lineTo(X(1), Ytop(1)); g.stroke(); g.fillStyle = mixHex(inner, '#000000', dark1 ? 0 : 0.35); for (let i = 0; i < n; i++) { const p = (z) => 1 - (1 - z) ** 1.6; const [a, b] = [p((i + 0.2) / n), p((i + 0.8) / n)]; const hA = (t, k) => lerp(Ybase(t), Ytop(t), k); g.beginPath(); g.moveTo(X(a), Ybase(a)); g.lineTo(X(a), hA(a, 0.45)); g.bezierCurveTo(X(a), hA(a, 0.8), X(b), hA(b, 0.8), X(b), hA(b, 0.45)); g.lineTo(X(b), Ybase(b)); g.fill(); } };
    s.layer({ z: 0.14 }, (g) => { arcade(g, 1, 6, free * 0.86); arcade(g, -1, 6, free * 0.86); });
    s.layer({ z: 0.15 }, (g) => { const v = -e.side; g.fillStyle = rgba(mixHex(deep, dark, 0.3), 0.55); g.beginPath(); g.moveTo(W / 2 + v * W * 0.13, hz + 6); g.lineTo(W / 2 + v * W * 0.6, hz + H * 0.13); g.lineTo(W / 2 + v * W * 0.6, H + 20); g.lineTo(W / 2 + v * W * 0.22, H + 20); g.lineTo(W / 2 + v * W * 0.08, hz + 30); g.fill(); });
    if (!own(e, id)) { const size = Math.min(free * 0.62, W * 0.42) / Math.max(0.6, tallOf(id)); const x = W * (0.5 + e.side * 0.03); const ground = floor(0.26); const y = seat(id, size, ground); const c = figure(e, q, id, size, { sun: [-e.side * 0.85, -0.5] }); s.layer({ z: 0.32, sway: 0.03 }, (g) => { shadow(g, c, id, x, ground - 3, size, -e.side * 1.7, 0.42, mixHex(deep, dark, 0.3), 0.62, 5); lay(g, c, x, y, size); }); }
  }],
  temporal: ['Tormenta', 'El cielo se rompe encima', { place: 'abajo arriba', scenes: '', sense: 'lm', deep: 1, dark: true, likes: 'metal rock dnb techno orquesta synthwave', kin: 'tormenta fuerza peligro noche muerte rabia poder fuego lluvia maquina', own: 'rayo' }, (s, e) => {
    const q = hourOf(s, e); const { W, H, hz, top, free } = plan(s, e, 0.78); const [deep, , mid, hot, light] = s.c; const id = e.ids[0]; const rx = W * (0.5 - e.side * (id === 'rayo' ? 0.02 : 0.2)); const q2 = { ...q, sky: [mixHex(deep, '#000000', 0.5), mixHex(deep, mid, 0.3), mixHex(mid, hot, 0.3)] };
    sky(s, q2, hz, rx, top + free * 0.25, 0.26); clouds(s, q2, { top: -160, bottom: hz * 0.62, lx: rx, ly: top + free * 0.5, cover: 0.1, scale: 330, z: 0.08, dark: 0.9 });
    s.layer({ z: 0.1, blend: 'screen', pulse: 0.9 }, (g) => { glow(g, rx, top + free * 0.2, W * 0.6, hot, 0.6, { sy: 0.6 }); glow(g, rx, top + free * 0.12, W * 0.26, light, 0.75, { sy: 0.6 }); });
    s.layer({ z: 0.12, pulse: 0.9, blend: 'screen' }, (g) => { bolt(g, s, rx, top + free * 0.05, rx + e.side * W * 0.05, hz + 8, id === 'rayo' ? 6.5 : 4, hot, '#ffffff'); if (id === 'rayo') { bolt(g, s, rx + e.side * W * 0.24, top + free * 0.1, rx + e.side * W * 0.36, hz, 2.4, hot, light, 1); bolt(g, s, rx - e.side * W * 0.28, top + free * 0.05, rx - e.side * W * 0.34, hz, 1.8, hot, light, 1); } });
    s.layer({ z: 0.2 }, (g) => { fillUnder(g, s, crest(s, s.t.energy, { base: hz + 26, tall: 84, seed: 8, scale: 260 }), sweep(g, [0, hz - 40, 0, H], [[0, mixHex(q.near, mid, 0.2)], [0.5, q.near]])); glow(g, rx + e.side * W * 0.05, hz, W * 0.3, light, 0.5, { sy: 0.12, blend: 'screen' }); });
    if (id !== 'rayo') { const size = Math.min(free * 0.72, W * 0.5) / Math.max(0.6, tallOf(id)); const x = W * (0.5 + e.side * 0.13); const ground = hz + 34; const y = seat(id, size, ground); const c = figure(e, q, id, size, { sun: sunTo(x, y, rx, top + free * 0.4) }); s.layer({ z: 0.3 }, (g) => lay(g, c, x, y, size)); s.layer({ z: 0.32 }, (g) => fillUnder(g, s, crest(s, s.t.low, { base: hz + 66, tall: 40, seed: 3, scale: 190, soft: true }), q.near)); }
    s.layer({ z: 0.6, fall: 1 }, (g) => { g.strokeStyle = light; for (let i = 0; i < 420; i++) { const [x, y, l] = [s.r() * W * 1.2, s.r() * H, 20 + s.r() * 56]; g.globalAlpha = 0.03 + s.r() * 0.17; g.lineWidth = 0.6 + s.r() * 1.3; g.beginPath(); g.moveTo(x, y); g.lineTo(x - l * 0.3, y + l); g.stroke(); } g.globalAlpha = 1; });
  }],
};
