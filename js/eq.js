// Math of the equalizer and the compressor: the curves on screen come from the same formulas the
// audio nodes use, so what is drawn is what sounds. Pure functions, tested without a browser.
import { clamp } from './util.js';

/** A cut dragged to its end of the range is switched off. */
export const LOW_CUT_OFF = 20;
export const HIGH_CUT_OFF = 20000;
export const lowCutOn = (v) => v.lowCut > LOW_CUT_OFF + 0.5;
export const highCutOn = (v) => v.highCut < HIGH_CUT_OFF - 50;
/** Two cascaded filters make a 24 dB/octave Butterworth cut (Web Audio takes this Q in decibels). */
export const CUT_Q = [-5.3329, 2.3226];

/**
 * Bands of the drawn equalizer. `gain` lives in the mixer object of a track and `freq`/`q` in its
 * effects; on the master both are the same object.
 */
export const BANDS = [
  { id: 'lowCut', name: 'Corte de graves', type: 'highpass', freq: 'lowCut' },
  { id: 'low', name: 'Graves', type: 'lowshelf', freq: 'lowFreq', gain: 'low' },
  { id: 'bell', name: 'Medios graves', type: 'peaking', freq: 'bellFreq', gain: 'bell', q: 'bellQ' },
  { id: 'mid', name: 'Medios', type: 'peaking', freq: 'midFreq', gain: 'mid', q: 'midQ' },
  { id: 'high', name: 'Agudos', type: 'highshelf', freq: 'highFreq', gain: 'high' },
  { id: 'highCut', name: 'Corte de agudos', type: 'lowpass', freq: 'highCut' },
];

/** Biquad coefficients as the Web Audio specification defines them: [b0, b1, b2, a0, a1, a2]. */
function coefficients(type, freq, q, gain, sampleRate) {
  const w = (2 * Math.PI * Math.min(freq, sampleRate / 2)) / sampleRate;
  const cos = Math.cos(w);
  const sin = Math.sin(w);
  const A = 10 ** (gain / 40);
  if (type === 'highpass' || type === 'lowpass') {
    const alpha = sin / (2 * 10 ** (q / 20));
    const k = type === 'highpass' ? 1 + cos : 1 - cos;
    return [k / 2, type === 'highpass' ? -k : k, k / 2, 1 + alpha, -2 * cos, 1 - alpha];
  }
  if (type === 'peaking') {
    const alpha = sin / (2 * q);
    return [1 + alpha * A, -2 * cos, 1 - alpha * A, 1 + alpha / A, -2 * cos, 1 - alpha / A];
  }
  const s = 2 * (sin / Math.SQRT2) * Math.sqrt(A);
  const low = type === 'lowshelf' ? 1 : -1;
  return [
    A * (A + 1 - low * (A - 1) * cos + s), low * 2 * A * (A - 1 - low * (A + 1) * cos), A * (A + 1 - low * (A - 1) * cos - s),
    A + 1 + low * (A - 1) * cos + s, -low * 2 * (A - 1 + low * (A + 1) * cos), A + 1 + low * (A - 1) * cos - s,
  ];
}

function magnitudeDb([b0, b1, b2, a0, a1, a2], freq, sampleRate) {
  const w = (2 * Math.PI * freq) / sampleRate;
  const c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
  const num = (b0 + b1 * c1 + b2 * c2) ** 2 + (b1 * s1 + b2 * s2) ** 2;
  const den = (a0 + a1 * c1 + a2 * c2) ** 2 + (a1 * s1 + a2 * s2) ** 2;
  return 10 * Math.log10(Math.max(1e-12, num / den));
}

/** Filters that sound for a flat set of values { lowCut, low, lowFreq, … }. */
function stages(v) {
  const list = [];
  if (lowCutOn(v)) for (const q of CUT_Q) list.push(['highpass', v.lowCut, q, 0]);
  if (v.low) list.push(['lowshelf', v.lowFreq, 0, v.low]);
  if (v.bell) list.push(['peaking', v.bellFreq, v.bellQ, v.bell]);
  if (v.mid) list.push(['peaking', v.midFreq, v.midQ, v.mid]);
  if (v.high) list.push(['highshelf', v.highFreq, 0, v.high]);
  if (highCutOn(v)) for (const q of CUT_Q) list.push(['lowpass', v.highCut, q, 0]);
  return list;
}

/** Gain in dB of the whole equalizer at each frequency. */
export function eqResponse(values, freqs, sampleRate = 48000) {
  const list = stages(values).map((s) => coefficients(...s, sampleRate));
  return freqs.map((f) => list.reduce((sum, c) => sum + magnitudeDb(c, Math.min(f, sampleRate / 2 - 1), sampleRate), 0));
}
export const eqActive = (values) => stages(values).length > 0;

/** Everything the equalizer needs in one flat object, for a track, a group or the master. */
export const eqValues = (x) => ({ ...x.fx, low: x.mixer.low, mid: x.mixer.mid, high: x.mixer.high });

// ---------- compressor ----------

const lin = (db) => 10 ** (db / 20);
const dB = (x) => 20 * Math.log10(x);

/**
 * Static curve of the browser's compressor: straight below the threshold, an exponential knee and
 * then the ratio. The knee constant is searched exactly like the browser does, because its hidden
 * make-up gain depends on it.
 */
export function compCurve({ threshold, ratio, knee }) {
  const t = lin(threshold);
  const kneeAt = (x, k) => (x < t ? x : t + (1 - Math.exp(-k * (x - t))) / k);
  const slopeAt = (x, k) => (x < t ? 1 : (dB(kneeAt(x * 1.001, k)) - dB(kneeAt(x, k))) / (dB(x * 1.001) - dB(x)));
  const end = threshold + knee;
  let lo = 0.1;
  let hi = 10000;
  let k = 5;
  for (let i = 0; i < 15; i++) {
    if (slopeAt(lin(end), k) < 1 / ratio) hi = k;
    else lo = k;
    k = Math.sqrt(lo * hi);
  }
  const endOut = dB(kneeAt(lin(end), k));
  return (inputDb) => (inputDb < end ? dB(kneeAt(lin(inputDb), k)) : endOut + (inputDb - end) / ratio);
}

/** Gain in dB that the browser adds on its own after compressing. */
export function autoMakeup(settings) {
  return -0.6 * compCurve(settings)(0);
}

/** Settings of the full compressor that sound close to the single knob, to start editing from there. */
export function fullFromQuick(comp) {
  const threshold = -comp * 30;
  const ratio = 1 + comp * 7;
  const makeup = 0.25 * -0.6 * threshold * (1 - 1 / ratio);
  return comp < 0.01 ? {} : { compThreshold: threshold, compRatio: ratio, compAttack: 0.005, compRelease: 0.15, compKnee: 30, compMakeup: clamp(makeup, 0, 24) };
}
