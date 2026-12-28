// Synthesized instruments: drum voices and a two-oscillator subtractive synth with sub,
// noise, drive and a per-voice LFO. Every function takes the context and destination,
// so the same code drives live playback and offline rendering.
import { horizonte } from './horizonte.js';
import { layers, playerOf, touch } from './drum-life.js';
import { playRecordedDrum, startLibrary } from './library-voice.js';
import { startPlugin } from '../vst/live.js';
import { rand, rngFrom } from '../rand.js';
import { clamp, midiToHz } from '../util.js';
import { isCrafted } from '../craft.js';
import { startCrafted } from './craft-voice.js';
import { NOVA_SOURCES } from './nova-synths.js';
import { FORMANTS, syllableSound } from './vowels.js';

export { syllableSound };
import { NOVA_DRUM_GAIN } from '../sound-levels.js';
import { centsOf } from '../tuning.js';

const noiseCache = new WeakMap();
const curveCache = new Map();

function noiseBuffer(ctx) {
  let buffer = noiseCache.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const random = rngFrom(20261227);
    for (let i = 0; i < data.length; i++) data[i] = random() * 2 - 1;
    noiseCache.set(ctx, buffer);
  }
  return buffer;
}

function noiseSource(ctx, time, duration, loop = false) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  src.loop = loop;
  src.start(time, rand());
  src.stop(time + duration);
  return src;
}

/** tanh soft-clipping curve, cached per drive amount (quantized to 1 %). */
export function driveCurve(amount) {
  const key = Math.round(clamp(amount, 0, 1) * 100);
  let curve = curveCache.get(key);
  if (!curve) {
    const k = 1 + key * 0.3;
    curve = new Float32Array(2048);
    const norm = Math.tanh(k);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(k * x) / norm;
    }
    curveCache.set(key, curve);
  }
  return curve;
}

function shaper(ctx, amount) {
  const ws = ctx.createWaveShaper();
  ws.curve = driveCurve(amount);
  ws.oversample = '2x';
  return ws;
}

function percEnvelope(ctx, dest, time, peak, decay) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.01, decay));
  g.connect(dest);
  return g;
}

function filter(ctx, type, frequency, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  f.Q.value = q;
  return f;
}

// ---------- drums ----------

const metalCache = new WeakMap();
/** Cymbal source: six detuned square waves (the classic analog recipe) blended with noise. */
function metalBuffer(ctx) {
  let buffer = metalCache.get(ctx);
  if (!buffer) {
    const sr = ctx.sampleRate;
    buffer = ctx.createBuffer(1, sr * 2, sr);
    const data = buffer.getChannelData(0);
    const freqs = [205.3, 304.4, 369.6, 522.7, 800, 540].map((f) => f * 1.7);
    const random = rngFrom(808);
    for (let i = 0; i < data.length; i++) {
      let v = 0;
      for (const f of freqs) v += (i * f) / sr % 1 < 0.5 ? 1 : -1;
      data[i] = v / 9 + (random() * 2 - 1) * 0.45;
    }
    metalCache.set(ctx, buffer);
  }
  return buffer;
}

function metalSource(ctx, time, duration, rate = 1) {
  const src = ctx.createBufferSource();
  src.buffer = metalBuffer(ctx);
  src.loop = true;
  src.playbackRate.value = rate;
  src.start(time, rand());
  src.stop(time + duration);
  return src;
}

function sweep(ctx, out, time, { from, to, glide, level, decay, type = 'sine' }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, time);
  osc.frequency.exponentialRampToValueAtTime(Math.max(10, to), time + glide);
  osc.connect(percEnvelope(ctx, out, time, level, decay));
  osc.start(time);
  osc.stop(time + decay + 0.05);
}

const TOOLS = { filter, noiseSource, percEnvelope, sweep };
const KICKS = {
  analog: { from: 165, to: 44, glide: 0.12, decay: 0.5, click: 0.35, clickHz: 4000 },
  acoustic: { from: 150, to: 52, glide: 0.06, decay: 0.32, click: 0.6, clickHz: 2600 },
  metal: { from: 230, to: 56, glide: 0.035, decay: 0.22, click: 1.1, clickHz: 5200 },
  rock: { from: 145, to: 55, glide: 0.05, decay: 0.38, click: 0.85, clickHz: 3400 },
  urbano: { from: 175, to: 48, glide: 0.055, decay: 0.34, click: 0.55, clickHz: 2400 },
  lofi: { from: 130, to: 50, glide: 0.07, decay: 0.26, click: 0.25, clickHz: 1500 },
  club: { from: 210, to: 47, glide: 0.08, decay: 0.42, click: 0.6, clickHz: 4200 },
  trap: { from: 190, to: 41, glide: 0.07, decay: 0.7, click: 0.45, clickHz: 3500 },
  retro80: { from: 180, to: 50, glide: 0.09, decay: 0.36, click: 0.7, clickHz: 3000 },
};
const SNARES = {
  analog: { tones: [[200, 150, 0.45]], noise: 0.7, hp: 1000, lp: 18000, decay: 0.22, body: 0.12 },
  acoustic: { tones: [[215, 182, 0.5], [340, 330, 0.25]], noise: 0.75, hp: 1300, lp: 9500, decay: 0.2, body: 0.14 },
  metal: { tones: [[245, 198, 0.65], [410, 395, 0.3]], noise: 0.95, hp: 1600, lp: 11000, decay: 0.26, body: 0.13 },
  rock: { tones: [[205, 175, 0.7], [330, 318, 0.35], [505, 495, 0.12]], noise: 0.9, hp: 1000, lp: 10500, decay: 0.27, body: 0.17 },
  urbano: { tones: [[320, 240, 0.6]], noise: 0.7, hp: 1500, lp: 9000, decay: 0.12, body: 0.09 },
  lofi: { tones: [[210, 178, 0.55]], noise: 0.6, hp: 700, lp: 5200, decay: 0.16, body: 0.12 },
  club: { tones: [[230, 190, 0.35]], noise: 0.85, hp: 1400, lp: 14000, decay: 0.18, body: 0.08 },
  trap: { tones: [[260, 210, 0.3]], noise: 0.85, hp: 2200, lp: 18000, decay: 0.15, body: 0.07 },
  retro80: { tones: [[190, 160, 0.55]], noise: 1, hp: 900, lp: 12000, decay: 0.3, body: 0.2, gate: 0.24 },
};

/**
 * Play one drum hit.
 * @param {object} dp tune (semitones), decay (multiplier), tone 0..1, drive 0..1, model, sample (take id)
 * @param {Map} [buffers] imported audio by take id, for sampled drums
 */
// Calibrated so that every kit sounds equally loud with the faders at their defaults.
// «analog» has no entry: songs made with 0.2.0 use it and must keep their balance.
const KIT_GAIN = { rim: 6.19, clap: 6.31, openhat: 4.24, hat: 4.89, ride: 3.35, crash: 2.02, tom: 1.67, cowbell: 3.9, perc: 1.93 };
const DRUM_GAIN = {
  acoustic: { ...KIT_GAIN, kick: 1.8, snare: 3.65 },
  metal: { ...KIT_GAIN, kick: 2.08, snare: 2.54 },
  trap: { ...KIT_GAIN, kick: 1.48, snare: 3.39 },
  retro80: { ...KIT_GAIN, kick: 1.64, snare: 1.23 },
  ...Object.fromEntries(Object.entries(NOVA_DRUM_GAIN).map(([kit, gains]) => [kit, { ...KIT_GAIN, ...gains }])),
};

export function playDrum(ctx, kind, time, velocity, dest, dp = {}, buffers = null) {
  let v = clamp(velocity, 0.05, 1, 0.8);
  const layered = dp.ataque > 0 || dp.fondo > 0;
  if (layered && !dp.kit) layers(ctx, kind, time, v, dest, dp, TOOLS);
  if (dp.vivo > 0 && !dp.kit) {
    // Recorded drums change of recording; the rest only changes a little from hit to hit.
    const feel = touch(playerOf(dest), time, dp.vivo);
    v = Math.min(1, v * feel.level);
    dp = { ...dp, tune: (dp.tune ?? 0) + feel.cents / 100, tone: clamp((dp.tone ?? 0.5) + feel.bright / 24, 0, 1, 0.5) };
  }
  const tune = 2 ** ((dp.tune ?? 0) / 12);
  const dm = dp.decay ?? 1;
  const tone = dp.tone ?? 0.5;
  const model = dp.model ?? 'analog';
  let out = dest;
  if ((dp.drive ?? 0) > 0.01) {
    const ws = shaper(ctx, dp.drive);
    const trim = ctx.createGain();
    trim.gain.value = 1 - dp.drive * 0.45;
    ws.connect(trim).connect(dest);
    out = ws;
  }
  const recorded = dp.kit && playRecordedDrum(ctx, kind, time, v, out, dp, { ...TOOLS, home: dest });
  if (layered && dp.kit) layers(ctx, kind, time, v, dest, dp, TOOLS, recorded || null);
  if (recorded) return;
  const sample = dp.sample && buffers?.get(dp.sample);
  if (sample) {
    const src = ctx.createBufferSource();
    src.buffer = sample;
    src.playbackRate.value = tune;
    const length = Math.min(sample.duration / tune, 6 * dm);
    const g = ctx.createGain();
    g.gain.setValueAtTime(v, time);
    g.gain.setValueAtTime(v, time + length * 0.7);
    g.gain.linearRampToValueAtTime(0, time + length);
    src.connect(filter(ctx, 'lowpass', 1200 + tone * 36000)).connect(g).connect(out);
    src.start(time);
    src.stop(time + length);
    return;
  }
  const gain = DRUM_GAIN[model]?.[kind];
  if (gain) {
    const g = ctx.createGain();
    g.gain.value = gain;
    g.connect(out);
    out = g;
  }
  // Harder hits are brighter, not only louder.
  const bright = 0.75 + 0.25 * v;
  switch (kind) {
    case 'kick': {
      const k = KICKS[model] ?? KICKS.analog;
      sweep(ctx, out, time, { from: k.from * tune, to: k.to * tune, glide: k.glide * dm, level: v, decay: k.decay * dm });
      const click = noiseSource(ctx, time, 0.03);
      click.connect(filter(ctx, 'bandpass', k.clickHz * (0.6 + tone * 0.8) * bright, 0.8)).connect(percEnvelope(ctx, out, time, v * k.click * (0.25 + tone), 0.014));
      if (model === 'metal') sweep(ctx, out, time, { from: 5200, to: 1800, glide: 0.006, level: v * 0.35 * (0.3 + tone), decay: 0.012 });
      break;
    }
    case 'snare': {
      const k = SNARES[model] ?? SNARES.analog;
      const hold = (k.gate ?? k.decay) * dm;
      const n = noiseSource(ctx, time, hold + 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.exponentialRampToValueAtTime(v * k.noise * 0.8, time + 0.0015);
      if (k.gate) {
        // Gated reverb of the eighties: the tail stays up and then shuts.
        g.gain.exponentialRampToValueAtTime(v * k.noise * 0.3, time + hold);
        g.gain.linearRampToValueAtTime(0, time + hold + 0.025);
      } else g.gain.exponentialRampToValueAtTime(0.0001, time + hold);
      n.connect(filter(ctx, 'highpass', k.hp * (0.7 + tone * 0.7))).connect(filter(ctx, 'lowpass', k.lp * bright)).connect(g).connect(out);
      for (const [from, to, level] of k.tones) sweep(ctx, out, time, { from: from * tune, to: to * tune, glide: 0.05, level: v * level, decay: k.body * dm, type: 'triangle' });
      break;
    }
    case 'clap': {
      const n = noiseSource(ctx, time, 0.3 * dm + 0.05);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      for (let i = 0; i < 3; i++) {
        const t = time + i * 0.011;
        g.gain.setValueAtTime(v * 0.8, t);
        g.gain.exponentialRampToValueAtTime(0.05, t + 0.009);
      }
      g.gain.setValueAtTime(v * 0.7, time + 0.034);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.034 + 0.21 * dm);
      n.connect(filter(ctx, 'bandpass', (900 + tone * 1200) * tune, 1.1)).connect(g).connect(out);
      break;
    }
    case 'rim':
      sweep(ctx, out, time, { from: 1750 * tune, to: 1600 * tune, glide: 0.01, level: v * 0.5, decay: 0.03 * dm, type: 'triangle' });
      sweep(ctx, out, time, { from: 480 * tune, to: 420 * tune, glide: 0.01, level: v * 0.35, decay: 0.025 * dm });
      break;
    case 'hat':
    case 'openhat': {
      const decay = (kind === 'hat' ? 0.035 + 0.03 * v : 0.34) * dm;
      const n = model === 'analog' ? noiseSource(ctx, time, decay + 0.02) : metalSource(ctx, time, decay + 0.02, tune);
      n.connect(filter(ctx, 'highpass', (5000 + tone * 5000) * Math.min(1.6, tune))).connect(percEnvelope(ctx, out, time, v * (model === 'analog' ? 0.4 : 0.55) * bright, decay));
      break;
    }
    case 'ride':
      metalSource(ctx, time, 1.1 * dm, tune * 1.15).connect(filter(ctx, 'highpass', 5200 + tone * 2500)).connect(percEnvelope(ctx, out, time, v * 0.28, 0.9 * dm));
      sweep(ctx, out, time, { from: 3150 * tune, to: 3100 * tune, glide: 0.1, level: v * 0.07, decay: 0.35 * dm, type: 'square' });
      break;
    case 'crash': {
      const length = 2.4 * dm;
      metalSource(ctx, time, length, tune * 0.9).connect(filter(ctx, 'highpass', 2600 + tone * 2500)).connect(percEnvelope(ctx, out, time, v * 0.5, length));
      noiseSource(ctx, time, length, true).connect(filter(ctx, 'bandpass', 6500 * tune, 0.5)).connect(percEnvelope(ctx, out, time, v * 0.45, length * 0.7));
      break;
    }
    case 'tom':
      sweep(ctx, out, time, { from: 175 * tune, to: 92 * tune, glide: 0.12 * dm, level: v * 0.9, decay: 0.42 * dm });
      noiseSource(ctx, time, 0.05).connect(filter(ctx, 'bandpass', 1500 + tone * 2500, 0.8)).connect(percEnvelope(ctx, out, time, v * 0.35, 0.03));
      break;
    case 'perc': {
      const g = ctx.createGain();
      const length = 0.075 * dm;
      g.gain.setValueAtTime(0, time);
      g.gain.linearRampToValueAtTime(v * 0.45, time + 0.022);
      g.gain.exponentialRampToValueAtTime(0.0001, time + 0.022 + length);
      noiseSource(ctx, time, length + 0.05).connect(filter(ctx, 'bandpass', (5500 + tone * 4000) * Math.min(1.6, tune), 1.2)).connect(g).connect(out);
      break;
    }
    case 'cowbell':
      for (const f of [540, 800]) {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = f * tune;
        osc.connect(filter(ctx, 'bandpass', 1400 + tone * 1800, 1.4)).connect(percEnvelope(ctx, out, time, v * 0.3, 0.32 * dm));
        osc.start(time);
        osc.stop(time + 0.36 * dm + 0.05);
      }
      break;
    default:
      break;
  }
}

/** Metronome click straight to a destination. */
export function playClick(ctx, time, accent, dest) {
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = accent ? 1760 : 1175;
  osc.connect(percEnvelope(ctx, dest, time, accent ? 0.35 : 0.22, 0.04));
  osc.start(time);
  osc.stop(time + 0.06);
}

// ---------- plucked string (Karplus-Strong) ----------

const pluckCache = new Map();

/**
 * Pre-compute one plucked note: a burst of filtered noise circulating in a delay line whose
 * averaging filter loses treble every period, exactly like a real string losing energy.
 */
function pluckBuffer(ctx, freq, brightness, t60, variant = 0) {
  const sr = ctx.sampleRate;
  const key = `${sr}:${freq.toFixed(2)}:${brightness.toFixed(2)}:${t60.toFixed(2)}:${variant}`;
  let entry = pluckCache.get(key);
  if (entry) return entry;
  const N = Math.max(2, Math.floor(sr / freq - 0.5));
  const length = Math.ceil(sr * Math.min(5, t60 + 0.3));
  const y = new Float32Array(length);
  // Excitation: noise smoothed by a one-pole low-pass (finger vs pick) and a pick-position comb.
  const a = 0.15 + 0.8 * brightness;
  const random = rngFrom(Math.round(freq * 100) + variant * 7919);
  let lp = 0;
  for (let i = 0; i < N && i < length; i++) {
    lp += a * (random() * 2 - 1 - lp);
    y[i] = lp;
  }
  const pick = Math.max(1, Math.round(N * 0.13));
  for (let i = N - 1; i >= pick; i--) y[i] -= 0.6 * y[i - pick];
  let peak = 0;
  for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(y[i]));
  for (let i = 0; i < N; i++) y[i] /= peak || 1;
  const rho = 10 ** (-3 / (t60 * freq));
  for (let i = N; i < length; i++) y[i] = rho * 0.5 * (y[i - N] + y[i - N - 1 < 0 ? 0 : i - N - 1]);
  const buffer = ctx.createBuffer(1, length, sr);
  buffer.copyToChannel(y, 0);
  entry = { buffer, rate: (freq * (N + 0.5)) / sr };
  if (pluckCache.size > 600) pluckCache.clear();
  pluckCache.set(key, entry);
  return entry;
}

/** Fade a voice out from whatever level it has now, without a click. */
function fadeOut(param, at, seconds) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(at);
  else param.cancelScheduledValues(at);
  param.setTargetAtTime(0, at, Math.max(0.002, seconds / 4));
}

/** Handle shared by every voice: release(at) lets it ring out, kill(at) silences it right away. */
function voiceHandle(vca, nodes, start, release, { onRelease, tuned = nodes, tail = 1.6 } = {}) {
  let released = false;
  const rest = new Map();
  const stop = (at) => nodes.forEach((n) => { try { n.stop(at); } catch { /* already stopped */ } });
  return {
    release(when) {
      if (released) return;
      released = true;
      const end = Math.max(when, start + 0.005);
      onRelease?.(end);
      fadeOut(vca, end, release);
      this.end = end + release * tail + 0.05;
      stop(this.end);
    },
    /** Slide in, slide out and vibrato of a single note with a known end. */
    express({ bend = 0, fall = 0, vib = 0, line = null }, end) {
      const length = Math.max(0.02, end - start);
      const ctx = nodes[0]?.context;
      const moving = tuned.filter((n) => n.detune);
      if (!ctx || !moving.length) return;
      for (const n of moving) {
        const base = n.detune.value;
        if (line) {
          n.detune.setValueAtTime(base + line[0], start);
          for (let i = 1; i < line.length; i++) n.detune.linearRampToValueAtTime(base + line[i], start + (length * i) / (line.length - 1));
          continue;
        }
        if (bend) {
          n.detune.setValueAtTime(base + bend, start);
          n.detune.linearRampToValueAtTime(base, start + Math.min(0.14, length * 0.45));
        }
        if (fall) {
          n.detune.setValueAtTime(base, Math.max(start + length * 0.5, end - 0.22));
          n.detune.linearRampToValueAtTime(base + fall, end);
        }
      }
      if (vib && !line) {
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 5.4;
        const depth = ctx.createGain();
        const late = Math.min(0.25, length * 0.35);
        depth.gain.setValueAtTime(0, start + late);
        depth.gain.linearRampToValueAtTime(vib, start + late + Math.min(0.3, length * 0.4));
        lfo.connect(depth);
        moving.forEach((n) => depth.connect(n.detune));
        lfo.start(start);
        nodes.push(lfo);
      }
    },
    /** Tuning of the note, under whatever slides, vibrato or drift it already has. */
    tune(cents) {
      const moving = tuned.filter((n) => n.detune);
      const ctx = moving[0]?.context; // layered sounds start their list with a plain handle, not with a node
      if (!ctx || !moving.length) return;
      const away = ctx.createConstantSource();
      away.offset.value = cents;
      moving.forEach((n) => away.connect(n.detune));
      away.start(start);
      nodes.push(away);
    },
    /** Pitch wheel, in cents from the played note. */
    bend(cents, at) {
      for (const n of tuned) {
        if (!n.detune) continue;
        if (!rest.has(n)) rest.set(n, n.detune.value);
        n.detune.setTargetAtTime(rest.get(n) + cents, at, 0.008);
      }
    },
    kill(at) {
      released = true;
      fadeOut(vca, at, 0.03);
      this.end = Math.max(at, start) + 0.08;
      stop(this.end);
    },
  };
}

function startPluck(ctx, s, midi, time, velocity, dest) {
  const freq = midiToHz(midi + 12 * s.octave);
  const vel = clamp(velocity, 0.05, 1, 0.8);
  const guitar = s.engine === 'guitar';
  // Electric guitar: soft hits (under 70 %) are palm-muted, loud ones ring open into the amplifier.
  const muted = guitar && vel < 0.7;
  const peak = 0.55 * (guitar ? 1 : s.level) * (1 - s.velSens + s.velSens * (muted ? vel + 0.25 : vel));
  const brightness = clamp(Math.log(s.cutoff / 80) / Math.log(14000 / 80), 0, 1, 0.5) * (muted ? 0.62 : 1);
  const ring = muted ? 0.16 + s.decay * 0.1 : (guitar ? 2.2 : 0.4) + s.decay * 2.2;
  const { buffer, rate } = pluckBuffer(ctx, freq, brightness, ring, Math.round(s.detune));
  // Strum: lower strings sound a few milliseconds earlier, like a down-stroke.
  const at = time + (guitar ? 0 : clamp((84 - midi) * 0.0009, 0, 0.035, 0));
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate * 2 ** ((guitar ? s.detune * 0.35 : 0) / 1200);
  const vca = ctx.createGain();
  vca.gain.value = peak;
  const nodes = [src];
  if (guitar) {
    src.connect(filter(ctx, 'lowpass', muted ? 1400 : Math.min(16000, s.cutoff * 2.2))).connect(vca).connect(dest);
    if (s.lfoDepth > 0.001 && s.lfoTarget === 'pitch' && !muted) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = s.lfoRate;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, at + 0.2);
      depth.gain.linearRampToValueAtTime(s.lfoDepth * 100, at + 0.6);
      lfo.connect(depth).connect(src.detune);
      lfo.start(at);
      nodes.push(lfo);
    }
  } else {
    const body = filter(ctx, 'peaking', 190, 1.1);
    body.gain.value = 5;
    const pan = ctx.createStereoPanner();
    pan.pan.value = clamp((midi - 60) / 30, -1, 1, 0) * s.width;
    src.connect(filter(ctx, 'lowpass', Math.min(16000, s.cutoff * 2.2))).connect(body).connect(vca).connect(pan).connect(dest);
  }
  src.start(at);
  src.stop(at + buffer.duration / rate);
  return voiceHandle(vca.gain, nodes, at, Math.max(0.03, muted ? 0.05 : s.release), { tuned: [src] });
}

/** Imported sound played as an instrument: pitched from its root note, with the synth's envelope and filter. */
function startSample(ctx, s, midi, time, velocity, dest, buffer) {
  const vel = clamp(velocity, 0.05, 1, 0.8);
  const peak = 0.8 * s.level * (1 - s.velSens + s.velSens * vel);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = 2 ** ((midi + 12 * s.octave - (s.root ?? 60)) / 12);
  const vca = ctx.createGain();
  vca.gain.setValueAtTime(0, time);
  vca.gain.linearRampToValueAtTime(peak, time + Math.max(0.003, s.attack));
  vca.gain.setTargetAtTime(peak * s.sustain, time + s.attack, Math.max(0.005, s.decay / 3));
  src.connect(filter(ctx, s.filterType, s.cutoff >= 13900 ? 20000 : s.cutoff, s.resonance)).connect(vca).connect(dest);
  src.start(time);
  return voiceHandle(vca.gain, [src], time, Math.max(0.02, s.release));
}

/** Band-limited glottal pulse: harmonics falling at about −7.5 dB per octave (softer than a saw). */
const glottalCache = new WeakMap();
function glottalWave(ctx) {
  let wave = glottalCache.get(ctx);
  if (!wave) {
    const n = 64;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let k = 1; k < n; k++) imag[k] = 1 / k ** 1.25;
    wave = ctx.createPeriodicWave(real, imag);
    glottalCache.set(ctx, wave);
  }
  return wave;
}

// ---------- singing voice (formant synthesis) ----------

const lastVocal = new WeakMap();

function startVocal(ctx, s, midi, time, velocity, dest, syl) {
  const freq = midiToHz(midi + 12 * s.octave);
  const vel = clamp(velocity, 0.05, 1, 0.8);
  const peak = 0.32 * (1 - s.velSens + s.velSens * vel);
  const attack = Math.max(0.01, s.attack);
  const release = Math.max(0.03, s.release);
  const { vowel, onset } = syllableSound(syl, s.vowel);
  const shift = s.formant;
  const nodes = [];

  // Glottal source: a sawtooth plus a softer triangle for body.
  const src = ctx.createOscillator();
  src.setPeriodicWave(glottalWave(ctx));
  const body = ctx.createOscillator();
  body.type = 'triangle';
  const prev = lastVocal.get(dest);
  const drift = (rand() * 2 - 1) * s.drift;
  for (const o of [src, body]) {
    if (prev && s.glide > 0 && time - prev.end < 0.25 && Math.abs(prev.freq / freq - 1) > 0.005) {
      o.frequency.setValueAtTime(prev.freq, time);
      o.frequency.exponentialRampToValueAtTime(freq, time + s.glide / 1000);
    } else o.frequency.setValueAtTime(freq, time);
    o.detune.setValueAtTime(drift, time);
    o.start(time);
    nodes.push(o);
  }
  const state = { freq, end: Infinity };
  lastVocal.set(dest, state);

  // Vibrato that fades in after vibDelay, like a trained singer.
  if (s.vibDepth > 0.5) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = s.vibRate;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, time);
    depth.gain.linearRampToValueAtTime(0, time + s.vibDelay);
    depth.gain.linearRampToValueAtTime(s.vibDepth, time + s.vibDelay + 0.25);
    lfo.connect(depth);
    depth.connect(src.detune);
    depth.connect(body.detune);
    lfo.start(time);
    nodes.push(lfo);
  }

  const glottal = ctx.createGain();
  glottal.gain.value = 1;
  src.connect(glottal);
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = 0.35;
  body.connect(bodyGain).connect(glottal);

  const tract = ctx.createGain();
  FORMANTS[vowel].forEach(([f, level], i) => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const fc = Math.min(ctx.sampleRate / 2.2, f * shift);
    bp.frequency.value = fc;
    bp.Q.value = fc / (60 + 25 * i);
    if (onset === 'voiced' && i === 0) {
      // Nasals and liquids: the mouth opens from a closed, low first formant.
      bp.frequency.setValueAtTime(fc * 0.55, time);
      bp.frequency.exponentialRampToValueAtTime(fc, time + 0.06);
    }
    const g = ctx.createGain();
    g.gain.value = level * (i === 2 ? 0.4 + s.brightness * 1.2 : 1) * 6;
    glottal.connect(bp).connect(g).connect(tract);
  });

  // Breath: filtered noise riding under the tone.
  if (s.breath > 0.01) {
    const n = noiseSource(ctx, time, 30, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = FORMANTS[vowel][1][0] * shift;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.value = s.breath * 0.5;
    n.connect(bp).connect(g).connect(tract);
    nodes.push(n);
  }

  const vca = ctx.createGain();
  const delayVoice = onset === 'plosive' ? 0.02 : onset === 'hiss' ? 0.05 : 0;
  vca.gain.setValueAtTime(0, time);
  vca.gain.setValueAtTime(0, time + delayVoice);
  vca.gain.linearRampToValueAtTime(peak, time + delayVoice + attack);
  vca.gain.setTargetAtTime(peak * s.sustain, time + delayVoice + attack, Math.max(0.01, s.decay / 3));
  tract.connect(vca).connect(dest);

  // Consonant onset: a burst (t, k, p) or a hiss (s, f, j).
  if (onset === 'plosive' || onset === 'hiss') {
    const dur = onset === 'hiss' ? 0.07 : 0.018;
    const n = noiseSource(ctx, time, dur + 0.02);
    const hp = ctx.createBiquadFilter();
    hp.type = onset === 'hiss' ? 'highpass' : 'bandpass';
    hp.frequency.value = onset === 'hiss' ? 4500 : 2200;
    const g = ctx.createGain();
    const level = s.consonants * peak * (onset === 'hiss' ? 0.9 : 1.6);
    g.gain.setValueAtTime(level, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    n.connect(hp).connect(g).connect(dest);
  }

  return voiceHandle(vca.gain, nodes, time, release, { onRelease: (end) => { state.end = end; }, tuned: [src, body] });
}

/** Sound of a track as it plays now: in tempo and with its own tuning. */
export const soundOfTrack = (t, bpm, s = t.synth) => (t.tuning ? { ...inTempo(s, bpm), tuning: t.tuning } : inTempo(s, bpm));
/** Settings that also know the tempo, for the synths whose movements can follow it. */
export const inTempo = (s, bpm) => (s.engine === 'horizonte' || isCrafted(s) ? { ...s, bpm } : s);

/** The slow oscillator of a sound, scaled for what it moves: cents, or its share of the level or the image. */
export function voiceLfo(ctx, s, time, sources) {
  const lfo = ctx.createOscillator();
  lfo.type = s.lfoWave;
  lfo.frequency.value = s.lfoRate;
  const depth = ctx.createGain();
  depth.gain.value = s.lfoDepth * ({ pitch: 100, amp: 0.5, pan: 1 }[s.lfoTarget] ?? 2400);
  lfo.connect(depth);
  lfo.start(time);
  sources.push(lfo);
  return depth;
}

/**
 * Start a synth voice and return a handle whose release(at) ends it.
 * @param {object} s synth settings
 * @param {number} midi pitch before the track's octave shift
 * @param {boolean} [lean] a layer of a bigger sound: the same result with as few nodes as possible.
 *   Constant gains are worked out beforehand, and whoever starts it connects its LFO (see horizonte.js).
 */
export function startVoice(ctx, s, midi, time, velocity, dest, syl, buffers = null, lean = false) {
  const voice = openVoice(ctx, s, midi, time, velocity, dest, syl, buffers, lean);
  const cents = centsOf(s.tuning, midi);
  // A plugin has one wheel for all its keys, so it also needs to hear that the next key is back in tune.
  if (cents || (s.tuning && s.engine === 'vst')) voice.tune?.(cents);
  return voice;
}

function openVoice(ctx, s, midi, time, velocity, dest, syl, buffers, lean) {
  if (isCrafted(s) && !lean) return startCrafted(ctx, s, midi, time, velocity, dest, homes.get(dest) ?? dest, syl, buffers, { noiseSource, startVoice, voiceHandle, voiceLfo });
  if (s.engine === 'vocal') return startVocal(ctx, s, midi, time, velocity, dest, syl);
  if (s.engine === 'vst') return startPlugin(ctx, s, midi, time, velocity, dest);
  if (s.engine === 'pluck' || s.engine === 'guitar') return startPluck(ctx, s, midi, time, velocity, dest);
  if (s.engine === 'library') return startLibrary(ctx, s, midi, time, velocity, dest, { filter, shaper, voiceHandle });
  if (s.engine === 'sampler') {
    const buffer = buffers?.get(s.sample);
    if (buffer) return startSample(ctx, s, midi, time, velocity, dest, buffer);
  }
  const freq = midiToHz(midi + 12 * s.octave);
  const attack = Math.max(0.003, s.attack);
  const release = Math.max(0.02, s.release);
  const vel = clamp(velocity, 0.05, 1, 0.8);
  const peak = 0.2 * s.level * (1 - s.velSens + s.velSens * vel);
  const nodes = [];

  const whole = s.engine === 'horizonte';
  const vcf = ctx.createBiquadFilter();
  let mix = lean ? vcf : ctx.createGain();
  let pre = lean ? null : mix;
  let fixed = 1; // gains that the envelope applies in place of a node
  if (s.drive > 0.01) {
    const ws = shaper(ctx, s.drive);
    const trim = 1 - s.drive * 0.5;
    if (lean) {
      mix = pre = ws;
      fixed = trim;
    } else {
      pre = ctx.createGain();
      pre.gain.value = trim;
      mix.connect(ws).connect(pre);
    }
  }

  vcf.type = s.filterType;
  vcf.Q.value = s.resonance;
  if (lean || whole) vcf.Q.automationRate = vcf.gain.automationRate = 'k-rate';
  const top = Math.min(18000, s.cutoff * (1 + s.envAmount * 14));
  vcf.frequency.setValueAtTime(top, time);
  vcf.frequency.setTargetAtTime(s.cutoff, time, Math.max(0.01, s.filterDecay / 2));

  const vca = ctx.createGain();
  vca.gain.value = 0; // a voice silenced before it starts would otherwise open up fully for a moment
  // Layers arrive in stereo and the LFO of a layer reaches its level together with the orbit.
  const uses = (target) => !(lean || whole) || (s.lfoDepth > 0.001 && s.lfoTarget === target);
  const trem = uses('amp') && !lean ? ctx.createGain() : null;
  const pan = uses('pan') ? ctx.createStereoPanner() : null;
  [pre, vcf, vca, trem, pan, dest].filter(Boolean).reduce((from, to) => from.connect(to));

  const oscs = [];
  const osc = (type, frequency, detune, level, panPos) => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = frequency;
    o.detune.value = detune;
    const g = ctx.createGain();
    g.gain.value = level;
    if (panPos) {
      const p = ctx.createStereoPanner();
      p.pan.value = panPos;
      o.connect(g).connect(p).connect(mix);
    } else o.connect(g).connect(mix);
    o.start(time);
    oscs.push(o);
    nodes.push(o);
    return o;
  };
  const own = NOVA_SOURCES[s.engine];
  // Without saturation a stack can leave its level to the envelope: what joins it later is divided by `scale`.
  const source = { ctx, s, midi, freq, time, vel, dest, mix, track: (n) => { oscs.push(n); nodes.push(n); }, tune: (n) => oscs.push(n), extra: (n) => nodes.push(n), onRelease: undefined, moves: {}, buffers, folds: lean && mix === vcf, scale: 1 };
  if (whole) {
    // Its layers bring their own filters: this one can move in steps of 3 ms, far cheaper and not audible.
    vcf.frequency.automationRate = vcf.detune.automationRate = 'k-rate';
    horizonte(source, startVoice, voiceLfo);
  } else if (own) own(source);
  else {
    osc(s.wave, freq, -s.detune / 2, 1 - s.oscMix * 0.9, -s.width);
    osc(s.wave2, freq * 2 ** (s.osc2Semi / 12), s.detune / 2 + s.osc2Fine, 0.1 + s.oscMix * 0.9, s.width);
  }
  if (s.sub > 0.01) osc('sine', freq / 2, 0, s.sub / source.scale, 0);
  if (s.noise > 0.01) {
    const n = noiseSource(ctx, time, 30, true);
    const g = ctx.createGain();
    g.gain.value = (s.noise * 0.6) / source.scale;
    n.connect(g).connect(mix);
    nodes.push(n);
  }
  const crest = peak * fixed * source.scale;
  vca.gain.setValueAtTime(0, time);
  vca.gain.linearRampToValueAtTime(crest, time + attack);
  vca.gain.setTargetAtTime(crest * s.sustain, time + attack, Math.max(0.005, s.decay / 3));

  if (s.lfoDepth > 0.001 && !lean) {
    const depth = voiceLfo(ctx, s, time, nodes);
    switch (s.lfoTarget) {
      case 'pitch': oscs.forEach((o) => depth.connect(o.detune)); break;
      case 'amp': trem.gain.value = 1 - s.lfoDepth * 0.5; depth.connect(trem.gain); break;
      case 'pan': depth.connect(pan.pan); break;
      default: depth.connect(vcf.detune); break;
    }
  }

  const voice = voiceHandle(vca.gain, nodes, time, release, { onRelease: source.onRelease, tuned: oscs });
  voice.parts = { vcf, tuned: oscs, pan, out: pan ?? trem ?? vca };
  // What automation can change while the note sounds: value, time and glide in seconds.
  voice.moves = {
    // Through the detune, so that the envelope of the filter keeps its shape.
    cutoff: (x, at, glide) => vcf.detune.setTargetAtTime(1200 * Math.log2(x / s.cutoff), at, glide),
    resonance: (x, at, glide) => vcf.Q.setTargetAtTime(x, at, glide),
    ...source.moves,
  };
  return voice;
}

/** Input of the track behind the path of a single note: what a note knows about the one before is kept there. */
const homes = new WeakMap();
/** Place and brightness of one note, between its voice and the track. */
function notePath(ctx, { pan = 0, tone = 0 }, dest) {
  let out = dest;
  if (pan) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(out);
    out = p;
  }
  if (tone < 0) {
    const dark = filter(ctx, 'lowpass', 16000 * 2 ** (tone * 5.2));
    dark.connect(out);
    out = dark;
  } else if (tone > 0) {
    const shelf = filter(ctx, 'highshelf', 1800);
    shelf.gain.value = tone * 14;
    shelf.connect(out);
    out = shelf;
  }
  if (out !== dest) homes.set(out, dest);
  return out;
}

/** One synth note with a known gate length. `x` is its own expression (see notedetail.js). */
export function playSynthNote(ctx, s, midi, time, duration, velocity, dest, syl, buffers, x = null) {
  const end = time + Math.max(0.01, duration);
  const voice = startVoice(ctx, x?.art ? { ...s, art: x.art } : s, midi, time, velocity, x ? notePath(ctx, x, dest) : dest, syl, buffers);
  if (x) voice.express?.(x, end);
  voice.release(end);
  return voice;
}

/** Reverse an AudioBuffer (cached per buffer). */
const reverseCache = new WeakMap();
export function reversedBuffer(buffer) {
  let rev = reverseCache.get(buffer);
  if (!rev) {
    rev = new AudioBuffer({ length: buffer.length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const src = buffer.getChannelData(c);
      const dst = rev.getChannelData(c);
      for (let i = 0, n = src.length; i < n; i++) dst[i] = src[n - 1 - i];
    }
    reverseCache.set(buffer, rev);
  }
  return rev;
}

/**
 * Play an audio region of the timeline.
 * @param {object} clip gain, nudgeMs, trimMs, fadeInMs, fadeOutMs, pitch (semitones), fine, reverse,
 *   hard (begin at full level: the audio already starts where it should)
 * @param {number} time when the region starts (may be in the past if playback begins inside it)
 * @param {number} maxDur region length in seconds
 * @param {number} [from] seconds of the region already behind the playhead
 */
export function playClip(ctx, buffer, time, clip, maxDur, dest, from = 0) {
  const rate = 2 ** ((clip.pitch + (clip.fine ?? 0) / 100) / 12);
  const nudge = clip.nudgeMs / 1000;
  const source = clip.trimMs / 1000 + Math.max(0, -nudge) * rate; // audio position at the region start
  const lead = Math.max(0, nudge); // silence before the audio
  const total = Math.min(maxDur - lead, (buffer.duration - source) / rate);
  const skip = Math.max(0, from - lead);
  const dur = total - skip;
  if (dur <= 0.01) return null;
  const start = time + Math.max(0, lead - from);
  const src = ctx.createBufferSource();
  src.buffer = clip.reverse ? reversedBuffer(buffer) : buffer;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  const fadeIn = Math.max(0.002, Math.min(clip.fadeInMs / 1000, total / 2));
  const fadeEnd = Math.max(0.002, Math.min(clip.fadeOutMs / 1000, total / 2));
  const levelAt = (x) => clip.gain * Math.min(1, x / fadeIn, (total - x) / fadeEnd);
  if (clip.hard && !skip) g.gain.setValueAtTime(clip.gain, start);
  else {
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(levelAt(Math.max(skip + 0.002, fadeIn)), start + Math.max(0.002, fadeIn - skip));
  }
  const outAt = start + Math.max(0.003, dur - fadeEnd);
  if (outAt > start + fadeIn - skip) g.gain.setValueAtTime(clip.gain, outAt);
  g.gain.linearRampToValueAtTime(0, start + dur);
  src.connect(g).connect(dest);
  src.start(start, source + skip * rate);
  src.stop(start + dur + 0.01);
  return {
    end: start + dur,
    kill(at) {
      fadeOut(g.gain, at, 0.03);
      try { src.stop(Math.max(at, start) + 0.08); } catch { /* already stopped */ }
    },
  };
}
