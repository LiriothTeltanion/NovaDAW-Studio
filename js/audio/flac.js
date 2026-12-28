// FLAC written by hand from the public format (RFC 9639): the same samples as the WAV in about half the space.
const BLOCK = 4096;
const ORDER = 8; // of the linear predictor
const PRECISION = 13; // bits of its coefficients
const DEEPEST = 6; // up to 64 partitions, each with its own Rice parameter
const MAX_RICE = 30;

const CRC8 = Uint8Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = (c << 1) ^ (c & 128 ? 0x107 : 0); return c; });
const CRC16 = Uint16Array.from({ length: 256 }, (_, i) => { let c = i << 8; for (let k = 0; k < 8; k++) c = (c << 1) ^ (c & 0x8000 ? 0x18005 : 0); return c; });

/** Bits, most significant first, into bytes that grow. */
class Bits {
  constructor(size) { this.bytes = new Uint8Array(size); this.n = 0; this.held = 0; this.count = 0; }
  put(value, width) {
    if (width > 24) { this.put(Math.floor(value / 65536) & (2 ** (width - 16) - 1), width - 16); this.put(value & 0xffff, 16); return; }
    this.held = (this.held << width) | (value & (2 ** width - 1));
    this.count += width;
    while (this.count >= 8) { this.count -= 8; this.byte((this.held >>> this.count) & 255); }
    this.held &= (1 << this.count) - 1;
  }
  byte(b) {
    if (this.n === this.bytes.length) { const more = new Uint8Array(this.n * 2); more.set(this.bytes); this.bytes = more; }
    this.bytes[this.n++] = b;
  }
  zeros(n) { while (n > 16) { this.put(0, 16); n -= 16; } if (n) this.put(0, n); }
  align() { if (this.count) this.put(0, 8 - this.count); }
}

/** Residual of the predictors that need no coefficients (orders 0 to 4), as repeated differences. */
function differences(x, order, out) {
  const n = x.length;
  for (let i = order; i < n; i++) {
    out[i] = order === 0 ? x[i] : order === 1 ? x[i] - x[i - 1] : order === 2 ? x[i] - 2 * x[i - 1] + x[i - 2]
      : order === 3 ? x[i] - 3 * x[i - 1] + 3 * x[i - 2] - x[i - 3] : x[i] - 4 * x[i - 1] + 6 * x[i - 2] - 4 * x[i - 3] + x[i - 4];
  }
}

/** Coefficients that guess a sample from the ones before, or null when they would not help. */
function predictor(x) {
  const n = x.length;
  if (n <= ORDER * 2) return null;
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) { const u = (2 * i) / (n - 1) - 1; w[i] = x[i] * (1 - u * u); }
  const r = new Float64Array(ORDER + 1);
  for (let k = 0; k <= ORDER; k++) { let s = 0; for (let i = k; i < n; i++) s += w[i] * w[i - k]; r[k] = s; }
  if (!(r[0] > 0)) return null;
  const a = new Float64Array(ORDER);
  let left = r[0];
  for (let i = 0; i < ORDER; i++) {
    let k = r[i + 1];
    for (let j = 0; j < i; j++) k -= a[j] * r[i - j];
    k /= left;
    const old = a.slice(0, i);
    a[i] = k;
    for (let j = 0; j < i; j++) a[j] = old[j] - k * old[i - 1 - j];
    left *= 1 - k * k;
    if (!(left > 0)) return null;
  }
  const top = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  if (!(top > 0)) return null;
  const shift = Math.min(15, Math.max(0, PRECISION - 2 - Math.floor(Math.log2(top))));
  const most = 2 ** (PRECISION - 1) - 1;
  let carry = 0;
  const q = Array.from(a, (v) => { const whole = v * 2 ** shift + carry; const c = Math.max(-most - 1, Math.min(most, Math.round(whole))); carry = whole - c; return c; });
  return { q, shift };
}
function guesses(x, { q, shift }, out) {
  const scale = 2 ** shift;
  for (let i = ORDER; i < x.length; i++) {
    let s = 0;
    for (let j = 0; j < ORDER; j++) s += q[j] * x[i - 1 - j];
    out[i] = x[i] - Math.floor(s / scale);
  }
}

/** Best way to split a residual and write it: { bits, depth, params }. */
function ricePlan(res, order) {
  const n = res.length;
  let deep = 0;
  while (deep < DEEPEST && n % 2 ** (deep + 1) === 0 && n / 2 ** (deep + 1) > order) deep++;
  let sums = new Float64Array(2 ** deep);
  const size = n / sums.length;
  for (let i = order; i < n; i++) { const v = res[i]; sums[Math.floor(i / size)] += v < 0 ? -2 * v - 1 : 2 * v; }
  let best = null;
  for (let depth = deep; depth >= 0; depth--) {
    const each = n / 2 ** depth;
    let bits = 0;
    const params = Array.from(sums, (sum, i) => {
      const count = each - (i ? 0 : order);
      const k = Math.min(MAX_RICE, Math.max(0, Math.floor(Math.log2(sum / Math.max(1, count) + 1e-9))));
      bits += 5 + count * (k + 1) + sum / 2 ** k;
      return k;
    });
    if (!best || bits < best.bits) best = { bits, depth, params };
    sums = Float64Array.from({ length: sums.length / 2 }, (_, i) => sums[2 * i] + sums[2 * i + 1]);
  }
  return best;
}
function writeRice(out, res, order, { depth, params }) {
  out.put(1, 2); // Rice parameters of five bits
  out.put(depth, 4);
  const each = res.length / 2 ** depth;
  params.forEach((k, p) => {
    out.put(k, 5);
    for (let i = p ? p * each : order; i < (p + 1) * each; i++) {
      const v = res[i] < 0 ? -2 * res[i] - 1 : 2 * res[i];
      const high = Math.floor(v / 2 ** k);
      out.zeros(high);
      out.put(1, 1);
      if (k) out.put(v % 2 ** k, k);
    }
  });
}

function writeChannel(out, x, bits) {
  const n = x.length;
  if (x.every((v) => v === x[0])) { out.put(0, 8); out.put(x[0], bits); return; }
  let best = { bits: n * bits, kind: 'plain' };
  for (let order = 0; order <= Math.min(4, n - 1); order++) {
    const res = new Float64Array(n);
    differences(x, order, res);
    const plan = ricePlan(res, order);
    const cost = plan.bits + order * bits;
    if (cost < best.bits) best = { bits: cost, kind: 'fixed', order, res, plan };
  }
  const lpc = predictor(x);
  if (lpc) {
    const res = new Float64Array(n);
    guesses(x, lpc, res);
    const plan = ricePlan(res, ORDER);
    const cost = plan.bits + ORDER * (bits + PRECISION) + 9;
    if (cost < best.bits) best = { bits: cost, kind: 'lpc', order: ORDER, res, plan };
  }
  out.put({ plain: 1, fixed: 8 + best.order, lpc: 32 + ORDER - 1 }[best.kind] << 1, 8);
  if (best.kind === 'plain') { for (const v of x) out.put(v, bits); return; }
  for (let i = 0; i < best.order; i++) out.put(x[i], bits);
  if (best.kind === 'lpc') { out.put(PRECISION - 1, 4); out.put(lpc.shift, 5); for (const c of lpc.q) out.put(c, PRECISION); }
  writeRice(out, best.res, best.order, best.plan);
}

const effort = (x) => { let s = 0; for (let i = 2; i < x.length; i++) s += Math.abs(x[i] - 2 * x[i - 1] + x[i - 2]); return s; };

function writeFrame(out, block, index, bits) {
  const start = out.n;
  const n = block[0].length;
  let sides = block.map((x) => [x, bits]);
  let layout = block.length - 1;
  if (block.length === 2) {
    const [l, r] = block;
    const mid = l.map((v, i) => Math.floor((v + r[i]) / 2));
    const side = l.map((v, i) => v - r[i]);
    const [el, er, em, es] = [l, r, mid, side].map(effort);
    const ways = [[el + er, 1, sides], [el + es, 8, [[l, bits], [side, bits + 1]]], [es + er, 9, [[side, bits + 1], [r, bits]]], [em + es, 10, [[mid, bits], [side, bits + 1]]]];
    [, layout, sides] = ways.reduce((a, b) => (b[0] < a[0] ? b : a));
  }
  out.put(0xfff8, 16);
  out.put(7, 4); // the size of the block follows in sixteen bits
  out.put(0, 4); // sample rate: the one at the start of the file
  out.put(layout, 4);
  out.put(bits === 24 ? 6 : 4, 3);
  out.put(0, 1);
  // Number of the frame, written like a character of UTF-8.
  if (index < 128) out.put(index, 8);
  else if (index < 2048) { out.put(0xc0 | (index >> 6), 8); out.put(0x80 | (index & 63), 8); } else if (index < 65536) { out.put(0xe0 | (index >> 12), 8); out.put(0x80 | ((index >> 6) & 63), 8); out.put(0x80 | (index & 63), 8); } else { out.put(0xf0 | (index >> 18), 8); out.put(0x80 | ((index >> 12) & 63), 8); out.put(0x80 | ((index >> 6) & 63), 8); out.put(0x80 | (index & 63), 8); }
  out.put(n - 1, 16);
  let crc = 0;
  for (let i = start; i < out.n; i++) crc = CRC8[crc ^ out.bytes[i]];
  out.put(crc, 8);
  for (const [x, width] of sides) writeChannel(out, x, width);
  out.align();
  crc = 0;
  for (let i = start; i < out.n; i++) crc = ((crc << 8) & 0xffff) ^ CRC16[(crc >> 8) ^ out.bytes[i]];
  out.put(crc, 16);
}

/** Samples of a WAV of 16 or 24 bits as whole numbers, one list per channel. */
export function wavSamples(wav) {
  const view = new DataView(wav);
  const count = view.getUint16(22, true);
  const bits = view.getUint16(34, true);
  const step = bits / 8;
  const frames = view.getUint32(40, true) / (count * step);
  const channels = Array.from({ length: count }, (_, c) => {
    const out = new Float64Array(frames);
    for (let i = 0, at = 44 + c * step; i < frames; i++, at += count * step) out[i] = step === 3 ? view.getUint16(at, true) + view.getInt8(at + 2) * 65536 : view.getInt16(at, true);
    return out;
  });
  return { channels, bits, sampleRate: view.getUint32(24, true) };
}

/** Text that travels inside the file, as in Ogg: [['TITLE', 'My song']…]. */
export function comments(tags) {
  const text = new TextEncoder();
  const parts = ['Nova DAW', ...tags.filter(([, v]) => v).map(([k, v]) => `${k}=${v}`)].map((s) => text.encode(s));
  const out = new Uint8Array(parts.reduce((n, x) => n + 4 + x.length, 4));
  const view = new DataView(out.buffer);
  let at = 0;
  parts.forEach((x, i) => {
    view.setUint32(at, x.length, true);
    out.set(x, at + 4);
    at += 4 + x.length;
    if (!i) { view.setUint32(at, parts.length - 1, true); at += 4; }
  });
  return out;
}

/** A WAV of this app as FLAC. It rests now and then so that the window stays alive. */
export async function flacFromWav(wav, { tags = [], onProgress, rest = () => new Promise((done) => setTimeout(done)) } = {}) {
  const { channels, bits, sampleRate } = wavSamples(wav);
  const frames = channels[0].length;
  const out = new Bits(Math.max(4096, Math.round(wav.byteLength * 0.7)));
  for (const c of 'fLaC') out.byte(c.charCodeAt(0));
  out.put(0, 8); out.put(34, 24);
  out.put(BLOCK, 16); out.put(BLOCK, 16);
  out.put(0, 24); out.put(0, 24); // size of the frames: unknown
  out.put(sampleRate, 20); out.put(channels.length - 1, 3); out.put(bits - 1, 5);
  out.put(Math.floor(frames / 2 ** 32), 4); out.put(frames, 32);
  for (let i = 0; i < 16; i++) out.byte(0); // no signature of the audio
  const words = comments(tags);
  out.put(0x84, 8); out.put(words.length, 24);
  for (const b of words) out.byte(b);
  for (let at = 0, index = 0; at < frames; at += BLOCK, index++) {
    writeFrame(out, channels.map((x) => x.subarray(at, Math.min(frames, at + BLOCK))), index, bits);
    if (index % 24 === 23) { onProgress?.(at / frames); await rest(); }
  }
  return out.bytes.slice(0, out.n);
}
