// Other takes on the compositions that are recognised at a glance: the same material and the same reading of the song,
// built another way. `take` 0 is always the first one, so covers already made stay as they are.
import { halftone, label, sheet, torn } from './cut.js';
import { calm, canvasOf, field, glow, level, mixHex, paper, ramp, rgba, shade, smooth, sweep, TAU, tones } from './paint.js';
import { symbolsFor } from './mix.js';
import { plate } from './mix-paint.js';
import { modelled } from './solid.js';
import { luminance, rgbOf } from './palette.js';

/** What the song is about, as one drawing. */
const subject = (s) => symbolsFor(s.t, 'literal', s.r, s.words).list[0];
/** Where a big thing may stand: the half of the picture that the letters leave free. */
function free(s, usual = 0.44) {
  if (!s.text) return { y: s.H * usual, room: s.H * 0.44 };
  const mid = s.text.y + s.text.h / 2;
  const [from, to] = mid > s.H / 2 ? [s.H * 0.04, s.text.y - 26] : [s.text.y + s.text.h + 26, s.H * 0.96];
  return { y: (from + to) / 2, room: (to - from) / 2 };
}
/** A figure of the hall printed in one ink over another. */
function inkFigure(f, w, h, ink, back) {
  const c = canvasOf(w * 1.6, h * 1.6);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(f.canvas, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = back; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'lighten'; g.fillStyle = ink; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(f.canvas, 0, 0, c.width, c.height);
  return c;
}
const silhouette = (f, w, h, color) => { const c = canvasOf(w * 1.6, h * 1.6); const g = c.getContext('2d'); g.drawImage(f.canvas, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); return c; };

// ---------- iron ----------

const thorn = (g, len, w, bend = 0.5) => { g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w * 0.5, -len * 0.5, len * bend * 0.3, -len); g.quadraticCurveTo(w * 1.2, -len * 0.45, w, 0); g.closePath(); g.fill(); };
/** Iron loses its skin. */
function worn(s, c, amount = 0.18) {
  const g = c.getContext('2d');
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(field(1000, 1000, 800, (x, y, o) => { o[3] = 230 * smooth(amount, amount + 0.2, s.n.fbm(x / 34, y / 34, 4) + s.n.noise(x / 5, y / 5) * 0.2); }), 0, 0, c.width, c.height);
  g.restore();
}
/** A crown of thorns, one for each moment of the song, around the thing it speaks of. */
function crown(s) {
  const [deep, dark, mid, hot, bone] = s.c;
  const { W, H } = s;
  const { y: cy, room } = free(s);
  const cx = W / 2;
  const R = Math.min(room * 0.74, 300);
  const id = subject(s);
  const mist = ramp([[0, mixHex(deep, '#000000', 0.5)], [0.5, mixHex(dark, hot, 0.12)], [1, mixHex(mid, hot, 0.55)]]);
  s.layer({ z: 0.03 }, (g) => g.drawImage(field(W, H, 520, (x, y, o) => { const d = Math.hypot(x - cx, y - cy) / R; shade(o, mist, 0.98 - Math.abs(d - 0.5) * 0.36 - d * 0.16 + s.n.fbm(x / 240, y / 240, 5) * 0.34); }), 0, 0, W, H));
  const P = Math.round(Math.min(2400, 1000 * s.k));
  const c = canvasOf(P, P);
  const g0 = c.getContext('2d');
  g0.translate(P / 2, P / 2); g0.scale(P / 1000, P / 1000);
  g0.fillStyle = g0.strokeStyle = bone;
  const loops = 3;
  for (let q = 0; q < loops; q++) { g0.lineWidth = 7 - q * 1.6; g0.beginPath(); for (let i = 0; i <= 240; i++) { const a = (i / 240) * TAU; const r = 300 + Math.sin(a * (7 + q * 2) + q * 2.1) * 15 + s.n.noise(Math.cos(a) * 3 + q * 9, Math.sin(a) * 3) * 16; g0[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } g0.stroke(); }
  for (let i = 0; i < 56; i++) {
    const a = (i / 56) * TAU;
    const e = level(s.t.energy, i / 56);
    g0.save(); g0.rotate(a); g0.translate(0, -300 + (i % 3) * 5); g0.rotate((s.r() - 0.5) * 0.9 + (i % 2 ? 0.35 : -0.35));
    thorn(g0, (i % 4 ? 34 : 70) + e * (i % 4 ? 46 : 104), 5.5 + e * 3); g0.restore();
    if (i % 3 === 0) { g0.save(); g0.rotate(a + 0.05); g0.translate(0, -296); g0.rotate(Math.PI + 0.3); thorn(g0, 22 + e * 30, 4); g0.restore(); }
  }
  worn(s, c, 0.22);
  const size = R * 1.18;
  const art = modelled((px, inks) => plate(id, px, inks), Math.round(size * s.k * 1.2), { material: 'piedra', inks: { b: bone, d: mixHex(bone, deep, 0.45), l: '#ffffff', a: hot }, colors: { deep, mid, hot, light: bone }, noise: s.n });
  const f = R / 300;
  s.layer({ z: 0.2, pulse: 0.4 }, (g) => { g.save(); g.shadowColor = rgba(deep, 0.9); g.shadowBlur = 26 * s.k; g.shadowOffsetY = 10 * s.k; g.drawImage(art, cx - size / 2, cy - size / 2, size, size); g.restore(); });
  s.layer({ z: 0.16, spin: 0.01, about: [cx / W, cy / H] }, (g) => { g.save(); g.shadowColor = 'rgba(0,0,0,0.8)'; g.shadowBlur = 18 * s.k; g.shadowOffsetY = 12 * s.k; g.drawImage(c, cx - 500 * f, cy - 500 * f, 1000 * f, 1000 * f); g.restore(); });
}
/** A blade with thorns, printed on bare paper: its two edges are the two halves of the song. */
function blade(s) {
  const [deep, dark, , hot, bone] = s.c;
  const { W, H } = s;
  const { y: cy, room } = free(s);
  s.layer({ z: 0.02 }, (g) => { g.drawImage(paper(W, H, s.n, mixHex(bone, hot, 0.1), 1.8, 900), 0, 0, W, H); glow(g, W / 2, cy, 720, mixHex(bone, dark, 0.5), 0.35, { blend: 'multiply' }); });
  s.layer({ z: 0.06, pulse: 0.5 }, (g) => { g.fillStyle = hot; g.beginPath(); g.arc(W / 2, cy, Math.min(room * 0.72, 285), 0, TAU); g.fill(); });
  const P = Math.round(Math.min(2400, 1000 * s.k));
  const c = canvasOf(P, P);
  const g0 = c.getContext('2d');
  g0.translate(P / 2, P / 2); g0.scale(P / 1000, P / 1000);
  g0.fillStyle = g0.strokeStyle = mixHex(deep, '#000000', 0.35);
  for (const side of [1, -1]) {
    g0.save(); g0.scale(side, 1);
    g0.beginPath(); g0.moveTo(0, -480); g0.bezierCurveTo(20, -200, 26, 120, 0, 480); g0.lineTo(-1, 480); g0.lineTo(-1, -480); g0.fill();
    for (let i = 0; i < 13; i++) {
      const t = i / 12;
      const e = level(s.t.energy, t);
      const y = -330 + t * 640;
      const body = Math.sin(Math.PI * (0.12 + t * 0.8));
      const len = (70 + e * 250) * body * (i % 3 === 1 ? 1 : 0.55);
      const up = t < 0.5 ? -1 : 1;
      g0.beginPath(); g0.moveTo(4, y - 13); g0.bezierCurveTo(len * 0.5, y - 16, len * 0.86, y + up * len * 0.1, len, y + up * len * 0.62); g0.bezierCurveTo(len * 0.7, y + up * len * 0.3, len * 0.4, y + 14, 4, y + 15); g0.fill();
      if (i % 3 === 1) { g0.save(); g0.translate(len * 0.6, y + up * len * 0.12); g0.rotate(up < 0 ? 0.3 : Math.PI - 0.3); thorn(g0, 40 + e * 60, 6); g0.restore(); }
    }
    g0.restore();
  }
  g0.lineWidth = 3; g0.beginPath(); g0.arc(0, 0, 150, 0, TAU); g0.stroke(); g0.lineWidth = 1.4; g0.beginPath(); g0.arc(0, 0, 162, 0, TAU); g0.stroke();
  worn(s, c, 0.3);
  const size = Math.min(room * 2.08, 960);
  s.layer({ z: 0.2, sway: 0.1 }, (g) => { g.globalCompositeOperation = 'multiply'; g.drawImage(c, W / 2 - size / 2, cy - size / 2, size, size); });
}
/** Roots that run across the whole width: every fork is a bar, thicker where the song is louder. */
function roots(s) {
  const [deep, dark, mid, hot, bone] = s.c;
  const { W, H } = s;
  const { y: cy, room } = free(s);
  const smoke = ramp([[0, mixHex(deep, '#000000', 0.6)], [0.45, deep], [0.8, mixHex(dark, mid, 0.5)], [1, mixHex(mid, bone, 0.3)]]);
  s.layer({ z: 0.03 }, (g) => g.drawImage(field(W, H, 520, (x, y, o) => { const w = s.n.fbm(x / 170 + s.n.fbm(x / 300, y / 300, 3) * 2.2, y / 90, 5); shade(o, smoke, 0.52 + w * 0.7 - Math.abs(y - cy) / 1300); }), 0, 0, W, H));
  const twigs = [];
  const grow = (x, y, a, l, w, depth) => {
    const [x2, y2] = [x + Math.cos(a) * l, y + Math.sin(a) * l];
    twigs.push([x, y, x2, y2, w, a, depth]);
    if (depth > 6 || w < 1) return;
    const n = depth < 5 && s.r() < 0.62 ? 2 : 1;
    for (let i = 0; i < n; i++) grow(x2, y2, a + (s.r() - 0.5) * 0.9 + (n > 1 ? (i ? 0.45 : -0.45) : 0), l * (0.72 + s.r() * 0.26), w * (n > 1 ? 0.62 : 0.78), depth + 1);
  };
  const stems = 11;
  const loud = calm(s.t.energy, stems);
  for (let i = 0; i < stems; i++) { const x = W * (0.1 + (0.8 * i) / (stems - 1)); const e = 0.35 + loud[i] / 110; for (const up of [-1, 1]) grow(x, cy, up * (Math.PI / 2 + (i - (stems - 1) / 2) * -0.07 * 1), room * 0.23 * e, 11 * e, 0); }
  s.layer({ z: 0.18, sway: 0.12 }, (g) => {
    g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 14 * s.k; g.shadowOffsetY = 6 * s.k;
    g.fillStyle = bone;
    for (const [x, y, x2, y2, w, a] of twigs) { g.beginPath(); const [nx, ny] = [-Math.sin(a), Math.cos(a)]; const w2 = w * 0.62; g.moveTo(x + nx * w, y + ny * w); g.quadraticCurveTo((x + x2) / 2 + nx * w * 0.5, (y + y2) / 2 + ny * w * 0.5, x2 + nx * w2, y2 + ny * w2); g.lineTo(x2 + Math.cos(a) * w * 1.6, y2 + Math.sin(a) * w * 1.6); g.lineTo(x2 - nx * w2, y2 - ny * w2); g.quadraticCurveTo((x + x2) / 2 - nx * w * 0.5, (y + y2) / 2 - ny * w * 0.5, x - nx * w, y - ny * w); g.closePath(); g.fill(); }
    g.beginPath(); g.moveTo(W * 0.04, cy); g.quadraticCurveTo(W / 2, cy - 26, W * 0.96, cy); g.quadraticCurveTo(W / 2, cy + 26, W * 0.04, cy); g.fill();
  });
  s.layer({ z: 0.3, pulse: 0.8, blend: 'screen' }, (g) => { for (const [, , x, y, , , d] of twigs) if (d > 5 && s.r() < 0.12) glow(g, x, y, 16, hot, 0.7); });
}

// ---------- chrome ----------

/** Shapes of the liquid metal: each returns the height at a point, 1 where the metal ends. */
const FLOWS = {
  // A ring that swells where the song does.
  anillo(s, cx, cy, R) {
    const loud = calm(s.t.energy, 14);
    const at = (a) => { const x = (((a / TAU) % 1) + 1) % 1 * 14; const i = Math.floor(x); const f = x - i; return (loud[i] * (1 - f) + loud[(i + 1) % 14] * f) / 100; };
    return (x, y) => { const wx = x + s.n.noise(x / 160, y / 160) * 34 - cx; const wy = y + s.n.noise(x / 160 + 40, y / 160) * 34 - cy; const thick = R * (0.13 + 0.17 * at(Math.atan2(wy, wx))); return (thick * thick) / ((Math.hypot(wx, wy) - R * 0.74) ** 2 + 60); };
  },
  // A star pulled out of the drop, one point for each strong beat.
  astro(s, cx, cy, R) {
    const points = [4, 5, 6, 8][Math.floor(s.r() * 4)];
    const turn = s.r() < 0.6 ? 0 : 0.3;
    return (x, y) => { const [dx, dy] = [x - cx, y - cy]; const a = Math.atan2(dy, dx) + Math.PI / 2 + turn; const spike = Math.abs(Math.cos((a * points) / 2)); const long = R * (0.2 + 0.86 * spike ** 9 + 0.1 * spike ** 2); return (long / (Math.hypot(dx, dy) + 4)) ** 1.5; };
  },
  // Drops that fall one after another, as big as each part of the song is loud.
  gotas(s, cx, cy, R) {
    const loud = calm(s.t.energy, 5);
    const balls = loud.map((v, i) => [cx + Math.sin(i * 2.1 + s.seed) * R * 0.36, cy + (i / 4 - 0.5) * R * 1.62, R * (0.13 + (v / 100) * 0.2)]);
    return (x, y) => { let sum = 0; for (const [bx, by, r] of balls) sum += (r * r) / ((x - bx + s.n.noise(y / 120, x / 300) * 20) ** 2 + (y - by) ** 2 + r * r * 0.32); return sum * 0.86; };
  },
};
const skies = (c) => { const [deep, dark, mid, hot, light] = c; return [
  [[0, mixHex(deep, '#000000', 0.7)], [0.25, deep], [0.42, mid], [0.5, light], [0.55, '#ffffff'], [0.6, hot], [0.78, dark], [0.9, mid], [1, light]],
  [[0, dark], [0.2, hot], [0.34, light], [0.44, deep], [0.6, mixHex(deep, '#000000', 0.5)], [0.74, mid], [0.88, '#ffffff'], [1, light]],
  [[0, mixHex(deep, '#000000', 0.6)], [0.3, mixHex(deep, light, 0.25)], [0.45, light], [0.52, '#ffffff'], [0.62, mixHex(light, deep, 0.6)], [0.8, deep], [1, mixHex(light, hot, 0.3)]],
]; };
function metal(s, height, { env, lift: tall = 210, res = 900, clear = false }) {
  const { W, H } = s;
  const lift = (v) => Math.sqrt(Math.max(0, 1 - 1 / Math.max(1, v))) * tall;
  const C = s.rgb[3];
  return field(W, H, s.res(res), (x, y, o) => {
    const h = height(x, y);
    if (h < 1) { o[3] = 0; return; }
    const q = 1.2;
    const nx = (lift(height(x - q, y)) - lift(height(x + q, y))) / (2 * q);
    const ny = (lift(height(x, y - q)) - lift(height(x, y + q))) / (2 * q);
    const len = Math.hypot(nx, ny, 1);
    const [ux, uy, uz] = [nx / len, ny / len, 1 / len];
    const wave = s.n.noise(x / 210 + ux * 1.7, y / 210 + uy * 1.7) * 0.16;
    shade(o, env, Math.max(0.03, Math.min(0.99, 0.5 - uy * 0.46 + ux * 0.13 + wave)));
    const rim = (1 - uz) ** 2.4;
    const spec = Math.max(0, ux * -0.45 + uy * -0.62 + uz * 0.64) ** 42;
    for (let c = 0; c < 3; c++) o[c] = o[c] * (1 - rim * 0.35) + C[c] * rim * 0.45 + 235 * spec;
    o[3] = clear ? 255 : 255 * smooth(1, 1.035, h);
  });
}
const poured = (name, pale) => (s) => {
  const [deep, dark, mid, hot, light] = s.c;
  const { W, H } = s;
  const { y: cy, room } = free(s);
  const cx = W / 2;
  const R = Math.min(room * 0.98, 410);
  const back = ramp(pale ? [[0, mixHex(light, mid, 0.5)], [0.5, mixHex(light, hot, 0.2)], [1, mixHex(light, '#ffffff', 0.5)]] : [[0, mixHex(hot, deep, 0.75)], [0.5, mixHex(hot, dark, 0.3)], [1, mixHex(hot, light, 0.25)]]);
  s.layer({ z: 0.03 }, (g) => g.drawImage(field(W, H, 380, (x, y, o) => shade(o, back, 0.2 + (y / H) * 0.65 + s.n.fbm(x / 420, y / 420, 3) * 0.25)), 0, 0, W, H));
  const env = ramp(skies(s.c)[Math.floor(s.r() * 3)]);
  const shape = metal(s, FLOWS[name](s, cx, cy, R), { env, tall: 180 });
  s.layer({ z: 0.2, pulse: 0.5, breathe: 1 }, (g) => { g.save(); g.shadowColor = rgba(deep, 0.75); g.shadowBlur = 40 * s.k; g.shadowOffsetY = 34 * s.k; g.drawImage(shape, 0, 0, W, H); g.restore(); });
};
/** The whole picture is metal: a sea seen from above whose waves are the bars. */
function sea(s) {
  const { W, H } = s;
  const wide = 210 + (1 - s.t.bpm / 220) * 150;
  const loud = calm(s.t.energy, 10);
  const turn = s.r() * Math.PI;
  const [c, n] = [Math.cos(turn), Math.sin(turn)];
  const height = (x, y) => {
    const [u, v] = [x * c + y * n, y * c - x * n];
    const at = Math.min(8.999, Math.max(0, (y / H) * 9));
    const i = Math.floor(at);
    const f = smooth(0, 1, at - i);
    const e = (loud[i] * (1 - f) + loud[i + 1] * f) / 100;
    const w = s.n.fbm(u / wide, v / (wide * 1.6), 2);
    return 3 + Math.sin((v / wide) * 3 + w * 4.2) * (0.5 + e * 0.7) + w * 0.9;
  };
  const shape = metal(s, height, { env: ramp(skies(s.c)[Math.floor(s.r() * 3)]), tall: 330, clear: true });
  s.layer({ z: 0.1, breathe: 1, drift: 0.3 }, (g) => { g.drawImage(shape, 0, 0, W, H); if (!s.text) return; const up = s.text.y + s.text.h / 2 < H / 2; const ink = mixHex(s.c[0], '#000000', 0.3); g.fillStyle = sweep(g, up ? [0, H * 0.62, 0, 0] : [0, H * 0.38, 0, H], [[0, rgba(ink, 0)], [0.5, rgba(ink, 0.72)], [1, rgba(ink, 0.95)]]); g.fillRect(0, 0, W, H); });
}
/** The thing the song names, cast in metal. */
function cast(s) {
  const [deep, dark, mid, hot, light] = s.c;
  const { W, H } = s;
  const { y: cy, room } = free(s);
  const id = subject(s);
  const size = Math.min(room * 1.9, 760);
  s.layer({ z: 0.03 }, (g) => { g.fillStyle = sweep(g, [0, 0, 0, H], [[0, dark], [0.55, mixHex(mid, dark, 0.35)], [1, deep]]); g.fillRect(0, 0, W, H); });
  s.layer({ z: 0.06, pulse: 0.8, blend: 'screen' }, (g) => { for (let i = 0; i < 22; i++) { const e = level(s.t.energy, i / 21); g.strokeStyle = rgba(hot, 0.12 + e * 0.5); g.lineWidth = 1 + e * 4; g.beginPath(); g.arc(W / 2, cy, size * 0.3 + i * 25, 0, TAU); g.stroke(); } });
  const art = modelled((px, inks) => plate(id, px, inks), Math.round(size * s.k * 1.1), { material: 'cromo', inks: { b: light, d: mid, l: '#ffffff', a: hot }, colors: { deep, mid, hot, light }, noise: s.n });
  s.layer({ z: 0.2, breathe: 1, pulse: 0.4 }, (g) => { g.save(); g.shadowColor = rgba(deep, 0.85); g.shadowBlur = 44 * s.k; g.shadowOffsetY = 26 * s.k; g.drawImage(art, W / 2 - size / 2, cy - size / 2, size, size); g.restore(); });
}

// ---------- the instrument that leads ----------

/** Printed on paper over a flat disc, like a jazz sleeve of cut card. */
function disc(s) {
  const { W, H } = s;
  const [deep, , mid, hot, light] = s.c;
  const right = s.r() < 0.5;
  s.layer({ z: 0.02 }, (g) => g.drawImage(paper(W, H, s.n, mixHex(light, mid, 0.08), 1.2, 900), 0, 0, W, H));
  const { y: cy } = free(s, 0.42);
  const [dx, R] = [W * (right ? 0.64 : 0.36), 330];
  s.layer({ z: 0.08, pulse: 0.5 }, (g) => { g.fillStyle = hot; g.beginPath(); g.arc(dx, cy, R, 0, TAU); g.fill(); });
  // The bars of the song stand beside it as a comb of cut card.
  s.layer({ z: 0.1 }, (g) => { g.fillStyle = mid; const n = 24; for (let i = 0; i < n; i++) { const e = level(s.t.energy, i / (n - 1)); const w = 40 + e * 250; const y = cy - 330 + i * 27.5; g.fillRect(right ? 0 : W - w, y, w, 13); } });
  const f = s.art.figure;
  if (!f) return;
  const wide = f.ratio > 1.05;
  const h = wide ? Math.min(560, (W * 0.8) / f.ratio) : 820;
  const w = h * f.ratio;
  s.layer({ z: 0.3, sway: 0.3, about: [dx / W, 0.9] }, (g) => { g.translate(dx, cy); g.rotate((right ? 1 : -1) * (wide ? 0.08 : 0.22)); const c = inkFigure(f, w, h, deep, light); g.shadowColor = rgba(deep, 0.35); g.shadowBlur = 6 * s.k; g.shadowOffsetX = 12 * s.k; g.shadowOffsetY = 12 * s.k; g.drawImage(c, -w / 2, -h / 2, w, h); });
}
/** Three shadows of the same instrument, out of step like an echo. */
function echo(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  s.layer({ z: 0.02 }, (g) => { g.fillStyle = sweep(g, [0, 0, W, H], [[0, mixHex(deep, '#000000', 0.2)], [1, dark]]); g.fillRect(0, 0, W, H); });
  const f = s.art.figure;
  if (!f) return;
  const wide = f.ratio > 1.05;
  const h = wide ? Math.min(520, (W * 0.74) / f.ratio) : 840;
  const w = h * f.ratio;
  const { y: cy } = free(s, 0.44);
  const n = 5;
  for (let i = n - 1; i >= 0; i--) {
    const e = level(s.t.energy, i / n);
    const off = i * (54 + e * 46) * (s.seed % 2 ? 1 : -1);
    s.layer({ z: 0.3 - i * 0.05, sway: 0.2 + i * 0.12, about: [0.5, 0.9] }, (g) => {
      g.translate(W / 2 - (n - 1) * 24 * (s.seed % 2 ? 1 : -1) + off, cy); g.rotate((wide ? 0.04 : 0.1) * (s.seed % 2 ? 1 : -1) * (1 + i * 0.35));
      if (i) { g.globalAlpha = 0.95 - i * 0.12; g.drawImage(silhouette(f, w, h, [hot, mid, mixHex(hot, mid, 0.5), mixHex(mid, dark, 0.4)][i - 1]), -w / 2, -h / 2, w, h); } else g.drawImage(inkFigure(f, w, h, deep, light), -w / 2, -h / 2, w, h);
    });
  }
  s.layer({ z: 0.35 }, (g) => { g.fillStyle = sweep(g, [0, H * 0.64, 0, H], [[0, rgba(deep, 0)], [0.7, rgba(deep, 0.88)], [1, deep]]); g.fillRect(0, H * 0.62, W, H * 0.4); });
}
/** So close that it stops being an instrument: strings, wood and light. */
function closeUp(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  s.layer({ z: 0.02 }, (g) => { g.fillStyle = sweep(g, [0, 0, W, H], [[0, hot], [0.6, mid], [1, dark]]); g.fillRect(0, 0, W, H); });
  // A fan of light behind: one beam for each part of the song.
  s.layer({ z: 0.06, pulse: 0.8, blend: 'screen' }, (g) => { const n = 26; for (let i = 0; i < n; i++) { const e = level(s.t.energy, i / n); const a = (i / n) * TAU; g.fillStyle = rgba(light, 0.06 + e * 0.32); g.beginPath(); g.moveTo(W * 0.62, H * 0.36); g.lineTo(W * 0.62 + Math.cos(a) * 1500, H * 0.36 + Math.sin(a) * 1500); g.lineTo(W * 0.62 + Math.cos(a + 0.11) * 1500, H * 0.36 + Math.sin(a + 0.11) * 1500); g.fill(); } });
  const f = s.art.figure;
  if (!f) return;
  const wide = f.ratio > 1.05;
  const w = wide ? W * 1.45 : W * 0.78;
  const h = w / f.ratio;
  const side = s.seed % 2 ? 1 : -1;
  const art = inkFigure(f, Math.min(w, 1100), Math.min(w, 1100) / f.ratio, mixHex(deep, '#000000', 0.2), mixHex(light, hot, 0.15));
  s.layer({ z: 0.3, sway: 0.2, about: [0.5, 0.6] }, (g) => { g.translate(W * (0.5 + side * 0.1), H * 0.52); g.rotate(side * (wide ? -0.16 : 0.36)); g.shadowColor = rgba(deep, 0.6); g.shadowBlur = 50 * s.k; g.drawImage(art, -w / 2, -h * (wide ? 0.5 : 0.68), w, h); });
  s.layer({ z: 0.35 }, (g) => { if (!s.text) return; const up = s.text.y + s.text.h / 2 < H / 2; g.fillStyle = sweep(g, up ? [0, H * 0.5, 0, 0] : [0, H * 0.5, 0, H], [[0, rgba(deep, 0)], [0.65, rgba(deep, 0.86)], [1, deep]]); g.fillRect(0, up ? 0 : H * 0.5, W, H * 0.5); });
}

// ---------- cut paper ----------

/** A round picture with the instrument stepping out of it. */
function porthole(s) {
  const { W, H } = s;
  const [deep, , mid, hot, light] = s.c;
  const side = s.seed % 2 ? 1 : -1;
  s.layer({ z: 0.02 }, (g) => { g.drawImage(paper(W, H, s.n, hot, 1.4, 900), 0, 0, W, H); });
  const { y: cy, room } = free(s, 0.42);
  const R = Math.min(room * 0.86, 340);
  const cx = W / 2 - side * W * 0.06;
  const round = (r, rough, seed) => Array.from({ length: 150 }, (_, i) => { const a = (i / 150) * TAU; const q = r + s.n.fbm(seed + Math.cos(a) * 3, seed + Math.sin(a) * 3, 4) * rough * 2; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; });
  s.layer({ z: 0.2, sway: -0.15 }, (g, k) => {
    sheet(g, k, round(R + 22, 7, 5), light);
    const path = sheet(g, k, round(R, 5, 9), mixHex(light, mid, 0.2), 0);
    g.save(); path(); g.clip(); g.globalCompositeOperation = 'multiply';
    if (s.art.scene) { const tone = tones(s.art.scene, 260); halftone(g, tone, cx - R - 20, cy - R - 20, R * 2 + 40, R * 2 + 40, { ink: mixHex(mid, hot, 0.3), cell: 7, angle: 1.05, gain: 0.7 }); halftone(g, tone, cx - R - 24, cy - R - 24, R * 2 + 48, R * 2 + 48, { ink: deep, cell: 5.8, angle: 0.38 }); }
    g.restore();
  });
  figure(s, cx + side * R * 0.72, cy + 10, Math.min(room * 1.75, 660), side * 0.18);
}
/** The instrument cut out with scissors, dots of ink over a white edge. */
function figure(s, cx, cy, tall, turn) {
  const f = s.art.figure;
  if (!f) return;
  const wide = f.ratio > 1.05;
  const h = wide ? Math.min(tall * 0.62, 460 / f.ratio) : tall;
  const w = h * f.ratio;
  s.layer({ z: 0.4, sway: 0.3, about: [cx / s.W, 0.9] }, (g, k) => {
    g.translate(cx, cy); g.rotate(turn);
    const white = silhouette(f, w, h, s.c[4]);
    g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 20 * k; g.shadowOffsetY = 8 * k;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.drawImage(white, -w / 2 + Math.cos(a) * 8, -h / 2 + Math.sin(a) * 8, w, h); if (i === 0) g.shadowColor = 'transparent'; }
    g.restore();
    halftone(g, tones(f.canvas, 220), -w / 2, -h / 2, w, h, { ink: s.c[0], cell: 4.6, angle: 0.5, gain: 1.05 });
  });
}
/** One picture cut in strips that slip as the song moves. */
function strips(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  s.layer({ z: 0.02 }, (g) => g.drawImage(paper(W, H, s.n, mixHex(light, '#ffffff', 0.3), 1.1, 900), 0, 0, W, H));
  const { y: cy, room } = free(s, 0.42);
  const n = 7 + Math.floor(s.r() * 3);
  const loud = calm(s.t.energy, n);
  const [x0, wide, tall] = [W * 0.08, (W * 0.84) / n, Math.min(room * 1.5, 620)];
  const tone = s.art.scene && tones(s.art.scene, 280);
  const print = canvasOf(W * 1.6, tall * 1.6);
  const p = print.getContext('2d');
  p.scale(1.6, 1.6); p.fillStyle = mixHex(light, hot, 0.2); p.fillRect(0, 0, W, tall); p.globalCompositeOperation = 'multiply';
  if (tone) { halftone(p, tone, 6, 4, W, tall, { ink: hot, cell: 7, angle: 1.05, gain: 0.8 }); halftone(p, tone, 0, 0, W, tall, { ink: mixHex(deep, dark, 0.3), cell: 5.6, angle: 0.38 }); }
  for (let i = 0; i < n; i++) s.layer({ z: 0.16 + (i % 3) * 0.05, sway: (i % 2 ? 1 : -1) * 0.12 }, (g, k) => {
    const slip = (loud[i] / 100 - 0.5) * room * 0.5 * (i % 2 ? 1 : -1);
    const [x, y] = [x0 + i * wide, cy - tall / 2 + slip];
    const path = sheet(g, k, [[x + 3, y], [x + wide - 3, y + 4], [x + wide - 5, y + tall], [x + 2, y + tall - 5]], light);
    g.save(); path(); g.clip(); g.drawImage(print, 0, y, W, tall); if (i === Math.floor(n / 2)) { g.globalCompositeOperation = 'multiply'; g.fillStyle = mid; g.globalAlpha = 0.6; g.fillRect(x, y, wide, tall); } g.restore();
  });
}
/** Shapes cut by hand: the thing of the song, its shadow in another paper and the wave as confetti. */
function scissors(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  const id = subject(s);
  const { y: cy, room } = free(s);
  s.layer({ z: 0.02 }, (g) => g.drawImage(paper(W, H, s.n, dark, 1.6, 900), 0, 0, W, H));
  const blocks = calm(s.t.energy, 5);
  s.layer({ z: 0.08, sway: 0.1 }, (g, k) => { for (let i = 0; i < 5; i++) { const w = W * (0.2 + s.r() * 0.2); const h = 140 + blocks[i] * 4.2; const x = -30 + i * W * 0.2; const y = H - h + 40; sheet(g, k, [[x, y + s.r() * 40], [x + w, y + s.r() * 70 - 30], [x + w + 20, H + 40], [x - 20, H + 40]], [mid, hot, mixHex(mid, light, 0.4), mixHex(dark, deep, 0.5), mixHex(hot, light, 0.35)][i], 0.8); } });
  const size = Math.min(room * 1.95, 800);
  for (const [i, color] of [[0, deep], [1, light]]) s.layer({ z: 0.2 + i * 0.1, sway: 0.2 + i * 0.12 }, (g, k) => { g.translate(W / 2 + (i ? 0 : 34), cy + (i ? 0 : 26)); g.rotate(i ? -0.05 : 0.04); g.shadowColor = 'rgba(0,0,0,0.42)'; g.shadowBlur = 16 * k; g.shadowOffsetY = 7 * k; g.drawImage(plate(id, Math.round(size * s.k), i ? { b: light, d: dark, l: hot, a: hot } : { b: color, d: color, l: color, a: color }), -size / 2, -size / 2, size, size); });
  s.layer({ z: 0.4, drift: 0.5 }, (g) => { for (const [at, tall, long] of s.t.tune.slice(0, 40)) { g.save(); g.translate(40 + (at / 1000) * (W - 80), 60 + (1 - tall / 100) * (H - 120)); g.rotate(at); g.fillStyle = [hot, light, mid][at % 3]; g.fillRect(-7, -4, 10 + Math.min(20, long * 2), 8); g.restore(); } });
}
/** Three small prints on a dark table, each from a part of the picture. */
function prints(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  s.layer({ z: 0.02 }, (g) => { g.drawImage(paper(W, H, s.n, mixHex(deep, dark, 0.5), 2, 900), 0, 0, W, H); glow(g, W * 0.4, H * 0.3, 720, mid, 0.28); });
  const { y: cy, room } = free(s, 0.42);
  const tone = s.art.scene && tones(s.art.scene, 260);
  const u = Math.min(1, room / 420);
  const spots = [[-0.23, 0.1, 330, 390, -0.16, 0.1], [0.21, -0.12, 360, 300, 0.11, 0.9], [0.13, 0.27, 270, 320, -0.05, 0.5]];
  spots.forEach(([dx, dy, w0, h0, turn, look], i) => s.layer({ z: 0.16 + i * 0.07, sway: (i - 1) * 0.16 }, (g, k) => {
    const [w, h] = [w0 * u, h0 * u];
    g.translate(W / 2 + dx * W, cy + dy * room * 1.6); g.rotate(turn + (s.seed % 7 - 3) * 0.012);
    sheet(g, k, [[-w / 2 - 14, -h / 2 - 14], [w / 2 + 14, -h / 2 - 14], [w / 2 + 14, h / 2 + 44], [-w / 2 - 14, h / 2 + 44]], light);
    g.save(); g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.clip(); g.fillStyle = [mixHex(light, hot, 0.45), mixHex(light, mid, 0.35), hot][i]; g.fillRect(-w / 2, -h / 2, w, h); g.globalCompositeOperation = 'multiply';
    if (tone) halftone(g, tone, -w / 2 - 10, -h / 2 - 10, w + 20, h + 20, { ink: deep, cell: 4.8, angle: 0.4 + i * 0.3, fitTo: look });
    g.restore();
    // The wave of that part, written by hand under the print.
    g.strokeStyle = deep; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); for (let q = 0; q < 30; q++) { const e = level(s.t.energy, (i + q / 30) / 3) * 12; const x = -w / 2 + 8 + (q / 29) * (w - 16); g.moveTo(x, h / 2 + 22 - e); g.lineTo(x, h / 2 + 22 + e); } g.stroke();
  }));
  figure(s, W * (s.seed % 2 ? 0.86 : 0.14), cy + room * 0.1, Math.min(room * 1.5, 560), s.seed % 2 ? 0.12 : -0.12);
}

// ---------- thread ----------

/** Other cloths for the loom, thread by thread: stripes that stand up, a rug with its borders, the thing of the song and big stepped diamonds. */
export function rug(s, grid, { cols, rows, inks, motifs }) {
  const far = (i) => Math.abs(luminance(rgbOf(inks[i])) - luminance(rgbOf(inks[0])));
  const bright = [4, 5, 3, 2, 6].sort((a, b) => far(b) - far(a));
  const start = Math.floor(s.r() * motifs.length);
  const put = (r, c, v) => { if (r >= 0 && c >= 0 && r < rows && c < cols) grid[r][c] = v; };
  if (s.take === 1) {
    for (let c = 0, band = 0; c < cols; band++) {
      const e = level(s.t.energy, c / cols);
      const w = band % 2 ? 2 + Math.floor(s.r() * 5) : Math.round(9 + e * 16) | 1;
      const ground = band % 2 ? bright[Math.floor(s.r() * 4)] : band % 4 ? 1 : 0;
      const [a, b] = [bright[Math.floor(s.r() * 3)], bright[Math.floor(s.r() * 4)]];
      const m = motifs[(start + (band >> 1)) % motifs.length];
      for (let q = 0; q < w && c + q < cols; q++) for (let r = 0; r < rows; r++) { const v = band % 2 ? 0 : m(r, q, w, band >> 1); put(r, c + q, v ? (v === 1 ? a : b) : ground); }
      c += w;
    }
  } else if (s.take === 2) {
    const steps = calm(s.t.energy, 12);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const edge = Math.min(r, c, rows - 1 - r, cols - 1 - c);
      const d = Math.max(Math.abs(r - rows / 2) / rows, Math.abs(c - cols / 2) / cols) * 2;
      const diamond = Math.abs(Math.floor((r - rows / 2) / 3)) + Math.abs(Math.floor((c - cols / 2) / 3));
      let v;
      if (edge < 2) v = bright[0];
      else if (edge < 11) { const along = edge === r || edge === rows - 1 - r ? c : r; const q = motifs[(start + 1) % motifs.length](along, edge - 2, 9, 0); v = q ? bright[q - 1] : 1; }
      else if (edge < 13) v = bright[1];
      else if (diamond < 13) v = [0, bright[0], 1, bright[1], bright[2]][Math.floor(diamond / 1.6 + steps[Math.min(11, diamond)] / 50) % 5];
      else v = (r + c) % 14 === 0 || (r - c + 1400) % 14 === 0 ? bright[2] : d > 0.7 ? 1 : 0;
      put(r, c, v);
    }
  } else if (s.take === 3) {
    const e = calm(s.t.energy, 16);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const band = r < 7 || r >= rows - 7; const m = motifs[start](c, r < 7 ? r : r - rows + 7, 7, 1); put(r, c, band ? (m ? bright[m - 1] : 1) : c % 12 === 6 && r % 12 === 6 && e[Math.floor((c / cols) * 16)] > 25 ? bright[2] : 0); }
    const { y, room } = free(s);
    const n = Math.round((Math.min(room * 1.9, 820) / s.H) * rows);
    const c = plate(subject(s), n, { b: '#ff0000', d: '#00ff00', l: '#0000ff', a: '#ffff00' });
    const px = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data;
    const [top, left] = [Math.round((y / s.H) * rows - c.height / 2), Math.round(cols / 2 - c.width / 2)];
    for (let r = 0; r < c.height; r++) for (let q = 0; q < c.width; q++) { const i = (r * c.width + q) * 4; if (px[i + 3] < 130) continue; const [R, G, B] = [px[i], px[i + 1], px[i + 2]]; put(top + r, left + q, R > 128 ? (G > 128 ? bright[2] : bright[0]) : G > B ? 1 : bright[1]); }
  } else {
    const wide = 26 + Math.floor(s.r() * 3) * 6;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const [a, b] = [Math.abs((((c % wide) + wide) % wide) - wide / 2), Math.abs((r % wide) - wide / 2)];
      const d = Math.floor((Math.floor(a / 2) + Math.floor(b / 2)) / 2);
      const cell = Math.floor(c / wide) + Math.floor(r / wide);
      const loud = level(s.t.energy, (r / rows + c / cols) / 2);
      put(r, c, d < 1 + loud * 3 ? bright[cell % 3] : d < 3 + loud * 3 ? 0 : d % 2 ? bright[(cell + 1) % 4] : 1);
    }
  }
}

export const IRON = [crown, blade, roots];
export const METAL = [poured('anillo', true), sea, poured('astro', false), cast, poured('gotas', true)];
export const LEADERS = [disc, echo, closeUp];
export const PAPERS = [porthole, strips, scissors, prints];
