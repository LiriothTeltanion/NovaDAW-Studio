// Windows of the synthesizers. Each one draws what the instrument really does, moves with its live sound and is a
// control in itself: dragging on the picture changes the two settings that define it.
import { asset } from '../../assets.js';
import { SYNTHS } from '../../engines.js';
import { takeToBuffer } from '../../store.js';
import { sampleAudio } from '../../samples.js';
import { MACROS, macroValue, specOf, USES } from '../../soundlab.js';
import { MORE, turnMacro } from '../../macros.js';
import { clamp } from '../../util.js';
import { edit, el, fmt, knob, redraw } from '../controls.js';
import { bringSamples, sampleById, useSample } from '../samples.js';
import { cabinet } from './cabinet.js';
import { CABINET } from './cabinet-plan.js';
import { chordKeys } from './chord-keys.js';
import { finishing } from './finish.js';
import { envelope } from './parts.js';
import { relief } from './relief.js';
import { registerPlugin, stage } from './window.js';

const TAU = Math.PI * 2;
/** Height of each guitar string in the picture (0–1). */
const STRING = (i) => 0.479 + (i - 2.5) * 0.056;
const at = (wave, x) => (wave ? wave[Math.min(wave.length - 1, Math.floor(x * wave.length))] : 0);
/** Soft light without shadowBlur, which is slow on big canvases. */
function glow(g, x, y, r, color, alpha = 1) {
  const k = g.createRadialGradient(x, y, 0, x, y, r);
  k.addColorStop(0, color);
  k.addColorStop(1, 'transparent');
  g.globalAlpha = alpha;
  g.fillStyle = k;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.globalAlpha = 1;
}
function line(g, n, fn, color, width = 2, alpha = 1) {
  g.globalAlpha = alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (let i = 0; i <= n; i++) { const [x, y] = fn(i / n); i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
  g.globalAlpha = 1;
}
const mix = (a, b, x) => a + (b - a) * x;

/** Draw functions: (g, w, h, state, synth values, colour, track). */
const DRAW = {
  // Seven suns over the sea outside the window, one per stacked voice, opening as the stereo width grows.
  neon(g, w, h, s, y, c) {
    const voices = Math.round(y.voices ?? 7);
    const horizon = h * 0.757;
    const bright = clamp(Math.log(y.cutoff / 300) / Math.log(40), 0, 1, 0.5);
    g.globalCompositeOperation = 'lighter';
    glow(g, w / 2, horizon, w * 0.46, '#ff2e9a', 0.16 + bright * 0.2 + s.level * 0.35);
    g.globalCompositeOperation = 'source-over';
    const order = Array.from({ length: voices }, (_, i) => i).sort((a, b) => Math.abs(b - (voices - 1) / 2) - Math.abs(a - (voices - 1) / 2));
    for (const i of order) {
      const k = voices === 1 ? 0 : (i / (voices - 1)) * 2 - 1;
      const x = w / 2 + k * (0.05 + y.spread * 0.37) * w + Math.sin(s.t * (0.5 + i * 0.13) + i) * 3;
      const r = h * (0.17 + 0.085 * (1 - Math.abs(k))) * (1 + s.level * 0.16);
      const cy = horizon - r * (0.72 + 0.12 * Math.sin(s.t * 0.4 + i));
      const hot = i % 2 ? '#ff5fd2' : c;
      glow(g, x, cy, r * 2.1, hot, 0.16 + 0.3 * bright + 0.3 * s.level);
      g.save();
      g.beginPath();
      g.rect(0, 0, w, horizon);
      g.clip();
      g.beginPath();
      g.arc(x, cy, r, 0, TAU);
      const sun = g.createLinearGradient(0, cy - r, 0, cy + r * 0.8);
      sun.addColorStop(0, '#fff3c9');
      sun.addColorStop(0.28, i % 2 ? '#ff9ee4' : '#9ff6ff');
      sun.addColorStop(0.66, hot);
      sun.addColorStop(1, '#4c1bb0');
      g.fillStyle = sun;
      g.fill();
      g.clip();
      g.fillStyle = 'rgb(18 4 48 / .82)';
      for (let b = 0; b < 6; b++) g.fillRect(x - r, cy + r * (0.02 + b * 0.155), r * 2, r * (0.018 + b * 0.011));
      g.restore();
      // Its reflection, broken by the waves.
      for (let b = 0; b < 13; b++) {
        const d = b / 13;
        const half = r * (1 - d * 0.72) * (0.55 + 0.45 * Math.sin(b * 2.1 + s.t * 2.4 + i));
        g.fillStyle = hot;
        g.globalAlpha = (1 - d) * (0.2 + s.level * 0.4);
        g.fillRect(x - half, horizon + d * (h - horizon), half * 2, 1.7);
      }
      g.globalAlpha = 1;
    }
    line(g, 180, (k) => [k * w, h * 0.2 - at(s.wave, k) * h * 0.3], '#ffffff', 1.6, s.level * 0.8);
  },
  // The fall of the 808 on the display: how far and how fast the pitch drops.
  grave(g, w, h, s, y, c) {
    for (let i = 1; i < 8; i++) { line(g, 1, (k) => [(i / 8) * w, k * h], c, 1, 0.12); line(g, 1, (k) => [k * w, (i / 8) * h], c, 1, 0.12); }
    const fall = (k) => 0.12 + Math.exp((-k * 0.5) / Math.max(0.01, y.punchTime)) * y.punch * 0.78;
    const z = (k) => h * 0.93 - fall(k) * h * 0.95;
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, c);
    f.addColorStop(1, 'transparent');
    g.fillStyle = f;
    g.globalAlpha = 0.32 + s.level * 0.3;
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= 80; i++) g.lineTo((i / 80) * w, z(i / 80));
    g.lineTo(w, h);
    g.fill();
    g.globalAlpha = 1;
    line(g, 120, (k) => [k * w, z(k)], c, 7, 0.25);
    line(g, 120, (k) => [k * w, z(k)], '#e9dcff', 2.4);
    const k = (s.t * 0.55) % 1;
    glow(g, k * w, z(k), 22, '#ffffff', 0.5 + s.level * 0.5);
    line(g, 160, (x) => [x * w, h * 0.5 + at(s.wave, x) * h * 0.46], '#ffffff', 1.5, 0.12 + s.level * 0.75);
  },
  // The carrier leaves the lens as one ray, crosses the crystal and comes out split by the modulator.
  prisma(g, w, h, s, y, c) {
    const [lx, ly, ix, iy, ox, oy] = [w * 0.128, h * 0.31, w * 0.235, h * 0.455, w * 0.385, h * 0.44];
    g.globalCompositeOperation = 'lighter';
    const power = 0.4 + s.level * 0.6;
    for (const [wide, alpha] of [[13, 0.1], [5, 0.3], [1.8, 1]]) { line(g, 40, (k) => [mix(lx, ix, k), mix(ly, iy, k) + Math.sin(k * 20 - s.t * 9) * s.level * 3], '#dff6ff', wide, alpha * power); line(g, 1, (k) => [mix(ix, ox, k), mix(iy, oy, k)], '#cfefff', wide * 1.5, alpha * power * 0.7); }
    const rays = Math.min(17, 7 + Math.round(y.ratio));
    const open = 0.1 + y.index * 0.75 + y.mix2 * 0.12;
    for (let i = 0; i < rays; i++) {
      const k = i / (rays - 1) - 0.5;
      const ink = `hsl(${(k + 0.5) * 285} 100% 62%)`;
      const path = (x) => [mix(ox, w * 1.01, x), oy + k * open * h * 0.95 * x * (0.25 + x) + Math.sin(x * (10 + y.ratio * 6) - s.t * 8 + i * 0.7) * (0.6 + s.level * 13) * y.index * x];
      for (const [wide, alpha] of [[11, 0.07], [4, 0.2], [1.5, 0.85]]) line(g, 60, path, ink, wide, alpha * (0.45 + s.level * 0.55));
    }
    glow(g, ox, oy, h * 0.13, '#ffffff', 0.35 + s.level * 0.5 + s.hit * 0.3);
    glow(g, lx, ly, h * 0.08, '#bfeaff', 0.5 + s.level * 0.5);
    for (let i = 0; i < 24; i++) { const k = (i * 0.618 + s.t * 0.02) % 1; g.globalAlpha = 0.25 + 0.3 * Math.sin(i + s.t); g.fillStyle = '#cfe9ff'; g.fillRect(w * (0.45 + 0.55 * k), h * ((i * 0.377) % 0.8), 1.4, 1.4); }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  },
  // The whole wavetable in relief, with the frame that sounds lit up.
  pliegue(g, w, h, s, y, c) {
    const now = clamp(y.morph + y.morphEnv * s.hit * 0.5, 0, 1, 0);
    const shape = { sierra: (x, m) => (x * 2 - 1) * (1 - m) + Math.sin(x * TAU) * m, hueco: (x, m) => (x < 0.5 - m * 0.4 ? 0.9 : -0.9), voz: (x, m) => Math.sin(x * TAU) * 0.5 + Math.sin(x * TAU * (2 + m * 6)) * 0.45, metal: (x, m) => Math.sin(x * TAU + Math.sin(x * TAU * 3) * m * 4), digital: (x, m) => Math.round(Math.sin(x * TAU) * (6 - m * 5)) / (6 - m * 5), tubos: (x, m) => Math.sin(x * TAU) * 0.6 + Math.sin(x * TAU * 4) * m * 0.5 }[y.table] ?? ((x) => Math.sin(x * TAU));
    const n = 26;
    for (let i = n - 1; i >= 0; i--) {
      const m = i / (n - 1);
      const near = Math.max(0, 1 - Math.abs(m - now) * 9);
      const y0 = mix(h * 0.86, h * 0.26, m);
      const x0 = mix(w * 0.06, w * 0.24, m);
      const wide = mix(w * 0.7, w * 0.6, m);
      const tall = h * (0.13 + near * 0.05 * (1 + s.level * 2));
      line(g, 80, (x) => [x0 + x * wide, y0 - shape(x, m) * tall - near * at(s.wave, x) * 20], near > 0.02 ? '#ffffff' : c, near > 0.02 ? 2.6 : 1.1, 0.18 + (1 - m) * 0.25 + near * 0.7);
    }
    g.fillStyle = c;
    glow(g, mix(w * 0.78, w * 0.86, now), mix(h * 0.86, h * 0.26, now), 26, c, 0.9);
  },
  // Bars you can hit with the mouse, on the maker's bench. The material changes what they are made of.
  madera(g, w, h, s, y, c, t, ctx) {
    const n = 13;
    const look = { marimba: ['#c06a3a', '#5b2413', true], balafon: ['#a8743c', '#4a2c12', true], kalimba: ['#f0f3f6', '#7f8a94', false], vibrafono: ['#fff1c4', '#a88434', false], campana: ['#ffe7a0', '#8d6420', false], pailas: ['#dfe9f2', '#5f7488', false], vidrio: ['#d9fbff', '#4fb4cf', false] }[y.material] ?? ['#c06a3a', '#5b2413', true];
    if (!ctx.wood) { ctx.wood = new Image(); ctx.wood.src = asset('art/ui/material-palisandro.webp'); }
    for (let i = 0; i < n; i++) {
      const hit = ctx.bars[i];
      const bw = (w / n) * 0.8;
      const x = (i + 0.1) * (w / n);
      const tall = h * mix(0.94, 0.52, i / (n - 1));
      const top = (h - tall) / 2 + Math.sin(s.t * 55) * hit * 2.5;
      g.fillStyle = 'rgb(0 0 0 / .5)';
      g.beginPath();
      g.roundRect(x + 5, top + 9, bw, tall, 8);
      g.fill();
      if (hit > 0.02) glow(g, x + bw / 2, h / 2, h * 0.5, c, hit * 0.8);
      g.save();
      g.beginPath();
      g.roundRect(x, top, bw, tall, y.material === 'kalimba' ? bw / 2 : 7);
      g.clip();
      const f = g.createLinearGradient(x, 0, x + bw, 0);
      f.addColorStop(0, look[1]);
      f.addColorStop(0.28, look[0]);
      f.addColorStop(0.55, look[0]);
      f.addColorStop(1, look[1]);
      g.fillStyle = f;
      g.fillRect(x, top, bw, tall);
      if (look[2] && ctx.wood.complete && ctx.wood.naturalWidth) { g.globalAlpha = 0.5; g.globalCompositeOperation = 'overlay'; g.translate(x, top); g.rotate(Math.PI / 2); g.drawImage(ctx.wood, i * 22, 40 * (i % 5), 330, 120, 0, -bw, tall, bw); }
      g.restore();
      const shine = g.createLinearGradient(0, top, 0, top + tall);
      shine.addColorStop(0, 'rgb(255 255 255 / .55)');
      shine.addColorStop(0.06, 'rgb(255 255 255 / .06)');
      shine.addColorStop(0.5, `rgb(255 255 255 / ${0.1 + hit * 0.5})`);
      shine.addColorStop(0.94, 'rgb(0 0 0 / .08)');
      shine.addColorStop(1, 'rgb(0 0 0 / .5)');
      g.fillStyle = shine;
      g.beginPath();
      g.roundRect(x, top, bw, tall, y.material === 'kalimba' ? bw / 2 : 7);
      g.fill();
      for (const k of [0.2, 0.8]) { const z = top + tall * k; g.fillStyle = '#1a0d06'; g.beginPath(); g.arc(x + bw / 2, z, 4, 0, TAU); g.fill(); g.fillStyle = '#e8c777'; g.beginPath(); g.arc(x + bw / 2 - 1, z - 1, 2, 0, TAU); g.fill(); }
      ctx.bars[i] *= 0.94;
    }
    line(g, 160, (k) => [k * w, h / 2 + at(s.wave, k) * h * 0.4], '#ffffff', 1.4, s.level * 0.5);
  },
  // The cloth of the amplifier: the sound pushes light through the weave.
  valvula(g, w, h, s, y, c) {
    g.globalCompositeOperation = 'lighter';
    glow(g, w * 0.27, h * 0.5, h * 0.75, '#ffb060', 0.06 + s.level * 0.3);
    glow(g, w * 0.73, h * 0.5, h * 0.75, '#ffb060', 0.06 + s.level * 0.3);
    for (const [wide, alpha] of [[12, 0.1], [4.5, 0.25], [1.6, 0.95]]) line(g, 220, (k) => [k * w, h * 0.5 + Math.tanh(at(s.wave, k) * 3) * h * 0.4], '#ffd9a0', wide, alpha * (0.18 + s.level * 0.8));
    g.globalCompositeOperation = 'source-over';
  },
  // Six strings over the sound hole; run the mouse across them to strum.
  cuerda(g, w, h, s, y, c, t, ctx) {
    const steel = !/nylon|nailon/i.test(t.preset ?? '');
    for (let i = 0; i < 6; i++) {
      const shake = ctx.bars[i] + s.level * 0.16;
      const y0 = h * STRING(i);
      const wide = mix(w * 0.0075, w * 0.0026, i / 5);
      const path = (dy) => (k) => [k * w, y0 + dy + Math.sin(k * Math.PI) * Math.sin(s.t * (70 + i * 13)) * shake * h * 0.022];
      line(g, 60, path(h * 0.02), '#1a0a02', wide * 1.3, 0.4);
      if (shake > 0.05) { line(g, 60, (k) => [k * w, y0 + Math.sin(k * Math.PI) * shake * h * 0.024], '#fff4dc', wide, 0.28); line(g, 60, (k) => [k * w, y0 - Math.sin(k * Math.PI) * shake * h * 0.024], '#fff4dc', wide, 0.28); }
      const wound = i < 3 || (!steel && i < 3);
      line(g, 60, path(0), wound ? '#7c5a33' : steel ? '#8c939b' : '#d8cfb8', wide);
      line(g, 60, path(-wide * 0.22), wound ? '#f3d9a4' : '#ffffff', wide * 0.36, 0.95);
      if (wound) { g.strokeStyle = 'rgb(40 20 5 / .5)'; g.lineWidth = 0.8; g.beginPath(); for (let x = 0; x < w; x += 3.2) { const z = path(0)(x / w)[1]; g.moveTo(x, z - wide / 2); g.lineTo(x + 1.2, z + wide / 2); } g.stroke(); }
      ctx.bars[i] *= 0.955;
    }
    glow(g, w * 0.716, h * 0.479, h * 0.33, '#ffcf8a', s.level * 0.35);
  },
  // Partials floating in the nave: colour is their light, blur their edge.
  niebla(g, w, h, s, y, c) {
    const hue = mix(255, 335, y.color);
    g.globalCompositeOperation = 'lighter';
    glow(g, w / 2, h * 0.5, h * (0.4 + s.level * 0.25), `hsl(${hue} 90% 60%)`, 0.2 + y.color * 0.2 + s.level * 0.35);
    for (let i = 0; i < 70; i++) {
      const a = i * 2.399 + s.t * (0.05 + (i % 5) * 0.012) * (i % 2 ? 1 : -1);
      const d = Math.sqrt(i / 70);
      const x = w / 2 + Math.cos(a) * d * w * 0.27;
      const z = h * 0.47 + Math.sin(a * 1.07) * d * h * 0.36;
      const beat = 0.5 + 0.5 * Math.sin(s.t * 1.7 + i * 1.3);
      const r = h * (0.016 + y.blur * 0.085) * (0.7 + beat * 0.5 + s.level * 0.5);
      glow(g, x, z, r * 2, `hsl(${hue + (i % 9) * 9 - 30} 95% ${58 + y.color * 20}%)`, 0.14 + (1 - y.blur) * 0.24 + s.level * 0.1);
      if (y.blur < 0.8) glow(g, x, z, 3.2, '#ffffff', (1 - y.blur) * (0.4 + beat * 0.6));
      glow(g, x, h * 0.93 + (h * 0.93 - z) * 0.06, r * 1.6, `hsl(${hue} 90% 60%)`, 0.05 + s.level * 0.08);
    }
    for (let i = 0; i < 4; i++) for (const [wide, alpha] of [[8, 0.05], [1.4, 0.55]]) line(g, 110, (k) => [w * mix(0.2, 0.8, k), h * (0.36 + i * 0.075) + Math.sin(k * 7 + s.t * (0.5 + i * 0.2)) * h * 0.035 + at(s.wave, k) * h * 0.2], `hsl(${hue + i * 18} 95% 78%)`, wide, alpha * (0.3 + s.level * 0.7));
    g.globalCompositeOperation = 'source-over';
  },
  // Oscilloscope behind, filter curve in front.
  clasico(g, w, h, s, y, c) {
    for (let i = 1; i < 12; i++) line(g, 1, (k) => [(i / 12) * w, k * h], c, 1, 0.09);
    for (let i = 1; i < 6; i++) line(g, 1, (k) => [k * w, (i / 6) * h], c, 1, 0.09);
    line(g, 220, (k) => [k * w, h * 0.5 - at(s.wave, k) * h * 0.44], '#ffffff', 1.6, 0.25 + s.level * 0.6);
    const f0 = Math.log(y.cutoff / 40) / Math.log(400);
    const q = y.resonance;
    const curve = (k) => {
      const d = (k - f0) * 8;
      const low = 1 / (1 + Math.exp(d * 2.2));
      const bump = Math.min(1.4, q * 0.11) * Math.exp(-(d * d) * 1.6);
      const base = { highpass: 1 - low, bandpass: Math.exp(-(d * d) * 0.5), notch: 1 - Math.exp(-(d * d) * 3) }[y.filterType] ?? low;
      return base * 0.62 + bump * 0.3;
    };
    g.fillStyle = c;
    g.globalAlpha = 0.2;
    g.beginPath();
    g.moveTo(0, h);
    for (let i = 0; i <= 120; i++) g.lineTo((i / 120) * w, h * 0.94 - curve(i / 120) * h * 0.82);
    g.lineTo(w, h);
    g.fill();
    g.globalAlpha = 1;
    line(g, 160, (k) => [k * w, h * 0.94 - curve(k) * h * 0.82], c, 3);
    glow(g, f0 * w, h * 0.94 - curve(f0) * h * 0.82, 30, c, 0.8);
  },
  // A mouth of light at the end of the throat: its shape is the vowel, its size the voice.
  garganta(g, w, h, s, y, c) {
    const [cx, cy] = [w * 0.513, h * 0.509];
    const open = { a: [1, 1], e: [1.3, 0.6], i: [1.5, 0.32], o: [0.8, 0.95], u: [0.55, 0.52] }[y.vowel] ?? [1, 0.85];
    const r = h * 0.15 * mix(1.3, 0.75, clamp((y.formant - 0.7) / 0.8, 0, 1, 0.5));
    g.globalCompositeOperation = 'lighter';
    glow(g, cx, cy, h * (0.3 + s.level * 0.35), '#d8ffb0', 0.15 + y.brightness * 0.25 + s.level * 0.45);
    for (let i = 7; i > 0; i--) {
      const k = i / 7;
      const lips = (a) => { const e = 1 + 0.05 * Math.sin(a * 6 + s.t * 2 + i) + at(s.wave, (a / TAU) % 1) * 0.5; return [cx + Math.cos(a) * r * open[0] * (0.6 + k * 1.3) * e, cy + Math.sin(a) * r * open[1] * (0.35 + k * 1.05 + s.level * 0.55) * e]; };
      line(g, 72, (x) => lips(x * TAU), `hsl(${70 + k * 75} 100% ${45 + y.brightness * 30}%)`, 1.4 + (1 - k) * 3, (0.75 - k * 0.5) * (0.5 + s.level));
    }
    const n = Math.round(y.breath * 90);
    for (let i = 0; i < n; i++) { const k = (i * 0.618 + s.t * (0.25 + s.level * 0.4)) % 1; glow(g, cx + Math.cos(i * 2.4) * k * w * 0.42, cy + Math.sin(i * 2.4) * k * h * 0.44, 3 + k * 3, '#f4ffe0', (1 - k) * 0.6); }
    g.globalCompositeOperation = 'source-over';
  },
  // The user's own audio on the display of the machine.
  muestra(g, w, h, s, y, c, t, ctx) {
    for (let i = 1; i < 16; i++) line(g, 1, (k) => [(i / 16) * w, k * h], c, 1, i % 4 ? 0.1 : 0.25);
    const { shape } = ctx;
    if (!shape) { g.fillStyle = '#cfe0f0'; g.font = `600 ${Math.max(12, h * 0.1)}px "Segoe UI", system-ui`; g.textAlign = 'center'; g.fillText('Arrastra aquí un sample del explorador', w / 2, h * 0.47); g.globalAlpha = 0.7; g.font = `${Math.max(11, h * 0.08)}px "Segoe UI", system-ui`; g.fillText('o elige uno en la columna de la derecha', w / 2, h * 0.63); g.globalAlpha = 1; return; }
    const n = shape.length;
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#ffffff');
    f.addColorStop(0.5, c);
    f.addColorStop(1, '#ffffff');
    g.fillStyle = f;
    for (let i = 0; i < n; i++) { const tall = Math.max(1.5, shape[i] * h * 0.86); g.globalAlpha = 0.5 + shape[i] * 0.4; g.fillRect((i / n) * w, (h - tall) / 2, w / n - 0.8, tall); }
    g.globalAlpha = 1;
    line(g, 160, (k) => [k * w, h / 2 + at(s.wave, k) * h * 0.46], '#ffd27a', 2, 0.15 + s.level * 0.8);
  },
};

/** What dragging on the picture changes: across and up. [setting, name] */
const XY = {
  neon: [['spread', 'Apertura'], ['cutoff', 'Brillo']], grave: [['punchTime', 'Caída del golpe'], ['punch', 'Golpe']], prisma: [['ratio', 'Proporción'], ['index', 'Modulación']], pliegue: [['morphEnv', 'Viaje'], ['morph', 'Forma']],
  valvula: [['cutoff', 'Brillo'], ['fx.amp', 'Distorsión']], niebla: [['color', 'Luz'], ['blur', 'Bruma']], clasico: [['cutoff', 'Corte'], ['resonance', 'Resonancia']], garganta: [['formant', 'Tamaño'], ['brightness', 'Brillo']], muestra: [['attack', 'Entrada'], ['cutoff', 'Brillo']],
};
const LOG = new Set(['cutoff', 'attack', 'punchTime', 'ratio']);
/** Where the live picture goes inside the illustration (0–1), and what moves outside of it. */
const ZONE = {
  neon: [0.043, 0.098, 0.957, 0.802, 0.09], grave: [0.512, 0.148, 0.953, 0.82, 0.02], prisma: [0, 0, 1, 1, 0], pliegue: [0.078, 0.262, 0.924, 0.702, 0.06],
  madera: [0.14, 0.1, 0.86, 0.76, 0], valvula: [0.043, 0.492, 0.955, 0.925, 0.01], cuerda: [0, 0, 1, 1, 0], niebla: [0, 0, 1, 1, 0],
  clasico: [0.083, 0.156, 0.92, 0.795, 0.03], garganta: [0, 0, 1, 1, 0], muestra: [0.22, 0.314, 0.784, 0.645, 0.015],
};
/** Controls drawn in the illustration that really turn: centre, radius in widths, and the control they move. */
const SPOTS = {
  neon: [[0.101, 0.912, 0.042, 'Calor'], [0.899, 0.912, 0.042, 'Espacio']],
  // The rim of the speaker and the two lenses keep still: only their light moves. With a colour, the thing itself lights up.
  grave: [[0.26, 0.493, 0.205, 'Calor', true]],
  prisma: [[0.072, 0.29, 0.052, 'Eco', true], [0.062, 0.925, 0.06, 'Espacio', true]],
  pliegue: [[0.048, 0.25, 0.045, 'Conjunto', '#5dffc0'], [0.945, 0.64, 0.045, 'Espacio', '#5dffc0']],
  madera: [[0.062, 0.818, 0.05, 'Calor'], [0.101, 0.935, 0.05, 'Espacio']],
  valvula: [[0.196, 0.28, 0.052, 'Calor', '#ff9a3a'], [0.4, 0.28, 0.052, 'Conjunto', '#ff9a3a'], [0.604, 0.28, 0.052, 'Eco', '#ff9a3a'], [0.804, 0.28, 0.052, 'Espacio', '#ff9a3a']],
  niebla: [[0.09, 0.86, 0.06, 'Eco', '#ffb45e'], [0.91, 0.86, 0.06, 'Espacio', '#ffb45e']],
};
/** Where the keyboard drawn in the picture becomes seven chords. */
const CHORDS = { neon: [0.2575, 0.868, 0.489, 0.13] };
/** Where the light of the sound burns in each picture. */
const LAMP = { neon: [0.5, 0.5], grave: [0.26, 0.49], prisma: [0.38, 0.44], pliegue: [0.5, 0.48], madera: [0.5, 0.45], valvula: [0.5, 0.33], cuerda: [0.716, 0.479], niebla: [0.5, 0.45], clasico: [0.5, 0.5], garganta: [0.513, 0.509], muestra: [0.5, 0.48] };
const AROUND = {
  // The rings of the throat breathe with the voice.
  garganta(g, w, h, s, y, c, art) {
    if (!art || s.level < 0.02) return;
    const [cx, cy] = [w * 0.513, h * 0.509];
    for (const [r, k] of [[0.47, 0.05], [0.3, 0.09], [0.17, 0.14]]) {
      g.save();
      g.beginPath();
      g.arc(cx, cy, r * h, 0, TAU);
      g.clip();
      g.globalAlpha = 0.7;
      g.translate(cx, cy);
      g.scale(1 + k * s.level, 1 + k * s.level);
      g.translate(-cx, -cy);
      g.drawImage(art, 0, 0, w, h);
      g.restore();
    }
  },
  // The reels turn while there is sound.
  muestra(g, w, h, s, y, c, art) {
    s.turn = (s.turn ?? 0) + s.level * 0.09;
    if (!art || !s.turn) return;
    for (const x of [0.112, 0.889]) {
      g.save();
      g.translate(x * w, h * 0.46);
      g.beginPath();
      g.arc(0, 0, w * 0.088, 0, TAU);
      g.clip();
      g.rotate(s.turn);
      g.translate(-x * w, -h * 0.46);
      g.drawImage(art, 0, 0, w, h);
      g.restore();
    }
  },
  // Each valve warms up with the gain and flashes with the attack.
  valvula(g, w, h, s, y, c, art, t) {
    g.globalCompositeOperation = 'lighter';
    [0.196, 0.4, 0.604, 0.804].forEach((x, i) => {
      const heat = clamp(t.fx.amp * 0.55 + s.level * 0.8 + s.hit * 0.3 + Math.sin(s.t * 17 + i * 2.1) * 0.03, 0, 1.4, 0);
      glow(g, x * w, h * 0.34, h * 0.21, '#ff8a2a', heat * 0.55);
      glow(g, x * w, h * 0.36, h * 0.07, '#fff0c0', heat * 0.5);
    });
    g.globalCompositeOperation = 'source-over';
  },
  // The lamps blink at the pace of the two slow oscillators and the meter of the sound; the jacks catch their light.
  clasico(g, w, h, s, y) {
    const { lfo2Rate = 0.5 } = y.craft ?? {};
    const beat = (rate, k) => 0.5 + 0.5 * Math.sin(s.t * TAU * rate + k);
    g.globalCompositeOperation = 'lighter';
    [0.4355, 0.5, 0.5635].forEach((x, i) => {
      const up = i === 0 ? beat(y.lfoRate ?? 1, 0) : i === 1 ? beat(lfo2Rate, 1) : s.hit;
      const low = clamp(s.level * 3 - i, 0, 1, 0);
      glow(g, x * w, h * 0.056, w * 0.03, '#ffa63d', up * 0.95);
      glow(g, x * w, h * 0.902, w * 0.03, '#ffa63d', low);
      glow(g, x * w, h * 0.902, w * 0.09, '#ff8420', low * 0.4);
    });
    g.globalCompositeOperation = 'source-over';
  },
  // The cone of the speaker really moves, and light runs along its ring.
  grave(g, w, h, s, y, c, art) {
    const [cx, cy, r] = [w * 0.26, h * 0.493, w * 0.171];
    const push = 1 + Math.min(0.085, Math.abs(at(s.wave, 0.4)) * 0.1 + s.hit * 0.05);
    if (art && push > 1.002) {
      g.save();
      g.beginPath();
      g.arc(cx, cy, r, 0, TAU);
      g.clip();
      g.translate(cx, cy);
      g.scale(push, push);
      g.translate(-cx, -cy);
      g.drawImage(art, 0, 0, w, h);
      g.restore();
    }
    g.globalCompositeOperation = 'lighter';
    g.lineWidth = w * 0.022;
    g.strokeStyle = c;
    g.globalAlpha = s.level * 0.55;
    g.beginPath();
    g.arc(cx, cy, w * 0.231, 0, TAU);
    g.stroke();
    glow(g, cx, cy, r * 1.5, c, s.level * 0.5);
    g.globalCompositeOperation = 'source-over';
  },
};

const GRID = { madera: [13, (i) => 60 + [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21][i]], cuerda: [6, (i) => [40, 45, 50, 55, 59, 64][i]] };

/** A handle over something drawn in the picture. */
function spot(ctx, [x, y, r, name, fixed = false]) {
  const macro = MORE.find((m) => m[0] === name) ?? MACROS[ctx.track().synth.engine ?? 'subtractive'].find((m) => m[0] === name);
  const node = el('div', `spot${typeof fixed === 'string' ? ' lit' : ''}`);
  Object.assign(node.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${r * 200}%` });
  Object.assign(node, { tabIndex: 0, title: `${name}: arrastra arriba o abajo.` });
  for (const [k, v] of [['role', 'slider'], ['aria-label', name], ['aria-valuemin', '0'], ['aria-valuemax', '100']]) node.setAttribute(k, v);
  const say = () => { const v = Math.round(macroValue(ctx.track(), macro) * 100); node.dataset.say = `${name} ${v} %`; node.setAttribute('aria-valuenow', String(v)); };
  const move = (d) => { ctx.live((t) => turnMacro(t, macro, clamp(macroValue(t, macro) + d, 0, 1, 0))); say(); };
  node.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    node.focus({ preventScroll: true });
    node.setPointerCapture(e.pointerId);
    node.classList.add('held');
    edit.begin(name);
    let last = e.clientY - e.clientX;
    const drag = (m) => { const now = m.clientY - m.clientX; move((last - now) / (m.shiftKey ? 900 : 170)); last = now; };
    node.addEventListener('pointermove', drag);
    node.addEventListener('lostpointercapture', () => { node.removeEventListener('pointermove', drag); node.classList.remove('held'); edit.finish(); }, { once: true });
  });
  node.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 0.04, ArrowRight: 0.04, ArrowDown: -0.04, ArrowLeft: -0.04 }[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    edit.begin(name);
    move(d);
    edit.finishSoon();
  });
  return { node, macro, say, x, y, r, fixed };
}
/** Turns a round piece of the picture to where its control is, with a rim of light as long as its value. */
function turnSpot(g, w, h, { x, y, r, fixed }, art, value, color, s) {
  const [cx, cy, d] = [x * w, y * h, r * w];
  if (typeof fixed === 'string') {
    g.globalCompositeOperation = 'lighter';
    glow(g, cx, cy, d * 1.7, fixed, value * (0.5 + s.level * 0.35));
    glow(g, cx, cy, d * 0.7, '#fff6de', value * (0.35 + s.level * 0.4));
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    return;
  }
  if (!fixed && art.complete && art.naturalWidth) {
    g.save();
    g.translate(cx, cy);
    g.beginPath();
    g.arc(0, 0, d * 0.94, 0, TAU);
    g.clip();
    g.rotate((value - 0.5) * 4.7);
    g.drawImage(art, x * art.naturalWidth - r * art.naturalWidth, y * art.naturalHeight - r * art.naturalWidth, r * 2 * art.naturalWidth, r * 2 * art.naturalWidth, -d, -d, d * 2, d * 2);
    g.restore();
  }
  g.lineCap = 'round';
  for (const [wide, alpha] of fixed ? [[w * 0.024, 0.16], [w * 0.007, 0.95]] : [[d * 0.34, 0.16], [d * 0.12, 0.95]]) {
    g.beginPath();
    g.arc(cx, cy, d * 1.1, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * Math.max(0.002, value)));
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.globalAlpha = alpha * (0.75 + s.level * 0.25);
    g.stroke();
  }
  g.globalAlpha = 1;
}

function build(id, ctx) {
  const s = SYNTHS[id];
  const { app, track } = ctx;
  const local = { bars: GRID[id] ? new Float32Array(GRID[id][0]) : null, shape: null, sample: null };
  const pads = XY[id];
  const zone = ZONE[id] ?? [0, 0, 1, 1, 0];
  const picture = Object.assign(new Image(), { className: 'plugin-picture', src: asset(`art/plugins/${id}.webp`), alt: '', draggable: false });
  picture.addEventListener('load', () => ctx.redraw(), { once: true });
  picture.addEventListener('error', () => picture.remove(), { once: true });
  const spots = (SPOTS[id] ?? []).map((p) => spot(ctx, p));
  const screen = stage('plugin-screen', (g, w, h, st) => {
    const t = track();
    const [x, z, x1, z1, round] = zone;
    const [zw, zh] = [(x1 - x) * w, (z1 - z) * h];
    for (const p of spots) turnSpot(g, w, h, p, picture, macroValue(t, p.macro), s.color, st);
    AROUND[id]?.(g, w, h, st, t.synth, s.color, picture.complete && picture.naturalWidth ? picture : null, t);
    g.save();
    g.beginPath();
    g.roundRect(x * w, z * h, zw, zh, round * zw);
    g.clip();
    g.translate(x * w, z * h);
    DRAW[id](g, zw, zh, st, t.synth, s.color, t, local);
    g.restore();
  }, pads ? `Pantalla de ${s.name}. Arrastra: a los lados cambia ${pads[0][1].toLowerCase()}, arriba y abajo cambia ${pads[1][1].toLowerCase()}.` : `Pantalla de ${s.name}. Pulsa para tocar.`);
  const { canvas } = screen;
  if (pads) {
    // The picture is a control in two directions, for the keyboard too.
    const say = () => { const t = track(); return pads.map(([key, name]) => `${name} ${Math.round(place(t, key) * 100)} %`).join(', '); };
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-valuemin', '0');
    canvas.setAttribute('aria-valuemax', '100');
    const tell = () => { canvas.setAttribute('aria-valuenow', String(Math.round(place(track(), pads[0][0]) * 100))); canvas.setAttribute('aria-valuetext', say()); };
    canvas.addEventListener('focus', tell);
    canvas.addEventListener('keydown', (e) => {
      const d = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowUp: [1, 1], ArrowDown: [1, -1] }[e.key];
      if (!d) return;
      e.preventDefault();
      e.stopPropagation();
      const pad = pads[d[0]];
      edit.begin(pad[1]);
      ctx.live((t) => put(t, pad, clamp(place(t, pad[0]) + d[1] * (e.shiftKey ? 0.01 : 0.04), 0, 1, 0)));
      edit.finishSoon();
      tell();
    });
  }
  const hint = (pads ? `Arrastra en la pantalla: ↔ ${pads[0][1]} · ↕ ${pads[1][1]}` : id === 'cuerda' ? 'Pasa el ratón por las cuerdas con el botón pulsado para rasguear.' : 'Pulsa las láminas para tocarlas.');
  const bottom = finishing(ctx, { low: track().kind === 'bass' || id === 'grave' ? 24 : 36, hint });
  const depth = relief(picture, { lamp: LAMP[id] });
  const macros = el('div', 'plugin-controls');
  const shape = envelope(ctx, USES[s.engine], CABINET[id] ? id : null);
  const chords = CHORDS[id] && chordKeys(ctx, CHORDS[id]);
  const pane = el('div', 'plugin-view', picture, depth?.canvas, canvas, ...spots.map((p) => p.node), chords?.node);
  const side = el('div', 'plugin-lower plugin-side', macros, shape?.node);
  const front = cabinet(id, ctx, side, macros, shape?.node, Boolean(depth));
  ctx.body.append(el('div', 'plugin-front', pane, side), bottom.node);
  pane.addEventListener('pointermove', (e) => { const r = pane.getBoundingClientRect(); depth?.point((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
  pane.addEventListener('pointerleave', () => depth?.point(null));

  /** Where a setting is between its ends, 0–1. */
  const place = (t, key) => { const [min, max] = specOf(s.engine, key); const v = key.startsWith('fx.') ? t.fx[key.slice(3)] : t.synth[key]; return clamp(LOG.has(key) && min > 0 ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min), 0, 1, 0); };
  const put = (t, [key], x) => {
    const [min, max] = specOf(s.engine, key);
    const v = LOG.has(key) && min > 0 ? min * (max / min) ** x : min + (max - min) * x;
    if (key.startsWith('fx.')) t.fx[key.slice(3)] = v; else t.synth[key] = v;
  };
  if (id === 'muestra') {
    ctx.node.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-nova-sample') || e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); } });
    ctx.node.addEventListener('drop', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const own = sampleById(e.dataTransfer.getData('text/x-nova-sample')) ?? (await bringSamples(app, e.dataTransfer.files))?.[0];
      if (own) useSample(app, own, 'nota', { track: track().id });
    });
  }
  const played = (e) => {
    const box = canvas.getBoundingClientRect();
    const r = { left: box.left + zone[0] * box.width, top: box.top + zone[1] * box.height, width: (zone[2] - zone[0]) * box.width, height: (zone[3] - zone[1]) * box.height };
    const [n, pitch] = GRID[id];
    const i = id === 'cuerda' ? Math.round(((e.clientY - r.top) / r.height - 0.479) / 0.056 + 2.5) : Math.floor(((e.clientX - r.left) / r.width) * n);
    if (i < 0 || i >= n || i === local.last) return;
    local.last = i;
    local.bars[i] = 1;
    ctx.hear(pitch(i), id === 'cuerda' ? 1.6 : 0.6);
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    local.last = -1;
    const box = canvas.getBoundingClientRect();
    const r = { left: box.left + zone[0] * box.width, top: box.top + zone[1] * box.height, width: (zone[2] - zone[0]) * box.width, height: (zone[3] - zone[1]) * box.height };
    const move = pads ? (m) => ctx.live((t) => { put(t, pads[0], clamp((m.clientX - r.left) / r.width, 0, 1, 0)); put(t, pads[1], clamp(1 - (m.clientY - r.top) / r.height, 0, 1, 0)); }) : played;
    if (pads) app.gesture?.start?.();
    move(e);
    if (pads && !app.playing) ctx.hear();
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('lostpointercapture', () => canvas.removeEventListener('pointermove', move), { once: true });
  });

  return { frame: (st, still) => { depth?.frame(st, s.color, still); screen.frame(st); shape?.frame(st); front?.frame(st, still); }, close: () => depth?.close(), render() {
    shape?.render();
    const t = track();
    const macro = (m, i) => knob({ label: m[0], min: 0, max: 1, value: macroValue(t, m), def: macroValue(t, m), format: fmt.pct, key: `plug:${t.id}:${i}`, onInput: (x) => ctx.live((y) => turnMacro(y, m, x)) });
    const knobs = MACROS[s.engine].map(macro);
    const actions = app.panels.dock.sound.actions(t);
    redraw(macros, front ? front.seat(knobs, actions) : [...knobs, actions]);
    chords?.render();
    bottom.render();
    for (const p of spots) p.say();
    if (id === 'muestra' && t.synth.sample !== local.sample) {
      local.sample = t.synth.sample;
      local.shape = null;
      Promise.resolve(app.buffers.get(t.synth.sample) ?? sampleAudio(t.synth.sample).then((x) => x && takeToBuffer(x))).then((b) => {
        if (!b) return;
        const d = b.getChannelData(0);
        local.shape = Array.from({ length: 180 }, (_, i) => { let m = 0; for (let j = Math.floor((i / 180) * d.length); j < ((i + 1) / 180) * d.length; j++) m = Math.max(m, Math.abs(d[j])); return Math.min(1, m); });
      });
    }
  } };
}

for (const id of Object.keys(DRAW)) registerPlugin(id, { title: SYNTHS[id].name, color: SYNTHS[id].color, width: 1180, height: 850, build: (ctx) => build(id, ctx) });
