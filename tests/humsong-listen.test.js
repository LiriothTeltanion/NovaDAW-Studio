import assert from 'node:assert/strict';
import test from 'node:test';
import { hear, understand } from '../js/humsong.js';
import { beatPattern, heardHits, looksLikeBeats } from '../js/humsong/beatbox.js';
import { pitchNow, voiceLine } from '../js/humsong/pitch.js';
import { findBar, findKey, findPulse, snapStep } from '../js/humsong/pulse.js';
import { scoreHum } from './lab/hum-score.js';
import { beatbox, sing, writeMelody } from './lab/hums.js';

/** One synthetic singer, understood and scored. */
function trial(options, { key = 9, mode = 'aeolian', bpm = 96, center = 57, seed = 3, bars = 4 } = {}) {
  const melody = writeMelody({ key, mode, bars, center, seed });
  const take = sing(melody, { bpm, seed, ...options });
  const got = hear([take.samples], take.rate);
  return { got, take, melody, score: scoreHum(take, melody, got, { bpm, key, mode }) };
}

test('careful singers, a hum and a whistle come back as their notes', () => {
  for (const [options, center] of [[{ singer: 'hombre', syllable: 'ta' }, 52], [{ singer: 'mujer', syllable: 'da' }, 66], [{ singer: 'mmm', syllable: 'legato' }, 57], [{ singer: 'silbido', syllable: 'da' }, 87]]) {
    const { score, got } = trial(options, { center });
    assert.ok(score.notes >= 0.94, `${options.singer}: ${score.notes}`);
    assert.ok(score.extra <= 0.06, `${options.singer} invents ${score.extra}`);
    assert.equal(score.tempoLoose, 1, `${options.singer}: ${got.bpm}`);
  }
});

test('a tired singer in a noisy room is still understood', () => {
  const { score } = trial({ singer: 'mujer', syllable: 'da', rough: 1 }, { center: 66, seed: 8, bars: 8 });
  assert.ok(score.notes >= 0.85, String(score.notes));
});

test('vibrato, slides and breaths are measured, not only the notes', () => {
  const melody = [{ step: 0, length: 8, pitch: 60 }, { step: 8, length: 8, pitch: 64 }, { step: 24, length: 8, pitch: 62 }];
  const plain = hear([sing(melody, { bpm: 90, syllable: 'da', vibrato: 0, seed: 2 }).samples], 44100, { bpm: 90 });
  assert.deepEqual(plain.heard.map((n) => n.pitch), [60, 64, 62]);
  assert.ok(plain.heard.every((n) => n.vibrato.cents < 9));
  assert.deepEqual(plain.heard.map((n) => n.phraseEnd), [false, true, true]);
  const take = sing(melody, { bpm: 90, syllable: 'da', vibrato: 0.6, seed: 4 });
  const wavy = hear([take.samples], take.rate, { bpm: 90 });
  take.notes.forEach((t, i) => { if (t.vib) assert.ok(Math.abs(wavy.heard[i].vibrato.cents - t.vib) < 18, `${wavy.heard[i].vibrato.cents} for ${t.vib}`); });
});

test('the tempo can be given and the notes land on its grid', () => {
  const { got } = trial({ singer: 'hombre', syllable: 'ta' }, { center: 52 });
  const fixed = understand(got.line, got.heard, { bpm: 96, key: 9, mode: 'aeolian' });
  assert.equal(fixed.bpm, 96);
  assert.ok(fixed.notes.every((n) => Number.isInteger(n.step) && n.length >= 1));
  assert.ok(fixed.notes.every((n, i) => !i || n.step >= fixed.notes[i - 1].step + fixed.notes[i - 1].length));
});

test('pulse, bar and key from plain data', () => {
  const beat = 60 / 84;
  const steps = [0, 4, 6, 8, 12, 16, 20, 22, 24, 32, 36, 40, 44, 48];
  const notes = steps.map((s, i) => ({ start: 1 + (s / 4) * beat, end: 1 + (s / 4 + 0.8) * beat, level: 1, phraseEnd: false, pitch: [60, 64, 65, 67, 64, 60, 65, 64, 62, 67, 65, 64, 62, 60][i] }));
  const pulse = findPulse(notes.map((n) => n.start));
  assert.ok(Math.abs(pulse.bpm - 84) < 1.5, String(pulse.bpm));
  assert.ok(Math.abs(findBar(notes, pulse) - 1) < 0.05);
  assert.deepEqual([findKey(notes).key, findKey(notes).mode], [0, 'ionian']);
  assert.equal(snapStep(3.6, 0.15), 4);
  assert.equal(findKey([]).mode, 'ionian');
});

test('beatbox becomes kick, snare and hat on the grid', () => {
  const step = 15 / 100;
  const list = [];
  for (let bar = 0; bar < 2; bar++) for (const [s, kind] of [[0, 'kick'], [2, 'hat'], [4, 'snare'], [6, 'hat'], [8, 'kick'], [10, 'kick'], [12, 'snare'], [14, 'hat']]) list.push([0.25 + (bar * 16 + s) * step, kind, 0.9]);
  const take = beatbox(list, { rough: 0.5, seed: 4 });
  const hits = heardHits([take.samples], take.rate);
  assert.deepEqual(hits.map((h) => h.kind), list.map((x) => x[1]));
  const { lanes, bars } = beatPattern(hits, { beat: 0.6, first: 0.25 });
  assert.equal(bars, 2);
  assert.deepEqual(lanes.kick.flatMap((v, i) => (v ? [i] : [])), [0, 8, 10, 16, 24, 26]);
  assert.ok(looksLikeBeats(voiceLine([take.samples], take.rate)));
  assert.ok(!looksLikeBeats(voiceLine([sing(writeMelody({ key: 0, mode: 'ionian', bars: 2 }), { seed: 1 }).samples], 44100)));
});

test('silence and noise give nothing, and the live pitch follows a voice', () => {
  assert.deepEqual(hear([new Float32Array(44100)], 44100).notes, []);
  let seed = 3;
  const noise = Float32Array.from({ length: 44100 }, () => { seed = (seed * 16807) % 2147483647; return 0.1 * (seed / 1073741823 - 1); });
  assert.ok(hear([noise], 44100).notes.length <= 1);
  const tone = Float32Array.from({ length: 4096 }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / 48000) + 0.1 * Math.sin((2 * Math.PI * 440 * i) / 48000));
  assert.ok(Math.abs(pitchNow(tone, 48000) - 57) < 0.1);
  assert.equal(pitchNow(noise.slice(0, 4096), 48000), 0);
});
