// Second engine for every synth of the app («Motor 2»): free phases, analogue drift, 24 dB filters with
// character, force that opens the sound, a second LFO, a free envelope and a modulation matrix.
// Only sounds with `craft.v = 2` come through here; the first engine stays as it was.
import { craftOf } from '../craft.js';
import { hertz } from '../horizonte.js';
import { rand } from '../rand.js';
import { clamp, midiToHz } from '../util.js';
import { bars, strings, throat } from './craft-sources.js';
import { horizonte, signal } from './horizonte.js';
import { NOVA_SOURCES } from './nova-synths.js';

// ---------- waves that start anywhere ----------

const TURNS = 12;
const PARTIALS = 1024;
const SHAPES = { sawtooth: (k) => 1 / k, square: (k) => (k % 2 ? 1 / k : 0), triangle: (k) => (k % 2 ? (k % 4 === 1 ? 1 : -1) / k ** 2 : 0) };
const waves = new WeakMap();
/** A classic wave turned by a random part of its cycle, so that no two attacks add up the same way. */
export function freeWave(ctx, shape, turn = Math.floor(rand() * TURNS)) {
  const make = SHAPES[shape];
  if (!make || !turn) return shape;
  if (!waves.has(ctx)) waves.set(ctx, new Map());
  const cache = waves.get(ctx);
  const key = `${shape}${turn}`;
  if (!cache.has(key)) {
    const real = new Float32Array(PARTIALS + 1);
    const imag = new Float32Array(PARTIALS + 1);
    for (let k = 1; k <= PARTIALS; k++) {
      const angle = (2 * Math.PI * k * turn) / TURNS;
      real[k] = make(k) * Math.sin(angle);
      imag[k] = make(k) * Math.cos(angle);
    }
    cache.set(key, ctx.createPeriodicWave(real, imag));
  }
  return cache.get(key);
}

// ---------- saturation ----------

const curves = new Map();
/** Soft and slightly uneven clipping: even harmonics like a valve, and never harder than the level asks for. */
function warmCurve(amount) {
  const key = Math.round(amount * 50);
  if (!curves.has(key)) {
    const k = 1 + key * 0.22;
    const bias = 0.12 * Math.min(1, key / 25);
    const zero = Math.tanh(k * bias);
    const top = Math.tanh(k * (1 + bias)) - zero;
    curves.set(key, Float32Array.from({ length: 4097 }, (_, i) => (Math.tanh(k * (i / 2048 - 1 + bias)) - zero) / top));
  }
  return curves.get(key);
}
/** Four times oversampled costs as much as all the rest of a voice: only for signals that still have all their treble. */
function saturator(ctx, amount, oversample = '2x') {
  const ws = ctx.createWaveShaper();
  ws.curve = warmCurve(amount);
  ws.oversample = oversample;
  return ws;
}

// ---------- filters ----------

const lerp = (a, b, x) => a + (b - a) * x;
/** Three formants of the mouth shapes the vocal filter goes through as it opens: u, o, a, e, i. */
const MOUTH = [[330, 780, 2300], [480, 900, 2450], [780, 1250, 2600], [480, 1850, 2650], [300, 2250, 3050]];
export function mouthAt(cutoff) {
  const x = clamp(Math.log(cutoff / 200) / Math.log(9000 / 200), 0, 1) * (MOUTH.length - 1);
  const i = Math.min(MOUTH.length - 2, Math.floor(x));
  return MOUTH[i].map((f, n) => lerp(f, MOUTH[i + 1][n], x - i));
}

/**
 * The filter of a voice: { in, out, cells }. Each cell is a biquad with `at(cutoff)`, where it stands for
 * a cutoff, and `q(resonance)`.
 */
function filterOf(ctx, s, c) {
  const cells = [];
  const cell = (type, at, q, slow) => {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.Q.value = q(s.resonance);
    node.Q.automationRate = node.gain.automationRate = 'k-rate';
    if (slow) node.frequency.automationRate = node.detune.automationRate = 'k-rate';
    cells.push({ node, at, q });
    return node;
  };
  const same = (x) => x;
  const chain = (...nodes) => { nodes.reduce((a, b) => a.connect(b)); return { in: nodes[0], out: nodes.at(-1), cells }; };
  const band = s.filterType === 'bandpass';
  const push = c.push > 0.01 ? [saturator(ctx, c.push)] : [];
  switch (c.filter) {
    case 'escalera': {
      // Two cells of a four-pole ladder. The peak sits in the second one, after the saturation.
      const a = cell(s.filterType, same, (r) => (band ? r * 0.7 : -5.3 + r * 0.25));
      const b = cell(s.filterType, same, (r) => (band ? r : 2.3 + (r - 0.7) * 1.05));
      return chain(a, ...push, b);
    }
    case 'acido': {
      const a = cell('lowpass', (f) => f * 1.12, () => -3);
      const b = cell('lowpass', same, (r) => 3 + r * 1.25);
      const low = cell('highpass', () => 45, () => 0, true);
      // The peak squashes itself: louder resonance, never a whistle that runs away.
      return chain(a, b, saturator(ctx, 0.25 + c.push * 0.75), low);
    }
    case 'vocal': {
      const input = ctx.createGain();
      const out = ctx.createGain();
      const levels = [1.5, 1, 0.7];
      levels.forEach((level, n) => {
        const f = cell('bandpass', (x) => mouthAt(x)[n], (r) => 4 + n * 2 + r * 0.6);
        const g = ctx.createGain();
        g.gain.value = level * 1.7;
        input.connect(f).connect(g).connect(out);
      });
      const body = cell('lowpass', () => 260, () => 0, true);
      const g = ctx.createGain();
      g.gain.value = 0.7;
      input.connect(body).connect(g).connect(out);
      return { in: input, out, cells };
    }
    case 'fase': {
      const input = ctx.createGain();
      const out = ctx.createGain();
      out.gain.value = 0.62;
      input.connect(out);
      const steps = [0.35, 0.8, 1.9, 4.4].map((k) => cell('allpass', (f) => f * k, (r) => 0.35 + r * 0.12));
      [input, ...steps, out].reduce((a, b) => a.connect(b));
      return { in: input, out, cells };
    }
    default:
      return chain(...push, cell(s.filterType, same, same));
  }
}

// ---------- the voice ----------

const TAIL = 2; // releases ring until −70 dB before their nodes stop
const BIPOLAR = new Set(['lfo1', 'lfo2', 'nota', 'azar']);
const last = new WeakMap(); // track input → the note before, for glides and for sounds of one voice

/** Force between soft and hard, centred where notes are written by default. */
const forceOf = (vel) => vel - 0.8;

export function startCrafted(ctx, s, midi, time, velocity, dest, home, syl, buffers, { noiseSource, startVoice, voiceHandle, voiceLfo }) {
  const c = craftOf(s);
  const vel = clamp(velocity, 0.05, 1, 0.8);
  const luck = () => rand() * 2 - 1;
  const life = c.drift;
  // What makes this note different from the next one.
  const own = { cents: luck() * life * 6, open: luck() * life * 300, level: 1 + luck() * life * 0.12, pace: 1 + luck() * life * 0.3, azar: luck() };
  const pitch = midi + 12 * s.octave;
  const freq = midiToHz(pitch);
  const nodes = [];
  const oscs = [];
  const track = (n) => { oscs.push(n); nodes.push(n); };
  const extra = (n) => nodes.push(n);
  const gain = (value) => { const g = ctx.createGain(); g.gain.value = value; return g; };

  const before = last.get(home);
  const joined = before && before.time < time && before.end > time - 0.03;
  const state = { freq, time, end: Infinity, voice: null };
  last.set(home, state);
  if (c.solo && before && before.end > time - 0.03) before.voice?.kill(Math.max(time, before.time + 0.004));

  // ---------- signal path ----------
  const mix = gain(1);
  const box = filterOf(ctx, s, c);
  if (s.drive > 0.01) {
    // What is above the ear only folds back as noise when it is distorted.
    const smooth = ctx.createBiquadFilter();
    smooth.type = 'lowpass';
    smooth.frequency.value = 13000;
    smooth.Q.value = -3;
    mix.connect(smooth).connect(saturator(ctx, s.drive, '4x')).connect(gain(1 - s.drive * 0.5)).connect(box.in);
  } else mix.connect(box.in);
  const vca = gain(0);
  box.out.connect(vca);

  const shapes = []; // [{ param, scale }]: what «Forma» moves on this engine
  const moves = {};
  const string = s.engine === 'pluck' || s.engine === 'guitar';
  const throatOf = s.engine === 'vocal';
  const source = {
    ctx, s, craft: c, midi, freq, time, vel, dest: home, mix, buffers, syl, joined: joined ? before : null, luck, own, shapes, moves, folds: false, scale: 1, onRelease: undefined,
    free: (shape) => freeWave(ctx, shape), track, tune: (n) => oscs.push(n), extra, noise: (seconds, loop) => noiseSource(ctx, time, seconds, loop),
    wantsShape: c.mods.some((m) => m.to === 'shape' && Math.abs(m.amount) > 0.005),
  };
  const make = { subtractive: classic, guitar: strings, pluck: strings, madera: bars, vocal: throat, horizonte: (v) => horizonte(v, startVoice, voiceLfo) }[s.engine ?? 'subtractive'] ?? NOVA_SOURCES[s.engine];
  const copies = Math.max(1, Math.round(c.uni));
  if (copies < 2) make(source);
  else {
    const releases = [];
    for (let i = 0; i < copies; i++) {
      const x = (i / (copies - 1)) * 2 - 1;
      const pan = ctx.createStereoPanner();
      pan.pan.value = x * Math.min(1, c.uniWide * 1.2);
      const level = gain(1.1 / Math.sqrt(copies));
      level.connect(pan).connect(mix);
      const cents = x * (3 + c.uniWide * 16);
      const add = (n) => { if (n.detune) n.detune.value += cents; track(n); };
      const one = { ...source, mix: level, copy: i, copies, track: add, onRelease: undefined };
      make(one);
      if (one.onRelease) releases.push(one.onRelease);
      for (const key of ['level', 'late', 'release']) source[key] = one[key] ?? source[key];
    }
    source.onRelease = (at) => releases.forEach((f) => f(at));
  }
  if (s.sub > 0.01 && !string && !throatOf) {
    const o = ctx.createOscillator();
    o.frequency.value = freq / 2;
    o.connect(gain(s.sub)).connect(mix);
    o.start(time);
    track(o);
  }
  if (s.noise > 0.01 && !throatOf) {
    const n = noiseSource(ctx, time, 30, true);
    n.connect(gain(s.noise * 0.6)).connect(mix);
    nodes.push(n);
  }

  // ---------- matrix ----------
  const constants = { fuerza: vel, nota: clamp((midi - 60) / 24, -1, 1), azar: own.azar };
  const made = {};
  const signals = {
    lfo1: () => { const o = ctx.createOscillator(); o.type = s.lfoWave; o.frequency.value = s.lfoRate; o.start(time); nodes.push(o); return o; },
    lfo2: () => {
      const node = signal({ ctx, time, extra }, c.lfo2Wave, hertz(c.lfo2Rate, c.lfo2Sync, s.bpm));
      if (c.lfo2Fade < 0.01) return node;
      const fade = gain(0);
      fade.gain.setValueAtTime(0, time);
      fade.gain.linearRampToValueAtTime(1, time + c.lfo2Fade);
      return node.connect(fade);
    },
    env: () => {
      const e = steady(0);
      e.offset.setValueAtTime(0, time);
      e.offset.linearRampToValueAtTime(1, time + c.envA);
      e.offset.setTargetAtTime(c.envS, time + c.envA, c.envD / 3);
      endings.push((at) => { hold(e.offset, at); e.offset.setTargetAtTime(0, at, c.envR / 3); });
      return e;
    },
    rueda: () => dial('wheel'),
    presion: () => dial('press'),
  };
  const endings = [];
  function steady(value) {
    const n = ctx.createConstantSource();
    n.offset.value = value;
    n.start(time);
    nodes.push(n);
    return n;
  }
  function dial(key) {
    const n = steady(c[key]);
    moves[`craft.${key}`] = (x, at, glide) => n.offset.setTargetAtTime(x, at, glide);
    return n;
  }
  const from = (id) => (made[id] ??= signals[id]());

  let cents = own.cents;
  let opened = own.open + c.track * (midi - 60) * 100 + c.velTone * forceOf(vel) * 3200;
  let rest = 1; // level when every modulation of level is at its lowest
  let still = 1; // constants that act on the level
  let side = 0;
  const reach = { pitch: [], cutoff: [], resonance: [], level: [], pan: [], shape: [] };
  for (const { from: id, to, amount: raw, via } of c.mods) {
    if (Math.abs(raw) < 0.005 || (to === 'shape' && !shapes.length)) continue;
    let amount = to === 'pitch' ? Math.sign(raw) * raw * raw : raw;
    if (via === 'fuerza') amount *= vel;
    const wheel = via && via !== 'fuerza' ? from(via) : null;
    const fixed = id in constants;
    if (fixed && !wheel) {
      const x = constants[id] * amount;
      if (to === 'pitch') { cents += x * 1200; continue; }
      if (to === 'cutoff') { opened += x * 4800; continue; }
      if (to === 'level') { still *= Math.max(0, amount > 0 ? 1 - amount + amount * (BIPOLAR.has(id) ? (constants[id] + 1) / 2 : constants[id]) : 1 + x); continue; }
      if (to === 'pan') { side += x; continue; }
    }
    if (to === 'level') {
      // Whatever moves the level moves it down from full, so a patch never gets louder than it was levelled at.
      const deep = Math.abs(amount) / (BIPOLAR.has(id) ? 2 : 1);
      rest *= !BIPOLAR.has(id) && amount < 0 ? 1 : 1 - deep;
      amount = Math.sign(amount) * deep;
    }
    reach[to].push([fixed ? (made.one ??= steady(1)) : from(id), fixed ? constants[id] * amount : amount, wheel]);
  }
  /** Bring the modulations of a target to its parameters. */
  const wire = (to, scale, connect) => {
    for (const [node, amount, wheel] of reach[to]) {
      const g = gain(wheel ? 0 : amount * scale);
      if (wheel) wheel.connect(gain(amount * scale)).connect(g.gain);
      node.connect(g);
      connect(g);
    }
  };

  // ---------- filter ----------
  const vocalBox = c.filter === 'vocal';
  const swing = 1 + 14 * s.envAmount * clamp(1 + c.velTone * forceOf(vel) * 1.6, 0.05, 1.5);
  const bend = 2 ** (clamp(opened, -7200, 7200) / 1200);
  const resting = clamp(s.cutoff * bend, 40, 20000);
  const top = Math.min(20000, resting * swing);
  for (const { node, at } of box.cells) {
    node.frequency.setValueAtTime(clamp(at(top), 20, 20000), time);
    node.frequency.setTargetAtTime(clamp(at(resting), 20, 20000), time, Math.max(0.01, (s.filterDecay * own.pace) / 2));
  }
  const cuts = box.cells.filter(({ node, at }) => at(400) !== at(4000) && node.detune);
  moves.cutoff = (x, at, glide) => {
    for (const { node, at: place } of cuts) node.detune.setTargetAtTime(vocalBox ? 1200 * Math.log2(place(x * bend) / place(resting)) : 1200 * Math.log2(x / s.cutoff), at, glide);
  };
  moves.resonance = (x, at, glide) => { for (const { node, q } of box.cells) node.Q.setTargetAtTime(q(x), at, glide); };
  wire('cutoff', vocalBox ? 1200 : 4800, (g) => { for (const { node } of cuts) g.connect(node.detune); });
  wire('resonance', 18, (g) => { for (const { node, q } of box.cells) if (q(9) !== q(1)) g.connect(node.Q); });
  wire('shape', 1, (g) => { for (const { param, scale } of shapes) { if (scale === 1) g.connect(param); else g.connect(gain(scale)).connect(param); } });

  // ---------- level and place ----------
  let out = vca;
  const old = s.lfoDepth > 0.001 ? s.lfoTarget : null;
  if (reach.level.length || old === 'amp') {
    const g = gain(rest * (old === 'amp' ? 1 - s.lfoDepth * 0.5 : 1));
    out.connect(g);
    out = g;
    wire('level', 1, (x) => x.connect(g.gain));
    if (old === 'amp') from('lfo1').connect(gain(s.lfoDepth * 0.5)).connect(g.gain);
  }
  if (reach.pan.length || old === 'pan' || Math.abs(side) > 0.01) {
    const p = ctx.createStereoPanner();
    p.pan.value = clamp(side, -1, 1);
    out.connect(p);
    out = p;
    wire('pan', 1, (x) => x.connect(p.pan));
    if (old === 'pan') from('lfo1').connect(gain(s.lfoDepth)).connect(p.pan);
  }
  out.connect(dest);

  // ---------- pitch ----------
  const tuned = oscs.filter((n) => n.detune);
  const glide = c.glide > 0.004 && before && before.freq !== freq && (!c.solo || joined) && !throatOf && s.engine !== 'grave' ? 1200 * Math.log2(before.freq / freq) : 0;
  for (const n of tuned) {
    const base = n.detune.value + cents;
    n.detune.value = base;
    if (n.detune.automationRate === 'a-rate') try { n.detune.automationRate = 'k-rate'; } catch { /* buffers fix their own rate */ }
    if (glide) {
      n.detune.setValueAtTime(base + glide, time);
      n.detune.linearRampToValueAtTime(base, time + c.glide);
    }
  }
  wire('pitch', 1200, (g) => { for (const n of tuned) g.connect(n.detune); });
  if (life > 0.02 && tuned.length) {
    // Slow wandering, the same for the whole note: the parts of a stack already move against each other.
    signal({ ctx, time, extra }, 'random', 0.9 + rand() * 0.8).connect(made.drift = gain(life * 5));
    for (const n of tuned) made.drift.connect(n.detune);
  }
  if (old === 'pitch') { const g = gain(s.lfoDepth * 100); from('lfo1').connect(g); for (const n of tuned) g.connect(n.detune); }
  if (old === 'cutoff') { const g = gain(s.lfoDepth * (vocalBox ? 800 : 2400)); from('lfo1').connect(g); for (const { node } of cuts) g.connect(node.detune); }

  // ---------- envelope ----------
  const legato = c.solo && joined;
  const attack = Math.max(0.003, s.attack * own.pace * (legato ? 0.5 : 1));
  const peak = (throatOf ? 0.32 : 0.2) * s.level * still * own.level * (1 - s.velSens + s.velSens * vel) * (source.level ?? 1);
  const from0 = time + (source.late ?? 0);
  vca.gain.setValueAtTime(0, time);
  if (source.late) vca.gain.setValueAtTime(0, from0);
  vca.gain.linearRampToValueAtTime(peak, from0 + attack);
  if (!string) vca.gain.setTargetAtTime(peak * s.sustain, from0 + attack, Math.max(0.005, (s.decay * own.pace) / 3));

  const voice = voiceHandle(vca.gain, nodes, time, Math.max(0.02, source.release ?? s.release), {
    onRelease: (end) => { state.end = end; source.onRelease?.(end); for (const f of endings) f(end); }, tuned: tuned.length ? tuned : oscs, tail: TAIL,
  });
  voice.parts = { vcf: box.cells[0].node, tuned, out };
  voice.moves = moves;
  state.voice = voice;
  return voice;
}

function hold(param, at) {
  if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(at);
  else param.cancelScheduledValues(at);
}

/** The two oscillators of «Clásico», each one starting anywhere in its cycle. */
function classic(v) {
  const { ctx, s, freq, time, mix } = v;
  [[s.wave, freq, -s.detune / 2, 1 - s.oscMix * 0.9, -s.width, -0.9], [s.wave2, freq * 2 ** (s.osc2Semi / 12), s.detune / 2 + s.osc2Fine, 0.1 + s.oscMix * 0.9, s.width, 0.9]].forEach(([shape, f, cents, level, side, scale]) => {
    if (level < 0.11 && !v.wantsShape) return;
    const o = ctx.createOscillator();
    const wave = v.free(shape);
    if (typeof wave === 'string') o.type = wave;
    else o.setPeriodicWave(wave);
    o.frequency.value = f;
    o.detune.value = cents;
    const g = ctx.createGain();
    g.gain.value = level;
    v.shapes.push({ param: g.gain, scale });
    o.connect(g);
    if (Math.abs(side) > 0.01) {
      const p = ctx.createStereoPanner();
      p.pan.value = side;
      g.connect(p).connect(mix);
    } else g.connect(mix);
    o.start(time);
    v.track(o);
  });
}
