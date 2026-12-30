import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { LiveEar } from '../js/ear/live.js';
import { SwiftF0 } from '../js/ear/swift-f0.js';
import { trackAt, voiceTrack } from '../js/ear/track.js';
import { heardNotes } from '../js/humsong/listen.js';
import { mono, voiceLine } from '../js/humsong/pitch.js';
import { emptyPattern, makeTrack } from '../js/project.js';
import { growPattern, seatOf, sungNotes } from '../js/singing.js';
import { ROOMS, score, sing, tune } from './lab/ear-report.mjs';

const file = readFileSync(new URL('../models/swift-f0/model.onnx', import.meta.url));
const ear = new SwiftF0(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const SR = 44100;

test('the network in JavaScript answers what the original runtime answers', () => {
  const real = JSON.parse(readFileSync(new URL('./helpers/ear-reference.json', import.meta.url)));
  const heard = ear.listen(mono([ROOMS.ventilador(sing(tune(37, { low: 57, count: 5 }), { seed: 37 }))], SR));
  real.sure.forEach((sure, i) => {
    const at = i * real.every;
    assert.ok(Math.abs(heard.sure[at] - sure) < 2e-4, `certainty at ${at}: ${heard.sure[at]} and ${sure}`);
    if (sure > 0.3) assert.ok(Math.abs(1200 * Math.log2(heard.hz[at] / real.hz[i])) < 0.1, `pitch at ${at}`);
  });
  assert.throws(() => new SwiftF0(new Uint8Array([1, 2, 3]).buffer));
});

test('a voice is heard right through a fan and with a song in the room', () => {
  for (const [room, least] of [['ventilador', 0.9], ['música de fondo', 0.8]]) {
    const real = tune(23, { low: 50 });
    const x = ROOMS[room](sing(real, { seed: 23 }));
    const track = voiceTrack(ear, [x], SR);
    const now = score(real, heardNotes(voiceLine([x], SR, track)));
    assert.ok(now.f >= least, `${room}: ${now.f}`);
    assert.ok(now.f >= score(real, heardNotes(voiceLine([x], SR))).f - 0.03, `${room}: no worse than without the network`);
  }
  const silence = voiceTrack(ear, [new Float32Array(SR)], SR);
  assert.ok(silence.sure.every((v) => v === 0));
  assert.deepEqual(heardNotes(voiceLine([new Float32Array(SR)], SR, silence)), []);
});

test('listening live gives the same line, a moment later', () => {
  const x = sing(tune(37, { low: 57, count: 5 }), { seed: 37 });
  const whole = voiceTrack(ear, [x], SR);
  const live = new LiveEar(ear, SR);
  const seen = [];
  for (let i = 0; i < x.length; i += 2048) {
    const heard = live.push(x.subarray(i, i + 2048), i + 2048 >= x.length);
    if (heard) heard.midi.forEach((midi, k) => { assert.equal(heard.first + k, seen.length); seen.push([midi, heard.sure[k]]); });
  }
  assert.equal(seen.length, whole.sure.length);
  const sung = seen.map((_, i) => i).filter((i) => whole.sure[i] > 0.8);
  const same = sung.filter((i) => seen[i][1] > 0.5 && Math.abs(seen[i][0] - whole.midi[i]) < 0.5).length;
  assert.ok(same / sung.length > 0.8, `${same} of ${sung.length}`);
  assert.ok(Math.abs(trackAt(whole, 1).midi - whole.midi[Math.round(1 / whole.hop)]) < 1.5);
});

test('what is sung over the beat lands in the pattern', () => {
  const beat = 0.5;
  const pitches = [57, 60, 64, 62];
  const x = sing(pitches.map((pitch, i) => ({ pitch, start: 0.25 + i * beat, end: 0.25 + (i + 0.94) * beat })), { seed: 5 });
  const line = voiceLine([x], SR, voiceTrack(ear, [x], SR));
  const track = makeTrack({ kind: 'lead' });
  const song = { bpm: 120, key: 9, mode: 'aeolian', lead: 0.25, track };
  const notes = sungNotes(line, song, { octave: 0 });
  assert.deepEqual(notes.map((n) => [n.pitch, n.step]), pitches.map((p, i) => [p, i * 4]));
  assert.ok(notes.every((n) => n.length >= 3 && n.velocity > 0.2 && n.velocity <= 1));
  const [low, high] = seatOf(track).best;
  const seated = sungNotes(line, song);
  assert.ok(seated.every((n, i) => (n.pitch - pitches[i]) % 12 === 0) && seated.every((n) => n.pitch >= low - 6 && n.pitch <= high + 6), 'the instrument sings where it sounds good');
  assert.ok(sungNotes(line, song, { feeling: false }).every((n) => n.velocity === 0.8 && !n.x));
  assert.equal(sungNotes(line, { ...song, steps: 8 }).length, 2, 'what does not fit stays out');
  assert.deepEqual(sungNotes({ ...line, midi: line.midi.map(() => 0) }, song), []);
});

test('a pattern that grows keeps the band playing', () => {
  const p = emptyPattern(1);
  p.drums.k = new Array(128).fill(0);
  p.drums.k[0] = 1; p.drums.k[8] = 0.7;
  p.rolls.k = { 8: 2 };
  p.detail = { k: { 0: { pan: 0.5 } } };
  p.notes.b = [{ step: 4, pitch: 40, length: 2, velocity: 0.8 }];
  p.notes.me = [{ step: 0, pitch: 60, length: 1, velocity: 0.8 }];
  p.automation = [{ target: 'x', values: Array.from({ length: 128 }, (_, i) => i / 128) }];
  growPattern(p, 3, 'me');
  assert.equal(p.bars, 3);
  assert.deepEqual([0, 8, 16, 24, 32, 40, 48].map((s) => p.drums.k[s]), [1, 0.7, 1, 0.7, 1, 0.7, 0]);
  assert.deepEqual(Object.keys(p.rolls.k), ['8', '24', '40']);
  assert.deepEqual(p.detail.k[32], { pan: 0.5 });
  assert.deepEqual(p.notes.b.map((n) => n.step), [4, 20, 36]);
  assert.equal(p.notes.me.length, 1);
  assert.equal(p.automation[0].values[17], 1 / 128);
  assert.equal(growPattern(p, 2).bars, 3, 'it never gets shorter');
});
