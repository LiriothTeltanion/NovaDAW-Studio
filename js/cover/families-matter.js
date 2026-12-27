// Compositions of materials: iron, chrome, cut paper, ink, thread, gold, glass, print and collage.
import { blurred, calm, canvasOf, curve, field, glow, sweep, lerp, level, mixHex, paper, ramp, rgba, roomFor, shade, smooth, TAU, tones } from './paint.js';
import { luminance, rgbOf } from './palette.js';

// ---------- 7. sigil ----------

function sigil(s) {
  const [deep, dark, mid, hot, bone] = s.c;
  const { W, H } = s;
  const cx = W / 2;
  const { cy, k: fit } = roomFor(s, 440, H > W * 1.2 ? 0.4 : 0.45, 0.58);
  const stone = ramp([[0, mixHex(deep, '#000000', 0.6)], [0.55, deep], [1, mixHex(dark, mid, 0.35)]]);
  s.layer({ z: 0.03 }, (g) => g.drawImage(field(W, H, 760, (x, y, o) => {
    const a = s.n.ridge(x / 210, y / 210, 5);
    const b = s.n.ridge(x / 210 + 0.012, y / 210 + 0.012, 5);
    const d = Math.hypot(x - cx, y - cy) / 720;
    shade(o, stone, 0.62 + (b - a) * 5.5 + s.n.fbm(x / 60, y / 60, 3) * 0.2 - d * 0.52);
  }), 0, 0, W, H));
  s.layer({ z: 0.06, pulse: 0.7, blend: 'screen' }, (g) => { glow(g, cx, cy, 480, hot, 0.42); glow(g, cx, cy, 200, hot, 0.5); });
  // One arm, repeated: its thorns are the bars of the song.
  const folds = [6, 8, 5, 7][Math.floor(s.r() * 4)];
  const thorns = 9;
  const R = 400;
  const P = Math.round(Math.min(3200, Math.max(700, 1000 * s.k)));
  const plate = canvasOf(P, P);
  const p = plate.getContext('2d');
  p.translate(P / 2, P / 2); p.scale(P / 1000, P / 1000);
  p.fillStyle = p.strokeStyle = bone;
  const arm = () => {
    p.beginPath();
    p.moveTo(-9, 40); p.quadraticCurveTo(-13, R * 0.45, 0, R); p.quadraticCurveTo(13, R * 0.45, 9, 40); p.closePath(); p.fill();
    for (let i = 0; i < thorns; i++) {
      const t = i / thorns;
      const e = level(s.t.energy, t);
      const y = 66 + t * (R - 105);
      const len = (30 + e * 128) * (1 - t * 0.62) * (i % 2 ? 0.5 : 1);
      const w = 13 * (1 - t * 0.5);
      p.beginPath(); p.moveTo(2, y - w); p.bezierCurveTo(len * 0.4, y - w * 1.1, len * 0.86, y + len * 0.02, len, y + len * 0.72); p.bezierCurveTo(len * 0.7, y + len * 0.28, len * 0.36, y + w * 0.9, 2, y + w * 1.5); p.closePath(); p.fill();
    }
  };
  for (let f = 0; f < folds; f++) for (const side of [1, -1]) { p.save(); p.rotate((f / folds) * TAU + Math.PI); p.scale(side, 1); arm(); p.restore(); }
  for (let f = 0; f < folds; f++) {
    p.save(); p.rotate(((f + 0.5) / folds) * TAU + Math.PI);
    const len = 190 + level(s.t.low, f / folds) * 110;
    p.beginPath(); p.moveTo(-5, 92); p.quadraticCurveTo(-15, 150, 0, len); p.quadraticCurveTo(15, 150, 5, 92); p.closePath(); p.fill();
    p.beginPath(); p.arc(0, len + 15, 4.2, 0, TAU); p.fill();
    p.restore();
  }
  // Broken ring with one mark per slice of time, like the crown of an old clock.
  for (const [r, w] of [[86, 3], [97, 1.2], [262, 2.4], [274, 1]]) { p.lineWidth = w; p.beginPath(); p.arc(0, 0, r, 0, TAU); p.stroke(); }
  for (let i = 0; i < 128; i++) {
    const a = (i / 128) * TAU - Math.PI / 2;
    const e = level(s.t.high, i / 128);
    p.lineWidth = i % 8 ? 1 : 2.6;
    p.beginPath(); p.moveTo(Math.cos(a) * 278, Math.sin(a) * 278); p.lineTo(Math.cos(a) * (284 + e * 34), Math.sin(a) * (284 + e * 34)); p.stroke();
  }
  p.globalCompositeOperation = 'destination-out';
  p.beginPath(); p.arc(0, 0, 40, 0, TAU); p.fill();
  // Wear: the metal lost some of its skin.
  p.setTransform(1, 0, 0, 1, 0, 0);
  p.drawImage(field(1000, 1000, 1000, (x, y, o) => { const k = s.n.fbm(x / 34, y / 34, 4) + s.n.noise(x / 5, y / 5) * 0.22; o[3] = 235 * smooth(0.13, 0.33, k); }), 0, 0, P, P);
  p.globalCompositeOperation = 'source-atop';
  p.globalAlpha = 0.55;
  p.drawImage(field(1000, 1000, 500, (x, y, o) => { const l = 1 - Math.max(0, (x + y) / 2000); const c = rgbOf(l > 0.5 ? '#ffffff' : dark); o[0] = c[0]; o[1] = c[1]; o[2] = c[2]; o[3] = 255 * Math.abs(l - 0.5) * 1.6; }), 0, 0, P, P);
  s.layer({ z: 0.16, spin: -0.012, about: [cx / W, cy / H], pulse: 0.5 }, (g) => {
    const flat = canvasOf(1000, 1000);
    const f = flat.getContext('2d');
    f.drawImage(plate, 0, 0, 1000, 1000); f.globalCompositeOperation = 'source-in'; f.fillStyle = '#000'; f.fillRect(0, 0, 1000, 1000);
    g.globalAlpha = 0.85; g.drawImage(blurred(flat, 6), cx - 492 * fit, cy - 486 * fit, 1000 * fit, 1000 * fit);
    g.globalAlpha = 1; g.drawImage(plate, cx - 500 * fit, cy - 500 * fit, 1000 * fit, 1000 * fit);
  });
  s.layer({ z: 0.2, pulse: 1, blend: 'screen' }, (g) => { glow(g, cx, cy, 120, hot, 0.9); glow(g, cx, cy, 30, '#ffffff', 0.9); });
  s.layer({ z: 0.4, embers: true, blend: 'screen' }, (g) => { for (let i = 0; i < 150; i++) { const [x, y, r] = [s.r() * W, s.r() * H, 1 + s.r() ** 4 * 5]; glow(g, x, y, r * 4, hot, 0.5 * s.r()); g.fillStyle = rgba(bone, 0.6 * s.r()); g.beginPath(); g.arc(x, y, r * 0.45, 0, TAU); g.fill(); } });
}

// ---------- 8. liquid chrome ----------

function chrome(s) {
  const [deep, dark, mid, hot, light] = s.c;
  const { W, H } = s;
  const cx = W / 2;
  const { cy } = roomFor(s, 300, H > W * 1.2 ? 0.42 : 0.47, 0.8);
  const bg = ramp([[0, mixHex(deep, '#000000', 0.45)], [0.6, dark], [1, mixHex(mid, dark, 0.35)]]);
  s.layer({ z: 0.03 }, (g) => g.drawImage(field(W, H, 380, (x, y, o) => shade(o, bg, 0.95 - Math.hypot(x - cx, y - cy) / 760 + s.n.fbm(x / 420, y / 420, 3) * 0.2)), 0, 0, W, H));
  s.layer({ z: 0.05, pulse: 0.6, blend: 'screen' }, (g) => glow(g, cx, cy, 560, mid, 0.5));
  // A drop whose outline is the song, bent around itself.
  const lobes = 11;
  const loud = calm(s.t.energy, lobes);
  const balls = Array.from({ length: lobes }, (_, i) => { const a = (i / lobes) * TAU - Math.PI / 2 + s.r() * 0.3; const d = 135 + (loud[i] / 100) * 135 * (0.55 + s.r() * 0.6); return [cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.95, 34 + (loud[i] / 100) * 44 + s.r() * 26]; });
  const height = (x, y) => {
    const wx = x + s.n.noise(x / 210, y / 210) * 58;
    const wy = y + s.n.noise(x / 210 + 40, y / 210) * 58;
    let sum = 118 ** 2 / ((wx - cx) ** 2 + (wy - cy) ** 2 + 900);
    for (const [bx, by, r] of balls) sum += (r * r) / ((wx - bx) ** 2 + (wy - by) ** 2 + 500);
    return sum;
  };
  const env = ramp([[0, mixHex(deep, '#000000', 0.7)], [0.2, dark], [0.32, light], [0.4, '#ffffff'], [0.47, mixHex(mid, light, 0.4)], [0.56, deep], [0.7, mid], [0.8, hot], [0.9, light], [1, '#ffffff']]);
  s.layer({ z: 0.2, pulse: 0.5, breathe: 1 }, (g) => {
    const res = s.res(950);
    const shape = field(W, H, res, (x, y, o) => {
      const h = height(x, y);
      if (h < 1) { o[3] = 0; return; }
      const q = 1.2;
      const lift = (v) => Math.sqrt(Math.max(0, 1 - 1 / Math.max(1, v))) * 210;
      const nx = (lift(height(x - q, y)) - lift(height(x + q, y))) / (2 * q);
      const ny = (lift(height(x, y - q)) - lift(height(x, y + q))) / (2 * q);
      const len = Math.hypot(nx, ny, 1);
      const [ux, uy, uz] = [nx / len, ny / len, 1 / len];
      const wave = s.n.noise(x / 210 + ux * 1.7, y / 210 + uy * 1.7) * 0.16;
      shade(o, env, Math.max(0.03, Math.min(0.99, 0.5 - uy * 0.46 + ux * 0.13 + wave)));
      const rim = (1 - uz) ** 2.4;
      const C = s.rgb[3];
      for (let c = 0; c < 3; c++) o[c] = o[c] * (1 - rim * 0.35) + C[c] * rim * 0.55;
      const spec = Math.max(0, ux * -0.45 + uy * -0.62 + uz * 0.64) ** 42;
      for (let c = 0; c < 3; c++) o[c] += 235 * spec;
      o[3] = 255 * smooth(1, 1.035, h);
    });
    const dim = canvasOf(shape.width / 2, shape.height / 2);
    const d = dim.getContext('2d');
    d.drawImage(shape, 0, 0, dim.width, dim.height); d.globalCompositeOperation = 'source-in'; d.fillStyle = '#000'; d.fillRect(0, 0, dim.width, dim.height);
    g.globalAlpha = 0.7; g.drawImage(blurred(dim, 34), 0, 46, W, H);
    g.globalAlpha = 1; g.drawImage(shape, 0, 0, W, H);
    g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.32; g.drawImage(blurred(shape, 26), 0, 0, W, H);
  });
  s.layer({ z: 0.4, drift: 0.6 }, (g) => {
    for (const [at, tall, len] of s.t.tune.slice(0, 26)) {
      const a = (at / 1000) * TAU - Math.PI / 2;
      const d = 385 + tall * 0.9;
      const [x, y, r] = [cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.98, 4 + Math.min(16, len * 1.1)];
      const k = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r);
      k.addColorStop(0, '#ffffff'); k.addColorStop(0.25, light); k.addColorStop(0.55, mid); k.addColorStop(0.8, deep); k.addColorStop(1, hot);
      g.fillStyle = k; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    }
  });
}

// ---------- 9. cut paper ----------

function papercut(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  const layers = Math.max(6, Math.min(9, (s.t.sections.length || 7)));
  const order = [light, mixHex(light, hot, 0.55), hot, mixHex(hot, deep, 0.24), mid, mixHex(mid, deep, 0.28), dark, mixHex(dark, deep, 0.5), deep];
  const soft = calm(s.t.energy, 8);
  soft.push(soft[0]);
  const [cx, cy] = [W * (0.44 + s.r() * 0.12), H * (0.44 + s.r() * 0.1)];
  const weave = paper(W, H, s.n, '#808080', 1.6, 800);
  // From the deepest sheet to the nearest: each one leaves a hole with the shape of its stretch of the song.
  s.layer({ z: 0.03 }, (g) => {
    g.fillStyle = sweep(g, [0, cy - 200, 0, cy + 260], [[0, order[0]], [1, mixHex(order[0], hot, 0.22)]]); g.fillRect(0, 0, W, H);
    const R = 74;
    g.fillStyle = hot; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
  });
  for (let i = 1; i <= layers; i++) {
    const near = i / layers;
    const color = order[Math.min(8, Math.round((i / layers) * 8))];
    const pts = Array.from({ length: 72 }, (_, k) => {
      const a = (k / 72) * TAU;
      const e = level(soft, (k / 72 + i * 0.11) % 1);
      const grow = 105 + near ** 1.12 * 470;
      const r = grow * (0.8 + e * 0.26 + s.n.noise(Math.cos(a) * 1.15 + i * 3.1, Math.sin(a) * 1.15) * 0.36);
      return [cx + Math.cos(a) * r * (W >= H ? Math.min(1.5, W / 1000) : 1), cy + Math.sin(a) * r * (H > W ? Math.min(1.45, H / 1000) : 1)];
    });
    s.layer({ z: 0.08 + near * 0.5, sway: (i % 2 ? 1 : -1) * 0.25, about: [cx / W, cy / H] }, (g, k) => {
      const hole = () => { g.beginPath(); g.rect(-80, -80, W + 160, H + 160); curve(g, pts, true); };
      g.save();
      g.shadowColor = rgba(mixHex(deep, '#000000', 0.5), 0.62); g.shadowBlur = 34 * k; g.shadowOffsetY = 13 * k; g.shadowOffsetX = 5 * k;
      g.fillStyle = color; hole(); g.fill('evenodd');
      g.restore();
      g.save(); hole(); g.clip('evenodd');
      g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.85; g.drawImage(weave, 0, 0, W, H);
      g.restore();
      g.beginPath(); curve(g, pts, true); g.strokeStyle = rgba('#ffffff', 0.34); g.lineWidth = 1.5; g.stroke();
    });
  }
}

// ---------- 10. botanical ----------

function botanical(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  s.layer({ z: 0.02 }, (g) => { g.drawImage(paper(W, H, s.n, light, 1.1, 900), 0, 0, W, H); glow(g, W / 2, H / 2, Math.max(W, H) * 0.75, mixHex(light, mid, 0.6), 0.34, { blend: 'multiply' }); });
  const [cx, cy] = [W * 0.5, H * 0.38];
  s.layer({ z: 0.06, pulse: 0.4, blend: 'multiply' }, (g) => {
    g.fillStyle = hot;
    g.globalAlpha = 0.92;
    g.beginPath(); g.arc(cx + 46, cy - 40, 236, 0, TAU); g.fill();
  });
  s.layer({ z: 0.06 }, (g) => {
    // Dry brush on the printed disc.
    g.save(); g.beginPath(); g.arc(cx + 46, cy - 40, 238, 0, TAU); g.clip();
    const [r, gr, b] = rgbOf(light);
    g.drawImage(field(W, H, 900, (x, y, o) => { o[0] = r; o[1] = gr; o[2] = b; o[3] = 240 * smooth(0.27, 0.5, s.n.fbm(x / 30, y / 30, 4) + s.n.noise(x / 3, y / 3) * 0.13); }), 0, 0, W, H);
    g.restore();
  });
  // One stem per instrument; each note is a leaf, high or low like its pitch.
  const stems = Math.max(5, Math.min(9, s.t.parts.length));
  const inks = [deep, dark, mixHex(dark, light, 0.3), mixHex(hot, deep, 0.3), deep];
  const ground = s.text && s.text.y > H * 0.5 ? s.text.y - 26 : H * 1.02;
  for (let i = 0; i < stems; i++) {
    const part = s.t.parts[i] ?? { play: '1'.repeat(48), kind: 'keys' };
    const k = i - (stems - 1) / 2;
    const lean = k / stems;
    const tall = Math.min(H * 0.86, ground * 0.9) * (0.62 + 0.4 * s.r()) * (1 - Math.abs(lean) * 0.35);
    const foot = [W * 0.5 + k * (ground < H ? 11 : 30), ground];
    const tip = [W * 0.5 + lean * W * 0.98 + (s.r() - 0.5) * 60, foot[1] - tall];
    const bend = [foot[0] + (s.r() - 0.5) * 80, foot[1] - tall * 0.55];
    const at = (t) => [lerp(lerp(foot[0], bend[0], t), lerp(bend[0], tip[0], t), t), lerp(lerp(foot[1], bend[1], t), lerp(bend[1], tip[1], t), t)];
    const ink = inks[i % inks.length];
    const type = ['bass', 'kick', 'tom', 'pad'].includes(part.kind) ? 'round' : ['hat', 'openhat', 'perc', 'ride', 'bells', 'arp'].includes(part.kind) ? 'berry' : ['snare', 'clap', 'crash'].includes(part.kind) ? 'fern' : ['round', 'long', 'fern'][i % 3];
    s.layer({ z: 0.15 + (i % 4) * 0.08, sway: k * 0.3 || 0.2, about: [0.5, ground / H] }, (g) => {
      g.strokeStyle = g.fillStyle = ink;
      g.lineCap = 'round';
      for (let q = 0; q < 40; q++) { const [a, b] = [at(q / 40), at((q + 1) / 40)]; g.lineWidth = 6.5 * (1 - q / 40) + 1.4; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
      const leaves = 23;
      for (let q = 3; q <= leaves; q++) {
        const t = q / leaves;
        if (part.play[Math.floor(t * 47)] === '0' && s.r() < 0.72) continue;
        const [x, y] = at(t);
        const [x2, y2] = at(Math.min(1, t + 0.02));
        const dir = Math.atan2(y2 - y, x2 - x);
        const e = level(s.t.energy, t);
        const note = s.t.tune[(q * 2 + i * 5) % Math.max(1, s.t.tune.length)]?.[1] ?? 50;
        for (const side of q === leaves ? [0] : [1, -1]) {
          if (side && s.r() < 0.12) continue;
          const size = (30 + e * 38 + note * 0.22) * (1.12 - t * 0.55);
          leaf(g, x, y, dir + side * (1.05 - t * 0.35), size, type, light, s.r);
        }
      }
    });
  }
}
function leaf(g, x, y, a, size, type, vein, r) {
  g.save();
  g.translate(x, y); g.rotate(a);
  if (type === 'berry') {
    g.lineWidth = 1.7; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(size * 0.5, -size * 0.12, size * 0.85, 0); g.stroke();
    g.beginPath(); g.arc(size * 0.95, 0, size * 0.15 + 2.2, 0, TAU); g.fill();
    g.fillStyle = rgba(vein, 0.75); g.beginPath(); g.arc(size * 0.9, -size * 0.05, size * 0.035 + 0.8, 0, TAU); g.fill();
  } else if (type === 'fern') {
    for (let i = 1; i < 9; i++) for (const side of [1, -1]) { const t = i / 9; const l = size * 0.42 * (1 - t * 0.8); g.beginPath(); g.ellipse(size * t * 1.25 + l * 0.3, side * l * 0.42, l * 0.56, l * 0.15, side * 0.85, 0, TAU); g.fill(); }
    g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(size * 1.3, 0); g.stroke();
  } else {
    const wide = type === 'round' ? 0.4 : 0.2;
    const long = type === 'round' ? 1.05 : 1.5;
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(size * 0.2, -size * wide * 1.3, size * long * 0.75, -size * wide * 1.15, size * long, 0); g.bezierCurveTo(size * long * 0.75, size * wide * 1.15, size * 0.2, size * wide * 1.3, 0, 0); g.fill();
    g.strokeStyle = rgba(vein, 0.85); g.lineWidth = 1.6; g.beginPath(); g.moveTo(size * 0.12, 0); g.lineTo(size * long * 0.93, 0); g.stroke();
    g.lineWidth = 1.05;
    for (let i = 1; i < 6; i++) for (const side of [1, -1]) { const t = i / 6.4; const w = size * wide * Math.sin(Math.PI * (0.1 + t * 0.85)) * 0.82; g.beginPath(); g.moveTo(size * long * t * 0.86 + size * 0.07, 0); g.quadraticCurveTo(size * long * (t * 0.86 + 0.1), side * w * 0.4, size * long * (t * 0.86 + 0.15), side * w * (0.85 + r() * 0.15)); g.stroke(); }
  }
  g.restore();
}

// ---------- 11. matrix ----------

function matrix(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  const night = s.r() < 0.5;
  const [ground, ink] = night ? [deep, light] : [light, deep];
  s.layer({ z: 0.02 }, (g) => g.drawImage(paper(W, H, s.n, ground, night ? 0.35 : 0.6, 600), 0, 0, W, H));
  const kind = Math.floor(s.r() * 3);
  const cells = 16;
  const m = 74;
  const size = (Math.min(W, H) - m * 2) / cells;
  const cols = Math.floor((W - m * 2) / size + 0.01);
  const rows = Math.floor((H - m * 2) / size + 0.01);
  const x0 = (W - cols * size) / 2;
  const y0 = (H - rows * size) / 2;
  const beats = [s.t.beat.kick, s.t.beat.hat, s.t.beat.snare, s.t.beat.hat];
  /** Sixteen steps across, the song from top to bottom. */
  const value = (c, r) => {
    const beat = beats[r % 4][Math.floor((c / cols) * 16) % 16] / 100;
    const e = level(s.t.energy, (r * cols + c) / (rows * cols));
    return 0.16 + 0.84 * Math.min(1, beat * 0.55 + e * 0.55);
  };
  const accent = Math.floor(s.r() * 4);
  /** The cells under the letters stay empty: the grid makes room for the title. */
  const free = (x, y) => !s.text || x < s.text.x - 30 || x > s.text.x + s.text.w + 30 || y < s.text.y - 26 || y > s.text.y + s.text.h + 26;
  if (kind === 0) {
    s.layer({ z: 0.1, pulse: 0.7 }, (g) => { g.fillStyle = hot; const R = 244; g.beginPath(); g.arc(W * 0.5 + size * 2, H * 0.5 - size * (s.text && s.text.y > H / 2 ? 3 : 0), R, 0, TAU); g.fill(); });
    s.layer({ z: 0.2, bars: true, blend: night ? 'source-over' : 'multiply' }, (g) => {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const v = value(c, r); if (!free(x0 + (c + 0.5) * size, y0 + (r + 0.5) * size)) continue; g.fillStyle = ink; g.beginPath(); g.arc(x0 + (c + 0.5) * size, y0 + (r + 0.5) * size, size * 0.47 * v ** 1.35 + 1, 0, TAU); g.fill(); }
    });
  } else if (kind === 1) {
    s.layer({ z: 0.15, bars: true }, (g) => {
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const v = value(c, r);
        if (!free(x0 + (c + 0.5) * size, y0 + (r + 0.5) * size)) continue;
        const loud = v > 0.8;
        g.save(); g.translate(x0 + (c + 0.5) * size, y0 + (r + 0.5) * size);
        g.rotate((Math.floor(v * 4.99) * Math.PI) / 4);
        g.fillStyle = loud && (c + r) % 4 === accent ? hot : loud ? ink : mixHex(ground, ink, 0.25 + v * 0.65);
        const [w, h] = [size * 0.92, size * (0.05 + v ** 1.5 * 0.62)];
        g.fillRect(-w / 2, -h / 2, w, h);
        g.restore();
      }
    });
  } else {
    // Rings: the grid seen from its centre.
    const under = s.text && s.text.y > H * 0.4;
    const [from, to] = !s.text ? [0, H] : under ? [0, s.text.y - 10] : [s.text.y + s.text.h + 10, H];
    const [cx, cy] = [W / 2, (from + to) / 2 + (under ? 14 : 0)];
    const k = Math.min(1, (to - from - 60) / 930);
    s.layer({ z: 0.15, spin: 0.03, bars: true }, (g) => {
      g.translate(cx, cy); g.scale(k, k); g.translate(-cx, -cy);
      for (let r = 0; r < 13; r++) {
        const R = 58 + r * 31;
        const n = 16 * (r < 3 ? 1 : r < 8 ? 2 : 4);
        for (let i = 0; i < n; i++) {
          const e = level(s.t.energy, (i / n + r * 0.03) % 1) * 0.6 + (beats[r % 4][Math.floor((i / n) * 16)] / 100) * 0.55;
          if (e < 0.16) continue;
          const a = (i / n) * TAU - Math.PI / 2;
          g.strokeStyle = r % 5 === accent && e > 0.5 ? hot : mixHex(ground, ink, 0.35 + Math.min(1, e) * 0.65);
          g.lineWidth = 3 + Math.min(1, e) * 22;
          g.beginPath(); g.arc(cx, cy, R, a + 0.012, a + (TAU / n) * 0.86); g.stroke();
        }
      }
      g.fillStyle = hot; g.beginPath(); g.arc(cx, cy, 34, 0, TAU); g.fill();
    });
  }
}

// ---------- 12. loom ----------

function loom(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  const inks = [deep, dark, mid, hot, light, mixHex(hot, light, 0.4), mixHex(mid, hot, 0.5)];
  const stitch = 10;
  const cols = Math.ceil(W / stitch);
  const rows = Math.ceil(H / stitch);
  const grid = Array.from({ length: rows }, () => new Uint8Array(cols));
  // Bands of the cloth: one motif for each instrument, repeated every sixteen threads like a bar.
  let y = 0;
  let band = 0;
  const motifs = [
    (c, r, h) => (Math.abs((c % 16) - 8) + Math.abs(r - (h - 1) / 2) * (16 / h) < 7 ? (Math.abs((c % 16) - 8) + Math.abs(r - (h - 1) / 2) * (16 / h) < 3 ? 2 : 1) : 0),
    (c, r, h) => ((c + (Math.floor(c / h) % 2 ? h - 1 - r : r)) % (h * 2) < h / 2 ? 1 : (c + r) % (h * 2) < h ? 2 : 0),
    (c, r, h) => (r < h / 2 ? Math.abs((c % 12) - 6) <= r * 1.2 : Math.abs(((c + 6) % 12) - 6) <= (h - 1 - r) * 1.2) ? 1 : 0,
    (c, r, h, i) => { const step = [s.t.beat.kick, s.t.beat.snare, s.t.beat.hat][i % 3][Math.floor(c / 2) % 16]; return step > 18 && r >= (h - 1) * (1 - step / 100) ? (r === h - 1 ? 2 : 1) : 0; },
    (c, r, h) => { const x = Math.abs((c % 24) - 12); const v = Math.abs(r - (h - 1) / 2); return x + v < h * 0.62 && (x + v) % 4 < 2 ? 1 : x === 0 || v < 0.6 ? 2 : 0; },
    (c, r, h) => (Math.floor(c / 3) + Math.floor(r / 3)) % 2 ? 1 : 0,
  ];
  while (y < rows) {
    const e = level(s.t.energy, y / rows);
    const wide = band % 2 === 0;
    const h = wide ? Math.round(9 + e * 12) | 1 : 1 + Math.floor(s.r() * 3);
    const ground = wide ? [0, 1, 3, 2][Math.floor(s.r() * 4)] : 4;
    const pickInk = () => { let k; do k = Math.floor(s.r() * inks.length); while (k === ground || Math.abs(luminance(rgbOf(inks[k])) - luminance(rgbOf(inks[ground]))) < 0.07); return k; };
    const [a, b] = [pickInk(), pickInk()];
    const m = motifs[(band >> 1) % motifs.length];
    for (let r = 0; r < h && y + r < rows; r++) for (let c = 0; c < cols; c++) { const v = wide ? m(c + 4, r, h, band >> 1) : band % 4 === 1 && c % 4 < 2 ? 1 : 0; grid[y + r][c] = v === 0 ? ground : v === 1 ? a : b; }
    y += h; band++;
  }
  // The title has its own woven patch: plain cloth with a border of two threads.
  if (s.text) {
    const [c0, c1] = [Math.floor((s.text.x - 44) / stitch), Math.ceil((s.text.x + s.text.w + 44) / stitch)];
    const [r0, r1] = [Math.floor((s.text.y - 40) / stitch), Math.ceil((s.text.y + s.text.h + 40) / stitch)];
    for (let r = Math.max(0, r0); r < Math.min(rows, r1); r++) for (let c = Math.max(0, c0); c < Math.min(cols, c1); c++) {
      const edge = Math.min(r - r0, r1 - 1 - r, c - c0, c1 - 1 - c);
      grid[r][c] = edge === 0 ? 3 : edge === 1 ? 4 : 0;
    }
  }
  const light3 = rgbOf('#ffffff');
  s.layer({ z: 0.1, folds: true }, (g) => {
    const lut = inks.map(rgbOf);
    g.drawImage(field(W, H, s.res(1100), (x, yy, o) => {
      // The cloth hangs in soft folds.
      const fold = s.n.fbm(x / 330, yy / 900, 3);
      const sx = x + fold * 42;
      const sy = yy + s.n.noise(x / 260, yy / 420 + 9) * 20;
      const c = Math.max(0, Math.min(cols - 1, Math.floor(sx / stitch)));
      const r = Math.max(0, Math.min(rows - 1, Math.floor(sy / stitch)));
      const ink = lut[grid[r][c]];
      const fx = (sx / stitch) % 1;
      const fy = (sy / stitch) % 1;
      const thread = 0.72 + 0.36 * Math.sin(Math.PI * ((fy * 2) % 1)) * (0.8 + 0.2 * Math.sin(Math.PI * fx)) - (fx < 0.09 ? 0.16 : 0);
      const slope = s.n.fbm((x + 14) / 330, yy / 900, 3) - fold;
      const lit = thread * (1.02 + slope * 5.2) + s.n.noise(x / 2.2, yy / 2.2) * 0.07;
      for (let k = 0; k < 3; k++) o[k] = Math.min(255, ink[k] * lit + light3[k] * Math.max(0, slope) * 0.35);
    }), 0, 0, W, H);
  });
}

// ---------- 13. orbits ----------

function orbits(s) {
  const { W, H } = s;
  const [deep, dark, mid, gold, light] = s.c;
  const cx = W * 0.5;
  const { cy, k: fit } = roomFor(s, 380, H > W * 1.2 ? 0.42 : 0.46, 0.66);
  const bg = ramp([[0, mixHex(deep, '#000000', 0.35)], [0.7, deep], [1, dark]]);
  s.layer({ z: 0.02 }, (g) => g.drawImage(field(W, H, 460, (x, y, o) => shade(o, bg, 0.98 - Math.hypot(x - cx, y - cy) / 690 + s.n.fbm(x / 260, y / 260, 5) * 0.4)), 0, 0, W, H));
  s.layer({ z: 0.05, twinkle: true }, (g) => { g.fillStyle = light; for (let i = 0; i < 420; i++) { g.globalAlpha = 0.12 + s.r() * 0.6; g.beginPath(); g.arc(s.r() * W, s.r() * H, 0.5 + s.r() ** 7 * 2.4, 0, TAU); g.fill(); } g.globalAlpha = 1; });
  s.layer({ z: 0.08, pulse: 0.8, blend: 'screen' }, (g) => { glow(g, cx, cy, 380, gold, 0.4); glow(g, cx, cy, 120, light, 0.6); });
  // The score as a sky: every instrument has its orbit and shines on it while it plays.
  const parts = s.t.parts.slice(0, 11);
  parts.forEach((part, i) => {
    const R = (104 + i * (352 / Math.max(6, parts.length - 1))) * fit;
    s.layer({ z: 0.1 + i * 0.012, spin: (i % 2 ? -1 : 1) * (0.05 - i * 0.003), about: [cx / W, cy / H] }, (g) => {
      g.translate(cx, cy);
      g.lineCap = 'round';
      g.strokeStyle = rgba(gold, 0.22); g.lineWidth = 0.9; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
      const turn = s.r() * TAU;
      for (let k = 0; k < 48; k++) {
        if (part.play[k] === '0') continue;
        let end = k;
        while (end < 47 && part.play[end + 1] === '1') end++;
        const [a, b] = [(k / 48) * TAU + turn, ((end + 1) / 48) * TAU + turn - 0.03];
        const w = 2.6 + part.amount * 0.11;
        for (const [ww, al] of [[w * 5, 0.13], [w * 2.4, 0.2], [w, 1]]) { g.strokeStyle = rgba(ww > w ? gold : mixHex(gold, light, 0.25), al); g.lineWidth = ww; g.beginPath(); g.arc(0, 0, R, a, b); g.stroke(); }
        k = end;
      }
      const a = turn + s.r() * TAU;
      const r = 5 + part.amount * 0.14 + s.r() * 5;
      const [x, y] = [Math.cos(a) * R, Math.sin(a) * R];
      g.save(); g.globalCompositeOperation = 'source-over';
      g.fillStyle = deep; g.beginPath(); g.arc(x, y, r + 5, 0, TAU); g.fill();
      const body = g.createRadialGradient(x - r * 0.4, y - r * 0.4, 0, x, y, r);
      body.addColorStop(0, light); body.addColorStop(0.5, gold); body.addColorStop(1, mixHex(mid, deep, 0.4));
      g.fillStyle = body; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.restore();
    });
  });
  s.layer({ z: 0.12, spin: 0.015, about: [cx / W, cy / H] }, (g) => {
    g.translate(cx, cy); g.scale(fit, fit);
    g.strokeStyle = gold;
    for (let i = 0; i < 256; i++) { const a = (i / 256) * TAU - Math.PI / 2; const e = level(s.t.energy, i / 256); g.globalAlpha = i % 16 ? 0.55 : 1; g.lineWidth = i % 16 ? 1 : 2; g.beginPath(); g.moveTo(Math.cos(a) * 472, Math.sin(a) * 472); g.lineTo(Math.cos(a) * (477 + e * 30), Math.sin(a) * (477 + e * 30)); g.stroke(); }
    g.globalAlpha = 1;
  });
  s.layer({ z: 0.1, pulse: 0.6 }, (g) => {
    const R = 56 * Math.sqrt(fit);
    g.drawImage(field(R * 2, R * 2, 260, (x, y, o) => {
      const [u, v] = [(x - R) / R, (y - R) / R];
      const d = Math.hypot(u, v);
      const z = Math.sqrt(Math.max(0, 1 - d * d));
      const l = Math.max(0, -u * 0.5 - v * 0.55 + z * 0.67) * (0.82 + s.n.fbm(u * 3 + 7, v * 3, 5) * 0.7);
      const A = s.rgb[4];
      const B = s.rgb[1];
      for (let c = 0; c < 3; c++) o[c] = lerp(B[c], A[c], Math.min(1, l * 1.15));
      o[3] = 255 * smooth(1, 0.975, d);
    }), cx - R, cy - R, R * 2, R * 2);
  });
}

// ---------- 14. fluted glass ----------

function glass(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  const lights = Array.from({ length: 7 }, (_, i) => { const e = level(s.t.energy, i / 6); return [W * (0.08 + s.r() * 0.84), H * (0.08 + s.r() * 0.84), 190 + e * 250, [hot, mid, light, hot, mixHex(hot, light, 0.5), mid, dark][i]]; });
  const { cy: middle } = roomFor(s, 270, H > W * 1.2 ? 0.42 : 0.45, 0.8);
  const scene = (g) => {
    g.fillStyle = sweep(g, [0, 0, W, H], [[0, dark], [0.55, mixHex(dark, mid, 0.55)], [1, deep]]); g.fillRect(0, 0, W, H);
    for (const [x, y, r, c] of lights) glow(g, x, y, r * 1.55, c, 0.9, { blend: 'source-over' });
    const [x, y] = [W * 0.5, middle];
    const ball = g.createRadialGradient(x - 90, y - 110, 10, x, y, 268);
    ball.addColorStop(0, light); ball.addColorStop(0.35, hot); ball.addColorStop(0.75, mid); ball.addColorStop(1, dark);
    g.fillStyle = ball; g.beginPath(); g.arc(x, y, 262, 0, TAU); g.fill();
  };
  s.layer({ z: 0.03, breathe: 1 }, (g) => scene(g));
  // Ribs of glass: the rhythm of the hats decides how wide they are.
  s.layer({ z: 0.03, ribs: true }, (g) => {
    const src = canvasOf(W, H);
    scene(src.getContext('2d'));
    const soft = blurred(src, 3);
    let x = 0;
    let i = 0;
    while (x < W) {
      const w = (24 + (s.t.beat.hat[i % 16] ?? 40) * 0.24 + (i % 4 === 0 ? 9 : 0)) * 1.05;
      const slices = 20;
      for (let k = 0; k < slices; k++) {
        const u = (k + 0.5) / slices - 0.5;
        const from = x + w * 0.5 + u * w * 3.7 + Math.sign(u) * u * u * w * 2.2;
        g.drawImage(soft, Math.max(0, Math.min(W - 3, from)), 0, 2.5, H, x + (k / slices) * w, 0, w / slices + 0.7, H);
      }
      const edge = g.createLinearGradient(x, 0, x + w, 0);
      edge.addColorStop(0, 'rgba(255,255,255,0.42)'); edge.addColorStop(0.06, 'rgba(255,255,255,0.06)'); edge.addColorStop(0.5, 'rgba(255,255,255,0.05)'); edge.addColorStop(0.86, rgba(deep, 0.03)); edge.addColorStop(1, rgba(deep, 0.34));
      g.fillStyle = edge; g.fillRect(x, 0, w, H);
      x += w; i++;
    }
  });
  // A smooth pane over the ribs, with the wave of the song engraved in it.
  s.layer({ z: 0.25 }, (g, k) => {
    const [pw, ph] = [W * 0.62, H * 0.2];
    const [px, py] = [W * 0.19, H * (H > W * 1.2 ? 0.36 : 0.36)];
    g.save();
    g.shadowColor = rgba(deep, 0.55); g.shadowBlur = 50 * k; g.shadowOffsetY = 22 * k;
    g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.roundRect(px, py, pw, ph, 30); g.fill();
    g.restore();
    g.strokeStyle = sweep(g, [px, py, px + pw, py + ph], [[0, 'rgba(255,255,255,0.95)'], [0.4, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0.6)']]); g.lineWidth = 2; g.beginPath(); g.roundRect(px, py, pw, ph, 30); g.stroke();
    const n = 64;
    for (let i = 0; i < n; i++) { const e = s.t.energy[i] / 100; const h = 5 + e * ph * 0.62; const x = px + 34 + (i / (n - 1)) * (pw - 68); g.fillStyle = `rgba(255,255,255,${0.5 + e * 0.5})`; g.beginPath(); g.roundRect(x - 1.9, py + ph / 2 - h / 2, 3.8, h, 2); g.fill(); }
  });
}

// ---------- 15. collage ----------

function torn(s, x, y, w, h, rough = 9, seed = 0) {
  const pts = [];
  const side = (x0, y0, x1, y1, n) => { for (let i = 0; i < n; i++) { const t = i / n; const k = s.n.fbm(seed + (x0 + (x1 - x0) * t) / 40, seed + (y0 + (y1 - y0) * t) / 40, 4) * rough * 2.6; const [dx, dy] = [y1 - y0, x0 - x1]; const l = Math.hypot(dx, dy); pts.push([x0 + (x1 - x0) * t + (dx / l) * k, y0 + (y1 - y0) * t + (dy / l) * k]); } };
  side(x, y, x + w, y, 60); side(x + w, y, x + w, y + h, 60); side(x + w, y + h, x, y + h, 60); side(x, y + h, x, y, 60);
  return pts;
}
function sheet(g, k, pts, color, shadow = 1) {
  const path = () => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); };
  g.save(); g.shadowColor = `rgba(0,0,0,${0.42 * shadow})`; g.shadowBlur = 24 * k; g.shadowOffsetY = 9 * k; g.shadowOffsetX = 4 * k; g.fillStyle = color; path(); g.fill(); g.restore();
  return path;
}
/** A picture printed as dots of one ink. */
function halftone(g, tone, x, y, w, h, { ink, cell = 7, angle = 0.4, gain = 1, invert = false, fitTo = 0.5 }) {
  const ratio = tone.ratio;
  const cover = Math.max(w, h * ratio);
  const [iw, ih] = [cover, cover / ratio];
  const [ox, oy] = [(iw - w) * fitTo, (ih - h) * 0.5];
  g.fillStyle = ink;
  const [c, sn] = [Math.cos(angle), Math.sin(angle)];
  const n = Math.ceil(Math.hypot(w, h) / cell / 2) + 1;
  g.beginPath();
  for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
    const px = w / 2 + (i * c - j * sn) * cell;
    const py = h / 2 + (i * sn + j * c) * cell;
    if (px < -cell || py < -cell || px > w + cell || py > h + cell) continue;
    const [u, v] = [(px + ox) / iw, (py + oy) / ih];
    if (u < 0 || v < 0 || u > 1 || v > 1) continue;
    let d = tone.at(u, v);
    if (!invert) d = 1 - d;
    d *= tone.alpha(u, v) * gain;
    const r = Math.sqrt(Math.max(0, d)) * cell * 0.72;
    if (r > 0.35) { g.moveTo(x + px + r, y + py); g.arc(x + px, y + py, r, 0, TAU); }
  }
  g.fill();
}
function collage(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  s.layer({ z: 0.02 }, (g) => { g.drawImage(paper(W, H, s.n, mixHex(light, mid, 0.14), 1.2, 900), 0, 0, W, H); glow(g, W / 2, H / 2, Math.max(W, H) * 0.8, mixHex(light, dark, 0.45), 0.25, { blend: 'multiply' }); });
  const tilt = (s.r() - 0.5) * 0.08;
  s.layer({ z: 0.1, sway: 0.15 }, (g, k) => { g.translate(W / 2, H / 2); g.rotate(-tilt * 1.6); g.translate(-W / 2, -H / 2); const path = sheet(g, k, torn(s, W * 0.2, -50, W * 0.7, H * 0.66, 13, 3), hot); g.save(); path(); g.clip(); g.globalAlpha = 0.5; g.globalCompositeOperation = 'soft-light'; g.drawImage(paper(W, H, s.n, '#808080', 2, 700), 0, 0, W, H); g.restore(); });
  const photo = { x: W * 0.09, y: H * 0.13, w: W * 0.72, h: H * 0.6 };
  s.layer({ z: 0.2, sway: -0.2 }, (g, k) => {
    g.translate(W / 2, H * 0.43); g.rotate(tilt); g.translate(-W / 2, -H * 0.43);
    const pts = torn(s, photo.x, photo.y, photo.w, photo.h, 8, 21);
    sheet(g, k, pts.map(([x, y]) => [(x - W / 2) * 1.022 + W / 2, (y - H * 0.43) * 1.026 + H * 0.43]), light);
    const path = sheet(g, k, pts, mixHex(light, hot, 0.16), 0);
    g.save(); path(); g.clip();
    if (s.art.scene) {
      const tone = tones(s.art.scene, 260);
      g.globalCompositeOperation = 'multiply';
      halftone(g, tone, photo.x - 20 + 4, photo.y - 20 + 3, photo.w + 40, photo.h + 40, { ink: mixHex(hot, mid, 0.35), cell: 6.6, angle: 1.05, gain: 0.72 });
      halftone(g, tone, photo.x - 20, photo.y - 20, photo.w + 40, photo.h + 40, { ink: deep, cell: 5.6, angle: 0.38, gain: 1 });
    }
    g.restore();
  });
  if (s.art.figure) s.layer({ z: 0.4, sway: 0.3, about: [0.72, 0.9] }, (g, k) => {
    const f = s.art.figure;
    const h = 620;
    const w = h * f.ratio;
    const big = canvasOf(w * 2, h * 2);
    const b = big.getContext('2d');
    b.imageSmoothingQuality = 'high'; b.drawImage(f.canvas, 0, 0, big.width, big.height);
    b.globalCompositeOperation = 'source-in'; b.fillStyle = light; b.fillRect(0, 0, big.width, big.height);
    const [x, y] = [W * 0.72 - w / 2, H * 0.4 - h * 0.28];
    g.translate(x + w / 2, y + h / 2); g.rotate(0.16); g.translate(-x - w / 2, -y - h / 2);
    g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 22 * k; g.shadowOffsetY = 9 * k;
    // Scissor-cut white border around the figure.
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.drawImage(big, x + Math.cos(a) * 9, y + Math.sin(a) * 9, w, h); if (i === 0) g.shadowColor = 'transparent'; }
    g.restore();
    halftone(g, tones(f.canvas, 220), x, y, w, h, { ink: deep, cell: 4.6, angle: 0.5, gain: 1.05 });
  });
  s.layer({ z: 0.3 }, (g, k) => {
    // The wave of the song on a strip of torn paper.
    const [x, y, w, h] = [-30, H * 0.735, W + 60, 116];
    g.translate(W / 2, y); g.rotate(-tilt * 0.6); g.translate(-W / 2, -y);
    const path = sheet(g, k, torn(s, x, y, w, h, 6, 44), deep);
    g.save(); path(); g.clip();
    g.strokeStyle = light; g.lineWidth = 2.6; g.lineCap = 'round';
    const n = 128;
    for (let i = 0; i < n; i++) { const e = level(s.t.energy, i / n) * (0.55 + 0.45 * Math.abs(s.n.noise(i * 0.9, 2) * 1.6)); const px = 40 + (i / (n - 1)) * (W - 80); g.beginPath(); g.moveTo(px, y + h / 2 - 2 - e * 40); g.lineTo(px, y + h / 2 + 2 + e * 40); g.stroke(); }
    g.restore();
  });
  s.layer({ z: 0.45 }, (g) => {
    for (const [x, y, a] of [[photo.x + 36, photo.y + 6, -0.7], [photo.x + photo.w - 8, photo.y + photo.h * 0.12, 0.75]]) {
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = rgba(mixHex(light, hot, 0.25), 0.74); g.fillRect(-64, -19, 128, 38); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(-64, -19, 128, 5); for (let i = 0; i < 10; i++) { g.clearRect(-66, -19 + i * 4, 3 + s.r() * 3, 2); g.clearRect(62, -19 + i * 4, 4, 2); } g.restore();
    }
    if (s.text) return;
    // Chalk ring around what matters.
    g.strokeStyle = rgba(hot, 0.95); g.lineWidth = 6; g.lineCap = 'round';
    for (let q = 0; q < 2; q++) { g.beginPath(); for (let i = 0; i <= 70; i++) { const a = (i / 64) * TAU - 1 + q * 0.4; const r = 122 + q * 9 + s.n.noise(i * 0.12, q * 5) * 13; g[i ? 'lineTo' : 'moveTo'](W * 0.24 + Math.cos(a) * r * 1.12, H * 0.31 + Math.sin(a) * r * 0.88); } g.stroke(); }
  });
  label(s, light, tilt * 0.3);
}

/** Torn strip of paper glued under the letters, as if the title had been cut from another page. */
function label(s, color, tilt = 0) {
  if (!s.text) return;
  const { x, y, w, h } = s.text;
  s.layer({ z: 0.5 }, (g, k) => {
    g.translate(x + w / 2, y + h / 2); g.rotate(tilt); g.translate(-x - w / 2, -y - h / 2);
    const path = sheet(g, k, torn(s, x - 34, y - 28, w + 68, h + 56, 5, 71), color);
    g.save(); path(); g.clip(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.7; g.drawImage(paper(s.W, s.H, s.n, '#808080', 2, 700), 0, 0, s.W, s.H); g.restore();
  });
}

// ---------- 16. portrait of an instrument ----------

function portrait(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  const cx = W * 0.5;
  const bg = ramp([[0, mixHex(deep, '#000000', 0.3)], [0.5, dark], [1, mixHex(mid, hot, 0.35)]]);
  s.layer({ z: 0.02 }, (g) => g.drawImage(field(W, H, 420, (x, y, o) => shade(o, bg, 0.92 - Math.hypot((x - cx) * 0.9, y - H * 0.4) / 680 + s.n.fbm(x / 300, y / 300, 5) * 0.3)), 0, 0, W, H));
  // Rings that spread from the instrument: the song, from the first bar in the middle to the last one outside.
  s.layer({ z: 0.1, pulse: 0.9, blend: 'screen', about: [0.5, 0.42] }, (g) => {
    for (let i = 0; i < 34; i++) {
      const e = level(s.t.energy, i / 33);
      const R = 120 + i * 15.5;
      g.strokeStyle = rgba(i % 5 ? hot : light, 0.1 + e * 0.6);
      g.lineWidth = 0.8 + e * 5.5;
      g.beginPath();
      for (let k = 0; k <= 180; k++) { const a = (k / 180) * TAU; const r = R + s.n.noise(Math.cos(a) * 2 + i * 0.12, Math.sin(a) * 2 + i * 0.09) * 26 * (0.3 + e); g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, H * 0.42 + Math.sin(a) * r); }
      g.closePath(); g.stroke();
    }
  });
  const f = s.art.figure;
  if (!f) return;
  const wide = f.ratio > 1.05;
  const h = wide ? Math.min(560, (W * 0.86) / f.ratio) : 860;
  const w = h * f.ratio;
  const [x, y] = [cx - w / 2, H * 0.44 - h / 2];
  s.layer({ z: 0.3, sway: 0.35, about: [0.5, 0.9] }, (g) => {
    g.translate(cx, H * 0.44); g.rotate(wide ? -0.08 : 0.13); g.translate(-cx, -H * 0.44);
    const src = canvasOf(w * 1.6, h * 1.6);
    const b = src.getContext('2d');
    b.imageSmoothingQuality = 'high'; b.drawImage(f.canvas, 0, 0, src.width, src.height);
    const flat = canvasOf(w, h);
    const q = flat.getContext('2d'); q.drawImage(src, 0, 0, w, h); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#000'; q.fillRect(0, 0, w, h);
    const pad = canvasOf(w + 260, h + 260); pad.getContext('2d').drawImage(flat, 130, 130);
    g.globalAlpha = 0.75; g.drawImage(blurred(pad, 40), x - 104, y - 92); g.globalAlpha = 1;
    // The photograph turned to the two inks of the cover, with a coloured light on each side.
    b.globalCompositeOperation = 'color'; b.fillStyle = mixHex(mid, hot, 0.4); b.globalAlpha = 0.6; b.fillRect(0, 0, src.width, src.height); b.globalAlpha = 1;
    b.globalCompositeOperation = 'soft-light'; b.fillStyle = sweep(b, [0, 0, src.width, 0], [[0, light], [0.5, '#808080'], [1, deep]]); b.fillRect(0, 0, src.width, src.height);
    b.globalCompositeOperation = 'screen'; b.fillStyle = sweep(b, [0, 0, src.width, src.height * 0.2], [[0, rgba(hot, 0.5)], [0.45, rgba(hot, 0)], [0.8, rgba(mid, 0)], [1, rgba(mid, 0.6)]]); b.fillRect(0, 0, src.width, src.height);
    b.globalCompositeOperation = 'destination-in'; b.drawImage(f.canvas, 0, 0, src.width, src.height);
    g.drawImage(src, x, y, w, h);
  });
  s.layer({ z: 0.35 }, (g) => { g.fillStyle = sweep(g, [0, H * 0.62, 0, H], [[0, rgba(deep, 0)], [0.6, rgba(deep, 0.85)], [1, deep]]); g.fillRect(0, H * 0.6, W, H * 0.4); });
}

// ---------- 17. print ----------

function print(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  s.layer({ z: 0.02 }, (g) => g.drawImage(paper(W, H, s.n, light, 1, 900), 0, 0, W, H));
  const m = 60;
  const box = { x: m, y: m, w: W - m * 2, h: H - m * 2 };
  s.layer({ z: 0.08 }, (g) => { g.fillStyle = mixHex(light, hot, 0.3); g.fillRect(box.x, box.y, box.w, box.h); });
  s.layer({ z: 0.1, pulse: 0.5, blend: 'multiply' }, (g) => { g.fillStyle = hot; g.beginPath(); g.arc(W * 0.5, H * 0.4, 258, 0, TAU); g.fill(); });
  const scene = s.art.scene;
  if (scene) {
    const tone = tones(scene, 300);
    // Three inks, each one slightly out of place, as in a hand-fed press.
    for (const [ink, dx, dy, cell, angle, gain] of [[mixHex(hot, mid, 0.3), 5, -3, 7.4, 1.3, 0.62], [mid, -4, 4, 6.8, 0.26, 0.8], [deep, 0, 0, 5.8, 0.79, 1]]) s.layer({ z: 0.12, blend: 'multiply', slip: [dx, dy] }, (g) => {
      g.beginPath(); g.rect(box.x + dx, box.y + dy, box.w, box.h); g.clip();
      halftone(g, tone, box.x + dx, box.y + dy, box.w, box.h, { ink, cell, angle, gain: ink === deep ? 1 : gain });
    });
  }
  s.layer({ z: 0.2, bars: true }, (g) => {
    const y = H - m - 30;
    g.fillStyle = light;
    const n = 64;
    for (let i = 0; i < n; i++) { const e = s.t.energy[i] / 100; g.fillRect(box.x + 28 + (i / n) * (box.w - 56), y - 6 - e * 76, (box.w - 56) / n - 3, 6 + e * 76); }
  });
  // The title goes on a plain block of ink, as printers do.
  if (s.text) s.layer({ z: 0.22 }, (g) => { g.fillStyle = light; const { x, y, w, h } = s.text; g.fillRect(Math.min(x, m) - 2, y - 40, w + (x - Math.min(x, m)) + 38, h + 68); g.fillStyle = hot; g.fillRect(Math.min(x, m) - 2, y + h + 28, w + (x - Math.min(x, m)) + 38, 9); });
}

export const MATTER = [
  { id: 'sigil', name: 'Sello de hierro', desc: 'Un emblema forjado: cada púa es un compás.', fits: 'metal rock techno', mood: 'fuego noche', draw: sigil, place: 'abajo', face: 'romana', finish: 'gastado' },
  { id: 'chrome', name: 'Cromo líquido', desc: 'Una gota de metal con el contorno de la canción.', fits: 'hiphop dnb pop techno', mood: 'ciudad noche', draw: chrome, place: 'abajo', face: 'ancha' },
  { id: 'papercut', name: 'Papel recortado', desc: 'Cartulinas superpuestas, una por sección.', fits: 'pop latin soul reggae', mood: 'amor mar sol', draw: papercut, place: 'centro', face: 'redonda' },
  { id: 'botanical', name: 'Botánica', desc: 'Un tallo por instrumento y una hoja por nota, como una estampa.', fits: 'mundo soul rock pop ambient', mood: 'bosque amor', acoustic: true, draw: botanical, place: 'abajo', face: 'libro' },
  { id: 'matrix', name: 'Retícula', desc: 'La canción leída como una caja de ritmos: dieciséis pasos por fila.', fits: 'techno house dnb', mood: '', draw: matrix, place: 'abajo', face: 'recta', grain: 0.3 },
  { id: 'loom', name: 'Telar', desc: 'Una franja tejida por instrumento, con los golpes como dibujo.', fits: 'mundo latin reggae', mood: 'bosque sol', acoustic: true, draw: loom, place: 'centro', face: 'libro' },
  { id: 'orbits', name: 'Órbitas', desc: 'La partitura vista desde arriba: cada instrumento brilla en su órbita mientras toca.', fits: 'orquesta ambient soul', mood: 'noche', draw: orbits, place: 'abajo', face: 'romana' },
  { id: 'glass', name: 'Vidrio acanalado', desc: 'Luces de color tras un cristal, con la onda de la canción grabada.', fits: 'soul house pop ambient', mood: 'amor', draw: glass, place: 'abajo', face: 'recta', grain: 0.45 },
  { id: 'collage', name: 'Recortes', desc: 'Papel roto, cinta y una foto impresa del estilo y de tu instrumento principal.', fits: 'rock hiphop soul mundo', mood: 'ciudad amor', art: ['scene', 'figure'], draw: collage, place: 'arriba', face: 'estrecha', grain: 0.5 },
  { id: 'portrait', name: 'Retrato', desc: 'El instrumento que manda en la canción, con la música saliendo de él.', fits: 'soul rock orquesta mundo', mood: '', acoustic: true, art: ['figure'], draw: portrait, place: 'abajo', face: 'romana' },
  { id: 'print', name: 'Cartel de taller', desc: 'El paisaje de tu estilo impreso a tres tintas, un poco descolocadas.', fits: 'latin rock reggae hiphop pop', mood: 'ciudad sol mar', art: ['scene'], draw: print, place: 'arriba', face: 'estrecha', grain: 0.5 },
];
