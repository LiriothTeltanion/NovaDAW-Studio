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
  gotica: { name: 'Gótica', file: 'gotica', range: '700', weight: 700, track: 0, lead: 0.94, small: 'libro', hebrew: 'rashi', scale: 1.15 },
  tubos: { name: 'De tubos', file: 'monoton', range: '400', weight: 400, track: 0.01, lead: 1.1, small: 'fina', hebrew: 'heebo', caps: true },
  gala: { name: 'De gala', file: 'abril', range: '400', weight: 400, track: -0.01, lead: 1.0, small: 'libro', hebrew: 'frank' },
  maquina: { name: 'De máquina', file: 'spacemono', range: '700', weight: 700, track: -0.05, lead: 1.02, small: 'maquina', hebrew: 'miriam' },
  galeria: { name: 'De galería', file: 'syne', range: '800', weight: 800, track: -0.02, lead: 0.98, small: 'recta', hebrew: 'secular' },
  cartel: { name: 'De cartel', file: 'secular', range: '400', weight: 400, track: -0.01, lead: 1.0, small: 'recta' },
  pincel: { name: 'De pincel', file: 'gveret', range: '400', weight: 400, track: 0, lead: 0.92, small: 'recta', scale: 1.15 },
  solitreo: { name: 'Solitreo', file: 'solitreo', range: '400', weight: 400, track: 0, lead: 1.0, small: 'libro' },
  rota: { name: 'Con ruido', file: 'glitch', range: '400', weight: 400, track: 0, lead: 1.0, small: 'maquina', caps: true },
};
/** Files that carry only one of the two alphabets; a companion covers the other. */
const LATIN = new Set(['unbounded', 'gotica', 'monoton', 'abril', 'spacemono', 'syne']);
const COMPANION = new Set(['miriam', 'rashi']);
export const PLACES = { abajo: 'Abajo', arriba: 'Arriba', centro: 'En el centro', gigante: 'A todo el ancho', esquinas: 'En las esquinas', sin: 'Sin letra' };
export const FINISHES = { limpio: 'Limpio', neon: 'Neón', sombra: 'Doble tinta', contorno: 'Contorno', gastado: 'Desgastado' };
export const ALIGNS = { inicio: 'Al principio', centro: 'Centrado', fin: 'Al final' };

const loaded = new Map();
const css = (id) => `"Cover ${FACES[id].file}"${FACES[id].hebrew ? `, "Cover ${FACES[id].hebrew}"` : ''}, "Cover heebo", sans-serif`;
function load(file, range) {
  if (!loaded.has(file)) loaded.set(file, Promise.all([['latin', undefined], ['hebrew', HEBREW]].filter(([set]) => (set === 'latin' ? !COMPANION.has(file) : !LATIN.has(file))).map(async ([set, unicodeRange]) => {
    const face = new FontFace(`Cover ${file}`, `url("${asset(`art/type/${file}-${set}.woff2`)}") format("woff2")`, { weight: range, ...(unicodeRange && { unicodeRange }) });
    document.fonts.add(await face.load());
  })).catch(() => { loaded.delete(file); }));
  return loaded.get(file);
}
/** Every typeface a cover needs. A missing file leaves the system one in its place. */
export function loadFaces(ids) {
  const files = new Set(['heebo', ...ids.flatMap((id) => [id, FACES[id].small]).flatMap((id) => [FACES[id].file, FACES[id].hebrew]).filter(Boolean)]);
  return Promise.all([...files].map((file) => load(file, Object.values(FACES).find((f) => f.file === file)?.range ?? '100 900')));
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
  // A column of picture leaves the words the other side.
  const narrow = recipe.mix?.layout === 'columna' && !wide;
  const maxW = giant ? W - m * 1.4 : Math.min(W - m * 2, wide ? W * 0.62 : narrow ? W * 0.5 : Infinity);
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
  const align = narrow ? 'inicio' : L.align === 'auto' ? (['arco', 'onda'].includes(recipe.mix?.shape) || L.place === 'centro' || giant || ['romana'].includes(L.face) ? 'centro' : 'inicio') : L.align;
  const start = rtl ? 'right' : 'left';
  const end = rtl ? 'left' : 'right';
  const textAlign = align === 'centro' ? 'center' : align === 'inicio' ? start : end;
  const xOf = (a) => (a === 'center' ? W / 2 : a === 'left' ? (giant ? m * 0.7 : m) : W - (giant ? m * 0.7 : m));
  const titleSize = best?.size ?? 0;
  const step = titleSize * face.lead;
  const block = best ? step * (best.lines.length - 1) + titleSize * 0.76 : 0;
  const gap = artist && best ? Math.max(24, titleSize * (recipe.mix ? 0.36 : 0.24)) : 0;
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

const ECHOES = 3;
/** Where the echoes of a title go: away from the edge it stands on, if nothing is in the way. */
function echoOf(recipe, lines, H) {
  if (recipe.mix?.shape !== 'eco') return null;
  const titles = lines.filter((l) => l.kind === 'title');
  if (!titles.length || titles.length > 2) return null;
  const up = titles[0].y > H / 2;
  const line = up ? titles[0] : titles.at(-1);
  if (!up && lines.some((x) => x.kind === 'artist' && x.y > line.y && x.y < H / 2)) return null;
  return { line, up, step: Math.min(line.size * 0.62, 90) };
}
/** Boxes of every line, and how the title stands. */
export function lineBoxes(W, H, recipe) {
  const g = canvasOf(1, 1).getContext('2d');
  const { lines, rtl } = layout(g, W, H, recipe);
  const boxes = lines.map((l) => boxOf(g, l));
  const echo = echoOf(recipe, lines, H);
  if (echo) { const b = boxes[lines.indexOf(echo.line)]; const more = echo.step * ECHOES; b[3] += more; if (echo.step && echo.up) b[1] -= more; }
  return { boxes, rtl, centred: lines[0]?.align === 'center' };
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

/** How far a bent title leaves its line, in design units. */
const bendOf = (l) => Math.min(46, l.size * 0.3);
/**
 * A title as a picture: the words are written straight on a sheet and the sheet is bent in thin slices,
 * so that every script keeps its own shaping and its marks.
 */
function bend(t, shape, titles, lines, boxes, { W, H, k, rtl, letter, ghost }) {
  if (shape === 'eco') {
    const echo = echoOf({ mix: { shape } }, lines, H);
    if (echo) for (let i = ECHOES; i > 0; i--) ghost(t, echo.line, (echo.up ? -1 : 1) * i * echo.step, 0.95 - i * 0.24);
    for (const x of titles) letter(t, x);
    return;
  }
  const c = canvasOf(W * k, H * k);
  const q = c.getContext('2d');
  q.scale(k, k); q.direction = t.direction; q.textBaseline = 'alphabetic';
  const mine = boxes.filter((_, i) => lines[i].kind === 'title');
  if (shape === 'escalera' && titles.length > 1) {
    // Every line starts a little further, as far as the widest one allows.
    const room = Math.max(0, W - 120 - Math.max(...mine.map((b) => b[2])));
    const step = Math.min(90, room / (titles.length - 1));
    titles.forEach((l, i) => letter(t, { ...l, x: l.align === 'center' ? l.x + (i - (titles.length - 1) / 2) * step * (rtl ? -1 : 1) : l.x + i * step * (l.align === 'left' ? 1 : -1) }));
    return;
  }
  for (const l of titles) letter(q, l);
  t.save();
  t.scale(1 / k, 1 / k);
  if (shape === 'corte' || shape === 'escalera') {
    // A clean cut through every line, a little below its middle.
    let from = 0;
    const cuts = titles.map((l) => (l.y - l.size * 0.34) * k);
    const last = titles.at(-1);
    [...cuts, H * k].forEach((y, i) => { const d = (i % 2 ? 1 : -1) * last.size * 0.05 * k; t.drawImage(c, 0, from, c.width, y - from, d, from + i * 1.5 * k, c.width, y - from); from = y; });
  } else {
    const [a, b] = [Math.min(...mine.map((x) => x[0])), Math.max(...mine.map((x) => x[0] + x[2]))];
    const high = bendOf(titles[0]);
    const w = Math.max(1, Math.round(k * 1.2));
    for (let x = 0; x < c.width; x += w) {
      const u = (x / k - a) / Math.max(1, b - a);
      const dy = shape === 'arco' ? -high * Math.sin(Math.PI * Math.min(1, Math.max(0, u))) : high * 0.42 * Math.sin(u * Math.PI * 2);
      t.drawImage(c, x, 0, w, c.height, x, dy * k, w, c.height);
    }
  }
  t.restore();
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
  if (['arco', 'onda'].includes(recipe.mix?.shape)) for (const [i, l] of lines.entries()) if (l.kind === 'title') { const d = bendOf(l); boxes[i] = [boxes[i][0], boxes[i][1] - d, boxes[i][2], boxes[i][3] + d * 1.6]; }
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
  if (ratio < ENOUGH && recipe.mix) {
    // A layered cover is made of flat shapes: its words get a printed label with clean edges instead of a soft shadow.
    const [ground, on] = [[deep, light], [light, deep], [deep, '#ffffff'], ['#ffffff', '#0b0a10']].filter(([a, b]) => contrast(luminance(rgbOf(a)), luminance(rgbOf(b))) >= 7).sort((a, b) => worst(a[0]) - worst(b[0]))[0] ?? ['#ffffff', '#0b0a10'];
    const apart = L.place === 'esquinas' && lines.length > 1;
    const groups = apart ? [boxes.filter((_, i) => lines[i].kind === 'title'), boxes.filter((_, i) => lines[i].kind === 'artist')] : [boxes];
    g.fillStyle = ground;
    for (const list of groups.filter((x) => x.length)) {
      const [x, y] = [Math.min(...list.map((b) => b[0])) - 30, Math.min(...list.map((b) => b[1])) - 28];
      g.fillRect(x, y, Math.max(...list.map((b) => b[0] + b[2])) + 30 - x, Math.max(...list.map((b) => b[1] + b[3])) + 30 - y);
    }
    ink = L.ink === 'auto' || contrast(luminance(rgbOf(L.ink)), luminance(rgbOf(ground))) < ENOUGH ? on : L.ink;
    ratio = contrast(luminance(rgbOf(ink)), luminance(rgbOf(ground)));
    shaded = 1;
  } else if (ratio < ENOUGH) {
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
  t.textBaseline = 'alphabetic';
  t.direction = g.direction;
  const write = (c, l, how = 'fillText', dx = 0, dy = 0) => { pen(c, l.face, l.size, l.track); c.textAlign = l.align; const shift = l.track > 0 && l.align !== 'left' ? (l.track * l.size) / (l.align === 'center' ? 2 : 1) : 0; c[how](l.text, l.x + (rtl ? -shift : shift) + dx, l.y + dy); };
  const letter = (c, l) => {
    const big = l.kind === 'title';
    if (big && L.finish === 'neon') {
      c.save();
      c.shadowColor = hot; c.fillStyle = ink;
      for (const b of [46, 18]) { c.shadowBlur = b * k; write(c, l); }
      c.restore();
    }
    if (big && L.finish === 'sombra') { c.fillStyle = contrast(luminance(rgbOf(hot)), luminance(rgbOf(ink))) > 1.4 ? hot : colors[2]; write(c, l, 'fillText', l.size * 0.045, l.size * 0.045); }
    c.fillStyle = c.strokeStyle = ink;
    if (big && L.finish === 'contorno') { c.lineWidth = Math.max(2.2, l.size * 0.022); c.lineJoin = 'round'; write(c, l, 'strokeText'); } else write(c, l);
  };
  const shape = recipe.mix?.shape ?? 'recto';
  const titles = lines.filter((l) => l.kind === 'title');
  if (shape === 'recto' || !titles.length) for (const l of lines) letter(t, l);
  else {
    for (const l of lines) if (l.kind !== 'title') letter(t, l);
    bend(t, shape, titles, lines, boxes, { W, H, k, rtl, letter, ghost: (c, l, dy, alpha) => { c.globalAlpha = alpha; c.strokeStyle = ink; c.lineWidth = Math.max(1.6, l.size * 0.012); c.lineJoin = 'round'; write(c, l, 'strokeText', 0, dy); c.globalAlpha = 1; } });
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
