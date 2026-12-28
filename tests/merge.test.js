// Tracks that come from another song: everything of theirs arrives and nothing of ours moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bringTracks, keyGap, offered } from '../js/merge.js';
import { makeMod } from '../js/modulators.js';
import { MAX_TRACKS, makeTrack, normalizeProject, trackOf } from '../js/project.js';
import { createFromTemplate } from '../js/templates.js';

const song = (id) => normalizeProject(createFromTemplate(id));

test('the short way between two keys', () => {
  assert.deepEqual([keyGap(0, 7), keyGap(0, 5), keyGap(11, 0), keyGap(3, 3)], [-5, 5, 1, 0]);
});

test('notes, sound, clips and curves arrive; what was here stays the same', () => {
  const p = song('synthwave');
  const q = song('altpop');
  const lead = offered(q).find((x) => x.track.type === 'synth' && x.clips).track;
  q.curves = [{ target: `${lead.id}.volume`, points: [{ step: 0, value: 0.5, shape: 'line' }] }];
  lead.mods = [makeMod('follow', { source: q.tracks.find((t) => t.kind === 'kick').id, to: [{ param: 'volume', depth: -0.4 }] })];
  const before = JSON.parse(JSON.stringify(p));
  const heard = q.clips.filter((c) => c.track === lead.id).map((c) => [c.start, q.patterns[c.pattern].notes[lead.id]?.map((n) => n.pitch)]);
  const r = bringTracks(p, q, [lead.id]);
  const id = r.tracks[0];
  assert.deepEqual(p.clips.filter((c) => c.track === id).map((c) => [c.start, p.patterns[c.pattern].notes[id]?.map((n) => n.pitch)]), heard);
  assert.deepEqual(trackOf(p, id).synth, lead.synth);
  assert.equal(p.curves.at(-1).target, `${id}.volume`);
  assert.equal(trackOf(p, trackOf(p, id).mods[0].source).kind, 'kick');
  assert.ok(before.tracks.some((t) => t.id === trackOf(p, id).mods[0].source), 'it listens to the kick of this song');
  assert.deepEqual(p.tracks.slice(0, before.tracks.length), before.tracks);
  assert.deepEqual(p.clips.slice(0, before.clips.length), before.clips);
  for (const [k, x] of Object.entries(before.patterns)) for (const t of before.tracks) assert.deepEqual(p.patterns[k].notes[t.id], x.notes[t.id]);
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(p))), p, 'it is a valid song as it is');
});

test('the same song from a friend: their track falls in our own patterns', () => {
  const p = song('synthwave');
  const q = structuredClone(p);
  const many = Object.keys(p.patterns).length;
  bringTracks(p, q, [q.tracks.find((t) => t.kind === 'bass').id]);
  assert.equal(Object.keys(p.patterns).length, many);
  assert.equal(p.tracks.at(-1).name, `${q.tracks.find((t) => t.kind === 'bass').name} 2`);
});

test('it changes key, and a recording follows the tempo', () => {
  const p = song('synthwave');
  const q = song('altpop');
  q.key = (p.key + 3) % 12;
  const bass = q.tracks.find((t) => t.kind === 'bass');
  const mic = makeTrack({ kind: 'mic' });
  q.tracks.push(mic);
  q.clips.push({ id: 'x', track: mic.id, start: 16, length: 32, mute: false, takes: ['a'], active: 'a', warp: null });
  q.pool.push({ id: 'a', name: 'Voz', seconds: 4 });
  const note = Object.values(q.patterns).flatMap((x) => x.notes[bass.id] ?? [])[0].pitch;
  const r = bringTracks(p, q, [bass.id, mic.id], { transpose: true });
  assert.equal(Object.values(p.patterns).flatMap((x) => x.notes[r.tracks[0]] ?? [])[0].pitch, note - 3);
  assert.deepEqual(p.clips.at(-1).warp, { bpm: q.bpm, follow: true, semis: -3, cents: 0 });
  assert.ok(p.pool.some((x) => x.id === 'a'));
});

test('it says what did not fit', () => {
  const p = song('synthwave');
  while (p.tracks.length < MAX_TRACKS - 1) p.tracks.push(makeTrack({ kind: 'keys' }));
  const q = song('altpop');
  const r = bringTracks(p, q, q.tracks.slice(0, 3).map((t) => t.id));
  assert.equal(r.tracks.length, 1);
  assert.equal(r.left, 2);
});
