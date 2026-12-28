// Groups, ducking sources, drawn equalizer, full compressor and reference matching.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyProject, normalizeProject, referencedTakes } from '../js/project.js';
import * as groups from '../js/groups.js';
import { clipLevel, duckedByHit, duckHeld, noteLevels } from '../js/duck.js';
import { autoMakeup, compCurve, eqActive, eqResponse, eqValues, fullFromQuick } from '../js/eq.js';
import { matchGains, normalizeReference, referenceAt } from '../js/reference.js';

const track = (p, id) => p.tracks.find((t) => t.id === id);
const close = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
const withGroup = (...ids) => { const p = createEmptyProject(); const g = groups.addGroup(p, { name: 'Batería', tracks: ids }); return [p, g]; };

test('a song saved before groups opens with the old mixing values', () => {
  const old = JSON.parse(JSON.stringify(createEmptyProject()));
  delete old.groups; delete old.reference;
  for (const t of old.tracks) { delete t.group; delete t.mixer.duckFrom; t.fx = { filterType: 'off', comp: 0.4 }; }
  old.master = { compThreshold: -20 };
  const p = normalizeProject(old);
  assert.deepEqual(p.groups, []);
  assert.equal(p.reference, null);
  const { fx, group, mixer } = p.tracks[0];
  assert.deepEqual([group, mixer.duckFrom, fx.comp, fx.compMode, fx.lowFreq, fx.midFreq, fx.midQ, fx.highFreq, fx.bell], [null, null, 0.4, 'quick', 120, 1200, 0.8, 6000, 0]);
  assert.deepEqual([p.master.midFreq, p.master.highFreq, p.master.compKnee, p.master.compAttack, p.master.compRelease, p.master.compMakeup, p.master.compThreshold], [1000, 7000, 8, 0.004, 0.2, 0, -20]);
});

test('groups survive saving and broken references are repaired', () => {
  const [p, g] = withGroup('kick', 'snare');
  g.mixer.duckFrom = 'hat';
  track(p, 'snare').mixer.duckFrom = 'kick';
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(p))), p);
  const raw = JSON.parse(JSON.stringify(p));
  raw.tracks[0].group = 'nope';
  raw.tracks[1].mixer.duckFrom = raw.tracks[1].id;
  raw.groups.push({ id: 'kick' }, { id: g.id }, null, { id: 'ok', color: 'red', mixer: { volume: 99 } });
  const fixed = normalizeProject(raw);
  assert.equal(fixed.tracks[0].group, null);
  assert.equal(fixed.tracks[1].mixer.duckFrom, null);
  assert.deepEqual(fixed.groups.map((x) => x.id), [g.id, 'ok']);
  assert.equal(fixed.groups[1].mixer.volume, 1.2);
});

test('mute and solo: mutes win, a solo opens its track or its whole group', () => {
  const [p, g] = withGroup('kick', 'snare');
  const heard = () => p.tracks.filter((t) => groups.audible(p, t)).map((t) => t.id);
  const all = p.tracks.length;
  assert.equal(heard().length, all);
  g.mixer.mute = true;
  assert.equal(heard().length, all - 2);
  track(p, 'kick').mixer.solo = true;
  assert.deepEqual(heard(), []);
  g.mixer.mute = false;
  assert.deepEqual(heard(), ['kick']);
  track(p, 'kick').mixer.solo = false;
  g.mixer.solo = true;
  assert.deepEqual(heard(), ['kick', 'snare']);
  track(p, 'snare').mixer.mute = true;
  assert.deepEqual(heard(), ['kick']);
  track(p, 'hat').mixer.solo = true;
  assert.deepEqual(heard(), ['kick', 'hat']);
  groups.removeGroup(p, g.id);
  assert.ok(p.tracks.every((t) => t.group === null));
  const empty = groups.addGroup(p);
  track(p, 'hat').mixer.solo = false;
  empty.mixer.solo = true;
  assert.equal(heard().length, all - 1); // a solo on a group without tracks silences nobody
});

test('the tracks of a group render together; a group that reacts to the sum is one stem', () => {
  const [p, g] = withGroup('kick', 'hat');
  const units = groups.renderUnits(p, p.tracks);
  assert.deepEqual(units[0].tracks.map((t) => t.id), ['kick', 'hat']);
  assert.equal(units.length, p.tracks.length - 1);
  g.fx.lowCut = 80;
  assert.equal(groups.stemUnits(p, p.tracks).length, p.tracks.length);
  g.fx.comp = 0.3;
  const stems = groups.stemUnits(p, p.tracks);
  assert.equal(stems.length, p.tracks.length - 1);
  assert.deepEqual([stems[0].track.name, stems[0].ids], ['Batería', ['kick', 'hat']]);
});

test('at most eight groups; suggestions only name loose tracks', () => {
  const p = createEmptyProject();
  const drums = groups.suggestedGroups(p).find((f) => f.id === 'drums');
  assert.ok(drums.tracks.includes('kick'));
  groups.addGroup(p, drums);
  assert.ok(!groups.suggestedGroups(p).some((f) => f.id === 'drums'));
  for (let i = 0; i < 9; i++) groups.addGroup(p);
  assert.equal(p.groups.length, groups.MAX_GROUPS);
  assert.equal(groups.addGroup(p), null);
});

test('the kick ducks by default and any other track when it is named', () => {
  const p = createEmptyProject();
  const [bass, pad] = [track(p, 'bass'), track(p, 'pad')];
  bass.mixer.duck = pad.mixer.duck = 0.5;
  pad.mixer.duckFrom = 'snare';
  const ids = (id) => duckedByHit(p, track(p, id)).map((x) => x.id);
  assert.deepEqual([ids('kick'), ids('snare'), ids('hat')], [['bass'], ['pad'], []]);
  track(p, 'kick').mixer.mute = true;
  assert.deepEqual(ids('kick'), []);
  groups.forgetTrack(p, 'snare');
  assert.equal(pad.mixer.duckFrom, null);
});

test('a melody holds the others down while it sounds, without gaps between tied notes', () => {
  assert.deepEqual(noteLevels([{ step: 0, length: 4, velocity: 0.8 }], 1), [[0, 1]]);
  assert.deepEqual(noteLevels([{ step: 0, length: 1.5, velocity: 0.5 }], 1), [[0, 0.7], [0.5, 0]]);
  assert.deepEqual(noteLevels([{ step: 0, length: 1, velocity: 0.8 }, { step: 1, length: 1, velocity: 0.8 }], 1), [[0, 1]]);
  assert.deepEqual(noteLevels([], 3), [[0, 0]]);
  const p = createEmptyProject();
  Object.assign(track(p, 'pad').mixer, { duck: 0.5, duckFrom: 'arp' });
  const lead = track(p, 'arp');
  const calls = [];
  const graph = { duckTo: (...a) => calls.push(a) };
  const pattern = { notes: { arp: [{ step: 0, length: 1.5, velocity: 1 }] } };
  duckHeld(graph, { project: p, mode: 'pattern', step: 1, time: 10, sps: 0.1, spans: [{ track: lead, pattern, local: 1 }], only: null });
  assert.deepEqual(calls, [['pad', 0.5, 10], ['pad', 0, 10.05]]);
  calls.length = 0;
  duckHeld(graph, { project: p, mode: 'pattern', step: 1, time: 10, sps: 0.1, spans: [], only: new Set(['bass']) });
  assert.equal(calls.length, 0);
});

test('recorded audio ducks by its level, following trim, nudge and direction', () => {
  const data = new Float32Array(48000).map((_, i) => (i < 24000 ? 0.4 : 0));
  const buffer = { sampleRate: 48000, length: 48000, getChannelData: () => data };
  const clip = { pitch: 0, fine: 0, nudgeMs: 0, trimMs: 0, gain: 1, reverse: false };
  assert.deepEqual([clipLevel(clip, buffer, 0, 0.2), clipLevel(clip, buffer, 0.6, 0.8), clipLevel(clip, buffer, 2, 3)], [1, 0, 0]);
  assert.equal(clipLevel({ ...clip, trimMs: 500 }, buffer, 0, 0.2), 0);
  assert.equal(clipLevel({ ...clip, reverse: true }, buffer, 0, 0.2), 0);
  assert.equal(clipLevel({ ...clip, nudgeMs: 300 }, buffer, 0, 0.2), 0);
});

test('equalizer curve: bands, 24 dB cuts and a flat start', () => {
  const p = createEmptyProject();
  const t = p.tracks[0];
  const at = (...f) => eqResponse(eqValues(t), f);
  assert.equal(eqActive(eqValues(t)), false);
  assert.deepEqual(at(100, 1000), [0, 0]);
  Object.assign(t.mixer, { low: 6, mid: -4, high: 3 });
  t.fx.midFreq = 900;
  close(at(20)[0], 6, 0.15); close(at(900)[0], -4, 0.3); close(at(20000)[0], 3, 0.3);
  Object.assign(t.mixer, { low: 0, mid: 0, high: 0 });
  t.fx.lowCut = 200;
  close(at(200)[0], -3.01, 0.05); close(at(50)[0], -48.2, 0.5);
});

test('compressor curve: ratio above the threshold, hidden make-up, start from the single knob', () => {
  const hard = compCurve({ threshold: -20, ratio: 4, knee: 0 });
  close(hard(-40), -40); close(hard(0), -15, 0.1);
  close(autoMakeup({ threshold: -20, ratio: 4, knee: 0 }), 9, 0.1);
  close(autoMakeup({ threshold: -20, ratio: 1, knee: 0 }), 0, 0.1);
  const soft = compCurve({ threshold: -20, ratio: 4, knee: 12 });
  assert.ok(soft(-10) > hard(-10) && soft(-10) < -10);
  assert.deepEqual(fullFromQuick(0), {});
  assert.deepEqual([fullFromQuick(0.5).compThreshold, fullFromQuick(0.5).compRatio], [-15, 4.5]);
});

test('reference: matched by lowering the louder one, and never part of the song audio', () => {
  close(matchGains(-14, -8).reference, 0.501, 0.001);
  assert.equal(matchGains(-14, -8).mix, 1);
  close(matchGains(-8, -14).mix, 0.501, 0.001);
  assert.deepEqual(matchGains(-Infinity, -14), { mix: 1, reference: 1 });
  const p = createEmptyProject();
  p.reference = normalizeReference({ take: 'take-ref', name: ' Mi referencia ', seconds: 100, lufs: -9, start: 20 });
  assert.equal(referencedTakes(p).has('take-ref'), false);
  const again = normalizeProject(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(again.reference, { take: 'take-ref', name: 'Mi referencia', seconds: 100, lufs: -9, start: 20 });
  assert.equal(again.pool.some((x) => x.id === 'take-ref'), false);
  assert.equal(normalizeReference({ take: '../x' }), null);
  assert.deepEqual([referenceAt(p.reference, 10), referenceAt(p.reference, 85), referenceAt(p.reference, -30)], [30, 5, 90]);
});

test('soft solo: the others stay in the background, what is muted stays silent', () => {
  const p = createEmptyProject();
  track(p, 'bass').mixer.solo = true;
  track(p, 'pad').mixer.mute = true;
  const at = (id, rest) => groups.heardLevel(p, track(p, id), rest);
  assert.deepEqual([at('bass', 0.16), at('kick', 0.16), at('pad', 0.16), at('kick')], [1, 0.16, 0, 0]);
});
