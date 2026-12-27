// Animated faces of «Operador» and «Horizonte»: small pictures of what the sound is doing.
// They draw on a dark, already cleared canvas, keep everything they need between frames and are
// complete still pictures at t = 0.
import { CORNERS, hertz } from '../horizonte.js';
import { ALGORITHMS, algorithmOf, OPS } from '../operador.js';
import { clamp } from '../util.js';
import { treeLayout } from './algorithm.js';

const TAU = Math.PI * 2;

/** Soft round light, painted once per colour. */
const lights = new Map();
export function light(color) {
  let c = lights.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(0.18, color);
  fade.addColorStop(1, 'transparent');
  g.globalAlpha = 0.9;
  g.fillStyle = fade;
  g.fillRect(0, 0, 64, 64);
  lights.set(color, c);
  return c;
}
/** Glossy ball, lit from the top left. */
const balls = new Map();
export function ball(color) {
  let c = balls.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  const body = g.createRadialGradient(36, 32, 4, 48, 48, 46);
  body.addColorStop(0, '#fff');
  body.addColorStop(0.16, color);
  body.addColorStop(0.72, `color-mix(in oklab, ${color}, #0b0818 62%)`);
  body.addColorStop(1, color);
  g.fillStyle = body;
  g.beginPath();
  g.arc(48, 48, 46, 0, TAU);
  g.fill();
  balls.set(color, c);
  return c;
}
function glow(g, color, x, y, r, alpha) {
  g.globalAlpha = clamp(alpha, 0, 1, 0);
  g.drawImage(light(color), x - r, y - r, r * 2, r * 2);
}
function orb(g, color, x, y, r, alpha) {
  g.globalAlpha = alpha;
  g.drawImage(ball(color), x - r, y - r, r * 2, r * 2);
}

/** Live waveform as a line; a calm sine stands in for it when nothing plays. */
function waveLine(g, wave, x, y, w, h, t, level) {
  const n = 72;
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const edge = Math.sin(Math.PI * u);
    const v = wave?.length ? clamp(wave[Math.floor(u * (wave.length - 1))] * 2.2, -1, 1, 0) : 0;
    const rest = Math.sin(u * 15 - t * 1.6) * 0.16 * (1 - level);
    const py = y - (v + rest) * edge * h;
    if (i) g.lineTo(x + u * w, py);
    else g.moveTo(x, py);
  }
  g.stroke();
}

// ---------- Operador ----------

const PUSH = '#b48cff';
/** Places and connections of the last patch; rebuilt only when the routing changes. */
const net = { sum: NaN, x: new Float32Array(OPS), y: new Float32Array(OPS), from: new Uint8Array(OPS * OPS), to: new Uint8Array(OPS * OPS), links: 0, columns: 1 };

function arrange(fm) {
  let sum = 7;
  for (let a = 0; a < OPS; a++) {
    sum = (sum * 31 + (fm.ops[a].out > 0 ? 1 : 0)) % 1e9;
    for (let b = 0; b < OPS; b++) sum = (sum * 31 + (fm.mat[a][b] > 0 ? 1 : 0)) % 1e9;
  }
  if (sum === net.sum) return;
  net.sum = sum;
  net.links = 0;
  for (let a = 0; a < OPS; a++) for (let b = 0; b < OPS; b++) if (fm.mat[a][b] > 0) { net.from[net.links] = a; net.to[net.links++] = b; }
  const n = algorithmOf(fm);
  if (!n) {
    net.columns = 3;
    for (let i = 0; i < OPS; i++) {
      net.x[i] = 0.5 + 0.42 * Math.cos((TAU * i) / OPS - Math.PI / 2);
      net.y[i] = 0.5 + 0.42 * Math.sin((TAU * i) / OPS - Math.PI / 2);
    }
    return;
  }
  const at = treeLayout(ALGORITHMS[n - 1]);
  net.columns = Math.max(...at.map((p) => p.x)) + 1;
  const rows = Math.max(...at.map((p) => p.y)) + 1;
  at.forEach((p, i) => {
    net.x[i] = (p.x + 0.5) / net.columns;
    net.y[i] = 1 - (p.y + 0.5) / rows;
  });
}

/**
 * Six glowing bodies on their algorithm; light runs along the connections.
 * @param {CanvasRenderingContext2D} g
 * @param {{t: number, level: number, wave: Float32Array|null, synth: object, color: string, hit: number}} state
 */
export function drawOperadorFace(g, w, h, { t, level, wave, synth, color, hit }) {
  const { fm } = synth;
  if (!fm) return;
  arrange(fm);
  const bright = synth.fmIndex ?? 1;
  const span = Math.min(w * 0.94, h * 0.44 * Math.max(2, net.columns));
  const left = (w - span) / 2;
  const top = h * 0.05;
  const tall = h * 0.78;
  const size = Math.min(h * 0.1, span / net.columns / 3.1);
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = color;
  g.lineWidth = Math.max(1, h * 0.012);
  g.globalAlpha = 0.45 + 0.4 * level;
  waveLine(g, wave, left, h * 0.91, span, h * 0.08, t, level);

  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < net.links; i++) {
    const a = net.from[i];
    const b = net.to[i];
    const push = clamp(fm.mat[a][b] * fm.ops[a].level * (0.45 + 0.55 * bright), 0, 1, 0);
    const x1 = left + net.x[a] * span;
    const y1 = top + net.y[a] * tall;
    const x2 = left + net.x[b] * span;
    const y2 = top + net.y[b] * tall;
    g.strokeStyle = PUSH;
    g.lineWidth = Math.max(1, size * (0.05 + 0.16 * push));
    g.globalAlpha = 0.25 + 0.4 * push + 0.2 * level;
    if (a === b) {
      const r = size * 0.72;
      const cx = x1 + size * 1.02;
      const cy = y1 - size * 0.86;
      g.beginPath();
      g.arc(cx, cy, r, 0, TAU);
      g.stroke();
      const turn = t * 2.4 + a;
      glow(g, color, cx + Math.cos(turn) * r, cy + Math.sin(turn) * r, size * 0.42, 0.5 + 0.5 * push);
      continue;
    }
    // Loops that climb back up swing outwards, so they never cross the bodies.
    const up = y1 >= y2 - 1;
    const mx = (x1 + x2) / 2 + (up ? size * 2.4 : 0);
    const my = (y1 + y2) / 2;
    g.beginPath();
    g.moveTo(x1, y1);
    g.quadraticCurveTo(mx, my, x2, y2);
    g.stroke();
    for (let k = 0; k < 2; k++) {
      const u = (t * (0.35 + 0.75 * push) + k * 0.5 + i * 0.27 + 0.25) % 1;
      const q = 1 - u;
      glow(g, color, q * q * x1 + 2 * q * u * mx + u * u * x2, q * q * y1 + 2 * q * u * my + u * u * y2, size * (0.32 + 0.4 * push) * (1 + 0.5 * level), (0.35 + 0.65 * push) * Math.sin(Math.PI * u) * (0.65 + 0.35 * level + 0.3 * hit));
    }
  }

  for (let i = 0; i < OPS; i++) {
    const op = fm.ops[i];
    const heard = op.out > 0;
    const tint = heard ? color : PUSH;
    const x = left + net.x[i] * span;
    const y = top + net.y[i] * tall;
    const live = op.level > 0 ? 0.35 + 0.65 * op.level : 0;
    const beat = heard ? level * 0.55 + hit * 0.35 : hit * 0.3 + level * 0.2;
    const r = size * (0.62 + 0.3 * live) * (1 + 0.14 * beat);
    g.globalCompositeOperation = 'lighter';
    if (live) glow(g, tint, x, y, r * (2.3 + beat), 0.22 + 0.2 * live + 0.5 * beat);
    g.globalCompositeOperation = 'source-over';
    orb(g, tint, x, y, r, live ? 1 : 0.28);
    if (!live) continue;
    // A small moon turns faster the higher the operator is tuned.
    const turn = t * (0.5 + Math.min(4, Math.sqrt(op.fixed ? 1 : op.ratio))) + i * 1.3;
    g.strokeStyle = tint;
    g.lineWidth = Math.max(0.8, size * 0.05);
    g.globalAlpha = 0.5;
    g.beginPath();
    g.ellipse(x, y, r * 1.42, r * 0.5, -0.45 + i * 0.3, 0, TAU);
    g.stroke();
    const c = Math.cos(-0.45 + i * 0.3);
    const s = Math.sin(-0.45 + i * 0.3);
    const ox = Math.cos(turn) * r * 1.42;
    const oy = Math.sin(turn) * r * 0.5;
    glow(g, tint, x + ox * c - oy * s, y + ox * s + oy * c, size * 0.3, 0.95);
  }
  g.restore();
}

// ---------- Horizonte ----------

export const LAYER_COLORS = ['#ff9f5a', '#48e5c2', '#8fb4ff', '#ff7ab8'];
const FLAT = 0.42; // the orbit lies down, seen from above the horizon
const spot = new Float32Array(2);

/** Point of the orbit at a moment, written into `out`. */
export function orbitAt(s, turn, out) {
  const a = TAU * turn;
  let dx = 0;
  let dy = 0;
  if (s.orbitShape === 'circulo') { dx = Math.cos(a); dy = Math.sin(a); } else if (s.orbitShape === 'ocho') { dx = Math.sin(a); dy = Math.sin(2 * a); } else if (s.orbitShape === 'linea') dx = Math.cos(a);
  else { dx = Math.sin(a * 1.7 + 1) * 0.6 + Math.sin(a * 2.9) * 0.4; dy = Math.sin(a * 2.1 + 2) * 0.6 + Math.sin(a * 3.3 + 1) * 0.4; }
  out[0] = clamp(s.orbitX + dx * s.orbitSize, -1, 1, 0);
  out[1] = clamp(s.orbitY + dy * s.orbitSize, -1, 1, 0);
}

/** Four layers around the point that mixes them, over a horizon with one band of light per layer. */
export function drawHorizonteFace(g, w, h, { t, level, wave, synth: s, hit, bpm = 120 }) {
  if (!s.hz) return;
  const rate = hertz(s.orbitRate ?? 0.1, s.orbitSync, bpm);
  const cx = w / 2;
  const cy = h * 0.4;
  const rx = Math.min(w * 0.4, h * 0.82);
  const ry = rx * FLAT;
  const size = Math.min(h * 0.11, rx * 0.17);
  orbitAt(s, t * rate, spot);
  const px = spot[0];
  const py = spot[1];
  g.save();
  g.lineCap = 'round';
  g.globalCompositeOperation = 'lighter';

  // Horizon: the band of each layer swells with its share of the mix.
  for (let i = 0; i < CORNERS.length; i++) {
    const layer = s.hz.layers[i];
    if (!layer.on) continue;
    const share = Math.sqrt(((1 + CORNERS[i][0] * px) / 2) * ((1 + CORNERS[i][1] * py) / 2)) * layer.level;
    const y = h * (0.72 + i * 0.065);
    g.strokeStyle = LAYER_COLORS[i];
    g.lineWidth = Math.max(1, h * (0.008 + 0.02 * share));
    g.globalAlpha = 0.18 + 0.75 * share;
    g.beginPath();
    for (let k = 0; k <= 48; k++) {
      const u = k / 48;
      const live = wave?.length ? wave[Math.floor(u * (wave.length - 1))] * 0.12 * share : 0;
      const v = Math.sin(u * (6 + i * 2.3) + t * (0.35 + i * 0.13) + i * 1.9) * (0.014 + 0.05 * share) + live;
      const yy = y - v * h * Math.sin(Math.PI * u);
      if (k) g.lineTo(cx + (u - 0.5) * w * 0.94, yy);
      else g.moveTo(cx - w * 0.47, yy);
    }
    g.stroke();
  }

  // Path of the orbit and the point that travels on it.
  g.strokeStyle = '#8fb4ff';
  g.lineWidth = Math.max(1, h * 0.007);
  g.globalAlpha = 0.28;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  g.stroke();
  if (s.orbitSize > 0.01 && s.orbitShape !== 'azar') {
    g.globalAlpha = 0.75;
    g.beginPath();
    for (let k = 0; k <= 48; k++) {
      orbitAt(s, k / 48, spot);
      if (k) g.lineTo(cx + spot[0] * rx * 0.7, cy + spot[1] * ry * 0.7);
      else g.moveTo(cx + spot[0] * rx * 0.7, cy + spot[1] * ry * 0.7);
    }
    g.stroke();
  }
  const mx = cx + px * rx * 0.7;
  const my = cy + py * ry * 0.7;

  // The layers sway around their corners; near ones are drawn last.
  for (let i = 0; i < CORNERS.length; i++) {
    const layer = s.hz.layers[i];
    const color = LAYER_COLORS[i];
    const share = layer.on ? Math.sqrt(((1 + CORNERS[i][0] * px) / 2) * ((1 + CORNERS[i][1] * py) / 2)) * layer.level : 0;
    const sway = Math.atan2(CORNERS[i][1], CORNERS[i][0]) + Math.sin(t * 0.5 + i * 1.6) * 0.16;
    const x = cx + Math.cos(sway) * rx;
    const y = cy + Math.sin(sway) * ry - Math.sin(t * 0.8 + i) * h * 0.012;
    const r = size * (0.5 + 0.85 * share) * (1 + 0.12 * hit * share) * (CORNERS[i][1] > 0 ? 1.12 : 0.9);
    g.globalCompositeOperation = 'lighter';
    if (share > 0) {
      g.strokeStyle = color;
      g.lineWidth = Math.max(0.8, size * 0.22 * share);
      g.globalAlpha = 0.15 + 0.55 * share;
      g.beginPath();
      g.moveTo(mx, my);
      g.lineTo(x, y);
      g.stroke();
      glow(g, color, x, y, r * (2.4 + 1.3 * level * share), 0.2 + 0.5 * share + 0.4 * level * share);
    }
    g.globalCompositeOperation = 'source-over';
    orb(g, color, x, y, r, layer.on ? 1 : 0.22);
  }
  g.globalCompositeOperation = 'lighter';
  glow(g, '#dfe8ff', mx, my, size * (1.1 + 0.7 * level + 0.5 * hit), 1);
  g.restore();
}
