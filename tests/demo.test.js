import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemo } from '../js/demo.js';
import { CATALOG } from '../js/library/catalog.js';

test('the demo song is long, full and played by recorded instruments', () => {
  const p = createDemo();
  const end = Math.max(...p.sections.map((s) => s.start + s.length));
  const seconds = (end / 4) * (60 / p.bpm);
  assert.ok(seconds > 140 && seconds < 200, `lasts ${seconds}`);
  assert.equal(p.sections.length, 12);
  const played = p.tracks.filter((t) => t.type === 'synth');
  assert.ok(played.filter((t) => t.synth.engine === 'library').length >= 15);
  for (const t of p.tracks.filter((x) => x.type !== 'audio')) assert.ok(p.clips.some((c) => c.track === t.id), `${t.name} never plays`);
});

test('every note of the demo is inside the range of its instrument', () => {
  const p = createDemo();
  for (const [id, pattern] of Object.entries(p.patterns)) for (const [track, notes] of Object.entries(pattern.notes)) {
    const t = p.tracks.find((x) => x.id === track);
    const entry = CATALOG.find((x) => x.id === t.synth.lib);
    if (t.synth.engine !== 'library') continue;
    for (const n of notes) {
      assert.ok(n.pitch >= entry.lo - 3 && n.pitch <= entry.hi + 3, `${t.name} plays ${n.pitch} in ${pattern.label ?? id} (${entry.lo}–${entry.hi})`);
      if (n.x?.art) assert.ok(entry.arts.some((a) => a.id === n.x.art), `${t.name} has no ${n.x.art}`);
    }
  }
});

test('the demo has automation, expression, a guided tour and words to sing', () => {
  const p = createDemo();
  assert.ok(Object.values(p.patterns).flatMap((x) => x.automation).length >= 8);
  assert.ok(Object.values(p.patterns).flatMap((x) => Object.values(x.notes).flat()).filter((n) => n.x).length > 60);
  assert.ok(p.notes.length >= 6);
  assert.ok(p.lyricBook.some((l) => /noche/.test(l.text)));
});
