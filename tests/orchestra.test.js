import assert from 'node:assert/strict';
import test from 'node:test';
import { isOrchestra, orchestrate, ORCHESTRA_STYLES, patternChords, removeOrchestra } from '../js/orchestra.js';
import { playForReal } from '../js/realband.js';
import { normalizeProject } from '../js/project.js';
import { createFromTemplate, TEMPLATES } from '../js/templates.js';
import { inScale } from '../js/theory.js';
import { degreeChord } from '../js/chords.js';
import { libraryEntry } from '../js/library/bank.js';

const degreeRoot = (p, d) => degreeChord(p.key, p.mode, d).root;

test('the orchestra follows the chords, stays in range and leaves the song alone', () => {
  for (const id of ['altpop', 'synthwave', 'reggaeton']) for (const style of Object.keys(ORCHESTRA_STYLES)) {
    const p = createFromTemplate(id);
    const before = structuredClone(p);
    const r = orchestrate(p, { style, patterns: Object.keys(p.patterns), seed: 5 });
    assert.ok(r.tracks.length >= 4, `${id}/${style}`);
    for (const t of p.tracks.filter(isOrchestra)) {
      assert.ok(p.clips.some((c) => c.track === t.id), `${t.name} has a clip`);
      if (t.type === 'drum') continue;
      const { lo, hi } = libraryEntry(t.synth.lib);
      for (const x of Object.values(p.patterns)) for (const n of x.notes[t.id] ?? []) {
        assert.ok(n.pitch >= lo && n.pitch <= hi, `${id}/${style}/${t.name}: ${n.pitch}`);
        assert.ok(n.length > 0 && n.velocity > 0 && n.velocity <= 1);
      }
    }
    assert.deepEqual(normalizeProject(structuredClone(p)), p, `${id}/${style}: nothing is missing in the new tracks`);
    orchestrate(p, { style: 'misterio', patterns: Object.keys(p.patterns), seed: 6 });
    removeOrchestra(p);
    assert.deepEqual(p, before);
  }
});

test('chords are read from the bass and the harmony', () => {
  const p = createFromTemplate('camara');
  const coro = Object.values(p.patterns).find((x) => x.label === 'Coro');
  assert.deepEqual(patternChords(p, coro).map((c) => [c.root, c.quality]), [[5, 'maj'], [0, 'maj'], [2, 'min'], [9, 'min']]);
  // Against what the templates were written with: the chord on each degree of the key.
  const expected = { synthwave: 0, altpop: 0, epica: 0, directo: 0, cinehibrido: 0 };
  for (const id of Object.keys(expected)) {
    const song = createFromTemplate(id);
    const def = TEMPLATES.find((t) => t.id === id).patterns.Coro;
    const roots = def.prog.map((d) => degreeRoot(song, d));
    expected[id] = patternChords(song, Object.values(song.patterns).find((x) => x.label === 'Coro')).filter((c, i) => c.root === roots[i % roots.length]).length;
    assert.ok(expected[id] >= roots.length - 1, `${id}: ${expected[id]} of ${roots.length}`);
  }
  for (const c of patternChords(p, coro)) assert.ok(inScale(c.root, p.key, p.mode));
});

test('swapping to recorded players keeps the notes and leaves valid tracks', () => {
  for (const { id } of TEMPLATES) {
    const p = createFromTemplate(id);
    const music = JSON.stringify([p.patterns, p.clips, p.tracks.map((t) => t.mixer)]);
    playForReal(p);
    assert.equal(JSON.stringify([p.patterns, p.clips, p.tracks.map((t) => t.mixer)]), music, id);
    assert.deepEqual(normalizeProject(structuredClone(p)), p, id);
  }
});
