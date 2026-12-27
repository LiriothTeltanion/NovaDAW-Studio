import test from 'node:test';
import assert from 'node:assert/strict';
import { libraryEntry } from '../js/library/bank.js';
import { applyKitStyle, applyOwnKit, captureKit, currentStyle, KIT_STYLES, micDistance, micLevel, micMean, movableMics, moveMic, pictureFor, pieceFor, rankOf, styleSettings, styleSource } from '../js/drumkit.js';
import { DRUM_MODELS, drumTracks, makeTrack, normalizeProject } from '../js/project.js';
import { createFromTemplate } from '../js/templates.js';

const DRUMS = ['kick', 'snare', 'clap', 'rim', 'hat', 'openhat', 'ride', 'crash', 'tom', 'perc', 'cowbell'];
const reload = (p) => normalizeProject(JSON.parse(JSON.stringify(p)));

test('every style gives every drum a sound that exists', () => {
  assert.ok(KIT_STYLES.length >= 15);
  assert.equal(new Set(KIT_STYLES.map((s) => s.id)).size, KIT_STYLES.length);
  for (const s of KIT_STYLES) for (const kind of DRUMS) {
    const { drum } = styleSettings(s, kind);
    if (drum.kit) assert.ok(libraryEntry(drum.kit).pieces[drum.piece], `${s.id} ${kind}`);
    else assert.ok(DRUM_MODELS.includes(drum.model), `${s.id} ${kind}`);
  }
});

test('no two styles are the same set-up', () => {
  const seen = KIT_STYLES.map((s) => JSON.stringify(DRUMS.map((k) => styleSettings(s, k))));
  assert.equal(new Set(seen).size, KIT_STYLES.length);
  assert.deepEqual([...new Set(KIT_STYLES.map(styleSource))].sort(), ['mixed', 'recorded', 'synth']);
});

test('a style survives saving, is recognised, and leaves faders and hits alone', () => {
  for (const s of KIT_STYLES) {
    const p = createFromTemplate('altrock');
    const before = drumTracks(p).map((t) => [t.mixer.volume, t.mixer.pan]);
    const hits = JSON.stringify(p.patterns);
    applyKitStyle(p, s.id);
    const q = reload(p);
    assert.deepEqual(currentStyle(q), { id: s.id, share: 1, exact: true }, s.id);
    assert.equal(pictureFor(q), s.art);
    assert.deepEqual(drumTracks(q).map((t) => [t.mixer.volume, t.mixer.pan]), before);
    assert.equal(JSON.stringify(p.patterns), hits);
  }
});

test('several toms take the high, middle and floor drum of the kit', () => {
  const p = createFromTemplate('altrock');
  p.tracks = p.tracks.filter((t) => t.kind !== 'tom');
  for (const tune of [-4, 5, 0]) p.tracks.unshift(makeTrack({ kind: 'tom', drumParams: { tune } }));
  applyKitStyle(p, 'metal');
  const toms = p.tracks.filter((t) => t.kind === 'tom');
  assert.deepEqual(toms.map((t) => t.drumParams.piece ?? 'tom'), ['tom-medio', 'tom', 'tom-suelo']);
  assert.deepEqual(toms.map((t) => rankOf(drumTracks(p), t)), [1, 0, 2]);
  assert.equal(pieceFor('bateria-estudio', 'clap'), null);
});

test('a nearer microphone is louder, and the whole kit keeps its balance', () => {
  assert.equal(micDistance(1.5), 0);
  assert.equal(micDistance(0), 1);
  for (const v of [0, 0.35, 0.75, 1.5]) assert.ok(Math.abs(micLevel(micDistance(v)) - v) < 0.011);
  const p = createFromTemplate('altrock');
  applyKitStyle(p, 'natural');
  const tracks = drumTracks(p);
  const own = tracks.filter((t) => movableMics(t).length);
  own[0].drumParams.sala = 0.6;
  const gap = own[0].drumParams.sala - own[1].drumParams.sala;
  moveMic(tracks, 'sala', 1);
  assert.ok(Math.abs(micMean(tracks, 'sala') - 1) < 1e-9);
  assert.ok(Math.abs(own[0].drumParams.sala - own[1].drumParams.sala - gap) < 1e-9);
  applyKitStyle(p, 'maquina');
  assert.equal(micMean(drumTracks(p), 'cerca'), null, 'synthesized drums have no microphones');
});

test('a kept kit comes back in another song, with its own samples', () => {
  const p = createFromTemplate('altrock');
  applyKitStyle(p, 'garage');
  const snare = p.tracks.find((t) => t.kind === 'snare');
  Object.assign(snare.drumParams, { sample: 'take-1', tune: 3 });
  delete snare.drumParams.kit;
  p.pool.push({ id: 'take-1', name: 'Tapa', seconds: 0.3 });
  const own = JSON.parse(JSON.stringify(captureKit(p, '  Ensayo  ')));
  assert.equal(own.name, 'Ensayo');
  const q = createFromTemplate('pop');
  assert.ok(applyOwnKit(q, own) > 2);
  const back = reload(q).tracks.find((t) => t.kind === 'snare');
  assert.equal(back.drumParams.sample, 'take-1');
  assert.equal(back.drumParams.tune, 3);
  assert.ok(q.pool.some((x) => x.id === 'take-1'));
  assert.equal(q.tracks.find((t) => t.kind === 'kick').drumParams.piece, 'bombo-roto');
});
