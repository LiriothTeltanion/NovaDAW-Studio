import { test } from 'node:test';
import assert from 'node:assert/strict';
import { legacySettings } from '../js/profile.js';

test('a previous recording profile keeps compatible settings without activating any devices', () => {
  const safe = {
    countIn: 2, latencyMs: 35, inputChannel: 'LR', exportBits: 16, kbdOctave: -2,
    seed: 9, idea: 'fixture', parts: { drums: true, bass: false, arp: true, pad: false, voice: true },
  };
  const old = Object.freeze({ ...safe, snap: true, view: 'record', midi: { on: true }, monitor: true });
  const migrated = legacySettings(old);
  assert.deepEqual(migrated, safe);
  assert.notEqual(migrated.parts, old.parts);
});

test('damaged preferences keep the new editor defaults', () => {
  assert.deepEqual(legacySettings(null), {});
  assert.deepEqual(legacySettings({
    countIn: 8, latencyMs: -3, inputChannel: 'invalid', exportBits: 12, kbdOctave: 8,
    seed: '1', idea: {}, parts: { drums: false }, snap: 'wrong',
  }), {});
});
