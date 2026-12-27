import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pourStyle } from '../js/pour.js';
import { buildStyle, styleById, STYLES } from '../js/styles.js';
import { normalizeProject, patternSteps } from '../js/project.js';
import { inScale } from '../js/theory.js';

test('every style builds a playable song that survives saving', () => {
  assert.equal(new Set(STYLES.map((s) => s.id)).size, STYLES.length);
  for (const s of STYLES) {
    const p = buildStyle(s, { seed: 5 });
    const again = normalizeProject(structuredClone(p));
    assert.ok(p.clips.length > 4 && p.sections.length > 2, s.id);
    assert.equal(again.clips.length, p.clips.length, s.id);
    assert.equal(again.tracks.length, p.tracks.length, s.id);
  }
});

test('pouring one part leaves the others alone and stays in key', () => {
  const p = buildStyle(styleById('tpl:synthwave'));
  p.currentPattern = Object.keys(p.patterns).find((k) => p.patterns[k].label === 'Coro');
  const pattern = p.patterns[p.currentPattern];
  const before = structuredClone(pattern);
  const r = pourStyle(p, { style: styleById('var:latin/reggaeton'), seed: 9, parts: ['drums'], moment: 'Coro' });
  assert.ok(r.tracks.length >= 3);
  assert.deepEqual(pattern.notes, before.notes);
  assert.notDeepEqual(pattern.drums, before.drums);
  pourStyle(p, { style: styleById('var:metal/doom'), seed: 2, parts: ['bass'], moment: 'Verso' });
  const bass = p.tracks.find((t) => t.kind === 'bass');
  const notes = pattern.notes[bass.id];
  assert.ok(notes.length > 0);
  for (const n of notes) assert.ok(inScale(n.pitch, p.key, p.mode) && n.step + n.length <= patternSteps(pattern));
});

test('pouring fills patterns longer than the style and replaces the previous try', () => {
  const p = buildStyle(styleById('tpl:trap'));
  const pattern = p.patterns[p.currentPattern];
  pattern.bars = 8;
  const options = { style: styleById('var:latin/reggaeton'), seed: 4, moment: 'Coro' };
  pourStyle(p, options);
  const first = structuredClone(pattern);
  const tracks = p.tracks.length;
  pourStyle(p, options);
  assert.deepEqual(pattern, first);
  assert.equal(p.tracks.length, tracks);
  const kick = p.tracks.find((t) => t.kind === 'kick');
  assert.ok(pattern.drums[kick.id].slice(64, 128).some(Boolean));
});
