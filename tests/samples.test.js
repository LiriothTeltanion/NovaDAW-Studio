import assert from 'node:assert/strict';
import test from 'node:test';
import { bpmIn, guessKind, hits, outline, shaped } from '../js/samples.js';
import { LAYOUT_KEYS, layoutOf, portable, readPortable, WORKSPACES } from '../js/workspaces.js';

const RATE = 8000;
/** A click every `gap` seconds that dies away. */
const loop = (n, gap) => Float32Array.from({ length: Math.round(n * gap * RATE) }, (_, i) => { const k = i % Math.round(gap * RATE); return Math.sin(k * 0.7) * Math.exp(-k / 300) * 0.8; });

test('a sample is filed by its name and length', () => {
  assert.equal(guessKind('Kick deep 01', 0.4), 'golpe');
  assert.equal(guessKind('Groove 92 bpm', 6), 'bucle');
  assert.equal(guessKind('vocal chop', 0.8), 'voz');
  assert.equal(guessKind('abc', 2), 'nota');
  assert.equal(bpmIn('Loop_128BPM_Am'), 128);
  assert.equal(bpmIn('take 7'), null);
});

test('the hits of a loop are found where they are', () => {
  const found = hits({ channels: [loop(8, 0.25)], sampleRate: RATE });
  assert.equal(found.length, 8);
  found.forEach((t, i) => assert.ok(Math.abs(t - i * 0.25) < 0.012, `${t}`));
});

test('trimming makes a copy, without clicks and at full level', () => {
  const source = { channels: [loop(4, 0.25)], sampleRate: RATE, name: 'x' };
  const before = source.channels[0].slice();
  const cut = shaped(source, { from: 0.25, to: 0.75, level: true, reverse: true });
  assert.equal(cut.channels[0].length, before.length / 2);
  assert.ok(Math.abs(cut.channels[0][0]) < 1e-6);
  assert.ok(Math.abs(Math.max(...cut.channels[0].map(Math.abs)) - 0.89) < 0.06);
  assert.deepEqual(source.channels[0], before);
  assert.equal(outline(cut.channels, 50).length, 50);
});

test('workspaces only touch the layout, and options travel without what belongs to one machine', () => {
  for (const w of WORKSPACES) for (const k of Object.keys(w.ui)) assert.ok(LAYOUT_KEYS.includes(k), k);
  const ui = { theme: 'aurora', dockTab: 'roll', midi: { on: true }, seenVersion: '1', colors: {}, latencyMs: 12 };
  assert.deepEqual(layoutOf(ui), { dockTab: 'roll' });
  const text = JSON.stringify(portable(ui));
  assert.ok(!/midi|seenVersion|latencyMs/.test(text));
  assert.deepEqual(readPortable(text, { theme: 'noche', colors: {}, dockTab: 1 }), { theme: 'aurora', colors: {} });
  assert.throws(() => readPortable('{"a":1}', {}));
});
