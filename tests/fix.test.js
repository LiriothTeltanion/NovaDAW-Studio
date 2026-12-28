// Corrections of a take as data: what is valid, where time goes and which notes are chosen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findOnsets, stretchTime, warpAudio } from '../js/audio/stretch.js';
import { normalizeProject } from '../js/project.js';
import { createFromTemplate } from '../js/templates.js';
import { marksToGrid, normalizeFix, notesOver, snapNear, tidyMarks, timeMap, toKeep, tuneToKey, workKey, workOf } from '../js/tune.js';
import { neededWarps, warpKey } from '../js/warp.js';

const SR = 48000;
const clicks = (at, seconds) => { const x = new Float32Array(seconds * SR); for (const t of at) for (let i = 0; i < 900; i++) x[Math.round(t * SR) + i] = Math.sin(i * 0.5) * Math.exp(-i / 200) * 0.8; return x; };
const firstOver = (x, from) => { for (let i = Math.round(from * SR); i < x.length; i++) if (Math.abs(x[i]) > 0.1) return i / SR; return NaN; };

test('a marked hit lands where it is told and the rest keeps its place', () => {
  const x = clicks([0.5, 1, 1.5], 2);
  const marks = [{ at: 0.5, to: 0.5 }, { at: 1, to: 1.08 }, { at: 1.5, to: 1.5 }];
  const y = stretchTime([x], SR, 1, timeMap(marks, 2))[0];
  assert.equal(y.length, x.length);
  for (const [from, t] of [[0.4, 0.5], [0.9, 1.08], [1.4, 1.5]]) assert.ok(Math.abs(firstOver(y, from) - t) < 0.002, `${t}: ${firstOver(y, from)}`);
  const z = warpAudio([x], SR, 1.25, 0, timeMap(marks, 2))[0];
  for (const [from, t] of [[0.55, 0.5], [1.2, 1.08], [1.75, 1.5]]) assert.ok(Math.abs(firstOver(z, from) - t * 1.25) < 0.003, `${t} with tempo: ${firstOver(z, from)}`);
});

test('without marks the audio is the same as always', () => {
  const x = clicks([0.5, 1, 1.5], 2);
  assert.deepEqual(stretchTime([x], SR, 1.2, null)[0], stretchTime([x], SR, 1.2)[0]);
});

test('time goes and comes back', () => {
  const m = timeMap([{ at: 1, to: 1.2 }], 2);
  assert.equal(m.out(1), 1.2);
  assert.equal(m.out(0.5), 0.6);
  assert.equal(m.out(2), 2);
  for (const t of [0.1, 0.9, 1.3, 1.9]) assert.ok(Math.abs(m.back(m.out(t)) - t) < 1e-9);
});

test('stored corrections are checked, and a song without them does not change', () => {
  assert.equal(normalizeFix({ a: { notes: [], marks: [] } }, ['a']), null);
  const fix = normalizeFix({ a: { notes: [{ a: 1, b: 1.5, midi: 60.2, by: 99, flat: -1 }, { a: 'x' }], marks: [{ at: 1, to: 1.1 }, { at: 1.01, to: 1.2 }, { at: 2, to: 1 }] }, b: 3, z: { notes: [] } }, ['a', 'b']);
  assert.deepEqual(fix, { a: { notes: [{ a: 1, b: 1.5, midi: 60.2, by: 12, flat: 0 }], marks: [{ at: 1, to: 1.1 }] } });
  const p = normalizeProject(createFromTemplate('synthwave'));
  const mic = p.tracks.find((t) => t.type === 'audio');
  const clip = { id: 'v', track: mic.id, start: 0, length: 32, mute: false, takes: ['a'], active: 'a' };
  p.clips.push(clip);
  const plain = normalizeProject(JSON.parse(JSON.stringify(p))).clips.at(-1);
  assert.ok(!('fix' in plain));
  assert.equal(warpKey(p, plain, 'a'), null);
  clip.fix = fix;
  const q = normalizeProject(JSON.parse(JSON.stringify(p)));
  const c = q.clips.at(-1);
  assert.deepEqual(c.fix, fix);
  const key = warpKey(q, c, 'a');
  assert.ok(key.endsWith(workKey(workOf(c, 'a'))));
  assert.deepEqual([...neededWarps(q)], [[key, { take: 'a', ratio: 1, semis: 0, work: workOf(c, 'a') }]]);
});

test('notes go to the key, all the way or part of it', () => {
  const notes = [{ a: 0, b: 1, midi: 60.4 }, { a: 1, b: 2, midi: 61.2 }];
  assert.deepEqual(tuneToKey(notes, { key: 0, mode: 'ionian' }).map((n) => n.by), [-0.4, 0.8]);
  assert.deepEqual(tuneToKey(notes, { key: 0, mode: 'ionian', much: 0.5 }).map((n) => n.by), [-0.2, 0.9], 'a wrong note lands on the right one, a little off as it was sung');
  assert.equal(snapNear(63.4, 0, 'ionian'), 64);
});

test('a corrected note takes the place of the one that was heard; a cut stays cut', () => {
  const found = [{ a: 0, b: 1, midi: 60 }, { a: 1, b: 2, midi: 62 }];
  const kept = [{ a: 1, b: 1.5, midi: 62, by: 1, flat: 0 }, { a: 1.5, b: 2, midi: 62, by: 0, flat: 0 }];
  assert.deepEqual(notesOver(found, kept).map((n) => [n.a, n.by]), [[0, 0], [1, 1], [1.5, 0]]);
  assert.equal(toKeep([{ a: 0, b: 1, midi: 60, by: 0, flat: 0 }, { a: 1, b: 2, midi: 1, by: 0, flat: 0, cut: true }]).length, 1);
});

test('starts go to the lines of the song', () => {
  assert.deepEqual(marksToGrid([0.27, 0.51, 1.1], { grid: 0.25, first: 0, seconds: 3 }), [{ at: 0.27, to: 0.25 }, { at: 0.51, to: 0.5 }, { at: 1.1, to: 1 }]);
  assert.deepEqual(marksToGrid([0.27], { grid: 0.25, first: 0, much: 0.5, seconds: 3 }), [{ at: 0.27, to: 0.26 }]);
  assert.equal(tidyMarks([{ at: 1, to: 1 }, { at: 1.01, to: 1.5 }]).length, 1);
});

test('slowing a voice down does not announce the next syllable before its time', () => {
  let seed = 5;
  const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
  const x = new Float32Array(SR * 4);
  for (let k = 0; k < 8; k++) {
    const at = Math.round((0.1 + k * 0.45) * SR);
    const n = SR * 0.4;
    for (let i = 0; i < n; i++) x[at + i] += Math.min(1, i / 500, (n - i) / 3000) * Math.exp(-i / (SR * 0.5)) * 0.5 * Math.sin((2 * Math.PI * (180 + 30 * (k % 3)) * i) / SR) + (i < 1200 ? noise() * 0.25 * (1 - i / 1200) : 0);
  }
  const was = findOnsets([x], SR);
  for (const ratio of [1.1, 1.25]) {
    const now = findOnsets(stretchTime([x], SR, ratio), SR);
    assert.equal(now.length, was.length);
    now.forEach((v, i) => assert.ok(Math.abs(v - was[i] * ratio) < 0.004 * SR, `${ratio}: ${Math.round(((v - was[i] * ratio) / SR) * 1000)} ms`));
  }
});
