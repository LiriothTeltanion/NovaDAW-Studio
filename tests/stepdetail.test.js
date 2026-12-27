import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyProject, editSteps, normalizeProject } from '../js/project.js';
import { copyDetail, dropDetail, normalizeDetail, pruneDetail, readDetail, setDetail, stepSounds, turnSteps } from '../js/stepdetail.js';
import { makeUnique, placeClip } from '../js/arrange.js';
import { arrangedNotes } from '../js/midifile.js';
import { scheduleStep, swingOffset, Transport } from '../js/audio/sequencer.js';
import { stepSeconds } from '../js/util.js';

const song = (fn) => {
  const p = createEmptyProject();
  p.swing = 0;
  p.playMode = 'song';
  editSteps(p.patterns.A, 'hat').fill(0.8, 0, 64);
  editSteps(p.patterns.A, 'kick')[0] = 1;
  p.clips = [];
  placeClip(p, { track: 'hat', pattern: 'A', start: 0, length: 128 });
  placeClip(p, { track: 'kick', pattern: 'A', start: 0, length: 128 });
  fn?.(p.patterns.A, p);
  return p;
};

/** Audio context that only writes down what would start, when, how loud and where. */
function recorder() {
  const log = [];
  const param = (own, name) => new Proxy({}, { get: (_, k) => (k === 'value' ? own[name] : (v) => { own[`${name}0`] ??= v; }), set: (_, k, v) => { own[name] = v; return true; } });
  const node = (type) => {
    const own = { type };
    const params = new Map();
    const self = new Proxy(own, {
      get(_, k) {
        if (k === 'connect') return (to) => { own.to = to; return to; };
        if (k === 'start') return (at) => log.push({ type, at, node: own });
        if (['stop', 'disconnect', 'setPeriodicWave'].includes(k)) return () => {};
        if (k === 'own') return own;
        if (['gain', 'frequency', 'detune', 'pan', 'Q', 'playbackRate', 'delayTime'].includes(k)) {
          if (!params.has(k)) params.set(k, param(own, k));
          return params.get(k);
        }
        return own[k];
      },
      set(_, k, v) { own[k] = v; return true; },
    });
    return self;
  };
  const ctx = new Proxy({ currentTime: 0, sampleRate: 48000, outputLatency: 0 }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createBuffer') return (c, n) => ({ duration: n / 48000, length: n, getChannelData: () => new Float32Array(n) });
      if (String(k).startsWith('create')) return () => node(String(k).slice(6));
      return undefined;
    },
  });
  const inputs = {};
  const ducks = [];
  const graph = { input: (id) => (inputs[id] ??= node(id)), automate() {}, duck: (id, amount, at) => ducks.push(at), cut() {}, release() { this.released = true; }, apply() {}, click: node('click') };
  const panOf = (n) => { for (let x = n.to; x; x = x.own.to) if (x.own.type === 'StereoPanner') return x.own.pan; return 0; };
  const tones = (n) => { const out = []; for (let x = n; x; x = x.to?.own) out.push(x.frequency0 ?? x.frequency); return out.filter(Boolean).join(); };
  return { ctx, graph, ducks, hits: () => log.map((x) => ({ at: Number(x.at.toFixed(6)), pan: panOf(x.node), type: x.type, hz: tones(x.node) })).sort((a, b) => a.at - b.at || a.type.localeCompare(b.type)) };
}

function offline(p, { from = 0, to = 128, mode = 'song' } = {}) {
  const r = recorder();
  const sps = stepSeconds(p.bpm);
  for (let step = from; step < to; step++) scheduleStep(r.ctx, r.graph, { project: p, mode, step, time: 0.08 + (step - from) * sps + swingOffset(step, p.swing, sps), next: step + 1 < to ? step + 1 : null, fresh: step === from });
  return r;
}

function played(p, seconds, from = 0) {
  const r = recorder();
  const keep = [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.setInterval];
  globalThis.requestAnimationFrame = () => 0;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.setInterval = () => 0;
  try {
    const t = new Transport({ ctx: r.ctx, graph: r.graph, getProject: () => p, getBuffers: () => null, onStep() {}, onEnd() {} });
    t.start({ from });
    for (; r.ctx.currentTime < seconds; r.ctx.currentTime += 0.025) t.tick();
    t.stop();
    assert.equal(r.graph.released, true);
  } finally {
    [globalThis.requestAnimationFrame, globalThis.cancelAnimationFrame, globalThis.setInterval] = keep;
  }
  return r;
}

test('only values that differ from normal are stored', () => {
  const { patterns: { A } } = song();
  assert.equal('detail' in A, false);
  setDetail(A, 'hat', 2, 'chance', 0.5);
  setDetail(A, 'hat', 2, 'tune', 3.4);
  assert.deepEqual(A.detail, { hat: { 2: { chance: 0.5, tune: 3 } } });
  setDetail(A, 'hat', 2, 'chance', 1);
  setDetail(A, 'hat', 2, 'tune', 0);
  assert.equal('detail' in A, false, 'nothing is left behind');
  assert.equal(readDetail(A, 'hat', 2, 'chance'), 1);
  setDetail(A, 'hat', 2, 'pan', 9);
  assert.equal(readDetail(A, 'hat', 2, 'pan'), 1);
  dropDetail(A, 'hat');
  assert.equal('detail' in A, false);
});

test('reading: bad values are repaired, and old songs get no new field', () => {
  const p = song((A) => { A.detail = { hat: { 1: { chance: 'x', shift: -3, tune: 2.6, pan: null, other: 1 }, 70: { pan: 1 }, x: {}, 3: 5 }, ghost: { 0: { pan: 1 } } }; });
  assert.deepEqual(normalizeProject(p).patterns.A.detail, { hat: { 1: { shift: -0.5, tune: 3 } } });
  assert.equal('detail' in normalizeProject(song()).patterns.A, false);
  assert.equal(normalizeDetail(null, [1]), null);
  assert.equal(normalizeDetail({ 0: { chance: 1, pan: 0 } }, [1]), null);
});

test('detail follows its hits: turning, copying, removing and own patterns', () => {
  const p = song((A) => { setDetail(A, 'hat', 63, 'pan', 1); setDetail(A, 'hat', 4, 'chance', 0.3); A.rolls.hat = { 63: 3 }; });
  const { A } = p.patterns;
  turnSteps(A, 'hat', 1, 64);
  assert.deepEqual(A.detail.hat, { 0: { pan: 1 }, 5: { chance: 0.3 } });
  assert.deepEqual(A.rolls.hat, { 0: 3 });
  copyDetail(A, 'hat', A, 'kick');
  A.detail.kick[0].pan = -1;
  assert.equal(A.detail.hat[0].pan, 1, 'a real copy');
  pruneDetail(A, 'kick');
  assert.deepEqual(A.detail.kick, { 0: { pan: -1 } });
  const id = makeUnique(p, p.clips[0].id);
  assert.deepEqual(p.patterns[id].detail, { hat: A.detail.hat });
});

test('chance: right proportion, different bars, same result every time', () => {
  const draw = (chance, track = 3) => Array.from({ length: 4000 }, (_, i) => stepSounds({ chance }, track, i));
  for (const c of [0.1, 0.5, 0.9]) {
    const share = draw(c).filter(Boolean).length / 4000;
    assert.ok(Math.abs(share - c) < 0.03, `${share} for ${c}`);
  }
  assert.deepEqual(draw(0.5), draw(0.5));
  assert.notDeepEqual(draw(0.5).slice(0, 16), draw(0.5).slice(16, 32));
  assert.notDeepEqual(draw(0.5), draw(0.5, 4));
  assert.ok(draw(0).every((x) => !x));
  assert.ok(stepSounds(null, 0, 0) && stepSounds({ pan: 1 }, 0, 0));
});

test('live playback and offline rendering schedule exactly the same hits', () => {
  const p = song((A, q) => {
    q.swing = 0.2;
    for (let i = 0; i < 64; i++) {
      if (i % 3 === 0) setDetail(A, 'hat', i, 'chance', 0.5);
      if (i % 4 === 0) setDetail(A, 'hat', i, 'shift', -0.4);
      if (i % 5 === 0) setDetail(A, 'hat', i, 'shift', 0.3);
      if (i % 7 === 0) setDetail(A, 'hat', i, 'pan', -0.6);
      if (i % 6 === 0) setDetail(A, 'hat', i, 'tune', 5);
    }
    A.rolls.hat = { 8: 3 };
    setDetail(A, 'kick', 0, 'shift', -0.25);
  });
  p.tracks.find((t) => t.id === 'bass').mixer.duck = 0.5;
  const a = offline(p);
  const b = played(p, 128 * stepSeconds(p.bpm) + 1);
  assert.ok(a.hits().length > 100);
  assert.ok(new Set(a.hits().map((x) => x.hz)).size > 3, 'pitch reaches the sound');
  assert.deepEqual(b.hits(), a.hits());
  const round = (list) => list.map((x) => Number(x.toFixed(6)));
  assert.deepEqual(round(b.ducks), round(a.ducks));
  // The second time around, the kick comes a quarter of a step before its bar.
  const sps = stepSeconds(p.bpm);
  assert.ok(Math.abs(a.ducks[1] - (0.08 + 63.75 * sps)) < 1e-9);
  assert.equal(a.ducks[0], 0.08, 'the very first hit has nowhere earlier to go');
});

test('a loop plays early hits before it starts again, once per turn', () => {
  const p = song((A, q) => { delete A.drums.hat; setDetail(A, 'kick', 0, 'shift', -0.5); q.loop = { on: true, start: 0, end: 16 }; });
  p.tracks.find((t) => t.id === 'bass').mixer.duck = 0.5;
  const sps = stepSeconds(p.bpm);
  const { ducks } = played(p, 0.08 + 40 * sps);
  assert.deepEqual(ducks.map((x) => Number(((x - 0.08) / sps).toFixed(3))), [0, 15.5, 31.5]);
});

test('without detail nothing changes, and a silent step does not duck', () => {
  const p = song();
  const plain = offline(p).hits();
  setDetail(p.patterns.A, 'hat', 200, 'pan', 1);
  assert.deepEqual(offline(p).hits(), plain);
  p.tracks.find((t) => t.id === 'bass').mixer.duck = 0.5;
  assert.equal(offline(p).ducks.length, 2);
  setDetail(p.patterns.A, 'kick', 0, 'chance', 0);
  assert.equal(offline(p).ducks.length, 0);
});

test('the MIDI export leaves out and moves the same hits', () => {
  const p = song((A) => { for (let i = 0; i < 64; i++) setDetail(A, 'hat', i, 'chance', 0.5); setDetail(A, 'kick', 0, 'shift', -0.25); });
  const hat = p.tracks.find((t) => t.id === 'hat');
  const index = p.tracks.indexOf(hat);
  assert.deepEqual(arrangedNotes(p, hat).map((n) => n.step), Array.from({ length: 128 }, (_, i) => i).filter((i) => stepSounds({ chance: 0.5 }, index, i)));
  assert.deepEqual(arrangedNotes(p, p.tracks.find((t) => t.id === 'kick')).map((n) => n.step), [0, 63.75]);
});
