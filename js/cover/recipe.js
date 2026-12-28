// The recipe of a cover: a few plain values that always paint the same picture, at any size and on any computer.
import { rngFrom } from '../rand.js';
import { clamp } from '../util.js';
import { FAMILIES, familiesFor, familyById, takesOf } from './families.js';
import { ALIGNS, FACES, FINISHES, PLACES } from './lettering.js';
import { dressFor, mixFor, normalizeMix, SENSES } from './mix.js';
import { isHex, keyHue, PALETTES, paletteById, palettesFor, tuned } from './palette.js';
import { normalizeTraits } from './shape.js';

export const LOOKS = { natural: 'Al natural', tinta: 'A dos tintas', puntos: 'Impresa en puntos' };
/** What can be kept while everything else changes. */
export const LOCKS = { family: 'Composición', symbols: 'Dibujos', print: 'Impresión', palette: 'Colores', lettering: 'Letra' };
const HELD = { family: ['layout'], symbols: ['symbols', 'sense'], print: ['style', 'texture', 'light', 'frame', 'ground'] };
/** Layers that the locks keep. */
const heldBy = (mix, locks) => Object.fromEntries(Object.entries(HELD).filter(([k]) => locks[k] && mix).flatMap(([, list]) => list.map((x) => [x, mix[x]])));

const oneOf = (x, map, fallback) => (Object.hasOwn(map, x) ? x : fallback);
const seedOf = (x) => Math.round(clamp(x, 0, 4294967295, 1));

/** Reads a cover from a song or a file. Returns null when there is none. */
export function normalizeCover(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const traits = normalizeTraits(raw.traits);
  if (!traits) return null;
  const mix = raw.family === 'mix' ? normalizeMix(raw.mix) : null;
  const f = raw.family === 'photo' || mix ? familyById(raw.family) : FAMILIES.find((x) => x.id === raw.family) ?? FAMILIES[0];
  const take = Math.round(clamp(raw.take, 0, (f.takes?.length ?? 0), 0));
  const L = raw.lettering ?? {};
  const photo = /^[\w-]{1,64}$/.test(raw.photo?.id ?? '') ? { id: raw.photo.id, look: oneOf(raw.photo.look, LOOKS, 'natural'), ...(raw.photo.made === true && { made: true }), ...(raw.photo.clear === true && { clear: true }) } : null;
  return {
    v: 1, family: f.id === 'photo' && !photo ? FAMILIES[0].id : f.id, seed: seedOf(raw.seed),
    palette: PALETTES.some((x) => x.id === raw.palette) ? raw.palette : PALETTES[0].id,
    hue: clamp(raw.hue, -180, 180, 0), vivid: clamp(raw.vivid, 0, 1.6, 1),
    colors: Array.isArray(raw.colors) && raw.colors.length === 5 && raw.colors.every(isHex) ? raw.colors.map((c) => c.toLowerCase()) : null,
    title: String(raw.title ?? '').slice(0, 80), artist: String(raw.artist ?? '').slice(0, 60),
    lettering: { face: oneOf(L.face, FACES, f.face), place: oneOf(L.place, PLACES, f.place), align: L.align === 'auto' ? 'auto' : oneOf(L.align, ALIGNS, 'auto'), finish: oneOf(L.finish, FINISHES, 'limpio'), size: clamp(L.size, 0.4, 1.6, 1), spacing: clamp(L.spacing, -0.05, 0.4, 0), caps: ['auto', 'si', 'no'].includes(L.caps) ? L.caps : 'auto', ink: isHex(L.ink) ? L.ink.toLowerCase() : 'auto' },
    frame: { zoom: clamp(raw.frame?.zoom, 1, 3, 1), x: clamp(raw.frame?.x, -1, 1, 0), y: clamp(raw.frame?.y, -1, 1, 0) },
    grain: clamp(raw.grain, 0, 1, 0.35), vignette: clamp(raw.vignette, 0, 1, 0.25), photo, traits, ...(mix && { mix }), ...(take && { take }),
  };
}

export const colorsOf = (r) => r.colors ?? tuned(paletteById(r.palette).colors, { hue: r.hue + keyHue(r.traits.key), vivid: r.vivid });

/** A cover for a composition, with the colours and letters that suit it. */
export function coverOf(traits, { family, palette, seed = 1, title = '', artist = '', take = 0 }) {
  const f = { ...familyById(family), ...(({ draw, ...x } = {}) => x)(familyById(family).takes?.[take - 1]) };
  return normalizeCover({ family, palette, seed, title, artist, take, grain: f.grain, vignette: 0.25, lettering: { face: f.face, place: f.place, finish: f.finish }, traits });
}

/**
 * A layered cover: every layer chosen for this song. `keep` fixes layers, `avoid` holds covers already shown.
 */
export function mixedCover(traits, { sense = 'literal', seed = 1, title = '', artist = '', keep = {}, avoid = [], bias = {} } = {}) {
  const past = avoid.filter((x) => x.mix);
  const mix = mixFor(traits, { sense, seed, title, keep, bias, avoid: past.map((x) => x.mix) });
  const dress = dressFor(traits, mix, { seed, bias, avoid: avoid.map((x) => ({ palette: x.palette, face: x.lettering.face, place: x.lettering.place })) });
  return normalizeCover({ family: 'mix', mix, seed, palette: dress.palette, hue: dress.hue, title, artist, grain: 0.28, vignette: mix.ground === 'oscuro' ? 0.25 : 0.08, lettering: { face: dress.face, place: dress.place, size: dress.place === 'gigante' ? 1 : dress.size, align: dress.align, finish: mix.style === 'neon' ? 'neon' : 'limpio' }, traits });
}

/** What makes two covers look like the same recipe: the composition, whatever its colours and letters. */
export const recipeOf = (x) => (x.mix ? `mix:${x.mix.layout}` : x.family);
/** A number for a song, so that two songs of one style do not start from the same covers. */
const saltOf = (traits, title) => [...`${title}|${traits.bpm}|${traits.key}|${traits.id}`].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 999983, 7);

/**
 * Several covers for a song, the most fitting first. `recent` holds the covers of the last songs, the newest first:
 * their compositions wait for another day. `keep` is the current recipe and `locks` what must not change in it.
 */
export function propose(traits, { count = 6, seed = 1, title = '', artist = '', keep = null, locks = {}, bias = {}, series = null, recent = [] } = {}) {
  // One that says it, one that tells it sideways and one that only moves; one of each three is a composition of the house.
  const senses = Object.keys(SENSES);
  const held = heldBy(keep?.mix, locks);
  const layered = series || (locks.family && keep?.mix) || locks.symbols || locks.print;
  if (locks.family && keep && !keep.mix) return single(traits, { count, seed, title, artist, keep, locks });
  const past = series ? [] : recent.slice(0, 6);
  const tired = new Set(past.map(recipeOf));
  const salt = saltOf(traits, title);
  const old = layered ? [] : single(traits, { count: Math.floor(count / 3), seed, title, artist, keep, locks, tired });
  const out = [];
  let drawn = 0;
  for (let i = 0; i < count; i++) {
    if (i % 3 === 2 && old.length) { out.push(old.shift()); continue; }
    const sense = senses[drawn++ % 3];
    let x;
    // A composition seen in the last songs, or in this round, gets other chances before it is accepted.
    for (let go = 0; go < 8; go++) {
      x = mixedCover(traits, { sense, seed: seed * 1009 + i * 31 + salt * 17 + go * 7577, title, artist, bias, avoid: [...past, ...out], keep: { ...held, ...series?.mix } });
      if (held.layout || series?.mix?.layout || !(tired.has(recipeOf(x)) || out.some((y) => recipeOf(y) === recipeOf(x)))) break;
    }
    if (series) Object.assign(x, { lettering: { ...x.lettering, ...series.lettering }, grain: series.grain ?? x.grain });
    if (keep && locks.palette) Object.assign(x, { palette: keep.palette, hue: keep.hue, vivid: keep.vivid, colors: keep.colors });
    if (keep && locks.lettering) x.lettering = { ...keep.lettering };
    if (keep?.photo) x.photo = { ...keep.photo };
    out.push(normalizeCover(x));
  }
  return out;
}
/** Proposals from the compositions that draw the song itself. */
function single(traits, { count, seed, title, artist, keep, locks, tired = new Set() }) {
  const r = rngFrom(seed * 7919 + 13 + saltOf(traits, title) * 101);
  const best = familiesFor(traits);
  const colors = palettesFor(traits);
  const out = [];
  // The first round shows the best ones; later rounds reach further down the list.
  const round = Math.max(0, seed - 1);
  const from = (round * count) % best.length;
  // The style leads and the song decides: the best ones change places with their neighbours, the ones just used wait.
  const families = [...best.slice(from), ...best.slice(0, from)].map((f, i) => [f, i + r() * 7 + (tired.has(f.id) ? 100 : 0)]).sort((a, b) => a[1] - b[1]).map(([f]) => f);
  for (let i = 0; i < count; i++) {
    const family = locks.family && keep ? keep.family : families[i % families.length].id;
    const palette = locks.palette && keep ? keep.palette : colors[(i * 2 + round * 2 + Math.floor(r() * 4)) % Math.min(9, colors.length)].id;
    const x = coverOf(traits, { family, palette, seed: 1 + Math.floor(r() * 1e9), title, artist, take: Math.floor(r() * takesOf(family)) });
    if (keep && locks.palette) Object.assign(x, { hue: keep.hue, vivid: keep.vivid, colors: keep.colors });
    if (keep && locks.lettering) x.lettering = { ...keep.lettering };
    if (keep?.photo) x.photo = { ...keep.photo };
    if (keep && locks.family) Object.assign(x, { frame: { ...keep.frame }, grain: keep.grain });
    out.push(x);
  }
  return out;
}

/** The same idea told again: another draw, and small changes in what is not locked. */
export function vary(cover, locks = {}, seed = cover.seed + 1, bias = {}) {
  const r = rngFrom(seed * 31 + 5);
  if (cover.mix) {
    // Two layers move, the rest of the idea stays.
    const free = ['scene', 'style', 'light', 'texture', 'frame', 'shape', 'ground', 'symbols'].filter((k) => !(k in heldBy(cover.mix, locks)));
    const keep = { ...cover.mix };
    for (let i = 0; i < 3 && free.length; i++) delete keep[free.splice(Math.floor(r() * free.length), 1)[0]];
    const x = mixedCover(cover.traits, { sense: cover.mix.sense, seed, title: cover.title, artist: cover.artist, bias, keep });
    if (locks.palette) Object.assign(x, { palette: cover.palette, hue: cover.hue, vivid: cover.vivid, colors: cover.colors });
    if (locks.lettering || r() < 0.5) x.lettering = { ...cover.lettering };
    return normalizeCover({ ...cover, ...x, frame: cover.frame, photo: cover.photo });
  }
  const x = structuredClone(cover);
  x.seed = 1 + Math.floor(r() * 1e9);
  // Half of the times it is built another way, when its composition knows more than one.
  if (!locks.family && takesOf(x.family) > 1 && r() < 0.5) { x.take = ((x.take ?? 0) + 1 + Math.floor(r() * (takesOf(x.family) - 1))) % takesOf(x.family); if (!locks.lettering) x.lettering = coverOf(x.traits, x).lettering; }
  if (!locks.palette && !x.colors) {
    if (r() < 0.5) x.palette = palettesFor(cover.traits)[Math.floor(r() * 6)].id;
    x.hue = Math.round((r() - 0.5) * 36);
  }
  if (!locks.lettering) {
    const near = { recta: ['gruesa', 'fina'], ancha: ['gruesa', 'recta'], romana: ['libro', 'cursiva'], estrecha: ['gruesa', 'bloque'], redonda: ['bloque', 'mano'], libro: ['cursiva', 'romana'] }[x.lettering.face];
    if (near && r() < 0.4) x.lettering.face = near[Math.floor(r() * near.length)];
    if (r() < 0.35) x.lettering.place = ['abajo', 'arriba', 'centro', 'gigante', 'esquinas'][Math.floor(r() * 5)];
  }
  return normalizeCover(x);
}
