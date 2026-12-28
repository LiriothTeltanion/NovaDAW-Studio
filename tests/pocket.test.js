// Swing and place of each track: what moves, what stays, and that the file says the same as the speakers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrangedNotes } from '../js/midifile.js';
import { applyFeel, EARLY, FEELS, LATE, normalizePocket, placeOf, pocketShift, setPocket } from '../js/pocket.js';
import { createEmptyProject, normalizeProject } from '../js/project.js';
import { stepSeconds } from '../js/util.js';

const song = () => {
  const p = normalizeProject(createEmptyProject());
  p.swing = 0.1;
  return p;
};

test('a track without a pocket stays exactly where it was', () => {
  const p = song();
  for (const t of p.tracks) for (const step of [0, 1, 2, 3]) assert.equal(pocketShift(p, t, step), 0);
  assert.equal(placeOf(p, p.tracks[0], 1), 0.1);
  assert.equal(placeOf(p, p.tracks[0], 2), 0);
});

test('own swing moves only the odd steps, and being late moves them all', () => {
  const p = song();
  const t = p.tracks[0];
  const sps = stepSeconds(p.bpm);
  setPocket(t, { swing: 0.3 });
  assert.equal(pocketShift(p, t, 0), 0);
  assert.ok(Math.abs(pocketShift(p, t, 1) - 0.2 * sps) < 1e-9);
  setPocket(t, { late: 0.01 });
  assert.ok(Math.abs(pocketShift(p, t, 0) - 0.01) < 1e-9);
  assert.ok(Math.abs(placeOf(p, t, 1) - 0.3 - 0.01 / sps) < 1e-9);
  setPocket(t, { swing: 0, late: 0 });
  assert.ok(Math.abs(pocketShift(p, t, 1) + 0.1 * sps) < 1e-9, 'straight against a song that swings');
  setPocket(t, { swing: null });
  assert.equal(t.pocket, undefined);
});

test('it is kept with the song, inside its limits, and the garbage is dropped', () => {
  const p = song();
  p.tracks[0].pocket = { swing: 9, late: -1 };
  p.tracks[1].pocket = { swing: 'x', late: NaN };
  const q = normalizeProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(q.tracks[0].pocket, { swing: 0.5, late: -EARLY });
  assert.equal(q.tracks[1].pocket, undefined);
  assert.equal(normalizePocket({ late: 1 }).late, LATE);
});

test('the notes written to a file land where they sound', () => {
  const p = song();
  const t = p.tracks.find((x) => x.type === 'drum');
  const id = Object.keys(p.patterns)[0];
  p.patterns[id].drums[t.id] = Array.from({ length: p.patterns[id].bars * 16 }, () => 0.8);
  p.clips = [{ id: 'c', track: t.id, pattern: id, start: 0, length: 4, offset: 0 }];
  setPocket(t, { swing: 0.25, late: 0.01 });
  const late = 0.01 / stepSeconds(p.bpm);
  assert.deepEqual(arrangedNotes(p, t).slice(0, 2).map((n) => Math.round((n.step - late) * 100) / 100), [0, 1.25]);
});

test('every ready feel says something, and leaves the kick on the beat', () => {
  for (const [id] of FEELS) {
    const p = song();
    assert.ok(applyFeel(p, id) > 0, id);
    assert.equal(p.tracks.find((t) => t.kind === 'kick').pocket?.late ?? 0, 0);
  }
});
