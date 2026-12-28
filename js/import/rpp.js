// REAPER projects (.rpp): plain text in nested blocks.
import { hexColor, ImportError, MAX_CLIPS, MAX_NOTES, neutralSong } from './neutral.js';
import { turns } from './als.js';

/** Words of a line. Three kinds of quotes and no escapes. */
export function words(line) {
  const out = [];
  let i = 0;
  while (i < line.length) {
    if (line[i] === ' ' || line[i] === '\t') { i += 1; continue; }
    const q = line[i];
    if (q === '"' || q === "'" || q === '`') { const end = line.indexOf(q, i + 1); out.push(line.slice(i + 1, end < 0 ? undefined : end)); i = end < 0 ? line.length : end + 1; continue; }
    let end = i;
    while (end < line.length && line[end] !== ' ' && line[end] !== '\t') end += 1;
    out.push(line.slice(i, end));
    i = end;
  }
  return out;
}

/** Tree of blocks: { name, args, lines: [[word…]…], blocks: [], order: [] }. */
function blocksOf(text) {
  const root = { name: '', args: [], lines: [], blocks: [] };
  const stack = [root];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const top = stack.at(-1);
    if (line === '>') { if (stack.length > 1) stack.pop(); continue; }
    if (line[0] === '<') {
      const [name, ...args] = words(line.slice(1));
      const block = { name, args, lines: [], blocks: [], after: top.lines.length };
      top.blocks.push(block);
      stack.push(block);
      if (stack.length > 60) throw new Error('RPP');
      continue;
    }
    top.lines.push(/^[|]/.test(line) ? [line] : words(line));
  }
  return root;
}
const line = (b, name) => b.lines.find((l) => l[0] === name);
const num = (v, fallback = 0) => { const n = Number.parseFloat(v); return Number.isFinite(n) ? n : fallback; };

/** From seconds to beats, through every change of tempo. */
function tempoMap(root, bpm) {
  const env = root.blocks.find((b) => b.name === 'TEMPOENVEX');
  const marks = (env?.lines ?? []).filter((l) => l[0] === 'PT').map((l) => ({ at: num(l[1]), bpm: num(l[2], bpm), hold: l[3] === '1', meter: num(l[4]) })).filter((m) => m.bpm > 0).sort((a, b) => a.at - b.at);
  if (!marks.length || marks[0].at > 0) marks.unshift({ at: 0, bpm: marks.length ? marks[0].bpm : bpm, hold: true, meter: 0 });
  marks[0].beat = 0;
  const run = (m, next, t) => { const d = t - m.at; const end = m.hold || !next ? m.bpm : m.bpm + ((next.bpm - m.bpm) * d) / (next.at - m.at); return (d * (m.bpm + end)) / 120; };
  for (let i = 1; i < marks.length; i++) marks[i].beat = marks[i - 1].beat + run(marks[i - 1], marks[i], marks[i].at);
  return { marks, beats: (t) => { let i = marks.length - 1; while (i > 0 && marks[i].at > t) i -= 1; return marks[i].beat + run(marks[i], marks[i + 1], Math.max(t, marks[0].at)); } };
}

/** Notes of a MIDI source, in beats, and how long it is. */
function midiOf(source) {
  const ppq = num(line(source, 'HASDATA')?.[2], 960) || 960;
  let tick = 0;
  let program = null;
  const notes = [];
  const open = new Map();
  for (const l of source.lines) {
    if (!/^[Ee]m?$/.test(l[0])) continue;
    tick += num(l[1]);
    const [status, a, b] = [2, 3, 4].map((i) => Number.parseInt(l[i], 16));
    const kind = status & 0xf0;
    const id = ((status & 15) << 7) | a;
    if (kind === 0x90 && b > 0) { const n = { at: tick / ppq, length: 0, pitch: a, velocity: b / 127, channel: status & 15, mute: l[0].endsWith('m') }; (open.get(id) ?? open.set(id, []).get(id)).push(n); notes.push(n); }
    else if (kind === 0x80 || kind === 0x90) { const n = open.get(id)?.shift(); if (n) n.length = tick / ppq - n.at; }
    else if (kind === 0xc0) program ??= a;
    if (notes.length > MAX_NOTES) throw new ImportError('Ese proyecto tiene más notas de las que puedo abrir.');
  }
  for (const list of open.values()) for (const n of list) n.length = tick / ppq - n.at;
  return { notes: notes.filter((n) => !n.mute && n.length > 0), length: tick / ppq, program };
}

export function parseRpp(text) {
  const root = blocksOf(text).blocks.find((b) => b.name === 'REAPER_PROJECT');
  if (!root) throw new ImportError('Ese archivo no es un proyecto de REAPER.');
  const song = neutralSong('REAPER');
  song.byTrack = true;
  song.version = String(root.args[1] ?? '').split('/')[0];
  const windows = /win/i.test(root.args[1] ?? '');
  const tempo = line(root, 'TEMPO') ?? [];
  const map = tempoMap(root, num(tempo[1], 120));
  song.bpm = map.marks[0].bpm;
  song.meter = { num: num(tempo[2], 4) || 4, den: num(tempo[3], 4) || 4 };
  song.tempos = map.marks.map((m) => ({ step: m.beat * 4, bpm: m.bpm }));
  song.meters = map.marks.filter((m) => m.meter).map((m) => ({ num: m.meter & 65535, den: m.meter >> 16 })).filter((m) => m.num && m.den);
  song.name = line(root, 'TITLE')?.[1] ?? '';
  const ends = new Set();
  for (const m of root.lines) if (m[0] === 'MARKER' && !(num(m[4]) & 1 && ends.delete(m[1]))) {
    if (num(m[4]) & 1) ends.add(m[1]);
    song.markers.push({ step: map.beats(num(m[2])) * 4, text: m[3] || `Marcador ${m[1]}` });
  }

  const beat = 60 / song.bpm;
  const tracks = root.blocks.filter((b) => b.name === 'TRACK');
  const soloed = tracks.some((t) => num(line(t, 'MUTESOLO')?.[2]) > 0);
  const folders = []; // faders of the folders a track is inside of
  let reversed = 0;
  let others = 0;
  tracks.forEach((t, id) => {
    const [, volume, pan] = line(t, 'VOLPAN') ?? [];
    const [, mute, solo] = line(t, 'MUTESOLO') ?? [];
    const [, bus, depth] = line(t, 'ISBUS') ?? [];
    const peak = num(line(t, 'PEAKCOL')?.[1], 16576);
    const rgb = [peak & 255, (peak >> 8) & 255, (peak >> 16) & 255];
    const name = line(t, 'NAME')?.[1] || `Pista ${id + 1}`;
    const inside = folders.reduce((a, f) => ({ gain: a.gain * f.gain, mute: a.mute || f.mute }), { gain: 1, mute: false });
    const items = t.blocks.filter((b) => b.name === 'ITEM');
    if (num(bus) === 1) folders.push({ gain: num(volume, 1), mute: num(mute) > 0 });
    else if (num(bus) === 2) folders.splice(Math.max(0, folders.length + num(depth)));
    const chain = t.blocks.find((b) => b.name === 'FXCHAIN');
    const plugins = (chain?.blocks ?? []).filter((b) => /^(VST|AU|CLAP|JS|DX|LV2)/.test(b.name)).map((b) => ({ name: String(b.args[0] ?? '').replace(/^\w+i?:\s*/, '').trim() || b.name, instrument: /^\w+i:/.test(b.args[0] ?? '') }));
    if (!items.length && (num(bus) === 1 || !plugins.some((p) => p.instrument))) { for (const p of plugins) song.effects.push({ name: p.name, at: name }); return; }
    const player = plugins.find((p) => p.instrument);
    for (const p of plugins) if (p !== player) song.effects.push({ name: p.name, at: name });
    const sourceOf = (item) => {
      // Of several takes, the chosen one: the rest of the item starts again at every «TAKE».
      const starts = item.lines.map((l, i) => (l[0] === 'TAKE' ? i : -1)).filter((i) => i >= 0);
      const chosen = starts.findIndex((i) => item.lines[i][1] === 'SEL');
      const [from, to] = chosen < 0 ? [0, starts[0] ?? Infinity] : [starts[chosen], starts[chosen + 1] ?? Infinity];
      const at = (key) => item.lines.find((l, i) => i >= from && i < to && l[0] === key) ?? (from ? null : line(item, key));
      return { source: item.blocks.filter((b) => b.name === 'SOURCE')[chosen < 0 ? 0 : chosen + 1], at };
    };
    const parts = items.map((item) => ({ item, ...sourceOf(item) })).filter((x) => x.source);
    const midi = parts.some((x) => x.source.args[0] === 'MIDI');
    song.channels.push({
      id, name, source: midi || player ? (player ? 'plugin' : 'midi') : 'audio', plugin: player?.name ?? '', external: false, vendor: '', file: '', color: peak & 0x1000000 ? hexColor(...(windows ? rgb : rgb.toReversed())) : '#8aa0b8',
      root: 60, gain: num(volume, 1), bus: inside.gain, pan: Math.max(-1, Math.min(1, num(pan))), mute: num(mute) > 0 || inside.mute || (soloed && !num(solo)), kit: false, slices: false, strip: '',
    });
    for (const { item, source: outer, at } of parts) {
      const start = num(line(item, 'POSITION')?.[1]);
      const seconds = num(line(item, 'LENGTH')?.[1]);
      if (!(seconds > 0)) continue;
      const first = map.beats(start);
      const length = map.beats(start + seconds) - first;
      const mute = num(line(item, 'MUTE')?.[1]) > 0;
      const loops = line(item, 'LOOP')?.[1] === '1';
      const [, rate = 1, , pitch = 0] = (at('PLAYRATE') ?? []).map((x, i) => (i ? num(x) : x));
      let offset = num(at('SOFFS')?.[1]);
      let source = outer;
      if (source.args[0] === 'SECTION') { offset += num(line(source, 'STARTPOS')?.[1]); if (num(line(source, 'MODE')?.[1]) & 2) reversed += 1; source = source.blocks.find((b) => b.name === 'SOURCE') ?? source; }
      if (source.args[0] === 'MIDI') {
        const music = midiOf(source);
        const notes = [];
        const pace = rate || 1;
        for (const turn of turns({ length: length * pace, from: (offset * pace) / beat, loopStart: 0, loopEnd: music.length, loops })) for (const n of music.notes) if (n.at >= turn.from - 0.0001 && n.at < turn.from + turn.length - 0.0001) {
          const where = (turn.at + n.at - turn.from) / pace;
          notes.push({ channel: id, step: where * 4, length: Math.min(n.length / pace, length - where) * 4, pitch: Math.max(0, Math.min(127, n.pitch + Math.round(pitch))), velocity: n.velocity, pan: 0, cents: 0, tone: 0, slide: false });
          if (notes.length > MAX_NOTES) throw new ImportError('Ese proyecto tiene más notas de las que puedo abrir.');
        }
        if (music.notes.length && music.notes.every((n) => n.channel === 9)) song.channels.at(-1).kit = true;
        if (!notes.length) continue;
        song.patterns.push({ id: song.patterns.length, name: at('NAME')?.[1] || name, length: length * 4, notes });
        song.clips.push({ pattern: song.patterns.length - 1, start: first * 4, length: length * 4, offset: 0, mute, lane: id });
      } else {
        const file = line(source, 'FILE')?.[1];
        if (!file) { others += 1; continue; }
        song.clips.push({ audio: id, file: file.replaceAll('/', '\\'), start: first * 4, length: length * 4, trim: Math.max(0, offset), speed: rate || 1, loops, gain: Math.abs(num(at('VOLPAN')?.[1], 1) * num(at('VOLPAN')?.[3], 1)), pitch, mute, lane: id });
      }
      if (song.clips.length > MAX_CLIPS) throw new ImportError('Ese proyecto tiene más clips de los que puedo abrir.');
    }
    const env = t.blocks.find((b) => b.name === 'VOLENV2');
    const pts = (env?.lines ?? []).filter((l) => l[0] === 'PT').map((l) => ({ step: map.beats(num(l[1])) * 4, value: num(l[2], 1), hold: l[3] === '1' }));
    if (pts.length > 1) song.curves.push({ param: 'volume', channels: [id], master: false, over: 'gain', name: `Volumen de ${name}`, points: pts.map((p) => ({ ...p, value: p.value * num(volume, 1) })) });
  });
  if (reversed) song.missing.push(`${reversed} ${reversed === 1 ? 'audio sonaba' : 'audios sonaban'} al revés: entra${reversed === 1 ? '' : 'n'} del derecho.`);
  if (others) song.missing.push(`${others} ${others === 1 ? 'elemento es' : 'elementos son'} de un tipo que no entra (vídeo, partitura o clics).`);
  if (!song.channels.length) song.missing.push('El proyecto no tiene pistas con música.');
  return song;
}
