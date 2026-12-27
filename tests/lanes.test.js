// Chord lane and automation curves: pure logic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { duplicateSection, insertSpace, placeClip, removeRange, shiftSection } from '../js/arrange.js';
import { chordAt, chordClasses, chordLabel, chordSheet, degreeChord, keyChords, layProgression, normalizeChords, placeChord, progressionsFor, QUALITIES, voiceChord } from '../js/chords.js';
import { addPoint, closeCurves, curveValue, curveWrites, cutCurve, fromSamples, normalizeCurves, openCurves, parseValue, replaceStretch, thin, tidy } from '../js/curves.js';
import { followChords, refitNotes, writeChords } from '../js/follow.js';
import { projectToMidi } from '../js/midifile.js';
import { AUTO_DEFS, cloneProject, createEmptyProject, denorm, isValidTarget, normalizeProject, PATTERN_IDS, songSteps } from '../js/project.js';
import { createFromTemplate } from '../js/templates.js';
import { MODE_IDS } from '../js/theory.js';
import { scheduleStep } from '../js/audio/sequencer.js';

const pc = (n) => ((n % 12) + 12) % 12;
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);
const P = (step, value, shape = 'line') => ({ step, value, shape });
const Am = { root: 9, quality: 'min', bass: null };
const F = { root: 5, quality: 'maj', bass: null };

function song() {
  const p = createEmptyProject();
  p.patterns.A = { ...p.patterns.A, bars: 1, label: 'Riff' };
  const bass = p.tracks.find((t) => t.kind === 'bass').id;
  const pad = p.tracks.find((t) => t.kind === 'pad').id;
  const lead = p.tracks.find((t) => ['lead', 'arp'].includes(t.kind)).id;
  p.patterns.A.notes[bass] = [0, 4, 8, 12].map((step, i) => ({ step, pitch: 33 + (i % 2) * 12, length: 3, velocity: 0.8 }));
  p.patterns.A.notes[pad] = [57, 60, 64].map((pitch) => ({ step: 0, pitch, length: 16, velocity: 0.7 }));
  return { p, bass, pad, lead };
}

test('songs without lanes open unchanged and lanes survive a round trip', () => {
  const old = createFromTemplate('synthwave');
  const raw = cloneProject(old);
  delete raw.chords;
  delete raw.curves;
  assert.deepEqual(normalizeProject(raw), old);
  const { p, bass } = song();
  placeChord(p, { ...Am, start: 0, length: 16 });
  p.curves.push({ target: `${bass}.volume`, points: [P(0, 0.2, 'smooth'), P(32, 0.8)] });
  assert.deepEqual(normalizeProject(cloneProject(p)), normalizeProject(normalizeProject(cloneProject(p))));
  assert.deepEqual(normalizeProject(cloneProject(p)).curves, p.curves);
  assert.deepEqual(normalizeProject(cloneProject(p)).chords, p.chords);
});

test('damaged lanes are repaired', () => {
  const chords = normalizeChords([null, { start: 16, length: 16, root: 14, quality: 'min', bass: 2 }, { start: 0, length: 40, root: 0, quality: 'maj', bass: 4 }, { start: 5, length: 5, root: 0, quality: 'nope' }]);
  assert.deepEqual(chords.map((c) => [c.start, c.length, c.root, c.bass]), [[0, 16, 0, 4], [16, 16, 2, null]]);
  const valid = (t) => t === 'x.volume';
  const curves = normalizeCurves([{ target: 'y.volume', points: [P(0, 1)] }, { target: 'x.volume', points: [P(8, 2, 'odd'), P(-4, 0.5), { step: NaN, value: 1 }] }, { target: 'x.volume', points: [P(0, 1)] }], valid);
  assert.deepEqual(curves, [{ target: 'x.volume', points: [P(0, 0.5), P(8, 1)] }]);
});

test('chord names, inversions and the chords of every key', () => {
  assert.equal(chordLabel(Am), 'Lam');
  assert.equal(chordLabel({ ...F, bass: 0 }), 'Fa/Do');
  assert.equal(chordLabel({ root: 6, quality: 'maj7', bass: null }), 'Fa#maj7');
  assert.deepEqual(chordClasses({ ...F, bass: 7 }), [5, 9, 0, 7]);
  assert.deepEqual(keyChords(9, 'aeolian').map(chordLabel), ['Lam', 'Sidim', 'Do', 'Rem', 'Mim', 'Fa', 'Sol']);
  for (const mode of MODE_IDS) for (let key = 0; key < 12; key++) {
    const list = progressionsFor(key, mode);
    assert.equal(list.length, 6);
    assert.equal(new Set(list.map((x) => x.name)).size, 6);
    for (const x of list) for (const c of x.chords) assert.ok(QUALITIES[c.quality] && c.quality !== 'five', `${mode} ${key}`);
  }
  assert.equal(degreeChord(9, 'harmonicMinor', 4).quality, 'maj');
});

test('a chord placed on the lane replaces what was under it', () => {
  const p = createEmptyProject();
  placeChord(p, { ...Am, start: 0, length: 64 });
  placeChord(p, { ...F, start: 16, length: 16 });
  assert.deepEqual(p.chords.map((c) => [chordLabel(c), c.start, c.length]), [['Lam', 0, 16], ['Fa', 16, 16], ['Lam', 32, 32]]);
  assert.equal(new Set(p.chords.map((c) => c.id)).size, 3);
  assert.equal(chordAt(p.chords, 64), null);
  layProgression(p, [F], { start: 0, length: 96, each: 16, keep: true });
  assert.deepEqual(p.chords.map((c) => c.start), [0, 16, 32, 64, 80]);
  layProgression(p, [Am, F], { start: 0, length: 40, each: 16 });
  assert.deepEqual(p.chords.slice(0, 3).map((c) => [chordLabel(c), c.start, c.length]), [['Lam', 0, 16], ['Fa', 16, 16], ['Lam', 32, 8]]);
});

test('voicings move little, contain the chord and respect the bass', () => {
  let last = voiceChord(Am, { voices: 3, center: 60 });
  for (const c of [F, { root: 0, quality: 'maj', bass: null }, { root: 7, quality: 'maj', bass: null }, Am]) {
    const next = voiceChord(c, { voices: 3, from: last, center: 60 });
    assert.deepEqual([...new Set(next.map(pc))].sort(), [...chordClasses(c)].sort());
    assert.ok(next.reduce((s, n, i) => s + Math.abs(n - last[i]), 0) <= 7, `${last} → ${next}`);
    last = next;
  }
  assert.equal(pc(voiceChord({ ...F, bass: 0 }, { voices: 3, center: 60 })[0]), 0);
  assert.equal(voiceChord({ root: 0, quality: 'min7', bass: null }, { voices: 4 }).length, 4);
});

test('refitting: bass to roots, chords to voicings, melody to the nearest tone', () => {
  const chordOf = (s) => (s < 8 ? Am : F);
  const o = { key: 9, mode: 'aeolian', total: 16 };
  const bass = refitNotes([{ step: 0, pitch: 33, length: 16, velocity: 1 }], chordOf, 'bass', o);
  assert.deepEqual(bass.map((n) => [n.step, n.pitch, n.length]), [[0, 33, 8], [8, 29, 8]]);
  const pad = refitNotes([57, 60, 64].map((pitch) => ({ step: 0, pitch, length: 16, velocity: 1 })), chordOf, 'chords', o);
  assert.deepEqual(pad.map((n) => n.pitch), [57, 60, 64, 57, 60, 65]);
  const power = refitNotes([40, 47, 52].map((pitch) => ({ step: 8, pitch, length: 2, velocity: 1 })), chordOf, 'chords', o);
  assert.deepEqual(power.map((n) => n.pitch), [41, 48, 53]);
  const tune = refitNotes([{ step: 0, pitch: 71, length: 1, velocity: 1, syl: 'la' }, { step: 2, pitch: 70, length: 1, velocity: 1 }, { step: 8, pitch: 76, length: 4, velocity: 1 }], chordOf, 'melody', o);
  assert.equal(tune[0].syl, 'la');
  assert.ok(chordClasses(Am).includes(pc(tune[0].pitch)) && chordClasses(F).includes(pc(tune[2].pitch)));
  assert.ok([0, 2, 4, 5, 7, 9, 11].includes(pc(tune[1].pitch)));
  assert.deepEqual(refitNotes([{ step: 0, pitch: 61, length: 1, velocity: 1 }], () => null, 'melody', o)[0].pitch, 61);
});

test('following the chords keeps the shared pattern and makes one version per harmony', () => {
  const { p, bass, pad } = song();
  placeClip(p, { track: bass, pattern: 'A', start: 0, length: 64 });
  placeClip(p, { track: pad, pattern: 'A', start: 0, length: 64 });
  layProgression(p, [Am, F], { start: 0, length: 64, each: 16 });
  const before = cloneProject(p);
  const r = followChords(p, bass);
  assert.deepEqual(p, before, 'nothing moves until it is applied');
  r.apply(p);
  assert.equal(r.role, 'bass');
  assert.deepEqual(p.patterns.A.notes, before.patterns.A.notes, 'the original stays');
  assert.equal(Object.keys(p.patterns).length, 2);
  const clips = p.clips.filter((c) => c.track === bass).sort((a, b) => a.start - b.start);
  assert.deepEqual(clips.map((c) => [c.start, c.length]), [[0, 16], [16, 16], [32, 16], [48, 16]]);
  assert.equal(clips[1].pattern, clips[3].pattern);
  for (const n of p.patterns[clips[1].pattern].notes[bass]) assert.equal(pc(n.pitch), 5);
  // A second track shares the new pattern instead of taking another letter.
  followChords(p, pad).apply(p);
  assert.equal(Object.keys(p.patterns).length, 2);
  assert.deepEqual(normalizeProject(cloneProject(p)), p);
  // Once it follows, following again changes nothing.
  const again = followChords(p, bass);
  assert.equal(again.moved, 0);
});

test('following says why it cannot and never leaves half a change', () => {
  const { p, bass } = song();
  assert.equal(followChords(p, bass).error, 'notes');
  placeClip(p, { track: bass, pattern: 'A', start: 0, length: 64 });
  assert.equal(followChords(p, bass).error, 'chords');
  for (const id of PATTERN_IDS) p.patterns[id] ??= { ...cloneProject(p.patterns.A), notes: {} };
  layProgression(p, [Am, F], { start: 0, length: 64, each: 16 });
  const before = cloneProject(p);
  assert.equal(followChords(p, bass).error, 'patterns');
  assert.deepEqual(p, before);
});

test('writing the chords reuses a pattern for each repetition', () => {
  const { p, bass, pad } = song();
  layProgression(p, [Am, F, { root: 0, quality: 'maj', bass: null }, { root: 7, quality: 'maj', bass: null }], { start: 0, length: 160, each: 16 });
  const r = writeChords(p, pad);
  r.apply(p);
  assert.equal(r.added, 1);
  assert.deepEqual(p.clips.map((c) => [c.start, c.length]), [[0, 64], [64, 64], [128, 32]]);
  const notes = p.patterns[p.clips[0].pattern].notes[pad];
  assert.equal(notes.length, 12);
  for (const n of notes) assert.ok(chordClasses(p.chords[n.step / 16]).includes(pc(n.pitch)));
  const b = writeChords(p, bass);
  b.apply(p);
  assert.equal(b.added, 0, 'the bass shares the pattern of the pad');
  assert.deepEqual(p.patterns[p.clips[0].pattern].notes[bass].map((n) => pc(n.pitch)), [9, 5, 0, 7]);
  assert.deepEqual(normalizeProject(cloneProject(p)), p);
});

test('the chords reach the sheet and the MIDI file', () => {
  const { p } = song();
  layProgression(p, [Am, F], { start: 0, length: 64, each: 8 });
  assert.deepEqual(chordSheet(p), [{ label: 'Canción', bar: 1, text: '| Lam Fa | Lam Fa | Lam Fa | Lam Fa |' }]);
  assert.ok(new TextDecoder('latin1').decode(projectToMidi(p, 64)).includes('Lam'));
});

test('curves: straight, smooth and hold, with jumps', () => {
  const pts = [P(4, 0.2), P(8, 1, 'smooth'), P(16, 0, 'hold'), P(20, 0.5), P(20, 0.9)];
  near(curveValue(pts, 0), 0.2);
  near(curveValue(pts, 6), 0.6);
  near(curveValue(pts, 12), 0.5);
  near(curveValue(pts, 10), 1 - 0.15625);
  near(curveValue(pts, 19.9), 0);
  near(curveValue(pts, 20), 0.9);
  near(curveValue(pts, 99), 0.9);
  assert.equal(curveWrites(pts, 0).length, 1);
  assert.equal(curveWrites(pts, 5).length, 4);
});

test('cutting a curve does not change how it sounds', () => {
  const pts = [P(0, 0), P(16, 1, 'smooth'), P(48, 0.1, 'hold'), P(64, 0.7)];
  for (const at of [3, 16, 30, 50, 90]) {
    const cut = cutCurve(pts, at);
    assert.ok(cut.some((q) => q.step === at));
    for (let s = 0; s < 100; s += 0.5) near(curveValue(cut, s), curveValue(pts, s), 0.012);
  }
});

test('curves and chords travel with the sections', () => {
  const p = createEmptyProject();
  p.sections = [{ id: 'a', start: 0, length: 32, label: 'Uno' }, { id: 'b', start: 32, length: 32, label: 'Dos' }];
  p.curves = [{ target: 'master.volume', points: [P(0, 0), P(32, 1), P(32, 0.5), P(64, 0.25)] }];
  layProgression(p, [Am, F], { start: 0, length: 64, each: 32 });
  const value = (s) => curveValue(p.curves[0].points, s);
  duplicateSection(p, 'a');
  assert.deepEqual(p.chords.map((c) => [chordLabel(c), c.start]), [['Lam', 0], ['Lam', 32], ['Fa', 64]]);
  for (const [s, v] of [[16, 0.5], [32, 0], [48, 0.5], [64, 0.5], [80, 0.375]]) near(value(s), v);
  shiftSection(p, 'b', -1);
  assert.deepEqual(p.chords.map(chordLabel), ['Lam', 'Fa', 'Lam']);
  for (const [s, v] of [[16, 0.5], [32, 0.5], [48, 0.375], [64, 0], [80, 0.5]]) near(value(s), v);
  removeRange(p, 32, 32);
  for (const [s, v] of [[16, 0.5], [32, 0], [48, 0.5]]) near(value(s), v);
  insertSpace(p, 16, 16);
  assert.deepEqual(p.chords.map((c) => [chordLabel(c), c.start, c.length]), [['Lam', 0, 16], ['Lam', 32, 16], ['Lam', 48, 32]]);
  near(value(24), 0.5);
  assert.deepEqual(normalizeProject(cloneProject(p)).curves, p.curves);
  assert.equal(songSteps(createEmptyProject()), 0);
});

test('opening and closing the same gap gives the curve back', () => {
  const src = [{ target: 'master.volume', points: [P(0, 0.1), P(40, 0.9, 'hold'), P(64, 0.3)] }];
  const back = closeCurves(openCurves(src, 20, 32), 20, 32);
  for (let s = 0; s < 80; s++) near(curveValue(back[0].points, s), curveValue(src[0].points, s));
});

test('recorded movements become few points that draw the same line', () => {
  const real = (s) => 0.5 + 0.4 * Math.sin(s / 9);
  const samples = Array.from({ length: 800 }, (_, i) => ({ step: i * 0.12, value: real(i * 0.12) }));
  const pts = fromSamples(samples);
  assert.ok(pts.length < 45, `${pts.length} points`);
  for (const s of samples) near(curveValue(pts, s.step), s.value, 0.03);
  assert.equal(thin([P(0, 0), P(1, 0.1), P(2, 0.2), P(3, 0.3)]).length, 2);
  const jump = fromSamples([{ step: 0, value: 0.2 }, { step: 32, value: 0.8 }]);
  near(curveValue(jump, 30), 0.2);
  near(curveValue(jump, 32), 0.8);
  const joined = replaceStretch([P(0, 0.1), P(64, 0.1)], [P(16, 0.5), P(24, 0.9)], 16, 32);
  near(curveValue(joined, 15.9), 0.1);
  near(curveValue(joined, 16), 0.5);
  near(curveValue(joined, 33), 0.1);
  assert.equal(tidy([P(4, 0.1), P(4, 0.2), P(4, 0.3)]).length, 2);
});

test('typed values are read as people write them', () => {
  const real = (t, s) => { const v = parseValue(t, s); return v === null ? null : denorm(t.split('.')[1], v); };
  near(real('a.volume', '-6 dB'), 10 ** (-6 / 20), 1e-4);
  near(real('a.volume', '−6,5'), 10 ** (-6.5 / 20), 1e-4);
  near(real('a.volume', '50 %'), 0.5, 1e-4);
  assert.equal(real('a.volume', '−∞ dB'), 0);
  near(real('a.pan', 'Izq. 40'), -0.4);
  near(real('a.pan', 'der 25'), 0.25);
  near(real('a.pan', 'centro'), 0);
  near(real('a.cutoff', '1,2 kHz'), 1200, 0.01);
  near(real('a.fxFreq', '800 Hz'), 800, 0.01);
  near(real('a.reverb', '30 %'), 0.3);
  near(real('a.resonance', '4.5'), 4.5);
  assert.equal(real('a.volume', 'hola'), null);
  assert.ok(Object.keys(AUTO_DEFS).every((k) => parseValue(`a.${k}`, '1') !== null));
});

test('adding a point keeps the order and takes the shape of its stretch', () => {
  const c = { target: 'x', points: [P(0, 0, 'smooth'), P(16, 1)] };
  assert.equal(addPoint(c, 8.01, 0.5), 1);
  assert.equal(c.points[1].shape, 'smooth');
  addPoint(c, 8, 0.7);
  assert.equal(c.points.length, 3);
});

test('a pattern lane wins over the curve and the curve comes back after it', () => {
  const { p, bass } = song();
  const target = `${bass}.pan`;
  p.patterns.A.automation = [{ target, values: new Array(128).fill(1) }];
  placeClip(p, { track: bass, pattern: 'A', start: 16, length: 16 });
  p.curves = [{ target, points: [P(0, 0), P(48, 0.5)] }];
  assert.ok(isValidTarget(target, p.tracks));
  const writes = [];
  const graph = { driven: new Set(), automate: (t, v, at, jump) => writes.push([t, v, at, Boolean(jump)]) };
  const automated = new Set();
  p.patterns.A.notes = {};
  const at = (step, options = {}) => { writes.length = 0; scheduleStep({ currentTime: 0 }, graph, { project: p, mode: 'song', step, time: step, automated, ...options }); return writes.map((w) => [...w]); };
  const start = at(0);
  assert.equal(start.length, 4);
  assert.equal(start[0][3], true, 'the first write jumps, so nothing leaks before a fade-in');
  assert.deepEqual(at(16), [[target, 1, 16, false]]);
  assert.equal(at(32)[0][1] < 0, true);
  // A hand on the control: the curve waits and the mixer value returns.
  assert.deepEqual(at(33, { touched: new Set([target]) }), [[target, p.tracks.find((t) => t.id === bass).mixer.pan, 33, false]]);
  assert.equal(graph.driven.size, 0);
  assert.equal(at(5, { mode: 'pattern' }).length, 1, 'pattern mode only plays the pattern lane');
});
