import assert from 'node:assert/strict';
import test from 'node:test';
import { indexOf, OperatorVoice, planNote, renderNote } from '../js/audio/operador-dsp.js';
import { engineDefaults } from '../js/engines.js';
import { SYNTH_PRESETS } from '../js/genres.js';
import { algorithmMatrix, algorithmOf, ALGORITHMS, applyAlgorithm, defaultFm, defaultOp, normalizeFm, OP_WAVES, OPS } from '../js/operador.js';
import { createEmptyProject, normalizeProject, SYNTH_SPEC } from '../js/project.js';
import { algorithmDrawing, ringDrawing, routingText, treeLayout } from '../js/ui/algorithm.js';

const SR = 48000;
const FLAT = { t: [0, 0, 0, 0.05], l: [1, 1, 1, 0] };
const synthWith = (fm, over = {}) => ({ engine: 'operador', ...engineDefaults('operador'), width: 0.5, ...over, fm: normalizeFm({ pitch: { t: [0, 0, 0, 0], l: [0, 0, 0, 0] }, ...fm }) });
const pair = (level, ratio) => synthWith({ ops: [defaultOp({ level: 1, out: 1, vel: 0, env: FLAT }), defaultOp({ ratio, level, vel: 0, env: FLAT })], mat: algorithmMatrix(1) });
/** Amplitude of one frequency, measured over a Hann window. */
function amplitude(y, hz, from = 4800, n = 48000) {
  let re = 0; let im = 0; let sum = 0;
  for (let i = 0; i < n; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
    re += y[from + i] * w * Math.cos((2 * Math.PI * hz * i) / SR);
    im += y[from + i] * w * Math.sin((2 * Math.PI * hz * i) / SR);
    sum += w;
  }
  return (2 * Math.hypot(re, im)) / sum;
}
/** Bessel function of the first kind, from its integral. */
function bessel(n, x) {
  let sum = 0;
  for (let i = 0; i < 2000; i++) { const a = ((i + 0.5) * Math.PI) / 2000; sum += Math.cos(n * a - x * Math.sin(a)); }
  return sum / 2000;
}

test('two operators give the sidebands that theory predicts', () => {
  for (const level of [0.7, 0.8, 0.9]) {
    // Ratio 7: the first sidebands below and above the carrier do not fold over each other.
    const [y] = renderNote(planNote(pair(level, 7), 69, 0.8), SR, 1.2);
    const index = indexOf(1, level);
    assert.ok(Math.abs(amplitude(y, 440) - Math.abs(bessel(0, index))) < 0.003, `carrier at index ${index}`);
    for (const n of [1, 2, 3]) {
      assert.ok(Math.abs(amplitude(y, 440 + n * 3080) - Math.abs(bessel(n, index))) < 0.003, `+${n} at index ${index}`);
      assert.ok(Math.abs(amplitude(y, n * 3080 - 440) - Math.abs(bessel(n, index))) < 0.003, `-${n} at index ${index}`);
    }
  }
});

test('high notes do not fold back into the audible band', () => {
  const s = synthWith({ ops: Array.from({ length: 6 }, (_, i) => defaultOp({ ratio: i + 1, level: 0.95, vel: 0, out: 1, env: FLAT })), mat: algorithmMatrix(5) });
  const f0 = 440 * 2 ** ((100 - 69) / 12);
  const [y] = renderNote(planNote(s, 100, 1), SR, 1.2);
  // Every true partial is a multiple of the note; half way between them there must be nothing.
  for (let k = 0.5; k * f0 < 18000; k++) assert.ok(amplitude(y, k * f0) < 1e-3, `${Math.round(k * f0)} Hz`);
});

test('the sound does not depend on how the calls are cut, and a note ends', () => {
  const plan = planNote({ ...SYNTH_PRESETS.opDeshielo.synth }, 57, 0.8, 5);
  const [whole] = renderNote(plan, SR, 0.5);
  const voice = new OperatorVoice(plan, SR);
  const cut = [new Float32Array(whole.length), new Float32Array(whole.length)];
  for (let i = 0, n = 1; i < whole.length; i += n, n = (n * 7) % 193 || 1) { n = Math.min(n, whole.length - i); voice.render(cut[0], cut[1], i, n); }
  assert.deepEqual(cut[0], whole);
  voice.release();
  const rest = new Float32Array(SR * 20);
  voice.render(rest, new Float32Array(rest.length), 0, rest.length);
  assert.ok(voice.finished);
  assert.equal(rest.at(-1), 0);
});

test('factory sounds are clean data and render without broken samples', () => {
  const list = Object.entries(SYNTH_PRESETS).filter(([, p]) => p.synth.engine === 'operador');
  assert.ok(list.length >= 40);
  for (const [id, { synth }] of list) {
    assert.deepEqual(synth.fm, normalizeFm(synth.fm), id);
    for (const midi of [28, 60, 96]) for (const y of renderNote(planNote({ ...engineDefaults('operador'), ...synth }, midi, 1), SR, 0.4, 0.2)) {
      const peak = y.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
      assert.ok(Number.isFinite(y.reduce((a, b) => a + b, 0)) && peak > 1e-4 && peak < 8, `${id} ${midi}: ${peak}`);
    }
  }
});

test('a matrix with loops and every wave stays finite', () => {
  const mat = Array.from({ length: OPS }, () => new Array(OPS).fill(0.6));
  const s = synthWith({ ops: OP_WAVES.slice(0, 6).map((wave, i) => defaultOp({ wave, level: 0.9, out: 1, ratio: i + 0.5 })), mat }, { voices: 5, spread: 1, fmVib: 300, fmTrem: 1, fmWave: 'random' });
  const [y] = renderNote(planNote(s, 90, 1), SR, 0.5, 0.3);
  assert.ok(y.every((v) => Number.isFinite(v) && Math.abs(v) < 8));
});

test('the 32 algorithms are recognised, drawn and keep the feedback when they change', () => {
  assert.equal(ALGORITHMS.length, 32);
  ALGORITHMS.forEach((a, i) => {
    const fm = defaultFm();
    applyAlgorithm(fm, i + 1);
    fm.mat[a.feedback[0]][a.feedback[1]] = 0.4;
    assert.equal(algorithmOf(fm), i + 1);
    applyAlgorithm(fm, (i + 7) % 32 + 1);
    const [from, to] = ALGORITHMS[(i + 7) % 32].feedback;
    assert.equal(fm.mat[from][to], 0.4);
    // No two operators share a place in the drawing.
    assert.equal(new Set(treeLayout(a).map((p) => `${p.x.toFixed(2)},${p.y}`)).size, OPS, `algorithm ${i + 1}`);
    assert.match(algorithmDrawing(i + 1), /^<svg/);
    assert.ok(!/NaN|undefined/.test(algorithmDrawing(i + 1)), `algorithm ${i + 1}`);
  });
  const free = defaultFm();
  free.mat[2][0] = 0.5;
  assert.equal(algorithmOf(free), null);
  assert.ok(!/NaN/.test(ringDrawing(free)));
  assert.match(routingText(free), /Conexiones libres.*3 empuja a 1/);
});

test('odd operator data is repaired and old sounds gain no new fields', () => {
  const bad = normalizeFm({ ops: [{ ratio: 'x', level: 9, env: { t: [-1, 999], l: null }, wave: 'zzz' }, null, 7], mat: [[NaN, 5]], pitch: { l: [900] } });
  assert.deepEqual([bad.ops.length, bad.ops[0].level, bad.ops[0].wave, bad.ops[0].env.t[0], bad.mat[0][1], bad.pitch.l[0]], [6, 1, 'seno', 0, 1, 48]);
  assert.deepEqual(normalizeFm(bad), bad);
  const p = createEmptyProject();
  const t = p.tracks.find((x) => x.type === 'synth');
  const plain = normalizeProject(p).tracks.find((x) => x.id === t.id);
  assert.ok(!('fm' in plain.synth) && !('hz' in plain.synth));
  assert.ok(Object.keys(plain.synth).every((k) => k in SYNTH_SPEC || typeof plain.synth[k] === 'string'));
  t.synth = { ...t.synth, engine: 'operador', fm: { ops: [{ level: 1, out: 1 }] } };
  const once = normalizeProject(p);
  assert.equal(JSON.stringify(normalizeProject(JSON.parse(JSON.stringify(once)))), JSON.stringify(once));
});
