// How each instrument draws the volume of its notes: a neon tube, a beam of light, bars of wood, a filament…
// p holds the corners of the shape (a, d, s, r and the start), zero is the ground. They all follow the same line.
const TAU = Math.PI * 2;
const path = (g, p, lift = 1, dx = 0) => {
  const z = (y) => p.zero - (p.zero - y) * lift;
  g.beginPath();
  g.moveTo(p.o[0] + dx, p.zero);
  for (const k of ['a', 'd', 's', 'r']) g.lineTo(p[k][0] + dx, z(p[k][1]));
};
/** Height of the line at x. */
function tall(p, x) {
  const list = [p.o, p.a, p.d, p.s, p.r];
  for (let i = 1; i < list.length; i++) {
    const [[x0, y0], [x1, y1]] = [list[i - 1], list[i]];
    if (x <= x1) return x < x0 ? 0 : p.zero - (y0 + ((y1 - y0) * (x - x0)) / Math.max(1e-6, x1 - x0));
  }
  return 0;
}
const stroke = (g, color, width, alpha = 1) => { g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width; g.stroke(); g.globalAlpha = 1; };
const fill = (g, color, alpha) => { g.globalAlpha = alpha; g.fillStyle = color; g.fill(); g.globalAlpha = 1; };
const down = (g, a, b, ...stops) => { const k = g.createLinearGradient(0, a, 0, b); stops.forEach((c, i) => k.addColorStop(i / (stops.length - 1), c)); return k; };
const across = (g, a, b, ...stops) => { const k = g.createLinearGradient(a, 0, b, 0); stops.forEach((c, i) => k.addColorStop(i / (stops.length - 1), c)); return k; };
/** A bright line with its light around. */
const tube = (g, color, core, live, width = 2.4) => { stroke(g, color, width * 5.5, 0.1 + live * 0.14); stroke(g, color, width * 2.6, 0.28 + live * 0.25); stroke(g, core, width, 1); };

export const SKINS = {
  neon(g, p, w, h, s) {
    const c = across(g, p.o[0], p.r[0], '#ff4fd0', '#b06bff', '#3ef0ff');
    // The road in perspective, moving with the sound.
    for (let i = 0; i <= 16; i++) { g.beginPath(); g.moveTo(w / 2 + (i - 8) * w * 0.05, p.zero); g.lineTo(w / 2 + (i - 8) * w * 0.17, h); stroke(g, '#ff4fd0', 1, 0.34); }
    for (let i = 0; i < 5; i++) { const y = p.zero + (h - p.zero) * (((i + (s.t * 0.5) % 1) / 5) ** 1.8); g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); stroke(g, '#ff4fd0', 1, 0.34); }
    path(g, p); fill(g, down(g, 0, p.zero, 'rgb(255 79 208 / .75)', 'rgb(62 240 255 / .04)'), 0.4 + s.level * 0.5);
    path(g, p); tube(g, c, '#fff', s.level + s.hit * 0.4);
  },
  grave(g, p, w, h, s) {
    const n = Math.floor(w / 8);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * (w / n);
      const top = tall(p, x);
      for (let y = 0; y < p.zero - 8; y += 6) { g.fillStyle = y < top ? (y > (p.zero - 14) * 0.82 ? '#ffffff' : y > (p.zero - 14) * 0.5 ? '#c79bff' : '#8a3df0') : '#241a36'; g.globalAlpha = y < top ? 0.72 + s.level * 0.28 : 0.6; g.fillRect(x - w / n / 2 + 1, p.zero - y - 4, w / n - 2, 4); }
    }
    g.globalAlpha = 1;
  },
  prisma(g, p, w, h, s) {
    const c = across(g, p.o[0], p.r[0], '#ff4a4a', '#ffb13d', '#f5ff5c', '#49e88a', '#45b8ff', '#9a6bff');
    path(g, p); fill(g, c, 0.2 + s.level * 0.4);
    for (let i = 5; i > 0; i--) { path(g, p, 1 - i * 0.13); stroke(g, c, 1, 0.5 - i * 0.07); }
    path(g, p); tube(g, c, '#fff', s.level, 1.8);
  },
  pliegue(g, p, w, h, s) {
    for (let i = 12; i >= 0; i--) { const k = 1 - i * 0.07 + Math.sin(s.t * 0.7 + i * 0.6) * 0.012; path(g, p, k, i * 1.6); fill(g, i % 2 ? '#0f8c78' : '#04201d', 0.75); path(g, p, k, i * 1.6); stroke(g, i ? '#48e5c2' : '#ffe9bf', i ? 1 : 2.6, i ? 0.35 + s.level * 0.4 : 1); }
  },
  madera(g, p, w, h, s) {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const x = 10 + ((w - 20) * i) / n;
      const y = Math.max(3, tall(p, x + (w - 20) / n / 2));
      const c = g.createLinearGradient(x, 0, x + (w - 20) / n - 3, 0);
      const lit = 0.55 + s.level * 0.45;
      c.addColorStop(0, `rgb(${150 * lit + 60} ${78 * lit + 30} 34)`); c.addColorStop(0.35, `rgb(${190 * lit + 60} ${120 * lit + 40} 66)`); c.addColorStop(1, '#5a2410');
      g.fillStyle = c; g.beginPath(); g.roundRect(x, p.zero - y, (w - 20) / n - 3, y, [4, 4, 1, 1]); g.fill();
    }
    path(g, p); stroke(g, '#ffe0a8', 1.4, 0.75);
  },
  valvula(g, p, w, h, s) {
    const hot = Math.min(1, 0.35 + s.level + s.hit * 0.4);
    path(g, p); fill(g, down(g, 0, p.zero, 'rgb(255 150 50 / .8)', 'rgb(120 30 0 / .05)'), 0.3 + hot * 0.4);
    // A coiled filament follows the line.
    g.beginPath();
    for (let x = p.o[0]; x <= p.r[0]; x += 1.5) g.lineTo(x, p.zero - tall(p, x) + Math.sin(x * 1.15) * 2.6);
    tube(g, '#ff7a1e', hot > 0.75 ? '#fff3cf' : '#ffc46a', hot, 1.7);
    for (let y = 4; y < h; y += 7) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); stroke(g, '#000', 1, 0.28); }
  },
  cuerda(g, p, w, h, s) {
    for (let i = 0; i < 6; i++) {
      const k = 1 - i * 0.15;
      g.beginPath();
      for (let x = 0; x <= w; x += 3) { const y = tall(p, x) * k; g.lineTo(x, p.zero - y - i * 0 + Math.sin(x * 0.12 + s.t * (30 + i * 4)) * y * 0.045 * Math.min(1, s.level * 2.2)); }
      stroke(g, i < 3 ? '#ffd9a0' : '#e9e4da', 2.8 - i * 0.35, 1 - i * 0.11);
    }
    path(g, p); fill(g, '#ffb861', 0.1 + s.level * 0.25);
  },
  niebla(g, p, w, h, s) {
    for (let i = 0; i < 15; i++) {
      const x = (i + 0.5) * (w / 15);
      const y = tall(p, x);
      const wide = w / 15;
      const c = g.createLinearGradient(0, p.zero - y, 0, p.zero);
      c.addColorStop(0, 'rgb(230 190 255 / .95)'); c.addColorStop(1, 'rgb(130 60 220 / .12)');
      g.globalAlpha = 0.42 + s.level * 0.5 + Math.sin(s.t * 0.8 + i * 1.3) * 0.08;
      g.fillStyle = c; g.beginPath(); g.moveTo(x - wide * 0.42, p.zero); g.lineTo(x - wide * 0.42, p.zero - y * 0.8); g.quadraticCurveTo(x - wide * 0.3, p.zero - y * 0.94, x, p.zero - y); g.quadraticCurveTo(x + wide * 0.3, p.zero - y * 0.94, x + wide * 0.42, p.zero - y * 0.8); g.lineTo(x + wide * 0.42, p.zero); g.fill();
    }
    g.globalAlpha = 1; path(g, p); tube(g, '#c79bff', '#fff', s.level, 1.4);
  },
  clasico(g, p, w, h, s) {
    for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo((w * i) / 10, 0); g.lineTo((w * i) / 10, h); stroke(g, '#ffb14a', 1, i === 5 ? 0.24 : 0.12); }
    for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(0, (h * i) / 5); g.lineTo(w, (h * i) / 5); stroke(g, '#ffb14a', 1, 0.12); }
    path(g, p); fill(g, '#ff9d2e', 0.08 + s.level * 0.25);
    path(g, p); tube(g, '#ff9d2e', '#ffe2a8', s.level + 0.25, 2.2);
  },
  garganta(g, p, w, h, s) {
    for (let i = 9; i >= 0; i--) { const k = 1 - i * 0.1 + Math.sin(s.t * 1.6 - i * 0.7) * 0.025 * (0.4 + s.level); g.beginPath(); g.moveTo(...p.o); g.quadraticCurveTo(p.a[0] - 6, p.zero - (p.zero - p.a[1]) * k, p.a[0], p.zero - (p.zero - p.a[1]) * k); g.quadraticCurveTo((p.a[0] + p.d[0]) / 2, p.zero - (p.zero - p.d[1]) * k, p.d[0], p.zero - (p.zero - p.d[1]) * k); g.lineTo(p.s[0], p.zero - (p.zero - p.s[1]) * k); g.quadraticCurveTo(p.s[0] + (p.r[0] - p.s[0]) * 0.3, p.zero, ...p.r); fill(g, i % 2 ? '#0d6b3a' : '#04200f', 0.62); if (!i) tube(g, '#58ff9c', '#eafff0', s.level, 2); else stroke(g, '#58ff9c', 1, 0.2 + s.level * 0.5); }
  },
};
export function skin(id, g, p, w, h, s, color) {
  if (SKINS[id]) return SKINS[id](g, p, w, h, s);
  path(g, p); stroke(g, color, 2.5);
  path(g, p); fill(g, color, 0.16 + s.level * 0.35);
}
/** A round handle that reads as something to take. */
export function bead(g, [x, y], color) {
  g.beginPath(); g.arc(x, y, 9, 0, TAU); fill(g, color, 0.28);
  g.beginPath(); g.arc(x, y, 5.5, 0, TAU); g.fillStyle = '#fff'; g.fill(); stroke(g, '#0b0714', 1.5, 0.8);
}
