// Title and artist over a cover: free typefaces, balanced lines, right-to-left scripts and contrast that is measured, not guessed.
import { asset } from '../assets.js';
import { clamp } from '../util.js';
import { blurred, canvasOf, mixHex, noiseFrom, smooth, field } from './paint.js';
import { contrast, luminance, rgbOf } from './palette.js';

const HEBREW = 'U+0590-05FF, U+200C-2010, U+20AA, U+25CC, U+FB1D-FB4F';
/** id → name for people, file, weights the file covers, weight used, tracking (em), leading, companion for the small line. */
export const FACES = {
  recta: { name: 'Recta', file: 'heebo', range: '100 900', weight: 800, track: -0.02, lead: 1.0, small: 'recta' },
  fina: { name: 'Fina', file: 'heebo', range: '100 900', weight: 200, track: 0.02, lead: 1.08, small: 'fina' },
  gruesa: { name: 'Gruesa', file: 'rubik', range: '300 900', weight: 900, track: -0.025, lead: 0.98, small: 'recta' },
  ancha: { name: 'Ancha', file: 'unbounded', range: '200 900', weight: 700, track: -0.02, lead: 1.08, small: 'recta', hebrew: 'rubik', caps: true },
  estrecha: { name: 'Estrecha', file: 'karantina', range: '700', weight: 700, track: 0.004, lead: 0.86, small: 'recta', caps: true, scale: 1.25 },
  romana: { name: 'Romana', file: 'bellefair', range: '400', weight: 400, track: 0.05, lead: 1.0, small: 'romana', caps: true },
  libro: { name: 'De libro', file: 'frank', range: '300 900', weight: 600, track: -0.015, lead: 1.0, small: 'libro' },
  cursiva: { name: 'Cursiva', file: 'bona', range: '400', weight: 400, track: 0, lead: 1.0, small: 'libro' },
  bloque: { name: 'De bloque', file: 'suez', range: '400', weight: 400, track: -0.01, lead: 1.02, small: 'recta' },
  redonda: { name: 'Redonda', file: 'fredoka', range: '300 700', weight: 600, track: -0.015, lead: 1.0, small: 'redonda' },
  mano: { name: 'A mano', file: 'amatic', range: '700', weight: 700, track: 0.02, lead: 0.94, small: 'mano', scale: 1.25 },
  pixel: { name: 'De puntos', file: 'handjet', range: '100 900', weight: 700, track: 0.02, lead: 0.92, small: 'pixel', scale: 1.15 },
  gastada: { name: 'Gastada', file: 'distressed', range: '400', weight: 400, track: -0.01, lead: 1.0, small: 'recta', caps: true },
};
export const PLACES = { abajo: 'Abajo', arriba: 'Arriba', centro: 'En el centro', gigante: 'A todo el ancho', esquinas: 'En las esquinas', sin: 'Sin letra' };
export const FINISHES = { limpio: 'Limpio', neon: 'Neón', sombra: 'Doble tinta', contorno: 'Contorno', gastado: 'Desgastado' };
export const ALIGNS = { inicio: 'Al principio', centro: 'Centrado', fin: 'Al final' };

const loaded = new Map();
const css = (id) => `"Cover ${FACES[id].file}"${FACES[id].hebrew ? `, "Cover ${FACES[id].hebrew}"` : ''}, "Cover heebo", sans-serif`;
function load(file, range) {
  if (!loaded.has(file)) loaded.set(file, Promise.all([['latin', undefined], ['hebrew', HEBREW]].filter(([set]) => file !== 'unbounded' || set === 'latin').map(async ([set, unicodeRange]) => {
    const face = new FontFace(`Cover ${file}`, `url("${asset(`art/type/${file}-${set}.woff2`)}") format("woff2")`, { weight: range, ...(unicodeRange && { unicodeRange }) });
    document.fonts.add(await face.load());
  })).catch(() => { loaded.delete(file); }));
  return loaded.get(file);
}
/** Every typeface a cover needs. A missing file leaves the system one in its place. */
export function loadFaces(ids) {
  const files = new Set(['heebo', ...ids.flatMap((id) => [id, FACES[id].small]).flatMap((id) => [FACES[id].file, FACES[id].hebrew]).filter(Boolean)]);
  return Promise.all([...files].map((file) => load(file, Object.values(FACES).find((f) => f.file === file).range)));
}

export const isRtl = (text) => { const m = text.match(/[A-Za-z\u00c0-\u024f\u0400-\u04ff]|[\u0590-\u07ff\ufb1d-\ufdff]/); return m ? m[0] >= '\u0590' && !/[\u0400-\u04ff]/.test(m[0]) : false; };
/** Capital letters with the rules of the language; Hebrew has none. */
const upper = (text) => text.toLocaleUpperCase('es');

/** Ways to share the words of a title between `n` lines, as even as possible. */
export function splitLines(words, n, width) {
  if (n >= words.length) return words;
  const sizes = words.map(width);
  const space = width(' ');
  const best = [[0]];
  const cut = [[0]];
  const sum = (a, b) => { let s = -space; for (let i = a; i < b; i++) s += sizes[i] + space; return s; };
  for (let k = 1; k <= n; k++) {
    best[k] = []; cut[k] = [];
    for (let j = k; j <= words.length; j++) {
      best[k][j] = Infinity;
      for (let i = k - 1; i < j; i++) {
        const v = Math.max(k === 1 ? (i === 0 ? 0 : Infinity) : best[k - 1][i], sum(i, j));
        if (v < best[k][j]) { best[k][j] = v; cut[k][j] = i; }
      }
    }
  }
  const lines = [];
  for (let k = n, j = words.length; k > 0; k--) { const i = cut[k][j]; lines.unshift(words.slice(i, j).join(' ')); j = i; }
  return lines;
}

function pen(g, id, size, track) {
  g.font = `${FACES[id].weight} ${size}px ${css(id)}`;
  if ('letterSpacing' in g) g.letterSpacing = `${(track * size).toFixed(2)}px`;
}

/** Where each line goes, in design units. Pure layout: nothing is painted here. */
export function layout(g, W, H, recipe) {
  const L = recipe.lettering;
  const face = FACES[L.face];
  const caps = L.caps === 'auto' ? face.caps : L.caps === 'si';
  const title = (caps ? upper(recipe.title) : recipe.title).trim();
  const artist = upper(recipe.artist).trim();
  if (L.place === 'sin' || (!title && !artist)) return { lines: [], rtl: false };
  const rtl = isRtl(title || artist);
  const tall = H > W * 1.2;
  const m = 72;
  // Phones cover the top and the bottom of a vertical picture with their own buttons.
  const top = tall ? H * 0.13 : m;
  const bottom = H - (tall ? H * 0.2 : m);
  const giant = L.place === 'gigante';
  const wide = W > H * 1.3;
  const maxW = giant ? W - m * 1.4 : Math.min(W - m * 2, wide ? W * 0.62 : Infinity);
  const maxH = (bottom - top) * (giant ? 0.62 : L.place === 'centro' ? 0.46 : wide ? 0.56 : 0.35);
  const words = title.split(/\s+/).filter(Boolean);
  let best = null;
  g.save();
  g.direction = rtl ? 'rtl' : 'ltr';
  for (let n = 1; n <= Math.min(5, words.length); n++) {
    pen(g, L.face, 100, face.track + L.spacing);
    const list = splitLines(words, n, (t) => g.measureText(t).width);
    const w = Math.max(...list.map((t) => g.measureText(t).width));
    const cap = giant ? 420 : 176 * (face.scale ?? 1);
    const size = Math.min(cap, (maxW / w) * 100, maxH / (n * face.lead));
    // A few short lines read better than a long small one.
    if (!best || size > best.size * 1.04) best = { size, lines: list };
  }
  if (best) { pen(g, L.face, 100, face.track + L.spacing); best.size = Math.min(best.size * L.size, (maxW / Math.max(...best.lines.map((t) => g.measureText(t).width))) * 100); }
  const smallFace = FACES[face.small];
  let small = artist ? clamp((best?.size ?? 60) * 0.3, 27, giant ? 52 : 42) * (smallFace.scale ?? 1) : 0;
  const smallTrack = rtl || isRtl(artist) ? 0.04 : 0.2;
  if (artist) { pen(g, face.small, 100, smallTrack); small = Math.min(small, (maxW / g.measureText(artist).width) * 100); }
  g.restore();
  const align = L.align === 'auto' ? (L.place === 'centro' || giant || ['romana'].includes(L.face) ? 'centro' : 'inicio') : L.align;
  const start = rtl ? 'right' : 'left';
  const end = rtl ? 'left' : 'right';
  const textAlign = align === 'centro' ? 'center' : align === 'inicio' ? start : end;
  const xOf = (a) => (a === 'center' ? W / 2 : a === 'left' ? (giant ? m * 0.7 : m) : W - (giant ? m * 0.7 : m));
  const titleSize = best?.size ?? 0;
  const step = titleSize * face.lead;
  const block = best ? step * (best.lines.length - 1) + titleSize * 0.76 : 0;
  const gap = artist && best ? Math.max(24, titleSize * 0.24) : 0;
  const lines = [];
  const put = (text, y, kind, a = textAlign) => lines.push({ text, x: xOf(a), y, align: a, kind, face: kind === 'title' ? L.face : face.small, size: kind === 'title' ? titleSize : small, track: kind === 'title' ? face.track + L.spacing : smallTrack });
  const corners = L.place === 'esquinas';
  const total = block + (artist && !corners ? gap + small * 0.76 : 0);
  let y = L.place === 'arriba' || corners ? top : L.place === 'centro' ? (top + bottom - total) / 2 : giant && !tall ? bottom - total : bottom - total;
  if (best) for (const [i, text] of best.lines.entries()) put(text, y + titleSize * 0.76 + i * step, 'title', corners ? start : textAlign);
  y += block + gap;
  if (artist) put(artist, corners ? bottom : y + small * 0.76, 'artist', corners ? end : textAlign);
  return { lines, rtl };
}

/** Rectangle the letters will take, so that a composition can leave them room. */
export function textBox(W, H, recipe) {
  const g = canvasOf(1, 1).getContext('2d');
  const { lines } = layout(g, W, H, recipe);
  if (!lines.length || recipe.lettering.place === 'esquinas') return null;
  const all = lines.map((l) => boxOf(g, l));
  const [x, y] = [Math.min(...all.map((b) => b[0])), Math.min(...all.map((b) => b[1]))];
  return { x, y, w: Math.max(...all.map((b) => b[0] + b[2])) - x, h: Math.max(...all.map((b) => b[1] + b[3])) - y };
}

const boxOf = (g, l) => {
  pen(g, l.face, l.size, l.track);
  const w = g.measureText(l.text).width;
  const x = l.align === 'center' ? l.x - w / 2 : l.align === 'left' ? l.x : l.x - w;
  return [x, l.y - l.size * 0.76, w, l.size * 0.8];
};

/** Contrast of an ink against the pixels it covers: the value that nine out of ten of them beat. */
function measured(art, box, W, H, inkLum) {
  const kx = art.width / W;
  const ky = art.height / H;
  const [x, y] = [Math.max(0, Math.floor(box[0] * kx)), Math.max(0, Math.floor(box[1] * ky))];
  const w = Math.min(art.width - x, Math.max(1, Math.ceil(box[2] * kx)));
  const h = Math.min(art.height - y, Math.max(1, Math.ceil(box[3] * ky)));
  if (w < 1 || h < 1) return 21;
  const d = art.getContext('2d', { willReadFrequently: true }).getImageData(x, y, w, h).data;
  const list = [];
  for (let i = 0; i < d.length; i += 4) list.push(contrast(inkLum, luminance([d[i], d[i + 1], d[i + 2]])));
  list.sort((a, b) => a - b);
  return list[Math.floor(list.length * 0.1)];
}

export const ENOUGH = 4.5;
/**
 * Paint title and artist on `g` (design units, device scale `k`). `art` is the finished picture without letters.
 * @returns {{ ratio, ink, shaded, lines }} worst measured contrast and what was needed to reach it
 */
export function drawLettering(g, art, W, H, k, recipe, colors) {
  const L = recipe.lettering;
  const { lines, rtl } = layout(g, W, H, recipe);
  if (!lines.length) return { ratio: null, ink: null, shaded: 0, lines: [] };
  g.save();
  g.direction = rtl ? 'rtl' : 'ltr';
  g.textBaseline = 'alphabetic';
  const boxes = lines.map((l) => boxOf(g, l));
  // A small copy is enough to measure, and the same at any export size.
  const small = canvasOf(W >= H ? (320 * W) / H : 320, W >= H ? 320 : (320 * H) / W);
  const sg = small.getContext('2d', { willReadFrequently: true });
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(art, 0, 0, small.width, small.height);
  const worst = (hex, src = small) => Math.min(...boxes.map((b) => measured(src, b, W, H, luminance(rgbOf(hex)))));
  const [deep, , , hot, light] = colors;
  let ink = L.ink;
  if (ink === 'auto') ink = [[light, 1.15], ['#ffffff', 1], [deep, 1.1], ['#0b0a10', 0.95]].map(([c, love]) => [c, worst(c) * love]).sort((a, b) => b[1] - a[1])[0][0];
  let ratio = worst(ink);
  let shaded = 0;
  if (ratio < ENOUGH) {
    const dark = luminance(rgbOf(ink)) > 0.3;
    const veil = dark ? mixHex(deep, '#000000', 0.45) : mixHex(light, '#ffffff', 0.4);
    const cloud = canvasOf(small.width / 2, small.height / 2);
    const c = cloud.getContext('2d');
    const q = cloud.width / W;
    c.fillStyle = veil;
    for (const b of boxes) c.fillRect((b[0] - 34) * q, (b[1] - 26) * q, (b[2] + 68) * q, (b[3] + 52) * q);
    const soft = blurred(cloud, 14);
    for (let a = 0.3; a <= 1.01 && ratio < ENOUGH; a += 0.1) {
      sg.globalAlpha = 1; sg.drawImage(art, 0, 0, small.width, small.height);
      sg.globalAlpha = a; sg.drawImage(soft, 0, 0, small.width, small.height);
      if (a > 0.75) sg.drawImage(soft, 0, 0, small.width, small.height);
      ratio = worst(ink);
      shaded = a;
    }
    g.globalAlpha = shaded; g.drawImage(soft, 0, 0, W, H);
    if (shaded > 0.75) g.drawImage(soft, 0, 0, W, H);
    g.globalAlpha = 1;
  }
  // Letters on their own sheet, so that wear and outlines never touch the picture.
  const sheet = canvasOf(W * k, H * k);
  const t = sheet.getContext('2d');
  t.scale(k, k);
  t.direction = g.direction;
  t.textBaseline = 'alphabetic';
  const write = (l, how = 'fillText', dx = 0, dy = 0) => { pen(t, l.face, l.size, l.track); t.textAlign = l.align; const shift = l.track > 0 && l.align !== 'left' ? (l.track * l.size) / (l.align === 'center' ? 2 : 1) : 0; t[how](l.text, l.x + (rtl ? -shift : shift) + dx, l.y + dy); };
  for (const l of lines) {
    const big = l.kind === 'title';
    if (big && L.finish === 'neon') {
      t.save();
      t.shadowColor = hot; t.fillStyle = ink;
      for (const b of [46, 18]) { t.shadowBlur = b * k; write(l); }
      t.restore();
    }
    if (big && L.finish === 'sombra') { t.fillStyle = contrast(luminance(rgbOf(hot)), luminance(rgbOf(ink))) > 1.4 ? hot : colors[2]; write(l, 'fillText', l.size * 0.045, l.size * 0.045); }
    t.fillStyle = t.strokeStyle = ink;
    if (big && L.finish === 'contorno') { t.lineWidth = Math.max(2.2, l.size * 0.022); t.lineJoin = 'round'; write(l, 'strokeText'); } else write(l);
  }
  if (L.finish === 'gastado') {
    const n = noiseFrom(recipe.seed + 91);
    t.globalCompositeOperation = 'destination-out';
    t.drawImage(field(W, H, 900, (x, y, o) => { o[3] = 225 * smooth(0.2, 0.36, n.fbm(x / 26, y / 26, 4) + n.noise(x / 3.4, y / 3.4) * 0.2); }), 0, 0, W, H);
  }
  g.drawImage(sheet, 0, 0, W, H);
  g.restore();
  return { ratio, ink, shaded, lines: lines.map((l) => ({ kind: l.kind, text: l.text, size: l.size })), rtl };
}
