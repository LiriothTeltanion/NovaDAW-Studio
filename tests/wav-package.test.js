import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeWavFloat, encodeWav, encodeWavFloat } from '../js/audio/wav.js';

const RATE = 48000;
const left = Float32Array.from({ length: 480 }, (_, i) => Math.sin(i / 9) * 0.8);
const right = left.map((v) => -v / 2);

/** A WAV as other programs write it: extensible header and a chunk before the sound. */
function foreign(bits, kind, put) {
  const step = bits / 8;
  const size = left.length * 2 * step;
  const bytes = new Uint8Array(12 + 48 + 14 + 8 + size);
  const v = new DataView(bytes.buffer);
  const word = (at, text) => [...text].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); v.setUint32(4, bytes.length - 8, true); word(8, 'WAVE');
  word(12, 'fmt '); v.setUint32(16, 40, true); v.setUint16(20, 0xfffe, true); v.setUint16(22, 2, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2 * step, true); v.setUint16(32, 2 * step, true); v.setUint16(34, bits, true);
  v.setUint16(36, 22, true); v.setUint16(38, bits, true); v.setUint16(44, kind, true);
  word(60, 'LIST'); v.setUint32(64, 5, true); // odd length: one byte of padding follows
  word(74, 'data'); v.setUint32(78, size, true);
  for (let i = 0; i < left.length; i++) { put(v, 82 + i * 2 * step, left[i]); put(v, 82 + (i * 2 + 1) * step, right[i]); }
  return bytes;
}
const close = (a, b, error) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) <= error, `${i}: ${x} and ${b[i]}`));

test('a package made by the app comes back sample by sample', () => {
  const { channels, sampleRate } = decodeWavFloat(new Uint8Array(encodeWavFloat([left, right], RATE)));
  assert.equal(sampleRate, RATE);
  assert.deepEqual(channels, [left, right]);
});

test('a package with integer or 64-bit sound opens too', () => {
  const kinds = [
    [16, 1, (v, at, x) => v.setInt16(at, Math.round(x * 32767), true), 1e-4],
    [24, 1, (v, at, x) => { const n = Math.round(x * 8388607); v.setUint16(at, n & 0xffff, true); v.setInt8(at + 2, n >> 16); }, 1e-6],
    [32, 1, (v, at, x) => v.setInt32(at, Math.round(x * 2147483647), true), 1e-6],
    [64, 3, (v, at, x) => v.setFloat64(at, x, true), 1e-7],
  ];
  for (const [bits, kind, put, error] of kinds) {
    const { channels, sampleRate } = decodeWavFloat(foreign(bits, kind, put));
    assert.equal(sampleRate, RATE);
    assert.equal(channels[0].length, left.length, `${bits} bits`);
    close(channels[0], left, error);
    close(channels[1], right, error);
  }
});

test('the plain WAV of the export window opens from a package', () => {
  const { channels } = decodeWavFloat(new Uint8Array(encodeWav([left, right], RATE, { normalize: false, bitDepth: 24 })));
  close(channels[0], left, 1e-5);
});

test('something that is not a WAV, or is cut, is refused with words', () => {
  for (const bytes of [new Uint8Array(4), new Uint8Array(200), new Uint8Array(encodeWavFloat([left], RATE)).slice(0, 30)]) assert.throws(() => decodeWavFloat(bytes), /formato esperado/);
});
