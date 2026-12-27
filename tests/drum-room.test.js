import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { applyKitStyle, captureKit, applyOwnKit, KIT_STYLES, micField, micMean, movableMics, moveMic, moveSide, putKit, roomKind, roomRecorded, sideMean, styleSettings } from '../js/drumkit.js';
import { libraryEntries, libraryEntry } from '../js/library/bank.js';
import { LIBRARY_DRUM_GAIN } from '../js/library/levels.js';
import { ROOM_TAIL, roomOf } from '../js/library/room.js';
import { createEmptyProject, makeTrack, MIC_MORE_SPEC, normalizeProject } from '../js/project.js';
import { playForReal } from '../js/realband.js';

const RATE = 48000;
const power = (x, from = 0, to = x.length) => x.slice(from, to).reduce((s, v) => s + v * v, 0);
const drum = (kind, params = {}) => { const t = makeTrack({ id: `${kind}1`, kind }); Object.assign(t.drumParams, params); return t; };

test('the simulated room answers late, on both sides, and fades', () => {
  const hit = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i * 0.12) * Math.exp(-i / 500));
  const [l, r] = roomOf(hit, RATE);
  assert.equal(l.length, hit.length + Math.round(ROOM_TAIL * RATE));
  assert.deepEqual(roomOf(hit, RATE)[0], l, 'always the same');
  assert.equal(power(l, 0, 380), 0, 'nothing arrives before sound can cross the room');
  assert.ok(Math.abs(10 * Math.log10(power(l) / power(r))) < 0.1);
  const both = l.reduce((s, v, i) => s + v * r[i], 0) / Math.sqrt(power(l) * power(r));
  assert.ok(Math.abs(both) < 0.7, `the two sides are different: ${both}`);
  assert.ok(power(l, 24000, 28800) < power(l, 480, 5280) / 1e4);
  assert.ok([...l, ...r].every(Number.isFinite));
  assert.deepEqual([...roomOf(new Float32Array(9), RATE)[1]].filter(Boolean), []);
});

test('songs made before keep exactly their settings', () => {
  const p = createEmptyProject();
  p.tracks = [drum('snare', { kit: 'bateria-oxido', cerca: 1, aire: 0.75, sala: 0.35 })];
  const d = normalizeProject(JSON.parse(JSON.stringify(p))).tracks[0].drumParams;
  for (const k of Object.keys(MIC_MORE_SPEC)) assert.ok(!(k in d), k);
  Object.assign(p.tracks[0].drumParams, { simulada: 9, cercaLado: -0.4, aireLado: 0, salaLado: 'x' });
  const e = normalizeProject(JSON.parse(JSON.stringify(p))).tracks[0].drumParams;
  assert.deepEqual([e.simulada, e.cercaLado, 'aireLado' in e, 'salaLado' in e], [1.5, -0.4, false, false]);
});

test('what is said to have a recorded room really has one', () => {
  for (const kit of libraryEntries().filter((x) => x.kind === 'drum')) {
    const { zones } = JSON.parse(readFileSync(new URL(`../library/${kit.id}/index.json`, import.meta.url)));
    for (const piece of Object.keys(kit.pieces)) assert.equal(roomRecorded(kit.id, piece), zones.some((z) => z.p === piece && z.m === 'sala'), `${kit.id}/${piece}`);
  }
});

test('a simulated room never passes for a recorded one', () => {
  const real = drum('snare', { kit: 'bateria-estudio', cerca: 1, aire: 0.75, sala: 0.4 });
  const made = drum('hat', { kit: 'bateria-oxido', cerca: 1, aire: 0.75, sala: 0.35 });
  const latin = drum('perc', { kit: 'percusion-latina' });
  assert.deepEqual([micField(real, 'sala'), micField(made, 'sala')], ['sala', 'simulada']);
  assert.deepEqual([roomKind([real]), roomKind([made, latin]), roomKind([real, made]), roomKind([drum('kick')])], ['sala', 'simulada', 'mixta', null]);
  assert.deepEqual(movableMics(latin), ['aire', 'sala']);
  assert.equal(micMean([made], 'sala'), 0, 'an old song keeps it off');
  moveMic([made], 'sala', 0.6);
  assert.deepEqual([made.drumParams.simulada, made.drumParams.sala], [0.6, 0.35]);
  putKit(made.drumParams, 'hat', 'bateria-estudio', 'hat');
  assert.ok(!('simulada' in made.drumParams));
});

test('microphones go sideways together, and the middle leaves no trace', () => {
  const list = [drum('snare', { kit: 'bateria-estudio', cercaLado: 0.2 }), drum('hat', { kit: 'bateria-estudio' }), drum('kick')];
  moveSide(list, 'cerca', 0.5);
  assert.ok(Math.abs(sideMean(list, 'cerca') - 0.5) < 1e-9);
  assert.deepEqual(list.map((t) => t.drumParams.cercaLado), [0.6, 0.4, undefined]);
  moveSide(list.slice(1), 'cerca', 0);
  assert.ok(!('cercaLado' in list[1].drumParams));
});

test('styles dress the claps with recorded ones and give a room to what has none', () => {
  const by = (id, kind) => styleSettings(KIT_STYLES.find((s) => s.id === id), kind).drum;
  assert.deepEqual([by('natural', 'clap').kit, by('jazz', 'clap').piece, by('trap', 'clap').kit, by('techno', 'clap').kit], ['palmadas', 'chasquido', null, null]);
  assert.ok(by('arena', 'snare').simulada > 0 && by('latina', 'perc').simulada > 0 && by('jazz', 'kick').simulada > 0);
  assert.ok(!('simulada' in by('natural', 'snare')) && !('simulada' in by('seca', 'clap')));
  const p = createEmptyProject();
  p.tracks = [drum('snare', { cercaLado: 0.4 }), drum('clap')];
  applyKitStyle(p, 'arena');
  assert.ok(!('cercaLado' in p.tracks[0].drumParams));
  p.tracks[0].drumParams.aireLado = -0.3;
  const kept = captureKit(p, 'x');
  applyKitStyle(p, 'natural');
  applyOwnKit(p, kept);
  assert.deepEqual([p.tracks[0].drumParams.aireLado, p.tracks[0].drumParams.simulada], [-0.3, 0.7]);
});

test('the recorded claps are complete and reach the real band', () => {
  const kit = libraryEntry('palmadas');
  const { zones } = JSON.parse(readFileSync(new URL('../library/palmadas/index.json', import.meta.url)));
  for (const [id, x] of Object.entries(kit.pieces)) {
    assert.equal(x.kind, 'clap');
    assert.ok(LIBRARY_DRUM_GAIN.palmadas[id] > 0, id);
    assert.ok(zones.filter((z) => z.p === id).length >= 4, id);
  }
  for (const z of zones) assert.ok(existsSync(new URL(`../library/palmadas/${z.f}`, import.meta.url)), z.f);
  const p = createEmptyProject();
  p.tracks = [drum('clap')];
  playForReal(p);
  assert.equal(p.tracks[0].drumParams.kit, 'palmadas');
});
