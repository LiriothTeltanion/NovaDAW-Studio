import test from 'node:test';
import assert from 'node:assert/strict';
import { GROWTH, growChorus, isChorus, isSinger, stepBack, whyNot } from '../js/grow.js';
import { curveValue } from '../js/curves.js';
import { createEmptyProject, denorm, makeTrack, normalizeProject } from '../js/project.js';

/** Music, a voice and a track with a curve of its own, over verse, build, chorus and a bridge. */
function song() {
  const p = createEmptyProject();
  p.sections = [['Verso', 0], ['Precoro', 64], ['Coro', 128], ['Puente', 256], ['Coro final', 320]].map(([label, start], i) => ({ id: `s${i}`, label, start, length: 64 }));
  p.tracks = [['Guitarras', 'audio'], ['Voz', 'mic'], ['Batería', 'audio']].map(([name, kind]) => makeTrack({ kind, name }));
  p.clips = p.tracks.map((t, i) => ({ id: `c${i}`, track: t.id, start: 0, length: 384, takes: ['a'], active: 'a' }));
  p.curves = [{ target: `${p.tracks[2].id}.volume`, points: [{ step: 0, value: 0.5, shape: 'line' }] }];
  return p;
}
const at = (p, target, step) => curveValue(p.curves.find((c) => c.target === target).points, step);
const db = (v) => 20 * Math.log10(v);

test('the music waits in the verse and is whole when the chorus lands', () => {
  const p = song();
  const [guitar, voice, drums] = p.tracks;
  const done = growChorus(p, 1);
  assert.deepEqual(done, { moved: ['Guitarras', 'Voz'], kept: ['Batería'] });
  const level = (step) => db(denorm('volume', at(p, `${guitar.id}.volume`, step)) / guitar.mixer.volume);
  assert.ok(Math.abs(level(20) + 4) < 0.05, 'verse');
  assert.ok(Math.abs(level(100) + 2.2) < 0.05, 'build');
  assert.ok(Math.abs(level(128)) < 0.05, 'the first beat of the chorus is not cut');
  assert.ok(Math.abs(level(250)) < 0.05 && Math.abs(level(258)) < 4.5 && Math.abs(level(280) + 4.5) < 0.05, 'the chorus keeps its last beat');
  assert.ok(at(p, `${voice.id}.reverb`, 140) > at(p, `${voice.id}.reverb`, 20), 'the voice gains some room instead of losing level');
  assert.equal(p.curves.some((c) => c.target === `${voice.id}.volume`), false);
  assert.equal(p.curves.find((c) => c.target === `${drums.id}.volume`).points.length, 1, 'a curve drawn by hand stays');
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(p))).curves.map((c) => c.target).sort(), p.curves.map((c) => c.target).sort(), 'it is saved with the song');
});

test('a muted track is left alone', () => {
  const p = song();
  p.tracks[0].mixer.mute = true;
  assert.deepEqual(growChorus(p).moved, ['Voz']);
});

test('twice is the same as once, and less is less', () => {
  const p = song();
  growChorus(p, GROWTH.soft[1]);
  const before = JSON.stringify(p.curves);
  assert.deepEqual(growChorus(p, 1).moved, []);
  assert.equal(JSON.stringify(p.curves), before);
  assert.ok(GROWTH.soft[1] < GROWTH.clear[1] && GROWTH.clear[1] < GROWTH.big[1]);
});

test('it says why when there is nothing to grow, and touches nothing', () => {
  const p = song();
  for (const [labels, why] of [[[], /no tiene secciones/], [['Verso', 'Puente'], /Coro, Estribillo o Drop/], [['Coro', 'Drop'], /Todas/]]) {
    p.sections = labels.map((label, i) => ({ id: `s${i}`, label, start: i * 64, length: 64 }));
    assert.match(whyNot(p), why);
    assert.deepEqual(growChorus(p).moved, []);
  }
  assert.equal(p.curves.length, 1);
});

test('the names of sections and singers are read as people write them', () => {
  assert.deepEqual(['Coro', 'Coro final', 'Estribillo 2', 'Drop', 'Chorus'].map(isChorus), Array(5).fill(true));
  assert.deepEqual(['Precoro', 'Pre-Chorus', 'Verso', 'Puente'].map(isChorus), Array(4).fill(false));
  assert.equal(stepBack('Precoro'), 2.2);
  assert.ok(isSinger({ type: 'audio', name: 'Voz' }) && !isSinger({ type: 'audio', name: 'Armonía y resto' }) && isSinger({ type: 'synth', synth: { engine: 'vocal' }, name: 'x' }));
});
