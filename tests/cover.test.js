// The cover studio: what it reads from a song, the recipe it keeps and the tags it writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { encodeWav } from '../js/audio/wav.js';
import { FAMILIES, familiesFor, takesOf } from '../js/cover/families.js';
import { FACES, isRtl, PLACES, splitLines } from '../js/cover/lettering.js';
import { LAYOUT_IDS, LAYOUTS } from '../js/cover/layouts.js';
import { agrees, settle, tooClose, whyOf } from '../js/cover/mix.js';
import { SCENES } from '../js/cover/mix-paint.js';
import { contrast, inksOf, luminance, PALETTES, rgbOf, tuned } from '../js/cover/palette.js';
import { coverOf, mixedCover, normalizeCover, propose, recipeOf, vary } from '../js/cover/recipe.js';
import { writeMp4 } from '../js/cover/mp4.js';
import { SYMBOLS } from '../js/cover/symbols.js';
import { THEMES, themesOf } from '../js/cover/themes.js';
import { id3, imageSize, tagAudio } from '../js/cover/tags.js';
import { motifOf, songTraits, withMix } from '../js/cover/traits.js';
import { createDemo } from '../js/demo.js';
import { createEmptyProject, normalizeProject } from '../js/project.js';
import { buildStyle, STYLES } from '../js/styles.js';

const demo = createDemo();
const traits = songTraits(demo);

test('every ready-made style gives a complete reading and proposals of its own', () => {
  for (const s of STYLES) {
    const t = songTraits(buildStyle(s));
    assert.ok(Math.max(...t.energy) === 100, `${s.name}: no energy`);
    assert.ok(t.parts.length > 1, `${s.name}: no parts`);
    assert.equal(t.family, s.family);
    const six = propose(t, { count: 6 });
    assert.equal(new Set(six.map((x) => x.mix?.layout ?? x.family)).size, 6);
  }
  assert.ok(FAMILIES.length >= 12);
});

test('no recipe rules: the songs of one person do not repeat a composition, and none is seen too often', () => {
  const seen = new Map();
  let all = 0;
  for (const [k, s] of STYLES.entries()) {
    const recent = [];
    for (let i = 0; i < 6; i++) {
      const t = songTraits(buildStyle(s, { seed: i + 1 }));
      const nine = propose(t, { count: 9, title: `${s.name} ${k}`, recent });
      assert.ok(nine.every((x) => !recent.slice(0, 4).some((y) => recipeOf(y) === recipeOf(x))), s.name);
      recent.unshift(nine[(i * 4) % 9]);
      for (const x of nine) { seen.set(recipeOf(x), (seen.get(recipeOf(x)) ?? 0) + 1); all++; }
    }
  }
  const [id, most] = [...seen].sort((a, b) => b[1] - a[1])[0];
  assert.ok(most / all < 0.04, `${id}: ${((most / all) * 100).toFixed(1)} %`);
  assert.ok(seen.size > 60);
});

test('a composition built another way keeps its number and its letters, and an unknown way is the first one', () => {
  for (const f of FAMILIES) for (let take = 0; take < takesOf(f.id); take++) {
    const x = coverOf(traits, { family: f.id, palette: 'brasa', seed: 3, take });
    assert.equal(x.take ?? 0, take, f.id);
    assert.deepEqual(normalizeCover(JSON.parse(JSON.stringify(x))), x);
  }
  assert.ok(!('take' in normalizeCover({ ...coverOf(traits, { family: 'eclipse', palette: 'brasa' }), take: 9 })));
  for (const id of ['sigil', 'chrome', 'loom', 'collage', 'portrait']) assert.ok(takesOf(id) >= 4, id);
});

test('an empty song can have a cover too', () => {
  const t = songTraits(createEmptyProject());
  assert.ok(t.energy.every((v) => v === 0));
  assert.ok(propose(t, { title: '' }).length === 6);
});

test('a cover survives being saved, and a song without one keeps the same file', () => {
  const cover = coverOf(traits, { family: 'eclipse', palette: 'brasa', seed: 7, title: 'Mañana', artist: 'Yo' });
  assert.deepEqual(normalizeCover(JSON.parse(JSON.stringify(cover))), cover);
  const p = normalizeProject(JSON.parse(JSON.stringify({ ...demo, cover })));
  assert.deepEqual(p.cover, cover);
  assert.ok(!('cover' in normalizeProject(JSON.parse(JSON.stringify(demo)))));
  // What the words name travels with the cover (some 200 characters), or the sentence would forget why it was drawn.
  assert.ok(cover.traits.told.things.length > 0);
  assert.ok(JSON.stringify(cover).length < 4200);
});

test('a damaged cover is repaired or left out, never trusted', () => {
  assert.equal(normalizeCover('x'), null);
  assert.equal(normalizeCover({}), null);
  const x = normalizeCover({ traits: { energy: ['a', 900], scene: '../../x' }, family: 'photo', photo: { id: '../x' }, colors: ['red'], lettering: { face: 'constructor', size: 99 }, title: 'a'.repeat(500) });
  assert.equal(x.traits.scene, null);
  assert.equal(x.photo, null);
  assert.notEqual(x.family, 'photo');
  assert.equal(x.colors, null);
  assert.ok(Object.hasOwn(FACES, x.lettering.face));
  assert.equal(x.lettering.size, 1.6);
  assert.equal(x.title.length, 80);
});

test('what is locked stays when asking for others', () => {
  const keep = propose(traits)[2];
  keep.hue = 40; keep.lettering.face = 'mano';
  for (const x of propose(traits, { seed: 5, keep, locks: { palette: true, lettering: true } })) {
    assert.deepEqual([x.palette, x.hue, x.lettering], [keep.palette, 40, keep.lettering]);
  }
  assert.ok(propose(traits, { seed: 5, keep, locks: { family: true } }).every((x) => x.family === keep.family));
  const v = vary(keep, { palette: true, lettering: true }, 9);
  assert.deepEqual([v.palette, v.hue, v.lettering, v.family], [keep.palette, 40, keep.lettering, keep.family]);
  assert.notEqual(v.seed, keep.seed);
});

test('the same recipe always gives the same proposals', () => {
  assert.deepEqual(propose(traits, { seed: 3 }), propose(traits, { seed: 3 }));
  assert.equal(familiesFor({ ...traits, id: 'blackgaze', family: 'metal' })[0].id, 'mist');
});

test('the words are heard in three languages', () => {
  assert.equal(motifOf('Las olas del mar'), 'mar');
  assert.equal(motifOf('City lights and traffic'), 'ciudad');
  assert.equal(motifOf('הלילה הארוך'), 'noche');
  assert.equal(motifOf('Marta y Marcos'), null);
  assert.ok(isRtl('הלילה') && isRtl('2 לילות') && !isRtl('Noche לילה'));
});

test('a title is shared between lines as evenly as possible', () => {
  const width = (t) => t.length;
  assert.deepEqual(splitLines(['Donde', 'termina', 'la', 'noche'], 2, width), ['Donde termina', 'la noche']);
  assert.deepEqual(splitLines(['uno', 'dos', 'tres'], 3, width), ['uno', 'dos', 'tres']);
  assert.equal(splitLines('Todo lo que no dije a tiempo'.split(' '), 3, width).join(' '), 'Todo lo que no dije a tiempo');
});

test('every palette can be read, also after turning its hue', () => {
  for (const x of PALETTES) for (const hue of [0, 90, 180]) {
    const c = tuned(x.colors, { hue });
    assert.ok(contrast(luminance(rgbOf(c[0])), luminance(rgbOf(c[4]))) > 7, `${x.id} at ${hue}`);
  }
});

test('every typeface travels with the app', () => {
  for (const f of Object.values(FACES)) for (const file of [f.file, f.hebrew].filter(Boolean)) {
    assert.ok(existsSync(`art/type/${file}-latin.woff2`) || file !== f.file, file);
    assert.ok(existsSync(`art/type/${file}-hebrew.woff2`) || f.hebrew, file);
  }
  assert.match(readFileSync('art/type/OFL.txt', 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/);
});

test('the shape of a mix is measured on its sound', () => {
  const rate = 8000;
  const ch = Float32Array.from({ length: rate * 4 }, (_, i) => Math.sin((i / rate) * 2 * Math.PI * 60) * (i > rate * 2 ? 0.8 : 0.1));
  const t = withMix(traits, [ch, ch], rate);
  assert.ok(t.heard && t.energy[8] < 20 && t.energy[50] > 95);
  assert.ok(t.low[50] > 95 && t.high[50] <= 100);
});

// ---------- tags ----------

const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0x05, 0x78, 0x05, 0x78, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1, 0xff, 0xd9);
const tags = { title: 'Mañana · לילה', artist: 'Yo', bpm: 120, picture: jpeg };
const has = (bytes, part) => Buffer.from(bytes).includes(Buffer.from(part));

test('WAV: the sound is untouched and the sizes add up', () => {
  assert.deepEqual(imageSize(jpeg), [1400, 1400]);
  const wav = new Uint8Array(encodeWav([new Float32Array(101).fill(0.2)], 48000, { bitDepth: 24 }));
  const out = tagAudio(wav, tags);
  const v = new DataView(out.buffer);
  assert.equal(v.getUint32(4, true), out.length - 8);
  let at = 12;
  const chunks = {};
  while (at < out.length) { const size = v.getUint32(at + 4, true); chunks[String.fromCharCode(...out.subarray(at, at + 4))] = out.subarray(at + 8, at + 8 + size); at += 8 + size + (size % 2); }
  assert.equal(at, out.length);
  assert.deepEqual(chunks.data, wav.subarray(44, 44 + chunks.data.length));
  assert.ok(has(chunks['id3 '], 'Mañana · לילה') && has(chunks['id3 '], jpeg));
});

test('MP3: an old tag gives way to the new one', () => {
  const sound = Uint8Array.of(0xff, 0xfb, 0x90, 0x44, 1, 2, 3);
  const once = tagAudio(sound, { title: 'Vieja' });
  const twice = tagAudio(once, tags);
  assert.ok(!has(twice, 'Vieja'));
  assert.deepEqual(twice.subarray(-7), sound);
  assert.equal(twice.length, id3(tags).length + 7);
});

test('FLAC: the first block stays first and the last one is marked', () => {
  const info = new Uint8Array(34).fill(7);
  const flac = Uint8Array.from([...Buffer.from('fLaC'), 0, 0, 0, 34, ...info, 1 | 128, 0, 0, 2, 0, 0, 0xff, 0xf8, 9, 9]);
  const out = tagAudio(flac, tags);
  let at = 4;
  const types = [];
  for (let last = false; !last;) { last = out[at] > 127; types.push(out[at] & 127); at += 4 + ((out[at + 1] << 16) | (out[at + 2] << 8) | out[at + 3]); }
  assert.deepEqual(types, [0, 4, 6]);
  assert.deepEqual([...out.subarray(at)], [0xff, 0xf8, 9, 9]);
  assert.ok(has(out, 'TITLE=Mañana'));
});

test('an unknown sound comes back as it was', () => {
  const x = Uint8Array.of(1, 2, 3, 4, 5);
  assert.equal(tagAudio(x, tags), x);
});

// ---------- the layered engine ----------

const NAMES = ['Donde termina la noche', 'Limonada en la azotea', 'Paper Boats', 'הלילה הארוך', 'Relámpago', 'Raíces', 'Golden Teeth', 'Marea alta', 'Carta a nadie', 'Desierto eléctrico', 'Midnight Laundry', 'הביתה בגשם', 'Sin nombre', 'Reloj de arena', 'Bailar descalzos'];
const songs = NAMES.flatMap((title, i) => Object.keys(Object.groupBy(STYLES, (s) => s.family)).map((family, j) => ({ title, traits: { ...traits, family, bpm: 60 + ((i * 37 + j * 23) % 130), key: (i + j) % 12, minor: (i + j) % 2 === 0, mood: { ...traits.mood, dark: ((i * 29 + j * 17) % 90) + 5 }, themes: themesOf(title) } })));

test('the title and the words give themes in three languages', () => {
  const first = (x) => themesOf(x)[0]?.[0];
  assert.equal(first('Donde termina la noche'), 'noche');
  assert.equal(first('Autopista a Marte'), 'camino');
  assert.equal(first('הביתה בגשם'), 'lluvia');
  assert.equal(first('Burning letters'), 'fuego');
  assert.deepEqual(themesOf('Marta canta', ''), []);
  assert.ok(themesOf('Marta', 'el mar me espera\nel mar').some(([id]) => id === 'mar'));
});

test('everything the themes and the compositions name exists', () => {
  for (const [id, x] of Object.entries(THEMES)) for (const s of [...x.literal, ...x.metaphor, ...x.abstract]) assert.ok(SYMBOLS[s], `${id}: ${s}`);
  for (const [id, [, idea, rules]] of Object.entries(LAYOUTS)) {
    assert.ok(idea && rules.sense && rules.place, id);
    for (const s of rules.scenes.split(' ').filter(Boolean)) assert.ok(SCENES[s], `${id}: ${s}`);
    for (const s of rules.place.split(' ')) assert.ok(PLACES[s], `${id}: ${s}`);
  }
  assert.ok(LAYOUT_IDS.length >= 40);
  assert.ok(Object.keys(SYMBOLS).length >= 120);
});

test('five hundred songs get five hundred different covers, and no layer fights another', () => {
  const seen = new Set();
  const layouts = {};
  const senses = ['literal', 'metafora', 'abstracta'];
  for (let i = 0; i < 500; i++) {
    const { title, traits: t } = songs[i % songs.length];
    const c = mixedCover(t, { sense: senses[i % 3], seed: i + 1, title });
    const m = c.mix;
    seen.add(JSON.stringify([m, c.palette, c.lettering]));
    layouts[m.layout] = (layouts[m.layout] ?? 0) + 1;
    assert.ok(!tooClose(m, c.palette), JSON.stringify(m));
    for (const k of ['scene', 'texture', 'light', 'frame']) assert.ok(agrees({ ...m, [k]: undefined }, k, m[k]), `${k} ${m[k]} in ${JSON.stringify(m)}`);
    const rules = LAYOUTS[m.layout][2];
    assert.ok(!rules.dark || m.ground === 'oscuro', m.layout);
    assert.ok(rules.sense.includes({ literal: 'l', metafora: 'm', abstracta: 'a' }[m.sense]));
    assert.match(whyOf(t, m), /\.$/);
  }
  assert.equal(seen.size, 500);
  assert.ok(Object.keys(layouts).length >= 45, `only ${Object.keys(layouts).length} compositions in use`);
  assert.ok(Math.max(...Object.values(layouts)) < 40, 'one composition takes too much');
});

test('a layered cover survives being saved, and unknown layers fall back', () => {
  const c = mixedCover(songs[3].traits, { seed: 9, title: songs[3].title });
  assert.deepEqual(normalizeCover(JSON.parse(JSON.stringify(c))), c);
  const broken = normalizeCover({ ...c, mix: { ...c.mix, layout: '__proto__', symbols: ['x', 7] } });
  assert.ok(LAYOUTS[broken.mix.layout] && SYMBOLS[broken.mix.symbols[0]]);
  assert.equal(normalizeCover({ ...c, family: 'mix', mix: null }).family === 'mix', false);
});

test('proposals bring one literal, one metaphor and one abstract, and locks are kept', () => {
  const nine = propose(traits, { count: 9, title: 'Marea alta' });
  assert.deepEqual(nine.filter((x) => x.mix).slice(0, 3).map((x) => x.mix.sense), ['literal', 'metafora', 'abstracta']);
  assert.equal(new Set(nine.filter((x) => !x.mix).map((x) => x.family)).size, 3);
  assert.equal(new Set(nine.map(recipeOf)).size, 9);
  const keep = nine[0];
  for (const x of propose(traits, { count: 6, seed: 4, keep, locks: { symbols: true, print: true } })) {
    assert.deepEqual(x.mix.symbols, keep.mix.symbols);
    assert.equal(x.mix.style, keep.mix.style);
  }
  for (const x of propose(traits, { count: 6, seed: 4, keep, locks: { family: true, palette: true } })) assert.deepEqual([x.mix.layout, x.palette], [keep.mix.layout, keep.palette]);
});

test('the three knobs lean the choice', () => {
  const share = (bias, test) => { let n = 0; for (let i = 0; i < 200; i++) { const { title, traits: t } = songs[i % songs.length]; if (test(mixedCover(t, { seed: i + 1, title, bias }))) n++; } return n; };
  assert.ok(share({ light: 1 }, (c) => c.mix.ground === 'oscuro') < share({ light: -1 }, (c) => c.mix.ground === 'oscuro') / 2);
  const odd = (c) => ['cortes', 'sobreimpreso', 'eco', 'desenfocado', 'pixel', 'mosaico', 'puntillismo'].includes(c.mix.style);
  assert.ok(share({ strange: 1 }, odd) > share({ strange: -1 }, odd) * 1.5);
});

test('changing one layer keeps the others that still get along', () => {
  const c = mixedCover(songs[8].traits, { seed: 3, keep: { layout: 'silencio', ground: 'claro', scene: 'liso', style: 'plano' } });
  const neon = settle(c.traits, c.mix, { style: 'neon' });
  assert.deepEqual([neon.style, neon.ground, neon.layout], ['neon', 'oscuro', 'silencio']);
  const calm = settle(c.traits, c.mix, { light: 'halo' });
  assert.deepEqual({ ...calm, light: '' }, { ...c.mix, light: '' });
});

test('five inks from a photo, dark to light', () => {
  const data = new Uint8ClampedArray(4000 * 4);
  for (let i = 0; i < 4000; i++) data.set(i % 10 === 0 ? [230, 60, 40, 255] : i % 2 ? [20, 30, 60, 255] : [180, 200, 220, 255], i * 4);
  const five = inksOf(data);
  assert.equal(five.length, 5);
  const lum = five.map((c) => luminance(rgbOf(c)));
  assert.ok(lum[0] < lum[1] && lum[1] < lum[2] && lum[4] > lum[3]);
  const [r, g, b] = rgbOf(five[3]);
  assert.ok(r > g && r > b, five[3]);
  assert.equal(inksOf(new Uint8ClampedArray(40)), null);
});

test('MP4: boxes add up, the index comes first and every sample is where it says', () => {
  const sample = (n, fill, extra) => ({ data: new Uint8Array(n).fill(fill), ...extra });
  const file = writeMp4([
    { kind: 'video', width: 1080, height: 1080, scale: 90000, config: new Uint8Array([1, 100, 0, 40]), samples: [sample(30, 1, { key: true, duration: 3000 }), sample(12, 2, { key: false, duration: 3000 }), sample(9, 3, { key: false, duration: 3000 })] },
    { kind: 'audio', channels: 2, scale: 48000, bitrate: 192000, config: new Uint8Array([17, 144]), samples: [sample(7, 7, { duration: 1024 }), sample(8, 8, { duration: 1024 })], skip: 1024 },
  ], { title: 'Marea', artist: 'Nadie' });
  const view = new DataView(file.buffer);
  const boxes = (from, to) => { const out = []; for (let at = from; at < to;) { const size = view.getUint32(at); out.push([String.fromCharCode(...file.slice(at + 4, at + 8)), at, size]); assert.ok(size >= 8); at += size; } return out; };
  const top = boxes(0, file.length);
  assert.deepEqual(top.map(([t]) => t), ['ftyp', 'moov', 'mdat']);
  assert.equal(top.reduce((s, [, , n]) => s + n, 0), file.length);
  const find = (path, from, to) => path.reduce(([a, b], name) => { const [, at, size] = boxes(a, b).find(([t]) => t === name); return [at + 8, at + size]; }, [from, to]);
  const [, at, size] = top[1];
  const traks = boxes(at + 8, at + size).filter(([t]) => t === 'trak');
  assert.equal(traks.length, 2);
  for (const [i, first] of [[0, [1, 2, 3]], [1, [7, 8]]]) {
    const [a] = find(['mdia', 'minf', 'stbl', 'stco'], traks[i][1] + 8, traks[i][1] + traks[i][2]);
    const n = view.getUint32(a + 4);
    assert.deepEqual(Array.from({ length: n }, (_, j) => file[view.getUint32(a + 8 + j * 4)]), first);
  }
});
