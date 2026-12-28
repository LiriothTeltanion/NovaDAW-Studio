// What the app writes for other programs opens again with the readers of the app, with the same music.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemo } from '../js/demo.js';
import { quoted, reaperProject } from '../js/export-reaper.js';
import { figures, musicXml } from '../js/export-score.js';
import { openMusic } from '../js/import/open.js';
import { words } from '../js/import/rpp.js';
import { arrangedNotes, parseMidi, projectToMidi } from '../js/midifile.js';
import { songSteps } from '../js/project.js';

const p = createDemo();
const end = songSteps(p);
const played = p.tracks.filter((t) => t.type !== 'audio').map((t) => ({ t, notes: arrangedNotes(p, t) })).filter((x) => x.notes.length);
const open = (s, name) => openMusic(new TextEncoder().encode(s), name);

test('the project for REAPER keeps every note, the sections and the audio in place', async () => {
  const { song } = await open(reaperProject(p, [{ track: p.tracks[0], name: '01-a b.wav', seconds: 12.5 }]), 'x.rpp');
  assert.equal(song.bpm, p.bpm);
  assert.deepEqual(song.markers.map((m) => [Math.round(m.step), m.text]), p.sections.map((s) => [s.start, s.label]));
  assert.equal(song.patterns.reduce((n, x) => n + x.notes.length, 0), played.reduce((n, x) => n + x.notes.length, 0));
  assert.equal(song.clips.find((c) => c.audio !== undefined).file, 'audio\\01-a b.wav');
  assert.ok(song.channels.filter((c) => /\(notas\)$/.test(c.name)).every((c) => c.mute));
  for (const s of ['a', 'di "a"', `"'`, `"'\``]) assert.equal(words(`X ${quoted(s)}`)[1], s === `"'\`` ? `"''` : s);
});

test('the score fills every bar and its notes are the ones of the song', async () => {
  const xml = musicXml(p);
  for (const m of xml.matchAll(/<measure .*?<\/measure>/gs)) {
    const total = [...m[0].matchAll(/<note>(?!<chord).*?<duration>(\d+)<\/duration>/gs)].reduce((n, x) => n + Number(x[1]), 0);
    assert.equal(total, 16, m[0].slice(0, 200));
  }
  const { midi } = await open(xml, 'x.musicxml');
  const synths = played.filter((x) => x.t.type === 'synth');
  assert.equal(midi.tracks.filter((t) => t.channel !== 9).length, synths.length);
  synths.forEach(({ notes }, i) => {
    const want = new Set(notes.map((n) => `${Math.round(n.step)}|${n.pitch}`));
    const got = new Set(midi.tracks[i].notes.map((n) => `${n.step}|${n.pitch}`));
    assert.deepEqual([...got].sort(), [...want].sort());
  });
  assert.deepEqual(midi.markers.map((m) => m.text), p.sections.map((s) => s.label));
  assert.equal(midi.tempos[0].bpm, p.bpm);
});

test('lengths are written as a musician would read them', () => {
  assert.deepEqual(figures(0, 16).map((f) => f.size), [16]);
  assert.deepEqual(figures(2, 4).map((f) => f.size), [2, 2]);
  assert.deepEqual(figures(12, 8).map((f) => f.size), [4, 4]);
  assert.deepEqual(figures(4, 12).map((f) => f.size), [8, 4]);
  assert.equal(figures(3, 40).reduce((n, f) => n + f.size, 0), 40);
});

test('one MIDI per track holds that track alone', () => {
  const { t, notes } = played[0];
  const m = parseMidi(projectToMidi(p, end, { only: t }));
  assert.equal(m.tracks.length, 1);
  assert.equal(m.tracks[0].notes.length, notes.length);
});

/** Channel messages of a file: [tick, status, a, b]. */
function wheels(bytes) {
  const out = [];
  for (let i = 0; i + 2 < bytes.length; i++) if ((bytes[i] & 0xf0) === 0xe0 && bytes[i - 1] === 0 && bytes[i + 1] < 128 && bytes[i + 2] < 128) out.push([bytes[i] & 15, (bytes[i + 2] << 7) | bytes[i + 1]]);
  return out;
}

test('the tuning of a track travels in its MIDI, one channel for each deviation', () => {
  const q = structuredClone(p);
  const t = q.tracks.find((x) => x.type === 'synth' && arrangedNotes(q, x).length);
  const pitches = new Set(arrangedNotes(q, t).map((n) => n.pitch % 12));
  const low = [...pitches][0];
  t.tuning = { id: 'x', name: 'x', cents: Array.from({ length: 12 }, (_, i) => (i === low ? -50 : 0)) };
  const file = projectToMidi(q, end, { only: t });
  assert.ok(wheels(file).some(([, v]) => v === 6144), 'half a semitone down is a quarter of the wheel');
  const parts = parseMidi(file).tracks;
  const down = parts.filter((x) => x.notes.every((n) => n.pitch % 12 === low));
  assert.equal(down.length, 1);
  assert.equal(parts.reduce((n, x) => n + x.notes.length, 0), arrangedNotes(q, t).length);
  // Without tuning nothing changes.
  assert.equal(wheels(projectToMidi(p, end, { only: p.tracks.find((x) => x.id === t.id) })).length, 0);
});
