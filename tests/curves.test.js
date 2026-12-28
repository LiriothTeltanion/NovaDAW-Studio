// Retouching a whole automation curve, or only a stretch of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { curveReal, curveValue, retouch } from '../js/curves.js';
import { norm } from '../js/project.js';

const line = [{ step: 0, value: 0.4, shape: 'line' }, { step: 32, value: 0.6, shape: 'line' }, { step: 64, value: 0.4, shape: 'line' }];
const near = (a, b, text) => assert.ok(Math.abs(a - b) < 1e-6, `${text ?? ''} ${a} ≠ ${b}`);

test('a volume goes up in decibels, everything else in share of its range', () => {
  const up = retouch('x.volume', line, { lift: 2 });
  for (const [i, q] of up.entries()) near(20 * Math.log10(curveReal('x.volume', q.value) / curveReal('x.volume', line[i].value)), 2);
  near(retouch('x.fxFreq', line, { lift: -0.1 })[1].value, 0.5);
  near(retouch('x.volume', [{ step: 0, value: norm('volume', 1.1), shape: 'line' }], { lift: 12 })[0].value, 1, 'it stops at the top');
});

test('it can be flattened, widened and moved in time', () => {
  const flat = retouch('x.pan', line, { spread: 0 });
  assert.equal(new Set(flat.map((q) => q.value.toFixed(6))).size, 1);
  const wide = retouch('x.pan', line, { spread: 2 });
  near(wide[1].value - wide[0].value, 0.4);
  assert.deepEqual(retouch('x.pan', line, { shift: -8 }).map((q) => q.step), [0, 24, 56]);
  assert.equal(retouch('x.pan', line, {}), line);
});

test('a stretch changes alone: what is around it sounds as before', () => {
  const out = retouch('x.pan', line, { lift: 0.2, span: [16, 48] });
  for (const s of [0, 8, 15.9, 48.1, 56, 64]) near(curveValue(out, s), curveValue(line, s), `at ${s}`);
  for (const s of [16.1, 24, 32, 47.9]) near(curveValue(out, s), curveValue(line, s) + 0.2, `at ${s}`);
  const smooth = line.map((q) => ({ ...q, shape: 'smooth' }));
  const moved = retouch('x.pan', smooth, { lift: 0.1, span: [16, 48] });
  assert.ok(Math.abs(curveValue(moved, 24) - curveValue(smooth, 24) - 0.1) < 0.01);
  assert.ok(Math.abs(curveValue(moved, 8) - curveValue(smooth, 8)) < 0.01);
});
