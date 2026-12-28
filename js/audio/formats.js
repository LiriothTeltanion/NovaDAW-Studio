// Finished sound into a file: every format the app writes, behind one function.
import { rand, seedAudio } from '../rand.js';
import { tagAudio } from '../cover/tags.js';
import { atRate } from './decode.js';
import { flacFromWav } from './flac.js';
import { encodeLight } from './light.js';
import { encodeMp3, MP3_RATES } from './mp3.js';
import { encodeWav, encodeWavFloat } from './wav.js';

/** Formats of a finished sound: [id, name, what it is for]. */
export const FORMATS = [
  ['wav', 'WAV', 'Sin pérdida. El que piden las distribuidoras y otros programas.'],
  ['flac', 'FLAC', 'Idéntico al WAV en cerca de la mitad de espacio. Para guardar o mandar a quien mezcla.'],
  ['aiff', 'AIFF', 'Sin pérdida, como el WAV. El habitual en Logic Pro y en muchos estudios con Mac.'],
  ['mp3', 'MP3', 'Suena en cualquier aparato, también en los antiguos, y ocupa poco.'],
  ['light', 'Ligero', 'Unos 1,5 MB por minuto en M4A u Opus. Para mandarla por WhatsApp o escucharla en el móvil.'],
];
export const DEPTHS = [[24, '24 bits (para seguir trabajando)'], [16, '16 bits (compatible con todo)'], [32, '32 bits flotante (nunca satura)']];
export const RATES = [[48000, '48 kHz (vídeo y estudio)'], [44100, '44,1 kHz (disco y tiendas)']];
export const MP3_CHOICES = MP3_RATES.toReversed().map((k) => [k, `${k} kbps${{ 320: ' (la mejor)', 192: ' (equilibrado)', 128: ' (pequeño)' }[k] ?? ''}`]);
/** Which choices matter for a format. */
export const hasDepth = (format) => ['wav', 'flac', 'aiff'].includes(format);
export const depthsFor = (format) => DEPTHS.filter(([b]) => b !== 32 || format === 'wav');
export const hasRate = (format) => format !== 'light';

/** AIFF, 16 or 24 bits. */
export function encodeAiff(channels, sampleRate, { bitDepth = 24, dither = false } = {}) {
  const frames = channels[0].length;
  const n = channels.length;
  const width = bitDepth === 16 ? 2 : 3;
  const size = frames * n * width;
  const out = new Uint8Array(54 + size + (size & 1));
  const v = new DataView(out.buffer);
  const word = (at, s) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
  word(0, 'FORM');
  v.setUint32(4, out.length - 8);
  word(8, 'AIFFCOMM');
  v.setUint32(16, 18);
  v.setInt16(20, n);
  v.setUint32(22, frames);
  v.setInt16(26, width * 8);
  const e = Math.floor(Math.log2(sampleRate));
  v.setUint16(28, 16383 + e);
  v.setUint32(30, sampleRate * 2 ** (31 - e));
  word(38, 'SSND');
  v.setUint32(42, 8 + size);
  seedAudio(1);
  let at = 54;
  for (let i = 0; i < frames; i++) for (let c = 0; c < n; c++) {
    const s = Math.max(-1, Math.min(1, channels[c][i] + (dither && width === 2 ? (rand() - rand()) / 32768 : 0)));
    if (width === 2) v.setInt16(at, Math.round(s < 0 ? s * 32768 : s * 32767));
    else { const x = Math.round(s < 0 ? s * 8388608 : s * 8388607); out[at] = (x >> 16) & 255; out[at + 1] = (x >> 8) & 255; out[at + 2] = x & 255; }
    at += width;
  }
  return out;
}

const u8 = (x) => (x instanceof Uint8Array ? x : new Uint8Array(x));

/**
 * @param tags { title, artist, bpm, key, picture } or null to leave the file bare
 * @returns {{ bytes, ext, type, turnedDown? }}
 */
export async function encodeSound(channels, sampleRate, { format = 'wav', bits = 24, rate = sampleRate, kbps = 320, tags = null, normalize = true, onProgress } = {}) {
  if (format === 'light') return encodeLight(channels, sampleRate, { title: tags?.title ?? '', artist: tags?.artist ?? '', picture: tags?.picture ?? null, onProgress });
  const sound = await atRate(channels, sampleRate, rate);
  const signed = (bytes) => (tags ? tagAudio(bytes, tags) : bytes);
  if (format === 'mp3') {
    // Squeezing makes the peaks grow a little: leave them half a decibel so nothing clicks.
    let peak = 0;
    for (const ch of sound) for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > peak) peak = a; }
    const gain = peak > 0.94 ? 0.94 / peak : 1;
    const bytes = await encodeMp3(gain === 1 ? sound : sound.map((ch) => ch.map((x) => x * gain)), rate, { kbps, onProgress });
    return { bytes: signed(bytes), ext: 'mp3', type: 'audio/mpeg', ...(gain < 0.9886 && { turnedDown: 20 * Math.log10(gain) }) };
  }
  if (format === 'aiff') return { bytes: signed(encodeAiff(sound, rate, { bitDepth: bits === 16 ? 16 : 24, dither: bits === 16 })), ext: 'aiff', type: 'audio/aiff' };
  if (format === 'wav' && bits === 32) return { bytes: signed(u8(encodeWavFloat(sound, rate))), ext: 'wav', type: 'audio/wav' };
  const depth = bits === 16 ? 16 : 24;
  const wav = encodeWav(sound, rate, { bitDepth: depth, dither: depth === 16, normalize });
  if (format === 'flac') return { bytes: signed(await flacFromWav(wav, { tags: tags ? [['TITLE', tags.title ?? ''], ...(tags.bpm ? [['BPM', String(tags.bpm)]] : [])] : [], onProgress })), ext: 'flac', type: 'audio/flac' };
  return { bytes: signed(u8(wav)), ext: 'wav', type: 'audio/wav' };
}
