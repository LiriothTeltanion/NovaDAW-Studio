import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { hasExpression, normalizeExpression, readNote, setExpression } from '../js/notedetail.js';
import { createBlankProject, SYNTH_PRESETS } from '../js/genres.js';
import { FAMILIES, neededSamples, putInstrument, zonesFor } from '../js/library/bank.js';
import { CATALOG } from '../js/library/catalog.js';
import { joinPath, readSfz, sfzKey } from '../js/library/sfz.js';
import { editNotes, editSteps, normalizeProject, trackOf } from '../js/project.js';
import { applySound } from '../js/soundlab.js';
import { KIND_IDS } from '../js/tracks.js';

const files = (map) => async (path) => { if (!(path in map)) throw new Error(`missing ${path}`); return map[path]; };

test('note names and paths of SFZ files are read the way their authors write them', () => {
  assert.deepEqual(['c4', 'C#4', 'db4', 'a-1', '60', 'h2'].map(sfzKey), [60, 61, 61, 9, 60, null]);
  assert.equal(joinPath('Programs', '../Samples\\piano', './a b.wav'), 'Samples/piano/a b.wav');
  assert.equal(joinPath('../../../etc/x.wav'), 'etc/x.wav');
});

test('an SFZ with includes, variables, inheritance and names with spaces becomes zones', async () => {
  const { zones, arts } = await readSfz('Programs/main.sfz', files({
    'Programs/main.sfz': '#define $KEY 40\n#define $KEYTOP 45\n<control> default_path=../Samples/ set_cc7=127\n<global> volume=-3 ampeg_release=0.3\n#include "map/part.sfz"\n<region> trigger=release sample=rel.wav key=40\n<region> sample=*sine key=41',
    'Programs/map/part.sfz': '<group> lokey=$KEY hikey=$KEYTOP pitch_keycenter=c3 sw_last=24 sw_label=Largo // note\n<region> sample=open string 1.wav hivel=63 seq_length=2 seq_position=2\n<region> sample=loud.wav lovel=64 loop_mode=loop_continuous loop_start=100 loop_end=900 /* two\nlines */\n<group> key=50 sw_last=25 sw_label=Corto\n<region> sample=s.flac amplitude=50',
  }));
  assert.equal(zones.length, 3);
  assert.deepEqual([zones[0].file, zones[0].lo, zones[0].hi, zones[0].root, zones[0].rr, zones[0].gain], ['Samples/open string 1.wav', 40, 45, 48, 2, -3]);
  assert.deepEqual([zones[1].loop, zones[1].ls, zones[1].le], [true, 100, 900]);
  assert.equal(zones[2].root, 50);
  assert.ok(Math.abs(zones[2].gain + 9.02) < 0.05);
  assert.deepEqual(arts.map((a) => a.name), ['Largo', 'Corto']);
  assert.equal(zones[2].art, arts[1].id);
});

test('controls at rest decide which regions of an SFZ sound', async () => {
  const text = '<control> set_cc4=0\n<region> sample=closed.wav key=42 hicc4=60\n<region> sample=open.wav key=42 locc4=61\n<region> sample=mic.wav key=43 amplitude_oncc20=100';
  const at = async (cc) => (await readSfz('a.sfz', files({ 'a.sfz': text }), { cc })).zones.map((z) => z.file);
  assert.deepEqual(await at({}), ['closed.wav']);
  assert.deepEqual(await at({ 4: 1, 20: 1 }), ['open.wav', 'mic.wav']);
});

test('a broken SFZ ends with an error instead of hanging', async () => {
  await assert.rejects(readSfz('a.sfz', files({ 'a.sfz': '#include "a.sfz"' })));
  assert.deepEqual((await readSfz('b.sfz', files({ 'b.sfz': 'not an instrument <region> <region> sample=' }))).zones, []);
});

const zone = (over) => ({ f: 'a.ogg', a: 'largo', lo: 0, hi: 127, k: 60, v0: 0, v1: 1, r: 0, g: 0, ...over });
test('a key and a strength find their recordings, and anything outside uses the closest', () => {
  const zones = [zone({ f: 'low', hi: 59, k: 50, v1: 0.5 }), zone({ f: 'low2', hi: 59, k: 50, v0: 0.5 }), zone({ f: 'high', lo: 60, hi: 72, k: 66 }), zone({ f: 'pizz', a: 'pizz', lo: 60, hi: 72, k: 66 })];
  const at = (o) => zonesFor(zones, { art: 'largo', ...o }).map((z) => z.f);
  assert.deepEqual(at({ midi: 40, vel: 0.2 }), ['low']);
  assert.deepEqual(at({ midi: 40, vel: 1 }), ['low2']);
  assert.deepEqual(at({ midi: 100, vel: 0.9 }), ['high']);
  assert.deepEqual(at({ art: 'pizz', midi: 30, vel: 0.9 }), ['pizz']);
  assert.deepEqual(at({ art: 'nope', midi: 66, vel: 0.9 }), ['high']);
  assert.deepEqual(zonesFor([], { art: 'x', midi: 1, vel: 1 }), []);
});

test('a song asks only for the recordings its notes use, including the articulation of a single note', async () => {
  const p = createBlankProject();
  const t = p.tracks.find((x) => x.type === 'synth' && x.synth.engine !== 'vocal');
  applySound(t, Object.keys(SYNTH_PRESETS).find((id) => id.startsWith('lib:')), {});
  t.synth.lib = 'prueba';
  t.synth.art = 'largo';
  putInstrument('prueba', [zone({ f: 'a', hi: 60 }), zone({ f: 'b', lo: 61 }), zone({ f: 'p', a: 'pizz' })]);
  const notes = editNotes(p.patterns.A, t.id);
  notes.push({ step: 0, pitch: 55, length: 2, velocity: 0.8 });
  const want = async () => (await neededSamples(p)).map(([, f]) => f).sort();
  assert.deepEqual(await want(), ['a']);
  notes.push({ step: 4, pitch: 70, length: 2, velocity: 0.8, x: { art: 'pizz' } });
  assert.deepEqual(await want(), ['a', 'p']);
});

test('notes keep their character when a song is saved, and plain notes stay plain', () => {
  const p = createBlankProject();
  const t = p.tracks.find((x) => x.type === 'synth' && x.synth.engine !== 'vocal');
  editNotes(p.patterns.A, t.id).push({ step: 0, pitch: 60, length: 2, velocity: 0.8, x: { bend: -200, vib: 9999, tone: 0, art: 'pizz', evil: 1 } }, { step: 2, pitch: 62, length: 2, velocity: 0.8, x: { pan: 'left' } });
  const [a, b] = normalizeProject(JSON.parse(JSON.stringify(p))).patterns.A.notes[t.id];
  assert.deepEqual(a.x, { bend: -200, vib: 100, art: 'pizz' });
  assert.ok(!hasExpression(b));
  assert.equal(readNote(b, 'pan'), 0);
  setExpression(a, 'bend', 0);
  setExpression(a, 'vib', 0);
  setExpression(a, 'art', undefined);
  assert.ok(!('x' in a));
  assert.equal(normalizeExpression('x'), null);
});

test('recorded kits and instruments survive saving, with their microphones inside limits', () => {
  const p = createBlankProject();
  const d = p.tracks.find((x) => x.type === 'drum');
  Object.assign(d.drumParams, { kit: 'bateria-estudio', piece: 'rimshot', sala: 9 });
  editSteps(p.patterns.A, d.id)[0] = 1;
  const again = trackOf(normalizeProject(JSON.parse(JSON.stringify(p))), d.id).drumParams;
  assert.deepEqual([again.kit, again.piece, again.sala, again.cerca], ['bateria-estudio', 'rimshot', 1.5, 1]);
  d.drumParams.kit = '../../secret';
  assert.ok(!('kit' in trackOf(normalizeProject(JSON.parse(JSON.stringify(p))), d.id).drumParams));
});

test('every instrument of the catalogue is complete on disk', () => {
  assert.ok(CATALOG.length > 30);
  for (const x of CATALOG) {
    assert.ok(FAMILIES[x.family], x.id);
    assert.match(x.credit, /CC0|CC BY 4\.0/, x.id); // both may travel with the app; the second one asks to be named
    const { zones } = JSON.parse(readFileSync(new URL(`../library/${x.id}/index.json`, import.meta.url), 'utf8'));
    for (const z of zones) {
      assert.ok(existsSync(new URL(`../library/${x.id}/${z.f}`, import.meta.url)), `${x.id}/${z.f}`);
      assert.ok(Number.isFinite(z.g) && z.v1 > z.v0, `${x.id}/${z.f}`);
      if (z.le) assert.ok(z.le - z.ls > 0.2, `${x.id}/${z.f} loop`);
    }
    if (x.kind === 'drum') for (const [id, piece] of Object.entries(x.pieces)) assert.ok(KIND_IDS.includes(piece.kind) && zones.some((z) => z.p === id), `${x.id}: ${id}`);
    else for (const a of x.arts) for (let midi = x.lo; midi <= x.hi; midi++) assert.ok(zones.some((z) => z.a === a.id), `${x.id}: ${a.id}`);
  }
});
