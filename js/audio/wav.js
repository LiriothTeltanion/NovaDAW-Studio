// PCM WAV encoder (16 or 24 bits, with triangular dither when reducing to 16 bits).
import { rand, seedAudio } from '../rand.js';
import { clamp } from '../util.js';

function writeString(view, offset, text) {
  for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
}

/**
 * Encode planar float channels (-1..1) into a RIFF/WAVE ArrayBuffer.
 * @param {Float32Array[]} channels one array per channel, equal lengths
 * @param {number} sampleRate
 * @param {{ normalize?: boolean, bitDepth?: 16|24, dither?: boolean }} [options]
 *   normalize scales down if the peak would clip; 24 bits keeps studio headroom for later mastering
 */
export function encodeWav(channels, sampleRate, { normalize = true, bitDepth = 16, dither = false } = {}) {
  if (!channels.length) throw new Error('No channels to encode.');
  const numChannels = channels.length;
  const frames = channels[0].length;
  const bytes = bitDepth === 24 ? 3 : 2;
  const blockAlign = numChannels * bytes;
  const dataSize = frames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  let peak = 0;
  if (normalize) {
    for (const ch of channels) for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(ch[i]));
  }
  const gain = normalize && peak > 0.98 ? 0.98 / peak : 1;

  seedAudio(1);
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bytes * 8, true); // bits per sample
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < numChannels; c++) {
      if (bytes === 3) {
        const s = clamp(channels[c][i] * gain, -1, 1, 0);
        const v = Math.round(s < 0 ? s * 0x800000 : s * 0x7fffff);
        view.setUint8(offset, v & 0xff);
        view.setUint8(offset + 1, (v >> 8) & 0xff);
        view.setUint8(offset + 2, (v >> 16) & 0xff);
      } else {
        const tpdf = dither ? (rand() - rand()) / 0x8000 : 0;
        const s = clamp(channels[c][i] * gain + tpdf, -1, 1, 0);
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      }
      offset += bytes;
    }
  }
  return buffer;
}

/** Encode an AudioBuffer (from OfflineAudioContext) into WAV bytes. */
export function audioBufferToWav(audioBuffer, { bitDepth = 16 } = {}) {
  const channels = [];
  for (let c = 0; c < audioBuffer.numberOfChannels; c++) channels.push(audioBuffer.getChannelData(c));
  return encodeWav(channels, audioBuffer.sampleRate, { bitDepth, dither: bitDepth === 16 });
}

/** 32-bit float WAV: lossless copy of a take for the song package. */
export function encodeWavFloat(channels, sampleRate) {
  const frames = channels[0].length;
  const n = channels.length;
  const buffer = new ArrayBuffer(44 + frames * n * 4);
  const view = new DataView(buffer);
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + frames * n * 4, true);
  writeString(view, 8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 3, true); // IEEE float
  view.setUint16(22, n, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * n * 4, true);
  view.setUint16(32, n * 4, true);
  view.setUint16(34, 32, true);
  writeString(view, 36, 'data');
  view.setUint32(40, frames * n * 4, true);
  const data = new Float32Array(buffer, 44);
  for (let c = 0; c < n; c++) for (let i = 0; i < frames; i++) data[i * n + c] = channels[c][i];
  return buffer;
}

/** Read back a WAV written by encodeWavFloat. */
export function decodeWavFloat(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = view.getUint16(22, true);
  if (view.getUint32(0) !== 0x52494646 || view.getUint16(20, true) !== 3 || n < 1 || n > 2) throw new Error('Una toma del paquete no tiene el formato esperado.');
  const frames = Math.floor(view.getUint32(40, true) / (4 * n));
  const channels = Array.from({ length: n }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++) for (let c = 0; c < n; c++) channels[c][i] = view.getFloat32(44 + (i * n + c) * 4, true);
  return { channels, sampleRate: view.getUint32(24, true) };
}
