// Cubase projects (.cpr), read from their bytes: a RIFF file whose chunks hold a tree of objects.
// Written from the shape of the files themselves, checked with projects saved by Cubase 14.
import { hexColor, ImportError, MAX_CLIPS, MAX_NOTES, neutralSong } from './neutral.js';

const PPQ = 480; // ticks of a quarter note in every project
const toStep = (ticks) => (ticks * 4) / PPQ;
const FIRST = 0xff; // last byte of the tag that introduces a class
const BASE = 0xfe; // last byte of the tag of a class another one is built on
const HOLDERS = /^M(Instrument|Midi|Audio|Drum|Sampler)TrackEvent$/;

/** Text of the file: a length, the letters (UTF-8 when marked) and a zero. */
function textAt(o, at) {
  const size = o.view.getUint32(at);
  if (size > 4096 || at + 4 + size > o.bytes.length) return null;
  const text = new TextDecoder().decode(o.bytes.subarray(at + 4, at + 4 + size)).replace(/\0[\s\S]*$/, '');
  return { text, next: at + 4 + size };
}

/** Name of a class when the bytes look like one, otherwise null. */
function classAt(o, at, end) {
  if (at + 7 > end) return null;
  const size = o.view.getUint32(at);
  if (size < 3 || size > 80 || at + 6 + size > end || o.bytes[at + 3 + size] !== 0) return null;
  let name = '';
  for (let k = 0; k < size - 1; k++) {
    const c = o.bytes[at + 4 + k];
    if (c < 0x21 || c > 0x7e) return null;
    name += String.fromCharCode(c);
  }
  return { name, next: at + 6 + size };
}

/**
 * Objects inside a stretch of bytes. Each one says how long it is, so what is not understood can be
 * stepped over; between objects there are plain values, which are searched byte by byte.
 */
function objectsIn(o, from, to, depth = 0) {
  const found = [];
  if (depth > 40) return found;
  const wide = o.word === 8;
  const sizeAt = (at) => (wide ? o.view.getUint32(at) * 2 ** 32 + o.view.getUint32(at + 4) : o.view.getUint32(at));
  const take = (cls, at, body, size) => { const node = { cls, at, body, end: body + size, kids: null }; node.kids = objectsIn(o, body, node.end, depth + 1); found.push(node); return node.end; };
  let at = from;
  while (at + o.word + 2 <= to) {
    const first = o.bytes[at];
    if (first !== 0xff && first !== 0x80) { at += 1; continue; }
    if ((o.budget -= 1) < 0) throw new ImportError('Ese proyecto de Cubase es demasiado enredado para leerlo aquí.');
    if (first === 0xff) {
      let k = 1;
      while (k < o.word - 1 && o.bytes[at + k] === 0xff) k += 1;
      const last = o.bytes[at + o.word - 1];
      const cls = k === o.word - 1 && (last === FIRST || last === BASE) ? classAt(o, at + o.word, to) : null;
      if (cls && last === BASE) { o.classes.set(at - o.base, cls.name); at = cls.next; continue; }
      if (cls && cls.next + o.word <= to) {
        const size = sizeAt(cls.next);
        if (cls.next + o.word + size <= to) { o.classes.set(at - o.base, cls.name); at = take(cls.name, at, cls.next + o.word, size); continue; }
      }
    } else if (at + 2 * o.word <= to) {
      const cls = o.classes.get(wide ? (o.view.getUint32(at) & 0x7fffffff) * 2 ** 32 + o.view.getUint32(at + 4) : o.view.getUint32(at) & 0x7fffffff);
      const size = cls ? sizeAt(at + o.word) : 0;
      if (cls && at + 2 * o.word + size <= to) { at = take(cls, at, at + 2 * o.word, size); continue; }
    }
    at += 1;
  }
  return found;
}

/** Named values: name, kind (1 whole number, 4 decimal, 8 text, 2 a group of them). Null when it is something else. */
function valuesAt(o, at, end, count, depth = 0) {
  const out = {};
  for (let i = 0; i < count; i++) {
    if (depth > 12 || at + 7 > end) return null;
    const name = textAt(o, at);
    if (!name || name.next + 2 > end) return null;
    const kind = o.view.getUint16(name.next);
    at = name.next + 2;
    if (kind === 1 || kind === 4) {
      if (at + 8 > end) return null;
      out[name.text] = kind === 4 ? o.view.getFloat64(at) : o.view.getInt32(at) * 2 ** 32 + o.view.getUint32(at + 4);
      at += 8;
    } else if (kind === 8) {
      const text = textAt(o, at);
      if (!text) return null;
      out[name.text] = text.text;
      at = text.next;
    } else if (kind === 2 && at + 6 <= end && o.view.getUint16(at) === 6) {
      const group = valuesAt(o, at + 6, end, o.view.getUint32(at + 2), depth + 1);
      if (!group) return null;
      out[name.text] = group.values;
      at = group.next;
    } else return null;
  }
  return { values: out, next: at };
}
const valuesOf = (o, node) => valuesAt(o, node.body + 4, node.end, Math.min(10000, o.view.getUint32(node.body)))?.values ?? null;

/** Sections of the file: a ROOT chunk with the name and an ARCH chunk with the objects. */
export function cprSections(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const word = (at) => String.fromCharCode(...bytes.subarray(at, at + 4));
  const wide = word(0) === 'RIF2';
  const size = wide ? 8 : 4;
  if (bytes.length < 24 || (!wide && word(0) !== 'RIFF') || word(4 + size) !== 'NUND') throw new ImportError('Ese archivo no es un proyecto de Cubase o está dañado.');
  const sections = new Map();
  let at = 8 + size;
  let name = '';
  let cut = false;
  while (at + 4 + size <= bytes.length) {
    const id = word(at);
    const n = wide ? view.getUint32(at + 4) * 2 ** 32 + view.getUint32(at + 8) : view.getUint32(at + 4);
    const start = at + 4 + size;
    if (start + n > bytes.length) { cut = true; break; }
    if (id === 'ROOT' && n >= 5) name = textAt({ bytes, view }, start)?.text ?? '';
    else if (id === 'ARCH') sections.set(name, { start, end: start + n });
    at = start + n;
  }
  return { sections, word: size, view, bytes, cut };
}

const all = (nodes, test, out = []) => { for (const k of nodes) { if (test.test(k.cls)) out.push(k); all(k.kids, test, out); } return out; };
const child = (node, test) => node.kids.find((k) => test.test(k.cls));

/** Every event on the timeline begins the same: two bytes, position, length and offset. */
const eventAt = (o, node) => (node.end - node.body < 26 ? null : { start: o.view.getFloat64(node.body + 2), length: o.view.getFloat64(node.body + 10), offset: o.view.getFloat64(node.body + 18) });
const sane = (v, most = 1e9) => Number.isFinite(v) && v >= 0 && v < most;

function readTempo(o, node, song) {
  const count = o.view.getUint32(node.body);
  let at = node.body + 4;
  for (let i = 0; i < count && at + 22 <= node.end; i++, at += 22) {
    const beat = o.view.getFloat32(at);
    const tick = o.view.getFloat64(at + 12);
    if (beat > 0.05 && beat < 6 && sane(tick)) song.tempos.push({ step: toStep(tick), bpm: Math.round(60000 / beat) / 1000 });
  }
  if (at + 6 > node.end) return;
  const fixed = o.view.getFloat32(at);
  // The project can ignore its tempo track and run at a single tempo.
  if (o.view.getUint16(at + 4) === 1 && fixed >= 10 && fixed <= 400) song.tempos = [{ step: 0, bpm: fixed }];
}

function readMeter(o, node, song) {
  const count = o.view.getUint32(node.body);
  for (let i = 0, at = node.body + 4; i < count && at + 16 <= node.end; i++, at += 16) {
    const num = o.view.getUint16(at + 4);
    const den = o.view.getUint16(at + 6);
    if (num >= 1 && num <= 64 && [1, 2, 4, 8, 16, 32, 64].includes(den)) song.meters.push({ step: toStep(o.view.getUint32(at)), num, den });
  }
}

/** Notes of a part. Stops at the first thing it does not know, and says so. */
function readPart(o, node, room) {
  const { view, bytes } = o;
  const name = textAt(o, node.body);
  const out = { name: name?.text ?? '', notes: [], controls: 0, broken: false };
  if (!name) return { ...out, broken: true };
  let at = name.next + (o.word === 8 ? 20 : 12);
  if (at + 4 > node.end) return { ...out, broken: true };
  const count = view.getUint32(at);
  if (!count) return out;
  if (at + 5 > node.end) return { ...out, broken: true };
  const inline = bytes[at + 4];
  at += 5;
  const wide = o.word === 8;
  // The first part of the file also introduces the kinds of event.
  for (let i = 0; i < inline; i++) {
    const cls = bytes[at] === 0xff ? classAt(o, at + o.word, node.end) : null;
    if (!cls) return { ...out, broken: count > 0 };
    const base = bytes[at + o.word - 1] === BASE;
    at = cls.next + (base ? 0 : o.word);
    if (base) i -= 1; // a base class comes for free, before the one that needs it
  }
  const object = () => {
    const introduces = bytes[at] === 0xff;
    let cls = null;
    while (bytes[at] === 0xff) {
      cls = classAt(o, at + o.word, node.end);
      if (!cls) return false;
      const base = bytes[at + o.word - 1] === BASE;
      at = cls.next;
      if (!base) break;
    }
    if (!introduces) at += o.word;
    if (at + o.word > node.end) return false;
    at += o.word + (wide ? view.getUint32(at + 4) : view.getUint32(at));
    return at <= node.end;
  };
  for (let i = 0; i < count; i++) {
    if (at + 18 > node.end) { out.broken = true; break; }
    const status = bytes[at];
    const position = view.getFloat64(at + 1);
    const [channel, one, two] = [bytes[at + 9], bytes[at + 10], bytes[at + 11]];
    const properties = view.getUint16(at + 16);
    if (status < 0x80 || !Number.isFinite(position)) { out.broken = true; break; }
    at += 18;
    let fine = true;
    for (let k = 0; k < properties && fine; k++) {
      if (at + 6 > node.end) { fine = false; break; }
      const kind = view.getUint16(at + 4);
      at += 6;
      if (kind === 1 || kind === 4) at += 8;
      else if (kind === 8) at += 4 + view.getUint32(at);
      else fine = (kind & 0xf) === 2 && object();
      if (at > node.end) fine = false;
    }
    if (!fine) { out.broken = true; break; }
    if ((status & 0xf0) !== 0x90) { out.controls += 1; if (status >= 0xf0) { out.broken = i + 1 < count; break; } continue; }
    if (at + 25 > node.end) { out.broken = true; break; }
    const length = view.getFloat64(at);
    at += 25;
    if (out.notes.length < room && two > 0 && sane(length)) out.notes.push({ tick: position, ticks: length, pitch: one, velocity: two / 127, midi: channel });
  }
  return out;
}

/** The strip of a track: its fader in decibels and its panner, kept among the settings of its effects. */
function readStrip(o, node) {
  const strip = { gain: 1, pan: 0, plugins: [] };
  const latin = o.latin ??= new TextDecoder('latin1').decode(o.bytes);
  const inside = latin.slice(node.body, node.end);
  const anchor = inside.indexOf('Volume\0');
  if (anchor >= 0) {
    const mark = inside.indexOf('AnchorValue\0\0\x04', anchor);
    if (mark >= 0 && mark - anchor < 60 && node.body + mark + 22 <= node.end) {
      const db = o.view.getFloat64(node.body + mark + 14);
      if (Number.isFinite(db) && db < 30) strip.gain = 10 ** (Math.max(-120, db) / 20);
    }
  }
  const list = [...inside.matchAll(/Plugin Name\0\0\x08/g)];
  list.forEach((m, i) => {
    const text = textAt(o, node.body + m.index + 14);
    if (!text?.text) return;
    if (/^(Standard Panner|Panner|MixerPanner)$/.test(text.text)) {
      // The panner of the output comes last; its settings begin with where it points, 0 to 1.
      const state = inside.indexOf('audioComponent\0', m.index);
      const at = node.body + state + 15;
      if (state >= 0 && state < (list[i + 1]?.index ?? Infinity) && at + 12 <= node.end) { const v = o.view.getFloat32(at + 8, true); strip.pan = v >= 0 && v <= 1 ? v * 2 - 1 : 0; }
    } else if (!/^(Input Filter|EQ)$/.test(text.text)) strip.plugins.push(text.text.slice(0, 60));
  });
  return strip;
}

/** The effects of a track are written before and after its instrument: what is in the middle makes the sound. */
function instrumentOf(plugins) {
  const half = (plugins.length - 1) / 2;
  const middle = Number.isInteger(half) && plugins.slice(0, half).every((x, i) => x === plugins[half + 1 + i]);
  return middle ? [plugins[half], ...plugins.slice(0, half)] : plugins;
}

/** Colours of the project: sixteen names, each one with its colour. */
function readPalette(o, from, to) {
  const latin = o.latin ??= new TextDecoder('latin1').decode(o.bytes);
  let at = latin.indexOf('Event Colors\0', from);
  if (at < 0 || at > to) return [];
  at = textAt(o, at - 4)?.next ?? to;
  if (at + 4 > to) return [];
  // In wide files another four bytes come before the count.
  let count = o.view.getUint32(at);
  at += 4;
  const colors = [];
  if (count > 256) return [];
  for (let i = 0; i < count && at + 8 <= to; i++) {
    const name = textAt(o, at);
    if (!name || !name.text || name.next + 4 > to) { if (i) break; at += 4; count += 1; continue; }
    colors.push(hexColor(o.bytes[name.next + 1], o.bytes[name.next + 2], o.bytes[name.next + 3]));
    at = name.next + 4;
  }
  return colors;
}

/** Colour number of a track: a four-letter tag among its own values, 0 when nobody chose one. */
function colorIndex(o, node) {
  const names = child(node, /^MListNode$/);
  const tag = [0x62, 0x72, 0x61, 0x46, 0, 1, 0, 0, 0, 0];
  let from = names?.end ?? node.body;
  for (const next of [...node.kids.filter((k) => k !== names), { at: node.end, end: node.end }]) {
    for (let at = from; at + 14 <= next.at; at++) if (tag.every((v, k) => o.bytes[at + k] === v)) return o.view.getUint32(at + 10);
    from = next.end;
  }
  return 0;
}

/** Drum patterns of the step editor: lanes with a note each, and hits with their force. */
function readDrumPatterns(o, node) {
  const data = node.kids.filter((k) => k.cls === 'FAttributes').map((k) => valuesOf(o, k)).find((v) => v?.Patterns && v?.LaneMetaDataList);
  if (!data) return null;
  const list = (group) => Object.entries(group ?? {}).filter(([k, v]) => /^\d+$/.test(k) && v && typeof v === 'object');
  const lanes = Object.fromEntries(list(data.LaneMetaDataList));
  const out = new Map();
  for (const [number, pattern] of list(data.Patterns)) {
    const cell = 16 / 2 ** Math.max(0, Math.min(6, (pattern.StepResolution ?? 3) + 1)); // 3 is a sixteenth
    const found = { length: Math.max(1, pattern.NrOfSteps ?? 16) * cell, notes: [], swing: pattern.Swing ?? 0, euclid: 0 };
    for (const [lane, own] of list(pattern.Lanes)) {
      const meta = lanes[lane];
      if (!meta || meta.Mute) continue;
      if (own.EucPulse) found.euclid += 1;
      for (const [step, hit] of list(own.Steps)) {
        if (!hit.State || Number(step) >= (own.NrOfSteps ?? 16)) continue;
        const repeats = Math.max(1, Math.min(6, Math.round(hit.NrOfRepeats ?? 1)));
        for (let k = 0; k < repeats; k++) found.notes.push({ step: (Number(step) + k / repeats) * cell, length: cell / repeats, pitch: meta.Pitch ?? 36, velocity: Math.max(0.05, Math.min(1, hit.Velocity ?? 0.8)) });
      }
    }
    out.set(Number(number), found);
  }
  return out;
}

/** An audio event: which file it plays, from where and for how long. */
function readAudio(o, node) {
  const clip = child(node, /^PAudioClip$/);
  const event = eventAt(o, node);
  if (!event || !sane(event.start) || !sane(event.length, 1e11)) return null;
  const path = clip && all(clip.kids, /^FNPath$/)[0];
  const media = clip && all(clip.kids, /^AudioFile$/)[0];
  const rate = media && media.end - media.body >= 18 ? o.view.getFloat32(media.body + 14) : 0;
  return { ...event, name: (path && textAt(o, path.body)?.text) || (clip && textAt(o, clip.body)?.text) || '', rate: rate >= 8000 && rate <= 384000 ? rate : 44100 };
}

/** Read a project. Throws an ImportError with a clear message when it is not one. */
export function parseCpr(bytes) {
  const o = cprSections(bytes);
  const main = o.sections.get('Arrangement1') ?? [...o.sections].find(([name]) => name.startsWith('Arrangement'))?.[1];
  if (!main) throw new ImportError(o.cut ? 'Ese proyecto de Cubase está cortado: le falta la canción.' : 'Ese proyecto de Cubase no tiene una canción que reconozca. Abre y guarda el proyecto con una versión reciente de Cubase.');
  const song = neutralSong('Cubase');
  song.byTrack = true;
  song.damaged = o.cut;
  const about = o.sections.get('Version');
  if (about) song.version = new TextDecoder('latin1').decode(o.bytes.subarray(about.start, about.end)).match(/Version (\d+(?:\.\d+)*)/)?.[1] ?? '';
  Object.assign(o, { base: main.start, classes: new Map(), budget: 5000000 });
  const tree = objectsIn(o, main.start, main.end);
  const palette = readPalette(o, main.start, main.end);

  const tempo = all(tree, /^MTempoTrackEvent$/)[0];
  if (tempo) readTempo(o, tempo, song);
  const meter = all(tree, /^MSignatureTrackEvent$/)[0];
  if (meter) readMeter(o, meter, song);
  song.bpm = song.tempos[0]?.bpm ?? null;
  if (song.meters[0]?.step === 0) song.meter = { num: song.meters[0].num, den: song.meters[0].den };

  let room = MAX_NOTES;
  let controls = 0;
  let hidden = 0;
  let broken = 0;
  let euclid = 0;
  let drawn = 0;
  const swings = new Set();
  const others = new Set();
  for (const track of all(tree, /^M\w+TrackEvent$/)) {
    if (!HOLDERS.test(track.cls)) {
      if (/^M(Video|Arranger|Transpose|Chord)TrackEvent$/.test(track.cls)) others.add(track.cls);
      continue;
    }
    const list = child(track, /^MListNode$/);
    if (!list) continue;
    const machine = child(track, /^M(Audio|Instrument|Midi)Track$/);
    const strip = machine ? readStrip(o, machine) : { gain: 1, pan: 0, plugins: [] };
    const audio = track.cls === 'MAudioTrackEvent';
    const name = textAt(o, list.body)?.text ?? '';
    const [plugin = '', ...effects] = audio ? ['', ...new Set(strip.plugins)] : instrumentOf(strip.plugins.filter((x) => x !== name));
    const id = song.channels.length;
    const patterns = readDrumPatterns(o, track);
    const color = palette[colorIndex(o, track) - 1] ?? null;
    song.channels.push({ id, name: name || `Pista ${id + 1}`, source: audio ? 'audio' : track.cls === 'MSamplerTrackEvent' ? 'sampler' : plugin ? 'plugin' : 'midi', plugin, external: false, vendor: '', file: '', color, root: 60, gain: strip.gain, bus: 1, pan: strip.pan, mute: false, kit: track.cls === 'MDrumTrackEvent' || Boolean(patterns), children: [], strip: '' });
    song.effects.push(...effects.map((x) => ({ name: x, at: name })));

    const made = new Map();
    for (const node of list.kids) {
      if (song.clips.length >= MAX_CLIPS) { song.damaged = true; break; }
      if (node.cls === 'MMidiPartEvent') {
        const event = eventAt(o, node);
        const part = child(node, /^MMidiPart$/);
        if (!event || !part || !sane(event.start) || !(event.length > 0) || !sane(event.length)) continue;
        const read = readPart(o, part, room);
        controls += read.controls;
        if (read.broken) broken += 1;
        // Only what the part shows: its edges can hide notes that are still inside.
        const shown = read.notes.filter((n) => n.tick - event.offset >= -0.5 && n.tick - event.offset < event.length);
        hidden += read.notes.length - shown.length;
        if (!shown.length) continue;
        room -= shown.length;
        const pattern = { id: song.patterns.length, name: read.name || name, length: toStep(event.length), notes: shown.map((n) => ({ channel: id, step: Math.max(0, toStep(n.tick - event.offset)), length: Math.min(toStep(n.ticks), toStep(event.length - (n.tick - event.offset))), pitch: n.pitch, velocity: n.velocity, pan: 0, cents: 0, tone: 0, slide: false })) };
        song.patterns.push(pattern);
        song.clips.push({ pattern: pattern.id, start: toStep(event.start), length: pattern.length, offset: 0, mute: false, lane: id });
      } else if (node.cls === 'MPatternEvent') {
        const v = valuesOf(o, node);
        const source = patterns?.get(v?.patternNr);
        if (!v || !source || !sane(v.Start) || !(v.Length > 0)) { broken += 1; continue; }
        if (!made.has(v.patternNr)) {
          euclid += source.euclid;
          if (source.swing) swings.add(Math.round(source.swing * 100));
          made.set(v.patternNr, song.patterns.length);
          song.patterns.push({ id: song.patterns.length, name: `${name} ${v.patternNr + 1}`, length: source.length, notes: source.notes.map((n) => ({ ...n, channel: id, pan: 0, cents: 0, tone: 0, slide: false })) });
        }
        song.clips.push({ pattern: made.get(v.patternNr), start: toStep(v.Start), length: toStep(v.Length), offset: 0, mute: false, lane: id });
      } else if (node.cls === 'MAudioEvent') {
        const a = readAudio(o, node);
        if (!a) { broken += 1; continue; }
        song.clips.push({ audio: id, file: a.name, start: toStep(a.start), seconds: a.length / a.rate, length: null, trim: Math.max(0, a.offset / a.rate) || 0, mute: false, lane: id });
      }
    }
    drawn += all(track.kids, /^MAutoListNode$/).filter((k) => { const t = textAt(o, k.body); const at = (t?.next ?? k.end) + (o.word === 8 ? 20 : 12); return at + 4 <= k.end && o.view.getUint32(at) > 0; }).length;
  }

  for (const track of all(tree, /^MMarkerTrackEvent$/)) {
    for (const node of child(track, /^MListNode$/)?.kids ?? []) {
      // No project at hand had markers: this follows the shape every other event has.
      const start = node.end - node.body >= 10 ? o.view.getFloat64(node.body + 2) : NaN;
      if (/Marker/.test(node.cls) && sane(start, 1e7)) song.markers.push({ step: toStep(start), text: markerName(o, node) || `Marcador ${song.markers.length + 1}` });
    }
  }

  if (controls) song.missing.push(`${controls.toLocaleString('es')} ${controls === 1 ? 'movimiento de controlador MIDI (rueda de tono, pedal o modulación) no entra' : 'movimientos de controladores MIDI (rueda de tono, pedal, modulación) no entran'}.`);
  if (hidden) song.missing.push(`${hidden.toLocaleString('es')} ${hidden === 1 ? 'nota estaba fuera de los bordes de su parte: Cubase no la tocaba y no entra' : 'notas estaban fuera de los bordes de su parte: Cubase no las tocaba y no entran'}.`);
  if (broken) song.missing.push(`${broken} ${broken === 1 ? 'parte tiene' : 'partes tienen'} datos que no reconozco: ${broken === 1 ? 'entra' : 'entran'} hasta donde se pudo leer.`);
  if (drawn) song.missing.push(`${drawn} ${drawn === 1 ? 'pista tiene' : 'pistas tienen'} automatización dibujada, que no entra.`);
  if (euclid) song.missing.push(`${euclid} ${euclid === 1 ? 'fila usa' : 'filas usan'} el ritmo automático del editor de patrones de Cubase, que no se puede leer: vuelve a escribir esos golpes.`);
  if (swings.size) song.missing.push(`Los patrones de batería usan swing (${[...swings].join(' %, ')} %). Aquí el swing es de toda la canción: ajústalo de oído.`);
  if (others.size) song.missing.push('Las pistas de acordes, arreglo, transposición o vídeo no entran.');
  if (song.channels.length) song.missing.push('Cubase no deja claro qué pistas estaban en silencio o en solo: todas entran sonando.');
  if (!song.channels.length) song.missing.push('El proyecto no tiene pistas de instrumento ni de audio.');
  return song;
}

/** First readable text inside a marker. */
function markerName(o, node) {
  for (let at = node.body + 10; at + 8 < node.end; at++) {
    const size = o.view.getUint32(at);
    if (size < 2 || size > 200 || at + 4 + size > node.end || o.bytes[at + 3 + size] !== 0xbf) continue;
    const t = textAt(o, at);
    if (t?.text && !/[\u0000-\u001f\ufffd]/.test(t.text)) return t.text.slice(0, 24);
  }
  return '';
}

