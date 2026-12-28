// Moving the notes of a voice: the pitch goes where it is told, the vowel and everything else stay.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tuneVoice } from '../js/audio/tune.js';
import { heardNotes, pitchTrack } from '../js/hum.js';

const SR = 48000;
/** A made-up singer: pulses through two resonances (an «a»), with a tremble in the pitch. */
function singer(notes, { vibrato = 0 } = {}) {
  const total = Math.round(notes.reduce((s, n) => s + n.s, 0) * SR);
  const x = new Float32Array(total);
  let at = 0;
  let phase = 0;
  for (const n of notes) {
    const end = at + Math.round(n.s * SR);
    for (let i = at; i < end; i++) {
      const midi = n.midi + vibrato * Math.sin((2 * Math.PI * 5.5 * i) / SR);
      phase += (440 * 2 ** ((midi - 69) / 12)) / SR;
      if (phase >= 1) { phase -= 1; if (n.midi) x[i] = 1; }
    }
    at = end;
  }
  let y = x;
  for (const [f, bw, g] of [[700, 90, 1], [1220, 110, 0.6]]) {
    const r = Math.exp((-Math.PI * bw) / SR);
    const c = 2 * r * Math.cos((2 * Math.PI * f) / SR);
    const z = new Float32Array(total);
    for (let i = 0; i < total; i++) z[i] = x[i] * g + c * (z[i - 1] ?? 0) - r * r * (z[i - 2] ?? 0);
    y = y === x ? z : y.map((v, i) => v + z[i]);
  }
  const top = y.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return y.map((v) => (v / top) * 0.6);
}
const heard = (x) => heardNotes(pitchTrack([x], SR));
const middle = (x, a, b) => { const f = pitchTrack([x], SR).slice(a * 100, b * 100).filter((v) => v.midi).map((v) => v.midi).sort((p, q) => p - q); return { mid: f[f.length >> 1], spread: f.at(-3) - f[2] }; };
/** Level of a band, to know where the resonances are. */
function band(x, from, to, f) {
  let re = 0;
  let im = 0;
  const n = to - from;
  for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); re += x[from + i] * w * Math.cos((2 * Math.PI * f * i) / SR); im += x[from + i] * w * Math.sin((2 * Math.PI * f * i) / SR); }
  return Math.hypot(re, im) / n;
}
const formant = (x, a, b) => { let sum = 0; let all = 0; for (let f = 300; f < 1600; f += 10) { const e = band(x, a, b, f) ** 2; sum += f * e; all += e; } return sum / all; }; // where the weight of the vowel is

test('one note moves, the others do not', () => {
  const x = singer([{ midi: 57, s: 0.6 }, { midi: 60, s: 0.6 }, { midi: 62, s: 0.6 }]);
  const n = heard(x);
  assert.equal(n.length, 3);
  const y = tuneVoice([x], SR, [{ a: n[1].start, b: n[1].end, midi: n[1].midi, by: 2, flat: 0 }])[0];
  assert.equal(y.length, x.length);
  assert.ok(Math.abs(middle(y, 0.1, 0.45).mid - 57) < 0.1);
  assert.ok(Math.abs(middle(y, 0.75, 1.05).mid - 62) < 0.1, String(middle(y, 0.75, 1.05).mid));
  assert.ok(Math.abs(middle(y, 1.35, 1.7).mid - 62) < 0.1);
});

test('the vowel stays where it was, up and down', () => {
  const x = singer([{ midi: 52, s: 1 }]);
  const was = formant(x, 20000, 28000); // faster or slower tape would move it by 26 %
  for (const by of [-4, -2, 2, 4]) {
    const y = tuneVoice([x], SR, [{ a: 0, b: 1, midi: 52, by, flat: 0 }])[0];
    assert.ok(Math.abs(middle(y, 0.2, 0.8).mid - 52 - by) < 0.12, `${by}: ${middle(y, 0.2, 0.8).mid}`);
    assert.ok(Math.abs(formant(y, 20000, 28000) - was) <= was * 0.07, `${by}: ${formant(y, 20000, 28000)} and it was ${was}`);
  }
});

test('the tremble can be taken out, all or half', () => {
  const x = singer([{ midi: 57.3, s: 1.2 }], { vibrato: 0.5 });
  const spread = (flat) => middle(tuneVoice([x], SR, [{ a: 0, b: 1.2, midi: 57.3, by: -0.3, flat }])[0], 0.2, 1).spread;
  const [all, half, none] = [spread(1), spread(0.5), spread(0)];
  assert.ok(none > 0.8 && half < none * 0.7 && all < none * 0.35, `${none} ${half} ${all}`);
});

test('nothing asked, nothing changed; silence and noise pass through', () => {
  const x = singer([{ midi: 57, s: 0.5 }]);
  assert.deepEqual(tuneVoice([x], SR, [{ a: 0, b: 0.5, midi: 57, by: 0, flat: 0 }])[0], x);
  let seed = 3;
  const noise = Float32Array.from({ length: SR }, () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 0.4; });
  const y = tuneVoice([noise], SR, [{ a: 0, b: 1, midi: 60, by: 3, flat: 1 }])[0];
  assert.ok(y.every((v) => Number.isFinite(v) && Math.abs(v) < 1));
});

test('a vowel whose second harmonic is the loudest is not read an octave up', () => {
  const x = new Float32Array(SR);
  for (let i = 0; i < SR; i++) { const w = (2 * Math.PI * 261.6 * i) / SR; x[i] = 0.12 * Math.sin(w) + 0.5 * Math.sin(2 * w + 1) + 0.1 * Math.sin(3 * w); }
  assert.ok(Math.abs(middle(x, 0.2, 0.8).mid - 60) < 0.1, String(middle(x, 0.2, 0.8).mid));
});
