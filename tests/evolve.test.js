import assert from 'node:assert/strict';
import test from 'node:test';
import { BANKS } from '../js/banks/index.js';
import { blend, canBlend, DIRECTIONS, dress, steer } from '../js/evolve.js';
import { invent } from '../js/soundlab.js';
import { matches, tagsOf } from '../js/soundtags.js';
import { rngFrom } from '../js/rand.js';

const { neAutopista: a, neMuroGaze: b } = BANKS;

test('every direction changes the sound and leaves the original alone', () => {
  const before = JSON.stringify(a.synth);
  for (const [way, name, sign] of DIRECTIONS) assert.notEqual(JSON.stringify(steer(a.synth, way, sign)), before, name);
  assert.equal(JSON.stringify(a.synth), before);
  assert.ok(steer(a.synth, 'oscuro').cutoff < a.synth.cutoff);
  assert.ok(steer(a.synth, 'corto').release < a.synth.release);
});

test('a blend starts at one sound, ends at the other and passes in between', () => {
  assert.equal(blend(a.synth, b.synth, 0).cutoff, a.synth.cutoff);
  const middle = blend(a.synth, b.synth, 0.5).cutoff;
  assert.ok(middle > Math.min(a.synth.cutoff, b.synth.cutoff) && middle < Math.max(a.synth.cutoff, b.synth.cutoff));
});

test('two instruments become two layers; the ones that do not fit are refused', () => {
  const prisma = { engine: 'prisma', release: 1 };
  const both = blend(a.synth, prisma, 0.5);
  assert.deepEqual(both.hz.layers.map((l) => l.on), [true, true, false, false]);
  assert.equal(canBlend(a.synth, { engine: 'guitar' }), false);
});

test('invented sounds get a valid second engine and sounds are found by their words', () => {
  const { synth } = invent('pad', rngFrom(4));
  assert.equal(dress(synth, 'pad', rngFrom(5)).craft.v, 2);
  assert.ok(matches(a, { text: 'autopista', tags: ['synthwave'] }));
  assert.ok(!matches(a, { tags: ['trap'] }));
  assert.ok(tagsOf({ cat: 'pad', synth: { cutoff: 400, attack: 1 } }).includes('oscuro'));
});
