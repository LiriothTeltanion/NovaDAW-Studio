import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEdit, CARD_GROUPS, CARDS, EDITS, wishOf } from '../js/atlas/cards.js';
import { exampleOf, useInstrument, useRhythm, useScale } from '../js/atlas/examples.js';
import { INSTRUMENTS } from '../js/atlas/instruments.js';
import { LAND, project as onMap } from '../js/atlas/land.js';
import { METHODS } from '../js/atlas/methods.js';
import { PLACES } from '../js/atlas/places.js';
import { RHYTHMS } from '../js/atlas/rhythms.js';
import { SCALES } from '../js/atlas/scales.js';
import { STYLES } from '../js/atlas/styles.js';
import { compose, usableMethods } from '../js/composer.js';
import { flatten } from '../js/composer/measure.js';
import { ACTIONS } from '../js/actions.js';
import { cloneProject, createEmptyProject } from '../js/project.js';

test('every card of the atlas has something to hear, short and never silent', () => {
  for (const [kind, list] of [['style', STYLES], ['instrument', INSTRUMENTS], ['scale', SCALES], ['rhythm', RHYTHMS], ['method', METHODS.filter((m) => m.hook)]]) for (const x of list) {
    const e = exampleOf(kind, x);
    const at = `${kind} ${x.id}`;
    const length = ((e.range.end - e.range.start) * 15) / e.project.bpm;
    assert.ok(length > 1.5 && length < 34, `${at}: ${length.toFixed(1)} s`);
    const { notes, hits } = flatten(e.project);
    assert.ok([...notes, ...hits].some((n) => n.at >= e.range.start && n.at < e.range.end), `${at} is silent`);
  }
});

test('an instrument example lets that instrument be heard', () => {
  for (const x of INSTRUMENTS.filter((i) => !i.sound.startsWith('d:'))) {
    const { project: p } = exampleOf('instrument', x);
    assert.ok(p.tracks.some((t) => t.name.startsWith(x.name.slice(0, 20))), x.id);
  }
});

test('a scale example climbs through its own notes', () => {
  const saba = SCALES.find((s) => s.id === 'saba');
  const { project: p } = exampleOf('scale', saba);
  const t = p.tracks[0];
  assert.ok(t.tuning);
  const line = p.patterns.A.notes[t.id].slice(0, saba.cents.length + 1);
  for (let i = 1; i < line.length; i++) assert.ok(line[i].pitch > line[i - 1].pitch);
  assert.equal(line.at(-1).pitch - line[0].pitch, 12);
});

test('using a card only adds to the song', () => {
  const p = compose({ style: 'fado', seed: 6 }).project;
  const before = cloneProject(p);
  const id = useInstrument(p, INSTRUMENTS.find((x) => x.id === 'ud'));
  assert.equal(p.tracks.at(-1).id, id);
  const added = useRhythm(p, RHYTHMS.find((x) => x.id === 'aksak9') ?? RHYTHMS[4], 0, 64);
  assert.ok(added.clips.length && added.tracks.length);
  assert.deepEqual(p.sections, before.sections);
  for (const t of before.tracks) assert.deepEqual(p.tracks.find((x) => x.id === t.id), t);
  for (const [k, v] of Object.entries(before.patterns)) assert.deepEqual(p.patterns[k], v);
  const one = useScale(p, SCALES.find((s) => s.id === 'rast'), id);
  assert.ok(one.tuned && one.tracks === 1 && p.tracks.find((t) => t.id === id).tuning);
  useScale(p, SCALES.find((s) => s.id === 'mayor'));
  assert.ok(p.tracks.every((t) => !t.tuning));
});

test('creative cards are own, whole and lead somewhere real', () => {
  assert.ok(CARDS.length >= 80);
  assert.equal(new Set(CARDS.map((c) => c.id)).size, CARDS.length);
  assert.equal(new Set(CARDS.map((c) => c.text)).size, CARDS.length);
  const methods = usableMethods();
  for (const c of CARDS) {
    assert.ok(CARD_GROUPS[c.group] && c.text && c.how, c.id);
    if (c.edit) assert.ok(EDITS[c.edit], c.id);
    if (c.wish) assert.ok(wishOf(c, methods), c.id);
    if (c.open) assert.ok(ACTIONS.some((a) => a.id === c.open), c.id);
  }
});

test('the changes of the cards keep the notes inside the pattern and the scale', () => {
  const song = compose({ style: 'pop', seed: 4 });
  const track = song.story.roles.lead;
  for (const id of Object.keys(EDITS)) {
    const p = cloneProject(song.project);
    const pattern = Object.keys(p.patterns).find((k) => (p.patterns[k].notes[track] ?? []).length > 6);
    const was = JSON.stringify(p.patterns[pattern].notes[track]);
    assert.ok(applyEdit(p, id, { track, pattern }) > 0, id);
    const now = p.patterns[pattern].notes[track];
    assert.notEqual(JSON.stringify(now), was, id);
    for (const n of now) assert.ok(n.step >= 0 && n.step + n.length <= p.patterns[pattern].bars * 16 + 1e-6 && n.pitch >= 21 && n.pitch <= 108, `${id} ${JSON.stringify(n)}`);
  }
  assert.equal(applyEdit(createEmptyProject(), 'reves', { track: 'nada', pattern: 'A' }), 0);
});

test('every place falls on the map', () => {
  assert.ok(LAND.length > 10000);
  for (const [id, [, lat, lon]] of Object.entries(PLACES)) { const [x, y] = onMap(lat, lon); assert.ok(x > 0 && x < 1000 && y > 0 && y < 500, id); }
});

test('every instrument of the atlas gets a picture the studio knows, and it survives saving', async () => {
  const { iconFor } = await import('../js/atlas/icons.js');
  const { ART_ICONS } = await import('../js/ui/icons.js');
  const { INSTRUMENTS } = await import('../js/atlas/instruments.js');
  const { compose } = await import('../js/composer.js');
  const { normalizeProject } = await import('../js/project.js');
  assert.deepEqual(INSTRUMENTS.filter((x) => !ART_ICONS.includes(iconFor(x))).map((x) => x.id), []);
  const p = compose({ style: 'griot', seed: 2 }).project;
  assert.deepEqual(normalizeProject(structuredClone(p)).tracks.map((t) => t.icon), p.tracks.map((t) => t.icon));
});
