import test from 'node:test';
import assert from 'node:assert/strict';
import { centsOf, normalizeTuning, seatScale, tuningFor, turnTuning } from '../js/tuning.js';
import { createEmptyProject, normalizeProject } from '../js/project.js';

const RAST = { id: 'rast', name: 'Rast', cents: [0, 200, 350, 500, 700, 900, 1050] };

test('a scale in cents takes the nearest keys and keeps its distance to them', () => {
  assert.deepEqual(seatScale(RAST.cents).steps.length, 7);
  const five = seatScale([0, 240, 480, 720, 960]);
  assert.deepEqual(five.steps, [0, 2, 5, 7, 10]);
  assert.deepEqual([0, 2, 5, 7, 10].map((s) => five.cents[s]), [0, 40, -20, 20, -40]);
  assert.deepEqual(seatScale([0, 60, 90]).steps, [0, 1, 2], 'two close degrees never share a key');
});

test('a tuning follows the key and the notes of any octave', () => {
  const t = tuningFor(RAST, 2);
  const third = 2 + seatScale(RAST.cents).steps[2];
  assert.equal(Math.abs(centsOf(t, 48 + third)), 50);
  assert.equal(centsOf(t, 48 + third), centsOf(t, 84 + third));
  assert.equal(centsOf(t, 50), 0);
  assert.equal(centsOf(turnTuning(t, 3), 51 + third), centsOf(t, 48 + third));
  assert.equal(tuningFor({ name: 'Mayor', cents: [0, 200, 400, 500, 700, 900, 1100] }, 0), null);
});

test('only tracks with a real tuning store one', () => {
  const p = createEmptyProject();
  const keys = p.tracks.find((t) => t.type === 'synth');
  const drum = p.tracks.find((t) => t.type === 'drum');
  keys.tuning = tuningFor(RAST, 0);
  drum.tuning = tuningFor(RAST, 0);
  const q = normalizeProject(p);
  assert.deepEqual(q.tracks.find((t) => t.id === keys.id).tuning, keys.tuning);
  assert.equal('tuning' in q.tracks.find((t) => t.id === drum.id), false);
  assert.equal(q.tracks.filter((t) => 'tuning' in t).length, 1);
  assert.equal(normalizeTuning({ cents: new Array(12).fill(0) }), null);
  assert.equal(normalizeTuning({ cents: [900, 'x', null, -900] }).cents[0], 100);
});
