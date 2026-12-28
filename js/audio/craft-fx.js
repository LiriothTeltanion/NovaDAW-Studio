// Effects that travel inside a sound (`synth.craft.fx`): warmth, ensemble, tape echo and room.
// They are modules of the track strip like the ones in engine.js and only exist while a sound uses them.
import { craftFxOf } from '../craft.js';
import { rngFrom } from '../rand.js';
import { clamp } from '../util.js';

const ECHO_BEATS = { '1/16': 0.25, '1/8': 0.5, '1/8.': 0.75, '1/4': 1, '1/4.': 1.5, '1/2': 2 };

const gain = (ctx, value) => { const g = ctx.createGain(); g.gain.value = value; return g; };
const biquad = (ctx, type, frequency, q, db) => {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  if (q !== undefined) f.Q.value = q;
  if (db !== undefined) f.gain.value = db;
  return f;
};
const chain = (...nodes) => { nodes.reduce((a, b) => a.connect(b)); return nodes; };

// ---------- saturation ----------

const curves = {
  cinta: (x) => Math.tanh(1.1 * x) / Math.tanh(1.1),
  valvula: (x) => { const y = x + 0.18; const zero = Math.tanh(0.18 * 1.4); return (Math.tanh(1.4 * y) - zero) / (Math.tanh(1.4 * 1.18) - zero); },
  duro: (x) => { const y = 1.7 * x; return Math.abs(y) < 0.6 ? y / 0.95 : (Math.sign(y) * (0.6 + 0.35 * Math.tanh((Math.abs(y) - 0.6) / 0.35))) / 0.95; },
};
const drawn = new Map();
const WIDE = 4; // the curve covers ±4 so that loud chords do not hit its edge
/** Each curve lets quiet sounds through at the level they had: warmth must not win just by being louder. */
const curveOf = (type) => {
  if (!drawn.has(type)) {
    const slope = (curves[type](1e-3) - curves[type](-1e-3)) / 2e-3;
    drawn.set(type, Float32Array.from({ length: 8193 }, (_, i) => curves[type](clamp((i / 4096 - 1) * WIDE, -WIDE, WIDE)) / slope));
  }
  return drawn.get(type);
};
const pushOf = (x) => 1 + 7 * x * x + x;
const warm = {
  build(ctx) {
    const push = gain(ctx, 1);
    const shaper = ctx.createWaveShaper();
    shaper.oversample = '4x';
    const bump = biquad(ctx, 'peaking', 95, 0.8, 0);
    const air = biquad(ctx, 'highshelf', 6500, 0.7, 0);
    const trim = gain(ctx, 1);
    chain(push, shaper, bump, air, trim);
    return { in: push, out: trim, push, shaper, bump, air, trim };
  },
  set(m, fx, set) {
    if (m.type !== fx.warmType) m.shaper.curve = curveOf(fx.warmType);
    m.type = fx.warmType;
    set(m.bump.gain, fx.warmType === 'cinta' ? 2.5 * fx.warm : 0);
    set(m.air.gain, (fx.warmTone - 0.5) * 14 - (fx.warmType === 'cinta' ? 4 * fx.warm : 0));
  },
  // Near zero the sound stays in the straight part of the curve: a lane that starts at 0 % starts clean.
  amount: (m, x) => { const ease = 0.1 + 0.9 * Math.min(1, x / 0.08); return [[m.push.gain, (pushOf(x) * ease) / WIDE], [m.trim.gain, pushOf(x) ** -0.85 / ease]]; },
};

// ---------- ensemble ----------

const thirds = new WeakMap();
/** The same sine a third of a turn later each time. */
function third(ctx, n) {
  if (!thirds.has(ctx)) thirds.set(ctx, [0, 1, 2].map((k) => ctx.createPeriodicWave(new Float32Array([0, Math.sin((2 * Math.PI * k) / 3)]), new Float32Array([0, Math.cos((2 * Math.PI * k) / 3)]), { disableNormalization: true })));
  return thirds.get(ctx)[n];
}
const wide = {
  build(ctx) {
    const input = gain(ctx, 1);
    const out = gain(ctx, 1);
    const dry = gain(ctx, 1);
    const wet = gain(ctx, 0);
    const lfos = [];
    input.connect(dry).connect(out);
    // Three lines that drift a third of a turn apart: thick, and with no beat of their own.
    [-0.85, 0, 0.85].forEach((side, n) => {
      const line = ctx.createDelay(0.06);
      line.delayTime.value = 0.011 + n * 0.0035;
      for (const [ratio, depth] of [[1, 0.0021], [7.3, 0.00028]]) {
        const lfo = ctx.createOscillator();
        lfo.setPeriodicWave(third(ctx, n));
        lfo.ratio = ratio;
        lfo.connect(gain(ctx, depth)).connect(line.delayTime);
        lfo.start();
        lfos.push(lfo);
      }
      const p = ctx.createStereoPanner();
      p.pan.value = side;
      input.connect(line).connect(p).connect(wet);
    });
    wet.connect(out);
    return { in: input, out, dry, wet, lfos, dispose: () => lfos.forEach((l) => l.stop()) };
  },
  set(m, fx, set) { for (const l of m.lfos) set(l.frequency, fx.wideRate * l.ratio); },
  amount: (m, x) => [[m.dry.gain, 1 - 0.4 * x], [m.wet.gain, 0.62 * x]],
};

// ---------- tape echo ----------

const echo = {
  build(ctx) {
    const input = gain(ctx, 1);
    const out = gain(ctx, 1);
    const wet = gain(ctx, 0);
    input.connect(out);
    const lfos = [[0.55, 0.0011], [5.7, 0.00012]].map(([rate, depth]) => {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = rate;
      const g = gain(ctx, depth);
      lfo.connect(g);
      lfo.start();
      return { lfo, g, depth };
    });
    // Two heads that answer each other, left and right.
    // The browser visits the connections of one input in any order, and where it enters a loop decides whether an
    // echo lands a block earlier or later. The inputs of a merger have a fixed order: every export is the same.
    const order = ctx.createChannelMerger(2);
    const apart = ctx.createChannelSplitter(2);
    order.connect(apart);
    const heads = [-0.75, 0.75].map((side, i) => {
      const line = ctx.createDelay(4);
      const tone = biquad(ctx, 'lowpass', 3500, -3);
      const thin = biquad(ctx, 'highpass', 130, -3);
      const tape = ctx.createWaveShaper();
      tape.curve = curveOf('cinta');
      const level = gain(ctx, 1 / WIDE);
      const back = gain(ctx, 0.35);
      const p = ctx.createStereoPanner();
      p.pan.value = side;
      chain(line, tone, thin, level, tape).at(-1).connect(order, 0, i);
      apart.connect(p, i).connect(wet);
      tape.connect(back);
      for (const { g } of lfos) g.connect(line.delayTime);
      return { line, tone, back };
    });
    const mono = gain(ctx, 0.7);
    mono.channelCount = 1;
    mono.channelCountMode = 'explicit';
    input.connect(mono).connect(heads[0].line);
    heads[0].back.connect(heads[1].line);
    heads[1].back.connect(heads[0].line);
    wet.connect(out);
    return { in: input, out, wet, heads, lfos, dispose: () => lfos.forEach((l) => l.lfo.stop()) };
  },
  set(m, fx, set, { bpm = 120 } = {}) {
    const seconds = clamp((ECHO_BEATS[fx.echoTime] * 60) / bpm, 0.02, 3.9);
    for (const { g, depth } of m.lfos) set(g.gain, depth * fx.echoWow * 2.5);
    m.heads.forEach((h) => {
      set(h.line.delayTime, seconds);
      set(h.tone.frequency, 700 * 14 ** fx.echoTone);
      set(h.back.gain, fx.echoBack);
    });
  },
  amount: (m, x) => [[m.wet.gain, 0.95 * x]],
};

// ---------- rooms ----------

/** early: how much of the first reflections; pre: seconds before the tail; from/to: brightness at both ends; power: shape of the decay. */
const ROOM = {
  sala: { early: 0.7, pre: 0.006, from: 0.85, to: 0.35, power: 2.6, low: 140 },
  placa: { early: 0, pre: 0.001, from: 0.97, to: 0.7, power: 2.2, low: 220 },
  catedral: { early: 0.35, pre: 0.03, from: 0.7, to: 0.16, power: 2.4, low: 110 },
  abismo: { early: 0, pre: 0.02, from: 0.42, to: 0.07, power: 1.5, low: 45, swell: 0.25 },
  inversa: { early: 0, pre: 0, from: 0.6, to: 0.85, power: 0, low: 160 },
};
const rooms = new Map();
/** Impulse of a room, made in place: reflections, then noise in two independent channels that loses treble as it fades. */
export function roomImpulse(ctx, type, seconds, tone) {
  const sr = ctx.sampleRate;
  const size = Math.max(0.25, Math.round(seconds * 4) / 4);
  const light = Math.round(tone * 10) / 10;
  const key = [sr, type, size, light].join();
  if (rooms.has(key)) return rooms.get(key);
  const r = ROOM[type];
  const pre = Math.round(sr * r.pre);
  const length = Math.round(sr * size);
  const buffer = ctx.createBuffer(2, length + pre, sr);
  const bright = (x) => clamp((r.from + (r.to - r.from) * Math.sqrt(x)) * (0.45 + 1.1 * light), 0.03, 1);
  let power = 0;
  for (let c = 0; c < 2; c++) {
    const random = rngFrom(911 + c * 37 + type.length);
    const y = buffer.getChannelData(c);
    let lp = 0;
    let hp = 0;
    const cut = 1 - Math.exp((-2 * Math.PI * r.low) / sr);
    for (let i = 0; i < length; i++) {
      const x = i / length;
      lp += bright(x) * (random() * 2 - 1 - lp);
      hp += cut * (lp - hp);
      const shape = type === 'inversa' ? Math.min(1, x * 1.05) ** 2.4 * Math.min(1, (length - i) / (sr * 0.012)) : (1 - x) ** r.power * Math.exp(-3.2 * x) * (r.swell ? Math.min(1, x / r.swell * 4) : Math.min(1, i / 90));
      y[i + pre] = (lp - hp) * shape;
    }
    for (let k = 0; k < 9 && r.early; k++) {
      const at = Math.round(sr * (0.004 + (0.004 + 0.012 * random()) * (k + 1) * Math.min(1.6, 0.5 + size / 4)));
      if (at < y.length) y[at] += r.early * (random() < 0.5 ? -1 : 1) * 0.8 ** k;
    }
    for (const x of y) power += x * x;
  }
  // Same energy for every room: changing it moves the space, not the volume.
  const g = 1 / Math.sqrt(power / 2);
  for (let c = 0; c < 2; c++) { const y = buffer.getChannelData(c); for (let i = 0; i < y.length; i++) y[i] *= g; }
  if (rooms.size >= 10) rooms.delete(rooms.keys().next().value);
  rooms.set(key, buffer);
  return buffer;
}
const room = {
  build(ctx) {
    const input = gain(ctx, 1);
    const out = gain(ctx, 1);
    const wet = gain(ctx, 0);
    const space = ctx.createConvolver();
    space.normalize = false;
    input.connect(out);
    chain(input, space, wet, out);
    return { in: input, out, wet, space };
  },
  set(m, fx) {
    const impulse = roomImpulse(m.wet.context, fx.roomType, fx.roomSize, fx.roomTone);
    if (m.impulse !== impulse) m.space.buffer = impulse;
    m.impulse = impulse;
  },
  amount: (m, x) => [[m.wet.gain, 0.85 * x]],
};

const out = {
  build: (ctx) => { const g = gain(ctx, 1); return { in: g, out: g }; },
  set() {},
  amount: (m, db) => [[m.out.gain, 10 ** (db / 20)]],
};

/** The effects as strip modules, by the name of the setting that says how much of each there is. */
export const CRAFT_MODULES = Object.fromEntries(Object.entries({ warm, wide, echo, room, out }).map(([id, fx]) => [id, {
  needed: (t, at) => Math.abs(t.synth?.craft?.fx?.[id] ?? 0) >= 0.005 || Boolean(at?.moved?.has(id)),
  build: fx.build,
  set(m, t, set, at) {
    const settings = craftFxOf(t.synth);
    fx.set(m, settings, set, at);
    for (const [param, value] of fx.amount(m, settings[id])) set(param, value);
  },
  amount: fx.amount,
}]));
