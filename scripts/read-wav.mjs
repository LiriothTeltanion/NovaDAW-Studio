// WAV files of any usual kind (16, 24, 32 bits or floating point) as separate channels.
import { readFile } from 'node:fs/promises';

export async function readWav(path) {
  const b = await readFile(path);
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WAVE') throw new Error('No es un WAV');
  let fmt = null, data = null;
  for (let at = 12; at + 8 <= b.length;) {
    const id = b.toString('latin1', at, at + 4), size = b.readUInt32LE(at + 4);
    if (id === 'fmt ') fmt = { kind: b.readUInt16LE(at + 8), channels: b.readUInt16LE(at + 10), rate: b.readUInt32LE(at + 12), bits: b.readUInt16LE(at + 22) };
    if (fmt?.kind === 0xfffe && id === 'fmt ') fmt.kind = b.readUInt16LE(at + 32);
    if (id === 'data') { data = b.subarray(at + 8, Math.min(b.length, at + 8 + size)); break; }
    at += 8 + size + (size % 2);
  }
  if (!fmt || !data || !fmt.channels) throw new Error('El WAV está incompleto');
  const { channels, rate, bits, kind } = fmt;
  const step = bits / 8, frames = Math.floor(data.length / (step * channels));
  const get = kind === 3 && bits === 32 ? (i) => data.readFloatLE(i) : bits === 16 ? (i) => data.readInt16LE(i) / 32768 : bits === 24 ? (i) => data.readIntLE(i, 3) / 8388608 : bits === 32 ? (i) => data.readInt32LE(i) / 2147483648 : null;
  if (!get) throw new Error(`WAV de ${bits} bits no compatible`);
  const out = Array.from({ length: channels }, () => new Float32Array(frames));
  for (let f = 0, at = 0; f < frames; f++) for (let c = 0; c < channels; c++, at += step) out[c][f] = get(at);
  return { channels: out, sampleRate: rate };
}
