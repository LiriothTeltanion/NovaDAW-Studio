// Projects of FL Studio, written here byte by byte: no real project is part of the repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseProject } from '../js/import/index.js';
import { parseFlp } from '../js/import/flp.js';
import { ImportError } from '../js/import/neutral.js';
import { buildSong, matchFiles, resolveSlides, songFiles, songRows } from '../js/import/to-project.js';
import { describeProject, reportText } from '../js/import/report.js';
import { MAX_TRACKS, normalizeProject, PATTERN_IDS } from '../js/project.js';

// ---------- a tiny writer ----------
const le = (n, v) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * i)) & 255);
const f32 = (v) => [...new Uint8Array(new Float32Array([v]).buffer)];
const f64 = (v) => [...new Uint8Array(new Float64Array([v]).buffer)];
const utf16 = (t) => [...t].flatMap((c) => le(2, c.charCodeAt(0))).concat(0, 0);
const num = (id, v) => [id, ...le(id < 64 ? 1 : id < 128 ? 2 : id === 172 ? 3 : 4, v)];
const data = (id, bytes) => { const size = []; let n = bytes.length; do { size.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n); return [id, ...size, ...bytes]; };
const text = (id, t) => data(id, utf16(t));
const PPQ = 96;
const file = (...events) => { const body = events.flat(); return new Uint8Array([...'FLhd'].map((c) => c.charCodeAt(0)).concat(le(4, 6), le(2, 0), le(2, 1), le(2, PPQ), [...'FLdt'].map((c) => c.charCodeAt(0)), le(4, body.length), body)); };
const note = (o) => [...le(4, o.at * 24), ...le(2, 0x4000 | (o.slide ? 8 : 0)), ...le(2, o.channel ?? 0), ...le(4, (o.length ?? 1) * 24), ...le(2, o.pitch ?? 60), ...le(2, 0), o.fine ?? 120, 0, 64, 0, o.pan ?? 64, o.velocity ?? 100, 128, 128];
const channel = (id, name, o = {}) => [num(64, id), num(21, o.type ?? 0), num(0, o.off ? 0 : 1), text(201, o.plugin ?? ''), text(192, name), ...(o.sample ? [text(196, o.sample)] : []), ...(o.color ? [num(128, o.color)] : []), data(219, [...le(4, o.pan ?? 6400), ...le(4, o.volume ?? 10000)]), ...(o.insert ? [num(22, o.insert)] : [])].flat();
const pattern = (id, name, notes) => [num(65, id), text(193, name), data(224, notes.flatMap(note))].flat();
const clip = (o, size = 60) => { const b = [...le(4, o.at * 24), ...le(2, 20480), ...le(2, o.audio !== undefined ? o.audio : 20480 + o.pattern), ...le(4, o.length * 24), ...le(2, 499 - (o.lane ?? 0)), ...le(2, 0), ...le(2, 0x78), ...le(2, o.mute ? 0x2040 : 0x40), ...le(4, 0), ...(o.trim !== undefined ? f32(o.trim) : le(4, o.from !== undefined ? o.from * 24 : 0xffffffff)), ...le(4, 0xffffffff)]; return [...b, ...new Array(size - b.length).fill(0)]; };
const start = (version = '21.0.3.3517', bpm = 128) => [data(199, [...version].map((c) => c.charCodeAt(0)).concat(0)), num(28, 1), num(17, 4), num(18, 4), num(11, 0), num(156, bpm * 1000)].flat();
const steps = (list, o = {}) => list.map((at) => ({ at, length: 0, ...o }));
const beat = (...more) => file(start(), text(194, 'Prueba'),
  channel(0, 'Kick', { sample: '%Datos%\\Bombo 1.wav', color: 0x3050e0 }), channel(1, 'Lead', { plugin: 'Sytrus', type: 2, volume: 8000, pan: 9600 }),
  pattern(1, 'Base', steps([0, 4, 8, 12])), pattern(2, 'Melodía', [{ at: 0, length: 4, channel: 1, pitch: 72, velocity: 64, pan: 128 }, { at: 4, length: 4, channel: 1, pitch: 74 }]),
  num(99, 0), ...more);
const onsets = (p, name) => { const t = p.tracks.find((x) => x.name === name); return p.clips.filter((c) => c.track === t.id && !c.mute).flatMap((c) => { const q = p.patterns[c.pattern]; const span = q.bars * 16; const out = []; for (let zero = c.start - c.offset; zero < c.start + c.length; zero += span) { for (const n of q.notes[t.id] ?? []) out.push(zero + n.step); (q.drums[t.id] ?? []).forEach((v, s) => v > 0 && out.push(zero + s)); } return out.filter((s) => s >= c.start && s < c.start + c.length); }).sort((a, b) => a - b); };

test('A project keeps tempo, names, colours, notes and arrangement', () => {
  const song = parseFlp(beat(data(233, [...clip({ pattern: 1, at: 0, length: 32 }), ...clip({ pattern: 2, at: 16, length: 16, lane: 1 })])));
  assert.equal(song.bpm, 128);
  assert.equal(song.name, 'Prueba');
  assert.deepEqual(song.patterns.map((p) => [p.name, p.notes.length]), [['Base', 4], ['Melodía', 2]]);
  const { project, report } = buildSong(song);
  const p = normalizeProject(project);
  const [kick, lead] = p.tracks;
  assert.equal(p.bpm, 128);
  assert.deepEqual([kick.name, kick.kind, kick.color], ['Kick', 'kick', '#e05030']);
  assert.equal(lead.kind, 'lead');
  assert.equal(lead.mixer.pan, 0.5);
  assert.ok(lead.mixer.volume < 0.75 && lead.mixer.volume > 0.1);
  assert.deepEqual(onsets(p, 'Kick'), [0, 4, 8, 12, 16, 20, 24, 28]);
  assert.deepEqual(onsets(p, 'Lead'), [16, 20]);
  const first = Object.values(p.patterns).flatMap((x) => x.notes[lead.id] ?? [])[0];
  assert.deepEqual([first.pitch, first.velocity, first.x.pan], [72, 0.5, 1]);
  assert.equal(report.count.in, 6);
  assert.match(describeProject(report).came.join(' '), /Todas las notas y golpes: 6/);
});

test('Every size of playlist item is understood, and offsets and mutes are kept', () => {
  for (const [version, size] of [['11.0.4', 32], ['20.8.4', 32], ['21.0.3', 60], ['24.1.1', 80], ['25.1.6', 88]]) {
    const top = Number(version.split('.')[0]) > 12 ? 0 : 301;
    const wide = version !== '11.0.4';
    const name = (id, t) => (wide ? text(id, t) : data(id, [...t].map((c) => c.charCodeAt(0)).concat(0)));
    const song = parseFlp(file(start(version), num(64, 0), num(21, 0), name(192, 'Kick'), num(65, 1), name(193, 'Base'), data(224, steps([0, 4]).flatMap(note)), num(99, 0), data(233, [...clip({ pattern: 1, at: 16, length: 8, from: 4, lane: top }, size), ...clip({ pattern: 1, at: 32, length: 16, mute: true, lane: top + 3 }, size)])));
    assert.deepEqual(song.clips.map((c) => [c.start, c.length, c.offset, c.mute, c.lane]), [[16, 8, 4, false, 0], [32, 16, 0, true, 3]], version);
    assert.equal(song.patterns[0].name, 'Base');
  }
});

test('Slides bend the note underneath and leave the new note ringing', () => {
  const base = { voice: 0, velocity: 1, cents: 0, pan: 0, tone: 0 };
  const { notes, slid, stray } = resolveSlides([{ ...base, step: 0, length: 8, pitch: 60, slide: false }, { ...base, step: 2, length: 2, pitch: 67, slide: true }, { ...base, step: 30, length: 2, pitch: 67, slide: true }]);
  assert.deepEqual([slid, stray], [1, 1]);
  assert.deepEqual(notes.map((n) => [n.step, n.length, n.pitch, n.fall]), [[0, 4, 60, 700], [4, 4, 67, 0]]);
});

test('A drum that plays a tune is not turned into a drum', () => {
  const tune = [36, 38, 40, 41, 43, 45].map((pitch, i) => ({ at: i * 2, length: 2, pitch }));
  const [row] = songRows(parseFlp(file(start(), channel(0, 'Kick 808', { sample: 'a.wav' }), pattern(1, 'Bajo', tune))));
  assert.equal(row.kind, 'bass');
});

test('Two different sounds at once on a sampler use two tracks; nothing is lost', () => {
  const song = parseFlp(file(start(), channel(0, 'Snare', { sample: 'a.wav' }), pattern(1, '', [...steps([0, 8]), ...steps([0], { pitch: 65 })])));
  const { project, report } = buildSong(song);
  assert.deepEqual(project.tracks.map((t) => [t.name, t.kind]), [['Snare', 'snare'], ['Snare (2)', 'snare']]);
  assert.equal(report.count.in, 3);
  assert.ok(report.laid);
});

test('Long patterns are split and many patterns share letters without losing a note', () => {
  const long = parseFlp(file(start(), channel(0, 'Kick', { sample: 'k.wav' }), pattern(1, 'Todo', steps(Array.from({ length: 80 }, (_, i) => i * 4))), num(99, 0), data(233, clip({ pattern: 1, at: 0, length: 320 }))));
  const a = buildSong(long);
  assert.ok(Object.values(a.project.patterns).every((x) => x.bars <= 8));
  assert.deepEqual(onsets(a.project, 'Kick'), Array.from({ length: 80 }, (_, i) => i * 4));

  const names = Array.from({ length: 40 }, (_, i) => i);
  const many = parseFlp(file(start(), ...names.map((i) => channel(i, `Synth ${i}`, { type: 2, plugin: 'Sytrus' })), ...names.map((i) => pattern(i + 1, `P${i}`, [{ at: i % 16, channel: i, pitch: 60 + (i % 12) }])), num(99, 0), data(233, names.flatMap((i) => clip({ pattern: i + 1, at: i * 16, length: 16, lane: i })))));
  const b = buildSong(many);
  assert.ok(Object.keys(b.project.patterns).length <= PATTERN_IDS.length);
  for (const i of names) assert.deepEqual(onsets(b.project, `Synth ${i}`), [i * 16 + (i % 16)]);
  assert.match(describeProject(b.report).changed.join(' '), /comparten letra/);
});

test('More instruments than tracks share them, and the report says which', () => {
  const ids = Array.from({ length: 60 }, (_, i) => i);
  const { project, report } = buildSong(parseFlp(file(start(), ...ids.map((i) => channel(i, `Synth ${i}`, { type: 2, plugin: 'Sytrus' })), pattern(1, 'Todos', ids.map((i) => ({ at: i % 16, channel: i, pitch: 40 + i }))))));
  assert.ok(project.tracks.length <= MAX_TRACKS);
  assert.equal(report.joined.length, 12);
  assert.equal(report.count.in, 60);
  assert.match(describeProject(report).changed.join(' '), /comparte la pista/);
});

test('Audio clips wait for their file and are placed when it comes', () => {
  const song = parseFlp(file(start(), channel(0, 'Voz', { type: 4, sample: 'D:\\Cosas\\Voz final.wv' }), num(99, 0), data(233, clip({ audio: 0, at: 32, length: 16, trim: 500 }))));
  const needs = songFiles(song);
  assert.deepEqual(needs.map((f) => [f.file, f.uses]), [['Voz final.wv', 1]]);
  const without = buildSong(song);
  assert.equal(without.report.audioOut, 1);
  assert.equal(without.project.notes.length, 1);
  assert.match(describeProject(without.report).missing.join(' '), /«Voz final\.wv»/);
  // The same recording converted to WAV is also good.
  const pairs = matchFiles(needs, [{ name: 'otra.wav' }, { name: 'VOZ FINAL.WAV' }]);
  assert.equal(pairs.size, 1);
  const { project, report } = buildSong(song, { takes: new Map([[needs[0].key, { id: 'take1', name: 'Voz final', seconds: 30 }]]) });
  assert.deepEqual([report.audioIn, report.audioOut], [1, 0]);
  const p = normalizeProject(project);
  assert.equal(p.tracks[0].kind, 'mic');
  assert.deepEqual([p.clips[0].start, p.clips[0].trimMs, p.clips[0].active], [32, 500, 'take1']);
});

test('A sampler plays its own recording once the file is there', () => {
  const song = parseFlp(file(start(), channel(0, 'Kick', { sample: 'k.wav' }), channel(1, 'Pad', { sample: 'p.wav' }), pattern(1, '', [...steps([0, 8]), { at: 0, length: 16, channel: 1, pitch: 60 }, { at: 0, length: 16, channel: 1, pitch: 64 }])));
  const { project } = buildSong(song, { takes: new Map([['k.wav', { id: 'k', name: 'k', seconds: 1 }], ['p.wav', { id: 'p', name: 'p', seconds: 2 }]]) });
  const p = normalizeProject(project);
  assert.equal(p.tracks[0].drumParams.sample, 'k');
  assert.deepEqual([p.tracks[1].synth.engine, p.tracks[1].synth.sample, p.tracks[1].synth.root], ['sampler', 'p', 60]);
});

test('Drawn volume becomes a curve and moving tempo is reported', () => {
  const points = (...list) => [...new Array(17).fill(0), ...le(4, list.length), ...list.flatMap(([d, v]) => [...f64(d), ...f64(v), ...f32(0), 0, 0, 0, 0])];
  const link = (from, param, to) => data(227, [...le(2, 0), ...le(2, from), ...le(4, 0), ...le(2, param), ...le(2, to), ...le(8, 0)]);
  const song = parseFlp(file(start(), channel(0, 'Pad', { type: 2, plugin: 'Sytrus' }), channel(1, 'Volumen', { type: 5, pan: 0, volume: 12800 }), data(234, points([0, 0], [4, 1])), channel(2, 'Tempo', { type: 5, pan: 0, volume: 12800 }), data(234, points([0, 0.2], [4, 0.3])),
    link(1, 0, 0), link(2, 5, 0x4000), pattern(1, '', [{ at: 0, length: 16 }]), num(99, 0), data(233, [...clip({ pattern: 1, at: 0, length: 16 }), ...clip({ audio: 1, at: 0, length: 16, lane: 1 }), ...clip({ audio: 2, at: 0, length: 16, lane: 2 })])));
  const { project, report } = buildSong(song);
  assert.equal(project.curves.length, 1);
  assert.match(project.curves[0].target, /\.volume$/);
  assert.equal(project.curves[0].points[0].value, 0);
  assert.deepEqual([Math.round(song.tempos[0].bpm), Math.round(song.tempos[1].bpm)], [112, 164]);
  assert.match(describeProject(report).changed.join(' '), /cambia de tempo/);
});

test('A copy saved without registering keeps the music and asks for the tempo', () => {
  const song = parseFlp(file(data(199, [...'21.0.3'].map((c) => c.charCodeAt(0)).concat(0)), num(28, 0), num(17, 200), num(156, 3000000000), num(64, 40000), num(21, 99), text(192, 'Kick'), text(196, 'k.wav'), num(65, 51234), text(193, 'Base'), data(224, steps([0, 8]).flatMap(note)), num(99, 777), data(233, clip({ pattern: 1, at: 0, length: 16 }))));
  assert.ok(song.masked);
  assert.equal(song.bpm, null);
  assert.equal(song.clips.length, 1);
  assert.equal(buildSong(song, { bpm: 140 }).project.bpm, 140);
  assert.match(describeProject(buildSong(song).report).changed.join(' '), /sin registrar/);
});

test('Files that are cut, empty or something else give a clear message, never a crash', () => {
  const good = beat(data(233, clip({ pattern: 1, at: 0, length: 32 })));
  for (const bad of [new Uint8Array(0), new Uint8Array(300).fill(255), good.slice(0, 20), new Uint8Array([0x50, 0x4b, 3, 4, 0, 0])]) assert.throws(() => parseProject(bad), (e) => e instanceof ImportError && e.message.length > 20);
  for (let n = 30; n < good.length; n += 7) {
    const song = parseProject(good.slice(0, n));
    assert.ok(song.damaged);
    assert.ok(describeProject(buildSong(song).report).missing[0].includes('incompleto'));
  }
  // Random damage: whatever comes out must still be a song or a clear message.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 300; k++) {
    const b = good.slice();
    for (let i = 0; i < 6; i++) b[Math.floor(random() * b.length)] = Math.floor(random() * 256);
    try { normalizeProject(buildSong(parseProject(b)).project); } catch (e) { assert.ok(e instanceof ImportError, e.stack); }
  }
});

test('The report file names everything', () => {
  const { report } = buildSong(parseFlp(beat(data(233, clip({ pattern: 1, at: 0, length: 32 })), text(204, 'Bus'), data(236, new Array(12).fill(0)))));
  const out = reportText(report, 'Prueba');
  for (const part of ['Qué entró', 'Pistas', 'Lead: era Sytrus', 'Bombo 1.wav: falta']) assert.ok(out.includes(part), part);
});
