// FL Studio projects (.flp), read from their bytes: a list of events, each one an id and a value.
// Written from the shape of the files themselves; it opens what 10.9 to 26.1 save.
import { baseName, hexColor, ImportError, MAX_CLIPS, MAX_NOTES, neutralSong } from './neutral.js';

const PATTERN_BASE = 20480; // playlist items above this number are patterns, below it channels
const UNITY = 12800; // a fader at 100 %
const STRIDES = [32, 60, 80, 88]; // bytes of a playlist item, from old versions to new ones
const NONE = 0xffffffff;
const NONE_FLOAT = 0xbf800000; // −1 as a float: the clip was never trimmed

/** Loudness of a fader: the program shows +5.6 dB at 125 %, so the sound grows faster than the number. */
export const faderGain = (part) => Math.max(0, part) ** 2.9;

const u16 = (d, o) => d.getUint16(o, true);
const u32 = (d, o) => d.getUint32(o, true);
const i32 = (d, o) => d.getInt32(o, true);

/** Every event as { id, value } or { id, data: DataView }. Stops at the first impossible one. */
export function flpEvents(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (bytes.length < 22 || word(0) !== 'FLhd') throw new ImportError('Ese archivo no es un proyecto de FL Studio o está dañado.');
  const head = u32(view, 4);
  let at = 8 + head;
  if (head < 6 || at + 8 > bytes.length || word(at) !== 'FLdt') throw new ImportError('Ese proyecto de FL Studio está cortado: le falta la canción.');
  const size = u32(view, at + 4);
  at += 8;
  const end = Math.min(bytes.length, at + size);
  const events = [];
  let damaged = at + size > bytes.length;
  while (at < end) {
    const id = bytes[at];
    at += 1;
    if (id < 192) {
      // Number 172 is the exception of its family: it takes three bytes.
      const n = id < 64 ? 1 : id < 128 ? 2 : id === 172 ? 3 : 4;
      if (at + n > end) { damaged = true; break; }
      events.push({ id, value: n === 1 ? bytes[at] : n === 2 ? u16(view, at) : n === 3 ? u16(view, at) + bytes[at + 2] * 65536 : u32(view, at) });
      at += n;
      continue;
    }
    let n = 0;
    let shift = 0;
    let more = true;
    while (more && at < end && shift < 35) {
      n += (bytes[at] & 127) * 2 ** shift;
      more = bytes[at] > 127;
      shift += 7;
      at += 1;
    }
    if (more || at + n > end) { damaged = true; break; }
    events.push({ id, data: new DataView(bytes.buffer, bytes.byteOffset + at, n) });
    at += n;
  }
  return { format: view.getInt16(8, true), ppq: u16(view, 12), events, damaged };
}

const raw = (d) => new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
const ascii = (d) => new TextDecoder('windows-1252').decode(raw(d)).replace(/\0[\s\S]*$/, '').trim();
const wide = (d) => new TextDecoder('utf-16le').decode(raw(d)).replace(/\0[\s\S]*$/, '').trim();

/** Versions compare part by part: 20.99 is newer than 20.8, and 20.10 would be too. */
const versionOf = (text) => { const [a, b = 0] = text.split('.').map(Number); return (a || 0) + (b || 0) / 100; };
const since = (text) => (version) => version >= versionOf(text);
const wideText = since('11.5');
const fiveHundred = since('12.9'); // from here on the playlist has 500 tracks

/** Name and maker of a plugin, kept in its own list of records inside its settings. */
function pluginOf(d) {
  const out = {};
  if (d.byteLength < 16) return out;
  for (let at = 4; at + 12 <= d.byteLength;) {
    const id = u32(d, at);
    const size = u32(d, at + 4) + u32(d, at + 8) * 2 ** 32;
    if (size > d.byteLength - at - 12) break;
    const text = () => new TextDecoder().decode(raw(d).subarray(at + 12, at + 12 + size)).replace(/\0[\s\S]*$/, '').slice(0, 80);
    if (id === 54) out.name = text();
    if (id === 56) out.vendor = text();
    at += 12 + size;
  }
  return out;
}

/** Notes: 24 bytes each. */
function readNotes(d, toStep, room) {
  const notes = [];
  for (let o = 0; o + 24 <= d.byteLength && notes.length < room; o += 24) {
    notes.push({
      channel: u16(d, o + 6), step: u32(d, o) * toStep, length: u32(d, o + 8) * toStep, pitch: u16(d, o + 12),
      cents: (d.getUint8(o + 16) - 120) * 10, voice: d.getUint8(o + 19), pan: Math.max(-1, Math.min(1, (d.getUint8(o + 20) - 64) / 64)),
      velocity: Math.min(1, d.getUint8(o + 21) / 128), tone: Math.max(-1, Math.min(1, (d.getUint8(o + 22) - 128) / 127)), slide: (u16(d, o + 4) & 8) !== 0,
    });
  }
  return notes;
}

/** Size of the items of a playlist: the one that finds the mark of an item most often. */
function strideOf(d) {
  let best = null;
  for (const size of STRIDES) {
    if (d.byteLength % size) continue;
    let good = 0;
    for (let o = 0; o < d.byteLength; o += size) if (u16(d, o + 4) === PATTERN_BASE) good += 1;
    if (good && (!best || good * size > best.good * best.size)) best = { size, good, bad: d.byteLength / size - good };
  }
  return best;
}

function readPlaylist(d, song) {
  if (!d.byteLength) return [];
  const stride = strideOf(d);
  if (!stride) { song.missing.push('No reconozco la forma en que esta versión guarda el arreglo: entran los patrones, pero no su orden.'); return []; }
  if (stride.bad) song.missing.push(`${stride.bad} de los ${stride.bad + stride.good} clips del arreglo están escritos de una forma que no reconozco y no entran.`);
  const items = [];
  for (let o = 0; o < d.byteLength && items.length < MAX_CLIPS; o += stride.size) {
    if (u16(d, o + 4) !== PATTERN_BASE) continue;
    items.push({ position: u32(d, o), index: u16(d, o + 6), length: u32(d, o + 8), track: u16(d, o + 12), mute: (u16(d, o + 18) & 0x2000) !== 0, trimmed: ![NONE, NONE_FLOAT].includes(u32(d, o + 24)), ticks: u32(d, o + 24), float: d.getFloat32(o + 24, true) });
  }
  return items;
}

/** Points of an automation clip: distance to the one before (in beats), height, bend and way to get there. */
function readPoints(d) {
  if (d.byteLength < 21) return [];
  const count = Math.min(u32(d, 17), Math.floor((d.byteLength - 21) / 24), 20000);
  const points = [];
  let beat = 0;
  for (let i = 0; i < count; i++) {
    const o = 21 + i * 24;
    const delta = d.getFloat64(o, true);
    const value = d.getFloat64(o + 8, true);
    if (!Number.isFinite(delta) || !Number.isFinite(value)) break;
    beat += Math.max(0, delta);
    points.push({ step: beat * 4, value: Math.max(0, Math.min(1, value)), mode: d.getUint8(o + 20) });
  }
  // The way to a point is written on that point; here it belongs to the one before.
  return points.map((q, i) => ({ step: q.step, value: q.value, hold: points[i + 1]?.mode === 2 }));
}

/** First walk: sort the events into channels, patterns, arrangements and mixer inserts. */
function sortEvents(events, song, toStep) {
  const text = events.find((e) => e.id === 199);
  song.version = text ? ascii(text.data) : '';
  const version = versionOf(song.version);
  const read = wideText(version) ? wide : ascii;
  const file = { version, numbers: {}, channels: new Map(), patterns: new Map(), arrangements: new Map(), current: 0, inserts: [], params: null, links: [], title: '' };
  const values = Object.fromEntries(events.filter((e) => e.value !== undefined).map((e) => [e.id, e.value]).reverse());
  // Copies saved without registering the program hide their loose numbers. They are left alone:
  // channels and patterns are then taken in the order they come, and the tempo is asked for.
  song.masked = values[28] === 0 && (values[17] > 32 || values[156] > 1000000);
  file.numbers = values;
  let channel = null;
  let pattern = null;
  let arrangement = null;
  let insert = { effects: [] };
  let mixer = false;
  let left = MAX_NOTES;
  const patternAt = (iid) => { if (!file.patterns.has(iid)) file.patterns.set(iid, { iid, name: '', color: null, length: 0, notes: [] }); return file.patterns.get(iid); };
  const newArrangement = (iid) => { arrangement = { items: null, tracks: [], markers: [], name: '' }; file.arrangements.set(iid, arrangement); return arrangement; };
  const here = () => arrangement ?? newArrangement(0); // old versions have a single one and do not announce it
  let plugin = null;
  const seen = new Map(); // hidden pattern number → its place in the file
  for (const { id, value, data } of events) {
    switch (id) {
      case 194: file.title = read(data); break;
      case 64: {
        const iid = song.masked ? file.channels.size : value;
        channel = { iid, type: 0, on: true, insert: 0, name: '', given: '', plugin: '', file: '', color: null, root: 60, volume: 10000, pan: 6400, children: [], points: null };
        file.channels.set(iid, channel);
        plugin = channel;
        break;
      }
      case 65:
        if (song.masked) {
          if (!seen.has(value)) seen.set(value, seen.size + 1);
          pattern = patternAt(seen.get(value));
        } else pattern = patternAt(value);
        break;
      case 224: if (pattern) { const notes = readNotes(data, toStep, left); left -= notes.length; pattern.notes.push(...notes); } break;
      case 223: if (pattern) pattern.events = (pattern.events ?? 0) + Math.floor(data.byteLength / 12); break;
      case 193: if (pattern) pattern.name = read(data); break;
      case 150: if (pattern && !song.masked) pattern.color = value; break;
      case 164: if (pattern && !song.masked) pattern.length = value * toStep; break;
      case 99: newArrangement(song.masked ? file.arrangements.size : value); mixer = true; break;
      case 100: if (!song.masked) file.current = value; break;
      case 233: here().items = data; mixer = true; break;
      case 238: here().tracks.push({ on: data.byteLength <= 12 || data.getUint8(12) !== 0, name: '' }); break;
      case 239: { const t = here().tracks.at(-1); if (t) t.name = read(data); break; }
      case 148: if (!song.masked) here().markers.push({ position: value, name: '', num: 0, den: 0 }); break;
      case 205: { const m = here().markers.at(-1); if (m) m.name = read(data); break; }
      case 33: { const m = arrangement?.markers.at(-1); if (m) m.num = value; break; }
      case 34: { const m = arrangement?.markers.at(-1); if (m) m.den = value; break; }
      // The name of an insert comes before the insert it names.
      case 204: insert.next = read(data); break;
      case 236: { mixer = true; const next = { name: insert.next ?? '', effects: [] }; insert = next; file.inserts.push(next); break; }
      case 225: file.params = data; break;
      case 227: if (data.byteLength >= 20) file.links.push({ from: u16(data, 2), param: u16(data, 8), to: u16(data, 10) }); break;
      case 201: if (mixer) { plugin = { plugin: read(data) }; if (plugin.plugin) insert.effects.push(plugin); } else if (channel) { channel.plugin = read(data); plugin = channel; } break;
      case 213: if (plugin && /^fruity wrapper$/i.test(plugin.plugin)) { const p = pluginOf(data); plugin.vst = p.name; plugin.vendor = p.vendor; } break;
      case 203: if (mixer) { if (plugin) plugin.given = read(data); } else if (channel) channel.given = read(data); break;
      default:
        if (mixer || !channel) break;
        if (id === 21) channel.type = song.masked ? 0 : value;
        else if (id === 0) channel.on = song.masked || value !== 0;
        else if (id === 22) channel.insert = song.masked ? 0 : value << 24 >> 24;
        else if (id === 192) channel.name = read(data);
        else if (id === 196) channel.file = read(data);
        else if (id === 128) channel.color = song.masked ? null : value;
        else if (id === 135) channel.root = song.masked ? 60 : value;
        else if (id === 94) channel.children.push(value);
        else if (id === 219 && data.byteLength >= 8 && !channel.levels) { channel.levels = true; channel.pan = i32(data, 0); channel.volume = i32(data, 4); }
        else if (id === 234) channel.points = data;
    }
  }
  return file;
}

/** Volume and pan of every insert. Insert 0 is the master; the last one is the strip being edited. */
function mixerLevels(file) {
  const out = file.inserts.map((x) => ({ ...x, gain: 1, pan: 0 }));
  const d = file.params;
  if (!d) return { inserts: out, base: 128 };
  let base = Infinity;
  for (let o = 0; o + 12 <= d.byteLength; o += 12) if (d.getUint8(o + 4) === 192) base = Math.min(base, u16(d, o + 6) >> 6);
  for (let o = 0; o + 12 <= d.byteLength; o += 12) {
    const strip = out[(u16(d, o + 6) >> 6) - base];
    if (!strip) continue;
    if (d.getUint8(o + 4) === 192) strip.gain = faderGain(i32(d, o + 8) / UNITY);
    if (d.getUint8(o + 4) === 193) strip.pan = Math.max(-1, Math.min(1, i32(d, o + 8) / 6400));
  }
  return { inserts: out, base: Number.isFinite(base) ? base : 128 };
}

/** Plugins that move other controls and have no sound of their own. */
const SILENT = /^fruity (envelope|keyboard) controller$/i;
const FL_COLORS_OFF = new Set([0x565148, 0x5c656a, 0x4a4840]); // the greys a channel has until somebody paints it
const colorOf = (v) => {
  if (v === null || FL_COLORS_OFF.has(v & 0xffffff)) return null;
  const rgb = [v & 255, (v >> 8) & 255, (v >> 16) & 255];
  return Math.max(...rgb) - Math.min(...rgb) < 24 ? null : hexColor(...rgb);
};

/** What an automation clip moves, in words of the neutral song; null when there is no match here. */
function targetOf(link, file, base) {
  const { param, to } = link;
  if (param === 5 && to === 0x4000) return { param: 'tempo' };
  if (param & 0x8000) return null; // a control inside a plugin
  if (to >= base * 64 || (to >= 0x2000 && base === 128)) {
    const strip = (to >> 6) - base;
    if (param !== 0x1fc0 && param !== 0x1fc1) return null;
    const channels = [...file.channels.values()].filter((c) => c.insert === strip && c.type !== 5).map((c) => c.iid);
    return { param: param === 0x1fc0 ? 'volume' : 'pan', channels, master: strip === 0, over: 'bus' };
  }
  const named = { 0: 'volume', 0x11: 'volume', 1: 'pan', 0x10: 'pan', 2: 'cutoff' }[param];
  return named && file.channels.has(to) ? { param: named, channels: [to], master: false, over: param === 0x11 ? 'both' : 'gain' } : null;
}

/** Read a project. Throws an ImportError with a clear message when it is not one. */
export function parseFlp(bytes) {
  const { format, ppq, events, damaged } = flpEvents(bytes);
  if (format !== 0) throw new ImportError('Eso no es una canción de FL Studio, sino otra cosa guardada por el programa (un ajuste o una partitura). Abre un proyecto .flp.');
  if (!ppq) throw new ImportError('Ese proyecto de FL Studio está dañado: no dice cuánto dura un compás.');
  const song = neutralSong('FL Studio');
  song.damaged = damaged;
  const toStep = 4 / ppq;
  const file = sortEvents(events, song, toStep);
  const n = file.numbers;
  song.name = file.title;
  if (!song.masked) {
    const bpm = n[156] !== undefined ? n[156] / 1000 : (n[66] ?? 0) + (n[93] ?? 0) / 1000;
    song.bpm = bpm >= 10 && bpm <= 999 ? bpm : null;
    song.swing = Math.min(1, (n[11] ?? 0) / 128);
    if (n[17] >= 1 && n[17] <= 32 && n[18] >= 1 && n[18] <= 32) song.meter = { num: n[17], den: n[18] };
  }
  const mixer = mixerLevels(file);

  for (const c of file.channels.values()) {
    if (c.type === 5) continue; // automation: read further down
    const strip = c.insert > 0 ? mixer.inserts[c.insert] : null;
    const sample = c.type === 0 || c.type === 4;
    const wrapper = /^fruity wrapper$/i.test(c.plugin);
    song.channels.push({
      id: c.iid, name: c.given || c.name || c.vst || (wrapper ? '' : c.plugin) || baseName(c.file).replace(/\.\w+$/, '') || `Canal ${c.iid + 1}`,
      source: c.type === 3 ? 'layer' : c.type === 4 ? 'audio' : !c.plugin && (sample || c.file) ? 'sampler' : 'plugin',
      plugin: wrapper ? c.vst || c.name || 'Plugin sin nombre' : c.plugin, external: wrapper, vendor: c.vendor ?? '', file: c.file,
      color: colorOf(c.color), root: c.root, gain: faderGain(c.volume / 10000), bus: strip?.gain ?? 1, pan: Math.max(-1, Math.min(1, (c.pan - 6400) / 6400 + (strip?.pan ?? 0))),
      mute: !c.on || SILENT.test(c.plugin), kit: /^fpc$/i.test(c.plugin), slices: /^(slicex|fruity slicer)$/i.test(c.plugin), children: c.children, strip: strip?.name ?? '',
    });
  }
  const channels = new Map(song.channels.map((c) => [c.id, c]));
  const played = new Set([...file.patterns.values()].flatMap((p) => p.notes.map((x) => x.channel)));
  const movers = song.channels.filter((c) => SILENT.test(c.plugin) && played.has(c.id));
  if (movers.length) song.missing.push(`${movers.map((c) => `«${c.name}»`).join(', ')}: no ${movers.length === 1 ? 'tenía' : 'tenían'} sonido, ${movers.length === 1 ? 'movía' : 'movían'} otros controles. ${movers.length === 1 ? 'Entra' : 'Entran'} en silencio con sus notas.`);

  for (const p of file.patterns.values()) {
    const notes = [];
    for (const note of p.notes) {
      const own = channels.get(note.channel);
      // A layer has no sound: whatever is written on it is played by the channels under it.
      const under = own?.source === 'layer' ? own.children.filter((id) => channels.has(id)) : [];
      for (const channel of under.length ? under : [note.channel]) notes.push(under.length ? { ...note, channel } : note);
    }
    if (p.events) song.missing.push(`El patrón «${p.name || p.iid}» tiene ${p.events.toLocaleString('es')} ${p.events === 1 ? 'movimiento de un control grabado dentro, que no entra' : 'movimientos de controles grabados dentro, que no entran'}.`);
    if (notes.length) song.patterns.push({ id: p.iid, name: p.name || `Patrón ${p.iid}`, length: p.length, notes });
  }
  const orphans = new Set(song.patterns.flatMap((p) => p.notes.map((x) => x.channel)).filter((id) => !channels.has(id)));
  for (const id of orphans) song.channels.push({ id, name: `Canal ${id + 1}`, source: 'plugin', plugin: '', file: '', color: null, root: 60, gain: 1, bus: 1, pan: 0, mute: false, children: [], strip: '' });

  const arrangement = file.arrangements.get(file.current) ?? [...file.arrangements.values()].find((a) => a.items?.byteLength) ?? null;
  const others = [...file.arrangements.values()].filter((a) => a !== arrangement && a.items?.byteLength).length;
  if (others) song.missing.push(`El proyecto guarda ${others + 1} arreglos. Entra el que estaba abierto; ${others === 1 ? 'el otro no' : `los otros ${others} no`}.`);
  const top = fiveHundred(file.version) ? 499 : 198;
  const known = new Set(song.patterns.map((p) => p.id));
  const moves = new Map(); // automation channel → its clips
  if (arrangement?.items) {
    for (const x of readPlaylist(arrangement.items, song)) {
      const lane = top - x.track;
      const clip = { start: x.position * toStep, length: x.length * toStep, lane, mute: x.mute || arrangement.tracks[lane]?.on === false };
      if (x.index > PATTERN_BASE) {
        if (known.has(x.index - PATTERN_BASE)) song.clips.push({ ...clip, pattern: x.index - PATTERN_BASE, offset: x.trimmed ? x.ticks * toStep : 0 });
        continue;
      }
      const c = file.channels.get(x.index);
      if (c?.type === 5) {
        if (!moves.has(c)) moves.set(c, []);
        moves.get(c).push({ ...clip, offset: x.trimmed && Number.isFinite(x.float) ? Math.max(0, x.float) * 4 : 0 });
      } else if (c && channels.has(x.index)) {
        song.clips.push({ ...clip, audio: x.index, trim: x.trimmed && x.float > 0 && x.float < 36e6 ? x.float / 1000 : 0 });
      }
    }
    for (const m of arrangement.markers) {
      if (m.position < 2 ** 26) { if (m.name) song.markers.push({ step: m.position * toStep, text: m.name }); }
      else if (Math.floor(m.position / 2 ** 27) === 1 && m.num && m.den) song.meters.push({ step: (m.position % 2 ** 27) * toStep, num: m.num, den: m.den });
      else if (m.position < 2 ** 27 && /[\p{L}\p{N}]/u.test(m.name)) song.markers.push({ step: (m.position % 2 ** 26) * toStep, text: m.name });
    }
  }

  // Automation: the clip is a drawing from 0 to 1 between the lowest and highest value of its channel.
  for (const c of file.channels.values()) {
    if (c.type !== 5) continue;
    const drawn = c.points ? readPoints(c.points) : [];
    const links = file.links.filter((l) => l.from === c.iid);
    const name = c.given || c.name || 'Automatización';
    const clips = (moves.get(c) ?? []).filter((x) => !x.mute).sort((a, b) => a.start - b.start);
    if (!drawn.length || !clips.length) continue;
    const targets = links.map((l) => targetOf(l, file, mixer.base)).filter(Boolean);
    if (!targets.length) { song.curves.push({ param: null, name, channels: [], points: [] }); continue; }
    const low = c.pan / UNITY;
    const span = (c.volume - c.pan) / UNITY;
    for (const t of targets) {
      const real = (v) => {
        const part = low + v * span;
        if (t.param === 'tempo') return 10 + part * 512;
        if (t.param === 'pan') return Math.max(-1, Math.min(1, part * 2 - 1));
        if (t.param === 'cutoff') return Math.max(0, Math.min(1, part));
        return t.over === 'bus' ? faderGain((part * 16000) / UNITY) : t.over === 'gain' ? faderGain((part * UNITY) / 10000) : faderGain(part);
      };
      const points = clips.flatMap((x) => stretch(drawn, x.offset, x.length).map((q) => ({ step: x.start + q.step, value: real(q.value), hold: q.hold })));
      if (t.param === 'tempo') song.tempos.push(...points.map((q) => ({ step: q.step, bpm: q.value })));
      else song.curves.push({ param: t.param, name, channels: t.channels, master: t.master, over: t.over, points });
    }
    if (links.length > targets.length) song.curves.push({ param: null, name, channels: [], points: [] });
  }

  const skip = new Set(['', 'Fruity Balance']);
  song.effects = mixer.inserts.slice(0, -1).flatMap((s, i) => s.effects.map((e) => ({ name: e.vst || (/^fruity wrapper$/i.test(e.plugin) ? e.given || 'Plugin sin nombre' : e.plugin), at: s.name || (i ? `canal ${i} del mezclador` : 'máster') }))).filter((e) => !skip.has(e.name));
  if (!song.patterns.length && !song.clips.length) song.missing.push('El proyecto no tiene notas ni clips de audio.');
  return song;
}

/** The part of a drawing that a clip shows, from its own start. The last point stays until the end. */
export function stretch(points, from, length) {
  const at = (x) => {
    const i = points.findLastIndex((q) => q.step <= x);
    if (i < 0) return points[0].value;
    const [a, b] = [points[i], points[i + 1]];
    return !b || a.hold || b.step === a.step ? a.value : a.value + ((b.value - a.value) * (x - a.step)) / (b.step - a.step);
  };
  const to = from + length;
  const inside = points.filter((q) => q.step > from && q.step < to).map((q) => ({ step: q.step - from, value: q.value, hold: q.hold }));
  const first = points.findLast((q) => q.step <= from) ?? points[0];
  return [{ step: 0, value: at(from), hold: first.hold ?? false }, ...inside, { step: length, value: at(to), hold: true }];
}
