// Two compressions browsers do not undo: Apple Lossless (.m4a from a Mac) and the ADPCM of old WAV loops.
const viewOf = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const text = (v, at) => String.fromCharCode(v.getUint8(at), v.getUint8(at + 1), v.getUint8(at + 2), v.getUint8(at + 3));

// ---------- the box ----------

function* boxes(v, from, to) {
  for (let at = from; at + 8 <= to;) {
    let size = v.getUint32(at);
    let head = 8;
    if (size === 1) { size = v.getUint32(at + 8) * 2 ** 32 + v.getUint32(at + 12); head = 16; }
    if (size === 0) size = to - at;
    if (size < head) return;
    yield { id: text(v, at + 4), at: at + head, end: Math.min(to, at + size) };
    at += size;
  }
}
const inside = (v, box, way) => { let here = box; for (const id of way.split('/')) { here = here && [...boxes(v, here.at, here.end)].find((b) => b.id === id); } return here ?? null; };

/** Packets of the first Apple Lossless track of an MP4, or null when it has none. */
export function losslessTrack(bytes) {
  const v = viewOf(bytes);
  if (v.byteLength < 16 || text(v, 4) !== 'ftyp') return null;
  const moov = [...boxes(v, 0, v.byteLength)].find((b) => b.id === 'moov');
  for (const trak of moov ? boxes(v, moov.at, moov.end) : []) {
    const table = trak.id === 'trak' && inside(v, trak, 'mdia/minf/stbl');
    const about = table && inside(v, table, 'stsd');
    if (!about || text(v, about.at + 12) !== 'alac') continue;
    const cookie = inside(v, { at: about.at + 16 + 28, end: about.end }, 'alac');
    if (!cookie) return null;
    const c = cookie.at + 4;
    const config = { frame: v.getUint32(c), depth: v.getUint8(c + 5), pb: v.getUint8(c + 6), mb: v.getUint8(c + 7), kb: v.getUint8(c + 8), channels: v.getUint8(c + 9), rate: v.getUint32(c + 20) };
    const [size, chunk, place] = [inside(v, table, 'stsz').at, inside(v, table, 'stsc').at, inside(v, table, 'stco') ?? inside(v, table, 'co64')];
    const far = text(v, place.at - 4) === 'co64';
    const same = v.getUint32(size + 4);
    const count = v.getUint32(size + 8);
    const runs = Array.from({ length: v.getUint32(chunk + 4) }, (_, i) => [v.getUint32(chunk + 8 + i * 12), v.getUint32(chunk + 12 + i * 12)]);
    const packets = [];
    let run = 0;
    for (let k = 1; packets.length < count && k <= v.getUint32(place.at + 4); k++) {
      while (runs[run + 1]?.[0] <= k) run += 1;
      let at = far ? v.getUint32(place.at + 8 + (k - 1) * 8) * 2 ** 32 + v.getUint32(place.at + 12 + (k - 1) * 8) : v.getUint32(place.at + 8 + (k - 1) * 4);
      for (let i = 0; i < runs[run][1] && packets.length < count; i++) { const n = same || v.getUint32(size + 12 + packets.length * 4); packets.push(bytes.subarray(at, at + n)); at += n; }
    }
    return { config, packets };
  }
  return null;
}

// ---------- Apple Lossless ----------

class Reader {
  constructor(bytes) { this.b = bytes; this.at = 0; }
  peek(n) { let v = 0; for (let i = 0, at = this.at; i < n;) { const take = Math.min(8 - (at & 7), n - i); v = v * 2 ** take + (((this.b[at >> 3] ?? 0) >> (8 - (at & 7) - take)) & ((1 << take) - 1)); at += take; i += take; } return v; }
  read(n) { const v = this.peek(n); this.at += n; return v; }
  signed(n) { const v = this.read(n); return v >= 2 ** (n - 1) ? v - 2 ** n : v; }
  /** Ones in a row, nine at most. */
  ones() { let n = 0; while (n < 9 && this.peek(1)) { n += 1; this.at += 1; } if (n < 9) this.at += 1; return n; }
}

/** A number written as a run of ones and a short tail. */
function golomb(r, m, k, raw) {
  const ones = r.ones();
  if (ones >= 9) return r.read(raw);
  if (k === 1) return ones;
  const tail = r.peek(k);
  r.at += tail >= 2 ? k : k - 1;
  return ones * m + (tail >= 2 ? tail - 1 : 0);
}

function differences(r, out, count, { mb: start, pb, kb }, bits) {
  let mb = start;
  let zero = 0;
  for (let c = 0; c < count;) {
    const k = Math.min(31 - Math.clz32((mb >> 9) + 3), kb);
    const n = golomb(r, (1 << k) - 1, k, bits);
    const d = n + zero;
    out[c++] = d & 1 ? -((d + 1) / 2) : d / 2;
    mb = n > 65535 ? 65535 : pb * d + mb - ((pb * mb) >> 9);
    zero = 0;
    if (mb < 128 && c < count) {
      zero = 1;
      const k2 = Math.clz32(mb) - 24 + ((mb + 16) >> 6);
      const run = golomb(r, ((1 << k2) - 1) & ((1 << kb) - 1), k2, 16);
      for (let i = 0; i < run && c < count; i++) out[c++] = 0;
      if (run >= 65535) zero = 0;
      mb = 0;
    }
  }
}

/** Undo the prediction: each sample was guessed from the ones before it, and the guess learns as it goes. */
function predict(x, count, coefs, shift, bits) {
  const n = coefs.length;
  const wrap = 32 - bits;
  const cut = (v) => (v << wrap) >> wrap;
  if (n === 31) { for (let i = 1; i < count; i++) x[i] = cut(x[i] + x[i - 1]); return; }
  if (!n) return;
  for (let i = 1; i <= n && i < count; i++) x[i] = cut(x[i] + x[i - 1]);
  const half = shift ? 1 << (shift - 1) : 0;
  for (let i = n + 1; i < count; i++) {
    const top = x[i - n - 1];
    let sum = half;
    for (let k = 0; k < n; k++) sum = (sum + Math.imul(coefs[k], x[i - 1 - k] - top)) | 0;
    let left = x[i];
    const sign = Math.sign(left);
    x[i] = cut(left + top + (sum >> shift));
    for (let k = n - 1; k >= 0 && sign && left * sign > 0; k--) {
      const d = top - x[i - 1 - k];
      const s = Math.sign(d);
      coefs[k] -= sign * s;
      left -= (n - k) * ((sign * s * d) >> shift);
    }
  }
}

/** @returns {{ rate, channels: Float32Array[] }} */
export function decodeLossless({ config, packets }) {
  const { depth, channels: wide } = config;
  if (![16, 20, 24, 32].includes(depth) || wide < 1) throw new Error('alac');
  const out = Array.from({ length: wide }, () => new Float32Array(packets.length * config.frame));
  const scale = 2 ** (depth - 1);
  let total = 0;
  for (const packet of packets) {
    const r = new Reader(packet);
    let first = 0;
    let frame = 0;
    while (r.at < packet.length * 8) {
      const kind = r.read(3);
      if (kind === 7) break;
      if (kind > 1 && kind !== 3) throw new Error('alac');
      const pair = kind === 1 ? 2 : 1;
      r.at += 16;
      const partial = r.read(1);
      const spare = r.read(2) * 8;
      const plain = r.read(1);
      const count = partial ? r.read(32) : config.frame;
      if (count > config.frame) throw new Error('alac');
      const x = Array.from({ length: pair }, () => new Int32Array(count));
      if (plain) for (let i = 0; i < count; i++) for (let c = 0; c < pair; c++) x[c][i] = r.signed(depth);
      else {
        const bits = depth - spare + pair - 1;
        const mixBits = r.read(8);
        const mix = r.signed(8);
        const plans = x.map(() => { const mode = r.read(4); const shift = r.read(4); const factor = r.read(3); const coefs = Int16Array.from({ length: r.read(5) }, () => r.signed(16)); return { mode, shift, factor, coefs }; });
        const low = r.at;
        r.at += spare * pair * count;
        x.forEach((own, c) => {
          const { mode, shift, factor, coefs } = plans[c];
          differences(r, own, count, { ...config, pb: (config.pb * factor) >> 2 }, bits);
          if (mode) predict(own, count, new Int16Array(31), 0, bits);
          predict(own, count, coefs, shift, bits);
        });
        if (pair === 2 && mix) for (let i = 0; i < count; i++) { const side = x[1][i]; const l = x[0][i] + side - ((mix * side) >> mixBits); x[0][i] = l; x[1][i] = l - side; }
        if (spare) { const back = r.at; r.at = low; for (let i = 0; i < count; i++) for (let c = 0; c < pair; c++) x[c][i] = (x[c][i] << spare) | r.read(spare); r.at = back; }
      }
      x.forEach((own, c) => { if (out[first + c]) for (let i = 0; i < count; i++) out[first + c][total + i] = own[i] / scale; });
      first += pair;
      frame = count;
    }
    total += frame;
  }
  return { rate: config.rate, channels: out.map((c) => c.subarray(0, total)) };
}

// ---------- ADPCM ----------

const STEP = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767];
const MOVE = [-1, -1, -1, -1, 2, 4, 6, 8];
const ADAPT = [230, 230, 230, 230, 307, 409, 512, 614, 768, 614, 512, 409, 307, 230, 230, 230];
const FIRST = [256, 512, 0, 192, 240, 460, 392];
const SECOND = [0, -256, 0, 64, 0, -208, -232];
const clip = (v) => Math.max(-32768, Math.min(32767, v));

/** @param code 2 (Microsoft) or 17 (IMA) */
export function decodeAdpcm(v, at, size, { code, channels, block }) {
  const out = Array.from({ length: channels }, () => []);
  for (let from = at; from + block <= Math.min(at + size, v.byteLength); from += block) {
    if (code === 17) {
      const state = out.map((o, c) => { const s = { v: v.getInt16(from + c * 4, true), i: Math.min(88, v.getUint8(from + c * 4 + 2)) }; o.push(s.v / 32768); return s; });
      for (let p = from + channels * 4; p + channels * 4 <= from + block; p += channels * 4) for (let c = 0; c < channels; c++) for (let b = 0; b < 8; b++) {
        const n = (v.getUint8(p + c * 4 + (b >> 1)) >> (b & 1 ? 4 : 0)) & 15;
        const s = state[c];
        const step = STEP[s.i];
        const d = (step >> 3) + (n & 1 ? step >> 2 : 0) + (n & 2 ? step >> 1 : 0) + (n & 4 ? step : 0);
        s.v = clip(s.v + (n & 8 ? -d : d));
        s.i = Math.max(0, Math.min(88, s.i + MOVE[n & 7]));
        out[c].push(s.v / 32768);
      }
      continue;
    }
    const word = (i, c) => v.getInt16(from + channels + (i * channels + c) * 2, true);
    const state = out.map((o, c) => { const p = Math.min(6, v.getUint8(from + c)); const s = { a: FIRST[p], b: SECOND[p], d: word(0, c), x: word(1, c), y: word(2, c) }; o.push(s.y / 32768, s.x / 32768); return s; });
    let c = 0;
    for (let p = from + channels * 7; p < from + block; p++) for (const n of [v.getUint8(p) >> 4, v.getUint8(p) & 15]) {
      const s = state[c];
      const next = clip(((s.x * s.a + s.y * s.b) >> 8) + (n > 7 ? n - 16 : n) * s.d);
      [s.y, s.x] = [s.x, next];
      s.d = Math.max(16, (ADAPT[n] * s.d) >> 8);
      out[c].push(next / 32768);
      c = (c + 1) % channels;
    }
  }
  return out.map((o) => Float32Array.from(o));
}
