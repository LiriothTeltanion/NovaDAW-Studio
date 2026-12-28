import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { INSTRUMENT_FAMILIES, INSTRUMENTS } from '../js/atlas/instruments.js';
import { FORMS, METHOD_FAMILIES, METHODS } from '../js/atlas/methods.js';
import { PLACES, REGIONS } from '../js/atlas/places.js';
import { KITS, RHYTHM_FAMILIES, RHYTHMS, seatRhythm } from '../js/atlas/rhythms.js';
import { SCALE_FAMILIES, SCALES } from '../js/atlas/scales.js';
import { LEVELS, levelOf, sourcesOf } from '../js/atlas/sources.js';
import { MOODS, STYLES, TEXTURES } from '../js/atlas/styles.js';
import { SYNTH_PRESETS } from '../js/genres.js';
import { libraryEntry } from '../js/library/bank.js';
import { MODES } from '../js/theory.js';
import { KINDS } from '../js/tracks.js';

const pieces = new Set(['bateria-estudio', 'percusion-latina', 'palmadas'].flatMap((k) => Object.keys(libraryEntry(k).pieces)));
const ids = (list) => new Set(list.map((x) => x.id));

test('the atlas is broad and every card has its own name', () => {
  for (const [list, least] of [[INSTRUMENTS, 270], [STYLES, 100], [SCALES, 78], [RHYTHMS, 93], [METHODS, 49]]) {
    assert.ok(list.length >= least);
    assert.equal(ids(list).size, list.length);
    for (const x of list) assert.ok(x.name && (x.note ?? x.what), x.id);
  }
});

test('places, families and links between cards exist', () => {
  for (const p of Object.values(PLACES)) assert.ok(REGIONS[p[3]] && Math.abs(p[1]) <= 80 && Math.abs(p[2]) <= 180, p[0]);
  for (const x of [...INSTRUMENTS, ...STYLES, ...SCALES, ...RHYTHMS]) assert.ok(PLACES[x.place], x.id);
  for (const x of INSTRUMENTS) assert.ok(INSTRUMENT_FAMILIES[x.family], x.id);
  for (const x of SCALES) assert.ok(SCALE_FAMILIES[x.family] && MODES[x.mode], x.id);
  for (const x of RHYTHMS) assert.ok(RHYTHM_FAMILIES[x.family], x.id);
  for (const x of METHODS) assert.ok(METHOD_FAMILIES[x.family], x.id);
  const all = { scales: ids(SCALES), rhythms: ids(RHYTHMS), roots: ids(STYLES), lead: ids(INSTRUMENTS), comp: ids(INSTRUMENTS), bass: ids(INSTRUMENTS) };
  for (const s of STYLES) {
    for (const [key, known] of Object.entries(all)) for (const id of s[key]) assert.ok(known.has(id), `${s.id}: ${key} ${id}`);
    for (const m of s.moods) assert.ok(MOODS[m], m);
    assert.ok(TEXTURES[s.texture] && FORMS[s.form] && s.from <= s.to && s.to <= 2026, s.id);
    if (s.art) assert.ok(existsSync(new URL(`../art/fondos/${s.art}.webp`, import.meta.url)), s.art);
  }
});

test('every instrument has a sound the studio can play', () => {
  for (const x of INSTRUMENTS) {
    if (x.sound.startsWith('d:')) for (const p of x.sound.slice(2).split(',')) assert.ok(pieces.has(p) || KINDS[p]?.type === 'drum', `${x.id}: ${p}`);
    else assert.ok(SYNTH_PRESETS[x.sound], `${x.id}: ${x.sound}`);
    assert.ok('=~?'.includes(x.match), x.id);
    assert.ok(x.hi === 0 || x.hi - x.lo >= 3, x.id);
  }
});

test('scales climb inside the octave and rhythms fill their cycle', () => {
  for (const s of SCALES) {
    assert.equal(s.cents[0], 0, s.id);
    assert.ok(s.cents.every((c, i) => c < 1200 && (!i || c > s.cents[i - 1])), s.id);
  }
  for (const r of RHYTHMS) {
    for (const [lane, hits] of Object.entries(r.lanes)) {
      assert.equal(hits.length, r.pulses, `${r.id} ${lane}`);
      const piece = KITS[r.kit][lane];
      assert.ok(pieces.has(piece) || KINDS[piece], `${r.id} ${lane}`);
    }
    const seat = seatRhythm(r);
    assert.ok(seat.bpm >= 40 && seat.bpm <= 220 && Number.isInteger(seat.grain), r.id);
  }
});

test('each card says how far it was checked', () => {
  for (const [kind, list] of Object.entries({ instrument: INSTRUMENTS, style: STYLES, rhythm: RHYTHMS, scale: SCALES, method: METHODS })) for (const x of list) {
    assert.ok(LEVELS[levelOf(kind, x)], x.id);
    for (const s of sourcesOf(kind, x)) assert.match(s.url, /^https?:\/\/[^ ]+$/);
    if (levelOf(kind, x) !== 'pendiente') assert.ok(sourcesOf(kind, x).length, x.id);
  }
});

test('the check column and the heritage page of every instrument keep their format', () => {
  for (const x of INSTRUMENTS) {
    assert.match(x.check, /^[pyntiar]*$/, x.id);
    assert.ok(!x.unesco || /^[A-Z]{2,4}\/[a-z0-9-]+-\d{5}$/.test(x.unesco), `${x.id}: ${x.unesco}`);
  }
  assert.ok(INSTRUMENTS.filter((x) => x.check.includes('t')).length > 150);
});
