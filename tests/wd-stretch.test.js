import test from 'node:test';
import assert from 'node:assert/strict';
import { detectTempo, findOnsets, stretchTime, warpAudio } from '../js/audio/stretch.js';

const SR = 48000;
const tone = (hz, seconds, amp = 0.5) => Float32Array.from({ length: Math.round(seconds * SR) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR));

/** Frequency from the phase advance of one bin over a long stretch. */
export function pitchOf(x, guess) {
  const n = 8192;
  const phase = (from) => {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
      re += x[from + i] * w * Math.cos((2 * Math.PI * guess * i) / SR);
      im -= x[from + i] * w * Math.sin((2 * Math.PI * guess * i) / SR);
    }
    return [Math.atan2(im, re), Math.hypot(re, im)];
  };
  const hop = 480;
  let sum = 0;
  let weight = 0;
  for (let at = Math.floor(x.length * 0.15); at + n + hop < x.length * 0.85; at += 2400) {
    const [a, m] = phase(at);
    const [b] = phase(at + hop);
    let d = b - a - (2 * Math.PI * guess * hop) / SR;
    d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    sum += m * (guess + (d * SR) / (2 * Math.PI * hop));
    weight += m;
  }
  return sum / weight;
}
const cents = (a, b) => 1200 * Math.log2(a / b);

const hits = (bpm, bars, sr = SR, offbeats = true) => {
  const x = new Float32Array(Math.round((bars * 240 * sr) / bpm));
  const at = [];
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };
  for (let k = 0; k < bars * 8; k++) {
    if (!offbeats && k % 2) continue;
    const p = Math.round((k * 30 * sr) / bpm);
    at.push(p);
    const kick = k % 4 === 0;
    const snare = k % 4 === 2;
    for (let i = 0; i < sr * 0.12 && p + i < x.length; i++) {
      const e = Math.exp(-i / (sr * (kick ? 0.03 : 0.012)));
      x[p + i] += kick ? 0.8 * e * Math.cos((2 * Math.PI * 60 * i) / sr) : (snare ? 0.5 : 0.2) * e * rand();
    }
  }
  return { x, at };
};

test('stretching keeps the pitch and gives the exact length', () => {
  for (const hz of [82.41, 220, 440, 1760]) {
    for (const ratio of [0.75, 0.9, 1.1, 1.33]) {
      const [y] = stretchTime([tone(hz, 3)], SR, ratio);
      assert.equal(y.length, Math.round(3 * SR * ratio));
      assert.ok(Math.abs(cents(pitchOf(y, hz), hz)) < 3, `${hz} Hz × ${ratio}: ${cents(pitchOf(y, hz), hz).toFixed(2)} cents`);
    }
  }
});

test('changing the pitch keeps the length', () => {
  for (const semis of [-7, -3, 0.5, 4, 12]) {
    const [y] = warpAudio([tone(330, 3)], SR, 1, semis);
    const want = 330 * 2 ** (semis / 12);
    assert.equal(y.length, 3 * SR);
    assert.ok(Math.abs(cents(pitchOf(y, want), want)) < 3, `${semis}: ${cents(pitchOf(y, want), want).toFixed(2)} cents`);
  }
});

test('attacks land where the new tempo puts them, with their first milliseconds untouched', () => {
  const { x, at } = hits(120, 2);
  for (const ratio of [0.8, 1.25]) {
    const [y] = stretchTime([x], SR, ratio);
    const found = findOnsets([y], SR);
    for (const p of at) {
      const want = Math.round(p * ratio);
      const near = Math.min(...found.map((q) => Math.abs(q - want)));
      assert.ok(near < SR * 0.003, `attack at ${p} × ${ratio} is ${(near / 48).toFixed(1)} ms away`);
    }
  }
});

test('the level holds through the splices', () => {
  const rms = (x, a, b) => Math.sqrt(x.slice(a, b).reduce((s, v) => s + v * v, 0) / (b - a));
  const [y] = stretchTime([tone(440, 3)], SR, 1.2);
  for (let k = 1; k < 30; k++) {
    const db = 20 * Math.log10(rms(y, k * 4800, k * 4800 + 4800) / (0.5 / Math.SQRT2));
    assert.ok(Math.abs(db) < 0.5, `${db.toFixed(2)} dB at ${k}`);
  }
});

test('both channels are spliced at the same places', () => {
  const { x } = hits(100, 1);
  const [l, r] = stretchTime([x, x.map((v) => v * 0.5)], SR, 1.15);
  assert.ok(l.every((v, i) => Math.abs(v * 0.5 - r[i]) < 1e-6));
});

test('tempo of a steady rhythm', () => {
  for (const bpm of [84, 97, 120, 128, 150]) {
    const { x } = hits(bpm, 4);
    const found = detectTempo([x.subarray(0, x.length - 9000)], SR);
    assert.ok(found, `${bpm}: nothing found`);
    assert.ok(Math.abs(found.bpm - bpm) < 0.35, `${bpm} read as ${found.bpm}`);
  }
  assert.equal(detectTempo([new Float32Array(SR * 4)], SR), null);
  assert.equal(detectTempo([tone(220, 4)], SR), null);
});
