import assert from 'node:assert/strict';
import test from 'node:test';
import { DRESS } from '../js/style-dress.js';
import { drummerById } from '../js/drummer.js';
import { kitStyle } from '../js/drumkit.js';
import { grooveById } from '../js/grooves.js';
import { presetOf } from '../js/genres.js';
import { normalizeProject, drumTracks } from '../js/project.js';
import { buildStyle, STYLES } from '../js/styles.js';

test('everything a style wears exists', () => {
  const subs = new Set(STYLES.map((s) => s.subId).filter(Boolean));
  for (const [id, d] of Object.entries(DRESS)) {
    assert.ok(subs.has(id), `style ${id}`);
    if (d.drummer) assert.ok(drummerById(d.drummer), `${id}: drummer ${d.drummer}`);
    if (d.main) assert.ok(grooveById(d.main), `${id}: groove ${d.main}`);
    if (d.kit) assert.ok(kitStyle(d.kit), `${id}: kit ${d.kit}`);
    for (const x of [...Object.values(d.sounds), d.wall].filter(Boolean)) assert.ok(presetOf(x), `${id}: sound ${x}`);
  }
});

test('every style opens whole, with its sounds, and survives saving', () => {
  for (const s of STYLES) {
    const p = buildStyle(s);
    const q = normalizeProject(JSON.parse(JSON.stringify(p)));
    assert.equal(q.clips.length, p.clips.length, s.id);
    assert.equal(q.tracks.length, p.tracks.length, s.id);
    const names = p.tracks.map((t) => t.name);
    assert.equal(new Set(names).size, names.length, `${s.id}: repeated names ${names}`);
    const d = DRESS[s.subId];
    if (!d) continue;
    for (const [role, sound] of Object.entries(d.sounds)) if (sound) assert.equal(p.tracks.find((t) => t.id === role)?.preset, sound, `${s.id}: ${role}`);
    if (d.drummer) assert.ok(drumTracks(p).length > 2 && p.clips.some((c) => drumTracks(p).some((t) => t.id === c.track)), s.id);
  }
});
