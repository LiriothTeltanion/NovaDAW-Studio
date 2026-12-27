import test from 'node:test';
import assert from 'node:assert/strict';
import { arrangedNotes, parseMidi, projectToMidi, varLength } from '../js/midifile.js';
import { describeImport, importMidi, layHits, midiRows, songFor } from '../js/midi-import.js';
import { normalizeProject, songSteps } from '../js/project.js';
import { createFromTemplate, TEMPLATES } from '../js/templates.js';
import { createBlankProject } from '../js/genres.js';
import { rngFrom } from '../js/rand.js';
import { spansAt } from '../js/audio/sequencer.js';

const chunk = (name, body) => [...name].map((c) => c.charCodeAt(0)).concat([body.length >>> 24, (body.length >>> 16) & 255, (body.length >>> 8) & 255, body.length & 255], body);
const words = (type, text) => { const b = [...new TextEncoder().encode(text)]; return [0xff, type, b.length, ...b]; };
const END = [0, 0xff, 0x2f, 0];
/** A file with 96 ticks per beat (24 per step). */
const file = (tracks, { format = 1, division = 96 } = {}) => new Uint8Array([...chunk('MThd', [0, format, 0, tracks.length, division >> 8, division & 255]), ...tracks.flatMap((t) => chunk('MTrk', t))]);
const on = (wait, pitch, v = 100, ch = 0) => [...varLength(wait), 0x90 | ch, pitch, v];
const off = (wait, pitch, ch = 0) => [...varLength(wait), 0x80 | ch, pitch, 0];
const load = (bytes, o = {}) => {
  const midi = parseMidi(bytes);
  const p = songFor(midi, 'x');
  const report = importMidi(p, midi, { rows: midiRows(midi), ...o });
  return { midi, p: normalizeProject(p), report };
};

test('reads notes, running status, zero-force note-offs and repeated pitches', () => {
  const m = parseMidi(file([[...on(0, 60), 48, 60, 0, 0, 60, 64, 24, 60, 0, ...END]]));
  assert.deepEqual(m.tracks[0].notes.map((n) => [n.step, n.length, n.pitch, Number(n.velocity.toFixed(3))]), [[0, 2, 60, 0.787], [2, 1, 60, 0.504]]);
});

test('reads tempo, meter, markers, names, programs and one part per channel', () => {
  const m = parseMidi(file([
    [0, ...words(3, 'Mi canción'), 0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 0, 0xff, 0x58, 4, 3, 2, 24, 8, 0, ...words(6, 'Intro'), ...varLength(384), ...words(6, 'Coro'), 0, 0xff, 0x51, 3, 0x06, 0x1a, 0x80, ...END],
    [0, ...words(3, 'Dos manos'), 0, 0xc0, 24, 0, 0xc1, 33, ...on(0, 60), ...on(0, 40, 100, 1), ...off(24, 60), ...off(0, 40, 1), ...END],
  ]));
  assert.equal(m.name, 'Mi canción');
  assert.deepEqual(m.tempos.map((t) => [t.step, t.bpm]), [[0, 120], [16, 150]]);
  assert.deepEqual(m.meters[0], { step: 0, num: 3, den: 4 });
  assert.deepEqual(m.markers, [{ step: 0, text: 'Intro' }, { step: 16, text: 'Coro' }]);
  assert.deepEqual(m.tracks.map((t) => [t.channel, t.program]), [[0, 24], [1, 33]]);
});

test('the sustain pedal holds notes, and hanging notes end with the track', () => {
  const m = parseMidi(file([[0, 0xb0, 64, 127, ...on(0, 60), ...off(24, 60), ...varLength(72), 0xb0, 64, 0, ...on(0, 62), ...varLength(96), 0xff, 0x2f, 0]]));
  assert.deepEqual(m.tracks[0].notes.map((n) => [n.step, n.length]), [[0, 4], [4, 4]]);
});

test('bad files say what is wrong instead of breaking', () => {
  assert.throws(() => parseMidi(new Uint8Array([1, 2, 3])), /no es un MIDI/);
  assert.throws(() => parseMidi(file([END], { format: 2 })), /tipo 2/);
  assert.throws(() => parseMidi(file([END], { division: 0xe728 })), /fotogramas/);
  const good = file([[...on(0, 60), ...off(24, 60), ...on(0, 62), ...off(24, 62), ...END]]);
  for (let cut = 14; cut < good.length; cut++) assert.ok(parseMidi(good.subarray(0, cut)), `cut at ${cut}`);
  assert.equal(parseMidi(good.subarray(0, 30)).damaged, true);
  let seed = 7;
  for (let i = 0; i < 300; i++) {
    const noise = good.slice();
    for (let k = 14; k < noise.length; k++) if ((seed = (seed * 48271) % 2147483647) % 4 === 0) noise[k] = seed & 255;
    assert.ok(parseMidi(noise).tracks);
  }
});

test('instruments come from the name, then the program, then the register', () => {
  const part = (name, program, pitch, ch = 0) => [0, ...words(3, name), ...(program === null ? [] : [0, 0xc0 | ch, program]), ...on(0, pitch, 100, ch), ...off(24, pitch, ch), ...END];
  const rows = midiRows(parseMidi(file([part('Bajo de Ana', 0, 40), part('', 48, 60), part('Track 3', null, 30), part('Track 4', 25, 60), part('Kick', null, 36), part('Kit', null, 38, 9)])));
  assert.deepEqual(rows.map((r) => r.kind), ['bass', 'strings', 'bass', 'acoustic', 'kick', 'snare']);
  assert.deepEqual(rows.map((r) => r.type), ['synth', 'synth', 'synth', 'synth', 'drum', 'drum']);
  assert.equal(rows[1].name, 'Cuerdas');
});

test('the drum channel splits into tracks, and toms keep their pitch', () => {
  const { p } = load(file([[...on(0, 36, 100, 9), ...on(0, 42, 80, 9), ...on(96, 38, 100, 9), ...on(24, 50, 90, 9), ...on(24, 41, 90, 9), ...END]]));
  assert.deepEqual(p.tracks.map((t) => t.kind), ['kick', 'snare', 'hat', 'tom']);
  const tom = p.tracks[3].id;
  assert.deepEqual(p.patterns.A.detail[tom], { 5: { tune: 6 }, 6: { tune: -5 } });
});

test('hits on the grid: repeats, late hits, layers and crowds', () => {
  const lay = (...steps) => layHits(steps.map((step) => ({ step, velocity: 0.8, tune: 0 })));
  assert.deepEqual([...lay(4, 4.333, 4.667).cells].map(([k, c]) => [k, c.roll, c.shift]), [[4, 3, 0]]);
  assert.deepEqual([...lay(0, 1.2, 2, 2.8).cells].map(([k, c]) => [k, c.roll, c.shift]), [[0, 1, 0], [1, 1, 0.2], [2, 1, 0], [3, 1, -0.2]]);
  assert.equal(lay(3, 3.01).cells.size, 1);
  assert.equal(lay(3, 3.1).lost, 1);
});

test('equal stretches share a pattern and become one long clip', () => {
  const bar = [...on(0, 48), ...off(96, 48), ...on(0, 50), ...off(288, 50)];
  const { p, report } = load(file([[...Array(12).fill(bar).flat(), ...END]]));
  assert.deepEqual(Object.keys(p.patterns), ['A']);
  assert.equal(p.patterns.A.bars, 4);
  assert.deepEqual(p.clips.map((c) => [c.start, c.length]), [[0, 192]]);
  assert.deepEqual([report.notes, report.bars, report.patterns], [24, 12, 1]);
});

test('long notes go on in the next pattern; notes just before the bar line belong to it', () => {
  const { p, report } = load(file([[...on(0, 60), ...off(24 * 100, 60), ...END]]));
  assert.equal(report.split, 1);
  assert.equal(report.notes, 1);
  assert.deepEqual(arrangedNotes(p, p.tracks[0]).map((n) => [n.step, n.length]), [[0, 64], [64, 36]]);
  const early = load(file([[...on(24 * 64 - 3, 60), ...off(24 * 4, 60), ...END]]));
  assert.deepEqual(arrangedNotes(early.p, early.p.tracks[0]).map((n) => n.step), [64]);
  assert.equal(early.report.split, 0);
});

test('a song with more different music than letters is packed, and what does not fit is said', () => {
  const line = (bars, seed) => Array.from({ length: bars * 4 }, (_, i) => { const n = 40 + (Math.floor(rngFrom(i * 97 + seed)() * 40)); return [...on(0, n), ...off(96, n)]; }).flat();
  const fits = load(file([[...line(200, 3), ...END], [...line(200, 5), ...END]]));
  assert.equal(fits.report.patterns, 25);
  assert.equal(fits.report.homeless, 0);
  const over = load(file([[...line(300, 3), ...END]]));
  assert.equal(over.report.patterns, 26);
  assert.equal(over.report.homeless, (300 - 26 * 8) * 4);
  assert.equal(over.report.notes + over.report.homeless, 1200);
  assert.ok(describeImport(over.report).know.some((x) => /patrones libres/.test(x)));
  // One track repeats while the other never does: each keeps to its own music.
  const mixed = load(file([[...line(200, 3), ...END], [...Array(200).fill([...on(0, 40), ...off(384, 40)]).flat(), ...END]]));
  assert.equal(mixed.report.homeless, 0);
});

test('adding to an existing song: later bars, own tracks, tempo only when asked', () => {
  const p = createBlankProject();
  p.bpm = 97;
  const before = structuredClone(p);
  const midi = parseMidi(file([[0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 0, ...words(6, 'Puente'), ...on(0, 60), ...off(96, 60), ...END]]));
  const r = importMidi(p, midi, { rows: midiRows(midi), at: 64, tempo: false, markers: true });
  assert.equal(p.bpm, 97);
  assert.equal(p.tracks.length, before.tracks.length + 1);
  assert.deepEqual(p.patterns.A, before.patterns.A);
  assert.deepEqual(p.sections.at(-1), { id: p.sections.at(-1).id, start: 64, length: 16, label: 'Puente' });
  assert.equal(p.clips.at(-1).start, 64);
  assert.equal(r.patterns, 1);
});

test('round trip: every template comes back from its own MIDI file with the same music', () => {
  for (const { id } of TEMPLATES) {
    const p = createFromTemplate(id);
    p.swing = Math.min(p.swing, 0.3);
    const { p: back, midi } = load(projectToMidi(p, songSteps(p)));
    assert.equal(back.bpm, p.bpm, id);
    assert.equal(midi.name, p.name);
    assert.deepEqual(back.sections.map((s) => [s.start, s.length, s.label]), p.sections.map((s) => [s.start, s.length, s.label]), id);
    const heard = p.tracks.filter((t) => t.type !== 'audio' && arrangedNotes(p, t).length);
    assert.deepEqual(back.tracks.map((t) => [t.name, t.type]), heard.map((t) => [t.name, t.type]), id);
    heard.forEach((t, i) => {
      const a = arrangedNotes(p, t);
      const b = arrangedNotes({ ...back }, back.tracks[i]);
      const where = `${id}: ${t.name}`;
      if (t.type === 'drum') {
        assert.equal(b.length, a.length, where);
        b.forEach((n, k) => assert.ok(Math.abs(n.step - a[k].step) < 0.05, `${where} at ${a[k].step}: ${n.step}`));
      } else {
        const starts = (list) => new Set(list.map((n) => `${n.pitch}@${Math.round(n.step * 8)}`));
        const own = starts(b);
        const missing = [...starts(a)].filter((x) => !own.has(x));
        assert.ok(missing.length <= a.length * 0.02, `${where}: ${missing.length} of ${a.length} missing (${missing.slice(0, 5)})`);
      }
    });
    assert.ok(spansAt(back, 'song', 0));
  }
});
