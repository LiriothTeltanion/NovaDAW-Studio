// A small live room worked out by the app, for kits that were recorded without room microphones.
// The walls are computed (image sources) and the tail comes from eight delay lines: no recording of a place is used.

const SOUND = 343; // metres per second
const ROOM = [7.4, 5.8, 3.3]; // width, depth, height in metres
const DRUM = [3.6, 1.6, 0.9];
const EARS = [[2.5, 4.4, 1.7], [4.9, 4.6, 1.7]]; // a pair of microphones across the room
const WALLS = [0.86, 0.82, 0.74]; // what each pair of walls gives back; the floor and the ceiling take the most
const LINES = [1123, 1319, 1511, 1733, 1949, 2179, 2411, 2657]; // samples at 48 kHz, none a multiple of another
const LOW = 0.62; // seconds that the low end takes to fade by 60 dB
const HIGH = 0.3;
export const ROOM_TAIL = 0.7;

/** Reflections that reach each microphone: [delay in samples, gain, how dark]. The first is the direct sound. */
function echoes(rate) {
  return EARS.map((ear) => {
    const out = [];
    for (let nx = -2; nx <= 2; nx++) for (let ny = -2; ny <= 2; ny++) for (let nz = -1; nz <= 1; nz++) {
      const bounces = [nx, ny, nz].map(Math.abs);
      const order = bounces[0] + bounces[1] + bounces[2];
      if (order > 3) continue;
      const at = [nx, ny, nz].map((n, i) => (n % 2 ? (n + 1) * ROOM[i] - DRUM[i] : n * ROOM[i] + DRUM[i]));
      const d = Math.hypot(...at.map((v, i) => v - ear[i]));
      out.push([Math.round((d / SOUND) * rate), (1 / d) * bounces.reduce((g, b, i) => g * WALLS[i] ** b, 1), order]);
    }
    return out.sort((a, b) => a[0] - b[0]);
  });
}
const cache = new Map();

/**
 * What a pair of microphones across the room would pick up.
 * @param {Float32Array} dry the hit, in one channel · @param {number} rate samples per second
 * @returns {[Float32Array, Float32Array]} the hit in the room, `ROOM_TAIL` seconds longer
 */
export function roomOf(dry, rate) {
  if (!cache.has(rate)) cache.set(rate, echoes(rate));
  const taps = cache.get(rate);
  const n = dry.length + Math.round(ROOM_TAIL * rate);
  // A small room does not hold the deepest lows, and without them the bottom of the mix stays firm.
  const thin = new Float32Array(dry.length);
  const slow = 1 - Math.exp((-2 * Math.PI * 110) / rate);
  for (let i = 0, z = 0; i < dry.length; i++) { z += (dry[i] - z) * slow; thin[i] = dry[i] - z; }
  // Three darker copies of the hit, one more bounce each: air and walls take the highs.
  const dull = 1 - Math.exp((-2 * Math.PI * 5200) / rate);
  const dark = [thin];
  for (let k = 1; k <= 3; k++) {
    const y = new Float32Array(dry.length);
    let z = 0;
    for (let i = 0; i < dry.length; i++) { z += (dark[k - 1][i] - z) * dull; y[i] = z; }
    dark.push(y);
  }
  const out = taps.map((list) => {
    const y = new Float32Array(n);
    for (const [delay, gain, order] of list) {
      const x = dark[order];
      const end = Math.min(x.length, n - delay);
      for (let i = 0; i < end; i++) y[i + delay] += x[i] * gain;
    }
    return y;
  });
  // The tail: each line loses what its length asks for, and the highs sooner.
  const size = LINES.map((l) => Math.round((l * rate) / 48000));
  const keep = size.map((l) => 10 ** ((-3 * l) / (LOW * rate)));
  const damp = size.map((l, i) => 1 - 10 ** ((-3 * l) / (HIGH * rate)) / keep[i]);
  const lines = size.map((l) => new Float32Array(l));
  const at = new Int32Array(8);
  const low = new Float32Array(8);
  const got = new Float32Array(8);
  const wait = Math.round(0.012 * rate);
  const x = dark[2];
  for (let i = wait; i < n; i++) {
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      const v = lines[k][at[k]];
      low[k] += (v - low[k]) * (1 - damp[k]);
      got[k] = low[k] * keep[k];
      sum += got[k];
    }
    const into = (x[i - wait] ?? 0) * 0.34;
    out[0][i] += (got[0] - got[2] + got[4] - got[6]) * 0.5;
    out[1][i] += (got[1] - got[3] + got[5] - got[7]) * 0.5;
    for (let k = 0; k < 8; k++) { // Householder mix: every line feeds all of them and nothing is gained
      lines[k][at[k]] = into + got[k] - sum * 0.25;
      if (++at[k] === size[k]) at[k] = 0;
    }
  }
  const fade = Math.round(0.12 * rate);
  for (const y of out) for (let i = 0; i < fade; i++) y[n - 1 - i] *= i / fade;
  // A bell can meet a gap between echoes in one microphone: both are trimmed to the same strength, as one would at the desk.
  const [l, r] = out.map((y) => Math.sqrt(y.reduce((s, v) => s + v * v, 0)));
  if (l && r) out.forEach((y, c) => { const g = Math.sqrt(l * r) / (c ? r : l); for (let i = 0; i < n; i++) y[i] *= g; });
  return out;
}
