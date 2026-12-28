// Loudness along a song and what each streaming service does with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loudnessCurve, measureLoudness } from '../js/audio/loudness.js';
import { nextMaster, peakAdvice, platformById, serviceGain, serviceVerdict } from '../js/platforms.js';

const RATE = 48000;
const close = (a, b, e = 0.15) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
/** Stereo 997 Hz sine whose level (dBFS) changes along the given pieces of [seconds, level]. */
function tone(...pieces) {
  const data = new Float32Array(pieces.reduce((n, [s]) => n + s, 0) * RATE);
  let i = 0;
  for (const [seconds, db] of pieces) for (let n = 0; n < seconds * RATE; n++, i++) data[i] = 10 ** (db / 20) * Math.sin((2 * Math.PI * 997 * i) / RATE);
  return [data, data];
}

test('a steady tone reads the same in the curve and in the whole, with no range', () => {
  const x = tone([12, -20]);
  const { curve, range, top } = loudnessCurve(x, RATE);
  close(curve[40], measureLoudness(x, RATE).lufs);
  close(curve[40], -20); // a stereo sine at −20 dBFS is −20 LUFS by definition of the scale
  close(top, -20);
  close(range, 0);
});

test('the range is the distance between the quiet and the loud parts, and the top is where it is loudest', () => {
  const { range, topAt } = loudnessCurve(tone([20, -30], [20, -20]), RATE);
  close(range, 10, 0.5);
  assert.ok(topAt > 20 && topAt < 40);
});

test('silence does not break the meter', () => {
  const { range, top } = loudnessCurve(tone([4, -400]), RATE);
  assert.equal(range, 0);
  assert.ok(top < -70);
});

test('services lower loud songs; only some raise the quiet ones, while the peaks leave room', () => {
  const spotify = platformById('spotify');
  assert.equal(serviceGain({ lufs: -9, peakDb: -1 }, spotify), -5);
  // The example Spotify gives: −20 LUFS with a −5 dB peak only goes up to −16.
  assert.equal(serviceGain({ lufs: -20, peakDb: -5 }, spotify), 4);
  assert.equal(serviceGain({ lufs: -20, peakDb: -5 }, platformById('youtube')), 0);
  assert.equal(serviceGain({ lufs: -Infinity, peakDb: -Infinity }, spotify), 0);
  assert.equal(serviceVerdict({ lufs: -20, peakDb: -5 }, platformById('youtube')).kind, 'warn');
  assert.equal(serviceVerdict({ lufs: -14.1, peakDb: -1.2 }, spotify).kind, 'good');
  assert.deepEqual([peakAdvice({ lufs: -10, peakDb: -1 }).ok, peakAdvice({ lufs: -15, peakDb: -1 }).ok], [false, true]);
});

test('reaching a level: the push falls before the fader, and it stops when it is close', () => {
  assert.equal(nextMaster({ push: 3, volume: 0.85 }, -14.2, -14), null);
  assert.deepEqual(nextMaster({ push: 5, volume: 0.85 }, -10, -14), { push: 1, volume: 0.85 });
  const soft = nextMaster({ push: 0, volume: 0.85 }, -10, -14);
  assert.equal(soft.push, 0);
  close(20 * Math.log10(soft.volume / 0.85), -4, 0.01);
  const louder = nextMaster({ push: 0, volume: 1 }, -20, -14);
  close(louder.push, 7.2, 0.01);
  assert.equal(nextMaster({ push: 12, volume: 1 }, -20, -14), null);
});
