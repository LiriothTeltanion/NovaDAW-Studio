// Sources of the second engine that are not oscillators: strings, struck bars and the singing voice.
// Strings and bars are worked out as buffers with several takes of every note, so that no two plucks or
// strokes are the same and the force of the hand changes the tone and not only the level.
import { rand, rngFrom } from '../rand.js';
import { clamp, midiToHz } from '../util.js';
import { FORMANTS, syllableSound } from './vowels.js';
import { MODES } from './modes.js';

const TAKES = 5;

/** Least recently made buffers leave first. */
function keep(cache, key, most, make) {
  let entry = cache.get(key);
  if (entry) return entry;
  entry = make();
  if (cache.size >= most) cache.delete(cache.keys().next().value);
  cache.set(key, entry);
  return entry;
}
/** Same loudness for every note: the start of the sound is what is heard as its level. */
function even(y, sr, target, peakMost = 2) {
  const n = Math.min(y.length, Math.round(sr * 0.25));
  let power = 0;
  let peak = 1e-9;
  for (let i = 0; i < n; i++) { power += y[i] * y[i]; peak = Math.max(peak, Math.abs(y[i])); }
  const g = Math.min(target / Math.sqrt(power / n + 1e-12), peakMost / peak);
  for (let i = 0; i < y.length; i++) y[i] *= g;
  const fade = Math.min(y.length, Math.round(sr * 0.03));
  for (let i = 0; i < fade; i++) y[y.length - 1 - i] *= i / fade;
}
function toBuffer(ctx, y) {
  const buffer = ctx.createBuffer(1, y.length, ctx.sampleRate);
  buffer.copyToChannel(y, 0);
  return buffer;
}
/** Resonance added on top of a signal, in place. */
function ring(y, sr, freq, q, amount) {
  const w = (2 * Math.PI * freq) / sr;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const a1 = (-2 * Math.cos(w)) / a0;
  const a2 = (1 - alpha) / a0;
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  for (let i = 0; i < y.length; i++) {
    const x = y[i];
    const z = b0 * (x - x2) - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = z;
    y[i] = x + z * amount;
  }
}

// ---------- strings ----------

const plucked = new Map();
/** Air and top of a guitar box, and the pickup of an electric one. */
const BODIES = { pluck: [[98, 5, 1.6], [196, 5, 1.3], [410, 3, 0.7], [2700, 1.2, 0.5]], guitar: [[720, 0.8, 0.5], [2600, 1.1, 0.9]] };
/**
 * One pluck: noise shaped by the finger or the pick goes round a loop that loses treble at every turn. The
 * string swings in two directions, one of which dies sooner: a quick start and a long, thin tail.
 */
export function stringBuffer(ctx, { kind, freq, bright, force, seconds, body, take }) {
  const sr = ctx.sampleRate;
  const key = [sr, kind, freq.toFixed(2), bright.toFixed(2), force.toFixed(1), seconds.toFixed(2), body.toFixed(1), take].join();
  return keep(plucked, key, 420, () => {
    const loss = 0.5 - 0.32 * bright; // weight of the older sample in the loop filter
    const N = Math.max(2, Math.floor(sr / freq - loss));
    const length = Math.ceil(sr * Math.min(5, seconds + 0.25));
    const random = rngFrom(Math.round(freq * 100) + take * 7919);
    const pluck = new Float32Array(N);
    const a = clamp(0.06 + 0.75 * bright * (0.35 + 0.75 * force), 0.05, 1);
    let lp = 0;
    let lp2 = 0;
    for (let i = 0; i < N; i++) {
      lp += a * (random() * 2 - 1 - lp);
      lp2 += Math.min(1, a * 1.6) * (lp - lp2);
      pluck[i] = lp2;
    }
    // The hand never lands on the same spot of the string.
    const spot = Math.max(1, Math.round(N * (0.11 + 0.05 * random() + (kind === 'guitar' ? 0 : 0.06))));
    for (let i = N - 1; i >= spot; i--) pluck[i] -= 0.75 * pluck[i - spot];
    let mean = 0;
    for (const x of pluck) mean += x / N;
    const y = new Float32Array(length);
    for (const [share, t60] of [[0.62, seconds], [0.38, seconds * 0.28]]) {
      const loop = new Float32Array(N + 1);
      for (let i = 0; i < N; i++) loop[i + 1] = pluck[i] - mean;
      const rho = 10 ** (-3 / (t60 * freq));
      let at = 0;
      // The ring holds the last N + 1 samples: loop[at] is the oldest.
      for (let i = 0; i < length; i++) {
        const older = loop[at];
        const next = at === N ? 0 : at + 1;
        const x = i < N ? loop[next] : rho * ((1 - loss) * loop[next] + loss * older);
        loop[at] = x;
        at = next;
        y[i] += share * x;
      }
    }
    const nail = Math.round(sr * 0.004);
    for (let i = 0; i < nail; i++) y[i] += (random() * 2 - 1) * 0.1 * force * bright * (1 - i / nail) ** 2;
    if (body > 0.01) for (const [f, q, amount] of BODIES[kind]) ring(y, sr, f, q, amount * body * 2);
    even(y, sr, 0.24);
    return { buffer: toBuffer(ctx, y), rate: (freq * (N + loss)) / sr };
  });
}
/** «Cuerda» and «Válvula»: soft notes of the electric one are played with the palm on the strings. */
export function strings(v) {
  const { ctx, s, craft: c, midi, time, vel, mix } = v;
  const guitar = s.engine === 'guitar';
  const muted = guitar && vel < 0.7;
  const bright = clamp(Math.log(s.cutoff / 80) / Math.log(14000 / 80), 0, 1, 0.5) * (muted ? 0.6 : 1);
  const seconds = muted ? 0.16 + s.decay * 0.12 : (guitar ? 2.4 : 0.6) + s.decay * 2.2;
  const take = Math.floor(rand() * TAKES) + (v.copy ?? 0) * TAKES + (guitar ? Math.round(s.detune) * 40 : 0);
  const force = Math.round((muted ? vel + 0.3 : vel) * 5) / 5;
  const { buffer, rate } = stringBuffer(ctx, { kind: s.engine, freq: v.freq, bright: Math.round(bright * 20) / 20, force, seconds, body: Math.round(c.body * 10) / 10, take });
  // Lower strings sound a few milliseconds earlier, like a down-stroke; doubled ones never fall together.
  const at = time + (guitar ? 0 : clamp((84 - midi) * 0.0009, 0, 0.035, 0)) + (v.copy ? rand() * 0.012 : 0);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate * 2 ** ((guitar ? s.detune * 0.35 : 0) / 1200);
  const pan = ctx.createStereoPanner();
  pan.pan.value = guitar ? 0 : clamp((midi - 60) / 30, -1, 1, 0) * s.width;
  src.connect(pan).connect(mix);
  src.start(at);
  v.track(src);
  v.level = (guitar ? 3.4 : 4.2) * (muted ? 1.15 : 1);
  if (muted) v.release = 0.05;
}

// ---------- struck bars ----------

const struck = new Map();
export function barBuffer(ctx, { material, midi, hard, seconds, take }) {
  const sr = ctx.sampleRate;
  return keep(struck, [sr, material, midi, hard.toFixed(2), seconds.toFixed(1), take].join(), 320, () => {
    const f0 = midiToHz(midi);
    const random = rngFrom(midi * 31 + take * 101 + 7);
    const scale = seconds * clamp((440 / f0) ** 0.45, 0.35, 2.2);
    const modes = MODES[material];
    const length = Math.ceil(sr * Math.min(6, Math.max(...modes.map((m) => m[2])) * scale + 0.05));
    const y = new Float32Array(length);
    for (const [ratio, level, t60] of modes) {
      const f = f0 * ratio * (ratio > 1 ? 1 + (random() - 0.5) * 0.0016 : 1);
      if (f > sr * 0.42) continue;
      // Where the mallet lands decides how much of each mode it wakes up.
      const place = ratio > 1 ? 1 + (random() * 2 - 1) * 0.38 : 1;
      const amp = level * place * (ratio > 1 ? (0.2 + 1.7 * hard) * Math.min(1, (3000 + 11000 * hard) / f) : 1);
      const r = 10 ** (-3 / (t60 * scale * (0.94 + random() * 0.12) * sr));
      const w = (2 * Math.PI * f) / sr;
      const a1 = 2 * r * Math.cos(w);
      const a2 = -r * r;
      let y1 = 0;
      let y2 = (-amp * Math.sin(w)) / r;
      for (let i = 0; i < length; i++) {
        const x = a1 * y1 + a2 * y2;
        y2 = y1;
        y1 = x;
        y[i] += x;
      }
    }
    const tap = Math.floor(sr * (0.018 - 0.01 * hard));
    let lp = 0;
    for (let i = 0; i < tap; i++) {
      lp += (0.05 + 0.8 * hard) * (random() * 2 - 1 - lp);
      y[i] += lp * (0.12 + hard * 0.55) * (1 - i / tap) ** 2;
    }
    // Felt gives way before the bar speaks: soft strokes start rounder.
    const soft = Math.floor(sr * (0.0035 * (1 - hard)));
    for (let i = 0; i < soft; i++) y[i] *= i / soft;
    even(y, sr, 0.22);
    return toBuffer(ctx, y);
  });
}
export function bars(v) {
  const { ctx, s, midi, time, mix } = v;
  const src = ctx.createBufferSource();
  const hard = Math.round(clamp(s.hardness * (0.35 + 0.8 * v.vel), 0, 1) * 20) / 20;
  src.buffer = barBuffer(ctx, { material: s.material, midi: midi + 12 * s.octave, hard, seconds: s.ring, take: Math.floor(rand() * TAKES) + (v.copy ?? 0) * TAKES });
  let out = mix;
  if (s.tremRate > 0.1) {
    // Turning fans: the level and the place move together, a quarter of a turn apart.
    const g = ctx.createGain();
    g.gain.value = 0.78;
    const p = ctx.createStereoPanner();
    for (const [param, depth, late] of [[g.gain, 0.22, 0], [p.pan, 0.35 * s.width, 0.25 / s.tremRate]]) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = s.tremRate;
      const d = ctx.createGain();
      d.gain.value = depth;
      lfo.connect(d).connect(param);
      lfo.start(time + late);
      v.extra(lfo);
    }
    g.connect(p).connect(mix);
    out = g;
  }
  const pan = ctx.createStereoPanner();
  pan.pan.value = clamp((midi - 66) / 26, -1, 1, 0) * s.width;
  src.connect(pan).connect(out);
  src.start(time + (v.copy ? rand() * 0.014 : 0));
  v.track(src);
  v.level = 1.6;
}

// ---------- the singing voice ----------

/** Fourth and fifth formants, the ring that carries a trained voice over a band. */
const RING = [[3300, 0.22], [3900, 0.1]];
const TURNS = 6;
const pulses = new WeakMap();
/** Pulse of the vocal folds: pressed voices close faster and keep more treble. */
function pulse(ctx, pressed, turn) {
  if (!pulses.has(ctx)) pulses.set(ctx, new Map());
  return keep(pulses.get(ctx), `${pressed}:${turn}`, 60, () => {
    const n = 96;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) {
      const level = k ** -(1.75 - pressed * 0.12);
      const angle = (2 * Math.PI * k * turn) / TURNS;
      real[k] = level * Math.sin(angle);
      imag[k] = level * Math.cos(angle);
    }
    return ctx.createPeriodicWave(real, imag);
  });
}
/** The harmonics of a high note miss the formants and those of a low one always meet some: gain that makes them equally loud. */
function evenThroat(freq, formants, slope) {
  let power = 0;
  for (let k = 1; k * freq < 5000; k++) {
    let re = 0;
    let im = 0;
    for (const [fc, level, width] of formants) {
      const x = (fc / width) * ((k * freq) / fc - fc / (k * freq));
      re += level / (1 + x * x);
      im -= (level * x) / (1 + x * x);
    }
    power += (re * re + im * im) * k ** (-2 * slope);
  }
  return clamp(3.6 / Math.sqrt(power), 0.25, 6);
}
const said = new WeakMap();
export function throat(v) {
  const { ctx, s, freq, time, vel, mix } = v;
  const { vowel, onset } = syllableSound(v.syl, s.vowel);
  const singer = v.copy ?? 0;
  const size = s.formant * (singer ? 1 + (singer % 2 ? 1 : -1) * 0.03 * Math.ceil(singer / 2) : 1);
  const before = said.get(v.dest);
  const joined = v.joined && before;
  if (singer === (v.copies ?? 1) - 1) said.set(v.dest, vowel);

  const o = ctx.createOscillator();
  const tone = Math.round(clamp(s.brightness * 3 + (vel - 0.5) * 2.4, 0, 5));
  o.setPeriodicWave(pulse(ctx, tone, singer ? Math.floor(rand() * TURNS) : 0));
  if (joined && s.glide > 0 && Math.abs(v.joined.freq / freq - 1) > 0.005) {
    o.frequency.setValueAtTime(v.joined.freq, time);
    o.frequency.exponentialRampToValueAtTime(freq, time + s.glide / 1000);
  } else {
    // A free attack arrives from just under the note.
    o.frequency.setValueAtTime(freq * (1 - 0.018 * rand()), time);
    o.frequency.exponentialRampToValueAtTime(freq, time + 0.09);
  }
  o.detune.value = v.luck() * s.drift * (singer ? 2 : 1);
  o.start(time);
  v.track(o);
  if (s.vibDepth > 0.5) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = s.vibRate * (1 + v.luck() * 0.07);
    const depth = ctx.createGain();
    const late = s.vibDelay * (singer ? 0.6 + rand() * 0.8 : 1);
    depth.gain.setValueAtTime(0, time);
    depth.gain.linearRampToValueAtTime(0, time + late);
    depth.gain.linearRampToValueAtTime(s.vibDepth, time + late + 0.3);
    lfo.connect(depth).connect(o.detune);
    lfo.start(time);
    v.extra(lfo);
  }
  const tract = ctx.createGain();
  tract.connect(mix);
  const start = joined ? FORMANTS[before] : null;
  // High notes pull the first formant up with them, as sopranos do: otherwise the note loses its body.
  const place = (x, i) => Math.min(ctx.sampleRate / 2.2, i ? x * size : Math.max(x * size, freq * 1.02));
  const loud = (level, i) => level * (i >= 2 ? 0.35 + s.brightness * 1.3 + (vel - 0.5) * 0.4 : 1) * 6.5;
  const formants = [...FORMANTS[vowel], ...RING].map(([f, level], i) => [place(f, i), loud(level, i), 65 + 28 * i]);
  v.level = evenThroat(freq, formants, 1.75 - 0.12 * tone);
  formants.forEach(([fc, level, width], i) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = fc;
    bp.Q.value = fc / width;
    const old = start?.[i]?.[0] ?? (onset === 'voiced' && !i ? FORMANTS[vowel][0][0] * 0.55 : null);
    if (old) {
      bp.frequency.setValueAtTime(place(old, i), time);
      bp.frequency.exponentialRampToValueAtTime(fc, time + (joined ? 0.09 : 0.06));
    }
    v.shapes.push({ param: bp.detune, scale: 500 });
    const g = ctx.createGain();
    g.gain.value = level;
    o.connect(bp).connect(g).connect(tract);
  });
  if (s.breath > 0.01) {
    const n = v.noise(30, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = FORMANTS[vowel][1][0] * size;
    bp.Q.value = 0.9;
    const g = ctx.createGain();
    // More air at the start of the note, less while it holds.
    g.gain.setValueAtTime(s.breath * 0.7, time);
    g.gain.setTargetAtTime(s.breath * 0.34, time + 0.05, 0.12);
    n.connect(bp).connect(g).connect(tract);
    v.extra(n);
  }
  if ((onset === 'plosive' || onset === 'hiss') && !singer) {
    const seconds = onset === 'hiss' ? 0.09 : 0.02;
    const n = v.noise(seconds + 0.03, false);
    const f = ctx.createBiquadFilter();
    f.type = onset === 'hiss' ? 'highpass' : 'bandpass';
    f.frequency.value = onset === 'hiss' ? 4800 : 2200;
    const g = ctx.createGain();
    const level = s.consonants * 0.32 * s.level * (0.4 + 0.6 * vel) * (onset === 'hiss' ? 0.8 : 1.5);
    g.gain.setValueAtTime(0, time);
    g.gain.linearRampToValueAtTime(level, time + (onset === 'hiss' ? 0.02 : 0.001));
    g.gain.setTargetAtTime(0, time + seconds * 0.5, seconds / 5);
    n.connect(f).connect(g).connect(v.dest);
    v.late = onset === 'hiss' ? 0.055 : 0.022;
  }
}
