import assert from 'node:assert/strict';
import test from 'node:test';
import { algorithmOf, normalizeFm } from '../js/operador.js';
import { addOwn, applySound, ownPreset } from '../js/soundlab.js';
import { createEmptyProject } from '../js/project.js';
import { checksum, levelOf, readSyx, voiceToSynth } from '../js/syx.js';

/** A made-up voice, all 155 values set by hand. */
function voice(over = {}) {
  const v = new Uint8Array(155);
  for (let i = 0; i < 6; i++) v.set([95, 50, 30, 60, 99, 90, 0, 0, 39, 10, 20, 0, 3, 2, 1, 4, 99 - i * 3, 0, i + 1, 25, 7], i * 21);
  v.set([99, 99, 99, 99, 50, 50, 50, 50, 4, 5, 1, 35, 20, 10, 15, 0, 4, 3, 24], 126);
  v.set([...'PRUEBA 01 '].map((c) => c.charCodeAt(0)), 145);
  for (const [k, x] of Object.entries(over)) v[k] = x;
  return v;
}
/** The packing of the format, written the other way round. */
function pack(v) {
  const p = new Uint8Array(128);
  for (let i = 0; i < 6; i++) {
    const o = v.subarray(i * 21, i * 21 + 21);
    p.set(o.subarray(0, 11), i * 17);
    p.set([o[11] | (o[12] << 2), o[13] | (o[20] << 3), o[14] | (o[15] << 2), o[16], o[17] | (o[18] << 1), o[19]], i * 17 + 11);
  }
  p.set(v.subarray(126, 134), 102);
  p.set([v[134], v[135] | (v[136] << 3), v[137], v[138], v[139], v[140], v[141] | (v[142] << 1) | (v[143] << 4), v[144]], 110);
  p.set(v.subarray(145, 155), 118);
  return p;
}
const single = (v) => Uint8Array.from([0xf0, 0x43, 0, 0, 1, 0x1b, ...v, checksum(v), 0xf7]);
function bank(voices) {
  const data = voices.flatMap((v) => [...pack(v)]);
  return Uint8Array.from([0xf0, 0x43, 0, 9, 0x20, 0, ...data, checksum(data), 0xf7]);
}

test('a bank and a single voice carry the same values', () => {
  const voices = Array.from({ length: 32 }, (_, i) => voice({ 134: i, 153: 48 + (i % 10) }));
  const file = bank(voices);
  assert.equal(file.length, 4104);
  const read = readSyx(file);
  assert.equal(read.damaged, 0);
  assert.deepEqual(read.voices, voices);
  assert.equal(single(voices[3]).length, 163);
  assert.deepEqual(readSyx(single(voices[3])).voices, [voices[3]]);
  assert.equal(readSyx(Uint8Array.from([...single(voices[0]), ...file])).voices.length, 33);
});

test('damaged files are noticed', () => {
  const file = single(voice());
  file[20] ^= 1;
  assert.equal(readSyx(file).damaged, 1);
  assert.throws(() => readSyx(single(voice()).subarray(0, 120)), /cortado/);
  assert.throws(() => readSyx(new Uint8Array(4104)), /No hay sonidos/);
  assert.throws(() => readSyx(new TextEncoder().encode('no es un banco')), /No hay sonidos/);
});

test('a voice becomes a clean sound with its algorithm, tuning and shape', () => {
  const { name, synth } = voiceToSynth(voice());
  const { fm } = synth;
  assert.equal(name, 'PRUEBA 01');
  assert.equal(algorithmOf(fm), 5);
  assert.deepEqual(fm, normalizeFm(fm));
  // The first block of the file is operator 6.
  assert.deepEqual(fm.ops.map((o) => +o.ratio.toFixed(3)), [7.5, 6.25, 5, 3.75, 2.5, 1.25]);
  assert.equal(fm.ops[5].level, 1);
  assert.ok(fm.ops[0].level < fm.ops[5].level);
  assert.ok(fm.ops[0].env.t[0] < 0.02 && fm.ops[0].env.t[1] > fm.ops[0].env.t[0] && fm.ops[0].env.l[2] === 0);
  assert.ok(Math.abs(fm.mat[5][5] - 0.5) < 1e-9);
  assert.ok(synth.fmRate > 5 && synth.fmRate < 7 && synth.fmVib > 0);
  assert.deepEqual(fm.pitch.l, [0, 0, 0, 0]);
  assert.ok(levelOf(synth) > 0.05 && levelOf(synth) <= 6);
});

test('fixed operators, transposition and extreme values stay inside the limits', () => {
  const fixed = voiceToSynth(voice({ 17: 1, 18: 3, 19: 50, 144: 36 })).synth.fm;
  assert.ok(fixed.ops[5].fixed && Math.abs(fixed.ops[5].hz - 3162.28) < 0.1);
  assert.equal(fixed.ops[0].ratio, 15);
  for (const fill of [0, 99, 127]) {
    const { synth } = voiceToSynth(new Uint8Array(155).fill(fill));
    assert.deepEqual(synth.fm, normalizeFm(synth.fm));
    for (const [k, v] of Object.entries(synth)) if (typeof v === 'number') assert.ok(Number.isFinite(v), k);
  }
});

test('converted voices join the own sounds and play from there', () => {
  const ui = {};
  const { name, synth } = voiceToSynth(voice());
  const own = addOwn(ui, { name, cat: 'keys', synth });
  const t = createEmptyProject().tracks.find((x) => x.type === 'synth');
  applySound(t, ownPreset(own), ui);
  assert.equal(t.synth.engine, 'operador');
  assert.deepEqual(t.synth.fm, synth.fm);
});
