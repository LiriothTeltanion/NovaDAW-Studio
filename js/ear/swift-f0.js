// SwiftF0 (Lars Nieradzik, MIT): a small neural network that hears the pitch of one voice, written out in plain JavaScript.
// Three spectrograms of different sharpness go through eight layers of twelve channels; what comes out, every 16 ms, is
// how likely each of 95 pitches is and how sure the network is that somebody is singing. Nothing leaves the computer.
import { weightsOf } from './onnx.js';

export const RATE = 16000;
export const HOP = 256;
const BANDS = 128;
/** What one instant needs around it, in frames. */
export const BEFORE = 11;
export const AFTER = 10;

/** Magnitude of the first half of a Fourier transform, for sizes that are a power of two. */
function transform(size) {
  const cos = new Float64Array(size / 2);
  const sin = new Float64Array(size / 2);
  for (let i = 0; i < size / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / size); sin[i] = -Math.sin((2 * Math.PI * i) / size); }
  const bits = Math.log2(size);
  const swap = Uint32Array.from({ length: size }, (_, i) => { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); return r; });
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  return (x, from, window, out) => {
    for (let i = 0; i < size; i++) { const at = from + i; re[swap[i]] = at >= 0 && at < x.length ? x[at] * window[i] : 0; }
    im.fill(0);
    for (let half = 1; half < size; half *= 2) {
      const step = size / half / 2;
      for (let a = 0; a < size; a += half * 2) {
        for (let k = 0, t = 0; k < half; k++, t += step) {
          const p = a + k;
          const q = p + half;
          const r = re[q] * cos[t] - im[q] * sin[t];
          const s = re[q] * sin[t] + im[q] * cos[t];
          re[q] = re[p] - r; im[q] = im[p] - s;
          re[p] += r; im[p] += s;
        }
      }
    }
    for (let i = 0; i <= size / 2; i++) out[i] = Math.hypot(re[i], im[i]);
  };
}

/** One layer: `input` and the result are [channel][pitch][time], one after another. */
function layer(input, inputs, height, width, { weight, bias, tall, wide, spread = 1, top, bottom = top }) {
  const outputs = bias.length;
  const rows = height + top + bottom - (tall - 1) * spread;
  const out = new Float32Array(outputs * rows * width);
  const side = wide >> 1;
  for (let o = 0; o < outputs; o++) {
    out.fill(bias[o], o * rows * width, (o + 1) * rows * width);
    for (let i = 0; i < inputs; i++) {
      for (let k = 0; k < tall; k++) {
        const w = (o * inputs + i) * tall * wide + k * wide;
        const shift = k * spread - top;
        for (let y = Math.max(0, -shift), end = Math.min(rows, height - shift); y < end; y++) {
          const from = (i * height + y + shift) * width;
          const to = (o * rows + y) * width;
          if (!side) { const a = weight[w]; for (let t = 0; t < width; t++) out[to + t] += a * input[from + t]; continue; }
          const a = weight[w];
          const b = weight[w + 1];
          const c = weight[w + 2];
          if (width === 1) { out[to] += b * input[from]; continue; }
          out[to] += b * input[from] + c * input[from + 1];
          for (let t = 1; t < width - 1; t++) out[to + t] += a * input[from + t - 1] + b * input[from + t] + c * input[from + t + 1];
          out[to + width - 1] += a * input[from + width - 2] + b * input[from + width - 1];
        }
      }
    }
  }
  return out;
}
const relu = (x) => { for (let i = 0; i < x.length; i++) if (!(x[i] > 0)) x[i] = 0; return x; };
const plus = (x, y) => { for (let i = 0; i < x.length; i++) { const v = x[i] + y[i]; x[i] = v > 0 ? v : 0; } return x; };

export class SwiftF0 {
  /** @param {ArrayBuffer} file the original `model.onnx` */
  constructor(file) {
    const w = weightsOf(file);
    const get = (name) => { const t = w.get(name); if (!t?.data) throw new Error(`The pitch model lacks ${name}`); return t; };
    const conv = (id, shape) => { const t = get(`v${id}`); return { weight: t.data, bias: get(`v${id + 1}`).data, tall: t.dims[2], wide: t.dims[3] ?? 1, ...shape }; };
    this.looks = [[1024, 41, 123], [2048, 161, 241], [512, 262, 342]].map(([size, window, bank]) => ({ size, window: get(`v${window}`).data, fft: transform(size), spots: get(`v${bank}`).data, share: get(`v${bank + 1}`).data }));
    this.first = conv(353, { top: 1 });
    this.blocks = [[357, 361, 1, 3], [366, 370, 17, 51], [375, 379, 27, 54], [384, 388, 40, 40], [393, 397, 48, 48], [402, 406, 2, 6]].map(([a, b, spread, top]) => [conv(a, { spread, top }), conv(b, { spread, top })]);
    this.narrow = conv(413, { top: 1, bottom: 0 });
    this.pitch = conv(425, { top: 0 });
    this.voice = conv(417, { top: 2 });
    this.sure = [430, 434].map((id) => { const t = get(`v${id}`); return { weight: t.data, bias: get(`v${id + 1}`).data, tall: 1, wide: t.dims[2], top: 0 }; });
    this.hz = get('v438').data;
    this.log = get('v455').data;
  }

  /** Logarithm of the energy of each band: [3][128][frames]. */
  picture(x, frames, first) {
    const out = new Float32Array(3 * BANDS * frames);
    this.looks.forEach(({ size, window, fft, spots, share }, n) => {
      const line = new Float32Array(size / 2 + 1);
      const bands = new Float64Array(BANDS);
      for (let t = 0; t < frames; t++) {
        fft(x, (first + t) * HOP - size / 2, window, line);
        bands.fill(0);
        for (let i = 0; i < spots.length; i++) bands[spots[i] & 127] += line[spots[i] >> 7] * share[i];
        for (let b = 0; b < BANDS; b++) out[(n * BANDS + b) * frames + t] = Math.log(bands[b] + 1e-8);
      }
    });
    return out;
  }

  /** @returns {{ hz: Float32Array, sure: Float32Array }} of `frames` instants from `first`, 16 ms apart */
  run(x, frames, first = 0) {
    const input = this.picture(x, frames, first);
    let y = relu(layer(input, 3, BANDS, frames, this.first));
    for (const [a, b] of this.blocks) y = plus(layer(relu(layer(y, 12, BANDS, frames, a)), 12, BANDS, frames, b), y);
    // Only the lower 96 bands say something about the pitch.
    const low = new Float32Array(12 * 96 * frames);
    for (let c = 0; c < 12; c++) low.set(y.subarray(c * BANDS * frames, (c * BANDS + 96) * frames), c * 96 * frames);
    const heads = relu(layer(low, 12, 96, frames, this.narrow));
    const scores = layer(heads, 4, 95, frames, this.pitch);
    const voices = layer(heads, 4, 95, frames, this.voice);
    const facts = new Float32Array(5 * frames).fill(-Infinity, 0, 4 * frames);
    for (let c = 0; c < 4; c++) for (let b = 0; b < 95; b++) for (let t = 0; t < frames; t++) { const v = voices[(c * 95 + b) * frames + t]; if (v > facts[c * frames + t]) facts[c * frames + t] = v; }
    for (let i = 0; i < 3 * BANDS; i++) for (let t = 0; t < frames; t++) facts[4 * frames + t] += input[i * frames + t] / (3 * BANDS);
    const said = layer(relu(layer(facts, 5, 1, frames, this.sure[0])), 16, 1, frames, this.sure[1]);

    const hz = new Float32Array(frames);
    for (let t = 0; t < frames; t++) {
      let best = 0;
      for (let b = 1; b < 95; b++) if (scores[b * frames + t] > scores[best * frames + t]) best = b;
      // The winner and its neighbours vote for the pitch between them.
      let sum = 0;
      let mean = 0;
      for (let b = Math.max(0, best - 1); b <= Math.min(94, best + 1); b++) { const p = Math.exp(scores[b * frames + t] - scores[best * frames + t]); sum += p; mean += p * this.log[b]; }
      hz[t] = Math.exp(mean / sum);
    }
    return { hz, sure: said.map((v) => 1 / (1 + Math.exp(-v))) };
  }

  /** A whole recording at 16 kHz, piece by piece. `onProgress` gets 0 to 1. */
  listen(x, onProgress = null) {
    const frames = Math.max(1, Math.floor(x.length / HOP));
    const out = { hz: new Float32Array(frames), sure: new Float32Array(frames) };
    const PIECE = 160;
    for (let at = 0; at < frames; at += PIECE) {
      const from = Math.max(0, at - BEFORE);
      const to = Math.min(frames, at + PIECE + AFTER);
      const part = this.run(x, to - from, from);
      const n = Math.min(PIECE, frames - at);
      out.hz.set(part.hz.subarray(at - from, at - from + n), at);
      out.sure.set(part.sure.subarray(at - from, at - from + n), at);
      onProgress?.(Math.min(1, (at + n) / frames));
    }
    // Pure digital silence is something the network never saw: it answers at random.
    for (let t = 0; t < frames; t++) { let top = 0; for (let i = t * HOP; i < (t + 1) * HOP && i < x.length; i++) top = Math.max(top, Math.abs(x[i])); if (top < 1e-3) out.sure[t] = 0; }
    return out;
  }
}
