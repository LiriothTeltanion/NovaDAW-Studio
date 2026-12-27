import test from 'node:test';
import assert from 'node:assert/strict';
import { bounceProblem, bounceSong, HEAD_SECONDS, placeBounce, sourceOf, thaw, trimRender } from '../js/bounce.js';
import { frozenAt, isFrozen } from '../js/frozen.js';
import { normalizeProject, songSteps, trackOf } from '../js/project.js';
import { createFromTemplate } from '../js/templates.js';
import { duplicateTrack, removeTrack } from '../js/ui/tools.js';
import { neededWarps, normalizeWarp, ratioOf, setWarp, warpKey } from '../js/warp.js';
import * as arrange from '../js/arrange.js';

const base = () => normalizeProject(createFromTemplate('synthwave'));
const take = { id: 'k-1', name: 'x', seconds: 30 };

test('bouncing marks the original and restoring brings back every byte of it', () => {
  const p = base();
  const id = p.tracks.find((t) => t.kind === 'bass').id;
  const before = JSON.stringify(trackOf(p, id));
  const steps = songSteps(p);
  const clips = JSON.stringify(p.clips.filter((c) => c.track === id));
  const { track, clip } = placeBounce(p, id, take);
  assert.equal(p.tracks[p.tracks.indexOf(trackOf(p, id)) + 1], track);
  assert.ok(isFrozen(p, trackOf(p, id)));
  assert.equal(songSteps(p), steps);
  assert.equal(clip.ring, clip.length);
  assert.equal(sourceOf(p, track.id).id, id);
  assert.match(bounceProblem(p, id), /ya suena/);
  const q = normalizeProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(trackOf(q, id).frozen, { to: track.id, start: null, end: null });
  thaw(q, id);
  assert.equal(JSON.stringify(trackOf(q, id)), before);
  assert.equal(JSON.stringify(q.clips.filter((c) => c.track === id)), clips);
  assert.ok(q.clips.filter((c) => c.track === track.id).every((c) => c.mute));
});

test('only a stretch', () => {
  const p = base();
  const t = p.tracks.find((x) => x.type === 'drum');
  placeBounce(p, t.id, take, { range: { start: 64, end: 128 } });
  assert.deepEqual([0, 63, 64, 127, 128].map((s) => frozenAt(p, t, s)), [false, false, true, true, false]);
  assert.ok(!isFrozen(p, t));
});

test('the original is never left silent without its audio', () => {
  const p = base();
  const t = p.tracks.find((x) => x.type === 'synth');
  const { track } = placeBounce(p, t.id, take);
  const app = { project: p, sel: {}, status() {}, commit: (_, fn) => fn(p) };
  duplicateTrack(app, t.id);
  assert.ok(!trackOf(p, app.sel.track).frozen);
  removeTrack(app, track.id);
  assert.ok(!isFrozen(p, t));
  assert.equal(normalizeProject(JSON.parse(JSON.stringify(p))).tracks.find((x) => x.id === t.id).frozen, undefined);
});

test('the song used for the render', () => {
  const p = base();
  const t = p.tracks.find((x) => x.type === 'synth');
  t.mixer.mute = true;
  p.tracks[0].mixer.solo = true;
  assert.ok(!trackOf(bounceSong(p, t.id), t.id).mixer.mute);
  assert.equal(trackOf(bounceSong(p, t.id, { effects: false }), t.id).mixer.volume, 1);
  assert.ok(t.mixer.mute);
});

test('trimming a render', () => {
  const x = new Float32Array(48000 * 3);
  x.fill(0.5, 48000 * HEAD_SECONDS, 48000 * 1.5);
  const [y] = trimRender([x], 48000, 1);
  assert.equal(y.length, Math.round(48000 * (1.5 - HEAD_SECONDS)));
  assert.equal(y[0], 0.5);
  assert.equal(trimRender([new Float32Array(48000 * 3)], 48000, 1)[0].length, 48000);
});

test('tempo of a clip', () => {
  const p = base();
  p.tracks.push(...normalizeProject({ ...p, tracks: [{ id: 'vox', type: 'audio', kind: 'mic' }] }).tracks);
  p.bpm = 120;
  const c = arrange.placeTake(p, 'vox', { id: 'a' }, 0, 9.6); // four bars at 100
  assert.equal(c.length, 77);
  assert.equal(warpKey(p, c, 'a'), null);
  setWarp(p, c, { bpm: 100, follow: true });
  assert.equal(c.length, 64);
  assert.equal(neededWarps(p).size, 1);
  assert.ok(Math.abs(ratioOf(p, c) - 100 / 120) < 1e-9);
  // Cutting in the middle lands on the middle of the source: 4.8 s of 9.6.
  const tail = arrange.splitClip(p, c.id, 32);
  assert.ok(Math.abs(tail.trimMs - 4800) < 1e-6);
  p.bpm = 100;
  assert.equal(neededWarps(p).size, 0);
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(p))).clips.find((x) => x.id === c.id), c);
  assert.equal(normalizeWarp({ bpm: null, semis: 0 }), null);
  assert.equal(normalizeWarp({ bpm: 9, semis: 40 }).bpm, 40);
  setWarp(p, c, { bpm: null });
  assert.equal(c.warp, undefined);
});

test('songs that use none of this keep the same fields', () => {
  const p = base();
  assert.ok(p.tracks.every((t) => !('frozen' in t)));
  assert.ok(p.clips.every((c) => !('comp' in c) && !('warp' in c) && !('ring' in c)));
});
