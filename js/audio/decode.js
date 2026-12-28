// Any sound file into the app. The browser reads the common ones; the studio formats it does not know are unpacked here.
import { decodeAdpcm, decodeLossless, losslessTrack } from './packed.js';
import { encodeWavFloat } from './wav.js';

/** What file dialogs offer: every sound, plus the names some systems do not recognise as such. Videos bring their sound. */
export const AUDIO_ACCEPT = 'audio/*,video/mp4,video/quicktime,video/webm,.wav,.wave,.bwf,.rf64,.w64,.mp3,.flac,.ogg,.oga,.opus,.m4a,.m4b,.aac,.mp4,.mov,.webm,.weba,.mka,.mkv,.aif,.aiff,.aifc,.caf,.au,.snd';
const NAMES = new RegExp(`(${AUDIO_ACCEPT.split(',').filter((x) => x.startsWith('.')).map((x) => `\\${x}`).join('|')})$`, 'i');
export const isSoundFile = (f) => /^audio\/(?!midi|x-midi|mid)/.test(f.type) || NAMES.test(f.name);
export const FORMAT_LIST = 'WAV, AIFF, FLAC, Apple Lossless, MP3, M4A, AAC, OGG, Opus, CAF, W64, AU y el sonido de un vídeo MP4, MOV o WebM';

const text = (v, at, n = 4) => { let s = ''; for (let i = 0; i < n && at + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(at + i)); return s; };
const viewOf = (bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

// ---------- numbers ----------

const mulaw = (b) => { const u = ~b & 255; const s = (((u & 15) << 3) + 132) << ((u >> 4) & 7); return ((u & 128 ? 132 - s : s - 132)) / 32768; };
const alaw = (b) => { const a = b ^ 0x55; const e = (a >> 4) & 7; const m = (a & 15) << 4; const s = e ? (m + 264) << (e - 1) : m + 8; return (a & 128 ? s : -s) / 32768; };

/** @param form { kind: 'int'|'uint'|'float'|'ulaw'|'alaw', bits, little, channels, stride } */
function samples(v, at, size, { kind, bits, little, channels, stride }) {
  const bytes = Math.ceil(bits / 8);
  const step = stride || bytes * channels;
  const frames = Math.floor(Math.min(size, v.byteLength - at) / step);
  if (!(frames > 0) || channels < 1) throw new Error('El archivo no tiene sonido dentro.');
  const read = {
    float4: (o) => v.getFloat32(o, little), float8: (o) => v.getFloat64(o, little),
    int1: (o) => v.getInt8(o) / 128, uint1: (o) => (v.getUint8(o) - 128) / 128, int2: (o) => v.getInt16(o, little) / 32768,
    int3: (o) => (little ? (v.getInt8(o + 2) << 16) | v.getUint16(o, true) : (v.getInt8(o) << 16) | v.getUint16(o + 1)) / 8388608,
    int4: (o) => v.getInt32(o, little) / 2147483648, ulaw1: (o) => mulaw(v.getUint8(o)), alaw1: (o) => alaw(v.getUint8(o)),
  }[kind + bytes];
  if (!read) throw new Error('Este archivo guarda el sonido de una forma poco común que la app no conoce.');
  return Array.from({ length: channels }, (_, c) => { const out = new Float32Array(frames); for (let i = 0; i < frames; i++) out[i] = read(at + i * step + c * bytes); return out; });
}

// ---------- boxes ----------

/** Rate of an AIFF: a number of 80 bits. */
const wide = (v, at) => { const e = v.getUint16(at) & 0x7fff; return (v.getUint32(at + 2) * 2 ** 32 + v.getUint32(at + 6)) * 2 ** (e - 16383 - 63); };

function* chunks(v, from, little) {
  for (let at = from; at + 8 <= v.byteLength;) {
    const size = v.getUint32(at + 4, little);
    yield { id: text(v, at), at: at + 8, size };
    at += 8 + size + (size & 1);
  }
}

function aiff(v) {
  let form = null;
  let sound = null;
  for (const c of chunks(v, 12)) {
    if (c.id === 'COMM') {
      const packed = text(v, 8) === 'AIFC' ? text(v, c.at + 18) : 'NONE';
      const bits = v.getInt16(c.at + 6);
      const kind = { NONE: 'int', twos: 'int', sowt: 'int', in24: 'int', in32: 'int', 'raw ': 'uint', fl32: 'float', FL32: 'float', fl64: 'float', FL64: 'float', ulaw: 'ulaw', ULAW: 'ulaw', alaw: 'alaw', ALAW: 'alaw' }[packed];
      if (!kind) throw new Error('Este AIFF va comprimido de una forma que la app no conoce.');
      form = { kind, little: packed === 'sowt', channels: v.getInt16(c.at), bits: /law/i.test(kind) ? 8 : /32/.test(packed) ? 32 : /64/.test(packed) ? 64 : /24/.test(packed) ? 24 : bits, rate: wide(v, c.at + 8), frames: v.getUint32(c.at + 2) };
    }
    if (c.id === 'SSND') { const skip = v.getUint32(c.at); sound = { at: c.at + 8 + skip, size: c.size - 8 - skip }; }
  }
  if (!form || !sound) throw new Error('El AIFF está incompleto.');
  return { rate: form.rate, channels: samples(v, sound.at, sound.size, form) };
}

function caf(v) {
  let form = null;
  for (let at = 8; at + 12 <= v.byteLength;) {
    const id = text(v, at);
    const size = v.getInt32(at + 4) * 2 ** 32 + v.getUint32(at + 8);
    at += 12;
    if (id === 'desc') {
      const packed = text(v, at + 8);
      const flags = v.getUint32(at + 12);
      const kind = { lpcm: flags & 1 ? 'float' : 'int', ulaw: 'ulaw', alaw: 'alaw' }[packed];
      if (!kind) throw new Error('Este CAF va comprimido. Expórtalo como WAV o AIFF desde el programa que lo hizo.');
      form = { rate: v.getFloat64(at), kind, little: Boolean(flags & 2), stride: v.getUint32(at + 16), channels: v.getUint32(at + 24), bits: v.getUint32(at + 28) || 8 };
    }
    if (id === 'data') {
      if (!form) break;
      return { rate: form.rate, channels: samples(v, at + 4, size < 0 ? v.byteLength : size - 4, form) };
    }
    at += Math.max(0, size);
  }
  throw new Error('El CAF está incompleto.');
}

const AU = { 1: ['ulaw', 8], 2: ['int', 8], 3: ['int', 16], 4: ['int', 24], 5: ['int', 32], 6: ['float', 32], 7: ['float', 64], 27: ['alaw', 8] };
function au(v) {
  const [kind, bits] = AU[v.getUint32(12)] ?? [];
  if (!kind) throw new Error('Este AU va comprimido de una forma que la app no conoce.');
  const from = v.getUint32(4);
  return { rate: v.getUint32(16), channels: samples(v, from, v.byteLength - from, { kind, bits, channels: v.getUint32(20) }) };
}

/** Shape of the numbers, as every kind of WAV writes it. */
function waveForm(v, at, size) {
  let code = v.getUint16(at, true);
  if (code === 0xfffe && size >= 40) code = v.getUint16(at + 24, true);
  const bits = v.getUint16(at + 14, true);
  if (code === 2 || code === 17) return { code, channels: v.getUint16(at + 2, true), rate: v.getUint32(at + 4, true), block: v.getUint16(at + 12, true) };
  const kind = { 1: bits <= 8 ? 'uint' : 'int', 3: 'float', 6: 'alaw', 7: 'ulaw' }[code];
  if (!kind) throw new Error('Este WAV va comprimido de una forma que la app no conoce.');
  return { kind, bits, little: true, channels: v.getUint16(at + 2, true), rate: v.getUint32(at + 4, true), stride: v.getUint16(at + 12, true) };
}

/** Long WAV files: RF64 and BW64 keep their real size in a box of their own; Sony Wave64 has boxes with wide names. */
function longWave(v) {
  const sony = text(v, 0) === 'riff';
  const wideAt = (at) => v.getUint32(at, true) + v.getUint32(at + 4, true) * 2 ** 32;
  let form = null;
  let real = null;
  for (let at = sony ? 40 : 12; at + 8 < v.byteLength;) {
    const id = text(v, at);
    const from = at + (sony ? 24 : 8);
    let size = sony ? wideAt(at + 16) - 24 : v.getUint32(at + 4, true);
    if (id === 'ds64') real = wideAt(from + 8);
    if (id === 'fmt ') form = waveForm(v, from, size);
    if (id === 'data') {
      if (size === 0xffffffff && real !== null) size = real;
      if (form) return { rate: form.rate, channels: form.code ? decodeAdpcm(v, from, size, form) : samples(v, from, size, form) };
    }
    at = from + size;
    at += sony ? (8 - (at % 8)) % 8 : size & 1;
  }
  throw new Error('El WAV está incompleto.');
}

/** Numbers of a studio file the browser cannot read, or null when it is not one of them. */
export function unpack(bytes) {
  const v = viewOf(bytes);
  if (v.byteLength < 32) return null;
  const head = text(v, 0);
  if (head === 'FORM' && /^AIF[FC]$/.test(text(v, 8))) return aiff(v);
  if (head === 'caff') return caf(v);
  if (head === '.snd') return au(v);
  if (head === 'RF64' || head === 'BW64' || head === 'riff') return longWave(v);
  return null;
}

/** Why a file cannot be read and what to do, when its first bytes say so. */
export function whyNot(bytes) {
  const v = viewOf(bytes);
  const head = text(v, 0);
  const start = text(v, 0, Math.min(65536, v.byteLength));
  if (!v.byteLength) return 'Está vacío.';
  if (head === '\x30\x26\xb2\x75') return 'Es WMA, un formato de Windows que los navegadores no leen. Conviértelo a WAV o MP3.';
  if (head === 'wvpk') return 'Es WavPack. Conviértelo a FLAC o WAV: no pierde nada.';
  if (head === 'MAC ') return 'Es Monkey’s Audio. Conviértelo a FLAC o WAV: no pierde nada.';
  if (head === '#!AM') return 'Es AMR, el formato de las notas de voz antiguas. Conviértelo a WAV o MP3.';
  if (head === 'DSD ' || head === 'FRM8') return 'Es DSD. Conviértelo a WAV de 24 bits.';
  if (head === 'MThd') return 'Es un MIDI: trae notas, no sonido. Tráelo desde «Traer un archivo MIDI».';
  if (/drms|drmi/.test(start)) return 'Está protegido por la tienda donde se compró y no se puede abrir fuera de su aplicación.';
  return `La app lee ${FORMAT_LIST}.`;
}

// ---------- what a file says about itself ----------

/** Tempo, note, loop and marks that some WAV and AIFF loops carry inside. */
export function soundNotes(bytes) {
  const v = viewOf(bytes);
  const out = {};
  const head = text(v, 0);
  try {
    if (head === 'RIFF' || head === 'RF64') {
      let rate = 44100;
      let frame = 4;
      let length = 0;
      let beats = 0;
      for (const c of chunks(v, 12, true)) {
        if (c.id === 'fmt ') { rate = v.getUint32(c.at + 4, true); frame = v.getUint16(c.at + 12, true) || 4; }
        if (c.id === 'data') length = Math.min(c.size, v.byteLength - c.at) / frame / rate;
        if (c.id === 'acid' && c.size >= 24) {
          const flags = v.getUint32(c.at, true);
          const tempo = v.getFloat32(c.at + 20, true);
          if (!(flags & 1)) { beats = v.getUint32(c.at + 12, true); if (tempo >= 40 && tempo <= 300) out.bpm = Math.round(tempo * 100) / 100; }
          if (flags & 2) out.root = v.getUint16(c.at + 4, true);
        }
        if (c.id === 'smpl' && c.size >= 36) {
          const note = v.getUint32(c.at + 12, true);
          if (note > 0 && note < 128) out.root ??= note;
          if (v.getUint32(c.at + 28, true) && c.size >= 60) out.loop = { start: v.getUint32(c.at + 44, true) / rate, end: (v.getUint32(c.at + 48, true) + 1) / rate };
        }
        if (c.id === 'cue ') out.marks = Array.from({ length: Math.min(200, v.getUint32(c.at, true)) }, (_, i) => v.getUint32(c.at + 4 + i * 24 + 20, true) / rate).sort((x, y) => x - y);
      }
      if (!out.bpm && beats > 0 && length > 0) { const bpm = (beats * 60) / length; if (bpm >= 40 && bpm <= 300) out.bpm = Math.round(bpm * 100) / 100; }
    }
    if (head === 'FORM') for (const c of chunks(v, 12)) if (c.id === 'INST') { const note = v.getInt8(c.at); if (note > 0) out.root = note; }
  } catch { /* a broken note does not spoil the sound */ }
  return out;
}

// ---------- the door ----------

/** Sound of any file, at the rate of `ctx`. Adds `notes` with what the file says about itself. */
export async function decodeSound(ctx, file) {
  const bytes = new Uint8Array(file instanceof ArrayBuffer ? file : await file.arrayBuffer());
  const notes = soundNotes(bytes);
  const own = unpack(bytes);
  // Through the browser too: it brings the sound to the rate of the app with its good converter.
  const ready = own ? encodeWavFloat(own.channels.slice(0, 2), Math.round(own.rate)) : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  let audio;
  try { audio = await ctx.decodeAudioData(ready); } catch {
    // Some WAV files have numbers the browser does not expect, and some M4A carry Apple Lossless.
    try {
      const apple = losslessTrack(bytes);
      if (!apple && text(viewOf(bytes), 0) !== 'RIFF') throw new Error('unknown');
      const raw = apple ? decodeLossless(apple) : longWave(viewOf(bytes));
      audio = await ctx.decodeAudioData(encodeWavFloat(raw.channels.slice(0, 2), raw.rate));
    } catch { throw new Error(whyNot(bytes)); }
  }
  audio.notes = notes;
  return audio;
}

/** The same sound at another rate, with the browser's converter. */
export async function atRate(channels, from, to) {
  if (from === to) return channels;
  const audio = await new OfflineAudioContext(channels.length, 1, to).decodeAudioData(encodeWavFloat(channels, from));
  return Array.from({ length: audio.numberOfChannels }, (_, c) => audio.getChannelData(c));
}
