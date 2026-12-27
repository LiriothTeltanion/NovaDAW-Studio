import test from 'node:test';
import assert from 'node:assert/strict';
import { arpeggiate, chop, gridTarget, MAX_NOTES, quantize, randomForce, strum } from '../js/notetools.js';

const note = (step, pitch = 60, length = 1, velocity = 0.8, syl) => ({ step, pitch, length, velocity, ...(syl && { syl }) });
const all = (list) => list.map((_, i) => i);
const near = (a, b, d = 1 / 24) => assert.ok(Math.abs(a - b) <= d + 1e-9, `${a} is not near ${b}`);
const total = 64;

test('grid lines: swing delays every second line and the nearest one wins', () => {
  assert.equal(gridTarget(1.2, 1), 1);
  assert.equal(gridTarget(1.2, 1, 0.3), 1.3);
  assert.equal(gridTarget(1.9, 1, 0.5), 2);
  assert.equal(gridTarget(0.1, 2, 0.5), 0);
  assert.equal(gridTarget(2.8, 2, 0.5), 3);
});

test('quantize: strength pulls part of the way, margin leaves close notes alone', () => {
  const notes = [note(0.5), note(4.25), note(8.083)];
  const half = quantize(notes, all(notes), { grid: 4, strength: 0.5, total });
  near(half.notes[0].step, 0.25);
  near(half.notes[1].step, 4.125);
  const full = quantize(notes, all(notes), { grid: 4, total });
  assert.deepEqual(full.notes.map((n) => n.step), [0, 4, 8]);
  assert.deepEqual(full.notes.map((n) => n.length), [1, 1, 1], 'lengths stay unless asked');
  const loose = quantize(notes, all(notes), { grid: 4, margin: 0.3, total });
  near(loose.notes[1].step, 4.25);
  assert.equal(loose.notes[0].step, 0);
  assert.equal(notes[0].step, 0.5, 'the original list is not touched');
  assert.deepEqual(quantize(notes, all(notes), { grid: 4, strength: 0, total }).notes.map((n) => n.step.toFixed(2)), ['0.50', '4.25', '8.08']);
});

test('quantize: only the picked notes move, and the ends follow when asked', () => {
  const notes = [note(0.4), note(4.4, 60, 3.3)];
  const r = quantize(notes, [1], { grid: 1, ends: true, total });
  near(r.notes[0].step, 0.4);
  assert.equal(r.notes[1].step, 4);
  assert.equal(r.notes[1].step + r.notes[1].length, 8);
  const tiny = quantize([note(1.9, 60, 0.25)], [0], { grid: 1, ends: true, total });
  assert.ok(tiny.notes[0].length >= 0.25);
});

test('quantize: looseness repeats with the same seed, stays in range and changes with another', () => {
  const notes = Array.from({ length: 32 }, (_, i) => note(i));
  const go = (seed) => quantize(notes, all(notes), { grid: 1, time: 0.24, force: 0.2, seed, total }).notes;
  assert.deepEqual(go(3), go(3));
  assert.notDeepEqual(go(3), go(4));
  for (const [i, n] of go(3).entries()) {
    assert.ok(n.step >= 0 && Math.abs(n.step - i) <= 0.24 + 1 / 24);
    assert.ok(Math.abs(n.velocity - 0.8) <= 0.2001);
  }
  assert.ok(new Set(go(3).map((n) => n.velocity)).size > 20);
});

test('arpeggiate: orders, octaves and gate', () => {
  const chord = [60, 64, 67].map((p) => note(0, p, 4));
  const line = (o) => arpeggiate(chord, all(chord), { rate: 1, total, ...o }).notes;
  assert.deepEqual(line({ order: 'up' }).map((n) => n.pitch), [60, 64, 67, 60]);
  assert.deepEqual(line({ order: 'down' }).map((n) => n.pitch), [67, 64, 60, 67]);
  assert.deepEqual(line({ order: 'updown' }).map((n) => n.pitch), [60, 64, 67, 64]);
  assert.deepEqual(line({ order: 'up', octaves: 2 }).map((n) => n.pitch), [60, 64, 67, 72]);
  assert.deepEqual(line({ order: 'up', gate: 0.5 }).map((n) => [n.step, n.length]), [[0, 0.5], [1, 0.5], [2, 0.5], [3, 0.5]]);
  const random = line({ order: 'random', rate: 0.5, seed: 9 });
  assert.deepEqual(random, line({ order: 'random', rate: 0.5, seed: 9 }));
  random.slice(1).forEach((n, i) => assert.notEqual(n.pitch, random[i].pitch, 'no pitch repeats straight away'));
});

test('arpeggiate: follows chord changes, keeps other notes and stops at the end of the pattern', () => {
  const notes = [note(0, 48, 8), note(0, 60, 4), note(4, 62, 4), note(20, 70, 1), note(62, 50, 8), note(62, 53, 8)];
  const r = arpeggiate(notes, [0, 1, 2, 4, 5], { rate: 1, order: 'up', total });
  assert.deepEqual(r.notes[0], notes[3], 'the note that was not picked is the same');
  const own = r.picks.map((i) => r.notes[i]);
  assert.deepEqual(own.filter((n) => n.step < 8).map((n) => n.pitch), [48, 60, 48, 60, 48, 62, 48, 62]);
  assert.deepEqual(own.filter((n) => n.step >= 60).map((n) => n.step), [62, 63]);
});

test('chop: pieces, accents and the syllable on the first one', () => {
  const r = chop([note(2, 60, 4, 1, 'la')], [0], { rate: 1, accent: 2, total });
  assert.deepEqual(r.notes.map((n) => [n.step, n.length, n.velocity, n.syl]), [[2, 1, 1, 'la'], [3, 1, 0.7, undefined], [4, 1, 1, undefined], [5, 1, 0.7, undefined]]);
  assert.equal(chop([note(0, 60, 1)], [0], { rate: 4, total }).notes.length, 1);
  const many = Array.from({ length: 200 }, (_, i) => note(0, 30 + (i % 60), 64));
  assert.equal(chop(many, all(many), { rate: 0.5, total }).full, 200 * 128 > MAX_NOTES);
});

test('strum: direction, ends kept, and fading force', () => {
  const chord = [64, 60, 67].map((p) => note(4, p, 4, 0.8));
  const at = (r) => Object.fromEntries(r.notes.map((n) => [n.pitch, n.step]));
  const down = strum(chord, all(chord), { span: 0.5, way: 'down', fade: 0.5, total });
  assert.deepEqual(at(down), { 60: 4, 64: 4.25, 67: 4.5 });
  for (const n of down.notes) near(n.step + n.length, 8);
  assert.equal(down.notes.find((n) => n.pitch === 67).velocity, 0.4);
  assert.deepEqual(at(strum(chord, all(chord), { span: 0.5, way: 'up', total })), { 67: 4, 64: 4.25, 60: 4.5 });
  const two = [...chord, ...[60, 67].map((p) => note(8, p, 4))];
  const turns = strum(two, all(two), { span: 0.5, way: 'alternate', total }).notes;
  assert.equal(turns[3].step, 8.5);
  assert.equal(turns[4].step, 8);
  assert.deepEqual(strum(down.notes, all(chord), { span: 0, total }).notes.map((n) => n.step), [4, 4, 4], 'no span brings the chord back together');
  assert.deepEqual(strum([note(0), note(4)], [0, 1], { span: 1, total }).notes, [note(0), note(4)], 'single notes do not move');
});

test('random force stays inside its range', () => {
  const notes = Array.from({ length: 50 }, (_, i) => note(i));
  const r = randomForce(notes, all(notes), { from: 0.9, to: 0.4, seed: 2, total });
  assert.ok(r.notes.every((n) => n.velocity >= 0.4 && n.velocity <= 0.9));
  assert.deepEqual(r.notes, randomForce(notes, all(notes), { from: 0.4, to: 0.9, seed: 2, total }).notes);
});
