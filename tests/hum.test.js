import assert from 'node:assert/strict';
import test from 'node:test';
import { notesFromAudio } from '../js/hum.js';

/** A voice-like tone: harmonics, vibrato and breath noise. */
function sing(list, rate = 48000, off = 0) {
  const out = new Float32Array(Math.ceil((list.at(-1)[2] + 0.3) * rate));
  let seed = 7;
  for (const [midi, from, to] of list) {
    let phase = 0;
    for (let i = Math.floor(from * rate); i < to * rate; i++) {
      const t = i / rate - from;
      phase += (440 * 2 ** ((midi + off + 0.25 * Math.sin(2 * Math.PI * 5.5 * t) - 69) / 12)) / rate;
      seed = (seed * 16807) % 2147483647;
      const env = Math.min(1, t / 0.03, (to - from - t) / 0.04);
      out[i] += env * 0.2 * (Math.sin(2 * Math.PI * phase) + 0.6 * Math.sin(4 * Math.PI * phase) + 0.4 * Math.sin(6 * Math.PI * phase) + 0.03 * (seed / 1073741823 - 1));
    }
  }
  return out;
}

test('a hummed line comes back as its notes, even out of tune with the piano', () => {
  const line = [[57, 0, 0.5], [60, 0.5, 1], [64, 1, 1.25], [64, 1.3, 1.5], [62, 1.5, 2], [57, 2.5, 3.5]];
  for (const off of [0, 0.35, -0.3]) {
    const notes = notesFromAudio([sing(line, 48000, off)], 48000, { bpm: 120, key: 9, mode: 'aeolian', grid: 1, scale: true });
    assert.deepEqual(notes.map((n) => n.pitch), [57, 60, 64, 64, 62, 57], `off by ${off}`);
    assert.deepEqual(notes.map((n) => n.step), [0, 4, 8, 10, 12, 20], `off by ${off}`);
    assert.equal(notes.at(-1).length, 8);
  }
});

test('low and high voices keep their octave, and silence gives nothing', () => {
  for (const midi of [40, 52, 69, 81]) assert.deepEqual(notesFromAudio([sing([[midi, 0, 1]])], 48000, { bpm: 120, key: 0, mode: 'ionian', scale: false }).map((n) => n.pitch), [midi]);
  assert.deepEqual(notesFromAudio([new Float32Array(48000)], 48000, { bpm: 120, key: 0, mode: 'ionian' }), []);
});
