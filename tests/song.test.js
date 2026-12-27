// Timeline, migration, exports, lyrics and safety of the version 3 project format.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookFromText, createEmptyProject, defaultRegion, editNotes, editSteps, normalizeProject, songSteps, trackOf } from '../js/project.js';
import * as arrange from '../js/arrange.js';
import { spansAt } from '../js/audio/sequencer.js';
import { measureLoudness } from '../js/audio/loudness.js';
import { countSyllables, rhymeKey, rhymeScheme, rhymesFor, sectionKey } from '../js/lyrics.js';
import { arrangedNotes, projectToMidi, varLength } from '../js/midifile.js';
import { makeZip, readZip } from '../js/zip.js';
import { kindFromName, trackLook } from '../js/tracks.js';
import { writePart } from '../js/compose.js';

/** Two-bar pattern A (kick on the beat, one long bass note) placed twice on the timeline. */
function song() {
  const p = createEmptyProject();
  p.patterns.A.bars = 2;
  for (const i of [0, 4, 8, 12]) editSteps(p.patterns.A, 'kick')[i] = 1;
  editNotes(p.patterns.A, 'bass').push({ step: 0, pitch: 40, length: 8, velocity: 0.8 });
  arrange.insertSection(p, 0, 'A', { label: 'Verso' });
  arrange.insertSection(p, 32, 'A', { label: 'Coro' });
  return p;
}
const clipsOf = (p, track) => p.clips.filter((c) => c.track === track).sort((a, b) => a.start - b.start).map((c) => [c.start, c.length, c.offset]);

test('songs saved by 0.2.0 open with every note, section and length in place', () => {
  // A deterministic legacy-format example keeps the test reproducible in a
  // clean checkout. Cover repeated sections, unequal lengths and every v2 slot.
  const raw = {
    version: 2,
    tracks: [{ id: 'bass', type: 'synth', name: 'Bass' }, { id: 'kick', type: 'drum', name: 'Kick' }],
    song: [...'ABCBDEFGHAB'],
    lyrics: '[Intro]\nTest line one\n\n[Verse]\nTest line two',
    patterns: Object.fromEntries([...'ABCDEFGH'].map((id, i) => [id, {
      bars: i + 1,
      drums: { kick: [1, 0, 0, 0, 0.6] },
      notes: { bass: Array.from({ length: i + 1 }, (_, bar) => ({
        step: bar * 16, pitch: 40, length: 3, velocity: 0.8,
      })) },
    }])),
  };
  const p = normalizeProject(raw);
  assert.equal(p.version, 3);
  assert.equal(p.sections.length, raw.song.length);
  assert.deepEqual(p.sections.map(section => section.label), raw.song);
  assert.equal(songSteps(p), raw.song.reduce((n, id) => n + raw.patterns[id].bars * 16, 0));
  for (const id of Object.keys(raw.patterns)) {
    const before = Object.values(raw.patterns[id].notes).reduce((n, x) => n + x.length, 0);
    const after = Object.values(p.patterns[id].notes).reduce((n, x) => n + x.length, 0);
    assert.equal(after, before, `pattern ${id}`);
  }
  assert.ok(p.lyricBook.length > 0);
  assert.deepEqual(normalizeProject(structuredClone(p)), p, 'a second load changes nothing');
});

test('recorded takes of 0.2.0 become audio regions and stay in the pool', () => {
  const p = normalizeProject({
    version: 2, song: ['A', 'B'], patterns: { A: { bars: 4 }, B: { bars: 2, clips: { vox: { takes: ['take-1', 'take-2'], active: 'take-2', gain: 1.5, nudgeMs: -40 } } } },
    tracks: [{ id: 'vox', type: 'audio', name: 'Voz (micro)' }, { id: 'audio1', type: 'audio', name: 'Audio 1' }],
  });
  assert.deepEqual(p.tracks.map((t) => t.id), ['vox'], 'unused extra tracks are not carried over');
  const [clip] = p.clips;
  assert.equal(clip.start, 64);
  assert.equal(clip.length, 32);
  assert.equal(clip.active, 'take-2');
  assert.equal(clip.gain, 1.5);
  assert.deepEqual(p.pool.map((x) => x.id), ['take-1', 'take-2']);
});

test('hostile or broken files cannot smuggle anything in', () => {
  const p = normalizeProject(JSON.parse('{"version":3,"tracks":[{"id":"__proto__","type":"synth"},{"id":"a b","type":"synth"},{"id":"ok","kind":"bass","color":"url(x)","icon":"<svg>","name":"<img>"}],"patterns":{"A":{"notes":{"ok":[{"step":1e9,"pitch":-5}]}}},"clips":[{"track":"ok","pattern":"Z","start":0,"length":4},{"track":"ok","pattern":"A","start":-3,"length":1e9}],"currentPattern":"constructor"}'));
  assert.deepEqual(p.tracks.map((t) => t.id), ['ok']);
  assert.equal(p.tracks[0].color, null);
  assert.equal(p.tracks[0].icon, null);
  assert.equal(p.clips.length, 1);
  assert.equal(p.clips[0].start, 0);
  assert.equal(p.currentPattern, 'A');
  assert.equal({}.polluted, undefined);
});

test('dropping a clip trims, splits or replaces what was under it', () => {
  const p = song();
  arrange.placeClip(p, { track: 'bass', pattern: 'A', start: 8, length: 8 });
  assert.deepEqual(clipsOf(p, 'bass'), [[0, 8, 0], [8, 8, 0], [16, 16, 16], [32, 32, 0]]);
  arrange.placeClip(p, { track: 'bass', pattern: 'A', start: 0, length: 64 });
  assert.deepEqual(clipsOf(p, 'bass'), [[0, 64, 0]]);
  assert.equal(clipsOf(p, 'kick').length, 2, 'other tracks are untouched');
});

test('moving, resizing and splitting keep the music in place', () => {
  const p = song();
  const second = p.clips.find((c) => c.track === 'bass' && c.start === 32);
  arrange.moveClips(p, new Set([second.id]), -100);
  assert.equal(second.start, 0, 'never before bar one');
  const c = arrange.placeClip(p, { track: 'bass', pattern: 'A', start: 32, length: 32 });
  arrange.resizeClip(p, c.id, 36, 28);
  assert.equal(c.offset, 4);
  arrange.resizeClip(p, c.id, 32, 32);
  assert.equal(c.offset, 0);
  const tail = arrange.splitClip(p, c.id, 40);
  assert.deepEqual([c.length, tail.start, tail.length, tail.offset], [8, 40, 24, 8]);
});

test('audio regions keep their sound when cut', () => {
  const p = createEmptyProject();
  p.bpm = 120;
  const c = arrange.placeTake(p, 'vox', { id: 'take-9', name: 'Voz' }, 16, 4);
  assert.equal(c.length, 32);
  const tail = arrange.splitClip(p, c.id, 24);
  assert.equal(tail.trimMs, 1000);
  assert.equal(p.pool[0].name, 'Voz');
});

test('sections move, duplicate and disappear with their music', () => {
  const p = song();
  const [verse, chorus] = p.sections;
  p.notes.push({ id: 'n-1', step: 4, text: 'más aire', done: false });
  arrange.duplicateSection(p, verse.id);
  assert.deepEqual(p.sections.map((s) => [s.label, s.start]), [['Verso', 0], ['Verso', 32], ['Coro', 64]]);
  assert.deepEqual(clipsOf(p, 'kick'), [[0, 32, 0], [32, 32, 0], [64, 32, 0]]);
  arrange.shiftSection(p, chorus.id, -1);
  assert.deepEqual(p.sections.map((s) => [s.label, s.start]), [['Verso', 0], ['Coro', 32], ['Verso', 64]]);
  assert.deepEqual(p.notes.map((n) => n.step), [4, 68], 'notes travel with their section');
  arrange.removeSection(p, verse.id);
  assert.deepEqual(p.sections.map((s) => [s.label, s.start]), [['Coro', 0], ['Verso', 32]]);
  assert.equal(songSteps(p), 64);
  assert.deepEqual(normalizeProject(structuredClone(p)), p);
});

test('a clip made unique stops sharing its pattern', () => {
  const p = song();
  const c = p.clips.find((x) => x.track === 'bass' && x.start === 32);
  const id = arrange.makeUnique(p, c.id);
  editNotes(p.patterns[id], 'bass')[0].pitch = 52;
  assert.equal(p.patterns.A.notes.bass[0].pitch, 40);
  assert.equal(p.patterns[id].drums.kick, undefined);
});

test('the scheduler reads the timeline: offsets, loops and muted clips', () => {
  const p = song();
  const at = (step) => spansAt(p, 'song', step).find((s) => s.track?.id === 'kick');
  assert.deepEqual([at(33).local, at(33).left], [1, 31]);
  p.clips.find((c) => c.track === 'kick' && c.start === 32).mute = true;
  assert.equal(at(33), undefined);
  p.playMode = 'pattern';
  assert.equal(spansAt(p, 'pattern', 34)[0].local, 2, 'pattern mode loops');
});

test('energy grows with the number of tracks that play', () => {
  const p = song();
  p.clips = p.clips.filter((c) => !(c.track === 'kick' && c.start === 0));
  const e = arrange.energyMap(p, 4);
  assert.ok(e[0] < e[2]);
  assert.ok(Math.max(...e) <= 1);
});

test('MIDI export has tempo, names, markers and every note', () => {
  assert.deepEqual(varLength(0), [0]);
  assert.deepEqual(varLength(480), [0x83, 0x60]);
  const p = song();
  trackOf(p, 'bass').name = 'Bajo ñ';
  p.patterns.A.rolls.kick = { 12: 3 };
  assert.equal(arrangedNotes(p, trackOf(p, 'kick')).length, 2 * (3 + 3));
  const midi = projectToMidi(p, songSteps(p));
  const view = new DataView(midi.buffer);
  assert.equal(String.fromCharCode(...midi.slice(0, 4)), 'MThd');
  assert.equal(view.getUint16(8), 1);
  assert.equal(view.getUint16(10), 3);
  assert.equal(view.getUint16(12), 480);
  // Walk the chunks: declared sizes must land exactly on the end of the file.
  let at = 14;
  for (let i = 0; i < 3; i++) {
    assert.equal(String.fromCharCode(...midi.slice(at, at + 4)), 'MTrk');
    at += 8 + view.getUint32(at + 4);
    assert.deepEqual([...midi.slice(at - 3, at)], [0xff, 0x2f, 0]);
  }
  assert.equal(at, midi.length);
  const readable = new TextDecoder().decode(midi);
  for (const word of ['Bajo ñ', 'Verso', 'Coro']) assert.ok(readable.includes(word), word);
  assert.equal([...midi].filter((b, i) => b === 0x99 && midi[i + 1] === 36).length, 12);
});

test('song package: zip round trip, and damage is detected', async () => {
  const audio = Uint8Array.from({ length: 5000 }, (_, i) => i % 251);
  const bytes = new Uint8Array(await makeZip([{ name: 'proyecto.json', data: '{"ñ":"שיר"}' }, { name: 'audio/voz.wav', data: audio }]).arrayBuffer());
  const files = readZip(bytes.buffer);
  assert.equal(new TextDecoder().decode(files.get('proyecto.json')), '{"ñ":"שיר"}');
  assert.deepEqual(files.get('audio/voz.wav'), audio);
  bytes[200] ^= 1;
  assert.throws(() => readZip(bytes.buffer), /dañado/);
  assert.throws(() => readZip(bytes.slice(0, 900).buffer), /dañado/);
});

test('loudness matches the BS.1770 reference tone', () => {
  const sr = 48000;
  const tone = Float32Array.from({ length: sr * 3 }, (_, i) => Math.sin((2 * Math.PI * 997 * i) / sr));
  const mono = measureLoudness([tone, new Float32Array(tone.length)], sr);
  assert.ok(Math.abs(mono.lufs + 3.01) < 0.05, `LUFS ${mono.lufs}`);
  assert.ok(Math.abs(mono.peakDb) < 0.1, `peak ${mono.peakDb}`);
  // A quarter-rate sine sampled at 45° never touches its real peak: +3 dB between samples.
  const between = Float32Array.from({ length: sr }, (_, i) => Math.SQRT1_2 * Math.sin((Math.PI / 2) * i + Math.PI / 4) );
  assert.ok(measureLoudness([between], sr).peakDb > -3.4);
  assert.equal(measureLoudness([new Float32Array(sr)], sr).lufs, -Infinity);
});

test('syllables in Spanish, English and Hebrew', () => {
  assert.equal(countSyllables('Quédate conmigo hasta que salga el sol'), 11, 'two joined vowels');
  assert.equal(countSyllables('la arena'), 3, 'joined vowels');
  assert.equal(countSyllables('la hierba'), 3, 'a consonant sound keeps them apart');
  assert.equal(countSyllables('stay with me tonight', 'en'), 5);
  assert.equal(countSyllables('love me like a fire', 'en'), 5);
  for (const [word, n] of [['שלום', 2], ['אהבה', 3], ['אני', 2], ['לילה', 2], ['שמש', 2], ['מוזיקה', 3], ['עולם', 2]]) assert.equal(countSyllables(word, 'he'), n, word);
});

test('rhymes: exact, assonant and suggestions', () => {
  assert.equal(rhymeKey('corazón').full, rhymeKey('canción').full);
  assert.equal(rhymeKey('cielo').full, 'elo');
  assert.notEqual(rhymeKey('casa').full, rhymeKey('cama').full);
  assert.equal(rhymeKey('casa').vowels, rhymeKey('cama').vowels);
  const scheme = rhymeScheme(['bajo la luna', 'grita tu voz', 'como ninguna', 'dime que no', '', 'una pluma']);
  assert.deepEqual(scheme.map((x) => x && x.letter + (x.soft ? '~' : '')), ['A', 'B', 'A', 'B~', null, 'A~']);
  assert.equal(rhymeKey('night', 'en').full, rhymeKey('light', 'en').full);
  assert.equal(rhymeKey('fire', 'en').full, rhymeKey('desire', 'en').full);
  assert.equal(rhymeKey('אהבה', 'he').full.length, 2);
  assert.ok(rhymesFor('corazón').some((r) => r.word === 'canción' && !r.soft));
  assert.ok(!rhymesFor('corazón').some((r) => r.word === 'corazón'));
  assert.ok(rhymesFor('לבד', 'he').some((r) => r.word === 'פחד') || rhymesFor('שיר', 'he').some((r) => r.word === 'עיר'));
});

test('section names match across languages', () => {
  for (const label of ['Coro 2', 'Estribillo', 'Chorus', 'פזמון']) assert.equal(sectionKey(label), 'coro');
  assert.equal(sectionKey('Puente'), sectionKey('Bridge'));
  const book = bookFromText('[Verso]\nuno\ndos\n\n[Coro]\ntres');
  assert.deepEqual(book.map((s) => [s.label, s.text]), [['Verso', 'uno\ndos'], ['Coro', 'tres']]);
});

test('track names choose icon and colour until manually overridden', () => {
  assert.equal(kindFromName('Guitarra acústica'), 'acoustic');
  assert.equal(kindFromName('808 gordo'), 'bass');
  assert.equal(kindFromName('Charles abierto'), 'openhat');
  assert.equal(kindFromName('Pista rara'), null);
  const p = createEmptyProject();
  const t = trackOf(p, 'arp');
  t.name = 'Piano triste';
  assert.equal(trackLook(t).icon, 'piano');
  t.color = '#123456';
  assert.deepEqual([trackLook(t).color, trackLook(t).autoColor], ['#123456', false]);
});

test('written parts follow the chords and the scale', () => {
  const ctx = { key: 9, mode: 'aeolian', prog: [0, 5], bars: 2 };
  const bass = writePart({ r: 'x-------x-------', o: 24 }, ctx);
  assert.deepEqual(bass.map((n) => [n.step, n.pitch, n.length]), [[0, 33, 8], [8, 33, 8], [16, 29, 8], [24, 29, 8]]);
  const power = writePart({ r: 'X...............', v: 'power', o: 36 }, ctx);
  assert.deepEqual(power.slice(0, 3).map((n) => n.pitch), [45, 52, 57]);
  assert.ok(defaultRegion().gain === 1);
});

test('every template is a complete, playable song in its key', async () => {
  const { TEMPLATES, createFromTemplate } = await import('../js/templates.js');
  const { inScale } = await import('../js/theory.js');
  assert.equal(TEMPLATES.length, 24);
  for (const tpl of TEMPLATES) {
    const p = createFromTemplate(tpl.id);
    const ids = new Set(p.tracks.map((t) => t.id));
    for (const def of Object.values(tpl.patterns)) {
      for (const id of [...Object.keys(def.drums ?? {}), ...Object.keys(def.parts ?? {})]) assert.ok(ids.has(id), `${tpl.id}: track ${id}`);
      for (const [id, line] of Object.entries(def.drums ?? {})) assert.equal(line.length % 16, 0, `${tpl.id}/${id}: whole bars`);
      for (const part of Object.values(def.parts ?? {}).flat()) assert.equal(part.r.length % 16, 0, `${tpl.id}: ${part.r}`);
    }
    assert.equal(p.sections.length, tpl.song.length);
    assert.ok(songSteps(p) >= 32 * 16, `${tpl.id} has a full structure`);
    assert.ok(p.tracks.some((t) => t.type === 'audio'), 'room for a voice');
    for (const pattern of Object.values(p.patterns)) {
      for (const [id, notes] of Object.entries(pattern.notes)) {
        assert.ok(notes.length, `${tpl.id}/${pattern.label}/${id}`);
        const { engine, lib } = trackOf(p, id).synth;
        const power = engine === 'guitar' || ['solida', 'semihueca-brillante', 'hueca-oscura'].includes(lib);
        if (!power) for (const n of notes) assert.ok(inScale(n.pitch, p.key, p.mode), `${tpl.id}/${pattern.label}/${id} ${n.pitch}`);
      }
    }
    assert.deepEqual(normalizeProject(structuredClone(p)), p);
  }
});

test('the last played phrase comes back, in silence or over a pattern', async () => {
  const { lastPhrase } = await import('../js/recall.js');
  const s = 60 / 120 / 4; // one step at 120 BPM
  const note = (pitch, on, off, extra = {}) => ({ track: 'keys', pitch, velocity: 0.7, on, off, pattern: null, local: 0, ...extra });
  const free = lastPhrase([note(50, 0, 1), note(60, 10, 10 + 2 * s), note(64, 10 + 4.1 * s, 10 + 6 * s), note(67, 10 + 17 * s, 10 + 18 * s)], { bpm: 120 });
  assert.deepEqual(free.notes.map((n) => [n.pitch, n.step, n.length]), [[60, 0, 2], [64, 4, 2], [67, 17, 1]]);
  assert.equal(free.bars, 2);
  const over = lastPhrase([note(60, 0, s, { pattern: 'A', local: 14.9 }), note(62, 1, 1 + 9 * s, { pattern: 'A', local: 12 })], { bpm: 120, total: () => 16 });
  assert.deepEqual(over.notes.map((n) => [n.step, n.length]), [[15, 1], [12, 4]]);
  assert.equal(lastPhrase([note(60, 0, 1)], { bpm: 120, now: 90 }), null);
});
