// Ableton Live sets (.als): compressed XML. Read from sets of Live 9, 11 and 12; the parts nobody documents are skipped.
import { ImportError, MAX_CLIPS, MAX_NOTES, neutralSong, PALETTE } from './neutral.js';

const num = (node, way, fallback = 0) => { const v = Number.parseFloat((way ? node?.path(way) : node)?.at.Value); return Number.isFinite(v) ? v : fallback; };
const word = (node, way) => node?.path(way)?.at.Value ?? '';
const yes = (node, way, fallback = false) => { const v = node?.path(way)?.at.Value; return v === undefined ? fallback : v === 'true'; };
const meterOf = (v) => ({ num: (v % 99) + 1, den: 2 ** Math.floor(v / 99) });

/** Where a beat of a clip is in its recording, in seconds. */
function clock(clip) {
  const marks = (clip.path('WarpMarkers')?.all('WarpMarker') ?? []).map((m) => [Number(m.at.BeatTime), Number(m.at.SecTime)]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b)).sort((a, b) => a[0] - b[0]);
  if (marks.length < 2) return null;
  return (beat) => {
    let i = marks.findIndex(([b]) => b > beat);
    i = i < 0 ? marks.length - 1 : Math.max(1, i);
    const [[b0, s0], [b1, s1]] = [marks[i - 1], marks[i]];
    return b1 > b0 ? s0 + ((beat - b0) * (s1 - s0)) / (b1 - b0) : s0;
  };
}

/** Stretches of content that sound between two points: one, or one for each turn of the loop. */
export function turns({ length, from, loopStart, loopEnd, loops }) {
  const span = loopEnd - loopStart;
  if (!loops || !(span > 0.01)) return [{ at: 0, from, length }];
  const out = [];
  for (let at = 0, pos = from < loopEnd ? from : loopStart; at < length - 0.001 && out.length < 4000;) {
    const part = Math.min(length - at, loopEnd - pos);
    out.push({ at, from: pos, length: part });
    at += part;
    pos = loopStart;
  }
  return out;
}

function fileOf(clip) {
  const ref = clip.path('SampleRef/FileRef');
  if (!ref) return '';
  const old = ref.one('Name')?.at.Value;
  return word(ref, 'Path') || word(ref, 'RelativePath') || old || '';
}

export function parseAls(root) {
  const set = root.name === 'Ableton' ? root.one('LiveSet') : null;
  if (!set) throw new ImportError('Ese archivo no es un proyecto de Ableton Live.');
  const song = neutralSong('Ableton Live');
  song.byTrack = true;
  song.version = /Live\s+([\d.]+)/.exec(root.at.Creator ?? '')?.[1] ?? '';
  const master = set.one('MainTrack') ?? set.one('MasterTrack');
  const mix = master?.path('DeviceChain/Mixer');
  song.bpm = num(mix, 'Tempo/Manual', 120);
  song.meter = meterOf(num(mix, 'TimeSignature/Manual', 201));
  const envelopes = (track) => track?.path('AutomationEnvelopes/Envelopes')?.all('AutomationEnvelope') ?? [];
  const points = (e) => (e.path('Automation/Events')?.kids ?? []).map((x) => ({ step: Math.max(0, Number(x.at.Time) * 4), value: x.at.Value === 'true' ? 1 : x.at.Value === 'false' ? 0 : Number(x.at.Value), raw: Number(x.at.Time) })).filter((x) => Number.isFinite(x.step) && Number.isFinite(x.value));
  const aim = (e) => e.path('EnvelopeTarget/PointeeId')?.at.Value;
  const tempoId = mix?.path('Tempo/AutomationTarget')?.at.Id;
  const speed = envelopes(master).find((e) => aim(e) === tempoId);
  if (speed) { song.tempos = points(speed).map((x) => ({ step: x.step, bpm: x.value })); if (song.tempos.length) song.bpm = song.tempos.filter((t) => t.step === 0).at(-1)?.bpm ?? song.tempos[0].bpm; }

  const list = set.one('Tracks')?.kids.filter((t) => /^(MidiTrack|AudioTrack|GroupTrack|ReturnTrack)$/.test(t.name)) ?? [];
  const groups = new Map(list.filter((t) => t.name === 'GroupTrack').map((t) => [t.at.Id, t]));
  const faderOf = (t) => num(t, 'DeviceChain/Mixer/Volume/Manual', 1);
  const muted = (t) => !yes(t, 'DeviceChain/Mixer/Speaker/Manual', true);
  const tracks = list.filter((t) => t.name === 'MidiTrack' || t.name === 'AudioTrack');
  const soloed = tracks.some((t) => yes(t, 'DeviceChain/Mixer/SoloSink'));
  let count = 0;
  let sends = 0;
  let warped = 0;

  const placeMidi = (clip, id, name, start, length) => {
    const loop = clip.one('Loop');
    const loopStart = num(loop, 'LoopStart');
    const from = loopStart + num(loop, 'StartRelative');
    const loopEnd = num(loop, 'LoopEnd');
    const all = [];
    for (const key of clip.path('Notes/KeyTracks')?.all('KeyTrack') ?? []) {
      const pitch = num(key, 'MidiKey', -1);
      if (pitch < 0 || pitch > 127) continue;
      for (const n of key.one('Notes')?.all('MidiNoteEvent') ?? []) if (n.at.IsEnabled !== 'false') all.push({ at: Number(n.at.Time), length: Number(n.at.Duration), pitch, velocity: Number(n.at.Velocity) / 127 });
    }
    const notes = [];
    for (const turn of turns({ length, from, loopStart, loopEnd, loops: yes(loop, 'LoopOn') })) {
      for (const n of all) if (n.at >= turn.from - 0.0001 && n.at < turn.from + turn.length - 0.0001 && n.length > 0) {
        const at = turn.at + n.at - turn.from;
        notes.push({ channel: id, step: at * 4, length: Math.min(n.length, length - at) * 4, pitch: n.pitch, velocity: n.velocity, pan: 0, cents: 0, tone: 0, slide: false });
      }
      if ((count += all.length) > MAX_NOTES * 4 || notes.length > MAX_NOTES) throw new ImportError('Ese proyecto tiene más notas de las que puedo abrir.');
    }
    if (!notes.length) return;
    song.patterns.push({ id: song.patterns.length, name: word(clip, 'Name') || name, length: length * 4, notes });
    song.clips.push({ pattern: song.patterns.length - 1, start: start * 4, length: length * 4, offset: 0, mute: yes(clip, 'Disabled'), lane: id });
  };

  const placeAudio = (clip, id, start, length) => {
    const file = fileOf(clip);
    if (!file) return;
    const loop = clip.one('Loop');
    const map = yes(clip, 'IsWarped') ? clock(clip) : null;
    const loopStart = num(loop, 'LoopStart');
    const beat = 60 / song.bpm;
    // Without warp the content is measured in seconds of the recording.
    const scale = map ? 1 : beat;
    const gain = num(clip, 'SampleVolume', 1);
    for (const turn of turns({ length: length * scale, from: loopStart + num(loop, 'StartRelative'), loopStart, loopEnd: num(loop, 'LoopEnd'), loops: yes(loop, 'LoopOn') })) {
      const trim = map ? map(turn.from) : turn.from;
      const heard = map ? map(turn.from + turn.length) - trim : turn.length;
      const beats = turn.length / scale;
      const speed = heard / (beats * beat); // seconds of recording for each second of song
      if (Math.abs(speed - 1) > 0.002) warped += 1;
      song.clips.push({ audio: id, file, start: (start + turn.at / scale) * 4, length: beats * 4, trim: Math.max(0, trim), speed, gain, pitch: num(clip, 'PitchCoarse') + num(clip, 'PitchFine') / 100, mute: yes(clip, 'Disabled'), lane: id });
    }
    if (song.clips.length > MAX_CLIPS) throw new ImportError('Ese proyecto tiene más clips de los que puedo abrir.');
  };

  tracks.forEach((t, id) => {
    const audio = t.name === 'AudioTrack';
    // Live puts the number of the track in front of the names it makes up, and «#» stands for it in the others.
    const name = (word(t, 'Name/UserName').replace(/^#\s*/, '') || word(t, 'Name/EffectiveName').replace(/^\d+[- ]/, '')).trim() || `Pista ${id + 1}`;
    const mixer = t.path('DeviceChain/Mixer');
    const group = groups.get(t.path('TrackGroupId')?.at.Value);
    const devices = (t.path('DeviceChain/DeviceChain/Devices') ?? t.path('DeviceChain/Devices'))?.kids ?? [];
    const nameOf = (d) => word(d, 'PluginDesc/VstPluginInfo/PlugName') || word(d, 'PluginDesc/Vst3PluginInfo/Name') || word(d, 'PluginDesc/AuPluginInfo/Name') || word(d, 'UserName') || d.name.replace(/([a-z])([A-Z])/g, '$1 $2');
    const isInstrument = (d) => /^(InstrumentGroupDevice|DrumGroupDevice|Instrument\w*|OriginalSimpler|MultiSampler|Operator|UltraAnalog|InstrumentVector|Collision|LoungeLizard|StringStudio|Drift|InstrumentMeld|DrumCell)$/.test(d.name);
    const plugged = devices.find(isInstrument) ?? (audio ? null : devices.find((d) => /Plugin/.test(d.name)));
    // A drum rack with the name of a loop is a recording cut into pads, not a drum kit.
    const sliced = /loop|_\d{2,3}_/i.test(plugged ? nameOf(plugged) : '') && !/drum|beat|kit|perc|break|hat/i.test(nameOf(plugged));
    const color = Number.parseInt(word(t, 'Color') || word(t, 'ColorIndex'), 10);
    song.channels.push({
      id, name, source: audio ? 'audio' : plugged ? 'plugin' : 'midi', plugin: plugged ? nameOf(plugged) : '', external: false, vendor: '', file: '',
      color: PALETTE[(Number.isFinite(color) ? color : id) % PALETTE.length], root: 60, gain: faderOf(t), bus: group ? faderOf(group) : 1,
      pan: Math.max(-1, Math.min(1, num(mixer, 'Pan/Manual'))), mute: muted(t) || Boolean(group && muted(group)) || (soloed && !yes(mixer, 'SoloSink')), kit: plugged?.name === 'DrumGroupDevice' && !sliced, slices: plugged?.name === 'DrumGroupDevice' && sliced, strip: '',
    });
    for (const d of devices) if (d !== plugged && d.name !== 'ProxyAudioEffectDevice') song.effects.push({ name: nameOf(d), at: name });
    sends += (mixer?.path('Sends')?.all('TrackSendHolder') ?? []).filter((s) => num(s, 'Send/Manual') > 0.01).length;
    const main = t.path('DeviceChain/MainSequencer');
    const events = (main?.path(audio ? 'Sample/ArrangerAutomation/Events' : 'ClipTimeable/ArrangerAutomation/Events')?.kids ?? []).filter((c) => /^(Midi|Audio)Clip$/.test(c.name));
    for (const c of events) {
      const start = num(c, 'CurrentStart', Number(c.at.Time));
      const length = num(c, 'CurrentEnd') - start;
      if (!(length > 0) || start < -0.001) continue;
      if (c.name === 'MidiClip') placeMidi(c, id, name, Math.max(0, start), length); else placeAudio(c, id, Math.max(0, start), length);
    }
    const volume = mixer?.path('Volume/AutomationTarget')?.at.Id;
    const pan = mixer?.path('Pan/AutomationTarget')?.at.Id;
    for (const e of envelopes(t)) {
      const param = aim(e) === volume ? 'volume' : aim(e) === pan ? 'pan' : null;
      const drawn = points(e);
      if (drawn.length > 1) song.curves.push({ param, channels: [id], master: false, over: 'gain', name: param ? `${param === 'volume' ? 'Volumen' : 'Paneo'} de ${name}` : `un control de «${name}»`, points: drawn.map(({ step, value }) => ({ step, value, hold: false })) });
    }
  });

  // A set that was never arranged: its scenes, one after another.
  if (!song.clips.length) {
    const slots = tracks.map((t) => t.path('DeviceChain/MainSequencer/ClipSlotList')?.all('ClipSlot') ?? []);
    const scenes = (set.one('Scenes') ?? set.one('SceneNames'))?.all('Scene') ?? [];
    let at = 0;
    for (let row = 0; row < Math.max(0, ...slots.map((s) => s.length)) && at < 1600; row++) {
      const clips = slots.map((s) => s[row]?.path('ClipSlot/Value')?.kids[0]).map((c) => (c && /^(Midi|Audio)Clip$/.test(c.name) ? c : null));
      if (!clips.some(Boolean)) continue;
      const lengthOf = (c) => Math.max(1, (num(c, 'Loop/LoopEnd') - num(c, 'Loop/LoopStart')) / (c.name === 'AudioClip' && !yes(c, 'IsWarped') ? 60 / song.bpm : 1));
      const length = Math.min(64, Math.max(4, Math.ceil(Math.max(...clips.filter(Boolean).map(lengthOf)) / 4 - 0.01) * 4));
      song.markers.push({ step: at * 4, text: scenes[row]?.path('Name')?.at.Value || scenes[row]?.at.Value || `Escena ${row + 1}` });
      clips.forEach((c, id) => { if (c?.name === 'MidiClip') placeMidi(c, id, song.channels[id].name, at, length); else if (c) placeAudio(c, id, at, length); });
      at += length;
    }
    if (at) song.missing.push('El proyecto no tenía arreglo, solo escenas para tocar en directo: las puse una detrás de otra.');
  }
  for (const m of set.path('Locators/Locators')?.all('Locator') ?? []) song.markers.push({ step: num(m, 'Time') * 4, text: word(m, 'Name') || `Marcador ${song.markers.length + 1}` });
  if (warped) song.missing.push('Los cambios de tempo dentro de un mismo clip de audio se simplifican: cada clip va a una sola velocidad.');
  if (sends) song.missing.push('Los envíos a las pistas de retorno (reverb y delay compartidos) no entran.');
  if (!song.channels.length) song.missing.push('El proyecto no tiene pistas de instrumento ni de audio.');
  return song;
}
