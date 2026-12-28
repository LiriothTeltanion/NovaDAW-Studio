// Plugins in the scenes: computed before the launch, entering with each turn, and quiet when they are late.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBlankProject } from '../js/genres.js';
import { normalizeProject } from '../js/project.js';
import { makeScene } from '../js/session.js';
import { createCells } from '../js/vst/cells.js';
import { turnAt } from '../js/vst/model.js';
import { pluginState, pluginTurns, setBackend } from '../js/vst/playback.js';

globalThis.AudioBuffer ??= class { constructor(o) { Object.assign(this, o); } copyToChannel() {} };
const SYNTH = 'D'.repeat(32);

function song(bars = 1) {
  const p = createBlankProject();
  const t = p.tracks.find((x) => x.type === 'synth');
  Object.assign(t.synth, { engine: 'vst', vst: { id: SYNTH, name: 'Fake synth', vendor: 'Test', state: null } });
  const [id] = Object.keys(p.patterns);
  p.patterns[id].bars = bars;
  p.patterns[id].notes[t.id] = [{ step: 0, pitch: 69, length: 4, velocity: 0.8 }, { step: 14, pitch: 60, length: 8, velocity: 0.5 }];
  p.clips = [];
  p.swing = 0;
  const q = normalizeProject(p);
  return { p: q, t: q.tracks.find((x) => x.id === t.id), pattern: id };
}
/** A stand-in for the helper; `hold` keeps every answer waiting. */
function helper(t, { fail = null } = {}) {
  const jobs = [];
  const waiting = [];
  const h = { jobs, hold: false, go: () => waiting.splice(0).forEach((f) => f()) };
  setBackend({
    getAudio: async () => null, putAudio: async () => {},
    render: async (job) => { jobs.push(job); if (h.hold) await new Promise((ok) => { waiting.push(ok); }); if (fail) throw fail; return { channels: [new Float32Array(job.frames), new Float32Array(job.frames)], sampleRate: 48000 }; },
  });
  t.after(() => setBackend({ getAudio: async () => null }));
  return h;
}
const playing = (p, cells, clip) => ({ ...p, cells, clips: [{ id: 'c', mute: false, ...clip }] });

test('a loop launched anywhere is split into its turns', () => {
  const { p, pattern } = song(2);
  const clip = { pattern, start: 48, offset: 20 };
  assert.deepEqual(turnAt(p, clip, 48), { start: 48, local: 20, steps: 12 }, 'it enters in the middle of its pattern');
  assert.deepEqual(turnAt(p, clip, 59), { start: 48, local: 20, steps: 12 });
  assert.deepEqual(turnAt(p, clip, 60), { start: 60, local: 0, steps: 32 }, 'and goes on from its beginning');
  assert.deepEqual(turnAt(p, clip, 100), { start: 92, local: 0, steps: 32 });
});

test('a plugin plays in a performance from its first step, turn after turn, with one computation', async (t) => {
  const { p, t: track, pattern } = song();
  p.bpm = 101;
  const h = helper(t);
  const scenes = [makeScene('Uno', { [track.id]: { pattern, offset: 0 } }), makeScene('Dos', { [track.id]: { pattern, offset: 0 } })];
  const cells = createCells();
  await cells.prepare(p, scenes);
  assert.equal(h.jobs.length, 1, 'the same loop in two scenes is computed once');
  assert.equal(h.jobs[0].notes.length, 2);
  const q = playing(p, cells, { track: track.id, pattern, offset: 0, start: 32, length: 6000 });
  assert.deepEqual(pluginTurns(q, track, 'song', 31), [], 'nothing before it is launched');
  const [a] = pluginTurns(q, track, 'song', 32);
  assert.equal(a.start, 32);
  assert.equal(a.steps, 16);
  assert.ok(a.buffer);
  const [b] = pluginTurns(q, track, 'song', 50);
  assert.equal(b.start, 48);
  assert.equal(b.buffer, a.buffer);
});

test('audio that arrives in the middle of a turn waits for the next one', async (t) => {
  const { p, t: track, pattern } = song();
  p.bpm = 102;
  const h = helper(t);
  h.hold = true;
  const cells = createCells();
  const job = cells.prepare(p, [makeScene('Uno', { [track.id]: { pattern, offset: 0 } })]);
  const q = playing(p, cells, { track: track.id, pattern, offset: 0, start: 0, length: 6000 });
  assert.deepEqual(pluginTurns(q, track, 'song', 0), []);
  await new Promise((ok) => { setTimeout(ok, 5); });
  h.go();
  await job;
  assert.deepEqual(pluginTurns(q, track, 'song', 9), [], 'never a loop that starts halfway');
  assert.equal(pluginTurns(q, track, 'song', 16)[0].start, 16);
});

test('the scene that was pressed is ready before the others', async (t) => {
  const { p, t: track, pattern } = song();
  p.bpm = 103;
  p.patterns.Z = structuredClone(p.patterns[pattern]);
  p.patterns.Z.notes[track.id] = [{ step: 0, pitch: 50, length: 4, velocity: 0.8 }];
  const h = helper(t);
  const scenes = [makeScene('Uno', { [track.id]: { pattern, offset: 0 } }), makeScene('Dos', { [track.id]: { pattern: 'Z', offset: 0 } })];
  await createCells().prepare(p, scenes, [scenes[1]]);
  assert.equal(h.jobs[0].notes[0][2], 50);
});

test('a plugin that is not on this computer says so and leaves its track quiet', async (t) => {
  const { p, t: track, pattern } = song();
  p.bpm = 104;
  helper(t, { fail: Object.assign(new Error('no'), { status: 404 }) });
  const cells = createCells();
  await cells.prepare(p, [makeScene('Uno', { [track.id]: { pattern, offset: 0 } })]);
  assert.equal(pluginState(track.id).kind, 'missing');
  assert.match(pluginState(track.id).text, /Falta Fake synth/);
  assert.deepEqual(pluginTurns(playing(p, cells, { track: track.id, pattern, offset: 0, start: 0, length: 6000 }), track, 'song', 0), []);
});

test('a track with effects and nothing computed yet still plays by itself', () => {
  const { p, t: track, pattern } = song();
  const plain = { ...track, synth: { ...track.synth, engine: 'subtractive', vst: undefined }, vstfx: [{ uid: 'a', id: 'E'.repeat(32), name: 'E', vendor: '', state: null, on: true }] };
  const q = playing({ ...p, tracks: p.tracks.map((x) => (x === track ? plain : x)) }, createCells(), { track: track.id, pattern, offset: 0, start: 0, length: 6000 });
  assert.equal(pluginTurns(q, plain, 'song', 0), null);
});
