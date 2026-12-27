// Compositions of light and landscape. Each one draws in layers (see render.js) and lets the song shape something in it.
import { blurred, canvasOf, curve, field, glow, sweep, lerp, level, mixHex, ramp, rgba, roomFor, shade, smooth, TAU } from './paint.js';
import { rgbOf } from './palette.js';

/** Ridge line from left to right: the energy of the song with the texture of a mountain. */
function ridgeLine(s, list, { base, tall, rough = 0.35, scale = 160, seed = 0, points = 220, offset = 0 }) {
  return Array.from({ length: points + 1 }, (_, i) => {
    const x = (i / points) * (s.W + 80) - 40;
    const t = (x / s.W + offset + 1) % 1;
    const e = level(list, t);
    const n = s.n.ridge(x / scale + seed, seed * 3.1, 5) - 0.55;
    return [x, base - tall * (e * (1 - rough) + rough * (n + 0.4) * 1.6)];
  });
}
function hill(g, s, line, fill) {
  g.beginPath();
  g.moveTo(-60, s.H + 60);
  for (const p of line) g.lineTo(...p);
  g.lineTo(s.W + 60, s.H + 60);
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
function stars(g, s, n, color, top = 0, bottom = s.H, big = 1) {
  g.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const r = 0.5 + s.r() ** 6 * 2.6 * big;
    g.globalAlpha = 0.2 + s.r() * 0.8;
    g.beginPath();
    g.arc(s.r() * s.W, top + s.r() ** 1.4 * (bottom - top), r, 0, TAU);
    g.fill();
  }
  g.globalAlpha = 1;
}
/** Small standing person seen from behind; the scale of a landscape. */
function person(g, x, y, h, color) {
  g.save();
  g.translate(x, y);
  g.scale(h / 100, h / 100);
  g.fillStyle = color;
  g.beginPath(); g.ellipse(0, -92, 6.4, 7.6, 0, 0, TAU); g.fill();
  g.beginPath();
  g.moveTo(-4, -86); g.bezierCurveTo(-15, -83, -16, -76, -17, -44); g.lineTo(-13, -43); g.lineTo(-12, -56);
  g.bezierCurveTo(-13, -38, -11, -20, -10, 0); g.lineTo(-3, 0); g.lineTo(0, -38); g.lineTo(3, 0); g.lineTo(10, 0);
  g.bezierCurveTo(11, -20, 13, -38, 12, -56); g.lineTo(13, -43); g.lineTo(17, -44); g.bezierCurveTo(16, -76, 15, -83, 4, -86);
  g.closePath(); g.fill();
  g.restore();
}
/** The same person under an umbrella, with the light of the street on its edge. */
function umbrella(g, x, y, h, color, rim, light) {
  person(g, x, y, h * 0.8, color);
  g.save();
  g.translate(x + h * 0.02, y - h * 0.79);
  g.scale(h / 100, h / 100);
  g.strokeStyle = color; g.lineWidth = 1.3; g.beginPath(); g.moveTo(0, -20); g.lineTo(4, 32); g.stroke();
  g.beginPath(); g.moveTo(-43, 2); g.bezierCurveTo(-38, -27, -16, -37, 0, -37); g.bezierCurveTo(16, -37, 38, -27, 43, 2);
  for (let i = 0; i < 5; i++) { const a = 43 - i * 17.2; g.quadraticCurveTo(a - 8.6, -6, a - 17.2, 2); }
  g.closePath(); g.fillStyle = color; g.fill();
  g.beginPath(); g.moveTo(-43, 2); g.bezierCurveTo(-38, -27, -16, -37, 0, -37); g.bezierCurveTo(16, -37, 38, -27, 43, 2);
  g.strokeStyle = rgba(rim, 0.95); g.lineWidth = 1.5; g.stroke(); g.strokeStyle = rgba(light, 0.55); g.lineWidth = 0.6; g.stroke();
  g.strokeStyle = rgba(rim, 0.35); g.lineWidth = 0.7;
  for (const k of [-24, -9, 9, 24]) { g.beginPath(); g.moveTo(0, -37); g.quadraticCurveTo(k * 0.9, -26, k * 1.05, -2.5); g.stroke(); }
  g.beginPath(); g.moveTo(0, -37); g.lineTo(0, -42); g.strokeStyle = color; g.lineWidth = 1.6; g.stroke();
  g.restore();
}
function spruce(g, x, y, h, r) {
  g.beginPath();
  g.moveTo(x, y - h);
  const rows = 9;
  for (const side of [1, -1]) {
    for (let i = side > 0 ? 1 : rows; side > 0 ? i <= rows : i >= 1; i -= -side) {
      const t = i / rows;
      const w = h * 0.17 * t * (0.75 + r() * 0.5);
      if (side > 0) { g.lineTo(x + w, y - h * (1 - t)); g.lineTo(x + w * 0.42, y - h * (1 - t) - h * 0.012); } else { g.lineTo(x - w * 0.42, y - h * (1 - t) - h * 0.012); g.lineTo(x - w, y - h * (1 - t)); }
    }
  }
  g.closePath();
  g.fill();
}

// ---------- 1. neon horizon ----------

function neon(s) {
  const [deep, dark, mid, hot, light] = s.c;
  const { W, H } = s;
  const horizon = H * 0.6;
  const R = Math.min(W, H) * 0.265;
  const sunY = horizon - R * 0.86;
  const cx = W * (0.5 + (s.r() - 0.5) * 0.12);
  const lut = ramp([[0, deep], [0.42, dark], [0.8, mid], [1, mixHex(mid, hot, 0.65)]]);
  s.layer({ z: 0.05 }, (g) => g.drawImage(field(W, H, 520, (x, y, o) => shade(o, lut, (y / horizon) ** 1.25 + s.n.fbm(x / 420, y / 120, 4) * 0.13)), 0, 0, W, H));
  s.layer({ z: 0.08, twinkle: true }, (g) => stars(g, s, 230, light, 0, horizon * 0.8));
  s.layer({ z: 0.12, pulse: 0.4, blend: 'screen' }, (g) => { glow(g, cx, sunY, R * 2.9, hot, 0.62); glow(g, cx, sunY, R * 1.5, light, 0.3); });
  // The slats of the sun: one per section of the song.
  s.layer({ z: 0.14, pulse: 0.5 }, (g) => {
    g.save();
    g.beginPath(); g.arc(cx, sunY, R, 0, TAU); g.clip();
    g.fillStyle = sweep(g, [0, sunY - R, 0, sunY + R], [[0, light], [0.38, mixHex(light, hot, 0.6)], [0.72, hot], [1, mid]]);
    g.fillRect(cx - R, sunY - R, R * 2, R * 2);
    g.globalCompositeOperation = 'destination-out';
    const slats = Math.min(10, Math.max(5, s.t.sections.length));
    for (let i = 0; i < slats; i++) { const t = i / slats; const y = sunY - R * 0.12 + t * R * 1.12; g.fillRect(cx - R, y, R * 2, R * (0.012 + 0.075 * t ** 1.15)); }
    g.restore();
  });
  // Far mountains, near mountains: the soft and the loud sides of the mix.
  const far = ridgeLine(s, s.t.high, { base: horizon + 4, tall: H * 0.15, rough: 0.55, seed: 3.3, offset: 0.4 });
  const near = ridgeLine(s, s.t.energy, { base: horizon + 6, tall: H * 0.17, rough: 0.42, seed: 8.1, scale: 120 });
  s.layer({ z: 0.22 }, (g) => { hill(g, s, far, sweep(g, [0, horizon - H * 0.2, 0, horizon], [[0, mixHex(dark, mid, 0.55)], [1, mixHex(mid, hot, 0.5)]])); });
  s.layer({ z: 0.3 }, (g) => {
    hill(g, s, near, sweep(g, [0, horizon - H * 0.18, 0, horizon], [[0, deep], [1, mixHex(deep, mid, 0.45)]]));
    // Facets that catch the sun.
    g.save();
    g.beginPath(); g.moveTo(-60, horizon); for (const p of near) g.lineTo(...p); g.lineTo(W + 60, horizon); g.clip();
    g.lineWidth = 1.1;
    for (let i = 2; i < near.length; i += 3) {
      const [x, y] = near[i];
      const lit = Math.max(0, 1 - Math.abs(x - cx) / (W * 0.7));
      g.strokeStyle = rgba(hot, 0.10 + 0.4 * lit * s.r());
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x < cx ? -1 : 1) * (12 + s.r() * 38), y + 26 + s.r() * 60); g.stroke();
    }
    g.restore();
    g.beginPath(); g.moveTo(...near[0]); for (const p of near) g.lineTo(...p);
    g.strokeStyle = rgba(light, 0.75); g.lineWidth = 1.8; g.stroke();
    g.strokeStyle = rgba(hot, 0.28); g.lineWidth = 8; g.stroke();
  });
  // Floor.
  s.layer({ z: 0.4 }, (g) => {
    const sheen = ramp([[0, mixHex(mid, hot, 0.55)], [0.12, dark], [1, deep]]);
    g.drawImage(field(W, H, 480, (x, y, o) => {
      if (y < horizon) { o[3] = 0; return; }
      const d = (y - horizon) / (H - horizon);
      shade(o, sheen, d ** 0.6);
      const w = 60 + d * 260;
      const wave = 0.55 + 0.45 * Math.sin(y * (0.55 - d * 0.35) + s.n.noise(x / 90, y / 16) * 4);
      const shine = Math.exp(-(((x - cx) / w) ** 2)) * (1 - d) ** 1.4 * wave;
      const [r, gr, b] = s.rgb[3];
      o[0] += r * shine * 0.9; o[1] += gr * shine * 0.9; o[2] += b * shine * 0.9;
    }), 0, 0, W, H);
  });
  s.layer({ z: 0.45, floor: horizon / H, blend: 'screen' }, (g) => {
    g.save();
    g.beginPath(); g.rect(-50, horizon, W + 100, H); g.clip();
    const line = (x0, y0, x1, y1, a) => {
      for (const [w, k] of [[9, 0.1], [3.4, 0.24], [1.3, 0.9]]) { g.strokeStyle = rgba(w < 2 ? mixHex(hot, light, 0.35) : hot, a * k); g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    };
    for (let i = -26; i <= 26; i++) { const x = cx + i * W * 0.011; line(x, horizon, cx + i * W * 0.17, H + 40, 0.85); }
    for (let i = 0; i < 16; i++) { const d = (i / 15) ** 2.5; const y = horizon + 2 + d * (H - horizon + 30); line(-50, y, W + 50, y, 0.25 + 0.7 * d ** 0.4); }
    g.restore();
  });
  s.layer({ z: 0.35, blend: 'screen' }, (g) => { glow(g, cx, horizon, W * 0.75, hot, 0.5, { sy: 0.09 }); glow(g, cx, horizon, W * 0.3, light, 0.6, { sy: 0.05 }); });
}

// ---------- 2. mist ----------

function mist(s) {
  const [deep, dark, mid, soft, light] = s.c;
  const { W, H } = s;
  const lx = W * (0.3 + s.r() * 0.4);
  const ly = H * 0.3;
  const lut = ramp([[0, mixHex(mid, soft, 0.25)], [0.45, soft], [1, light]]);
  s.layer({ z: 0.02 }, (g) => g.drawImage(field(W, H, 460, (x, y, o) => {
    const d = Math.hypot(x - lx, (y - ly) * 1.15) / Math.max(W, H);
    shade(o, lut, 0.98 - d * 1.25 + s.n.fbm(x / 380, y / 190, 5) * 0.42);
  }), 0, 0, W, H));
  s.layer({ z: 0.04, pulse: 0.3, blend: 'screen' }, (g) => { glow(g, lx, ly, 330, light, 0.75); glow(g, lx, ly, 72, '#ffffff', 0.9); });
  const planes = 6;
  const alone = W * (lx < W / 2 ? 0.68 : 0.3);
  const sources = [s.t.high, s.t.mid, s.t.energy, s.t.mid, s.t.energy, s.t.low];
  for (let i = 0; i < planes; i++) {
    const near = i / (planes - 1);
    const base = H * lerp(0.56, 0.98, near ** 1.1);
    const line = ridgeLine(s, sources[i], { base, tall: H * lerp(0.13, 0.17, near), rough: 0.5, scale: lerp(230, 120, near), seed: 5 + i * 7.7, offset: i * 0.19 });
    const ink = mixHex(mixHex(soft, mid, 0.55), deep, near ** 1.25);
    const veil = mixHex(ink, soft, 0.8 - near * 0.35);
    s.layer({ z: 0.08 + near * 0.4 }, (g) => {
      hill(g, s, line, sweep(g, [0, base - H * 0.16, 0, base + H * 0.12], [[0, ink], [1, near > 0.95 ? deep : veil]]));
      if (near > 0.45) {
        g.fillStyle = ink;
        const trees = Math.round(lerp(150, 60, near));
        for (let k = 0; k < trees; k++) {
          const p = line[Math.floor(s.r() * line.length)];
          const h = lerp(18, 74, near ** 1.6) * (0.55 + s.r() * 0.8);
          if (s.n.noise(p[0] / 140, i) > -0.18 && !(i === planes - 2 && Math.abs(p[0] - alone) < 58)) spruce(g, p[0], p[1] + 7, h, s.r);
        }
      }
    });
    s.layer({ z: 0.1 + near * 0.4, drift: 0.5 + near }, (g) => {
      const [r, gr, b] = rgbOf(mixHex(soft, light, 0.45));
      g.drawImage(field(W, H, 260, (x, y, o) => {
        const band = Math.exp(-(((y - base - H * 0.035) / (H * 0.075)) ** 2));
        o[0] = r; o[1] = gr; o[2] = b;
        o[3] = 255 * band * smooth(-0.35, 0.55, s.n.fbm(x / 260 + i * 9, y / 70, 4)) * (1 - near * 0.72);
      }), 0, 0, W, H);
    });
    if (i === planes - 2) s.layer({ z: 0.42 }, (g) => { const p = line.reduce((a, b) => (Math.abs(b[0] - alone) < Math.abs(a[0] - alone) ? b : a)); person(g, p[0], p[1] + 6, 52, deep); });
  }
}

// ---------- 3. eclipse ----------

function eclipse(s) {
  const [deep, dark, mid, hot, light] = s.c;
  const { W, H } = s;
  const cx = W * 0.5;
  const { cy } = roomFor(s, 200, H > W * 1.2 ? 0.34 : 0.36, 0.9);
  const R = 158;
  const lut = ramp([[0, deep], [0.5, mixHex(deep, dark, 0.8)], [0.8, mixHex(dark, mid, 0.55)], [1, mixHex(mid, hot, 0.4)]]);
  s.layer({ z: 0.02 }, (g) => g.drawImage(field(W, H, 460, (x, y, o) => {
    const d = Math.hypot(x - cx, y - cy) / 1000;
    shade(o, lut, 0.86 - d * 1.15 + s.n.fbm(x / 330, y / 240, 5) * 0.34);
  }), 0, 0, W, H));
  s.layer({ z: 0.04, twinkle: true }, (g) => stars(g, s, 260, light, 0, H * 0.75, 0.8));
  s.layer({ z: 0.1, pulse: 0.6, blend: 'screen' }, (g) => { glow(g, cx, cy, R * 3.3, hot, 0.75); glow(g, cx, cy, R * 1.7, light, 0.55); });
  // The crown: the whole song around the disc, beginning at the top and going clockwise.
  s.layer({ z: 0.1, pulse: 0.8, spin: 0.02, blend: 'screen', about: [cx / W, cy / H] }, (g) => {
    g.translate(cx, cy);
    g.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const t = i / 2600;
      const a = t * TAU - Math.PI / 2;
      const e = level(s.t.energy, t);
      const flare = Math.max(0, s.n.fbm(Math.cos(a) * 2.4 + 9, Math.sin(a) * 2.4, 4) + 0.45);
      const len = R * (0.12 + e * 0.95 * (0.4 + flare)) * (0.4 + s.r() * 0.85);
      const bend = s.n.noise(Math.cos(a) * 3, Math.sin(a) * 3 + 4) * 0.22;
      g.strokeStyle = rgba(s.r() < 0.5 ? light : mixHex(hot, light, 0.4), 0.07 + 0.22 * s.r());
      g.lineWidth = 0.6 + s.r() * 1.7;
      g.beginPath();
      g.moveTo(Math.cos(a) * R * 0.985, Math.sin(a) * R * 0.985);
      g.quadraticCurveTo(Math.cos(a + bend * 0.3) * (R + len * 0.6), Math.sin(a + bend * 0.3) * (R + len * 0.6), Math.cos(a + bend) * (R + len), Math.sin(a + bend) * (R + len));
      g.stroke();
    }
  });
  s.layer({ z: 0.1 }, (g) => {
    g.fillStyle = mixHex(deep, '#000000', 0.55);
    g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
    g.save();
    g.globalCompositeOperation = 'screen';
    g.lineWidth = 3; g.strokeStyle = rgba(light, 0.9); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
    g.lineWidth = 11; g.strokeStyle = rgba(hot, 0.35); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
    g.restore();
    glow(g, cx + R * 0.7, cy - R * 0.71, 74, '#ffffff', 1);
    glow(g, cx + R * 0.7, cy - R * 0.71, 420, light, 0.55, { sy: 0.02 });
  });
  // Dunes that keep the slow shape of the low end.
  const dunes = 4;
  for (let i = 0; i < dunes; i++) {
    const near = i / (dunes - 1);
    const base = H * lerp(0.74, 1.0, near);
    const line = Array.from({ length: 121 }, (_, k) => {
      const x = (k / 120) * (W + 80) - 40;
      return [x, base - H * 0.075 * (level(s.t.low, (x / W + i * 0.31 + 1) % 1) * 0.55 + s.n.noise(x / (420 - near * 130) + i * 5, i * 2.7) * 0.95 + 0.4)];
    });
    s.layer({ z: 0.2 + near * 0.35 }, (g) => {
      g.save();
      g.beginPath(); g.moveTo(-60, H + 60); curveOn(g, line); g.lineTo(W + 60, H + 60); g.closePath();
      g.clip();
      g.fillStyle = sweep(g, [0, base - H * 0.13, 0, base + H * 0.14], [[0, mixHex(dark, hot, 0.62 * (1 - near) + 0.12)], [0.5, mixHex(deep, dark, 1 - near * 0.6)], [1, deep]]);
      g.fillRect(-60, 0, W + 120, H + 60);
      g.lineWidth = 0.8;
      for (let k = 0; k < 26; k++) {
        g.strokeStyle = rgba(hot, (0.13 - k * 0.0045) * (1 - near * 0.5));
        g.beginPath();
        line.forEach(([x, y], q) => g[q ? 'lineTo' : 'moveTo'](x, y + 5 + k * (3 + near * 5) + s.n.noise(x / 60, k * 0.4 + i) * 5));
        g.stroke();
      }
      g.restore();
      g.beginPath(); g.moveTo(...line[0]); curveOn(g, line);
      const edge = g.createLinearGradient(0, 0, W, 0);
      edge.addColorStop(0, rgba(light, 0)); edge.addColorStop(0.5, rgba(light, 0.75 * (1 - near * 0.7))); edge.addColorStop(1, rgba(light, 0));
      g.strokeStyle = edge; g.lineWidth = 1.6; g.stroke();
      if (i === 1) { const p = line[60 + Math.round((s.r() - 0.5) * 10)]; g.fillStyle = rgba(deep, 0.6); person(g, p[0], p[1] + 3, 50, mixHex(deep, '#000000', 0.5)); }
    });
  }
}
function curveOn(g, pts) {
  g.lineTo(...pts[0]);
  for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  g.lineTo(...pts.at(-1));
}

// ---------- 4. city in the rain ----------

function city(s) {
  const [deep, dark, mid, hot, light] = s.c;
  const { W, H } = s;
  const street = H * 0.7;
  const sky = ramp([[0, deep], [0.55, mixHex(deep, dark, 0.9)], [1, mixHex(mid, hot, 0.3)]]);
  s.layer({ z: 0.02 }, (g) => g.drawImage(field(W, H, 420, (x, y, o) => shade(o, sky, (y / street) ** 1.5 * 1.02 + s.n.fbm(x / 320, y / 130, 5) * 0.28)), 0, 0, W, H));
  const row = (depth, list, count, tall, tone) => {
    const c = canvasOf(W * s.k, H * s.k);
    const g = c.getContext('2d');
    g.scale(s.k, s.k);
    let x = -20;
    let i = 0;
    while (x < W + 20) {
      const w = (W / count) * (0.62 + s.r() * 0.85);
      const e = level(list, (x + w / 2) / W);
      const top = street - tall * (0.22 + 0.86 * e) * (0.86 + s.r() * 0.28);
      g.fillStyle = sweep(g, [0, top, 0, street], [[0, mixHex(deep, tone, depth ? 0.3 : 0.75)], [1, mixHex(depth ? mixHex(deep, tone, 0.6) : tone, hot, 0.1 + 0.2 * (1 - depth))]]);
      g.fillRect(x, top, w + 1, street - top + 2);
      if (s.r() < 0.35) g.fillRect(x + w * (0.3 + s.r() * 0.4), top - 14 - s.r() * 52, 2.4, 70);
      if (s.r() < 0.3) g.fillRect(x + w * 0.2, top - 12, w * 0.4, 14);
      // Lit windows: the busier the bar, the more people awake.
      const cw = 7 + depth * 5;
      const ch = 9 + depth * 7;
      const warm = s.r() < 0.72;
      for (let wy = top + 12; wy < street - 8; wy += ch * 1.55) for (let wx = x + 7; wx < x + w - cw; wx += cw * 1.6) {
        if (s.r() > 0.10 + e * 0.42) continue;
        g.fillStyle = rgba(warm ? (s.r() < 0.2 ? light : hot) : mixHex(mid, light, 0.55), 0.25 + s.r() * 0.75);
        g.fillRect(wx, wy, cw * 0.8, ch);
      }
      x += w;
      i++;
    }
    return c;
  };
  const small = (c) => { const n = canvasOf(W, H); const q = n.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(c, 0, 0, W, H); return n; };
  const back = row(0, s.t.high, 17, H * 0.5, mixHex(dark, mid, 0.5));
  const front = row(1, s.t.energy, 10, H * 0.47, dark);
  s.layer({ z: 0.1 }, (g) => { g.globalAlpha = 0.72; g.drawImage(blurred(small(back), 2), 0, 0, W, H); });
  s.layer({ z: 0.12, blend: 'screen' }, (g) => glow(g, W * 0.5, street, W * 0.8, hot, 0.5, { sy: 0.36 }));
  s.layer({ z: 0.2 }, (g) => g.drawImage(front, 0, 0, W, H));
  s.layer({ z: 0.22, blend: 'screen' }, (g) => g.drawImage(blurred(small(front), 24), 0, 0, W, H));
  // Wet street.
  s.layer({ z: 0.3 }, (g) => {
    g.fillStyle = sweep(g, [0, street, 0, H], [[0, mixHex(dark, hot, 0.2)], [0.35, deep], [1, mixHex(deep, '#000000', 0.5)]]);
    g.fillRect(0, street, W, H - street);
    const wet = blurred(small(front), 4);
    g.save();
    g.beginPath(); g.rect(0, street, W, H - street); g.clip();
    g.globalCompositeOperation = 'screen';
    const strips = 130;
    for (let i = 0; i < strips; i++) {
      const d = i / strips;
      const y = street + d * (H - street);
      const src = street - (d * (H - street)) * 1.35 - 3;
      const wobble = (s.n.noise(i * 0.7, 3) * 5 + s.n.noise(i * 0.13, 8) * 12) * (0.3 + d * 1.7);
      g.globalAlpha = 0.95 * (1 - d) ** 0.8;
      g.drawImage(wet, 0, Math.max(0, src), W, 5, wobble, y, W, (H - street) / strips + 1.5);
    }
    g.restore();
  });
  s.layer({ z: 0.45, blend: 'screen', drift: 0.4 }, (g) => {
    for (let i = 0; i < 40; i++) {
      const c = [hot, hot, light, mixHex(mid, light, 0.35)][Math.floor(s.r() * 4)];
      const r = 10 + s.r() ** 2 * 46;
      const [x, y] = [s.r() * W, street + (s.r() - 0.62) * H * 0.32];
      g.fillStyle = rgba(c, 0.09 + s.r() * 0.2);
      g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
      g.strokeStyle = rgba(c, 0.25); g.lineWidth = 1; g.stroke();
    }
  });
  s.layer({ z: 0.5, rain: true, blend: 'screen' }, (g) => {
    g.lineCap = 'round';
    for (let i = 0; i < 430; i++) {
      const [x, y, len] = [s.r() * W * 1.2 - W * 0.1, s.r() * H * 1.1 - 40, 16 + s.r() ** 2 * 80];
      g.strokeStyle = rgba(light, 0.05 + s.r() * 0.2);
      g.lineWidth = 0.6 + s.r() * 1.3;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - len * 0.16, y + len); g.stroke();
    }
  });
  s.layer({ z: 0.42 }, (g) => { const x = W * (s.r() < 0.5 ? 0.33 : 0.66); umbrella(g, x, H * 0.87, 168, mixHex(deep, '#000000', 0.7), hot, light); glow(g, x, H * 0.865, 90, hot, 0.25, { sy: 0.12 }); });
}

// ---------- 5. currents ----------

function currents(s) {
  const [deep, dark, mid, hot, light] = s.c;
  const { W, H } = s;
  const bg = ramp([[0, mixHex(deep, '#000000', 0.35)], [1, dark]]);
  s.layer({ z: 0.02 }, (g) => g.drawImage(field(W, H, 300, (x, y, o) => shade(o, bg, 0.35 + s.n.fbm(x / 500, y / 500, 3) * 0.8)), 0, 0, W, H));
  const big = Math.max(W, H);
  const lut = [dark, mid, mid, hot, hot, light];
  const swirl = [[W * (0.22 + s.r() * 0.2), H * (0.25 + s.r() * 0.15), 1], [W * (0.6 + s.r() * 0.2), H * (0.55 + s.r() * 0.2), -1]];
  const angle = (x, y) => {
    let a = s.n.fbm(x / 520, y / 520, 3) * 3.4 + 0.35;
    for (const [cx, cy, d] of swirl) { const q = Math.hypot(x - cx, y - cy); a += d * Math.exp(-((q / 260) ** 2)) * (Math.atan2(y - cy, x - cx) * 0 + 2.4); }
    return a;
  };
  // Six passes of threads: the loud bars of the song leave more of them, brighter and longer.
  for (let pass = 0; pass < 4; pass++) s.layer({ z: 0.1 + pass * 0.12, drift: pass * 0.4, blend: pass ? 'screen' : 'source-over' }, (g) => {
    g.lineCap = 'round';
    for (let i = 0; i < 1500; i++) {
      const u = s.r();
      const e = level(s.t.energy, u);
      if (s.r() > 0.25 + e) continue;
      let x = u * (W * 1.2) - W * 0.1;
      let y = s.r() * H * 1.1 - H * 0.05;
      const steps = 18 + Math.floor(s.r() * 40 * (0.4 + e));
      const c = lut[Math.min(5, Math.floor(s.r() * 3 + pass * 0.7 + e * 1.2))];
      g.strokeStyle = rgba(c, (0.12 + 0.35 * s.r()) * (0.5 + pass * 0.17));
      g.lineWidth = 0.5 + s.r() ** 3 * (4.5 - pass * 0.6);
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < steps; k++) { const a = angle(x, y); x += Math.cos(a) * big * 0.0085; y += Math.sin(a) * big * 0.0085; g.lineTo(x, y); }
      g.stroke();
    }
  });
  s.layer({ z: 0.55, blend: 'screen', pulse: 0.8 }, (g) => {
    for (const [i, [at, tall]] of s.t.tune.entries()) {
      let x = (at / 1000) * W;
      let y = H * (0.78 - tall * 0.0055);
      for (let k = 0; k < 10; k++) { const a = angle(x, y); x += Math.cos(a) * 6; y += Math.sin(a) * 6; }
      glow(g, x, y, 26 + (i % 5) * 7, hot, 0.5); glow(g, x, y, 7, '#ffffff', 0.95);
    }
  });
}

// ---------- 6. tropic ----------

function leafBlade(g, x, y, a, len, wide, color, vein, r) {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = color;
  // Fan of narrow leaflets on a bent stem.
  const n = 26;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const px = len * t;
    const py = -Math.sin(t * 1.9) * len * 0.1;
    const l = wide * Math.sin(Math.PI * (0.12 + t * 0.84)) * (0.86 + r() * 0.22);
    for (const side of [1, -1]) {
      const q = side * (1.05 - t * 0.55);
      const [ex, ey] = [px + Math.cos(q) * l, py + Math.sin(q) * l + l * 0.12];
      g.beginPath(); g.moveTo(px - 3, py); g.quadraticCurveTo(px + Math.cos(q * 0.62) * l * 0.55, py + Math.sin(q * 1.2) * l * 0.4, ex, ey); g.quadraticCurveTo(px + Math.cos(q) * l * 0.42, py + Math.sin(q) * l * 0.6 + 4, px + 5, py); g.fill();
    }
  }
  g.strokeStyle = vein; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -len * 0.13, len, -Math.sin(1.9) * len * 0.1); g.stroke();
  g.restore();
}
function broadLeaf(g, x, y, a, size, color, vein) {
  g.save();
  g.translate(x, y); g.rotate(a); g.scale(size, size);
  g.beginPath();
  g.moveTo(0, 0); g.bezierCurveTo(0.18, -0.5, 0.75, -0.55, 1, 0); g.bezierCurveTo(0.75, 0.55, 0.18, 0.5, 0, 0);
  g.fillStyle = color; g.fill();
  // Deep cuts between the veins.
  g.save(); g.clip(); g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 5; i++) for (const side of [1, -1]) {
    const t = 0.24 + i * 0.14;
    g.beginPath(); g.moveTo(t + 0.02, side * 0.10); g.quadraticCurveTo(t + 0.14, side * 0.24, t + 0.2, side * 0.62); g.lineTo(t + 0.27, side * 0.6); g.quadraticCurveTo(t + 0.18, side * 0.22, t + 0.02, side * 0.10); g.fill();
  }
  g.restore();
  g.strokeStyle = vein; g.lineWidth = 0.012; g.beginPath(); g.moveTo(0, 0); g.lineTo(0.97, 0); g.stroke();
  g.lineWidth = 0.005;
  for (let i = 0; i < 6; i++) for (const side of [1, -1]) { const t = 0.14 + i * 0.14; g.beginPath(); g.moveTo(t, 0); g.quadraticCurveTo(t + 0.1, side * 0.14, t + 0.16, side * 0.34); g.stroke(); }
  g.restore();
}
function tropic(s) {
  const [deep, dark, mid, hot, light] = s.c;
  const { W, H } = s;
  const sea = H * 0.66;
  const cx = W * 0.5;
  const R = 208;
  const cy = sea - R * 0.72;
  const sky = ramp([[0, mixHex(dark, mid, 0.35)], [0.45, mid], [0.8, hot], [1, light]]);
  s.layer({ z: 0.02 }, (g) => g.drawImage(field(W, H, 420, (x, y, o) => shade(o, sky, (y / sea) ** 1.15 * 0.98 + s.n.fbm(x / 520, y / 60, 4) * 0.12)), 0, 0, W, H));
  s.layer({ z: 0.06, pulse: 0.5, blend: 'screen' }, (g) => glow(g, cx, cy, R * 2.3, light, 0.55));
  s.layer({ z: 0.07, pulse: 0.5 }, (g) => { g.fillStyle = sweep(g, [0, cy - R, 0, cy + R], [[0, light], [1, mixHex(hot, light, 0.35)]]); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill(); });
  // Sea whose waves are the low end of the song.
  s.layer({ z: 0.15 }, (g) => {
    const lut = ramp([[0, mixHex(mid, hot, 0.35)], [0.35, mixHex(dark, mid, 0.6)], [1, deep]]);
    g.drawImage(field(W, H, 640, (x, y, o) => {
      if (y < sea) { o[3] = 0; return; }
      const d = (y - sea) / (H - sea);
      shade(o, lut, d ** 0.7);
      const beat = level(s.t.low, x / W) * 0.6 + 0.4;
      const wave = Math.sin((y - sea) * (0.62 - d * 0.42) + s.n.fbm(x / 130, y / 26, 3) * 9 * beat);
      const path = Math.exp(-(((x - cx) / (120 + d * 190)) ** 2));
      const k = smooth(0.25, 0.9, wave) * (0.16 + path * 1.05) * (1 - d * 0.45);
      const L = s.rgb[4];
      for (let c = 0; c < 3; c++) o[c] = lerp(o[c], L[c], Math.min(1, k));
    }), 0, 0, W, H);
  });
  // Leaves: as many as instruments play.
  const n = Math.max(9, Math.min(16, s.t.parts.length + 5));
  for (let i = 0; i < n; i++) {
    const near = i / (n - 1);
    const left = i % 2 === 0;
    const down = s.r() < 0.62;
    const x = left ? -30 + s.r() * W * 0.12 : W + 30 - s.r() * W * 0.12;
    const y = down ? H * (0.72 + s.r() * 0.34) : H * (-0.03 + s.r() * 0.2);
    const a = (left ? 0 : Math.PI) + (down ? (left ? -1 : 1) : (left ? 1 : -1)) * (0.25 + s.r() * 0.85);
    const tone = mixHex(mixHex(dark, mid, 0.35), mixHex(deep, '#000000', 0.25), near ** 0.7);
    s.layer({ z: 0.25 + near * 0.5, sway: (left ? 1 : -1) * (0.6 + near), about: [x / W, y / H] }, (g) => {
      const vein = rgba(hot, 0.34 * (1 - near * 0.5));
      if (s.r() < 0.6) leafBlade(g, x, y, a, 420 + s.r() * 190, 150 + s.r() * 50, tone, vein, s.r);
      else broadLeaf(g, x, y, a, 330 + s.r() * 150, tone, vein);
    });
  }
}

export const NIGHT = [
  { id: 'neon', name: 'Horizonte', desc: 'Sol, sierra y rejilla. La sierra es la energía de la canción y cada franja del sol, una sección.', fits: 'synthwave house pop techno', mood: 'noche sol', draw: neon, place: 'abajo', face: 'ancha', finish: 'neon' },
  { id: 'mist', name: 'Bruma', desc: 'Cumbres entre niebla. Cada plano sigue los graves, el centro o los agudos.', fits: 'metal ambient rock mundo', mood: 'bosque lluvia', draw: mist, place: 'arriba', face: 'romana', grain: 0.55 },
  { id: 'eclipse', name: 'Eclipse', desc: 'La corona da la vuelta entera a la canción: donde sube, arde más lejos.', fits: 'orquesta metal ambient', mood: 'noche fuego', draw: eclipse, place: 'abajo', face: 'romana' },
  { id: 'city', name: 'Ciudad mojada', desc: 'Los edificios son los compases y las ventanas, lo llena que está la mezcla.', fits: 'hiphop pop soul house', mood: 'ciudad lluvia noche', draw: city, place: 'arriba', face: 'estrecha' },
  { id: 'currents', name: 'Corrientes', desc: 'Miles de hilos llevados por el viento, más densos donde la canción aprieta.', fits: 'dnb ambient rock techno', mood: 'mar', draw: currents, place: 'abajo', face: 'recta' },
  { id: 'tropic', name: 'Trópico', desc: 'Hojas, sol y un mar que se mueve con el bajo.', fits: 'latin reggae house', mood: 'mar sol', draw: tropic, place: 'centro', face: 'estrecha' },
];
