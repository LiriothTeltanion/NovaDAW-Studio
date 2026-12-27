import test from 'node:test';
import assert from 'node:assert/strict';
import { chordFromPitches, chordsForMelody, fit, melodyWindows } from '../js/harmonize.js';
import { chordClasses, chordLabel, keyChords, spellChordsIn } from '../js/chords.js';
import { describeChanges } from '../js/compare.js';
import { dawProjectXml } from '../js/dawproject.js';
import { placeInSong, soundingRange, trimOld } from '../js/lastminute.js';
import { normalizeProject } from '../js/project.js';
import { createFromTemplate } from '../js/templates.js';

const note = (step, pitch, length = 4, velocity = 0.8) => ({ step, pitch, length, velocity });
const song = () => normalizeProject(createFromTemplate('synthwave'));

test('a melody made of one chord gets that chord', () => {
  const [near] = chordsForMelody([note(0, 60), note(4, 63), note(8, 67, 8)], { key: 0, mode: 'aeolian', start: 0, length: 16 });
  assert.equal(chordLabel(near.chords[0]), 'Dom');
  assert.ok(near.match > 0.99);
});

test('three proposals cover the stretch, stay in the key and are different', () => {
  const tune = [60, 63, 67, 65, 63, 62, 60, 58, 56, 60, 63, 62, 58, 62, 65, 67].map((p, i) => note(i * 4, p));
  const list = chordsForMelody(tune, { key: 0, mode: 'aeolian', start: 0, length: 64 });
  const own = new Set(keyChords(0, 'aeolian').flatMap(chordClasses));
  assert.equal(list.length, 3);
  for (const x of list) {
    assert.deepEqual(x.chords.map((c) => c.start), [0, 16, 32, 48]);
    assert.ok(x.chords.every((c) => chordClasses(c).every((n) => own.has(n))), x.name);
    assert.ok(x.match > 0.5, `${x.name} ${x.match}`);
  }
  assert.equal(new Set(list.map((x) => x.chords.map(chordLabel).join())).size, 3);
});

test('silence gives no chords and a short last window is kept', () => {
  assert.deepEqual(chordsForMelody([], { key: 0, mode: 'ionian', start: 0, length: 32 }), []);
  assert.deepEqual(melodyWindows([note(0, 60)], { start: 0, length: 24, each: 16 }).map((w) => w.length), [16, 8]);
  assert.equal(fit({ total: 0, weight: [] }, { root: 0, quality: 'maj', bass: null }), 0);
});

test('held keys are named, inversions included', () => {
  assert.equal(chordLabel(chordFromPitches([57, 60, 64])), 'Lam');
  assert.equal(chordLabel(chordFromPitches([48, 53, 57])), 'Fa/Do');
  assert.equal(chordLabel(chordFromPitches([57, 60, 64, 67])), 'Lam7');
  assert.equal(chordFromPitches([60, 61, 62]), null);
  assert.equal(chordFromPitches([60, 67]), null);
});

test('chords are written with the accidentals of the key', () => {
  const chord = { root: 3, quality: 'maj', bass: null };
  spellChordsIn(0, 'aeolian');
  assert.equal(chordLabel(chord), 'Mi♭');
  spellChordsIn(4, 'ionian');
  assert.equal(chordLabel(chord), 'Re#');
  spellChordsIn(9, 'aeolian');
  assert.equal(chordLabel({ root: 9, quality: 'min', bass: null }), 'Lam');
});

test('equal versions have no changes and each edit is told once', () => {
  const a = song();
  assert.deepEqual(describeChanges(a, structuredClone(a)), []);
  const b = structuredClone(a);
  b.bpm += 6;
  const bass = b.tracks.find((t) => t.id === 'bass');
  bass.mixer.volume *= 2;
  b.patterns.A.notes.bass = [...(b.patterns.A.notes.bass ?? []), note(1, 40, 1)];
  b.lyricBook[0].text = 'una luz';
  const kick = Object.values(b.patterns).find((x) => x.drums.kick?.some((v) => v > 0)).drums.kick;
  kick[kick.findIndex((v) => v > 0)] = 0.33;
  b.tracks = b.tracks.filter((t) => t.id !== 'hat');
  const text = describeChanges(a, b).map((x) => x.text).join('\n');
  assert.match(text, new RegExp(`Tempo: de ${a.bpm} a ${b.bpm} BPM`));
  assert.match(text, /Volumen: «Bajo» \+6,0 dB/);
  assert.match(text, /«Bajo»: 1 nota de más/);
  assert.match(text, /Ya no está «Charles»/);
  assert.match(text, /«Bombo»: 1 golpe con otra fuerza o detalle/);
  assert.match(text, /Letra nueva o cambiada/);
});

test('a DAWproject has every note, balanced tags and resolvable references', () => {
  const p = song();
  p.name = 'Luz & <sombra>';
  const track = p.tracks[0];
  const { project, metadata } = dawProjectXml(p, [{ track, name: '01-bombo.wav', seconds: 10, sampleRate: 48000, channels: 2 }], { version: '0.4.0' });
  assert.match(metadata, /<Title>Luz &amp; &lt;sombra&gt;<\/Title>/);
  const stack = [];
  for (const [, close, name, , self] of project.matchAll(/<(\/?)(\w+)((?:\s[^<>]*?)?)(\/?)>/g)) {
    if (close) assert.equal(stack.pop(), name);
    else if (!self) stack.push(name);
  }
  assert.deepEqual(stack, []);
  const ids = [...project.matchAll(/\bid="(\w+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, ref] of project.matchAll(/(?:track|destination)="(\w+)"/g)) assert.ok(ids.includes(ref), ref);
  assert.equal(project.match(/<Marker /g).length, p.sections.length);
  assert.ok(project.match(/<Note /g).length > 100);
});

test('the last minute of microphone keeps the singing and finds its place', () => {
  const rate = 1000;
  const block = (frame, level) => ({ frame, chans: [new Float32Array(100).fill(level)] });
  const chunks = Array.from({ length: 700 }, (_, i) => block(i * 100, i >= 650 && i < 670 ? 0.3 : 0.001));
  trimOld(chunks, 70000, rate);
  assert.equal(chunks[0].frame, 9900);
  const r = soundingRange(chunks, rate);
  assert.deepEqual(r, { first: 65000, start: 65000 - 350, end: 66999 + 350 });
  assert.equal(soundingRange([block(0, 0.001)], rate), null);
  const bars = [{ time: 62, step: 48 }, { time: 64, step: 0 }, { time: 66, step: 16 }, { time: 68, step: null }];
  assert.deepEqual(placeInSong(bars, 65), { time: 64, step: 0 });
  assert.equal(placeInSong(bars, 69), null); // sung after the music stopped
  assert.equal(placeInSong([], 1), null);
});
