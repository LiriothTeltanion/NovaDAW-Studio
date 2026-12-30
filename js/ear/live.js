// The network while somebody is still singing: blocks of the microphone go in, instants with their pitch come out.
import { mono } from '../humsong/pitch.js';
import { AFTER, BEFORE, HOP, RATE } from './swift-f0.js';

const SPARE = 5; // instants of future it waits for: 80 ms. Fewer than the ideal ten, so the note follows the voice.
const EACH = 6; // new instants that make it worth listening again

export class LiveEar {
  /** @param {import('./swift-f0.js').SwiftF0} ear */
  constructor(ear, sampleRate) {
    this.ear = ear;
    this.rate = sampleRate;
    this.raw = new Float32Array(0);
    this.sent = 0; // instants already given
    this.base = 0; // instant the first kept sample belongs to
  }

  /** @returns {{ first: number, midi: Float32Array, sure: Float32Array, level: Float32Array } | null} instants 16 ms apart */
  push(block, last = false) {
    const joined = new Float32Array(this.raw.length + block.length);
    joined.set(this.raw);
    joined.set(block, this.raw.length);
    this.raw = joined;
    const have = this.base + Math.floor((this.raw.length * RATE) / this.rate / HOP);
    const until = last ? have : have - SPARE;
    if (until - this.sent < (last ? 1 : EACH)) return null;
    const x = mono([this.raw], this.rate);
    const from = this.sent - this.base;
    const n = until - this.sent;
    const heard = this.ear.run(x, have - this.sent, from);
    const level = new Float32Array(n);
    for (let t = 0; t < n; t++) { let e = 0; for (let i = (from + t) * HOP; i < (from + t + 1) * HOP; i++) e += (x[i] ?? 0) ** 2; level[t] = Math.sqrt(e / HOP); }
    const out = { first: this.sent, midi: heard.hz.slice(0, n).map((hz) => 69 + 12 * Math.log2(hz / 440)), sure: heard.sure.slice(0, n).map((v, t) => (level[t] < 0.0007 ? 0 : v)), level };
    this.sent = until;
    // Keep what the next look needs, cut at a whole number of samples.
    const drop = this.sent - BEFORE - this.base;
    const step = drop > 0 ? wholeSamples(drop, this.rate) : 0;
    if (step) { this.base += step; this.raw = this.raw.slice(Math.round((step * HOP * this.rate) / RATE)); }
    return out;
  }
}
/** Most instants up to `n` that last a whole number of samples, so nothing drifts: 44100 Hz needs groups of 25. */
function wholeSamples(n, rate) {
  for (let k = n; k > 0; k--) if (Number.isInteger((k * HOP * rate) / RATE)) return k;
  return 0;
}
export { AFTER };
