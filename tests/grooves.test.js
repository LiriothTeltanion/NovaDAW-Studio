import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGroove, GROOVE_FAMILIES, GROOVES, writeGroove } from '../js/grooves.js';
import { drumTracks, MAX_TRACKS, makeTrack, normalizeProject } from '../js/project.js';
import { readDetail } from '../js/stepdetail.js';
import { KINDS } from '../js/tracks.js';
import { createFromTemplate } from '../js/templates.js';

const count = (b) => Object.values(b.lanes).reduce((n, l) => n + l.length, 0);
const loud = (b) => Object.values(b.lanes).flat().reduce((n, h) => n + h.v, 0) / count(b);

test('the library is large, varied and well written', () => {
  assert.ok(GROOVES.length >= 24);
  assert.equal(new Set(GROOVES.map((x) => x.id)).size, GROOVES.length);
  assert.ok(GROOVE_FAMILIES.length >= 8);
  for (const x of GROOVES) {
    const size = x.ternary ? 24 : 32;
    for (const part of [x.lanes, x.more, x.busy, x.ghosts && { snare: x.ghosts }]) for (const [kind, text] of Object.entries(part ?? {})) {
      assert.equal(KINDS[kind]?.type, 'drum', `${x.id} ${kind}`);
      assert.equal(text.length, size, `${x.id} ${kind}`);
      assert.match(text, /^[Xxog2346.]+$/, `${x.id} ${kind}`);
    }
    assert.ok(x.bpm[0] < x.bpm[1] && x.desc);
  }
  const drawn = GROOVES.map((x) => JSON.stringify(buildGroove(x.id, { ghosts: false }).lanes));
  assert.equal(new Set(drawn).size, GROOVES.length, 'no two grooves are the same');
});

test('intensity is force, complexity is quantity', () => {
  for (const x of GROOVES) {
    const at = (o) => buildGroove(x.id, { ghosts: false, ...o });
    assert.ok(loud(at({ intensity: 1 })) > loud(at({ intensity: 0.1 })) + 0.15, x.id);
    assert.ok(count(at({ complexity: 0 })) <= count(at({ complexity: 0.3 })), x.id);
    assert.ok(count(at({ complexity: 1 })) > count(at({ complexity: 0.3 })), x.id);
    for (const h of Object.values(at({ complexity: 1, intensity: 1, fill: true, bars: 4 }).lanes).flat()) assert.ok(h.v > 0 && h.v <= 1 && h.step >= 0 && h.step < 64 && Math.abs(h.shift) <= 0.5);
  }
});

test('ghost notes only add soft hits', () => {
  const plain = buildGroove('funk', { ghosts: false }).lanes.snare;
  const full = buildGroove('funk', { ghosts: true }).lanes.snare;
  assert.ok(full.length > plain.length);
  for (const h of plain) assert.deepEqual(full.find((x) => x.step === h.step), h);
  for (const h of full.filter((x) => !plain.some((y) => y.step === x.step))) assert.ok(h.v < 0.35);
});

test('a fill changes only the last half bar', () => {
  const a = buildGroove('rock-recto', { bars: 4 }).lanes;
  const b = buildGroove('rock-recto', { bars: 4, fill: true }).lanes;
  const head = (l) => JSON.stringify(Object.fromEntries(Object.entries(l).map(([k, v]) => [k, v.filter((h) => h.step < 56)]).filter(([, v]) => v.length)));
  assert.equal(head(a), head(b));
  assert.ok(b.tom.length && b.tom.every((h) => h.step >= 56));
  assert.ok(b.tom[0].tune > b.tom.at(-1).tune, 'the toms go down');
});

test('ternary grooves land exactly on thirds, also in a song with swing', () => {
  for (const songSwing of [0, 0.15]) for (const h of buildGroove('swing', { songSwing }).lanes.ride) {
    const heard = h.step + h.shift + (h.step % 2 ? songSwing : 0);
    assert.ok(Math.abs(heard * 0.75 - Math.round(heard * 0.75)) < 1e-6, `${h.step} ${h.shift}`);
  }
});

test('writing fills the pattern, adds what is missing and survives saving', () => {
  const p = createFromTemplate('altrock');
  p.tracks = p.tracks.filter((t) => t.kind !== 'cowbell' && t.kind !== 'perc');
  const id = p.currentPattern;
  const { added } = writeGroove(p, id, 'cumbia', { complexity: 0.5 });
  assert.ok(added.length >= 2);
  const q = normalizeProject(JSON.parse(JSON.stringify(p)));
  const bell = q.tracks.find((t) => t.kind === 'cowbell');
  const steps = q.patterns[id].drums[bell.id];
  assert.ok(steps[0] > 0 && steps[(q.patterns[id].bars - 1) * 16] > 0);
  const hat = q.tracks.find((t) => t.kind === 'hat');
  assert.ok(!q.patterns[id].drums[hat.id]?.some(Boolean), 'the old hats are gone');
  assert.ok(q.tracks.findIndex((t) => t.type !== 'drum') >= drumTracks(q).length, 'new drums stay with the drums');
});

test('keeping the rest leaves the drums the groove does not play', () => {
  const p = createFromTemplate('altrock');
  const id = p.currentPattern;
  const crash = p.tracks.find((t) => t.kind === 'crash') ?? (p.tracks.unshift(makeTrack({ kind: 'crash' })), p.tracks[0]);
  p.patterns[id].drums[crash.id] = new Array(128).fill(0).with(5, 0.7);
  writeGroove(p, id, 'bossa', { mode: 'keep' });
  assert.equal(p.patterns[id].drums[crash.id][5], 0.7);
  writeGroove(p, id, 'bossa');
  assert.equal(p.patterns[id].drums[crash.id], undefined);
});

test('micro timing is written as step detail and a full song says what did not fit', () => {
  const p = createFromTemplate('altrock');
  p.swing = 0;
  const id = p.currentPattern;
  writeGroove(p, id, 'swing');
  const ride = p.tracks.find((t) => t.kind === 'ride');
  assert.ok(Math.abs(readDetail(p.patterns[id], ride.id, 7, 'shift') + 1 / 3) < 0.002);
  p.tracks = p.tracks.filter((t) => t.kind !== 'perc');
  while (p.tracks.length < MAX_TRACKS) p.tracks.push(makeTrack({ kind: 'keys' }));
  assert.deepEqual(writeGroove(p, id, 'cumbia').missing.includes('Shaker'), true);
});
