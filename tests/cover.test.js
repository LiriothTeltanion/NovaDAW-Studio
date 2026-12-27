// The cover studio: what it reads from a song, the recipe it keeps and the tags it writes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { encodeWav } from '../js/audio/wav.js';
import { FAMILIES, familiesFor } from '../js/cover/families.js';
import { FACES, isRtl, splitLines } from '../js/cover/lettering.js';
import { contrast, luminance, PALETTES, rgbOf, tuned } from '../js/cover/palette.js';
import { coverOf, normalizeCover, propose, vary } from '../js/cover/recipe.js';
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
    assert.equal(new Set(six.map((x) => x.family)).size, 6);
  }
  assert.ok(FAMILIES.length >= 12);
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
  assert.ok(JSON.stringify(cover).length < 4000);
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
    assert.ok(existsSync(`art/type/${file}-latin.woff2`), file);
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
