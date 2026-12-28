// Listens to a take with numbers: tempo, key, loudness, clipping, holes and how it ends.
// It cannot tell whether a song is moving; it can tell which take is fit to work with.
import { measureLoudness } from '../audio/loudness.js';
import { KEY_LETTERS } from '../theory.js';

/** Real-input spectrum by a plain radix-2 transform. */
function spectrum(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    const wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k, q = p + len / 2;
        const xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - xr; im[q] = im[p] - xi;
        re[p] += xr; im[p] += xi;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
}

const RATE = 11025;
function small(channels, sampleRate) {
  const step = sampleRate / RATE;
  const out = new Float32Array(Math.floor(channels[0].length / step));
  for (let i = 0; i < out.length; i++) {
    const from = Math.floor(i * step), to = Math.max(from + 1, Math.floor((i + 1) * step));
    let s = 0;
    for (const c of channels) for (let j = from; j < to; j++) s += c[j];
    out[i] = s / ((to - from) * channels.length);
  }
  return out;
}

const SIZE = 1024;
const HOP = 128; // 11.6 ms
/** Onset strength over time and the twelve pitch classes of the whole piece. */
function read(x) {
  const frames = Math.max(0, Math.floor((x.length - SIZE) / HOP));
  const flux = new Float32Array(frames);
  const win = Float32Array.from({ length: SIZE }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE));
  let last = new Float32Array(SIZE / 2);
  for (let f = 0; f < frames; f++) {
    const re = new Float32Array(SIZE), im = new Float32Array(SIZE);
    for (let i = 0; i < SIZE; i++) re[i] = x[f * HOP + i] * win[i];
    spectrum(re, im);
    const mag = new Float32Array(SIZE / 2);
    let sum = 0;
    for (let k = 1; k < SIZE / 2; k++) {
      mag[k] = Math.log1p(100 * Math.hypot(re[k], im[k]) / SIZE * 8);
      sum += Math.max(0, mag[k] - last[k]) * (k < 12 ? 1.6 : 1); // the low end carries the pulse
    }
    flux[f] = sum;
    last = mag;
  }
  const chroma = new Float64Array(12);
  const big = 8192;
  const w2 = Float32Array.from({ length: big }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / big));
  for (let at = 0; at + big <= x.length; at += Math.max(big, Math.floor(x.length / 120))) {
    const re = new Float32Array(big), im = new Float32Array(big);
    for (let i = 0; i < big; i++) re[i] = x[at + i] * w2[i];
    spectrum(re, im);
    const local = new Float64Array(12);
    for (let k = 2; k < big / 2 - 1; k++) {
      const hz = (k * RATE) / big;
      if (hz < 65 || hz > 2100) continue;
      const m = Math.hypot(re[k], im[k]);
      if (m < Math.hypot(re[k - 1], im[k - 1]) || m < Math.hypot(re[k + 1], im[k + 1])) continue; // peaks only: drums are flat
      const midi = 69 + 12 * Math.log2(hz / 440);
      local[((Math.round(midi) % 12) + 12) % 12] += Math.sqrt(m) * (1 - Math.abs(midi - Math.round(midi)));
    }
    const top = Math.max(...local) || 1;
    for (let i = 0; i < 12; i++) chroma[i] += local[i] / top;
  }
  return { flux, chroma };
}

/** Tempo and the time of the first beat. `hint` is the tempo that was asked for: half and double are read as the same pulse. */
export function findTempo(flux, hint = null) {
  const per = RATE / HOP;
  if (flux.length < per * 4) return null;
  const mean = flux.reduce((s, v) => s + v, 0) / flux.length;
  // Take the slow swell out, keep the hits.
  const e = new Float32Array(flux.length);
  const reach = Math.round(per * 0.4);
  let run = 0;
  for (let i = 0; i < flux.length; i++) {
    run += flux[i] - (i >= reach ? flux[i - reach] : 0);
    e[i] = Math.max(0, flux[i] - run / Math.min(i + 1, reach));
  }
  const energy = e.reduce((s, v) => s + v * v, 0);
  if (energy < 1e-6 || mean < 1e-6) return null;
  const at = (lag) => {
    // Many beats at once: the decimals of the tempo come from the far repeats.
    let s = 0, n = 0;
    for (const m of [1, 2, 4, 8]) {
      const l = lag * m, i0 = Math.floor(l), t = l - i0;
      if (i0 + 1 >= e.length * 0.7) break;
      let c = 0;
      for (let i = 0; i + i0 + 1 < e.length; i++) c += e[i] * (e[i + i0] * (1 - t) + e[i + i0 + 1] * t);
      s += c / (e.length - i0) * e.length;
      n++;
    }
    return s / n / energy;
  };
  let best = { bpm: 0, value: -1 };
  const try_ = (bpm) => {
    const prior = hint ? Math.max(...[1, 2, 0.5].map((k) => Math.exp(-(((Math.log2(bpm / (hint * k))) / 0.35) ** 2)) * (k === 1 ? 1 : 0.85))) : Math.exp(-((Math.log2(bpm / 115) / 1.1) ** 2));
    const value = at((60 / bpm) * per) * (0.45 + 0.55 * prior);
    if (value > best.value) best = { bpm, value };
  };
  for (let bpm = 55; bpm <= 210; bpm += 1) try_(bpm);
  const rough = best.bpm;
  for (let bpm = rough - 1.5; bpm <= rough + 1.5; bpm += 0.05) try_(bpm);
  let { bpm } = best;
  if (hint) for (const k of [2, 0.5]) if (Math.abs(bpm * k - hint) < Math.abs(bpm - hint)) bpm *= k;
  const beat = (60 / bpm) * per; // a hit shows when it enters the end of the window, hence the .88 below
  let phase = 0, top = -1;
  for (let p = 0; p < beat; p++) {
    let s = 0;
    for (let t = p; t < e.length; t += beat) s += e[Math.round(t)] ?? 0;
    if (s > top) { top = s; phase = p; }
  }
  return { bpm: Math.round(bpm * 10) / 10, first: ((phase * HOP + SIZE * 0.88) / RATE) % (60 / bpm), steady: Math.max(0, Math.min(1, best.value * 1.6)) };
}

const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
function likeness(a, b) {
  const ma = a.reduce((s, v) => s + v, 0) / 12, mb = b.reduce((s, v) => s + v, 0) / 12;
  let n = 0, da = 0, db = 0;
  for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
  return da && db ? n / Math.sqrt(da * db) : 0;
}
/** All 24 keys against the published listening profiles (Krumhansl and Kessler, 1982), best first. */
export function findKeys(chroma) {
  const out = [];
  for (let key = 0; key < 12; key++) for (const minor of [false, true]) {
    const profile = (minor ? MINOR : MAJOR).map((_, i, all) => all[(i - key + 12) % 12]);
    out.push({ key, minor, fit: likeness([...chroma], profile) });
  }
  return out.sort((a, b) => b.fit - a.fit);
}
/** Below this distance between the first two keys, neither is worth naming: clear takes measured from .02 to .31. */
export const KEY_TIE = 0.015;

/** «A minor», as an order writes it, back to { key, minor }. */
export function readKey(keyscale) {
  const [letter, mode] = String(keyscale).split(' ');
  const key = KEY_LETTERS.indexOf(letter);
  return key < 0 ? null : { key, minor: mode === 'minor' };
}

/** 1 the same key, .85 its relative (same notes), .5 a fifth away, 0 otherwise. */
export function keyMatch(a, b) {
  if (!a || !b) return null;
  if (a.key === b.key && a.minor === b.minor) return 1;
  const home = (k) => (k.minor ? (k.key + 3) % 12 : k.key);
  const d = (home(a) - home(b) + 12) % 12;
  return d === 0 ? 0.85 : d === 5 || d === 7 ? 0.5 : 0;
}

/** How well the heard keys, best first, suit the one that was asked for. */
export function keyPart(keys, wanted) {
  // Two keys that tie say that no key was heard, not that it is the wrong one.
  if (keys[0].fit - keys[1].fit < KEY_TIE) return Math.max(0.5, keyMatch(keys[0], wanted), 0.9 * keyMatch(keys[1], wanted));
  // The runner-up counts too: neighbouring keys share almost every note.
  return Math.max(keyMatch(keys[0], wanted), 0.9 * keyMatch(keys[1], wanted));
}

/**
 * @param {Float32Array[]} channels
 * @param {{ bpm?: number, key?: number, minor?: boolean, seconds?: number, sung?: boolean, drums?: boolean }} asked
 */
export function measureTake(channels, sampleRate, asked = {}) {
  const seconds = channels[0].length / sampleRate;
  const loud = measureLoudness(channels, sampleRate);
  // Runs of three or more samples stuck at the top: the shape of a clipped wave, whatever its level.
  let peak = 0;
  for (const c of channels) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > peak) peak = v; }
  let clipped = 0;
  for (const c of channels) for (let i = 1, run = 1; i < c.length; i++) {
    run = Math.abs(c[i]) > peak * 0.995 && Math.abs(c[i] - c[i - 1]) < peak * 1e-3 ? run + 1 : 1;
    if (run === 3) clipped++;
  }
  // Level every 50 ms, for the holes and the ending.
  const block = Math.round(sampleRate / 20);
  const level = [];
  for (let at = 0; at + block <= channels[0].length; at += block) {
    let s = 0;
    for (const c of channels) for (let i = at; i < at + block; i++) s += c[i] * c[i];
    level.push(Math.sqrt(s / (block * channels.length)));
  }
  const top = Math.max(1e-9, ...level);
  const quiet = top * 0.006;
  const start = level.findIndex((v) => v > quiet);
  const stop = level.findLastIndex((v) => v > quiet);
  const holes = []; // a breath in the last three seconds is how a song ends, not a hole
  for (let i = Math.max(0, start), from = -1; i <= stop; i++) {
    if (level[i] <= quiet) { if (from < 0) from = i; } else if (from >= 0) { if (i - from >= 24 && from < level.length - 60) holes.push({ at: from / 20, seconds: (i - from) / 20 }); from = -1; }
  }
  const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
  const body = mean(level.slice(Math.max(0, stop - 80), Math.max(1, stop - 10)));
  const cut = stop >= level.length - 2 && mean(level.slice(-3)) > body * 0.45; // still at full strength on the last instant
  const x = small(channels, sampleRate);
  const { flux, chroma } = read(x);
  const tempo = findTempo(flux, asked.bpm ?? null);
  const keys = findKeys(chroma);
  const wantedKey = asked.key === undefined ? null : { key: asked.key, minor: Boolean(asked.minor) };
  const drift = tempo && asked.bpm ? Math.abs(tempo.bpm - asked.bpm) / asked.bpm : null;
  const parts = {
    tempo: drift === null ? 0.7 : Math.max(0, 1 - Math.max(0, drift - 0.004) * 16) * (0.6 + 0.4 * tempo.steady),
    key: wantedKey ? keyPart(keys, wantedKey) : 0.7,
    loudness: Math.max(0, 1 - Math.max(0, Math.abs(loud.lufs + 13) - 4) / 10),
    clean: Math.max(0, 1 - (clipped / seconds) / 6),
    whole: Math.max(0, 1 - holes.length * 0.35 - Math.max(0, start / 20 - 1.5) * 0.2 - (asked.seconds ? Math.min(0.6, Math.abs(seconds - asked.seconds) / asked.seconds) : 0)),
    ending: cut ? 0.2 : 1,
  };
  const weight = { tempo: 0.26, key: 0.22, loudness: 0.1, clean: 0.16, whole: 0.14, ending: 0.12 };
  const score = Math.round(100 * Object.entries(weight).reduce((s, [k, w]) => s + w * (Number.isFinite(parts[k]) ? parts[k] : 0), 0));
  return {
    score, parts, seconds, lufs: Number.isFinite(loud.lufs) ? loud.lufs : -70, peakDb: loud.peakDb, clipped, holes, cut,
    bpm: tempo?.bpm ?? null, firstBeat: tempo?.first ?? 0, steady: tempo?.steady ?? 0,
    key: { key: keys[0].key, minor: keys[0].minor, name: `${KEY_LETTERS[keys[0].key]}${keys[0].minor ? 'm' : ''}`, sure: Math.max(0, keys[0].fit - keys[1].fit) },
    shape: outline(level, 160),
  };
}
/** The level in a few steps, to draw the take without loading it. */
function outline(level, points) {
  const top = Math.max(1e-9, ...level);
  const n = Math.min(points, level.length);
  return Array.from({ length: n }, (_, i) => {
    const from = Math.floor((i * level.length) / n), to = Math.max(from + 1, Math.floor(((i + 1) * level.length) / n));
    return Math.round((Math.max(...level.slice(from, to)) / top) * 100) / 100;
  });
}
export const TAKE_PARTS = { tempo: 'Tempo', key: 'Tono', loudness: 'Volumen', clean: 'Sin saturar', whole: 'Entera', ending: 'Final', words: 'Letra' };

/** Gains that make several takes sound equally loud, never raising one above its own peak. */
export function evenGains(takes) {
  const target = Math.min(-16, ...takes.map((t) => t.lufs - t.peakDb - 1));
  return takes.map((t) => 10 ** ((target - t.lufs) / 20));
}
