// Standard MIDI file (type 1) of the arrangement, to continue in another DAW.
import { placeOf } from './pocket.js';
import { LANGS, patternSteps, stepsOf, STEPS_PER_BAR } from './project.js';
import { chordLabel } from './chords.js';
import { sectionKey } from './lyrics.js';
import { detailOf, stepSounds } from './stepdetail.js';
import { KINDS } from './tracks.js';
import { centsOf } from './tuning.js';

const PPQ = 480;
const TICKS_PER_STEP = PPQ / 4;

const text = (type, value) => {
  const bytes = [...new TextEncoder().encode(value)];
  return [0xff, type, ...varLength(bytes.length), ...bytes];
};

export function varLength(value) {
  const out = [value & 0x7f];
  for (let v = value >> 7; v > 0; v >>= 7) out.unshift((v & 0x7f) | 0x80);
  return out;
}

/** events: [{ tick, data:number[], order }] → MTrk chunk bytes. */
function trackChunk(events, endTick) {
  const body = [];
  let last = 0;
  // At the same tick note-offs go first, so that repeated notes are not swallowed.
  for (const e of events.sort((a, b) => a.tick - b.tick || (a.order ?? 0) - (b.order ?? 0))) {
    body.push(...varLength(e.tick - last), ...e.data);
    last = e.tick;
  }
  body.push(...varLength(Math.max(0, endTick - last)), 0xff, 0x2f, 0);
  const n = body.length;
  return [0x4d, 0x54, 0x72, 0x6b, (n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255, ...body];
}

/** Every sounding note of a track on the timeline: { step, pitch, length, velocity, syl }. Positions include swing. */
export function arrangedNotes(p, track) {
  const out = [];
  const index = p.tracks.indexOf(track);
  const swing = (step) => step + placeOf(p, track, step);
  for (const c of p.clips) {
    if (c.track !== track.id || c.mute || !c.pattern) continue;
    const pattern = p.patterns[c.pattern];
    const total = patternSteps(pattern);
    for (let origin = c.start - c.offset; origin < c.start + c.length; origin += total) {
      const add = (local, length, rest, shift = 0) => {
        const step = origin + local;
        if (local >= total || step < c.start || step >= c.start + c.length) return;
        out.push({ step: Math.max(0, swing(step) + shift), length: Math.min(length, c.start + c.length - step), ...rest });
      };
      if (track.type === 'drum') {
        stepsOf(pattern, track.id).forEach((v, i) => {
          const detail = detailOf(pattern, track.id, i);
          if (!(v > 0) || !stepSounds(detail, index, origin + i)) return;
          const hits = pattern.rolls[track.id]?.[i] ?? 1;
          for (let k = 0; k < hits; k++) add(i + k / hits, 1 / hits, { pitch: KINDS[track.kind].gm, velocity: v }, detail?.shift);
        });
      } else for (const n of pattern.notes[track.id] ?? []) add(n.step, n.length, { pitch: n.pitch + 12 * (track.synth.octave ?? 0), velocity: n.velocity, syl: n.syl });
    }
  }
  return out.sort((a, b) => a.step - b.step || a.pitch - b.pitch);
}

const MAJOR_SHARPS = [0, 7, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5];
const MODE_TO_IONIAN = { ionian: 0, dorian: 10, phrygian: 8, lydian: 7, mixolydian: 5, aeolian: 3, locrian: 1, harmonicMinor: 3, minorPentatonic: 3, majorPentatonic: 0, blues: 3 };

/** Sharps (or flats, below zero) of the key of a song, or null when its mode has none. */
export function sharpsOf(p) {
  if (!(p.mode in MODE_TO_IONIAN)) return null;
  return { sharps: MAJOR_SHARPS[(p.key + MODE_TO_IONIAN[p.mode]) % 12], minor: ['aeolian', 'harmonicMinor', 'minorPentatonic', 'blues'].includes(p.mode) };
}

/** Pitch wheel that moves a channel some cents, with the usual reach of two semitones written before it. */
const wheel = (channel, cents) => {
  const v = Math.max(0, Math.min(16383, Math.round(8192 + (cents / 200) * 8192)));
  return [[0xb0 | channel, 101, 0], [0xb0 | channel, 100, 0], [0xb0 | channel, 6, 2], [0xb0 | channel, 38, 0], [0xe0 | channel, v & 127, v >> 7]];
};

/** @param {{ only?: object }} [o] `only`: a single track instead of all of them @returns {Uint8Array} */
export function projectToMidi(p, endStep, { only = null } = {}) {
  const tick = (step) => Math.round(step * TICKS_PER_STEP);
  const end = tick(endStep);
  const tempo = Math.round(60000000 / p.bpm);
  const conductor = [
    { tick: 0, data: text(0x03, p.name) },
    { tick: 0, data: [0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255] },
    { tick: 0, data: [0xff, 0x58, 4, 4, 2, 24, 8] },
  ];
  const key = sharpsOf(p);
  if (key) conductor.push({ tick: 0, data: [0xff, 0x59, 2, key.sharps & 255, key.minor ? 1 : 0] });
  for (const s of p.sections) conductor.push({ tick: tick(s.start), data: text(0x06, s.label) });
  for (const s of p.sections) {
    const words = p.lyricBook.filter((l) => LANGS.includes(l.lang) && l.text.trim() && sectionKey(l.label) === sectionKey(s.label))[0];
    if (words) conductor.push({ tick: tick(s.start), order: 1, data: text(0x01, words.text.trim()) });
  }
  for (const c of p.chords) if (c.start < endStep) conductor.push({ tick: tick(c.start), order: 2, data: text(0x01, chordLabel(c)) });
  const chunks = [trackChunk(conductor, end)];
  const synths = p.tracks.filter((t) => t.type === 'synth');
  // Channels no track uses: a tuned track takes one for each different deviation, because a wheel moves a whole channel.
  const free = Array.from({ length: 16 }, (_, c) => c).filter((c) => c !== 9 && !(only ? [only] : synths).some((_, i) => { const slot = i % 15; return (slot >= 9 ? slot + 1 : slot) === c; }));
  for (const t of p.tracks) {
    if (t.type === 'audio' || (only && t !== only)) continue;
    const notes = arrangedNotes(p, t);
    if (!notes.length) continue;
    const drum = t.type === 'drum';
    // Channel 10 is reserved for drums; melodic tracks share the other fifteen.
    const slot = only ? 0 : synths.indexOf(t) % 15;
    const channel = drum ? 9 : slot >= 9 ? slot + 1 : slot;
    const events = [{ tick: 0, order: -2, data: text(0x03, t.name) }];
    if (!drum) events.push({ tick: 0, order: -1, data: [0xc0 | channel, KINDS[t.kind].gm] });
    const homes = new Map(); // cents → channel
    const tuned = !drum && t.tuning ? notes.map((n) => Math.round(centsOf(t.tuning, n.pitch))) : [];
    if (tuned.some(Boolean)) {
      for (const cents of [...new Set(tuned)].sort((a, b) => Math.abs(a) - Math.abs(b))) {
        const own = homes.size ? free.shift() : channel;
        if (own === undefined) break; // no channels left: what remains goes untuned
        homes.set(cents, own);
        if (own !== channel) events.push({ tick: 0, order: -1, data: [0xc0 | own, KINDS[t.kind].gm] });
        for (const data of wheel(own, cents)) events.push({ tick: 0, order: -1, data });
      }
    }
    notes.forEach((n, i) => {
      const own = homes.get(tuned[i]) ?? channel;
      const from = tick(n.step);
      const pitch = Math.max(0, Math.min(127, n.pitch));
      if (n.syl) events.push({ tick: from, order: 1, data: text(0x05, n.syl) });
      events.push({ tick: from, order: 2, data: [0x90 | own, pitch, Math.max(1, Math.round(n.velocity * 127))] });
      events.push({ tick: Math.max(from + 1, tick(n.step + n.length) - 1), order: 0, data: [0x80 | own, pitch, 0] });
    });
    chunks.push(trackChunk(events, end));
  }
  return new Uint8Array([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, chunks.length, PPQ >> 8, PPQ & 255, ...chunks.flat()]);
}

// ---------- reading ----------

const latin = new TextDecoder('windows-1252');
/** Text of a meta event: UTF-8 when it is valid, the old Western encoding otherwise. */
function readText(bytes) {
  let out;
  try { out = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { out = latin.decode(bytes); }
  return out.replace(/[\u0000-\u001f]+/g, ' ').trim();
}

/**
 * Read a standard MIDI file. Positions and lengths come in steps (a quarter of a beat).
 * @param {Uint8Array} bytes
 * @returns {{ name:string, tempos:{step:number,bpm:number}[], meters:{step:number,num:number,den:number}[], markers:{step:number,text:string}[],
 *   key:{sharps:number,minor:boolean}|null, end:number, damaged:boolean,
 *   tracks:{ name:string, channel:number, program:number|null, notes:{step:number,length:number,pitch:number,velocity:number,syl?:string}[] }[] }}
 */
export function parseMidi(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at) => (at + 4 <= bytes.length ? String.fromCharCode(...bytes.subarray(at, at + 4)) : '');
  let at = 0;
  if (tag(0) === 'RIFF') {
    // Some files wrap the MIDI data in a RIFF container, among other boxes.
    at = 12;
    while (tag(at) && tag(at) !== 'data') { const size = view.getUint32(at + 4, true); at += 8 + size + (size & 1); }
    at += 8;
  }
  if (tag(at) !== 'MThd' || at + 14 > bytes.length) throw new Error('Ese archivo no es un MIDI o está dañado.');
  const division = view.getUint16(at + 12);
  const loose = view.getUint16(at + 8) === 2; // separate pieces: one after another
  if (!division) throw new Error('Ese archivo no es un MIDI o está dañado.');
  // Time in video frames: there are no beats, so it is laid at 120 BPM, two beats per second.
  const frames = 256 - (division >> 8);
  const toStep = division & 0x8000 ? (tick) => (tick * 8) / ((frames === 29 ? 29.97 : frames) * (division & 255 || 1)) : (tick) => (tick * 4) / division;
  const out = { name: '', tempos: [], meters: [], markers: [], key: null, end: 0, damaged: false, tracks: [], words: [] };
  at += 8 + view.getUint32(at + 4);
  let first = true;
  while (at + 8 <= bytes.length) {
    const size = view.getUint32(at + 4);
    if (tag(at) === 'MTrk') {
      if (at + 8 + size > bytes.length) out.damaged = true;
      const from = loose && !first ? Math.ceil(out.end / 16 - 0.01) * 16 : 0;
      readTrack(bytes, at + 8, Math.min(bytes.length, at + 8 + size), (tick) => from + toStep(tick), out, first);
      first = false;
    }
    at += 8 + size;
  }
  if (first) out.damaged = true;
  for (const list of [out.tempos, out.meters, out.markers]) list.sort((a, b) => a.step - b.step);
  singAlong(out);
  return out;
}

/** Karaoke files keep their words in a track without notes: give each syllable to the melody that moves with it. */
function singAlong(out) {
  const { words } = out;
  delete out.words;
  if (words.length < 4 || out.tracks.some((t) => t.notes.some((n) => n.syl))) return;
  const near = (list, step) => { let [a, b] = [0, list.length - 1]; while (a < b) { const m = (a + b) >> 1; if (list[m].step < step - 0.26) a = m + 1; else b = m; } return Math.abs((list[a]?.step ?? 1e9) - step) <= 0.26 ? list[a] : null; };
  let best = null;
  for (const t of out.tracks) {
    if (t.channel === 9) continue;
    const hits = words.filter((w) => near(t.notes, w.step)).length;
    // Of two that match, the one with fewer notes besides the words.
    const score = hits / words.length - 0.2 * Math.min(1, Math.abs(t.notes.length - words.length) / words.length);
    if (hits > words.length * 0.6 && (!best || score > best.score)) best = { t, score };
  }
  if (best) for (const w of words) { const n = near(best.t.notes, w.step); if (n && !n.syl) n.syl = w.text; }
}

/** One track chunk. A track that uses several channels comes out as one part per channel. */
function readTrack(bytes, from, to, toStep, out, first) {
  let at = from;
  let tick = 0;
  let status = 0;
  let running = 0; // last channel message: the ones that follow may leave its first byte out
  let name = '';
  const parts = new Map(); // channel → { program, notes, open, pedal, waiting }
  const words = new Map(); // tick → syllable
  const part = (channel) => {
    if (!parts.has(channel)) parts.set(channel, { program: null, notes: [], open: new Map(), pedal: false, waiting: [] });
    return parts.get(channel);
  };
  const number = () => {
    let v = 0;
    for (let i = 0; i < 4 && at < to; i++) {
      const b = bytes[at++];
      v = (v << 7) | (b & 0x7f);
      if (b < 0x80) break;
    }
    return v;
  };
  const close = (note) => { note.end = tick; };
  const release = (own, pitch) => {
    const note = own.open.get(pitch)?.shift();
    if (!note) return;
    // With the sustain pedal down a note keeps sounding until the pedal comes up.
    if (own.pedal) own.waiting.push(note);
    else close(note);
  };
  const strike = (own, pitch, velocity) => {
    own.waiting = own.waiting.filter((n) => n.pitch !== pitch || close(n));
    const note = { tick, end: null, pitch, velocity: velocity / 127 };
    if (!own.open.has(pitch)) own.open.set(pitch, []);
    own.open.get(pitch).push(note);
    own.notes.push(note);
  };
  while (at < to) {
    tick += number();
    if (at >= to) break;
    status = bytes[at] >= 0x80 ? bytes[at++] : running;
    if (status === 0xff) {
      const type = bytes[at++];
      const size = number();
      const data = bytes.subarray(at, Math.min(to, at + size));
      at += size;
      const step = toStep(tick);
      if (type === 0x2f) break;
      if (type === 0x03 && !name) name = readText(data);
      if (type === 0x05 && data.length) words.set(tick, readText(data).replace(/[-_\s]+$/, ''));
      if ((type === 0x01 || type === 0x05) && data.length) {
        const said = readText(data);
        // «@T» is the title in a karaoke file; the other «@» lines are about the file.
        if (said.startsWith('@T')) out.name ||= said.slice(2).trim();
        else if (!said.startsWith('@')) { const syl = said.replace(/^[\\/]+/, '').replace(/[-_\s]+$/, ''); if (syl && syl.length < 24) out.words.push({ step, text: syl }); }
      }
      if (type === 0x06 && data.length) out.markers.push({ step, text: readText(data) });
      if (type === 0x51 && data.length === 3) {
        const micros = (data[0] << 16) | (data[1] << 8) | data[2];
        if (micros) out.tempos.push({ step, bpm: 60000000 / micros });
      }
      if (type === 0x58 && data.length >= 2 && data[0]) out.meters.push({ step, num: data[0], den: 2 ** data[1] });
      if (type === 0x59 && data.length >= 2) out.key ??= { sharps: (data[0] << 24) >> 24, minor: data[1] === 1 };
      continue;
    }
    if (status === 0xf0 || status === 0xf7) {
      at += number();
      continue;
    }
    if (status < 0x80 || status > 0xef) { out.damaged = true; break; } // data without a status: nothing after this can be trusted
    running = status;
    const own = () => part(status & 15);
    const a = bytes[at++];
    const kind = status & 0xf0;
    const b = kind === 0xc0 || kind === 0xd0 ? 0 : bytes[at++];
    if (at > to) { out.damaged = true; break; }
    if (kind === 0x90 && b > 0) strike(own(), a & 127, b & 127);
    else if (kind === 0x80 || kind === 0x90) release(own(), a & 127);
    else if (kind === 0xc0) own().program ??= a & 127;
    else if (kind === 0xb0 && a === 64) {
      own().pedal = b >= 64;
      if (b < 64) own().waiting.splice(0).forEach(close);
    }
  }
  if (first && !out.name) out.name = name;
  out.end = Math.max(out.end, toStep(tick));
  const sounding = [...parts].filter(([, own]) => own.notes.length);
  for (const [channel, own] of sounding) {
    const notes = own.notes.map((n) => ({ step: toStep(n.tick), length: toStep(Math.max(1, (n.end ?? tick) - n.tick)), pitch: n.pitch, velocity: n.velocity }));
    if (sounding.length === 1) own.notes.forEach((n, i) => { if (words.get(n.tick)) { notes[i].syl = words.get(n.tick); words.delete(n.tick); } });
    out.tracks.push({ name, channel, program: own.program, notes: notes.sort((x, y) => x.step - y.step || x.pitch - y.pitch) });
  }
}
