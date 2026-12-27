// Projects of Cubase, written here byte by byte: no real project is part of the repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProject } from '../js/import/index.js';
import { ImportError } from '../js/import/neutral.js';
import { buildSong, songFiles } from '../js/import/to-project.js';
import { describeProject } from '../js/import/report.js';
import { normalizeProject } from '../js/project.js';

// ---------- a tiny writer (everything is big-endian) ----------
const be = (n, v) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * (n - 1 - i))) & 255);
const f64 = (v) => [...new Uint8Array(new Float64Array([v]).buffer)].reverse();
const f32 = (v) => [...new Uint8Array(new Float32Array([v]).buffer)].reverse();
const ascii = (t) => [...t].map((c) => c.charCodeAt(0));
const str = (t) => { const b = [...new TextEncoder().encode(t), 0, 0xef, 0xbb, 0xbf]; return [...be(4, b.length), ...b]; };
const plain = (t) => [...be(4, t.length + 1), ...ascii(t), 0];

/** Writes objects: the first of each class says its name, the rest point back at it. */
function writer(wide) {
  const w = wide ? 8 : 4;
  const seen = new Map();
  const tag = (last) => [...new Array(w - 1).fill(255), last];
  // Bodies are functions of their position because later objects point at earlier ones.
  const object = (cls, body) => (at) => {
    const known = seen.get(cls);
    if (known === undefined) seen.set(cls, at);
    const head = known === undefined ? [...tag(255), ...plain(cls), ...be(2, 1)] : [0x80 | 0, ...be(w - 1, known)];
    const inside = join(body)(at + head.length + w);
    return [...head, ...be(w, inside.length), ...inside];
  };
  const join = (parts) => (at) => { const out = []; for (const x of parts) out.push(...(typeof x === 'function' ? x(at + out.length) : x)); return out; };
  const file = (...tree) => {
    const chunk = (id, bytes) => [...ascii(id), ...be(w, bytes.length), ...bytes];
    const body = [...ascii('NUND'), ...chunk('ROOT', [...plain('Version'), ...plain('PAppVersion')]), ...chunk('ARCH', ascii('....Version 14.0.5....')), ...chunk('ROOT', [...plain('Arrangement1'), ...plain('PArrangement')]), ...chunk('ARCH', join(tree)(0))];
    return new Uint8Array([...ascii(wide ? 'RIF2' : 'RIFF'), ...be(w, body.length), ...body]);
  };
  return { object, file, pad: new Array(wide ? 20 : 12).fill(0) };
}
const event = (start, length, offset = 0) => [0, 0, ...f64(start), ...f64(length), ...f64(offset)];
const noteOn = (at, pitch, velocity, length) => [0x90, ...f64(at), 0, pitch, velocity, 0, 0, 0, 0, 0, 0, ...f64(length), ...new Array(16).fill(0), 64];
const bend = (at) => [0xe0, ...f64(at), 0, 0, 64, 0, 0, 0, 0, 0, 0];
const tempoTrack = (o, list, fixed = 0) => o('MTempoTrackEvent', [be(4, list.length), ...list.map(([tick, bpm]) => [...f32(60 / bpm), ...f64(0), ...f64(tick), 0, 0]), f32(120), be(2, fixed)]);
const meterTrack = (o, num, den) => o('MSignatureTrackEvent', [be(4, 1), be(4, 0), be(2, num), be(2, den), be(8, 0)]);

function song(wide, events) {
  const { object: o, file, pad } = writer(wide);
  const part = (name, start, length, offset, list) => o('MMidiPartEvent', [event(start, length, offset), o('MMidiPart', [str(name), pad, be(4, list.length), ...(list.length ? [[0]] : []), ...list])]);
  const track = (cls, name, ...parts) => o(cls, [event(0, 100000), o('MListNode', [str(name), pad, be(4, parts.length), ...parts])]);
  return file(...events({ o, part, track }));
}

for (const wide of [false, true]) test(`A ${wide ? 'large' : 'normal'} project keeps tracks, parts and notes`, () => {
  const s = parseProject(song(wide, ({ o, part, track }) => [
    tempoTrack(o, [[0, 126.5]]), meterTrack(o, 3, 4),
    track('MInstrumentTrackEvent', 'Bass', part('Verso', 1920, 960, 480, [noteOn(0, 36, 100, 120), noteOn(480, 38, 127, 240), bend(500), noteOn(1200, 40, 64, 480), noteOn(1500, 41, 64, 100)])),
    track('MAudioTrackEvent', 'Voz'),
    track('MMidiTrackEvent', 'Piano', part('', 0, 1920, 0, [])),
  ]));
  assert.equal(s.version, '14.0.5');
  assert.equal(Math.round(s.bpm * 10) / 10, 126.5);
  assert.deepEqual(s.meter, { num: 3, den: 4 });
  // Only the notes the part shows: the first is hidden before its edge, the last one after it.
  assert.deepEqual(s.patterns[0].notes.map((n) => [n.step, n.length, n.pitch]), [[0, 2, 38], [6, 2, 40]]);
  assert.deepEqual([s.clips[0].start, s.clips[0].length], [16, 8]);
  const { project, report } = buildSong(s);
  const p = normalizeProject(project);
  assert.deepEqual(p.tracks.map((t) => [t.name, t.kind]), [['Bass', 'bass'], ['Voz', 'mic'], ['Piano', 'keys']]);
  assert.equal(p.bpm, 127);
  assert.equal(p.clips[0].start, 16);
  const d = describeProject(report);
  assert.match(d.changed.join(' '), /126,5 BPM/);
  assert.match(d.changed.join(' '), /3\/4/);
  assert.match(d.missing.join(' '), /2 notas estaban fuera de los bordes/);
  assert.match(d.missing.join(' '), /1 movimiento de controlador MIDI/);
});

test('An audio event says which file it needs and which part of it plays', () => {
  const s = parseProject(song(true, ({ o, track }) => [tempoTrack(o, [[0, 120]]), track('MAudioTrackEvent', 'Voz', o('MAudioEvent', [event(960, 96000, 24000), o('PAudioClip', [str('Toma'), o('FNPath', [str('Voz_01.wav')]), o('AudioFile', [be(8, 480000), be(2, 24), be(2, 3), be(2, 1), f32(48000)])])]))]));
  assert.deepEqual(songFiles(s).map((f) => f.file), ['Voz_01.wav']);
  const { project, report } = buildSong(s, { takes: new Map([['voz_01.wav', { id: 'v1', name: 'Voz_01', seconds: 10 }]]) });
  assert.equal(report.audioIn, 1);
  const [c] = normalizeProject(project).clips;
  assert.deepEqual([c.start, c.length, c.trimMs], [8, 16, 500]);
});

test('Drum patterns become steps on one track for each piece', () => {
  const whole = (name, v) => [...plain(name), 0, 1, ...be(8, v)];
  const real = (name, v) => [...plain(name), 0, 4, ...f64(v)];
  const box = (name, ...items) => [...plain(name), 0, 2, 0, 6, ...be(4, items.length), ...items.flat()];
  const hit = (step, velocity) => box(String(step), whole('State', 1), ...(velocity ? [real('Velocity', velocity)] : []));
  const lane = (n, ...hits) => box(String(n), whole('NrOfSteps', 16), box('Steps', ...hits));
  const s = parseProject(song(false, ({ o }) => [tempoTrack(o, [[0, 90]]), o('MDrumTrackEvent', [event(0, 100000),
    o('MListNode', [str('Ritmo'), new Array(12).fill(0), be(4, 1), o('MPatternEvent', [be(4, 3), real('Start', 0), real('Length', 3840), whole('patternNr', 0)])]),
    o('FAttributes', [be(4, 2), box('LaneMetaDataList', box('0', whole('Pitch', 36)), box('1', whole('Pitch', 38))), box('Patterns', box('0', whole('NrOfSteps', 16), whole('StepResolution', 3), box('Lanes', lane(0, hit(0), hit(8, 0.5), box('9', real('Velocity', 0.9))), lane(1, hit(4)))))]),
  ])]));
  const { project } = buildSong(s);
  assert.deepEqual(project.tracks.map((t) => t.kind), ['kick', 'snare']);
  const kick = project.patterns.A.drums[project.tracks[0].id];
  assert.deepEqual([kick[0], kick[8], kick[9]], [0.8, 0.5, 0]);
  assert.equal(project.clips[0].length, 32);
});

test('Files that are cut or damaged give a clear message, never a crash or a long wait', () => {
  const good = song(false, ({ o, part, track }) => [tempoTrack(o, [[0, 120]]), track('MInstrumentTrackEvent', 'Bass', part('A', 0, 1920, 0, [noteOn(0, 36, 100, 120), noteOn(480, 38, 100, 120)]))]);
  assert.equal(parseProject(good).patterns[0].notes.length, 2);
  const check = (b) => { try { normalizeProject(buildSong(parseProject(b)).project); } catch (e) { assert.ok(e instanceof ImportError, e.stack); } };
  for (let n = 0; n < good.length; n += 5) check(good.slice(0, n));
  assert.throws(() => parseProject(good.slice(0, good.length - 40)), /cortado/);
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const from = Date.now();
  for (let k = 0; k < 400; k++) {
    const b = good.slice();
    for (let i = 0; i < 5; i++) b[Math.floor(random() * b.length)] = Math.floor(random() * 256);
    check(b);
  }
  // Nothing but marks of an object, the worst case for the search.
  const wall = new Uint8Array(400000).fill(255);
  wall.set(good.slice(0, 200));
  check(wall);
  assert.ok(Date.now() - from < 8000);
});
