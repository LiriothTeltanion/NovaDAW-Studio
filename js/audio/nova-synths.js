// Sound sources of the app's own synthesizers. Each one feeds the shared filter, envelope and LFO
// of instruments.js, so presets, automation and offline rendering work the same for all of them.
import { rand, rngFrom } from '../rand.js';
import { clamp, midiToHz } from '../util.js';
import { grano } from './horizonte.js';
import { operador } from './operador.js';

// ---------- wavetables ----------

const PARTIALS = 48;
const bump = (h, f0, center, width) => Math.exp(-(((h * f0 - center) / width) ** 2));
/** Amplitude of harmonic h (1…) in the two ends of each table. */
const TABLE = {
  sierra: [(h) => (h === 1 ? 1 : 0.25 / h ** 2), (h) => 1 / h],
  hueco: [(h) => (h % 2 ? 1 / h : 0), (h) => Math.abs(Math.sin(h * 0.12 * Math.PI)) * (2 / h)],
  voz: [(h) => (0.15 + bump(h, 130, 730, 160) + 0.6 * bump(h, 130, 1090, 180)) / h ** 0.6, (h) => (0.2 + bump(h, 130, 300, 90) + 0.9 * bump(h, 130, 2300, 320)) / h ** 0.6],
  metal: [(h) => [1, 0, 0, 0.6, 0, 0, 0.5, 0, 0.4][h - 1] ?? 0, (h) => (h % 5 === 0 || h % 7 === 1 ? 1.1 / h ** 0.45 : 0.04)],
  digital: [(h) => ([1, 2, 4, 8, 16, 32].includes(h) ? 1 / Math.sqrt(h) : 0), (h) => ([1, 3, 5, 9, 11, 17, 23, 29].includes(h) ? 1 / h ** 0.4 : 0)],
  tubos: [(h) => ({ 1: 1, 2: 0.8, 3: 0.3 })[h] ?? 0, (h) => ({ 1: 0.8, 2: 1, 3: 0.6, 4: 0.8, 6: 0.5, 8: 0.6, 10: 0.2, 12: 0.2, 16: 0.3 })[h] ?? 0],
};
const waves = new WeakMap();
function tableWave(ctx, table, end) {
  let cache = waves.get(ctx);
  if (!cache) waves.set(ctx, (cache = new Map()));
  const key = `${table}${end}`;
  if (!cache.has(key)) {
    const imag = new Float32Array(PARTIALS + 1);
    for (let h = 1; h <= PARTIALS; h++) imag[h] = TABLE[table][end](h);
    cache.set(key, ctx.createPeriodicWave(new Float32Array(PARTIALS + 1), imag));
  }
  return cache.get(key);
}

/** Position and tuning of each stacked voice, from left to right, −1…1. */
const fan = (count) => (count < 2 ? [0] : Array.from({ length: count }, (_, i) => (i / (count - 1)) * 2 - 1));

function stack(v, make) {
  const { ctx, s, mix } = v;
  const count = Math.round(s.voices);
  const level = 1.15 / Math.sqrt(count);
  let out = mix;
  if (v.folds) v.scale = level;
  else {
    out = ctx.createGain();
    out.gain.value = level;
    out.connect(mix);
  }
  // Three pan groups are enough for width and cost far less than one panner per oscillator.
  const buses = [-1, 0, 1].map((side) => {
    if (!side || s.width < 0.01) return out;
    const p = ctx.createStereoPanner();
    p.pan.value = side * s.width;
    p.connect(out);
    return p;
  });
  const cents = 4 + s.spread * 46;
  fan(count).forEach((x, i) => make(buses[x < -0.2 ? 0 : x > 0.2 ? 2 : 1], Math.sign(x) * Math.abs(x) ** 1.4 * cents, i));
}

function oscillator(v, frequency, detune, dest, wave = 'sawtooth') {
  const o = v.ctx.createOscillator();
  if (typeof wave === 'string') o.type = wave;
  else o.setPeriodicWave(wave);
  o.frequency.value = frequency;
  o.detune.value = detune;
  o.connect(dest);
  o.start(v.time);
  v.track(o);
  return o;
}

function neon(v) {
  const { s, freq } = v;
  // Tiny random detune per note keeps repeated chords alive without phase tricks.
  stack(v, (bus, cents) => oscillator(v, freq, cents + (rand() - 0.5) * 3, bus, s.wave));
  if (s.oscMix > 0.02) {
    const g = v.ctx.createGain();
    g.gain.value = (s.oscMix * 0.8) / (v.scale ?? 1);
    g.connect(v.mix);
    oscillator(v, freq * 2 ** (s.osc2Semi / 12), s.osc2Fine, g, s.wave2);
  }
}

function pliegue(v) {
  const { ctx, s, freq, time } = v;
  const from = clamp(s.morph + s.morphEnv, 0, 1, 0);
  const fades = [0, 1].map((end) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(end ? from : 1 - from, time);
    g.gain.setTargetAtTime(end ? s.morph : 1 - s.morph, time, s.morphTime / 3);
    return g;
  });
  v.moves.morph = (x, at, glide) => fades.forEach((g, end) => g.gain.setTargetAtTime(end ? x : 1 - x, at, glide));
  const real = v.mix;
  fades.forEach((g, end) => {
    g.connect(real);
    v.mix = g;
    const wave = tableWave(ctx, s.table, end);
    stack(v, (bus, cents) => oscillator(v, freq, cents, bus, wave));
  });
  v.mix = real;
}

// ---------- 808 ----------

const lastSub = new WeakMap();
function grave(v) {
  const { ctx, s, freq, time, vel, mix, dest } = v;
  const prev = lastSub.get(dest);
  const slide = s.glide > 1 && prev && time >= prev.time && time - prev.end < 0.06 && prev.freq !== freq;
  const body = ctx.createGain();
  body.connect(mix);
  const oscs = [[1, 'sine', 1], [2, 'sine', s.grit * 0.45], [3, 'triangle', s.grit * 0.28]].filter(([, , g]) => g > 0.01).map(([ratio, type, level]) => {
    const g = ctx.createGain();
    g.gain.value = level;
    g.connect(body);
    const o = oscillator(v, freq * ratio, 0, g, type);
    if (slide) {
      o.frequency.setValueAtTime(prev.freq * ratio, time);
      o.frequency.exponentialRampToValueAtTime(freq * ratio, time + s.glide / 1000);
    } else if (s.punch > 0.01) {
      o.frequency.setValueAtTime(freq * ratio * (1 + s.punch * 3.2), time);
      o.frequency.exponentialRampToValueAtTime(freq * ratio, time + s.punchTime);
    }
    return o;
  });
  const state = { freq, time, end: Infinity };
  lastSub.set(dest, state);
  v.onRelease = (end) => { state.end = end; };
  if (!slide && s.punch > 0.05) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(s.punch * vel * 0.5, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.012);
    g.connect(mix);
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(2400, time);
    o.frequency.exponentialRampToValueAtTime(300, time + 0.01);
    o.connect(g);
    o.start(time);
    o.stop(time + 0.02);
  }
  return oscs;
}

// ---------- FM ----------

function operatorPair(v, ratio, index, decay, hold, level, reach = null) {
  const { ctx, freq, time, mix } = v;
  const out = ctx.createGain();
  out.gain.value = level;
  out.connect(mix);
  const carrier = oscillator(v, freq, v.s.detune * 0.2, out, 'sine');
  const depth = ctx.createGain();
  const swing = index * freq * ratio * 7;
  depth.gain.setValueAtTime(swing, time);
  depth.gain.setTargetAtTime(swing * hold, time, decay / 3);
  (reach ? depth.connect(reach) : depth).connect(carrier.frequency);
  oscillator(v, freq * ratio, -v.s.detune * 0.2, depth, 'sine');
}
function prisma(v) {
  const { s, vel } = v;
  const force = 0.35 + 0.65 * vel; // harder notes are brighter
  // Very high notes get less modulation, which keeps them clean instead of harsh.
  const tame = clamp(1.4 - v.freq / 2400, 0.25, 1);
  // While automation moves the index, a gain of its own carries it: the envelope stays as it was.
  const reach = s.moving?.includes('index') ? v.ctx.createGain() : null;
  if (reach) {
    reach.gain.value = s.index;
    v.moves.index = (x, at, glide) => reach.gain.setTargetAtTime(x, at, glide);
  }
  operatorPair(v, s.ratio, (reach ? 1 : s.index) * force * tame, s.indexDecay, s.indexHold, 1 - s.mix2 * 0.5, reach);
  if (s.mix2 > 0.01) operatorPair(v, s.ratio2, s.mix2 * 0.4 * force * tame, 0.12, 0, s.mix2 * 0.6);
}

// ---------- struck bars and bells (modal synthesis) ----------

/** [frequency ratio, level, seconds to fade] of each mode at 440 Hz. */
const MODES = {
  marimba: [[1, 1, 0.9], [3.93, 0.32, 0.22], [9.4, 0.12, 0.07]],
  vibrafono: [[1, 1, 3.6], [3.99, 0.28, 1.3], [10.1, 0.1, 0.35]],
  kalimba: [[1, 1, 1.4], [2.01, 0.12, 0.5], [5.42, 0.24, 0.25], [12.2, 0.12, 0.08]],
  pailas: [[1, 1, 1.5], [2.003, 0.75, 1.1], [2.99, 0.3, 0.7], [4.02, 0.24, 0.5], [5.36, 0.1, 0.25]],
  vidrio: [[1, 1, 2.6], [2.76, 0.42, 1.5], [5.4, 0.26, 0.8], [8.93, 0.13, 0.4]],
  campana: [[0.5, 0.4, 5], [1, 1, 4], [1.19, 0.45, 3.2], [1.5, 0.3, 2.6], [2, 0.6, 2.4], [2.66, 0.32, 1.5], [3.01, 0.24, 1.2], [4.1, 0.16, 0.7]],
  balafon: [[1, 1, 0.6], [2.72, 0.4, 0.28], [4.9, 0.22, 0.14], [7.6, 0.14, 0.06]],
};
const struck = new Map();
/** One struck note rendered to a buffer: decaying sines plus the tap of the mallet. */
export function modalBuffer(ctx, material, midi, hardness, ring) {
  const sr = ctx.sampleRate;
  const hard = Math.round(hardness * 10) / 10;
  const key = `${sr}:${material}:${midi}:${hard}:${ring.toFixed(1)}`;
  let buffer = struck.get(key);
  if (buffer) return buffer;
  const f0 = midiToHz(midi);
  const scale = ring * clamp((440 / f0) ** 0.45, 0.35, 2.2);
  const modes = MODES[material];
  const length = Math.ceil(sr * Math.min(6, Math.max(...modes.map((m) => m[2])) * scale + 0.05));
  const y = new Float32Array(length);
  for (const [ratio, level, t60] of modes) {
    const f = f0 * ratio;
    if (f > sr * 0.42) continue;
    const amp = level * (ratio > 1 ? (0.25 + 1.5 * hard) * Math.min(1, (3500 + 9000 * hard) / f) : 1);
    // Two-term recurrence: a decaying sine without calling Math.sin per sample.
    const r = 10 ** (-3 / (t60 * scale * sr));
    const w = (2 * Math.PI * f) / sr;
    const a1 = 2 * r * Math.cos(w);
    const a2 = -r * r;
    let y1 = 0;
    let y2 = -amp * Math.sin(w) / r;
    for (let i = 0; i < length; i++) {
      const x = a1 * y1 + a2 * y2;
      y2 = y1;
      y1 = x;
      y[i] += x;
    }
  }
  const random = rngFrom(midi * 31 + 7);
  const tap = Math.floor(sr * 0.012);
  let lp = 0;
  for (let i = 0; i < tap; i++) {
    lp += (0.1 + 0.7 * hard) * (random() * 2 - 1 - lp);
    y[i] += lp * hard * 0.5 * (1 - i / tap) ** 2;
  }
  let peak = 0;
  for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(y[i]));
  const fade = Math.min(length, Math.floor(sr * 0.03));
  for (let i = 0; i < length; i++) y[i] *= (0.9 / peak) * Math.min(1, (length - i) / fade);
  buffer = ctx.createBuffer(1, length, sr);
  buffer.copyToChannel(y, 0);
  if (struck.size > 300) struck.clear();
  struck.set(key, buffer);
  return buffer;
}
function madera(v) {
  const { ctx, s, midi, time, mix } = v;
  const src = ctx.createBufferSource();
  src.buffer = modalBuffer(ctx, s.material, midi + 12 * s.octave, clamp(s.hardness * (0.6 + 0.5 * v.vel), 0, 1), s.ring);
  let out = mix;
  if (s.tremRate > 0.1) {
    // The turning fans of a vibraphone.
    const g = ctx.createGain();
    g.gain.value = 0.78;
    const depth = ctx.createGain();
    depth.gain.value = 0.22;
    oscillator({ ...v, track: v.extra }, s.tremRate, 0, depth, 'sine');
    depth.connect(g.gain);
    g.connect(mix);
    out = g;
  }
  const pan = ctx.createStereoPanner();
  pan.pan.value = clamp((midi - 66) / 26, -1, 1, 0) * s.width;
  src.connect(pan).connect(out);
  src.start(time);
  v.track(src);
}

// ---------- harmonic clouds ----------

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = (2 * Math.PI) / size;
    const cos = new Float64Array(half);
    const sin = new Float64Array(half);
    for (let k = 0; k < half; k++) { cos[k] = Math.cos(step * k); sin[k] = Math.sin(step * k); }
    for (let i = 0; i < n; i += size) {
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const x = re[b] * cos[k] - im[b] * sin[k];
        const z = re[b] * sin[k] + im[b] * cos[k];
        re[b] = re[a] - x;
        im[b] = im[a] - z;
        re[a] += x;
        im[a] += z;
      }
    }
  }
}

const formant = (f, list) => list.reduce((sum, [c, w, a]) => sum + a * Math.exp(-(((f - c) / w) ** 2)), 0);
const CLOUD = {
  coro: (h, f) => (0.12 + formant(f, [[620, 170, 1], [1050, 200, 0.7], [2600, 380, 0.35], [3300, 420, 0.2]])) / h ** 0.55,
  cuerdas: (h, f) => (1 / h ** 1.05) * (0.7 + formant(f, [[480, 220, 0.6], [1400, 500, 0.7], [2900, 700, 0.6]])),
  cristal: (h) => ({ 1: 1, 2: 0.5, 4: 0.5, 6: 0.22, 8: 0.35, 12: 0.18, 16: 0.2 })[h] ?? 0.01,
  abismo: (h) => 1 / h ** 1.9 + ({ 3: 0.12, 5: 0.08, 7: 0.07, 11: 0.05 }[h] ?? 0),
  aire: (h, f) => (h === 1 ? 0.8 : 0.35 / h ** 0.7) * (0.5 + formant(f, [[3500, 1600, 0.9]])),
};
const clouds = new Map();
const CLOUD_SIZE = 131072; // 2.7 s at 48 kHz; the loop is seamless by construction
/**
 * A cloud is a spectrum with every harmonic smeared and given random phases. Its inverse transform
 * is a perfect loop, and its real and imaginary parts are two independent channels: free stereo.
 */
export function cloudBuffer(ctx, cloud, midi, blur, color) {
  const sr = ctx.sampleRate;
  const key = `${sr}:${cloud}:${midi}:${blur.toFixed(2)}:${color.toFixed(2)}`;
  let buffer = clouds.get(key);
  if (buffer) return buffer;
  const f0 = midiToHz(midi);
  const re = new Float64Array(CLOUD_SIZE);
  const im = new Float64Array(CLOUD_SIZE);
  const random = rngFrom(midi * 131 + cloud.length * 977);
  const cents = 6 + blur * 90;
  const tilt = 0.9 - color * 1.3;
  for (let h = 1; h <= 60; h++) {
    const f = f0 * h;
    if (f > Math.min(15000, sr * 0.42)) break;
    const amp = CLOUD[cloud](h, f) * h ** -tilt;
    const width = Math.max(1.5, ((2 ** (cents / 1200) - 1) * f * h ** (cloud === 'aire' ? 0.35 : 0.1) * CLOUD_SIZE) / sr);
    const center = (f * CLOUD_SIZE) / sr;
    for (let k = Math.max(1, Math.floor(center - width * 3)); k <= center + width * 3; k++) {
      const a = (amp / Math.sqrt(width)) * Math.exp(-(((k - center) / width) ** 2));
      const phase = random() * 2 * Math.PI;
      re[k] += a * Math.cos(phase);
      im[k] += a * Math.sin(phase);
    }
  }
  fft(re, im);
  let power = 0;
  for (let i = 0; i < CLOUD_SIZE; i++) power += re[i] * re[i] + im[i] * im[i];
  const gain = 0.24 / Math.sqrt(power / CLOUD_SIZE / 2);
  buffer = ctx.createBuffer(2, CLOUD_SIZE, sr);
  [re, im].forEach((part, c) => {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < CLOUD_SIZE; i++) data[i] = part[i] * gain;
  });
  if (clouds.size >= 48) clouds.delete(clouds.keys().next().value);
  clouds.set(key, buffer);
  return buffer;
}
function niebla(v) {
  const { ctx, s, midi, time, mix } = v;
  const pitch = midi + 12 * s.octave;
  const zone = Math.round(pitch / 3) * 3; // one buffer serves three semitones
  const src = ctx.createBufferSource();
  src.buffer = cloudBuffer(ctx, s.cloud, zone, Math.round(s.blur * 20) / 20, Math.round(s.color * 20) / 20);
  src.loop = true;
  src.playbackRate.value = 2 ** ((pitch - zone) / 12);
  src.connect(mix);
  src.start(time, rand() * src.buffer.duration);
  v.track(src);
}

/** Source builders by engine id. */
export const NOVA_SOURCES = { neon, pliegue, grave, prisma, madera, niebla, operador, grano };
