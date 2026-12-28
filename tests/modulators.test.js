// Modulators: their values, how they add to a control and what reaches the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemo } from '../js/demo.js';
import { cablesOf, IDEAS, listener, makeMod, modValue, moveWrites } from '../js/modulators.js';
import { baseValue, denorm, normalizeProject, trackOf } from '../js/project.js';
import { pushHeld, scheduleStep } from '../js/audio/sequencer.js';

const close = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test('waves start where they should and turn at their rate', () => {
  const wave = (shape, at, more) => modValue(makeMod('wave', { shape, rate: 16, ...more }), at);
  close(wave('sine', 0), 0);
  close(wave('sine', 4), 1);
  close(wave('sine', 20), 1);
  close(wave('sine', 0, { phase: 0.25 }), 1);
  close(wave('triangle', 0), 0);
  close(wave('triangle', 4), 1);
  close(wave('triangle', 12), -1);
  close(wave('up', 8), 0);
  close(wave('down', 0), 1);
  assert.deepEqual([wave('square', 7.9), wave('square', 8)], [1, -1]);
});

test('steps hold their value, and chance repeats exactly without going out of range', () => {
  const m = makeMod('steps', { rate: 2, values: Array.from({ length: 16 }, (_, i) => i / 15) });
  close(modValue(m, 3.9), 1 / 15);
  close(modValue(m, 4), 2 / 15);
  close(modValue(m, 32), 0);
  for (const shape of ['jump', 'drift']) {
    const c = makeMod('chance', { id: 'fixed', shape, rate: 4 });
    const seen = Array.from({ length: 200 }, (_, i) => modValue(c, i / 2));
    assert.deepEqual(seen, Array.from({ length: 200 }, (_, i) => modValue(c, i / 2)));
    assert.ok(seen.every((v) => v >= -1 && v <= 1));
    assert.ok(Math.max(...seen) > 0.5 && Math.min(...seen) < -0.5);
  }
  const drift = makeMod('chance', { id: 'fixed', shape: 'drift', rate: 4 });
  for (let at = 0; at < 60; at += 0.25) assert.ok(Math.abs(modValue(drift, at + 0.25) - modValue(drift, at)) < 0.25, 'no jumps');
});

test('listening follows the hits of another track and lets go little by little', () => {
  const p = normalizeProject({ version: 3, name: 'x', tracks: [{ id: 'kick', kind: 'kick' }, { id: 'pad', kind: 'pad' }], patterns: { A: { bars: 1, notes: {}, drums: { kick: [1, 0, 0, 0, 0, 0, 0, 0, 0.5] } } }, clips: [{ track: 'kick', pattern: 'A', start: 0, length: 32 }] });
  const m = makeMod('follow', { source: 'kick', hold: 2 });
  const hear = listener(p, 'song');
  close(modValue(m, 0, hear), 1);
  close(modValue(m, 2, hear), Math.exp(-1));
  close(modValue(m, 8, hear), 0.5);
  assert.ok(modValue(m, 7.9, hear) < 0.03);
  close(modValue(m, 40, hear), 0, 0.001);
  assert.ok(modValue(m, 1, listener(p, 'pattern')) > 0.6);
});

test('movement adds to the control and stays inside it', () => {
  const m = makeMod('steps', { rate: 1, values: Array(16).fill(1) });
  assert.deepEqual(moveWrites([[m, 0.3]], [[0, 0.5]], 0).map(([x, v]) => [x, Math.round(v * 100)]), [[0, 80], [0.25, 80], [0.5, 80], [0.75, 80]]);
  assert.equal(moveWrites([[m, 1]], [[0, 0.5]], 0)[0][1], 1);
  assert.equal(moveWrites([[m, -0.5]], [[0, 0.2]], 0, null, 'volume')[0][1], 0.1, 'the volume moves in proportion');
  assert.equal(moveWrites([[m, -0.2], [m, 0.1]], [[0, 0.5], [0.5, 0.7]], 0)[2][1].toFixed(2), '0.60');
});

/** Everything the engine is told while some steps are scheduled. */
function told(p, steps = 16) {
  const out = [];
  const graph = { automate: (target, value, time) => out.push([target, value, time]), driven: new Set(), duck() {}, duckTo() {}, input: () => null };
  const automated = new Set();
  const only = new Set(p.tracks.filter((t) => t.mods).map((t) => t.id));
  for (const t of p.tracks) if (t.type === 'synth') t.synth = { ...t.synth };
  const silent = { ...p, patterns: Object.fromEntries(Object.entries(p.patterns).map(([id, x]) => [id, { ...x, notes: {}, drums: {}, automation: [] }])) };
  for (let step = 0; step < steps; step++) scheduleStep({ currentTime: 0 }, graph, { project: silent, mode: 'song', step, time: step * 0.1, automated, only });
  return { out, graph };
}

test('the engine receives the movement, and an unplugged song hears nothing new', () => {
  const p = createDemo();
  p.curves = [];
  assert.equal(cablesOf(p), null);
  const t = p.tracks.find((x) => x.type === 'synth');
  t.mods = [makeMod('wave', { rate: 16, to: [{ param: 'pan', depth: 0.25 }] })];
  const { out, graph } = told(p);
  assert.equal(out.length, 64);
  assert.ok(graph.driven.has(`${t.id}.pan`));
  const base = baseValue(p, `${t.id}.pan`);
  close(Math.max(...out.map(([, v]) => v)), Math.min(1, base + 0.5), 0.01);
  t.mods[0].on = false;
  assert.equal(told(p).out.length, 0);
});

test('a song keeps its modulators, and bad ones are cleaned', () => {
  const p = createDemo();
  const t = p.tracks.find((x) => x.type === 'synth');
  t.mods = IDEAS.map((x) => x.make(p.tracks[0].id)).slice(0, 4);
  const again = normalizeProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(trackOf(again, t.id).mods, t.mods);
  t.mods = [{ kind: 'nope', rate: 7, to: [{ param: 'pan', depth: 9 }, { param: 'pan', depth: 1 }, { param: 'made-up', depth: 1 }] }, 'x'];
  const [m] = trackOf(normalizeProject(JSON.parse(JSON.stringify(p))), t.id).mods;
  assert.deepEqual([m.kind, m.rate, m.to], ['wave', 16, [{ param: 'pan', depth: 1 }]]);
  assert.equal('mods' in normalizeProject(createDemo()).tracks[0], false);
});

test('a note that is already sounding follows the movement of its own control', () => {
  const calls = [];
  const voice = (from, end) => ({ from, end, now: { cutoff: denorm('cutoff', 0.5) }, moves: { cutoff: (value, at) => calls.push([value, at]) } });
  const writes = { cutoff: [[0, 0.5], [0.25, 0.6], [0.5, 0.7], [0.75, 0.7]], drive: [[0, 1]] };
  pushHeld([voice(1, 9)], writes, 2, 0.4, 2);
  assert.deepEqual(calls.map(([value, at]) => [value, Number(at.toFixed(3))]), [[denorm('cutoff', 0.6), 2.1], [denorm('cutoff', 0.7), 2.2]], 'only real changes are written, and a control the voice cannot move is ignored');
  calls.length = 0;
  pushHeld([voice(1, 1.5), voice(2.15, 9)], writes, 2, 0.4, 2);
  assert.equal(calls.length, 1, 'finished notes stay out, and nothing is written before a note starts');
});
