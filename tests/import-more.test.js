// Projects of Ableton Live, REAPER and DAWproject, sheet music and karaoke: small files written by hand, in the shape real ones have.
import assert from 'node:assert/strict';
import { gzipSync, deflateRawSync } from 'node:zlib';
import test from 'node:test';
import { turns } from '../js/import/als.js';
import { isProjectFile, openMusic } from '../js/import/open.js';
import { words } from '../js/import/rpp.js';
import { playOrder } from '../js/import/musicxml.js';
import { buildSong, songFiles } from '../js/import/to-project.js';
import { parseXml } from '../js/import/xml.js';
import { dawProjectXml } from '../js/dawproject.js';
import { createDemo } from '../js/demo.js';
import { normalizeProject } from '../js/project.js';
import { parseMidi } from '../js/midifile.js';
import { crc32, makeZip } from '../js/zip.js';

const bytes = (s) => new TextEncoder().encode(s);
const value = (name, v) => `<${name} Value="${v}"/>`;

// ---------- the pieces ----------

test('the XML reader understands what projects bring', () => {
  const x = parseXml('<?xml version="1.0"?><!DOCTYPE a [<!ENTITY z "z">]><!-- no --><a one="1 &gt; 0" two=\'x>y\'><b>caf&#233; &amp; m\u00e1s</b><b/><![CDATA[<raw>]]></a>');
  assert.deepEqual([x.at.one, x.at.two, x.say('b'), x.all('b').length, x.text], ['1 > 0', 'x>y', 'café & más', 2, '<raw>']);
  for (const bad of ['', '<a>', '<a></b>', 'hola']) assert.throws(() => parseXml(bad));
});

test('a loop is unrolled from any starting point', () => {
  assert.deepEqual(turns({ length: 10, from: 2, loopStart: 0, loopEnd: 4, loops: true }).map((t) => [t.at, t.from, t.length]), [[0, 2, 2], [2, 0, 4], [6, 0, 4]]);
  assert.deepEqual(turns({ length: 3, from: 1, loopStart: 0, loopEnd: 4, loops: false }), [{ at: 0, from: 1, length: 3 }]);
});

test('words of a REAPER line, with its three kinds of quotes', () => {
  assert.deepEqual(words('NAME "mi pista" 1 \'dice "hola"\' `a\'b"c` ""'), ['NAME', 'mi pista', '1', 'dice "hola"', 'a\'b"c', '']);
});

// ---------- Ableton Live ----------

const loop = (start, end, on, relative = 0) => `<Loop>${value('LoopStart', start)}${value('LoopEnd', end)}${value('StartRelative', relative)}${value('LoopOn', on)}</Loop>`;
const live = ({ clips = '', slots = '', audio = '', main = 'MainTrack' } = {}) => gzipSync(`<?xml version="1.0"?><Ableton MajorVersion="5" MinorVersion="12.0_1" Creator="Ableton Live 12.2"><LiveSet><Tracks>
 <MidiTrack Id="4"><Name>${value('EffectiveName', '1-Rhodes')}${value('UserName', '')}</Name>${value('Color', 3)}${value('TrackGroupId', -1)}<DeviceChain><Mixer><Volume>${value('Manual', 0.5)}<AutomationTarget Id="70"/></Volume><Pan>${value('Manual', -0.5)}</Pan><Speaker>${value('Manual', 'true')}</Speaker>${value('SoloSink', 'false')}</Mixer>
  <MainSequencer><ClipTimeable><ArrangerAutomation><Events>${clips}</Events></ArrangerAutomation></ClipTimeable><ClipSlotList>${slots}</ClipSlotList></MainSequencer></DeviceChain></MidiTrack>
 <AudioTrack Id="5"><Name>${value('EffectiveName', '2-Voz')}${value('UserName', 'Voz')}</Name>${value('TrackGroupId', -1)}<DeviceChain><Mixer><Volume>${value('Manual', 1)}</Volume><Speaker>${value('Manual', 'false')}</Speaker></Mixer><MainSequencer><Sample><ArrangerAutomation><Events>${audio}</Events></ArrangerAutomation></Sample></MainSequencer></DeviceChain></AudioTrack>
</Tracks><${main}><DeviceChain><Mixer><Tempo>${value('Manual', 100)}</Tempo><TimeSignature>${value('Manual', 201)}</TimeSignature></Mixer></DeviceChain></${main}>
<Locators><Locators><Locator>${value('Time', 8)}${value('Name', 'Coro')}</Locator></Locators></Locators></LiveSet></Ableton>`);
const notes = (...list) => `<Notes><KeyTracks>${list.map(([key, at, length]) => `<KeyTrack><Notes><MidiNoteEvent Time="${at}" Duration="${length}" Velocity="127"/></Notes>${value('MidiKey', key)}</KeyTrack>`).join('')}</KeyTracks></Notes>`;

test('Ableton Live: tracks, mixer, loops, markers and a recording at another speed', async () => {
  for (const main of ['MainTrack', 'MasterTrack']) {
    const { song } = await openMusic(new Uint8Array(live({
      main,
      clips: `<MidiClip Time="4">${value('CurrentStart', 4)}${value('CurrentEnd', 12)}${loop(0, 4, 'true')}${value('Name', 'riff')}${notes([60, 0, 1], [64, 3, 2])}</MidiClip>`,
      audio: `<AudioClip Time="0">${value('CurrentStart', 0)}${value('CurrentEnd', 8)}${loop(0, 8, 'false')}<SampleRef><FileRef>${value('RelativePath', 'Samples/toma.wav')}${value('Path', '/Users/x/Samples/toma.wav')}</FileRef></SampleRef><WarpMarkers><WarpMarker SecTime="0" BeatTime="0"/><WarpMarker SecTime="6" BeatTime="8"/></WarpMarkers>${value('IsWarped', 'true')}</AudioClip>`,
    })), 'x.als');
    assert.deepEqual([song.app, song.version, song.bpm, song.meter], ['Ableton Live', '12.2', 100, { num: 4, den: 4 }]);
    assert.deepEqual(song.channels.map((c) => [c.name, c.gain, c.pan, c.mute]), [['Rhodes', 0.5, -0.5, false], ['Voz', 1, 0, true]]);
    // Two turns of a four beat loop; what rings past the end of the clip is cut there.
    assert.deepEqual(song.patterns[0].notes.map((n) => [n.step, n.length, n.pitch]).sort((a, b) => a[0] - b[0]), [[0, 4, 60], [12, 8, 64], [16, 4, 60], [28, 4, 64]]);
    assert.deepEqual(song.markers, [{ step: 32, text: 'Coro' }]);
    const clip = song.clips.find((c) => c.audio === 1);
    // Eight beats at 100 BPM are 4.8 s and hold 6 s of recording.
    assert.ok(Math.abs(clip.speed - 1.25) < 1e-9);
    const key = songFiles(song)[0].key;
    const { project } = buildSong(song, { takes: new Map([[key, { id: 't1', name: 'toma', seconds: 6 }]]) });
    const region = normalizeProject(project).clips.find((c) => c.takes);
    assert.deepEqual([region.length, region.warp.bpm, region.warp.follow], [32, 80, true]);
  }
});

test('Ableton Live: a set with scenes and no arrangement is laid out in order', async () => {
  const slot = (key) => `<ClipSlot><ClipSlot><Value><MidiClip Time="0">${loop(0, 4, 'true')}${notes([key, 0, 1])}</MidiClip></Value></ClipSlot></ClipSlot>`;
  const { song } = await openMusic(new Uint8Array(live({ slots: slot(60) + '<ClipSlot><ClipSlot><Value/></ClipSlot></ClipSlot>' + slot(67) })));
  assert.deepEqual(song.clips.map((c) => [c.start, c.length]), [[0, 16], [16, 16]]);
  assert.match(song.missing.join(' '), /escenas/);
});

// ---------- REAPER ----------

const RPP = `<REAPER_PROJECT 0.1 "7.61/win64" 1700000000
  TEMPO 120 4 4
  MARKER 1 4 Coro 0 0
  MARKER 2 8 Zona 1 0
  MARKER 2 12 "" 1
  <TRACK {A}
    NAME Grupo
    VOLPAN 0.5 0 -1
    MUTESOLO 0 0 0
    ISBUS 1 1
  >
  <TRACK {B}
    NAME "Bajo sub"
    PEAKCOL 16777471
    VOLPAN 0.8 0.25 -1
    MUTESOLO 0 0 0
    ISBUS 2 -1
    <FXCHAIN
      <VST "VSTi: Serum (Xfer Records)" Serum.dll 0 "" 1
        ZXZlZQ==
      >
      <VST "VST: ReaComp (Cockos)" reacomp.dll 0 "" 2
      >
    >
    <ITEM
      POSITION 2
      LENGTH 4
      LOOP 1
      NAME linea
      <SOURCE MIDI
        HASDATA 1 960 QN
        E 0 90 24 7f
        E 960 80 24 00
        e 960 90 26 40
        E 480 90 26 00
        E 1440 b0 7b 00
      >
    >
    <ITEM
      POSITION 8
      LENGTH 3
      LOOP 1
      PLAYRATE 1.5 1 0 -1
      SOFFS 0.5
      <SOURCE WAVE
        FILE "audio/golpe uno.wav"
      >
    >
  >
>`;

test('REAPER: folders, plugins, MIDI that repeats and audio with its speed', async () => {
  const { song } = await openMusic(bytes(RPP), 'x.rpp');
  assert.deepEqual([song.app, song.version, song.bpm], ['REAPER', '7.61', 120]);
  assert.deepEqual(song.markers.map((m) => [m.step, m.text]), [[32, 'Coro'], [64, 'Zona']]);
  assert.equal(song.channels.length, 1);
  const [c] = song.channels;
  assert.deepEqual([c.name, c.plugin, c.gain, c.bus, c.pan, c.color], ['Bajo sub', 'Serum (Xfer Records)', 0.8, 0.5, 0.25, '#ff0000']);
  assert.deepEqual(song.effects, [{ name: 'ReaComp (Cockos)', at: 'Bajo sub' }]);
  // The source lasts 4 beats and the item 8: it plays twice.
  assert.deepEqual(song.patterns[0].notes.map((n) => [n.step, n.length, n.pitch]), [[0, 4, 36], [8, 2, 38], [16, 4, 36], [24, 2, 38]]);
  const audio = song.clips.find((x) => x.audio !== undefined);
  assert.deepEqual([audio.start, audio.length, audio.trim, audio.speed, audio.loops], [64, 24, 0.5, 1.5, true]);
  // Two seconds of recording from 0.5 s are heard in one; the rest of the clip starts the file again.
  const { project } = buildSong(song, { takes: new Map([[songFiles(song)[0].key, { id: 't1', name: 'golpe', seconds: 2 }]]) });
  assert.deepEqual(project.clips.filter((x) => x.takes).map((x) => [x.start, x.length, x.trimMs]), [[64, 8, 500], [72, 11, 0], [83, 6, 0]]);
});

test('REAPER: changes of tempo move everything that comes after', async () => {
  const text = RPP.replace('  TEMPO 120 4 4', '  TEMPO 120 4 4\n  <TEMPOENVEX\n    PT 0 120 1\n    PT 2 60 1\n  >');
  const { song } = await openMusic(bytes(text));
  // Marker at 4 s: four beats at 120 and two more at 60.
  assert.equal(song.markers[0].step, 24);
});

// ---------- DAWproject ----------

test('a DAWproject written here opens here with the same notes', async () => {
  const p = createDemo();
  const { project, metadata } = dawProjectXml(p, [], { version: '9' });
  const { song } = await openMusic(new Uint8Array(await makeZip([{ name: 'project.xml', data: project }, { name: 'metadata.xml', data: metadata }]).arrayBuffer()), 'x.dawproject');
  assert.equal(song.app, 'DAWproject de Nova DAW');
  assert.equal(song.bpm, p.bpm);
  const written = (project.match(/<Note /g) ?? []).length;
  assert.equal(song.patterns.reduce((n, x) => n + x.notes.length, 0), written);
  assert.equal(song.markers.length, p.sections.length);
});

test('DAWproject: clips inside clips, seconds, warps and decibels', async () => {
  const xml = `<Project version="1.0"><Application name="Bitwig Studio" version="5.2"/><Transport><Tempo unit="bpm" value="120"/></Transport>
  <Structure><Track id="t1" name="Voz" contentType="audio"><Channel role="regular"><Mute value="false"/><Pan unit="normalized" value="0.75"/><Volume unit="decibel" value="-6.0206" id="v1"/></Channel></Track>
  <Track id="m" contentType="audio notes"><Channel role="master"/></Track></Structure>
  <Arrangement><Lanes timeUnit="beats"><Lanes track="t1"><Clips><Clip time="4" duration="8" playStart="0" loopStart="0" loopEnd="4">
    <Clips><Clip time="0" duration="4" contentTimeUnit="beats" playStart="1"><Warps contentTimeUnit="seconds" timeUnit="beats"><Audio duration="10" sampleRate="48000" channels="2"><File path="audio/v.wav"/></Audio><Warp time="0" contentTime="0"/><Warp time="8" contentTime="8"/></Warps></Clip></Clips>
  </Clip></Clips><Points unit="linear"><Target parameter="v1"/><RealPoint time="0" value="1"/><RealPoint time="4" value="0.5"/></Points></Lanes></Lanes></Arrangement></Project>`;
  // Packed as other programs do, with compression.
  const data = bytes(xml);
  const packed = deflateRawSync(data);
  const zip = new Uint8Array(await makeZip([{ name: 'project.xml', data: packed }]).arrayBuffer());
  const v = new DataView(zip.buffer);
  const central = v.getUint32(zip.length - 6, true);
  for (const [at, base] of [[8, 14], [central + 10, central + 16]]) { v.setUint16(at, 8, true); v.setUint32(base, crc32(data), true); v.setUint32(base + 8, data.length, true); }
  const { song } = await openMusic(zip, 'x.dawproject');
  assert.ok(Math.abs(song.channels[0].gain - 0.5) < 1e-4);
  assert.equal(song.channels[0].pan, 0.5);
  // The loop plays the inner clip twice, each time from its second beat, at half the speed the song has.
  assert.deepEqual(song.clips.map((c) => [c.start, c.length, c.trim, c.speed]), [[16, 16, 1, 2], [32, 16, 1, 2]]);
  assert.deepEqual(song.curves[0].points.map((x) => [x.step, x.value]), [[0, 1], [16, 0.5]]);
});

// ---------- sheet music ----------

const note = (step, octave, duration, extra = '') => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration>${extra}</note>`;
const score = (measures) => bytes(`<score-partwise version="4.0"><work><work-title>Nana</work-title></work><part-list><score-part id="P1"><part-name>Flute</part-name><midi-instrument id="i"><midi-channel>1</midi-channel><midi-program>74</midi-program></midi-instrument></score-part></part-list><part id="P1">${measures.map((m, i) => `<measure number="${i + 1}">${m}</measure>`).join('')}</part></score-partwise>`);
const FIRST = '<attributes><divisions>2</divisions><key><fifths>-1</fifths><mode>minor</mode></key><time><beats>3</beats><beat-type>4</beat-type></time></attributes><direction><sound tempo="90"/></direction>';

test('sheet music: chords, ties, voices, words and repeats', async () => {
  const { midi } = await openMusic(score([
    `${FIRST}${note('C', 4, 2, '<lyric><syllabic>single</syllabic><text>Duer</text></lyric>')}${note('E', 4, 2).replace('<note>', '<note><chord/>')}${note('G', 4, 4, '<tie type="start"/>')}<backup><duration>6</duration></backup>${note('C', 3, 6)}`,
    `${note('G', 4, 2, '<tie type="stop"/>')}<note><rest/><duration>4</duration></note><barline><repeat direction="backward"/></barline>`,
  ]), 'x.musicxml');
  assert.deepEqual([midi.name, midi.key, midi.meters, midi.tempos], ['Nana', { sharps: -1, minor: true }, [{ step: 0, num: 3, den: 4 }], [{ step: 0, bpm: 90 }, { step: 24, bpm: 90 }]]);
  const [t] = midi.tracks;
  assert.equal(t.program, 73);
  assert.deepEqual(t.notes.slice(0, 4).map((n) => [n.step, n.length, n.pitch, n.syl]), [[0, 12, 48, undefined], [0, 4, 60, 'Duer'], [0, 4, 64, undefined], [4, 12, 67, undefined]]);
  assert.equal(t.notes.length, 8); // the repeat
  assert.equal(midi.end, 48);
});

test('first and second endings are played in their turn', () => {
  const bar = (inside = '') => parseXml(`<measure>${inside}</measure>`);
  const order = playOrder([
    bar(), bar('<barline><repeat direction="forward"/></barline>'),
    bar('<barline><ending number="1" type="start"/></barline><barline><ending number="1" type="stop"/><repeat direction="backward"/></barline>'),
    bar('<barline><ending number="2" type="start"/></barline><barline><ending number="2" type="stop"/></barline>'), bar(),
  ]);
  assert.deepEqual(order, [0, 1, 2, 1, 3, 4]);
  assert.deepEqual(playOrder([bar(), bar()]), [0, 1]);
  assert.deepEqual(playOrder([bar('<barline><repeat direction="backward" times="3"/></barline>'), bar()]), [0, 0, 0, 1]);
});

// ---------- MIDI of other places ----------

const chunk = (id, body) => [...bytes(id), 0, 0, body.length >> 8, body.length & 255, ...body];
const midi = (format, division, ...tracks) => Uint8Array.from([...chunk('MThd', [0, format, 0, tracks.length, division >> 8, division & 255]), ...tracks.flatMap((t) => chunk('MTrk', [...t, 0, 0xff, 0x2f, 0]))]);
const says = (at, type, s) => [at, 0xff, type, bytes(s).length, ...bytes(s)];

test('karaoke: the words of their own track go to the melody', () => {
  const m = parseMidi(midi(1, 24,
    [...says(0, 1, '@KMIDI KARAOKE FILE'), ...says(0, 1, '@TCumpleaños'), ...says(0, 1, '\\Cum'), ...says(24, 1, 'ple'), ...says(24, 1, 'a'), ...says(24, 1, 'ños '), ...says(24, 1, '/fe')],
    [0, 0x90, 60, 90, 20, 60, 0, 4, 62, 90, 20, 62, 0, 4, 64, 90, 20, 64, 0, 4, 65, 90, 20, 65, 0, 4, 67, 90, 20, 67, 0],
    [0, 0x91, 40, 90, 96, 40, 0]));
  assert.equal(m.name, 'Cumpleaños');
  assert.deepEqual(m.tracks[0].notes.map((n) => n.syl), ['Cum', 'ple', 'a', 'ños', 'fe']);
  assert.ok(m.tracks[1].notes.every((n) => !n.syl));
});

test('MIDI in video time, with loose songs inside, or wrapped in a box', () => {
  const one = [0, 0x90, 60, 90, 40, 60, 0];
  // 25 frames of 40 parts: a thousand ticks per second, eight steps.
  assert.equal(parseMidi(midi(0, 0xe728, [...one.slice(0, 4), 0x87, 0x68, 60, 0])).tracks[0].notes[0].length, 8);
  assert.deepEqual(parseMidi(midi(2, 24, one, one)).tracks.map((t) => t.notes[0].step), [0, 16]);
  const inner = midi(0, 24, one);
  const box = Uint8Array.from([...bytes('RIFF'), 0, 0, 0, 0, ...bytes('RMID'), ...bytes('LIST'), 3, 0, 0, 0, 1, 2, 3, 0, ...bytes('data'), inner.length, 0, 0, 0, ...inner]);
  assert.equal(parseMidi(box).tracks[0].notes.length, 1);
});

// ---------- the door ----------

test('a zip with a project and its sounds opens as one', async () => {
  const { song } = await openMusic(new Uint8Array(await makeZip([{ name: 'tema/audio/golpe uno.wav', data: 'x' }, { name: 'tema/x.rpp', data: RPP }]).arrayBuffer()), 'tema.zip');
  assert.equal(song.app, 'REAPER');
  assert.deepEqual([...song.media.keys()], ['tema/audio/golpe uno.wav']);
  assert.equal((await [...song.media.values()][0]()).length, 1);
});

test('files that cannot be opened say how to bring that song', async () => {
  const junk = new Uint8Array(64).fill(9);
  await assert.rejects(openMusic(junk, 'a.logicx'), /Logic Pro/);
  await assert.rejects(openMusic(junk, 'a.ptx'), /Pro Tools/);
  await assert.rejects(openMusic(junk, 'a.bin'), /Ableton Live/);
  await assert.rejects(openMusic(gzipSync('<Ableton><LiveSet>'), 'a.als'), /dañado/);
  await assert.rejects(openMusic(new Uint8Array(await makeZip([{ name: 'a.wav', data: 'x' }]).arrayBuffer()), 'a.zip'), /ningún proyecto/);
  assert.ok(isProjectFile({ name: 'x.ALS' }) && isProjectFile({ name: 'x.ptx' }) && !isProjectFile({ name: 'x.wav' }));
});
