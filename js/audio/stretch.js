// Time stretching without pitch change, pitch change without time change, and tempo detection.
// Pure functions over Float32Arrays, so they run in a worker and in tests alike.
//
// The stretch works in the time domain: the source is copied in long chunks and spliced where the
// two sides look most alike (WSOLA). Attacks are anchors: each one lands exactly where the ratio
// puts it and its first milliseconds are copied untouched, so drums keep their punch and place.

const ATTACK = 0.028; // copied as it is after every onset
const BEFORE = 0.004; // short crossfade that ends right at the onset
const OVERLAP = 0.03;
const CHUNK = 0.07; // from one splice to the next
const SEARCH = 0.022; // how far a splice may move to find a match
const COARSE = 4;

function monoOf(channels) {
  if (channels.length === 1) return channels[0];
  const out = new Float32Array(channels[0].length);
  for (const ch of channels) for (let i = 0; i < out.length; i++) out[i] += ch[i] / channels.length;
  return out;
}

/** Rise of the level per frame (dB above the recent past), on a signal with its lows reduced. */
function onsetCurve(mono, sampleRate) {
  const hop = Math.round(sampleRate / 375);
  const n = Math.floor(mono.length / hop);
  const level = new Float32Array(n);
  const weight = new Float32Array(n); // plain loudness, where kicks count as much as cymbals
  let peak = 1e-9;
  for (let k = 0; k < n; k++) {
    let high = 0;
    let all = 0;
    for (let i = k * hop + 1; i < (k + 1) * hop; i++) {
      const d = mono[i] - mono[i - 1];
      high += d * d;
      all += mono[i] * mono[i];
    }
    level[k] = (high * 4 + all * 0.05) / hop;
    weight[k] = all / hop;
    peak = Math.max(peak, level[k]);
  }
  const rise = new Float32Array(n);
  const floor = peak * 1e-5;
  for (let k = 0; k < n; k++) {
    let past = 0;
    for (let j = Math.max(0, k - 8); j < k; j++) past = Math.max(past, level[j]);
    rise[k] = Math.max(0, 10 * Math.log10((level[k] + floor) / (past + floor)));
  }
  return { hop, level, weight, rise, peak };
}

/** Sample positions where something is struck or a syllable starts. */
export function findOnsets(channels, sampleRate) {
  const mono = monoOf(channels);
  const { hop, level, rise, peak } = onsetCurve(mono, sampleRate);
  const gap = Math.round((0.05 * sampleRate) / hop);
  const out = [];
  let last = -gap;
  for (let k = 0; k < rise.length; k++) {
    if (rise[k] < 6 || k - last < gap) continue;
    // The attack may need a few frames to show its strength.
    let top = level[k];
    for (let j = k; j < Math.min(level.length, k + 4); j++) top = Math.max(top, level[j]);
    if (top < peak * 0.002) continue;
    last = k;
    // Walk to the sample where the jump begins.
    let m = 0;
    const from = Math.max(0, (k - 1) * hop);
    const to = Math.min(mono.length, (k + 2) * hop);
    for (let i = from; i < to; i++) m = Math.max(m, Math.abs(mono[i]));
    let at = from;
    while (at < to && Math.abs(mono[at]) < m * 0.12) at++;
    out.push(at);
  }
  return out;
}

/**
 * Change the length of the audio by `ratio` (2 = twice as long), keeping its pitch.
 * `map` ({ out, back }, in seconds of the source) moves things inside it before the ratio: see `timeMap`.
 */
export function stretchTime(channels, sampleRate, ratio, map = null) {
  const length = channels[0].length;
  const total = Math.round(length * ratio);
  if (Math.abs(ratio - 1) < 1e-5 && !map) return channels.map((c) => c.slice());
  const place = (x) => Math.round((map ? map.out(x / sampleRate) * sampleRate : x) * ratio);
  const source = (y) => map.back(y / ratio / sampleRate) * sampleRate;
  const S = (s) => Math.round(s * sampleRate);
  const overlap = S(OVERLAP);
  const chunk = S(CHUNK);
  const search = S(SEARCH);
  const attack = S(ATTACK);
  const before = S(BEFORE);
  const mono = monoOf(channels);
  const small = new Float32Array(Math.ceil(length / COARSE));
  for (let i = 0; i < length; i++) small[(i / COARSE) | 0] += mono[i] / COARSE;
  const out = channels.map(() => new Float32Array(total));

  const copy = (from, at, n) => {
    const count = Math.min(n, total - at, length - from);
    if (count > 0) channels.forEach((c, i) => out[i].set(c.subarray(from, from + count), at));
  };
  /** Join two source positions at `at`; the gains follow how alike they are, so the level holds. */
  const blend = (a, b, at, n) => {
    let ab = 0;
    let aa = 1e-12;
    let bb = 1e-12;
    for (let i = 0; i < n; i++) {
      const x = mono[a + i] ?? 0;
      const y = mono[b + i] ?? 0;
      ab += x * y; aa += x * x; bb += y * y;
    }
    const alike = Math.max(-0.5, ab / Math.sqrt(aa * bb));
    const gains = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const v = 0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / n);
      const u = 1 - v;
      const k = 1 / Math.sqrt(u * u + v * v + 2 * alike * u * v);
      gains[i * 2] = u * k;
      gains[i * 2 + 1] = v * k;
    }
    channels.forEach((c, ch) => {
      const o = out[ch];
      for (let i = 0; i < n && at + i < total; i++) o[at + i] = (c[a + i] ?? 0) * gains[i * 2] + (c[b + i] ?? 0) * gains[i * 2 + 1];
    });
  };
  const score = (data, a, b, n) => {
    let ab = 0;
    let bb = 1e-9;
    for (let i = 0; i < n; i++) {
      const y = data[b + i] ?? 0;
      ab += (data[a + i] ?? 0) * y;
      bb += y * y;
    }
    return ab / Math.sqrt(bb);
  };
  /** Source position near `ideal` that best continues what is already playing at `here`. */
  const match = (here, ideal, low, high) => {
    const lo = Math.max(low, ideal - search);
    const hi = Math.min(high, ideal + search);
    if (hi <= lo) return Math.max(low, Math.min(high, ideal));
    let best = Math.round(ideal / COARSE);
    let top = -Infinity;
    const a = Math.round(here / COARSE);
    const n = Math.round(overlap / COARSE);
    for (let b = Math.ceil(lo / COARSE); b <= hi / COARSE; b++) {
      const s = score(small, a, b, n);
      if (s > top) { top = s; best = b; }
    }
    let exact = best * COARSE;
    top = -Infinity;
    for (let b = Math.max(lo, best * COARSE - COARSE); b <= Math.min(hi, best * COARSE + COARSE); b++) {
      const s = score(mono, here, b, overlap);
      if (s > top) { top = s; exact = b; }
    }
    return exact;
  };

  const onsets = findOnsets(channels, sampleRate).filter((x) => x > attack);
  const marks = [0, ...onsets, length];
  let at = 0; // written so far
  let src = 0; // source position that would continue it
  for (let i = 0; i + 1 < marks.length; i++) {
    const a = marks[i];
    const b = marks[i + 1];
    const last = i + 2 === marks.length;
    const outA = i ? place(a) - before : 0;
    const outB = last ? total : place(b) - before;
    if (i) {
      if (outA > at) { copy(src, at, outA - at); at = outA; }
      blend(src, a - before, at, before);
      copy(a, at + before, attack);
      at += before;
      src = a;
    }
    // After the attack, spread the rest of the piece over the time that is left.
    const calm = Math.min(attack, (b - a) / 2, Math.max(0, outB - at) / 2) | 0;
    copy(src, at, calm);
    at += calm;
    src += calm;
    const fromOut = at;
    const fromSrc = src;
    const slope = (b - before - fromSrc) / Math.max(1, outB - fromOut);
    // With marks inside the piece the way is not straight: follow it, and arrive at the same place.
    const bend = map ? (y) => {
      const u = (y - fromOut) / Math.max(1, outB - fromOut);
      return source(y) + (fromSrc - source(fromOut)) * (1 - u) + (b - before - source(outB)) * u;
    } : null;
    while (at < outB) {
      if (outB - at < overlap + before) { // no room for a splice: run up to the next attack
        copy(src, at, outB - at);
        src += outB - at;
        at = outB;
        break;
      }
      const ideal = Math.round(bend ? bend(at) : fromSrc + (at - fromOut) * slope);
      // The copy must stop before the next attack, or it would be heard twice.
      let run = Math.min(chunk - overlap, outB - at - overlap);
      if (outB - at - overlap - run < overlap + before) run = outB - at - overlap;
      const reach = overlap + run + (at + overlap + run < outB ? overlap : 0) + before; // with what the next splice will read
      const next = Math.abs(ideal - src) < 2 && (last || src + reach <= b) ? src : match(src, ideal, last ? 0 : Math.max(0, a), last ? length : Math.max(a, b - reach));
      blend(src, next, at, overlap);
      at += overlap;
      src = next + overlap;
      copy(src, at, run);
      at += run;
      src += run;
    }
  }
  return out;
}

const TAPS = 24;
const PHASES = 512;
/** Read the audio `speed` times faster with a windowed sinc, so pitch and length change together. */
export function resample(channels, speed) {
  if (Math.abs(speed - 1) < 1e-6) return channels;
  const cut = Math.min(1, 1 / speed) * 0.96;
  const half = Math.ceil(TAPS / cut / 2);
  const width = half * 2;
  const table = new Float32Array((PHASES + 1) * width);
  for (let ph = 0; ph <= PHASES; ph++) {
    let sum = 0;
    for (let k = 0; k < width; k++) {
      const x = k - half + 1 - ph / PHASES;
      const w = Math.abs(x) < half ? 0.42 + 0.5 * Math.cos((Math.PI * x) / half) + 0.08 * Math.cos((2 * Math.PI * x) / half) : 0;
      const v = (x === 0 ? cut : Math.sin(Math.PI * cut * x) / (Math.PI * x)) * w;
      table[ph * width + k] = v;
      sum += v;
    }
    for (let k = 0; k < width; k++) table[ph * width + k] /= sum;
  }
  const n = Math.round(channels[0].length / speed);
  return channels.map((c) => {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const pos = i * speed;
      const base = Math.floor(pos);
      const row = Math.round((pos - base) * PHASES) * width;
      let v = 0;
      for (let k = Math.max(0, half - 1 - base); k < width; k++) {
        const j = base + k - half + 1;
        if (j >= c.length) break;
        v += c[j] * table[row + k];
      }
      out[i] = v;
    }
    return out;
  });
}

/** Change length and pitch independently. The result lasts exactly `ratio` times the source. */
export function warpAudio(channels, sampleRate, ratio, semis = 0, map = null) {
  const speed = 2 ** (semis / 12);
  const total = Math.round(channels[0].length * ratio);
  const done = resample(stretchTime(channels, sampleRate, ratio * speed, map), speed);
  return done.map((c) => {
    if (c.length === total) return c;
    const out = new Float32Array(total);
    out.set(c.subarray(0, total));
    return out;
  });
}

/**
 * Tempo of a recording.
 * @returns {{ bpm: number, sure: boolean } | null} null when there is no pulse to follow
 */
export function detectTempo(channels, sampleRate) {
  const most = Math.min(channels[0].length, sampleRate * 90);
  const cut = channels.map((c) => c.subarray(0, most));
  const { hop, rise, weight } = onsetCurve(monoOf(cut), sampleRate);
  const rate = sampleRate / hop;
  if (rise.length < rate * 1.5) return null;
  // Soft peaks: only clear attacks count, and playing a few milliseconds off still matches.
  // Louder attacks weigh more: they mark the beat, the quiet ones between them only fill it.
  const loud = weight.reduce((a, b) => Math.max(a, b), 1e-12);
  const raw = rise.map((v, k) => Math.min(24, Math.max(0, v - 4)) * (Math.max(weight[k], weight[k + 1] ?? 0, weight[k + 2] ?? 0) / loud) ** 0.3);
  const curve = new Float32Array(raw.length);
  const spread = [0.25, 0.6, 0.9, 1, 0.9, 0.6, 0.25];
  for (let i = 0; i < raw.length; i++) if (raw[i] > 0) spread.forEach((w, k) => { const j = i + k - 3; if (j >= 0 && j < curve.length) curve[j] = Math.max(curve[j], raw[i] * w); });
  let energy = 0;
  let hits = 0;
  for (const v of curve) energy += v * v;
  for (const v of raw) if (v > 1) hits++;
  if (hits < 4) return null;
  const auto = (lag) => { // autocorrelation at a fractional lag
    const k = Math.floor(lag);
    const f = lag - k;
    let s = 0;
    for (let i = k + 1; i < curve.length; i++) s += curve[i] * (curve[i - k] * (1 - f) + curve[i - k - 1] * f);
    return (s / energy) * (curve.length / Math.max(1, curve.length - k));
  };
  const comb = (bpm) => {
    const beat = (60 / bpm) * rate;
    let s = 0;
    let w = 0;
    for (const m of [1, 2, 4, 8]) {
      if (beat * m > curve.length * 0.6) break;
      s += auto(beat * m) * (m === 1 ? 1 : 0.8);
      w += m === 1 ? 1 : 0.8;
    }
    // Three eighths can pass for a beat over whole bars; a real beat also matches the very next one.
    return w ? (s / w) * Math.sqrt(Math.max(0, auto(beat))) : 0;
  };
  // People tap most songs between 80 and 160: that settles half and double readings.
  const taste = (bpm) => Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.75) ** 2);
  let best = { bpm: 0, score: -1, plain: 0 };
  for (let bpm = 60; bpm <= 200; bpm *= 1.004) {
    const plain = comb(bpm);
    if (plain * taste(bpm) > best.score) best = { bpm, score: plain * taste(bpm), plain };
  }
  let { bpm } = best;
  // Fine tuning with the longest distances the recording allows.
  const beats = Math.max(1, Math.floor((curve.length * 0.75) / ((60 / bpm) * rate)));
  const multiples = [...new Set([beats, Math.floor(beats * 0.75), beats >> 1].filter((m) => m > 0))];
  let top = -1;
  const centre = bpm;
  for (let t = centre * 0.985; t <= centre * 1.015; t += 0.02) {
    const s = multiples.reduce((sum, m) => sum + auto((60 / t) * rate * m), 0);
    if (s > top) { top = s; bpm = t; }
  }
  // A loop cut to whole bars says its tempo better than its attacks do.
  const seconds = channels[0].length / sampleRate;
  for (const bars of [1, 2, 4, 8, 16, 32]) {
    const exact = (240 * bars) / seconds;
    if (Math.abs(exact / bpm - 1) < 0.006 && Math.abs(exact - Math.round(exact)) < 0.03) return { bpm: Math.round(exact), sure: true };
  }
  if (Math.abs(bpm - Math.round(bpm)) < 0.16) bpm = Math.round(bpm);
  return { bpm: Math.round(bpm * 10) / 10, sure: best.plain > 0.2 };
}
