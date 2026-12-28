// The slow waves of a chorus or an echo have to meet the song at the same point live and exported.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sway } from '../js/audio/sway.js';
import { Transport } from '../js/audio/sequencer.js';
import { createEmptyProject } from '../js/project.js';

function fakeContext() {
  const oscs = [];
  const gains = [];
  return {
    oscs,
    gains,
    destination: { output: true },
    createGain() { const g = { gain: { value: 1 }, connect(to) { g.to = to; }, disconnect() { g.to = null; } }; gains.push(g); return g; },
    createPeriodicWave: (real, imag) => ({ turn: (Math.atan2(real[1], imag[1]) / (2 * Math.PI) + 1) % 1 }),
    createOscillator() {
      const o = { frequency: { value: 0 }, wave: { turn: 0 }, setPeriodicWave(w) { o.wave = w; }, to: undefined, into: [], connect(x) { o.into.push(x); }, start(at) { o.from = at; }, stop(at) { o.to = at ?? 0; } };
      oscs.push(o);
      return o;
    },
  };
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6 || Math.abs(Math.abs(a - b) - 1) < 1e-6, `${a} is not ${b}`);

test('a slow wave moved to a moment of the song is where it would be after playing up to there', () => {
  const ctx = fakeContext();
  const w = sway(ctx, {}, { turn: 1 / 3 });
  w.pace(0.7, (param, x) => { param.value = x; });
  w.place(5, 12.5);
  const [old, now] = ctx.oscs;
  assert.equal(old.to, 5, 'one stops exactly where the other starts');
  assert.equal(now.from, 5);
  assert.equal(now.frequency.value, 0.7);
  near(now.wave.turn, (1 / 3 + 0.7 * 12.5) % 1);
  // A silent track must not stop its waves: each one also reaches the output, at zero volume.
  const [awake] = ctx.gains;
  assert.deepEqual([awake.gain.value, awake.to], [0, ctx.destination]);
  assert.ok(old.into.includes(awake) && now.into.includes(awake));
  w.stop();
  assert.notEqual(now.to, undefined);
  assert.equal(awake.to, null);
});

test('playback tells the effects where the song is, also from the middle and after a count-in', () => {
  const p = createEmptyProject();
  p.bpm = 120;
  const told = [];
  globalThis.requestAnimationFrame ??= () => 0;
  globalThis.cancelAnimationFrame ??= () => {};
  const node = () => ({ connect: (x) => x, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} }, frequency: {}, start() {}, stop() {} });
  const ctx = { currentTime: 10, createOscillator: node, createGain: node };
  const graph = { clock: (at, seconds) => told.push([at, seconds]), cut() {}, release() {}, apply() {}, click: {} };
  const t = new Transport({ ctx, graph, getProject: () => p, getBuffers: () => null, onStep() {} });
  t.tick = () => {};
  const first = t.start({ from: 32 });
  t.stop();
  const later = t.start({ from: 0, countInBars: 1 });
  t.stop();
  // Exports start 20 ms before the first step: the same distance here.
  near(told[0][0], first - 0.02);
  near(told[0][1], 4);
  near(told[1][0], later - 0.02);
  assert.equal(told[1][1], 0);
});
