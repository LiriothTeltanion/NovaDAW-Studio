// MP3 encoder (MPEG-1 Layer III), written for this app from the standard. Constant bit rate with a reservoir, joint stereo,
// short blocks for attacks and a masking model that hides the noise under the music.
import { BANDS, BOOKS, QUADS, WINDOW } from './mp3-tables.js';

export const MP3_RATES = [128, 192, 256, 320];
const KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const LINES = 576;
const PI = Math.PI;

// ---------- tables worked out once ----------

const LINBITS = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 6, 8, 10, 13, 4, 5, 6, 7, 8, 9, 11, 13];
let tables = null;
function prepare() {
  if (tables) return tables;
  const books = {};
  for (const [id, [size, lens, values]] of Object.entries(BOOKS)) books[id] = { size, len: Uint8Array.from(lens, (c) => parseInt(c, 36)), code: Uint32Array.from(values.split(' '), (v) => parseInt(v, 36)) };
  const table = Array.from({ length: 32 }, (_, i) => { const b = books[i > 23 ? 24 : i > 15 ? 16 : i]; return b ? { ...b, most: b.size - 1 + (LINBITS[i] ? (1 << LINBITS[i]) - 1 : 0) } : null; });
  // Analysis window: the prototype with the sign of each block of 64, as the standard writes it.
  const win = Float64Array.from({ length: 512 }, (_, n) => ((Math.floor(n / 64) % 2 ? -1 : 1) * WINDOW[Math.abs(n - 256)]) / 65536 / 32);
  const cosines = new Float64Array(32 * 64);
  for (let k = 0; k < 32; k++) for (let i = 0; i < 64; i++) cosines[k * 64 + i] = Math.cos(((2 * k + 1) * (i - 16) * PI) / 64);
  const sine = (n) => (i) => Math.sin((PI / n) * (i + 0.5));
  const [long, short] = [sine(36), sine(12)];
  const shapes = [
    (i) => long(i),
    (i) => (i < 18 ? long(i) : i < 24 ? 1 : i < 30 ? short(i - 18) : 0),
    null,
    (i) => (i < 6 ? 0 : i < 12 ? short(i - 6) : i < 18 ? 1 : long(i)),
  ];
  const mdct = shapes.map((w) => w && Float64Array.from({ length: 18 * 36 }, (_, at) => { const k = Math.floor(at / 36); const i = at % 36; return (w(i) * Math.cos((PI / 72) * (2 * i + 19) * (2 * k + 1))) / 9; }));
  const small = Float64Array.from({ length: 6 * 12 }, (_, at) => { const k = Math.floor(at / 12); const i = at % 12; return (short(i) * Math.cos((PI / 24) * (2 * i + 7) * (2 * k + 1))) / 3; });
  const alias = [-0.6, -0.535, -0.33, -0.185, -0.095, -0.041, -0.0142, -0.0037].map((c) => [1 / Math.sqrt(1 + c * c), -c / Math.sqrt(1 + c * c)]);
  tables = { table, win, cosines, mdct, small, alias };
  return tables;
}

/** Bits of the scale factors: [first eleven bands, the other ten]. */
const SLEN = [[0, 0], [0, 1], [0, 2], [0, 3], [3, 0], [1, 1], [1, 2], [1, 3], [2, 1], [2, 2], [2, 3], [3, 1], [3, 2], [3, 3], [4, 2], [4, 3]];

// ---------- from sound to lines ----------

/** Filter bank and transform of one channel. `block`: 0 long, 1 going to short, 2 short, 3 coming back. */
class Analysis {
  constructor() {
    this.past = new Float64Array(512 + 18 * 32);
    this.before = new Float64Array(LINES);
    this.now = new Float64Array(LINES);
    this.folded = new Float64Array(64);
  }

  /** 576 samples in, 32 bands of 18 values each. */
  bands(x, from) {
    const { win, cosines } = prepare();
    const { past, folded } = this;
    past.copyWithin(0, LINES);
    for (let i = 0; i < LINES; i++) past[512 + i] = x[from + i] ?? 0;
    [this.before, this.now] = [this.now, this.before];
    const { now } = this;
    for (let slot = 0; slot < 18; slot++) {
      const newest = 512 + slot * 32 + 31;
      for (let i = 0; i < 64; i++) {
        let s = 0;
        for (let j = i; j < 512; j += 64) s += win[j] * past[newest - j];
        folded[i] = s;
      }
      // The cosines repeat with a sign: 64 values fold into 32.
      for (let k = 0; k < 32; k++) {
        let s = 0;
        const row = k * 64;
        for (let i = 0; i < 64; i++) s += cosines[row + i] * folded[i];
        now[k * 18 + slot] = k & 1 && slot & 1 ? -s : s;
      }
    }
  }

  lines(block, order) {
    const { mdct, small, alias } = prepare();
    const { before, now } = this;
    const out = new Float64Array(LINES);
    if (block === 2) {
      const raw = new Float64Array(LINES);
      for (let sb = 0; sb < 32; sb++) for (let w = 0; w < 3; w++) for (let k = 0; k < 6; k++) {
        let s = 0;
        for (let i = 0; i < 12; i++) { const at = 6 + w * 6 + i; s += small[k * 12 + i] * (at < 18 ? before[sb * 18 + at] : now[sb * 18 + at - 18]); }
        raw[(sb * 6 + k) * 3 + w] = s;
      }
      for (let i = 0; i < LINES; i++) out[i] = raw[order[i]];
      return out;
    }
    const m = mdct[block];
    for (let sb = 0; sb < 32; sb++) for (let k = 0; k < 18; k++) {
      let s = 0;
      const row = k * 36;
      const at = sb * 18;
      for (let i = 0; i < 18; i++) s += m[row + i] * before[at + i] + m[row + 18 + i] * now[at + i];
      out[at + k] = s;
    }
    for (let edge = 18; edge < LINES; edge += 18) for (let i = 0; i < 8; i++) {
      const [cs, ca] = alias[i];
      const up = out[edge + i];
      const down = out[edge - 1 - i];
      out[edge + i] = up * cs + down * ca;
      out[edge - 1 - i] = down * cs - up * ca;
    }
    return out;
  }
}

/** Where each value of a short block comes from: the file goes band by band, window by window. */
function shortOrder(widths) {
  const order = new Uint16Array(LINES);
  let at = 0;
  let start = 0;
  for (const width of widths) { for (let w = 0; w < 3; w++) for (let i = 0; i < width; i++) order[at++] = (start + i) * 3 + w; start += width; }
  return order;
}

// ---------- what the ear does not hear ----------

/** Quietest audible level of each band, as energy per line. `loud` is how loud full scale is played, in dB. */
function silence(widths, rate, lines, loud) {
  let at = 0;
  return widths.map((width) => {
    let least = Infinity;
    for (let i = 0; i < width; i++) {
      const khz = ((at + i + 0.5) * rate) / 2 / lines / 1000;
      least = Math.min(least, 3.64 * khz ** -0.8 - 6.5 * Math.exp(-0.6 * (khz - 3.3) ** 2) + 0.001 * khz ** 4);
    }
    at += width;
    return 10 ** ((Math.min(least, 60) - loud) / 10);
  });
}

/** Noise each band can hide. `edges` are the starts of the bands in `x`. */
function masking(x, edges, quiet, step, last, hertz) {
  const n = edges.length - 1;
  const energy = new Float64Array(n);
  const hide = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    let sum = 1e-20;
    let logs = 0;
    for (let i = edges[b]; i < edges[b + 1]; i++) { const e = x[i] * x[i] + 1e-20; sum += e; logs += Math.log(e); }
    const width = edges[b + 1] - edges[b];
    energy[b] = sum;
    // A pure tone hides much less noise than a hiss of the same strength.
    const tonal = Math.min(1, Math.max(0, (-10 / Math.LN10) * (logs / width - Math.log(sum / width)) / 30));
    // In the bass the ear separates very finely, whatever the texture.
    const least = 6.5 + 12 / (1 + (((edges[b] + edges[b + 1]) / 2) * hertz / 1400) ** 2);
    hide[b] = sum * 10 ** (-Math.max(least, 6.5 + 14 * tonal) / 10);
  }
  const out = new Float64Array(n);
  for (let b = 0; b < n; b++) {
    let most = hide[b];
    for (let d = step; d <= 3 * step; d += step) {
      if (b - d >= 0) most = Math.max(most, hide[b - d] * 10 ** ((-1.1 * d) / step));
      if (b + d < n) most = Math.max(most, hide[b + d] * 10 ** ((-2.4 * d) / step));
    }
    // Noise must not appear before the sound that hides it.
    if (last) most = Math.min(most, last[b] * 12);
    out[b] = Math.max(most, quiet[b] * (edges[b + 1] - edges[b]));
  }
  return { hide: out, energy };
}

// ---------- counting and writing bits ----------

const bitsOfPair = (t, lin, a, b) => {
  const [x, y] = [Math.min(a, 15), Math.min(b, 15)];
  return t.len[x * t.size + y] + (a ? 1 : 0) + (b ? 1 : 0) + (lin ? (x === 15 ? lin : 0) + (y === 15 ? lin : 0) : 0);
};
/** Books worth trying for each biggest number. */
const FAMILIES = [[], [1], [2, 3], [5, 6], [7, 8, 9], [7, 8, 9], [10, 11, 12], [10, 11, 12], ...Array(8).fill([13, 15])];

/** Cheapest book for a stretch of pairs: { book, bits }. */
function region(q, from, to) {
  let most = 0;
  for (let i = from; i < to; i++) if (q[i] > most) most = q[i];
  if (!most) return { book: 0, bits: 0 };
  const { table } = prepare();
  let list = FAMILIES[most];
  if (most > 15) { const pick = (a) => { while (table[a].most < most) a++; return a; }; list = [pick(16), pick(24)]; }
  let best = null;
  for (const book of list) {
    const t = table[book];
    const lin = LINBITS[book];
    let bits = 0;
    for (let i = from; i < to; i += 2) bits += bitsOfPair(t, lin, q[i], q[i + 1]);
    if (!best || bits < best.bits) best = { book, bits };
  }
  return best;
}

/** How a granule would be written: split into regions, books and total bits. */
function layout(q, edges, block) {
  let end = LINES;
  while (end > 1 && !q[end - 1] && !q[end - 2]) end -= 2;
  let ones = end;
  while (ones > 3 && q[ones - 1] < 2 && q[ones - 2] < 2 && q[ones - 3] < 2 && q[ones - 4] < 2) ones -= 4;
  const big = ones; // even, as both steps are
  let a = 0;
  let b = 0;
  for (let i = big; i < end; i += 4) {
    const v = (q[i] << 3) | (q[i + 1] << 2) | (q[i + 2] << 1) | q[i + 3];
    const signs = q[i] + q[i + 1] + q[i + 2] + q[i + 3];
    a += QUADS[v].length + signs;
    b += 4 + signs;
  }
  const out = { big, end: big + Math.ceil((end - big) / 4) * 4, quad: b < a ? 1 : 0, bits: Math.min(a, b), counts: [0, 0], books: [0, 0, 0], cuts: [big, big] };
  if (!big) return out;
  if (block) {
    // Blocks other than long have two regions with a fixed border.
    const cut = Math.min(big, block === 2 ? edges.short3[9] : edges.long[8]);
    const [r0, r1] = [region(q, 0, cut), region(q, cut, big)];
    return Object.assign(out, { cuts: [cut, big], books: [r0.book, r1.book, 0], bits: out.bits + r0.bits + r1.bits });
  }
  let last = 0;
  while (edges.long[last] < big) last++;
  let best = null;
  for (const [x, y] of [[0.33, 0.72], [0.45, 0.8], [0.22, 0.55]]) {
    const c0 = Math.max(1, Math.min(16, Math.round(last * x)));
    const c1 = Math.max(1, Math.min(8, Math.round(last * y) - c0));
    const cuts = [Math.min(big, edges.long[c0]), Math.min(big, edges.long[Math.min(22, c0 + c1)])];
    const r = [region(q, 0, cuts[0]), region(q, cuts[0], cuts[1]), region(q, cuts[1], big)];
    const bits = r[0].bits + r[1].bits + r[2].bits;
    if (!best || bits < best.bits) best = { bits, cuts, counts: [c0 - 1, c1 - 1], books: r.map((v) => v.book) };
  }
  return Object.assign(out, { ...best, bits: out.bits + best.bits });
}

class Bits {
  constructor() { this.bytes = []; this.hold = 0; this.free = 8; this.count = 0; }
  put(value, n) {
    this.count += n;
    while (n > 0) {
      const take = Math.min(n, this.free);
      this.free -= take;
      n -= take;
      this.hold |= (Math.floor(value / 2 ** n) & ((1 << take) - 1)) << this.free;
      if (!this.free) { this.bytes.push(this.hold); this.hold = 0; this.free = 8; }
    }
  }
  align() { if (this.free < 8) { this.count += this.free; this.bytes.push(this.hold); this.hold = 0; this.free = 8; } }
}

function writeValues(out, x, g) {
  const { table } = prepare();
  const { q, plan } = g;
  const stops = [plan.cuts[0], plan.cuts[1], plan.big];
  let i = 0;
  stops.forEach((stop, r) => {
    const book = plan.books[r];
    const t = table[book];
    const lin = LINBITS[book];
    for (; i < stop; i += 2) {
      if (!book) continue;
      const [a, b] = [q[i], q[i + 1]];
      const at = Math.min(a, 15) * t.size + Math.min(b, 15);
      out.put(t.code[at], t.len[at]);
      if (lin && a > 14) out.put(a - 15, lin);
      if (a) out.put(x[i] < 0 ? 1 : 0, 1);
      if (lin && b > 14) out.put(b - 15, lin);
      if (b) out.put(x[i + 1] < 0 ? 1 : 0, 1);
    }
  });
  for (i = plan.big; i < plan.end; i += 4) {
    const v = [0, 1, 2, 3].map((k) => q[i + k] ?? 0);
    const n = v[0] * 8 + v[1] * 4 + v[2] * 2 + v[3];
    if (plan.quad) out.put(15 - n, 4); else out.put(parseInt(QUADS[n], 2), QUADS[n].length);
    v.forEach((one, k) => { if (one) out.put(x[i + k] < 0 ? 1 : 0, 1); });
  }
}

// ---------- sharing the bits ----------

/** Extra finesse of the top bands that a single bit turns on. */
const PRE = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 3, 3, 3, 2, 0];

/** Noise allowed in each band: `ease` dB from what the music hides, but never cleaner than silence itself. */
function allowed(g, ease) {
  const relief = 10 ** (ease / 10);
  for (let b = 0; b < g.hide.length; b++) g.may[b] = Math.max(g.hide[b] * relief, Math.min(g.hide[b], g.floorOf[b]));
  return g.may;
}

/** Quantise a granule so that every band has its noise `ease` dB away from what it can hide. */
function quantise(g, ease) {
  const { edges, block, root, want, fix, factors, least } = g;
  const starts = block === 2 ? edges.short3 : edges.long;
  const bands = starts.length - 1;
  const free = block === 2 ? 36 : 21; // bands with a scale factor of their own; the top one follows the general gain
  const half = block === 2 ? 18 : 11;
  const hide = allowed(g, ease);
  let top = -Infinity;
  for (let b = 0; b < bands; b++) {
    const width = starts[b + 1] - starts[b];
    // Noise of a step: (4/3)² · mean √|x| · step^1.5 / 12. Solved for the step, in quarters of an octave.
    want[b] = root[b] <= 0 || g.energy[b] < hide[b] ? 999 : Math.max(g.least[b], (4 / 1.5) * Math.log2((hide[b] / width) * 6.75 / root[b]) + fix[b]);
    if (want[b] < 999 && b < free) top = Math.max(top, want[b]);
  }
  for (let b = free; b < bands; b++) if (want[b] < 999) top = Math.min(top === -Infinity ? Infinity : top, want[b] + 6);
  if (!Number.isFinite(top)) top = 0;
  // Four ways of writing the factors: the one that lands nearest to what every band wants.
  const factor = (b, gain, by, lift) => {
    if (want[b] >= 999 || b >= free) return 0;
    let f = Math.min(b < half ? 15 : 7, Math.max(0, Math.round((gain - want[b]) / by) - lift));
    while (f > 0 && gain - (f + lift) * by < least[b]) f--;
    return f;
  };
  let best = null;
  for (let way = 0; way < (block === 2 ? 2 : 4); way++) {
    const scale = way & 1;
    const pre = way >> 1;
    const by = scale ? 4 : 2;
    const lift = (b) => (pre ? PRE[b] : 0);
    let reach = Infinity;
    for (let b = 0; b < free; b++) if (want[b] < 999) reach = Math.min(reach, want[b] + ((b < half ? 15 : 7) + lift(b)) * by);
    const gain = Math.round(Math.min(40, Math.max(-205, g.floor, Math.min(top, reach + 1))));
    let miss = 0;
    for (let b = 0; b < bands; b++) {
      if (want[b] >= 999) continue;
      const f = b < free ? factor(b, gain, by, lift(b)) + lift(b) : 0;
      const off = gain - f * by - want[b];
      if (gain - f * by < least[b] - 0.5) miss += 1e6; // it would not fit in the biggest number
      miss += (starts[b + 1] - starts[b]) * (off > 0 ? 1.3 * off : -off);
    }
    if (!best || miss < best.miss) best = { miss, scale, pre, gain, by };
  }
  const { scale, pre, gain, by } = best;
  let [m1, m2] = [0, 0];
  for (let b = 0; b < free; b++) {
    factors[b] = factor(b, gain, by, pre ? PRE[b] : 0);
    if (b < half) m1 = Math.max(m1, factors[b]); else m2 = Math.max(m2, factors[b]);
  }
  let choice = null;
  SLEN.forEach(([s1, s2], i) => { if (m1 < 1 << s1 && m2 < 1 << s2) { const bits = s1 * half + s2 * (free - half); if (!choice || bits < choice.bits) choice = { i, bits, s1, s2 }; } });
  const { q, power, steps } = g;
  for (let b = 0; b < bands; b++) {
    steps[b] = gain - (b < free ? factors[b] + (pre ? PRE[b] : 0) : 0) * by;
    const fine = want[b] >= 999 ? 0 : 2 ** (-0.1875 * steps[b]);
    for (let i = starts[b]; i < starts[b + 1]; i++) { const v = power[i] * fine + 0.4054; q[i] = v > 8206 ? 8206 : v; }
  }
  const plan = layout(q, edges, block);
  return Object.assign(g, { gain, scale, pre, choice, plan, bits: plan.bits + choice.bits, half, free });
}

const POW43 = Float64Array.from({ length: 8207 }, (_, i) => i ** (4 / 3));

/** Measure the real noise of each band and correct the estimate with it. */
function learn(g, ease) {
  const { x, q, edges, block, want, fix, steps } = g;
  const starts = block === 2 ? edges.short3 : edges.long;
  const hide = allowed(g, ease);
  for (let b = 0; b + 1 < starts.length; b++) {
    if (want[b] >= 999 || want[b] <= g.least[b]) continue;
    const size = 2 ** (steps[b] / 4);
    let noise = 1e-30;
    for (let i = starts[b]; i < starts[b + 1]; i++) { const e = Math.abs(x[i]) - POW43[q[i]] * size; noise += e * e; }
    // What is left of the error once the rounding of the step itself is taken out.
    const off = (4 / 1.5) * Math.log2(hide[b] / noise) - (want[b] - steps[b]);
    fix[b] = Math.max(-8, Math.min(12, fix[b] + 0.6 * off));
  }
}

/** The least noise that fits in `most` bits. Leaves the granule quantised; answers how far from the ideal it ended. */
function fit(g, most, from) {
  if (!g.peak) { quantise(g, 0); return from; }
  let at = from;
  for (let turn = 0; turn < 3; turn++) {
    at = from; // enough quality: do not look for more
    if (quantise(g, at).bits > most) {
      let low = at;
      let high = low + 6;
      while (quantise(g, high).bits > most && high < 90) { low = high; high += 8; }
      while (high - low > 0.35) { const mid = (low + high) / 2; if (quantise(g, mid).bits > most) low = mid; else high = mid; }
      at = high;
      quantise(g, at);
    }
    if (turn < 2) learn(g, at);
  }
  return at;
}

// ---------- the encoder ----------

/** A silent first frame that tells players how many frames and bytes follow, so they show the right length at once. */
function aboutFrame(frames, rate, sampleRate, nch, sideBytes) {
  const out = new Uint8Array(Math.floor((KBPS[rate] * 144000) / sampleRate));
  out.set([0xff, 0xfb, (rate << 4) | (sampleRate === 48000 ? 4 : 0), ((nch === 1 ? 3 : 1) << 6) | 4]);
  out.set([73, 110, 102, 111, 0, 0, 0, 3], sideBytes); // «Info», with frames and bytes
  const v = new DataView(out.buffer);
  v.setUint32(sideBytes + 8, frames.length);
  v.setUint32(sideBytes + 12, frames.reduce((n, x) => n + x.length, out.length));
  return out;
}

/** Title, artist and the like go in the usual ID3 box (cover/tags.js); this is only the sound. */
export async function encodeMp3(channels, sampleRate, { kbps = 320, onProgress, yieldEvery = 24 } = {}) {
  const widths = BANDS[sampleRate];
  if (!widths) throw new Error('El MP3 necesita audio a 44,1 o 48 kHz.');
  const rate = KBPS.indexOf(kbps);
  if (rate < 1) throw new Error(`No existe un MP3 de ${kbps} kbps.`);
  const nch = Math.min(2, channels.length);
  const edges = { long: [0], short: [0], short3: [0] };
  for (const w of widths.long) edges.long.push(edges.long.at(-1) + w);
  for (const w of widths.short) { edges.short.push(edges.short.at(-1) + 3 * w); for (let k = 0; k < 3; k++) edges.short3.push(edges.short3.at(-1) + w); }
  const order = shortOrder(widths.short);
  const loud = kbps >= 320 ? 108 : kbps >= 256 ? 104 : kbps >= 192 ? 100 : 94;
  const quiet = { long: silence(widths.long, sampleRate, LINES, loud), short: silence(widths.short, sampleRate, 192, loud).flatMap((v) => [v, v, v]) };
  // Above this the small rates have better uses for their bits.
  const limit = { 128: 16500, 160: 17500, 192: 18600, 224: 19400, 256: 20000, 320: 20500 }[kbps] ?? 15000;
  const topLong = Math.floor((limit / (sampleRate / 2)) * LINES);

  const analysis = Array.from({ length: nch }, () => new Analysis());
  const total = channels[0].length;
  const frames = Math.ceil((total + 1105 + 576) / 1152);
  const mono = (at) => { let s = 0; for (let c = 0; c < nch; c++) s += channels[c][at] ?? 0; return s; };

  /** Does something hit inside this granule? Compares short stretches of its treble. */
  let calm = 1e-9;
  const attack = (from) => {
    let hit = false;
    for (let k = 0; k < 6; k++) {
      let e = 1e-9;
      for (let i = from + k * 96; i < from + (k + 1) * 96; i++) { const v = mono(i) - mono(i - 1); e += v * v; }
      if (e > calm * 9 && e > 0.004) hit = true;
      calm = Math.max(e, calm * 0.55);
    }
    return hit;
  };

  const out = []; // finished frames
  let filled = 0; // where the next main data goes, counted in bytes of main data room
  let room = 0; // main data room of all frames so far
  const slots = []; // { bytes, at (first byte of room), size, head }
  let pad = 0;
  let block = 0;
  let coming = attack(0);
  let ease = { 320: -20, 256: -14, 192: -8 }[kbps] ?? -1;
  const last = [null, null];
  const frameBits = (kbps * 1000 * 1152) / sampleRate;
  const sideBytes = 4 + (nch === 1 ? 17 : 32);
  const mostHeld = Math.min(511, Math.max(0, Math.floor((7680 - frameBits) / 8)));

  for (let f = 0; f < frames; f++) {
    pad += (frameBits / 8) % 1;
    const padding = pad >= 1 - 1e-9 ? 1 : 0;
    pad -= padding;
    const size = Math.floor(frameBits / 8) + padding;
    const own = size - sideBytes;
    const held = room - filled; // bytes saved by earlier frames
    const frame = new Uint8Array(size);
    slots.push({ frame, at: room, size: own });
    room += own;

    const granules = [];
    for (let gr = 0; gr < 2; gr++) {
      const from = (f * 2 + gr) * 576;
      const soon = attack(from + 576);
      const hits = coming;
      block = block === 1 || (block === 2 && hits) ? 2 : block === 2 ? (soon ? 2 : 3) : hits ? 2 : soon ? 1 : 0;
      coming = soon;
      const x = [];
      for (let c = 0; c < nch; c++) { analysis[c].bands(channels[c], from); x.push(analysis[c].lines(block, order)); }
      granules.push({ block, x });
    }
    const make = (x, block, c, keep) => {
      const starts = block === 2 ? edges.short3 : edges.long;
      if (block !== 2) for (let i = topLong; i < LINES; i++) x[i] = 0;
      const { hide, energy } = masking(x, starts, block === 2 ? quiet.short : quiet.long, block === 2 ? 3 : 1, keep && block === 0 ? last[c] : null, sampleRate / 2 / LINES);
      const g = { x, block, edges, hide, energy, root: new Float64Array(starts.length - 1), want: new Float64Array(starts.length - 1), power: new Float64Array(LINES), q: new Uint16Array(LINES + 4), peak: 0, floor: -205, least: new Float64Array(starts.length - 1), fix: new Float64Array(starts.length - 1), steps: new Float64Array(starts.length - 1), may: new Float64Array(starts.length - 1), floorOf: Float64Array.from({ length: starts.length - 1 }, (_, b) => (block === 2 ? quiet.short : quiet.long)[b] * (starts[b + 1] - starts[b])), factors: new Uint8Array(starts.length - 1), need: 0 };
      for (let b = 0; b + 1 < starts.length; b++) {
        let s = 0;
        let peak = 0;
        for (let i = starts[b]; i < starts[b + 1]; i++) { const v = Math.abs(x[i]); const r = Math.sqrt(v); s += r; g.power[i] = r * Math.sqrt(r); if (v > peak) peak = v; }
        g.least[b] = 4 * Math.log2(peak + 1e-20) - 68.5;
        g.floor = Math.max(g.floor, g.least[b]);
        g.peak = Math.max(g.peak, peak);
        g.root[b] = s / (starts[b + 1] - starts[b]);
        g.need += (starts[b + 1] - starts[b]) * Math.log2(1 + energy[b] / hide[b]);
      }
      if (g.peak < 1e-9) g.peak = 0;
      return g;
    };
    // Two channels that share most of their sound are cheaper as «middle» and «sides».
    let ms = false;
    let sets = granules.map((g) => g.x.map((x, c) => make(x, g.block, c, true)));
    if (nch === 2) {
      const turned = granules.map((g) => {
        const [l, r] = g.x;
        const m = new Float64Array(LINES);
        const s = new Float64Array(LINES);
        for (let i = 0; i < LINES; i++) { m[i] = (l[i] + r[i]) * Math.SQRT1_2; s[i] = (l[i] - r[i]) * Math.SQRT1_2; }
        return [m, s];
      });
      const mids = turned.map((pair, gr) => pair.map((x, c) => make(x, granules[gr].block, c, false)));
      // The noise of the sides must also stay hidden for each ear.
      mids.forEach((pair, gr) => pair.forEach((g) => { for (let b = 0; b < g.hide.length; b++) g.hide[b] = Math.min(g.hide[b], Math.max(Math.min(sets[gr][0].hide[b], sets[gr][1].hide[b]), g.hide[b] * 0.05)); }));
      const cost = (all) => all.flat().reduce((s, g) => s + g.need, 0);
      if (cost(mids) < cost(sets) * 0.98) { ms = true; sets = mids; }
    }
    if (!ms) sets.forEach((pair) => pair.forEach((g, c) => { last[c] = g.block === 2 ? null : g.hide; }));
    else last[0] = last[1] = null;

    // Bits: every granule may borrow from what earlier frames saved.
    const list = sets.flat();
    const usable = (own + held) * 8;
    let left = usable;
    list.forEach((g, i) => {
      const rest = list.slice(i).reduce((s, v) => s + v.need, 0) || 1;
      const share = Math.min(4095, Math.max(200, left * (0.25 * (1 / (list.length - i)) + 0.75 * (g.need / rest))), left);
      fit(g, i === list.length - 1 ? Math.min(4095, left) : share, ease);
      left -= g.bits;
    });
    // Aim for a reservoir that is half full: more quality while it overflows, less while it is empty.
    const after = left / 8;
    ease += after > mostHeld * 0.5 ? -0.25 : after < mostHeld * 0.25 ? 0.25 : 0;
    ease = Math.max(-40, Math.min(0, ease));

    const data = new Bits();
    for (const g of list) {
      const before = data.count;
      for (let b = 0; b < g.free; b++) { const n = b < g.half ? g.choice.s1 : g.choice.s2; if (n) data.put(g.factors[b], n); }
      writeValues(data, g.x, g);
      g.part = data.count - before;
    }
    data.align();
    // Header and side information.
    const head = new Bits();
    head.put(0xfffb, 16);
    head.put(rate, 4);
    head.put(sampleRate === 48000 ? 1 : 0, 2);
    head.put(padding, 1);
    head.put(0, 1);
    head.put(nch === 1 ? 3 : 1, 2);
    head.put(ms ? 2 : 0, 2);
    head.put(4, 4); // not protected, original
    head.put(held, 9);
    head.put(0, nch === 1 ? 5 : 3);
    head.put(0, 4 * nch);
    for (const g of list) {
      head.put(g.part, 12);
      head.put(g.plan.big / 2, 9);
      head.put(g.gain + 210, 8);
      head.put(g.choice.i, 4);
      head.put(g.block ? 1 : 0, 1);
      if (g.block) {
        head.put(g.block, 2);
        head.put(0, 1);
        head.put(g.plan.books[0], 5);
        head.put(g.plan.books[1], 5);
        head.put(0, 9);
      } else {
        for (const b of g.plan.books) head.put(b, 5);
        head.put(g.plan.counts[0], 4);
        head.put(g.plan.counts[1], 3);
      }
      head.put(g.pre, 1);
      head.put(g.scale, 1);
      head.put(g.plan.quad, 1);
    }
    frame.set(head.bytes);
    // Main data fills the room left in earlier frames first.
    let at = filled;
    for (const byte of data.bytes) {
      while (at >= slots[0].at + slots[0].size) out.push(slots.shift().frame);
      slots[0].frame[sideBytes + at - slots[0].at] = byte;
      at++;
    }
    filled = Math.max(at, room - mostHeld);
    if (f % yieldEvery === yieldEvery - 1) { onProgress?.(f / frames); await new Promise((r) => { setTimeout(r, 0); }); }
  }
  for (const s of slots) out.push(s.frame);
  out.unshift(aboutFrame(out, rate, sampleRate, nch, sideBytes));
  const bytes = new Uint8Array(out.reduce((n, x) => n + x.length, 0));
  let at = 0;
  for (const x of out) { bytes.set(x, at); at += x.length; }
  onProgress?.(1);
  return bytes;
}
