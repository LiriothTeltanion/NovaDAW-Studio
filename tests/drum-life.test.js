// Hits that never repeat, microphones, layers and phrasing: what can be checked without an audio engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cutAt, newPlayer, nextTake, touch } from '../js/audio/drum-life.js';
import { addPlayers, newPhrase, phraseOf, playersOf, seatsOf, shadeOf } from '../js/audio/phrasing.js';
import { neighbours } from '../js/audio/library-voice.js';
import { applyKitStyle, captureKit, currentStyle, kitStyle, styleSettings } from '../js/drumkit.js';
import { createEmptyProject, DRUM_MORE_SPEC, drumTracks, makeTrack, normalizeProject } from '../js/project.js';
import { rand, seedAudio } from '../js/rand.js';

const take = (v0, r, v1 = v0 + 0.25) => ['cerca', 'aire'].map((m) => ({ p: 'snare', m, v0, v1, r, f: `${v0}-${r}-${m}`, g: 0 }));

test('no recording of a drum sounds twice in a row, and every take gets its turn', () => {
  seedAudio(4);
  const own = [1, 2, 3].flatMap((r) => take(0.5, r));
  const seen = [];
  const recent = [];
  for (let i = 0; i < 60; i++) {
    const zones = nextTake(own, [], recent, rand());
    assert.equal(zones.length, 2, 'all the microphones of one take');
    seen.push(zones[0].f);
  }
  for (let i = 1; i < seen.length; i++) assert.notEqual(seen[i], seen[i - 1]);
  assert.equal(new Set(seen).size, 3);
  assert.equal(nextTake(take(0.5, 1), [], recent, 0.9).length, 2, 'a single take is still played');
  assert.deepEqual(nextTake([], [], [], 0.2), []);
});

test('near the border of a strength there are more takes to choose from', () => {
  const zones = [0, 0.25, 0.5, 0.75].flatMap((v) => [1, 2].flatMap((r) => take(v, r)));
  const own = (vel) => zones.filter((z) => vel >= z.v0 && vel < z.v1);
  assert.equal(new Set(neighbours(zones, own(0.52), { piece: 'snare', vel: 0.52 }).map((z) => z.v0)).size, 1);
  assert.equal(neighbours(zones, own(0.62), { piece: 'snare', vel: 0.62 }).length, 0);
});

test('fast hits change hands and the second hand is softer', () => {
  const p = newPlayer();
  const hands = [0, 0.1, 0.2, 0.3, 1].map((t) => { touch(p, t, 1); return p.hand; });
  assert.deepEqual(hands, [0, 1, 0, 1, 0]);
  assert.ok(cutAt(1) < cutAt(0.2) && cutAt(1) > 0.1);
});

test('songs without the new settings keep no trace of them, and the settings survive saving', () => {
  const p = createEmptyProject();
  p.tracks = [makeTrack({ id: 't1', kind: 'snare' }), makeTrack({ id: 't2', kind: 'kick' })];
  p.tracks[0].drumParams.kit = 'bateria-estudio';
  for (const t of drumTracks(normalizeProject(p))) for (const k of Object.keys(DRUM_MORE_SPEC)) assert.ok(!(k in t.drumParams), k);
  Object.assign(p.tracks[0].drumParams, { vivo: 3, aplaste: 0.8, corte: 0 });
  p.tracks[1].drumParams.fondo = 0.5;
  const [a, b] = normalizeProject(p).tracks.map((t) => t.drumParams);
  assert.deepEqual([a.vivo, a.aplaste, 'corte' in a, b.fondo], [1, 0.8, false, 0.5]);
});

test('the new styles use the new settings, are recognised, and an old style leaves nothing behind', () => {
  const p = createEmptyProject();
  p.tracks = ['kick', 'snare', 'hat', 'crash'].map((kind, i) => makeTrack({ id: `t${i}`, kind }));
  for (const id of ['niebla', 'derrumbe', 'autopista', 'perreo']) {
    applyKitStyle(p, id);
    assert.deepEqual([currentStyle(p).id, currentStyle(p).exact], [id, true]);
    assert.ok(p.tracks[0].drumParams.fondo > 0 && p.tracks[1].drumParams.vivo > 0);
  }
  assert.ok(captureKit(p, 'x').pieces[0].drum.fondo > 0);
  assert.ok(!('corte' in styleSettings(kitStyle('derrumbe'), 'crash').drum));
  applyKitStyle(p, 'natural');
  for (const t of p.tracks) for (const k of Object.keys(DRUM_MORE_SPEC)) assert.ok(!(k in t.drumParams));
});

test('phrasing ties touching notes, leaves chords and gaps alone and never repeats a take of the same key', () => {
  const note = (key, start, end, phrase) => ({ key, start, end, phrase });
  const first = phraseOf(null, { time: 0, key: 60, held: true }, 1);
  assert.equal(first.tied, 0);
  const up = phraseOf(note(60, 0, 1, first), { time: 1, key: 62, held: true }, 1);
  assert.ok(up.tied === 1 && up.from < 0 && up.skip > 0.05 && up.level > 1);
  assert.equal(phraseOf(note(60, 0, 1, first), { time: 1.4, key: 62, held: true }, 1).tied, 0);
  assert.equal(phraseOf(note(60, 0, 1, first), { time: 1, key: 62, held: false }, 1).tied, 0);
  const chord = phraseOf(note(60, 1, 2, first), { time: 1, key: 64, held: true }, 1);
  assert.ok(chord.chord && chord.tied === 0);
  assert.equal(phraseOf(note(64, 1, 2, chord), { time: 2, key: 65, held: true }, 1).tied, 0);
  const again = phraseOf(note(60, 0, 0.2, first), { time: 0.2, key: 60, held: false }, 1);
  assert.ok(again.level < 1 && again.recent === first.recent);
  assert.ok(newPhrase().memory instanceof Map);
});

test('strengths meet at their border and a single strength answers over its whole range', () => {
  const [soft, hard] = [{ v0: 0, v1: 0.5 }, { v0: 0.5, v1: 1 }];
  assert.ok(shadeOf([], [soft], 0.49, 1) > 2 && shadeOf([], [hard], 0.51, 1) < -2);
  assert.ok(shadeOf([], [{ v0: 0, v1: 1 }], 0.2, 1) < -5);
});

test('a section sits on both sides, borrows neighbouring notes and stays as loud as one player', () => {
  assert.deepEqual([playersOf(0), playersOf(0.1), playersOf(1)], [0, 1, 6]);
  assert.ok(seatsOf(1).some((x) => x < -0.6) && seatsOf(1).some((x) => x > 0.6));
  const played = [];
  const gain = addPlayers(1, { pick: (by) => [{ f: `n${Math.trunc(by / 2)}` }], add: (zones, how) => played.push({ f: zones[0].f, ...how }), held: true });
  assert.equal(played.length, 6);
  assert.ok(new Set(played.map((x) => x.f)).size >= 4);
  const power = 1 + played.reduce((s, x) => s + x.level ** 2, 0);
  assert.ok(Math.abs(gain * Math.sqrt(power) - 1) < 1e-9);
});

/** A recording made here: a tone with a start and a side. */
const madeSound = (seconds, f, sampleRate = 48000) => { const x = Float32Array.from({ length: Math.round(seconds * sampleRate) }, (_, i) => f(i / sampleRate)); return { sampleRate, length: x.length, duration: seconds, getChannelData: () => x }; };

test('a low layer takes the pitch, the moment and the side of the recording under it', async () => {
  const { bodyOf } = await import('../js/audio/drum-life.js');
  for (const [hz, side, late] of [[52, 1, 0.004], [68, -1, 0.012], [90, 1, 0]]) {
    const b = bodyOf(madeSound(0.6, (t) => (t < late ? 0 : side * 0.6 * Math.sin(2 * Math.PI * hz * (t - late)) * Math.exp(-(t - late) * 7))), 'kick');
    assert.ok(Math.abs(b.hz - hz) < hz * 0.08, `${b.hz} for ${hz}`);
    assert.equal(b.side, side);
    assert.ok(Math.abs(b.at - late - 1 / (4 * hz)) < 0.0025, `${b.at}`);
  }
});

test('a tied note starts where its recording already stands, and strengths meet at the border', async () => {
  const { evenOf, settledAt } = await import('../js/audio/phrasing.js');
  const slow = madeSound(2, (t) => Math.min(1, t / 0.2) * 0.5 * Math.sin(2 * Math.PI * 440 * t));
  assert.ok(settledAt(slow) > 0.1 && settledAt(slow) < 0.2, String(settledAt(slow)));
  const [soft, loud] = [{ v0: 0, v1: 0.4, g: 0, s: madeSound(1.4, (t) => 0.05 * Math.sin(2764 * t)) }, { v0: 0.4, v1: 1.01, g: 0, s: madeSound(1.4, (t) => 0.2 * Math.sin(2764 * t)) }];
  const find = (zones, { vel }) => zones.filter((z) => vel >= z.v0 && vel < z.v1);
  const at = (vel) => { const own = find([soft, loud], { vel }); return 20 * Math.log10(own[0] === loud ? 0.2 : 0.05) + evenOf(find, [soft, loud], own, { vel }, (z) => z.s, 1); };
  assert.ok(at(0.401) - at(0.399) < 0.5, 'no step at the border');
  assert.ok(at(0.65) > at(0.5) && at(0.5) > at(0.3), 'harder is louder');
  assert.equal(evenOf(find, [soft, loud], [soft], { vel: 0.3 }, (z) => z.s, 0), -0 + 0);
});
