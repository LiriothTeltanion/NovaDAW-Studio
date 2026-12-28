// A second voice sings along the scale, in a track of its own, and leaves the first one alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_TRACKS, makeTrack, normalizeProject, trackOf } from '../js/project.js';
import { addSecondVoice, alongScale } from '../js/secondvoice.js';
import { createFromTemplate } from '../js/templates.js';

test('a third follows the scale, not a fixed distance', () => {
  assert.deepEqual([60, 62, 64, 65].map((n) => alongScale(n, 2, 0, 'ionian') - n), [4, 3, 3, 4]);
  assert.equal(alongScale(60, -7, 0, 'ionian'), 48);
});

test('the new track carries the same take on other notes', () => {
  const p = normalizeProject(createFromTemplate('synthwave'));
  Object.assign(p, { key: 0, mode: 'ionian' });
  const mic = p.tracks.find((t) => t.type === 'audio');
  p.clips.push(...normalizeProject({ ...p, clips: [{ id: 'v', track: mic.id, start: 0, length: 32, takes: ['a'], active: 'a' }] }).clips);
  p.pool.push({ id: 'a', name: 'Voz', seconds: 4 });
  const before = structuredClone(p.clips);
  const id = addSecondVoice(p, 'v', 'a', [{ a: 0, b: 1, midi: 60.2, by: -0.2, flat: 0 }, { a: 1, b: 2, midi: 62, by: 0, flat: 0 }], 'third');
  const made = p.clips.at(-1);
  assert.equal(made.track, id);
  assert.deepEqual(made.fix.a.notes.map((n) => n.by), [3.8, 3]);
  assert.deepEqual(p.clips.slice(0, -1), before);
  assert.ok(trackOf(p, id).mixer.volume < mic.mixer.volume);
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(p))), p);
  while (p.tracks.length < MAX_TRACKS) p.tracks.push(makeTrack({ kind: 'keys' }));
  assert.equal(addSecondVoice(p, 'v', 'a', [], 'third'), null);
});
