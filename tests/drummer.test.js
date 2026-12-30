import assert from 'node:assert/strict';
import test from 'node:test';
import { DRUMMERS, DRUMMER_FAMILIES, drumSong, formOf, partOf, PARTS } from '../js/drummer.js';
import { KIT_FAMILIES, KIT_STYLES, kitStyle } from '../js/drumkit.js';
import { grooveById } from '../js/grooves.js';
import { createEmptyProject, drumTracks, normalizeProject, PATTERN_IDS } from '../js/project.js';
import { createFromTemplate, TEMPLATES } from '../js/templates.js';

const drums = (p) => new Set(drumTracks(p).map((t) => t.id));

test('every drummer has a kit and a groove for each part', () => {
  assert.ok(DRUMMERS.length >= 28 && DRUMMER_FAMILIES.length >= 7);
  assert.equal(new Set(DRUMMERS.map((d) => d.id)).size, DRUMMERS.length);
  for (const d of DRUMMERS) {
    assert.ok(kitStyle(d.kit), `${d.id}: kit ${d.kit}`);
    for (const k of Object.keys(PARTS)) assert.ok(grooveById(d.grooves[k]), `${d.id}: ${k} ${d.grooves[k]}`);
  }
});

test('every kit is in a family of the browser', () => {
  const all = Object.values(KIT_FAMILIES).flat();
  assert.deepEqual([...all].sort(), KIT_STYLES.map((s) => s.id).sort());
});

test('an empty song gets a whole form, and playing again replaces instead of piling up', () => {
  for (const d of DRUMMERS) {
    const p = createEmptyProject();
    const r = drumSong(p, d.id);
    assert.equal(r.sections, 10, d.id);
    assert.equal(r.missing.length, 0, `${d.id}: ${r.missing}`);
    assert.equal(p.sections.length, 10);
    const before = [Object.keys(p.patterns).length, p.clips.length, p.tracks.length];
    drumSong(p, d.id);
    assert.deepEqual([Object.keys(p.patterns).length, p.clips.length, p.tracks.length], before, d.id);
    const q = normalizeProject(JSON.parse(JSON.stringify(p)));
    assert.equal(q.clips.length, p.clips.length, `${d.id}: it survives saving`);
  }
});

test('the rest of the song stays as it was', () => {
  for (const { id } of TEMPLATES.slice(0, 12)) {
    const p = createFromTemplate(id);
    const mine = drums(p);
    const rest = (x) => JSON.stringify([x.clips.filter((c) => !drums(x).has(c.track)), x.sections, x.tracks.filter((t) => t.type !== 'drum')]);
    const before = rest(p);
    const r = drumSong(p, 'invierno');
    assert.equal(rest(p), before, id);
    assert.ok(r.sections > 0 && [...mine].every((t) => drums(p).has(t)), id);
    // Two clips of a track never cover the same step.
    for (const t of drums(p)) {
      const own = p.clips.filter((c) => c.track === t).sort((a, b) => a.start - b.start);
      own.forEach((c, i) => assert.ok(!i || own[i - 1].start + own[i - 1].length <= c.start, `${id}: overlap`));
    }
  }
});

test('the user can change a section, leave it empty, and a full song says so', () => {
  const p = createEmptyProject();
  drumSong(p, 'radio');
  const [a, b] = p.sections;
  drumSong(p, 'radio', { own: { [a.id]: 'none', [b.id]: 'blast-helado' } });
  const at = (step) => p.clips.filter((c) => c.start <= step && c.start + c.length > step);
  assert.equal(at(a.start).length, 0);
  assert.ok(at(b.start).length > 0);
  const full = createEmptyProject();
  for (const id of PATTERN_IDS) full.patterns[id] ??= structuredClone(Object.values(full.patterns)[0]);
  assert.equal(drumSong(full, 'radio').full, true);
});

test('names of sections are understood in both languages', () => {
  assert.deepEqual(['Intro', 'Verso 2', 'Precoro', 'Pre-Chorus', 'Coro final', 'Final Chorus', 'Puente', 'Breakdown', 'Outro', 'Algo', ''].map(partOf),
    ['intro', 'verse', 'pre', 'pre', 'chorus', 'chorus', 'bridge', 'breakdown', 'outro', 'verse', 'verse']);
  assert.equal(formOf(createEmptyProject()).length, 10);
});
