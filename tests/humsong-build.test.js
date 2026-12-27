import assert from 'node:assert/strict';
import test from 'node:test';
import { addToSong, agreement, barsOf, bestOctave, buildSong, choicesFor, FORMS, harmonies, LAYER_IDS, layersOf, perform, registerOf, singers, sketchOf, STYLES } from '../js/humsong.js';
import { counterLine } from '../js/humsong/harmony.js';
import { chordClasses } from '../js/chords.js';
import { SYNTH_PRESETS } from '../js/genres.js';
import { libraryEntry } from '../js/library/bank.js';
import { createEmptyProject, normalizeProject } from '../js/project.js';
import { writeMelody } from './lab/hums.js';

const melody = (o = {}) => writeMelody({ key: 9, mode: 'aeolian', bars: 8, center: 60, seed: 4, ...o }).map((n, i) => ({ ...n, level: 0.4 + (i % 3) * 0.3, exact: n.step + 0.2, vibrato: { cents: i % 4 ? 0 : 30, rate: 5 }, bend: i % 5 ? 0 : -90, fall: 0, phraseEnd: false }));
const sketch = (o = {}) => { const notes = o.notes ?? melody(); const key = o.key ?? 9; const mode = o.mode ?? 'aeolian'; return sketchOf({ notes, bpm: 98, key, mode, chords: harmonies(notes, { key, mode, bars: barsOf(notes) })[0].chords, ...o }); };

test('three harmonies, all different, that hold the melody', () => {
  for (const [key, mode] of [[9, 'aeolian'], [7, 'ionian'], [2, 'dorian'], [4, 'harmonicMinor']]) {
    const notes = melody({ key, mode });
    const list = harmonies(notes, { key, mode, bars: 8 });
    assert.deepEqual(list.map((h) => h.id), ['simple', 'emotiva', 'sorpresa']);
    assert.equal(new Set(list.map((h) => JSON.stringify(h.chords.map((c) => [c.root, c.quality])))).size, 3);
    for (const h of list) {
      assert.equal(h.chords.length, 8);
      assert.ok(h.match > 0.55, `${mode} ${h.id} ${h.match}`);
    }
    assert.ok(Math.abs(agreement(notes, list[0].chords) - list[0].match) < 1e-9);
    assert.ok(choicesFor(notes, 0, { key, mode }).length > 8);
  }
  assert.equal(harmonies([], { key: 0, mode: 'ionian', bars: 4 })[2].chords.length, 4);
});

test('every instrument gets the line in its own register', () => {
  const notes = melody();
  for (const entry of singers()) {
    const [low, high] = registerOf(entry);
    const out = perform(notes, { lib: entry.id }, { bpm: 98 });
    assert.equal(out.length, notes.length);
    assert.ok(out.every((n) => n.pitch >= entry.lo && n.pitch <= entry.hi && n.velocity > 0 && n.velocity <= 1 && n.length > 0), entry.id);
    const middle = out.map((n) => n.pitch).sort((a, b) => a - b)[out.length >> 1];
    assert.ok(middle > low - 7 && middle < high + 7, `${entry.id}: ${middle} in ${low}–${high}`);
  }
  assert.equal(bestOctave(notes, libraryEntry('flautin')) > bestOctave(notes, libraryEntry('contrabajo')), true);
});

test('the voice shapes the playing as much as asked', () => {
  const notes = melody();
  const plain = perform(notes, { lib: 'violin', timing: 0, dynamics: 0, vibrato: 0, slides: 0, short: 'nunca' }, { bpm: 98 });
  assert.ok(plain.every((n) => !n.x && Number.isInteger(n.step)));
  const sung = perform(notes, { lib: 'violin', timing: 1, dynamics: 1, vibrato: 1, slides: 1 }, { bpm: 98 });
  assert.ok(sung.some((n) => n.x?.vib > 20) && sung.some((n) => n.x?.bend < -50));
  assert.ok(sung.every((n, i) => Math.abs(n.step - notes[i].step - 0.2) < 0.03));
  assert.ok(new Set(sung.map((n) => n.velocity)).size > 2);
  assert.ok(perform(notes, { lib: 'piano', vibrato: 1, slides: 1 }, { bpm: 98 }).every((n) => !n.x?.vib && !n.x?.bend), 'a piano cannot slide');
  const quick = [0, 1, 2, 3].map((step) => ({ step, length: 1, pitch: 67 }));
  assert.ok(perform(quick, { lib: 'violin' }, { bpm: 120 }).every((n) => n.x?.art === 'corto'));
  assert.ok(perform(quick, { lib: 'violin', short: 'pizz' }, { bpm: 120 }).every((n) => n.x?.art === 'pizz'));
});

test('the second voice stays under the tune and lands on the chord', () => {
  const notes = melody();
  const { chords } = harmonies(notes, { key: 9, mode: 'aeolian', bars: 8 })[0];
  const low = counterLine(notes, chords, { key: 9, mode: 'aeolian' });
  assert.ok(low.every((n, i) => notes[i].pitch - n.pitch >= 3 && notes[i].pitch - n.pitch <= 9));
  const strong = low.filter((n) => n.length >= 4);
  assert.ok(strong.filter((n) => chordClasses(chords[Math.floor(n.step / 16)]).includes(n.pitch % 12)).length >= strong.length * 0.7);
});

test('every style and shape makes a valid song that survives saving', () => {
  assert.ok(STYLES.length >= 10);
  for (const style of STYLES) {
    for (const id of [style.bass.preset, style.piano.preset, style.guitarra.preset, style.counter, style.pad, style.guitarra.chorusPreset].filter(Boolean)) assert.ok(SYNTH_PRESETS[id], `${style.id}: ${id}`);
    for (const form of Object.keys(FORMS)) {
      const layers = Object.fromEntries(LAYER_IDS.map((id) => [id, { on: true, amount: 0.7 }]));
      const p = buildSong(sketch({ style: style.id, form, layers }));
      assert.deepEqual(p.sections.map((s) => s.label), FORMS[form].parts.map((x) => x[0]));
      assert.deepEqual(normalizeProject(structuredClone(p)), p);
      assert.ok(p.clips.every((c) => p.patterns[c.pattern] && p.tracks.some((t) => t.id === c.track)));
      for (const pattern of Object.values(p.patterns)) for (const notes of Object.values(pattern.notes)) for (const n of notes) assert.ok(n.step >= 0 && n.step + n.length <= pattern.bars * 16 + 1e-6 && n.pitch >= 12 && n.pitch <= 108, `${style.id} ${JSON.stringify(n)}`);
      for (const t of p.tracks) assert.ok(t.mixer.volume > 0 && t.mixer.volume <= 1.2);
    }
  }
});

test('layers can be left out and the chorus is fuller than the verse', () => {
  const none = Object.fromEntries(LAYER_IDS.map((id) => [id, { on: false, amount: 0.7 }]));
  const alone = buildSong(sketch({ layers: none, form: 'melodia' }));
  assert.equal(alone.tracks.length, 1);
  assert.match(alone.tracks[0].name, /^Melodía/);
  const p = buildSong(sketch({ style: 'pop' }));
  const count = (label) => { const s = p.sections.find((x) => x.label === label); return p.clips.filter((c) => c.start >= s.start && c.start < s.start + s.length).length; };
  assert.ok(count('Intro') < count('Estrofa') && count('Estrofa') < count('Coro'));
  assert.equal(layersOf('jazz').cuerdas.on, false);
});

test('a beat of one\'s own replaces the drums of the style, with or without a tune', () => {
  const lane = (at) => Array.from({ length: 32 }, (_, i) => (at.includes(i % 16) ? 0.9 : 0));
  const beats = { bars: 2, lanes: { kick: lane([0, 7, 10]), snare: lane([4, 12]), hat: lane([2, 6, 14]) } };
  const chords = harmonies([], { key: 9, mode: 'aeolian', bars: 4 })[0].chords;
  const p = buildSong(sketchOf({ notes: [], beats, bpm: 92, key: 9, mode: 'aeolian', style: 'trap', form: 'melodia', chords }));
  const kick = p.tracks.find((t) => t.kind === 'kick');
  assert.deepEqual(p.patterns.A.drums[kick.id].flatMap((v, i) => (v && i < 32 ? [i] : [])), [0, 7, 10, 16, 23, 26]);
  assert.ok(!p.tracks.some((t) => /^Melodía/.test(t.name)));
});

test('another version changes the band and never the tune or the chords', () => {
  const plain = (p) => JSON.stringify(Object.values(p.patterns).map((x) => [Object.values(x.notes), Object.values(x.drums)]));
  const songs = [0, 1, 2, 3].map((take) => buildSong(sketch({ style: 'altrock', take })));
  assert.equal(new Set(songs.map(plain)).size, 4);
  const tune = (p) => JSON.stringify(Object.values(p.patterns).map((x) => x.notes[p.tracks[0].id]));
  assert.equal(new Set(songs.map(tune)).size, 1);
  assert.equal(new Set(songs.map((p) => JSON.stringify(p.chords.map((c) => [c.start, c.root, c.quality])))).size, 1);
});

test('adding to a song only adds', () => {
  const song = buildSong(sketch({ style: 'folk', form: 'corta' }));
  const p = createEmptyProject();
  p.chords = [{ id: 'mine', start: 0, length: 16, root: 0, quality: 'maj', bass: null }];
  p.sections = [{ id: 'own', start: 0, length: 64, label: 'Verso' }];
  const before = structuredClone(p);
  const { tracks, clips, length } = addToSong(p, song, { at: 64 });
  assert.equal(p.tracks.length, before.tracks.length + tracks.length);
  assert.deepEqual(p.tracks.slice(0, before.tracks.length), before.tracks);
  assert.deepEqual(p.patterns.A, before.patterns.A);
  assert.ok(p.chords.some((c) => c.id === 'mine') && p.sections.some((s) => s.id === 'own'));
  assert.ok(clips.every((id) => p.clips.find((c) => c.id === id).start >= 64));
  assert.equal(length, 24 * 16);
  assert.deepEqual(normalizeProject(structuredClone(p)).clips.length, p.clips.length);
  for (let i = 0; i < 8; i++) try { addToSong(p, song, { at: 0 }); } catch (err) { assert.match(err.message, /caben|patrones/); return; }
  assert.fail('there must be a limit');
});

test('every picture of the window exists', async () => {
  const { access } = await import('node:fs/promises');
  const here = (path) => access(new URL(`../${path}`, import.meta.url));
  for (const s of STYLES) { await here(`art/fondos/${s.art}.webp`); await here(`art/fondos/min/${s.art}.webp`); }
  for (const family of new Set(singers().map((x) => x.family))) await here(`art/synths/${family}.webp`);
});
