// DAWproject: the open exchange format of Bitwig Studio, Studio One, Cubase and this studio. Clips can live inside clips.
import { ImportError, MAX_CLIPS, MAX_NOTES, neutralSong } from './neutral.js';
import { turns } from './als.js';

const num = (v, fallback = 0) => { const n = Number.parseFloat(v); return Number.isFinite(n) ? n : fallback; };
const gainOf = (node) => { if (!node) return 1; const v = num(node.at.value, 1); return node.at.unit === 'decibel' ? 10 ** (v / 20) : v; };
const panOf = (node) => { if (!node) return 0; const v = num(node.at.value, node.at.unit === 'normalized' ? 0.5 : 0); return Math.max(-1, Math.min(1, node.at.unit === 'normalized' ? v * 2 - 1 : node.at.unit === 'percent' ? v / 100 : v)); };
const tidyPath = (s) => String(s ?? '').replaceAll('\\', '/').replace(/^\.\//, '');

/** @param files names inside the package, to tell a sound that travels with it */
export function parseDawProject(root, files = new Map()) {
  if (root.name !== 'Project') throw new ImportError('Ese archivo no es un DAWproject.');
  const song = neutralSong('DAWproject');
  song.byTrack = true;
  const app = root.one('Application');
  if (app) { song.app = `DAWproject de ${app.at.name}`; song.version = app.at.version ?? ''; }
  song.bpm = num(root.path('Transport/Tempo')?.at.value, 120) || 120;
  const meter = root.path('Transport/TimeSignature');
  if (meter) song.meter = { num: num(meter.at.numerator, 4) || 4, den: num(meter.at.denominator, 4) || 4 };
  const perSecond = song.bpm / 60;
  const beatsIn = (unit) => (unit === 'seconds' ? perSecond : 1);

  const byId = new Map();
  const targets = new Map(); // parameter → { param, id }
  let id = 0;
  let sends = 0;
  let empty = 0;
  let notesIn = 0;
  const walk = (node, over) => {
    for (const t of node.all('Track')) {
      const channel = t.one('Channel');
      const own = { gain: over.gain, mute: over.mute || channel?.one('Mute')?.at.value === 'true' };
      const kind = t.at.contentType ?? '';
      if (channel?.at.role === 'master' || channel?.at.role === 'effect') continue;
      const inner = t.all('Track');
      if (inner.length) { walk(t, { gain: over.gain * gainOf(channel?.one('Volume')), mute: own.mute }); if (!/notes|audio/.test(kind)) continue; }
      const devices = channel?.one('Devices')?.kids ?? [];
      const player = devices.find((d) => d.at.deviceRole === 'instrument');
      const name = t.at.name || `Pista ${id + 1}`;
      for (const d of devices) if (d !== player) song.effects.push({ name: d.at.deviceName || d.at.name || d.name, at: name });
      sends += channel?.one('Sends')?.all('Send').filter((s) => gainOf(s.one('Volume')) > 0.001 && s.one('Volume')).length ?? 0;
      const c = { id, name, source: kind === 'audio' ? 'audio' : player ? 'plugin' : 'midi', plugin: player ? player.at.deviceName || player.at.name || '' : '', external: false, vendor: player?.at.deviceVendor ?? '', file: '', color: /^#[0-9a-f]{6}/i.test(t.at.color ?? '') ? t.at.color.slice(0, 7).toLowerCase() : '#8aa0b8', root: 60, gain: gainOf(channel?.one('Volume')), bus: own.gain, pan: panOf(channel?.one('Pan')), mute: own.mute, kit: false, slices: false, strip: '' };
      song.channels.push(c);
      byId.set(t.at.id, c);
      const [v, p] = [channel?.one('Volume')?.at, channel?.one('Pan')?.at];
      if (v?.id) targets.set(v.id, { param: 'volume', c });
      if (p?.id) targets.set(p.id, { param: 'pan', c });
      id += 1;
    }
  };
  walk(root.one('Structure') ?? root, { gain: 1, mute: false });

  /**
   * What sounds inside a clip. `at` is where the content's `from` falls, in beats of the song; both limits too.
   * `k` is how many beats a unit of the content lasts there.
   */
  const pour = (node, { at, from, k, end, unit, mute, name }, c, out, depth) => {
    if (depth > 12) return;
    const place = (time) => at + (time - from) * k;
    if (node.name === 'Notes') {
      for (const n of node.all('Note')) {
        const start = place(num(n.at.time));
        if (start < at - 0.0001 || start >= end - 0.0001) continue;
        const pitch = num(n.at.key, -1);
        if (pitch < 0 || pitch > 127) continue;
        out.notes.push({ channel: c.id, step: start * 4, length: Math.max(0.05, Math.min(num(n.at.duration, 0.25) * k, end - start)) * 4, pitch, velocity: num(n.at.vel, 0.8), pan: 0, cents: 0, tone: 0, slide: false });
        out.drums &&= n.at.channel === '9';
        if (++notesIn > MAX_NOTES) throw new ImportError('Ese proyecto tiene más notas de las que puedo abrir.');
      }
    } else if (node.name === 'Audio' || node.name === 'Video') {
      const path = node.one('File')?.at.path;
      if (!path || end <= at) return;
      // Here the content is measured in seconds of the recording.
      song.clips.push({ audio: c.id, file: tidyPath(path), start: at * 4, length: (end - at) * 4, trim: Math.max(0, unit === 'seconds' ? from : from / perSecond), speed: unit === 'seconds' ? perSecond / k : 1, gain: 1, pitch: 0, mute, lane: c.id });
    } else if (node.name === 'Warps') {
      const marks = node.all('Warp').map((w) => [num(w.at.time), num(w.at.contentTime)]).sort((a, b) => a[0] - b[0]);
      const sound = node.one('Audio') ?? node.one('Clips');
      if (!sound || marks.length < 2) return;
      let i = marks.findIndex(([t]) => t > from);
      i = i < 0 ? marks.length - 1 : Math.max(1, i);
      const [[t0, s0], [t1, s1]] = [marks[i - 1], marks[i]];
      const slope = (s1 - s0) / (t1 - t0) || 1;
      pour(sound, { at, from: s0 + (from - t0) * slope, k: k / slope, end, unit: node.at.contentTimeUnit ?? 'seconds', mute, name }, c, out, depth + 1);
    } else if (node.name === 'Clips' || node.name === 'Lanes') {
      const inner = node.at.timeUnit ?? unit;
      const scale = inner === unit ? k : k * (beatsIn(inner) / beatsIn(unit));
      for (const child of node.kids) if (child.name === 'Clip') clip(child, { at, from: inner === unit ? from : (from * beatsIn(unit)) / beatsIn(inner), k: scale, end, unit: inner, mute }, c, out, depth + 1);
      else pour(child, { at, from, k: scale, end, unit: inner, mute, name }, c, out, depth + 1);
    }
  };
  const clip = (node, box, c, out, depth) => {
    const start = box.at + (num(node.at.time) - box.from) * box.k;
    const inner = node.at.contentTimeUnit ?? box.unit;
    const same = inner === box.unit ? box.k : box.k * (beatsIn(inner) / beatsIn(box.unit));
    const from = num(node.at.playStart);
    const length = node.at.duration !== undefined ? num(node.at.duration) * box.k : (num(node.at.playStop) - from) * same;
    const mute = box.mute || node.at.enable === 'false';
    const body = node.kids.find((k) => /^(Notes|Audio|Video|Warps|Clips|Lanes)$/.test(k.name)) ?? (node.at.reference ? aliases().get(node.at.reference) : null);
    if (!body || !(length > 0)) { empty += 1; return; }
    const loops = node.at.loopEnd !== undefined && num(node.at.loopEnd) > num(node.at.loopStart);
    for (const turn of turns({ length: length / same, from, loopStart: num(node.at.loopStart), loopEnd: num(node.at.loopEnd), loops })) {
      let at = start + turn.at * same;
      let begin = turn.from;
      const end = Math.min(box.end, at + turn.length * same);
      if (at < box.at) { begin += (box.at - at) / same; at = box.at; }
      if (end - at < 0.001) continue;
      pour(body, { at, from: begin, k: same, end, unit: inner, mute, name: node.at.name }, c, out, depth);
      if (song.clips.length > MAX_CLIPS) throw new ImportError('Ese proyecto tiene más clips de los que puedo abrir.');
    }
  };
  let known = null;
  const aliases = () => { if (!known) { known = new Map(); const see = (n) => { if (n.at.id) known.set(n.at.id, n); n.kids.forEach(see); }; see(root); } return known; };

  const arrange = root.one('Arrangement');
  const unitOf = arrange?.at.timeUnit ?? 'beats';
  const read = (node, c, unit) => {
    const own = node.at.timeUnit ?? unit;
    const track = byId.get(node.at.track) ?? c;
    for (const x of node.kids) {
      if (x.name === 'Lanes') read(x, track, own);
      else if (x.name === 'Clips') {
        const lane = byId.get(x.at.track) ?? track;
        if (!lane) continue;
        const inner = x.at.timeUnit ?? own;
        for (const k of x.all('Clip')) {
          const out = { notes: [], drums: true };
          const scale = beatsIn(inner);
          clip(k, { at: 0, from: 0, k: scale, end: Infinity, unit: inner, mute: false }, lane, out, 0);
          if (!out.notes.length) continue;
          if (out.drums) lane.kit = true;
          const start = num(k.at.time) * scale * 4;
          const length = (k.at.duration !== undefined ? num(k.at.duration) * scale : Math.max(...out.notes.map((n) => (n.step + n.length - start) / 4))) * 4;
          song.patterns.push({ id: song.patterns.length, name: k.at.name || lane.name, length, notes: out.notes.map((n) => ({ ...n, step: Math.max(0, n.step - start) })) });
          song.clips.push({ pattern: song.patterns.length - 1, start, length, offset: 0, mute: k.at.enable === 'false', lane: lane.id });
        }
      } else if (x.name === 'Points') {
        const t = targets.get(x.one('Target')?.at.parameter);
        const pts = x.all('RealPoint').map((q) => ({ step: num(q.at.time) * beatsIn(x.at.timeUnit ?? own) * 4, value: t?.param === 'pan' ? panOf({ at: { value: q.at.value, unit: x.at.unit } }) : gainOf({ at: { value: q.at.value, unit: x.at.unit } }), hold: q.at.interpolation === 'hold' }));
        if (pts.length > 1) song.curves.push({ param: t?.param ?? null, channels: t ? [t.c.id] : [], master: false, over: 'gain', name: t ? `${t.param === 'volume' ? 'Volumen' : 'Paneo'} de ${t.c.name}` : `un control de «${track?.name ?? 'la mezcla'}»`, points: pts });
      }
    }
  };
  if (arrange) {
    read(arrange, null, unitOf);
    const marks = arrange.one('Markers');
    for (const m of marks?.all('Marker') ?? []) song.markers.push({ step: num(m.at.time) * beatsIn(marks.at.timeUnit ?? unitOf) * 4, text: m.at.name || 'Marcador' });
    const speed = arrange.one('TempoAutomation');
    if (speed) song.tempos = speed.all('RealPoint').map((q) => ({ step: num(q.at.time) * beatsIn(speed.at.timeUnit ?? unitOf) * 4, bpm: num(q.at.value, song.bpm) }));
  }
  song.media = new Map([...files].filter(([name]) => /\.(wav|aiff?|flac|mp3|ogg|opus|m4a)$/i.test(name)));
  if (empty) song.missing.push(`${empty} ${empty === 1 ? 'clip venía vacío' : 'clips venían vacíos'}: el programa que lo guardó no puso su contenido.`);
  if (sends) song.missing.push('Los envíos a las pistas de efectos (reverb y delay compartidos) no entran.');
  if (!song.channels.length) song.missing.push('El proyecto no tiene pistas de instrumento ni de audio.');
  return song;
}
