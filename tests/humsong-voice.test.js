import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSong, harmonies, hear, heardNotes, perform, playerEntry, PLAYS, sketchOf, SYNTH_FAMILIES, synthSingers } from '../js/humsong.js';
import { companions } from '../js/humsong/play.js';
import { heardHits } from '../js/humsong/beatbox.js';
import { MOST, readMouth, recognise, spread, teach } from '../js/humsong/mouth.js';
import { chordClasses } from '../js/chords.js';
import { normalizeExpression } from '../js/notedetail.js';
import { makeTrack } from '../js/project.js';
import { scaleClasses } from '../js/theory.js';
import { layersOf, pitchCurve } from '../js/vst/expression.js';
import { sing, writeMelody } from './lab/hums.js';
import { exam, lesson } from './lab/mouth-report.mjs';

const melody = writeMelody({ key: 9, mode: 'aeolian', bars: 4, center: 60, seed: 4 });
const sung = (options = {}) => { const take = sing(melody, { bpm: 96, singer: 'mujer', syllable: 'da', seed: 5, ...options }); return hear([take.samples], take.rate, { bpm: 96 }); };

test('mouth drums learn from a few examples of each sound', () => {
  const kinds = ['kick', 'snare', 'hat', 'openhat', 'tom', 'clap', 'rim', 'crash'];
  const options = { rough: 0.8, phone: true };
  const mouth = lesson(kinds, options);
  const taught = exam(kinds, options, mouth, { seed: 7 }).right;
  assert.ok(taught >= 0.85, String(taught));
  assert.ok(taught > exam(kinds, options, null, { seed: 7 }).right + 0.3);
  assert.equal(recognise(mouth.kick[0], { kick: mouth.kick }), null, 'one sound alone decides nothing');
  assert.deepEqual(readMouth({ kick: [[1, 2]], moo: mouth.kick, hat: 'x' }), {});
  let many = {};
  for (let i = 0; i < 20; i++) many = teach(many, 'kick', [mouth.kick[0]]);
  assert.equal(many.kick.length, MOST);
});

test('a correction reaches the hits that sound the same, and only those', () => {
  const mouth = lesson(['kick', 'rim'], { rough: 0.3 });
  const hits = [...mouth.kick.map((colour) => ({ kind: 'snare', colour })), ...mouth.rim.map((colour) => ({ kind: 'snare', colour }))];
  hits[0] = { ...hits[0], kind: 'kick', fixed: true };
  assert.deepEqual(spread(hits).map((h) => h.kind), [...mouth.kick.map(() => 'kick'), ...mouth.rim.map(() => 'snare')]);
});

test('the whole path of the voice can reach the instrument', () => {
  const got = sung({ vibrato: 0.5 });
  const out = perform(got.notes, { lib: 'violin', follow: 'voz' }, { bpm: 96 });
  const held = out.filter((n) => n.x?.line);
  assert.ok(held.length > out.length * 0.7);
  assert.ok(held.every((n) => n.x.line.length <= 32 && !n.x.bend && !n.x.vib));
  assert.ok(perform(got.notes, { lib: 'piano', follow: 'voz' }, { bpm: 96 }).every((n) => !n.x?.line));
  assert.deepEqual(normalizeExpression({ line: [0, 0, 0] }), null);
  assert.deepEqual(normalizeExpression({ line: [0, 5000, 10.4] }), { line: [0, 1200, 10] });
});

test('fewer or more details, as asked', () => {
  const { line } = sung({ syllable: 'legato' });
  const count = (ear) => heardNotes(line, ear).length;
  assert.ok(count({ detail: 0 }) <= count({}) && count({}) <= count({ detail: 1 }));
  assert.ok(count({ shortest: 300 }) < count({}));
});

test('one voice becomes an octave, two voices, chords or an arpeggio inside the harmony', () => {
  const { notes } = sung();
  const { chords } = harmonies(notes, { key: 9, mode: 'aeolian', bars: 4 })[0];
  const song = { key: 9, mode: 'aeolian', chords };
  const line = perform(notes, { lib: 'piano' }, { bpm: 96 });
  const scale = scaleClasses(9, 'aeolian');
  assert.deepEqual(companions(line, { lib: 'piano' }, song), []);
  assert.equal(companions(line, { lib: 'piano', voices: 'octava' }, song).length, line.length);
  assert.ok(companions(line, { lib: 'piano', voices: 'tercera' }, song).every((n) => scale.has(n.pitch % 12)));
  for (const voices of ['acorde', 'arpegio']) {
    const more = companions(line, { lib: 'piano', voices }, song);
    assert.ok(more.length > 4, voices);
    assert.ok(more.every((n) => new Set(chordClasses(chords[Math.min(chords.length - 1, Math.floor(n.step / 16))])).has(n.pitch % 12)), voices);
  }
  const p = buildSong(sketchOf({ notes, bpm: 96, ...song, player: { lib: 'piano', voices: 'acorde' }, form: 'melodia' }));
  assert.ok(Object.values(p.patterns)[0].notes[p.tracks[0].id].length > line.length);
});

test('synths sing like recorded instruments', () => {
  const { notes } = sung();
  for (const [family] of SYNTH_FAMILIES) {
    const list = synthSingers(family.slice(6));
    assert.ok(list.length > 3, family);
    for (const entry of [list[0], list.at(-1)]) {
      const out = perform(notes, { lib: entry.id }, { bpm: 96 });
      assert.ok(out.every((n) => n.pitch >= entry.lo && n.pitch <= entry.hi), entry.id);
    }
  }
  assert.equal(playerEntry('preset:nope'), null);
  const p = buildSong(sketchOf({ notes, bpm: 96, key: 9, mode: 'aeolian', chords: harmonies(notes, { key: 9, mode: 'aeolian', bars: 4 })[0].chords, player: { lib: 'preset:supersaw', brightness: 0.5 } }));
  assert.equal(p.tracks[0].preset, 'supersaw');
  assert.ok(PLAYS.every(([id, name, text, set]) => id && name && text && Object.keys(set).length >= 5));
});

test('plugins receive the path of the voice and the tuning of the track', () => {
  const path = [0, 50, -50, 0];
  const layers = layersOf([[0, 48000, 60, 0.8, { line: path }], [96000, 144000, 62, 0.8, { off: -50 }]], 48000);
  assert.deepEqual(layers.flatMap((l) => l.cents ?? []).filter(([, c]) => c === 50).length, 1);
  assert.ok(layers.flatMap((l) => l.cents ?? []).some(([, c]) => c === -50));
  // A chord with one shared deviation is one layer; two deviations need two.
  const chord = (a, b) => layersOf([[0, 100, 60, 1, { off: a }], [0, 100, 64, 1, { off: b }]], 48000).length;
  assert.deepEqual([chord(-50, -50), chord(-50, 20)], [1, 2]);
  assert.deepEqual(pitchCurve([[0, 48000, 60, 1, { off: 30 }]], 48000), [[0, 30]]);
  assert.ok(makeTrack({ kind: 'lead' }));
});
