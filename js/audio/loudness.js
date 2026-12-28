// Loudness report of a mix: integrated LUFS (ITU-R BS.1770-4 gating) and estimated true peak.

/** K-weighting biquads for any sample rate: high shelf (head) and high-pass (RLB). */
function kFilters(sr) {
  const shelf = () => {
    const K = Math.tan((Math.PI * 1681.974450955533) / sr);
    const Q = 0.7071752369554196;
    const Vh = 10 ** (3.999843853973347 / 20);
    const Vb = Vh ** 0.4996667741545416;
    const a0 = 1 + K / Q + K * K;
    return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  };
  const highpass = () => {
    const K = Math.tan((Math.PI * 38.13547087602444) / sr);
    const Q = 0.5003270373238773;
    const a0 = 1 + K / Q + K * K;
    return [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0];
  };
  return [shelf(), highpass()];
}

/** Mean square of each 100 ms slice after K-weighting. */
function sliceEnergy(data, sr) {
  const [s, h] = kFilters(sr);
  const size = Math.round(sr / 10);
  const out = new Float64Array(Math.floor(data.length / size));
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
  for (let b = 0, i = 0; b < out.length; b++) {
    let sum = 0;
    for (let n = 0; n < size; n++, i++) {
      const x = data[i];
      const y = s[0] * x + s[1] * x1 + s[2] * x2 - s[3] * y1 - s[4] * y2;
      const z = h[0] * y + h[1] * y1 + h[2] * y2 - h[3] * z1 - h[4] * z2;
      x2 = x1; x1 = x;
      y2 = y1; y1 = y;
      z2 = z1; z1 = z;
      sum += z * z;
    }
    out[b] = sum / size;
  }
  return out;
}

const toLufs = (energy) => -0.691 + 10 * Math.log10(energy);

/** Highest value between samples: 4× interpolation, only around the loudest samples. */
function truePeak(channels) {
  let peak = 0;
  for (const d of channels) for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  const floor = peak * 0.7;
  let out = peak;
  for (const d of channels) {
    for (let i = 8; i < d.length - 8; i++) {
      if (Math.abs(d[i]) < floor) continue;
      for (const f of [0.25, 0.5, 0.75]) {
        let v = 0;
        for (let k = -7; k <= 8; k++) {
          const x = Math.PI * (f - k);
          v += d[i + k] * (Math.sin(x) / x) * (0.5 + 0.5 * Math.cos(x / 8.5));
        }
        out = Math.max(out, Math.abs(v));
      }
    }
  }
  return out;
}

/**
 * How loudness moves along the song: short-term value (3 s) ten times a second, loudness range
 * (EBU Tech 3342: relative gate at −20 LU, 10th to 95th percentile) and the loudest moment.
 */
export function loudnessCurve(channels, sampleRate) {
  const slices = channels.map((d) => sliceEnergy(d, sampleRate));
  const size = slices[0].length;
  const window = Math.min(30, size);
  const curve = new Float32Array(Math.max(0, size - window + 1));
  let sum = 0;
  for (let i = 0; i < size; i++) {
    for (const s of slices) sum += s[i] - (i >= window ? s[i - window] : 0);
    if (i >= window - 1) curve[i - window + 1] = toLufs(Math.max(1e-12, sum / window));
  }
  const loud = [...curve].filter((v) => v > -70);
  let range = 0;
  let loudest = 0;
  if (loud.length) {
    const gate = toLufs(loud.reduce((a, v) => a + 10 ** ((v + 0.691) / 10), 0) / loud.length) - 20;
    const kept = loud.filter((v) => v > gate).sort((a, b) => a - b);
    const at = (q) => kept[Math.min(kept.length - 1, Math.round(q * (kept.length - 1)))];
    range = kept.length ? at(0.95) - at(0.1) : 0;
    curve.forEach((v, i) => { if (v > curve[loudest]) loudest = i; });
  }
  // Each value belongs to the middle of its window.
  return { curve, perSecond: 10, offset: window / 20, range, top: curve[loudest] ?? -Infinity, topAt: (loudest + window / 2) / 10 };
}

/** @param {Float32Array[]} channels @returns {{ lufs: number, peakDb: number }} −Infinity when silent */
export function measureLoudness(channels, sampleRate) {
  const slices = channels.map((d) => sliceEnergy(d, sampleRate));
  const blocks = [];
  for (let b = 0; b + 4 <= slices[0].length; b++) {
    let energy = 0;
    for (const s of slices) energy += (s[b] + s[b + 1] + s[b + 2] + s[b + 3]) / 4;
    blocks.push(energy);
  }
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  const loud = blocks.filter((e) => toLufs(e) > -70);
  let lufs = -Infinity;
  if (loud.length) {
    const gate = toLufs(mean(loud)) - 10;
    lufs = toLufs(mean(loud.filter((e) => toLufs(e) > gate)));
  }
  return { lufs, peakDb: 20 * Math.log10(truePeak(channels)) };
}
