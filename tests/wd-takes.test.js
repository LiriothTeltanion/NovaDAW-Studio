import test from 'node:test';
import assert from 'node:assert/strict';
import { bestLap, chooseStretch, chooseTake, lapsOf, normalizeComp, piecesOf } from '../js/takes.js';
import * as arrange from '../js/arrange.js';
import { normalizeProject } from '../js/project.js';
import { createFromTemplate } from '../js/templates.js';

const region = (extra = {}) => ({ length: 64, takes: ['a', 'b', 'c'], active: 'a', ...extra });
const read = (c) => piecesOf(c).map((x) => `${x.from}-${x.to}${x.take}`).join(' ');

test('a region without choices plays its active take', () => {
  assert.equal(read(region()), '0-64a');
});

test('choosing stretches', () => {
  const c = region();
  chooseStretch(c, 16, 32, 'b');
  assert.equal(read(c), '0-16a 16-32b 32-64a');
  chooseStretch(c, 40, 24, 'c'); // dragged backwards, across a cut
  assert.equal(read(c), '0-16a 16-24b 24-40c 40-64a');
  chooseStretch(c, 0, 8, 'b');
  assert.equal(read(c), '0-8b 8-16a 16-24b 24-40c 40-64a');
  chooseStretch(c, 32, 90, 'b');
  assert.equal(read(c), '0-8b 8-16a 16-24b 24-32c 32-64b');
  assert.equal(chooseStretch(c, 5, 5, 'a'), false);
  assert.equal(chooseStretch(c, 0, 5, 'zz'), false);
  chooseStretch(c, 0, 64, 'c');
  assert.equal(c.comp, undefined);
  assert.equal(c.active, 'c');
});

test('random choices always leave one take per point and no gaps', () => {
  let seed = 3;
  const r = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
  const c = region();
  const model = new Array(64).fill('a');
  for (let i = 0; i < 400; i++) {
    const [x, y, t] = [r(65), r(65), 'abc'[r(3)]];
    if (chooseStretch(c, x, y, t)) model.fill(t, Math.min(x, y), Math.max(x, y));
    const got = [];
    for (const p of piecesOf(c)) for (let s = p.from; s < p.to; s++) got.push(p.take);
    assert.deepEqual(got, model);
  }
});

function song() {
  const p = createFromTemplate('synthwave');
  p.tracks.push(...normalizeProject({ ...p, tracks: [{ id: 'vox', type: 'audio', kind: 'mic' }] }).tracks);
  p.bpm = 120;
  const c = arrange.placeTake(p, 'vox', { id: 'a' }, 32, 8);
  c.takes.push('b', 'c');
  chooseStretch(c, 16, 32, 'b');
  chooseStretch(c, 32, 64, 'c');
  return [p, c];
}

test('cutting, trimming and moving keep every choice in its place', () => {
  const [p, c] = song();
  assert.equal(read(c), '0-16a 16-32b 32-64c');
  const tail = arrange.splitClip(p, c.id, 32 + 24);
  assert.equal(read(c), '0-16a 16-24b');
  assert.equal(read(tail), '0-8b 8-40c');
  arrange.resizeClip(p, tail.id, tail.start + 12, tail.length - 12);
  assert.equal(read(tail), '0-28c');
  arrange.resizeClip(p, tail.id, tail.start - 12, tail.length + 12);
  assert.equal(read(tail), '0-8b 8-40c');
  const range = arrange.extractRange(p, 32 + 8, 12).clips.find((x) => x.track === 'vox');
  assert.equal(read(range), '0-8a 8-12b');
});

test('choices survive saving, and broken ones are dropped', () => {
  const [p, c] = song();
  const again = normalizeProject(JSON.parse(JSON.stringify(p))).clips.find((x) => x.id === c.id);
  assert.deepEqual(again, c);
  assert.equal(normalizeComp([{ from: 0, take: 'a' }, { from: 8, take: 'gone' }], ['a']), null);
  assert.equal(normalizeComp('x', ['a']), null);
  chooseTake(c, 'b');
  assert.equal(read(c), '0-64b');
  assert.ok(!('comp' in c));
});

test('laps', () => {
  const laps = lapsOf([10, 12, 14, 16], 16.6, 2);
  assert.deepEqual(laps.map((l) => [l.start, +l.seconds.toFixed(3), l.whole]), [[10, 2, true], [12, 2, true], [14, 2, true], [16, 0.6, false]]);
  assert.equal(bestLap(laps, 2), 2);
  assert.equal(bestLap(lapsOf([10, 12], 13.4, 2), 2), 1);
  assert.equal(lapsOf([10, 12, 14], 14.1, 2).length, 2);
  assert.equal(bestLap(lapsOf([10], 10.5, 2), 2), 0);
});
