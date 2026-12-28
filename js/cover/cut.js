// Cut and printed paper: torn edges, sheets with their shadow, dots of ink and the label of the title.
import { paper, rgba, TAU } from './paint.js';

export function torn(s, x, y, w, h, rough = 9, seed = 0) {
  const pts = [];
  const side = (x0, y0, x1, y1, n) => { for (let i = 0; i < n; i++) { const t = i / n; const k = s.n.fbm(seed + (x0 + (x1 - x0) * t) / 40, seed + (y0 + (y1 - y0) * t) / 40, 4) * rough * 2.6; const [dx, dy] = [y1 - y0, x0 - x1]; const l = Math.hypot(dx, dy); pts.push([x0 + (x1 - x0) * t + (dx / l) * k, y0 + (y1 - y0) * t + (dy / l) * k]); } };
  side(x, y, x + w, y, 60); side(x + w, y, x + w, y + h, 60); side(x + w, y + h, x, y + h, 60); side(x, y + h, x, y, 60);
  return pts;
}
export function sheet(g, k, pts, color, shadow = 1) {
  const path = () => { g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); };
  g.save(); g.shadowColor = rgba('#000000', 0.42 * shadow); g.shadowBlur = 24 * k; g.shadowOffsetY = 9 * k; g.shadowOffsetX = 4 * k; g.fillStyle = color; path(); g.fill(); g.restore();
  return path;
}
/** A picture printed as dots of one ink. */
export function halftone(g, tone, x, y, w, h, { ink, cell = 7, angle = 0.4, gain = 1, invert = false, fitTo = 0.5 }) {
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
/** Torn strip of paper glued under the letters, as if the title had been cut from another page. */
export function label(s, color, tilt = 0) {
  if (!s.text) return;
  const { x, y, w, h } = s.text;
  s.layer({ z: 0.5 }, (g, k) => {
    g.translate(x + w / 2, y + h / 2); g.rotate(tilt); g.translate(-x - w / 2, -y - h / 2);
    const path = sheet(g, k, torn(s, x - 34, y - 28, w + 68, h + 56, 5, 71), color);
    g.save(); path(); g.clip(); g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.7; g.drawImage(paper(s.W, s.H, s.n, '#808080', 2, 700), 0, 0, s.W, s.H); g.restore();
  });
}
