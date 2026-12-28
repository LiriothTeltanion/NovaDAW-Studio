// Turns a recipe into a picture. A composition is a stack of layers: a still cover pours them into one canvas,
// an animated one keeps them apart and moves them (see motion.js).
import { asset } from '../assets.js';
import { rngFrom } from '../rand.js';
import { clamp } from '../util.js';
import { familyById } from './families.js';
import { figureOf } from './figures.js';
import { drawLettering, lineBoxes, loadFaces, textBox, weave } from './lettering.js';
import { shapeOf } from './mix-paint.js';
import { canvasOf, grain, noiseFrom, rgba } from './paint.js';
import { rgbOf } from './palette.js';
import { colorsOf } from './recipe.js';
import { clearLettering, study } from './seat.js';
import { getCoverImage } from './store.js';

const pictures = new Map();
function image(src) {
  if (!pictures.has(src)) pictures.set(src, new Promise((done) => { const img = new Image(); img.onload = () => done(img); img.onerror = () => { pictures.delete(src); done(null); }; img.src = src; }));
  return pictures.get(src);
}
const photos = new Map();
async function photoOf(id) {
  if (!photos.has(id)) {
    const blob = await getCoverImage(id).catch(() => null);
    if (!blob) return null;
    photos.set(id, await createImageBitmap(blob).catch(() => null));
    if (photos.size > 6) { const [first] = photos.keys(); photos.get(first)?.close?.(); photos.delete(first); }
  }
  return photos.get(id);
}
const studies = new WeakMap();
const studyOf = (img) => { if (!studies.has(img)) studies.set(img, study(img)); return studies.get(img); };
/** The lettering that leaves the subject of its photograph clear, on a square cover; the same one when there is no photograph. */
export async function letteringFor(recipe) {
  const { photo } = await prepare(recipe);
  if (!photo) return recipe.lettering;
  const { width, height } = photo;
  const s = studyOf(photo);
  return clearLettering(s, recipe.lettering, (lettering) => lineBoxes(1000, 1000, { ...recipe, lettering }).boxes, 1000, 1000, (width * s.crop.w) / (height * s.crop.h)).lettering;
}

/** Everything a recipe needs from disk, ready to paint without waiting. */
export async function prepare(recipe) {
  const need = familyById(recipe.family).art ?? [];
  const [scene, figure, photo] = await Promise.all([
    need.includes('scene') ? image(asset(`art/fondos/${recipe.traits.scene ?? 'indie'}.webp`)) : null,
    need.includes('figure') ? figureOf(recipe.traits, (path) => image(asset(path)), recipe.take ? recipe.seed : 0) : null,
    need.includes('photo') && recipe.photo ? photoOf(recipe.photo.id) : null,
    loadFaces([recipe.lettering.face]),
  ]);
  return { scene, figure, photo, study: photo && recipe.photo.clear ? studyOf(photo) : null };
}

/** Layers of a recipe for a picture of w × h pixels: [{ z, blend, …, paint(canvas) }]. */
export function layersOf(recipe, art, w, h, text = true) {
  const k = Math.min(w, h) / 1000;
  const [W, H] = [w / k, h / k];
  const c = colorsOf(recipe);
  const { zoom, x, y } = recipe.frame;
  const list = [];
  const letters = text && zoom === 1 ? lineBoxes(W, H, recipe) : { boxes: [], rtl: false, centred: true };
  const stamps = [];
  const s = {
    ...letters, stamps, mix: recipe.mix, words: recipe.title,
    W, H, k: k * zoom, c, rgb: c.map(rgbOf), t: recipe.traits, r: rngFrom(recipe.seed), n: noiseFrom(recipe.seed), art, look: recipe.photo?.look ?? 'natural', take: recipe.take ?? 0, seed: recipe.seed,
    /** Where title and artist will be, or null. */
    text: text && zoom === 1 ? textBox(W, H, recipe) : null,
    /** Points worked out one by one: fewer in a small preview, more in the final picture. */
    res: (base) => Math.round(base * clamp(k * zoom, 0.55, 1.6)),
    layer(options, draw) {
      list.push({ ...options, paint(canvas) {
        const g = canvas.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, w, h);
        g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
        g.imageSmoothingQuality = 'high';
        g.save();
        g.setTransform(k * zoom, 0, 0, k * zoom, (w * (1 - zoom)) / 2 * (1 + x), (h * (1 - zoom)) / 2 * (1 + y));
        draw(g, k * zoom);
        g.restore();
      } });
    },
  };
  const f = familyById(recipe.family);
  (f.takes?.[(recipe.take ?? 0) - 1]?.draw ?? f.draw)(s);
  return { list, W, H, k, colors: c, stamps };
}

/** What goes over the picture and under the letters. */
export function finish(g, w, h, recipe, colors) {
  if (recipe.vignette > 0) {
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.hypot(w, h) * 0.56);
    for (let i = 0; i <= 6; i++) v.addColorStop(i / 6, rgba(colors[0], recipe.vignette * 0.75 * (i / 6) ** 2));
    g.fillStyle = v; g.globalCompositeOperation = 'multiply';
    g.fillRect(0, 0, w, h);
    g.restore();
  }
  grain(g, w, h, recipe.grain);
}

const breath = () => new Promise((done) => setTimeout(done));
/**
 * Paint a recipe on a canvas of its own. It yields between layers, so the app keeps answering.
 * @returns {Promise<{ canvas, info }>} `info` has the measured contrast of the letters; null when `signal` was aborted
 */
export async function renderCover(recipe, w, h, { text = true, signal, onProgress } = {}) {
  const art = await prepare(recipe);
  if (signal?.aborted) return null;
  const { list, W, H, k, colors, stamps } = layersOf(recipe, art, w, h, text);
  const canvas = canvasOf(w, h);
  const g = canvas.getContext('2d');
  const scratch = canvasOf(w, h);
  for (const [i, layer] of list.entries()) {
    layer.paint(scratch);
    g.globalCompositeOperation = layer.blend ?? 'source-over';
    g.drawImage(scratch, 0, 0);
    onProgress?.((i + 1) / (list.length + 1));
    await breath();
    if (signal?.aborted) return null;
  }
  g.globalCompositeOperation = 'source-over';
  finish(g, w, h, recipe, colors);
  let info = null;
  if (text) {
    // The clean picture stays aside when the title has to go behind a drawing.
    const woven = recipe.mix?.shape === 'tejido';
    if (woven) { const s = scratch.getContext('2d'); s.setTransform(1, 0, 0, 1, 0, 0); s.globalAlpha = 1; s.globalCompositeOperation = 'copy'; s.drawImage(canvas, 0, 0); }
    g.save();
    g.scale(k, k);
    info = drawLettering(g, canvas, W, H, k, recipe, colors);
    const mask = woven && !info.shaded && shapeOf(stamps, w, h);
    if (mask) info.woven = weave(g, scratch, mask, W, H, info.lines);
    g.restore();
  }
  scratch.width = scratch.height = 1;
  onProgress?.(1);
  return { canvas, info };
}

export const toBlob = (canvas, type = 'image/jpeg', quality = 0.94) => new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('El navegador no pudo crear la imagen.'))), type, quality));
