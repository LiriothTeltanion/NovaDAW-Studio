// Colours of a cover: hand-picked ramps, tuned by the key of the song, and the contrast maths for the lettering.
import { clamp } from '../util.js';

/** id, name, [darkest, shadow, middle, accent, light], where it belongs. «paper» ramps start from their light end. */
const RAMPS = [
  ['magenta', 'Neón magenta', '#0c0620 #2b0f52 #8b1e8f #ff3d8b #ffd9a0', 'synthwave pop house noche'],
  ['laguna', 'Laguna eléctrica', '#050a1f #0d2b5e #136f9c #21e0d6 #f3fff0', 'synthwave techno dnb mar'],
  ['ocaso', 'Ocaso', '#1a0a24 #5a1846 #c2374b #ff8a3d #ffe7b0', 'synthwave latin orquesta sol'],
  ['violeta', 'Hora violeta', '#0d0b24 #2c2a6b #6d58c9 #ff8fd0 #fdeaff', 'synthwave pop soul noche'],
  ['bruma', 'Bruma rosada', '#2b2630 #6d5d6b #b89aa0 #e8c3b7 #f8ece2', 'metal ambient rock amor'],
  ['helada', 'Helada', '#10161c #35454f #7d929b #c3d0d1 #f4f6f2', 'metal ambient orquesta lluvia'],
  ['musgo', 'Musgo y niebla', '#0f1a17 #2b453b #6e8a72 #c2c49a #f1eedd', 'ambient mundo rock bosque'],
  ['hueso', 'Hueso y carbón', '#0b0a0a #26221f #6b625a #c9bda6 #f3ead8', 'metal rock'],
  ['brasa', 'Brasa', '#0a0606 #2a0d0b #7a1a12 #ff4a1f #ffd8a8', 'metal rock orquesta fuego'],
  ['azufre', 'Azufre', '#0a0b08 #22261a #5c6532 #d7f13a #f8ffd6', 'metal hiphop techno'],
  ['eclipse', 'Eclipse', '#04070d #12222f #2f5361 #e8a24f #fff1d6', 'orquesta ambient techno noche'],
  ['desierto', 'Desierto', '#1c0f0a #5b2e1c #b5683a #f0b060 #fdeccb', 'orquesta mundo rock sol'],
  ['oro', 'Oro antiguo', '#070b16 #16233f #3e4e74 #d9ae5f #fbf0d2', 'orquesta soul mundo noche'],
  ['cromo', 'Cromo frío', '#08090c #1f2430 #5a6b85 #a9c4e8 #f6fbff', 'hiphop techno dnb'],
  ['acido', 'Cromo ácido', '#090512 #26124a #5a2fd0 #7dff5a #f4ffe9', 'hiphop techno dnb house'],
  ['sangria', 'Terciopelo', '#12040a #43091f #96163c #ff6b6b #ffe3d3', 'hiphop soul pop amor'],
  ['chicle', 'Chicle', '#3a1050 #7a2fb0 #ff5fa2 #ffc145 #fff6e6', 'pop house latin'],
  ['caramelo', 'Caramelo', '#16305c #2f73c9 #ff6f59 #ffd23f #fff8ea', 'pop latin house sol'],
  ['menta', 'Menta y coral', '#0f3b3a #1f8a7f #ff7f6b #ffd9a8 #f6fff6', 'pop latin reggae mar'],
  ['jardin', 'Jardín', '#1d2b1f #3f6b46 #a8b56a #e5803f #f7edd4', 'mundo soul reggae bosque'],
  ['tinta', 'Tinta y papel', '#1b1a22 #41404f #8d7f79 #d2543a #f3e9d7', 'mundo rock hiphop soul'],
  ['barro', 'Barro', '#24110c #6b2f1e #c25b33 #e9b04b #f8ead0', 'mundo latin reggae'],
  ['azulejo', 'Azulejo', '#0c1f3f #1f4f8f #4f93c4 #e8b04a #f7f1e2', 'mundo latin orquesta mar'],
  ['suizo', 'Rojo suizo', '#121212 #33302e #8c8580 #ee3b24 #f4f1ea', 'techno house dnb rock'],
  ['cobalto', 'Cobalto', '#080c2c #1428a8 #2f55ff #ff6a3d #f2f2ea', 'techno house dnb pop'],
  ['aurora', 'Aurora', '#071320 #12405a #2f9c95 #a6f0b0 #f6f7d8', 'ambient dnb house'],
  ['perla', 'Perla', '#27304a #6a7fa6 #c79ab8 #f7b9a0 #fff3e8', 'soul pop ambient amor'],
  ['melocoton', 'Melocotón', '#3a1f33 #9a4a62 #f0826d #ffc08a #fff0dc', 'soul pop latin amor'],
  ['asfalto', 'Asfalto mojado', '#070a10 #18222e #37546b #ff9c4a #ffeccd', 'hiphop rock soul ciudad lluvia'],
  ['neonrojo', 'Rojo de medianoche', '#08040c #2a0a24 #6d1038 #ff2e4d #ffd7d0', 'hiphop techno synthwave ciudad'],
];
export const PALETTES = RAMPS.map(([id, name, colors, tags]) => ({ id, name, colors: colors.split(' '), tags: tags.split(' ') }));
export const paletteById = (id) => PALETTES.find((x) => x.id === id) ?? PALETTES[0];

// ---------- colour maths ----------

export const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const hexOf = (rgb) => `#${rgb.map((v) => Math.round(clamp(v, 0, 255, 0)).toString(16).padStart(2, '0')).join('')}`;
export const isHex = (x) => /^#[0-9a-f]{6}$/i.test(x ?? '');
const linear = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const gamma = (x) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - 0.055);

/** WCAG relative luminance and contrast ratio. */
export const luminance = ([r, g, b]) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
export const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

export function toOklch(rgb) {
  const [r, g, b] = rgb.map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}
export function fromOklch([L, C, h]) {
  const A = C * Math.cos(h);
  const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    .map((x) => clamp(gamma(Math.max(0, x)), 0, 255, 0));
}

/** The ramp turned by a few degrees and made more or less vivid. */
export function tuned(colors, { hue = 0, vivid = 1 } = {}) {
  if (!hue && vivid === 1) return [...colors];
  return colors.map((c) => { const [L, C, h] = toOklch(rgbOf(c)); return hexOf(fromOklch([L, C * vivid, h + (hue * Math.PI) / 180])); });
}

/** Each key leans the colours its own way: a fifth apart, a few degrees apart. Never enough to spoil a ramp. */
export const keyHue = (key) => (((key * 7) % 12) - 5.5) * 1.8;

/** Ramps ordered by how well they suit a song. */
export function palettesFor(traits) {
  const score = (x) => (x.tags.includes(traits.family) ? 3 : 0) + (traits.motif && x.tags.includes(traits.motif) ? 2 : 0) + (traits.mood.dark > 55 ? 1 - lightness(x) : lightness(x));
  return [...PALETTES].sort((a, b) => score(b) - score(a));
}
const lightness = (x) => x.colors.reduce((s, c) => s + toOklch(rgbOf(c))[0], 0) / 5;

/** Five inks of a picture, from its darkest to its lightest, with its strongest colour as the accent. `data` holds RGBA pixels. */
export function inksOf(data) {
  const px = [];
  const every = Math.max(1, Math.floor(data.length / 4 / 6000)) * 4;
  for (let i = 0; i < data.length; i += every) if (data[i + 3] > 200) px.push(toOklch([data[i], data[i + 1], data[i + 2]]));
  if (px.length < 20) return null;
  const mean = (list, k) => list.reduce((s, x) => s + x[k], 0) / Math.max(1, list.length);
  const hueOf = (list) => { let [x, y] = [0, 0]; for (const [, C, h] of list) { x += Math.cos(h) * C; y += Math.sin(h) * C; } return Math.atan2(y, x); };
  px.sort((a, b) => a[0] - b[0]);
  const part = (a, b) => px.slice(Math.floor(px.length * a), Math.max(Math.floor(px.length * a) + 1, Math.floor(px.length * b)));
  const ink = (list, L, C) => hexOf(fromOklch([L, C, hueOf(list)]));
  // The accent: the hue with most colour in it, not the most common one.
  const bins = Array.from({ length: 24 }, () => []);
  for (const x of px) bins[Math.floor(((x[2] + Math.PI) / (Math.PI * 2)) * 24) % 24].push(x);
  const strong = bins.map((list) => [list.reduce((s, x) => s + x[1] ** 2, 0), list]).sort((a, b) => b[0] - a[0])[0][1];
  const [dark, low, mid, high] = [part(0, 0.12), part(0.12, 0.4), part(0.35, 0.7), part(0.88, 1)];
  return [
    ink(dark, clamp(mean(dark, 0), 0.1, 0.24), Math.min(0.06, mean(dark, 1))), ink(low, clamp(mean(low, 0), 0.26, 0.42), Math.min(0.14, mean(low, 1) * 1.1)),
    ink(mid, clamp(mean(mid, 0), 0.46, 0.62), Math.min(0.17, mean(mid, 1) * 1.15)), ink(strong, clamp(mean(strong, 0), 0.62, 0.76), clamp(mean(strong, 1) * 1.25, 0.02, 0.22)),
    ink(high, clamp(mean(high, 0), 0.92, 0.97), Math.min(0.05, mean(high, 1))),
  ];
}
