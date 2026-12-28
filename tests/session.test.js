// Scenes and performances: when things enter, what gets written and how it comes back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemo } from '../js/demo.js';
import { normalizeProject, songSteps } from '../js/project.js';
import { makeScene, Performance, placeTake, sceneFromLive, scenesFromSong } from '../js/session.js';

const A = { pattern: 'A', offset: 0 };
const B = { pattern: 'B', offset: 0 };
function song() {
  const notes = [{ step: 0, length: 2, pitch: 40, velocity: 1 }];
  const drums = { kick: [1, 0, 0, 0] };
  return normalizeProject({ version: 3, name: 'x', bpm: 120, tracks: [{ id: 'kick', kind: 'kick' }, { id: 'bass', kind: 'bass' }, { id: 'vox', kind: 'mic' }], patterns: { A: { bars: 1, notes: { bass: notes }, drums }, B: { bars: 2, notes: { bass: notes }, drums } } });
}
function perform(scenes = [], p = song()) {
  const x = new Performance({ scenes: () => scenes, project: () => p, random: () => 0 });
  x.run = (to) => { const cuts = []; for (let s = x.step + 1; s < to; s++) for (const t of x.before(s)) cuts.push([s, t]); return cuts; };
  return x;
}

test('launches wait for their moment and the old clip ends where the new one starts', () => {
  const x = perform();
  x.launch('bass', A, 16);
  x.run(5);
  assert.equal(x.live.get('bass').clip.start, 0);
  x.launch('bass', B, 16);
  assert.equal(x.queued.get('bass').at, 16);
  assert.deepEqual(x.run(20), [[16, 'bass']], 'the old sound is cut exactly on the bar');
  assert.deepEqual(x.clips.map((c) => [c.pattern, c.start, c.start + Math.min(c.length, 999)]), [['A', 0, 16], ['B', 16, 1015]]);
  x.launch('bass', A, 1);
  assert.equal(x.queued.get('bass').at, 21);
  assert.ok(x.cancel('bass'));
  x.launch('bass', A, 4);
  assert.equal(x.queued.get('bass').at, 24);
});

test('a scene replaces what plays, keeps what it is told to keep and lets equal loops run', () => {
  const one = makeScene('Uno', { kick: A, bass: A });
  const two = makeScene('Dos', { kick: A, bass: { keep: true } });
  const three = makeScene('Tres', { bass: B });
  const x = perform([one, two, three]);
  x.launchScene(one.id, 16);
  x.run(8);
  x.launchScene(two.id, 16);
  x.run(20);
  assert.equal(x.clips.length, 2, 'the same beat goes on without starting again');
  x.launchScene(three.id, 16);
  x.run(40);
  assert.deepEqual([...x.live.keys()], ['bass']);
  assert.equal(x.live.get('bass').clip.start, 32);
  const take = x.finish(39.5);
  assert.equal(take.length, 48);
  assert.deepEqual(take.sections.map((s) => [s.label, s.start, s.length]), [['Uno', 0, 16], ['Dos', 16, 16], ['Tres', 32, 16]]);
  assert.ok(take.clips.every((c) => c.start + c.length <= 48));
});

test('scenes can go on by themselves, and a hand decides first', () => {
  const one = { ...makeScene('Uno', { bass: A }, 1), after: 'next' };
  const two = { ...makeScene('Dos', { bass: B }, 2), after: 'first' };
  const three = { ...makeScene('Tres', { kick: A }, 1), after: 'stop' };
  const x = perform([one, two, three]);
  x.launchScene(one.id, 16);
  x.run(50);
  assert.deepEqual(x.marks.map((m) => [m.label, m.start]), [['Uno', 0], ['Dos', 16], ['Uno', 48]]);
  x.launchScene(three.id, 16);
  x.run(90);
  assert.equal(x.marks.at(-1).label, 'Tres');
  assert.equal(x.live.size, 0, 'and the last one silences everything');
});

test('audio goes round after its bars and is cut when it leaves', () => {
  const x = perform();
  x.launch('vox', { takes: ['t1'], active: 't1', length: 16 }, 16);
  x.run(40);
  assert.deepEqual(x.clips.map((c) => [c.start, c.length]), [[0, 16], [16, 16], [32, 16]]);
  x.launch('vox', null, 4);
  assert.deepEqual(x.run(50), [[44, 'vox']]);
  assert.equal(x.clips.at(-1).length, 12);
});

test('a live moment becomes a scene, and stopping before anything played gives nothing', () => {
  const x = perform();
  assert.equal(x.finish(0), null);
  x.launch('kick', A, 1);
  x.run(4);
  assert.deepEqual(sceneFromLive(x, 'Momento').cells, { kick: A });
  x.stopAll(1);
  x.run(9);
  assert.equal(x.live.size, 0);
});

test('the demo turns into scenes and survives being saved', () => {
  const p = createDemo();
  p.session = { quant: 32, scenes: scenesFromSong(p) };
  assert.ok(p.session.scenes.length > 2);
  assert.ok(p.session.scenes.length <= p.sections.length);
  const again = normalizeProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(again.session, p.session);
  assert.equal(normalizeProject(createDemo()).session, undefined, 'songs without scenes stay as they were');
});

test('a performance goes after the song or in its place, and frozen tracks play their notes there', () => {
  const x = perform();
  x.launch('bass', B, 16);
  x.run(30);
  const take = x.finish(29);
  const p = createDemo();
  p.tracks.push({ ...p.tracks[0], id: 'audio9', type: 'audio' });
  p.tracks[0].frozen = { to: 'audio9', start: null, end: null };
  const end = songSteps(p);
  const at = placeTake(p, take);
  assert.equal(at, Math.ceil(end / 16) * 16);
  assert.equal(songSteps(p), at + 32);
  assert.deepEqual(p.tracks[0].frozen, { to: 'audio9', start: 0, end: at });
  placeTake(p, take, { replace: true });
  assert.equal(songSteps(p), 32);
  assert.equal(p.tracks[0].frozen, undefined);
});
