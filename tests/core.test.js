import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeWav } from '../js/audio/wav.js';
import { swingOffset } from '../js/audio/sequencer.js';
import { syllableSound } from '../js/audio/instruments.js';
import { extractSegment } from '../js/audio/recorder.js';
import { createEmptyProject, denorm, MAX_BARS, norm, normalizeProject, patternSteps, songSteps, STEPS_PER_BAR } from '../js/project.js';
import { createDemoProject, generateFromGenre } from '../js/genres.js';
import { chordName, inScale, snapToScale, triad } from '../js/theory.js';
import { assignLyrics, parseLyrics, syllabify } from '../js/lyrics.js';
import { parseIdea } from '../js/prompt.js';
import { midiToHz, midiToName, stepSeconds } from '../js/util.js';

const ascii = (view, offset, length) => String.fromCharCode(...new Uint8Array(view.buffer, offset, length));

test('WAV header describes 16-bit stereo PCM', () => {
  const frames = 100;
  const buf = encodeWav([new Float32Array(frames), new Float32Array(frames)], 44100);
  const view = new DataView(buf);
  assert.equal(buf.byteLength, 44 + frames * 4);
  assert.equal(ascii(view, 0, 4), 'RIFF');
  assert.equal(ascii(view, 8, 4), 'WAVE');
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(view.getUint32(40, true), frames * 4);
});

test('WAV samples are clamped and scaled to int16', () => {
  const buf = encodeWav([Float32Array.from([0.5, -0.5])], 8000, { normalize: false });
  const view = new DataView(buf);
  assert.equal(view.getInt16(44, true), Math.trunc(0.5 * 0x7fff));
  assert.equal(view.getInt16(46, true), -0.5 * 0x8000);
});

test('WAV normalizes a clipping peak below full scale', () => {
  const buf = encodeWav([Float32Array.from([2, -2])], 8000);
  const view = new DataView(buf);
  assert.ok(view.getInt16(44, true) < 0x7fff);
  assert.ok(view.getInt16(46, true) > -0x8000);
});

test('demo project is a full song, valid, and survives a save/load round trip', () => {
  const demo = createDemoProject();
  assert.deepEqual(demo.sections.map((s) => s.label), ['Intro', 'Verso', 'Coro', 'Verso', 'Coro', 'Puente', 'Coro', 'Outro']);
  assert.equal(songSteps(demo), 8 * 64);
  for (const [id, pattern] of Object.entries(demo.patterns)) {
    const total = patternSteps(pattern);
    for (const [trackId, notes] of Object.entries(pattern.notes)) {
      for (const n of notes) assert.ok(n.step + n.length <= total, `${id}/${trackId} note fits the pattern`);
    }
  }
  assert.ok(demo.patterns.A.notes.bass.length > 0);
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(demo))), demo);
});

test('normalizeProject migrates v1 and clamps values', () => {
  const p = normalizeProject({
    version: 1,
    bpm: 999,
    swing: -3,
    bars: 9,
    tracks: [{ id: 'bass', type: 'synth', synth: { wave: 'noise', cutoff: 1 }, notes: [{ step: 200, pitch: 500, length: 99 }, { foo: 1 }], mixer: { volume: 7 } }],
    master: { delayBeats: 3 },
  });
  assert.equal(p.version, 3);
  assert.equal(p.bpm, 220);
  assert.equal(p.swing, 0);
  assert.equal(p.patterns.A.bars, MAX_BARS);
  assert.equal(p.tracks.length, 1);
  const bass = p.tracks.find((t) => t.id === 'bass');
  assert.equal(bass.synth.wave, 'sawtooth');
  assert.equal(bass.synth.cutoff, 80);
  assert.equal(bass.mixer.volume, 1.2);
  const notes = p.patterns.A.notes.bass;
  assert.equal(notes.length, 1);
  assert.equal(notes[0].step, MAX_BARS * STEPS_PER_BAR - 1);
  assert.equal(notes[0].length, 1);
  assert.equal(notes[0].pitch, 108);
  assert.equal(p.master.delayBeats, 0.75);
});

test('normalizeProject rejects files that are not projects', () => {
  assert.throws(() => normalizeProject(null));
  assert.throws(() => normalizeProject({ hello: 'world' }));
  assert.throws(() => normalizeProject({ version: 99, tracks: [] }));
});

test('timing and pitch helpers', () => {
  assert.equal(stepSeconds(120), 0.125);
  assert.equal(swingOffset(0, 0.3, 0.1), 0);
  assert.ok(Math.abs(swingOffset(1, 0.3, 0.1) - 0.03) < 1e-12);
  assert.equal(midiToHz(69), 440);
  assert.equal(midiToName(60), 'C4');
});

test('theory: scales, snapping and diatonic chords', () => {
  assert.ok(inScale(62, 2, 'aeolian')); // D in D minor
  assert.ok(!inScale(66, 2, 'aeolian')); // F# not in D minor
  assert.equal(snapToScale(66, 2, 'aeolian'), 65); // ties go down: F# → F
  assert.deepEqual(triad(9, 'aeolian', 0, 48), [57, 60, 64]); // Am
  assert.equal(chordName(2, 'aeolian', 0), 'Rem');
  assert.equal(chordName(2, 'aeolian', 5), 'La#');
});

test('automation values map back and forth', () => {
  for (const param of ['cutoff', 'volume', 'formant', 'vibDepth']) {
    for (const x of [0, 0.25, 0.5, 1]) assert.ok(Math.abs(norm(param, denorm(param, x)) - x) < 1e-9, `${param} ${x}`);
  }
});

test('Spanish syllables and lyric sections', () => {
  assert.deepEqual(syllabify('corazón'), ['co', 'ra', 'zón']);
  assert.deepEqual(syllabify('quiero'), ['quie', 'ro']);
  assert.deepEqual(syllabify('estrella'), ['es', 'tre', 'lla']);
  assert.deepEqual(syllabify('oído'), ['o', 'í', 'do']);
  assert.deepEqual(syllabify('hoy'), ['hoy']);
  const s = parseLyrics('[Verso]\nTu mirada\n[Coro]\nBaila conmigo\n[Verso]\nesto se ignora');
  assert.deepEqual(s.verso, ['Tu', 'mi', 'ra', 'da']);
  assert.deepEqual(s.coro, ['Bai', 'la', 'con', 'mi', 'go']);
});

test('sung syllables pick the strong vowel and the consonant onset', () => {
  assert.deepEqual(syllableSound('cien'), { vowel: 'e', onset: 'hiss' });
  assert.deepEqual(syllableSound('quie'), { vowel: 'e', onset: 'plosive' });
  assert.deepEqual(syllableSound('ma'), { vowel: 'a', onset: 'voiced' });
  assert.deepEqual(syllableSound('hoy'), { vowel: 'o', onset: 'none' });
});

test('an idea becomes generator settings', () => {
  const r = parseIdea('Reggaetón romántico con voz femenina suave en re menor a 90 bpm');
  assert.equal(r.genreId, 'latin');
  assert.equal(r.subId, 'romantico');
  assert.equal(r.key, 2);
  assert.equal(r.mode, 'aeolian');
  assert.equal(r.bpm, 90);
  assert.equal(r.voice.formant, 1.17);
  assert.equal(parseIdea('lo-fi en la playa').key, parseIdea('lo-fi').key, '«en la playa» is not a key');
  assert.equal(parseIdea('ambient instrumental').parts.voice, false);
  assert.equal(parseIdea('cumbia a 95').bpm, 95);
  assert.equal(parseIdea('metal gótico').subId, 'gothic');
});

test('romantic reggaeton: one sung note per syllable, guitar, verse stop', () => {
  const lyrics = '[Verso]\nTu perfume se quedó en mi piel\n[Coro]\nQuédate conmigo hasta que salga el sol';
  const p = generateFromGenre(createEmptyProject(), { genreId: 'latin', subId: 'romantico', seed: 3, lyrics });
  assert.equal(p.bpm, 90);
  assert.equal(p.tracks.find((t) => t.id === 'arp').synth.engine, 'pluck');
  const verse = p.patterns.A;
  assert.equal(verse.label, 'Verso');
  assert.equal(verse.notes.voice.length, parseLyrics(lyrics).verso.length);
  assert.equal(verse.notes.voice[0].syl, 'Tu');
  assert.deepEqual(verse.drums.kick.slice(60, 64), [0, 0, 0, 0]);
  for (const pattern of Object.values(p.patterns)) for (const n of pattern.notes.voice) assert.ok(n.step + n.length <= patternSteps(pattern));
  const before = p.patterns.B.notes.voice.map((n) => n.syl).join('-');
  assert.equal(assignLyrics(p).leftover, 0);
  assert.equal(p.patterns.B.notes.voice.map((n) => n.syl).join('-'), before);
});

test('recorded takes are cut at the exact frame', () => {
  const chunk = (frame, values) => ({ frame, chans: [Float32Array.from(values)] });
  const chunks = [chunk(0, [1, 2, 3, 4]), chunk(4, [5, 6, 7, 8])];
  assert.deepEqual([...extractSegment(chunks, 2, 4, 1)[0]], [3, 4, 5, 6]);
  assert.deepEqual([...extractSegment(chunks, 6, 4, 1)[0]], [7, 8, 0, 0]);
  assert.deepEqual([...extractSegment(chunks, 3, 2, 2)[1]], [4, 5]);
});

test('24-bit WAV keeps studio resolution', () => {
  const buf = encodeWav([Float32Array.from([0.5, -1])], 48000, { bitDepth: 24, normalize: false });
  const view = new DataView(buf);
  assert.equal(view.getUint16(34, true), 24);
  assert.equal(view.getUint32(24, true), 48000);
  assert.equal(buf.byteLength, 44 + 2 * 3);
  const read24 = (o) => ((view.getUint8(o) | (view.getUint8(o + 1) << 8) | (view.getUint8(o + 2) << 16)) << 8) >> 8;
  assert.equal(read24(44), Math.round(0.5 * 0x7fffff));
  assert.equal(read24(47), -0x800000);
});
