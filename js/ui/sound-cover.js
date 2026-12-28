// Cover of a sound, drawn from what the sound is: the colours come from its style, the figure from its family
// and the details from its own settings, so two sounds never share a cover.
import { SYNTHS, synthOfEngine } from '../engines.js';
import { tagsOf } from '../soundtags.js';
import { clamp } from '../util.js';
import { el } from './controls.js';

const TAU = Math.PI * 2;
/** Style → [sky, ground, light, second light]. */
const INKS = {
  synthwave: ['#1a0b3d', '#4a0f5e', '#ff4fc3', '#36e0ff'], darksynth: ['#14020a', '#3a0512', '#ff2b45', '#ff8a3d'], blackgaze: ['#141021', '#3b3556', '#e9dcff', '#a98bff'],
  metalcore: ['#0c1114', '#27343b', '#ff9a3c', '#b9d2dd'], trap: ['#0d0719', '#2b1152', '#b56bff', '#5dffa8'], 'reggaetón': ['#260a18', '#5e1734', '#ff7a5c', '#ffd35c'],
  pop: ['#200d2e', '#5b1a56', '#ff8ad4', '#ffe27a'], cine: ['#06141a', '#0f3a44', '#ffb45e', '#54d6d0'], ambient: ['#04141f', '#0b3a4a', '#7ef0d6', '#8fb6ff'],
  house: ['#1b0a24', '#47124a', '#ffd84d', '#ff5ea8'], 'lo-fi': ['#1b1410', '#43301f', '#f0cfa0', '#c58a66'],
};
const hash = (text) => { let h = 2166136261; for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
function dice(seed) { let s = seed || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0; return s / 4294967296; }; }

const FIGURES = {
  // A cone pushing air up from the floor.
  bass(g, w, h, r, a, b, k) { for (let i = 9; i > 0; i--) { g.globalAlpha = 0.16 + 0.08 * (10 - i); g.strokeStyle = i % 2 ? a : b; g.lineWidth = w * (0.012 + k.dirt * 0.03 * r()); g.beginPath(); for (let j = 0; j <= 60; j++) { const t = Math.PI + (j / 60) * Math.PI; const d = w * (0.06 + i * 0.05) * (1 + k.dirt * 0.12 * Math.sin(t * (7 + i))); g.lineTo(w / 2 + Math.cos(t) * d, h * 0.86 + Math.sin(t) * d); } g.stroke(); } },
  // A comet with its tail.
  lead(g, w, h, r, a, b, k) { const y0 = h * (0.62 + r() * 0.12); for (let i = 0; i < 7; i++) { g.globalAlpha = 0.2 + i * 0.11; g.strokeStyle = i % 2 ? b : a; g.lineWidth = w * (0.05 - i * 0.006); g.beginPath(); g.moveTo(-5, y0 + (i - 3) * h * 0.05 * (0.4 + k.wide)); g.bezierCurveTo(w * 0.35, y0 + (r() - 0.5) * h * 0.5, w * 0.5, h * (0.2 + r() * 0.3), w * 0.78, h * 0.3); g.stroke(); } spark(g, w * 0.78, h * 0.3, w * (0.12 + k.light * 0.1), '#fff'); },
  // Blocks of light, one per finger.
  keys(g, w, h, r, a, b, k) { const n = 4 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const x = w * (0.14 + (0.72 / n) * i); const tall = h * (0.25 + r() * 0.45); const f = g.createLinearGradient(0, h * 0.84 - tall, 0, h * 0.84); f.addColorStop(0, i % 2 ? b : a); f.addColorStop(1, 'transparent'); g.fillStyle = f; g.globalAlpha = 0.9; g.beginPath(); g.roundRect(x, h * 0.84 - tall, (w * 0.72) / n - w * 0.03, tall, w * 0.03 * (1 + k.soft * 2)); g.fill(); } },
  // Drops bouncing away.
  pluck(g, w, h, r, a, b) { let x = w * 0.12; for (let i = 0; i < 6; i++) { const d = w * (0.16 - i * 0.016); const top = h * (0.3 + i * 0.07 + r() * 0.05); g.strokeStyle = i % 2 ? b : a; g.globalAlpha = 0.45; g.lineWidth = 2; g.beginPath(); g.moveTo(x, h * 0.84); g.quadraticCurveTo(x + d / 2, top - h * 0.12, x + d, h * 0.84); g.stroke(); g.globalAlpha = 1; spark(g, x + d / 2, top + h * 0.12, w * (0.09 - i * 0.009), i % 2 ? b : a); x += d; } },
  // A cut stone.
  bells(g, w, h, r, a, b) { const n = 5 + Math.floor(r() * 5); for (let q = 0; q < 4; q++) { g.globalAlpha = 0.85 - q * 0.17; g.strokeStyle = q % 2 ? b : a; g.lineWidth = 2.2; g.beginPath(); for (let i = 0; i <= n * 2; i++) { const t = (i / n) * Math.PI + q * 0.2 + r() * 0.001; const d = w * (i % 2 ? 0.13 : 0.34) * (1 - q * 0.2); g.lineTo(w / 2 + Math.cos(t) * d, h / 2 + Math.sin(t) * d); } g.stroke(); } spark(g, w / 2, h / 2, w * 0.16, '#fff'); },
  // Strings with one still ringing.
  guitar(g, w, h, r, a, b, k) { const loud = Math.floor(r() * 6); for (let i = 0; i < 6; i++) { g.strokeStyle = i === loud ? '#fff' : i % 2 ? b : a; g.globalAlpha = i === loud ? 1 : 0.65; g.lineWidth = 4.4 - i * 0.5; g.beginPath(); for (let j = 0; j <= 50; j++) { const x = j / 50; g.lineTo(x * w, h * (0.22 + i * 0.115) + (x - 0.5) * h * 0.16 + Math.sin(x * Math.PI) * Math.sin(x * (14 + k.dirt * 60)) * (i === loud ? h * 0.05 : 1)); } g.stroke(); } },
  // Ranges of mist, one behind the other.
  pad(g, w, h, r, a, b, k) { spark(g, w * (0.25 + r() * 0.5), h * 0.34, w * (0.2 + k.light * 0.2), b); for (let i = 0; i < 6; i++) { const [f, p] = [1.5 + r() * 3, r() * 6]; g.globalAlpha = 0.28 + i * 0.09; g.fillStyle = i % 2 ? a : b; g.beginPath(); g.moveTo(0, h); for (let j = 0; j <= 40; j++) g.lineTo((j / 40) * w, h * (0.42 + i * 0.09) + Math.sin((j / 40) * f * Math.PI + p) * h * 0.07 * (1.3 - k.light * 0.6)); g.lineTo(w, h); g.fill(); } },
  // Fans opening like a section standing up.
  brass(g, w, h, r, a, b, k) { for (let i = 0; i < 9; i++) { const t = -Math.PI / 2 + (i - 4) * (0.14 + k.wide * 0.14); g.globalAlpha = 0.6; g.fillStyle = i % 2 ? b : a; g.beginPath(); g.moveTo(w / 2, h * 0.9); g.arc(w / 2, h * 0.9, w * (0.5 + r() * 0.24), t - 0.055, t + 0.055); g.fill(); } spark(g, w / 2, h * 0.88, w * 0.3, a); },
  // Something breaks.
  hits(g, w, h, r, a, b) { for (let i = 0; i < 22; i++) { const t = r() * TAU; const d = w * (0.18 + r() * 0.36); g.globalAlpha = 0.5 + r() * 0.5; g.fillStyle = r() < 0.5 ? a : b; g.beginPath(); g.moveTo(w / 2 + Math.cos(t - 0.09) * w * 0.09, h / 2 + Math.sin(t - 0.09) * w * 0.09); g.lineTo(w / 2 + Math.cos(t) * d, h / 2 + Math.sin(t) * d); g.lineTo(w / 2 + Math.cos(t + 0.09) * w * 0.09, h / 2 + Math.sin(t + 0.09) * w * 0.09); g.fill(); } spark(g, w / 2, h / 2, w * 0.24, '#fff'); },
  // An open mouth of light.
  voz(g, w, h, r, a, b, k) { for (let i = 7; i > 0; i--) { g.globalAlpha = 0.25 + (7 - i) * 0.1; g.strokeStyle = i % 2 ? a : b; g.lineWidth = 3; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.055 * i * (0.8 + k.wide * 0.4), h * 0.05 * i * (0.5 + r() * 0.35), 0, 0, TAU); g.stroke(); } spark(g, w / 2, h / 2, w * 0.18, '#fff'); },
};
function spark(g, x, y, r, color) {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, '#fff');
  f.addColorStop(0.25, color);
  f.addColorStop(1, 'transparent');
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 1;
  g.fillStyle = f;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

/** Canvas with the cover of a sound `{ name, cat, tags?, synth }`; `id` makes it unique. */
export function soundCover(id, sound, size = 72) {
  const canvas = el('canvas', 'sound-cover');
  const px = size * 2;
  canvas.width = canvas.height = px;
  canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('2d');
  const s = sound.synth ?? {};
  const roll = dice(hash(`${id}${sound.name}`));
  const own = SYNTHS[synthOfEngine(s.engine)]?.color ?? '#7b8cff';
  const [sky, ground, a, b] = INKS[tagsOf(sound).find((x) => INKS[x])] ?? ['#0c0a1c', `color-mix(in srgb, ${own} 32%, #0c0a1c)`, own, `color-mix(in srgb, ${own} 45%, #fff)`];
  const f = g.createLinearGradient(0, 0, px * 0.3, px);
  f.addColorStop(0, sky);
  f.addColorStop(1, ground);
  g.fillStyle = f;
  g.fillRect(0, 0, px, px);
  const look = { light: clamp(Math.log((s.cutoff ?? 1800) / 200) / Math.log(60), 0, 1, 0.5), dirt: clamp((s.drive ?? 0) + (s.grit ?? 0) * 0.6 + (s.craft?.fx?.warm ?? 0) * 0.5, 0, 1, 0), wide: clamp(Math.max(s.width ?? 0, s.spread ?? 0), 0, 1, 0.4), soft: clamp(s.attack ?? 0, 0, 1, 0) };
  g.save();
  // A small turn and a different size, so that a family does not look like copies.
  g.translate(px / 2, px / 2);
  g.rotate((roll() - 0.5) * (sound.cat === 'pad' || sound.cat === 'keys' ? 0.12 : 0.5));
  const z = 0.92 + roll() * 0.25;
  g.scale(roll() < 0.5 && sound.cat === 'lead' ? -z : z, z);
  g.translate(-px / 2, -px / 2);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  (FIGURES[sound.cat] ?? FIGURES.lead)(g, px, px, roll, a, b, look);
  g.restore();
  const shine = g.createLinearGradient(0, 0, px, px);
  shine.addColorStop(0, 'rgb(255 255 255 / .22)');
  shine.addColorStop(0.35, 'rgb(255 255 255 / 0)');
  shine.addColorStop(1, 'rgb(0 0 0 / .3)');
  g.globalAlpha = 1;
  g.fillStyle = shine;
  g.fillRect(0, 0, px, px);
  return canvas;
}
