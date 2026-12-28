// Audio graph.
//
// Track strip:  input → [filter] → [drive] → [amp + cabinet] → [crusher] → [chorus] → [effects of the sound] → [comp] → duck
//                     → [EQ] → fader → pan → bus          fader ├→ reverb send
//                                                               └→ delay send
//                     A track inside a group goes to the strip of the group instead of the bus.
// Master:       bus → EQ → push → compressor → limiter → soft clipper → master → analyser → out
//
// Modules in brackets only exist while a track uses them: an idle compressor or oversampled
// shaper costs as much as a busy one, and a song has a dozen tracks.
import { rngFrom } from '../rand.js';
import { clamp } from '../util.js';
import { CRAFT_MODULES } from './craft-fx.js';
import { driveCurve } from './instruments.js';
import { sway } from './sway.js';
import { macroOf, MACRO_PARAMS, onTrack } from '../macros.js';
import { isMixerParam, parseTarget } from '../project.js';
import { groupById, groupsOf, heardLevel, usesComp } from '../groups.js';
import { autoMakeup, CUT_Q, highCutOn, lowCutOn } from '../eq.js';

const RAMP = 0.015;
/** Look-ahead that Chromium's compressor adds; tracks without one are delayed the same amount. */
const COMP_LATENCY = 0.006;
const crushCache = new Map();
const clipCache = new Map();
const ampCache = new Map();

/** Stereo impulse response: short pre-delay, then noise that decays and gets darker, like a real room. */
export function makeImpulse(ctx, seconds, decay = 3) {
  const sr = ctx.sampleRate;
  const pre = Math.floor(sr * 0.012);
  const length = Math.max(1, Math.floor(sr * seconds));
  const buffer = ctx.createBuffer(2, length + pre, sr);
  for (let c = 0; c < 2; c++) {
    const random = rngFrom(4409 + c);
    const data = buffer.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const x = i / length;
      const bright = 0.85 - 0.7 * Math.sqrt(x);
      lp += bright * (random() * 2 - 1 - lp);
      data[i + pre] = lp * (1 - x) ** decay * Math.min(1, i / 60);
    }
  }
  return buffer;
}

/** Staircase curve that reduces bit depth (0 = clean, 1 = about 3 bits). */
function crushCurve(amount) {
  const key = Math.round(clamp(amount, 0, 1) * 50);
  let curve = crushCache.get(key);
  if (!curve) {
    curve = new Float32Array(4096);
    const levels = 2 ** (16 - (key / 50) * 13);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = key === 0 ? x : Math.round(x * levels) / levels;
    }
    crushCache.set(key, curve);
  }
  return curve;
}

/** tanh soft clip that never exceeds `ceiling` (linear) and stays transparent at low levels. */
function softClipCurve(ceiling) {
  let curve = clipCache.get(ceiling);
  if (!curve) {
    curve = new Float32Array(4096);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1; // WaveShaper maps its input range −1..1 onto the curve
      curve[i] = Math.abs(x) < 0.7 * ceiling ? x : Math.sign(x) * (0.7 * ceiling + 0.3 * ceiling * Math.tanh((Math.abs(x) - 0.7 * ceiling) / (0.3 * ceiling)));
    }
    clipCache.set(ceiling, curve);
  }
  return curve;
}

/** Level before the hardest curve that sounds like a softer one. */
const ampPush = (amount) => 18 ** (amount - 1);

/** Valve-style curve: the positive half saturates earlier, which adds even harmonics. */
function ampCurve(amount) {
  const key = Math.round(amount * 50);
  let curve = ampCache.get(key);
  if (!curve) {
    curve = new Float32Array(8192);
    const gain = 4 * 18 ** (key / 50);
    const shape = (x) => (x >= 0 ? Math.tanh(gain * x) * 0.92 : Math.tanh(gain * 0.8 * x));
    for (let i = 0; i < curve.length; i++) curve[i] = shape((i / (curve.length - 1)) * 2 - 1);
    ampCache.set(key, curve);
  }
  return curve;
}

function biquad(ctx, type, frequency, { q, gain } = {}) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = frequency;
  if (q) f.Q.value = q;
  if (gain) f.gain.value = gain;
  return f;
}

function chain(...nodes) {
  for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
  return { in: nodes[0], out: nodes[nodes.length - 1] };
}

const cutModule = (type, on, param) => ({
  needed: on,
  build(ctx) {
    const nodes = CUT_Q.map((q) => { const f = biquad(ctx, type, 1000); f.Q.value = q; return f; });
    return { ...chain(...nodes), nodes };
  },
  set(m, t, set) { for (const f of m.nodes) set(f.frequency, t.fx[param]); },
});

/**
 * Insert modules: how to build each one, when it is needed and how to set it. `t` is a track or a
 * group; `at` says where the strip is: { group, late } (see `stage`).
 */
const MODULES = {
  filter: {
    needed: (t) => t.fx.filterType !== 'off',
    build: (ctx) => { const node = ctx.createBiquadFilter(); return { in: node, out: node, node }; },
    set(m, t, set) {
      m.node.type = t.fx.filterType;
      set(m.node.frequency, t.fx.filterFreq);
      set(m.node.Q, t.fx.filterQ);
    },
  },
  drive: {
    needed: (t) => t.fx.drive >= 0.01,
    build(ctx) {
      const shaper = ctx.createWaveShaper();
      shaper.oversample = '2x';
      const trim = ctx.createGain();
      return { ...chain(shaper, trim), shaper, trim };
    },
    set(m, t, set) {
      const key = Math.round(t.fx.drive * 100);
      if (key !== m.key) m.shaper.curve = driveCurve(t.fx.drive);
      m.key = key;
      set(m.trim.gain, 1 - t.fx.drive * 0.45);
    },
  },
  amp: {
    needed: (t, at) => t.fx.amp >= 0.01 || Boolean(at.pedal),
    build(ctx) {
      const push = ctx.createGain();
      // Tighten the lows and push the mids before the distortion, then a 4×12-style cabinet after it.
      const shaper = ctx.createWaveShaper();
      shaper.oversample = '4x';
      const trim = ctx.createGain();
      return {
        ...chain(biquad(ctx, 'highpass', 105, { q: 0.7 }), biquad(ctx, 'peaking', 850, { q: 0.7, gain: 6 }), push, shaper,
          biquad(ctx, 'highpass', 75, { q: 0.8 }), biquad(ctx, 'peaking', 420, { q: 0.9, gain: -5 }), biquad(ctx, 'peaking', 2600, { q: 0.9, gain: 4 }),
          biquad(ctx, 'lowpass', 5200, { q: 0.8 }), biquad(ctx, 'lowpass', 6200, { q: 0.6 }), trim),
        shaper, trim, push,
      };
    },
    set(m, t, set, at) {
      // Under automation the hardest curve stays and what moves is the level that reaches it: the same
      // sound, and a value that can be written ahead of time.
      const amount = at.pedal ? 1 : t.fx.amp;
      const key = Math.round(amount * 50);
      if (key !== m.key) m.shaper.curve = ampCurve(amount);
      m.key = key;
      set(m.push.gain, at.pedal ? ampPush(t.fx.amp) : 1);
      set(m.trim.gain, 0.2);
    },
  },
  crush: {
    needed: (t) => t.fx.crush >= 0.01,
    build: (ctx) => { const node = ctx.createWaveShaper(); return { in: node, out: node, node }; },
    set(m, t) {
      const key = Math.round(t.fx.crush * 50);
      if (key !== m.key) m.node.curve = crushCurve(t.fx.crush);
      m.key = key;
    },
  },
  chorus: {
    needed: (t) => t.fx.chorus >= 0.01,
    build(ctx) {
      const input = ctx.createGain();
      const out = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const delay = ctx.createDelay(0.05);
      delay.delayTime.value = 0.018;
      const depth = ctx.createGain();
      depth.gain.value = 0.004;
      depth.connect(delay.delayTime);
      const lfo = sway(ctx, depth);
      input.connect(dry).connect(out);
      input.connect(delay).connect(wet).connect(out);
      return { in: input, out, dry, wet, lfo, sways: [lfo], dispose: () => lfo.stop() };
    },
    set(m, t, set) {
      set(m.dry.gain, 1 - t.fx.chorus * 0.5);
      set(m.wet.gain, t.fx.chorus * 0.8);
      m.lfo.pace(t.fx.chorusRate, set);
    },
  },
  ...CRAFT_MODULES,
  comp: {
    needed: usesComp,
    build(ctx) {
      const comp = ctx.createDynamicsCompressor();
      comp.attack.value = 0.005;
      comp.release.value = 0.15;
      const trim = ctx.createGain();
      return { ...chain(comp, trim), comp, trim };
    },
    set(m, t, set) {
      const full = t.fx.compMode === 'full';
      set(m.comp.attack, full ? t.fx.compAttack : 0.005);
      set(m.comp.release, full ? t.fx.compRelease : 0.15);
      set(m.comp.knee, full ? t.fx.compKnee : 30);
      if (full) {
        const { compThreshold: threshold, compRatio: ratio, compKnee: knee } = t.fx;
        set(m.comp.threshold, threshold);
        set(m.comp.ratio, ratio);
        // Take back all of the hidden makeup: the make-up knob is the only gain left.
        set(m.trim.gain, 10 ** ((t.fx.compMakeup - autoMakeup({ threshold, ratio, knee })) / 20));
        return;
      }
      const threshold = -t.fx.comp * 30;
      const ratio = 1 + t.fx.comp * 7;
      set(m.comp.threshold, threshold);
      set(m.comp.ratio, ratio);
      // Chromium adds makeup gain ≈ 0.6 × the gain reduction at 0 dBFS; take most of it back.
      const makeupDb = -0.6 * threshold * (1 - 1 / ratio);
      set(m.trim.gain, 10 ** ((-0.75 * makeupDb) / 20));
    },
  },
  align: {
    needed: (t, at) => !at.group && !usesComp(t),
    build: (ctx) => { const node = ctx.createDelay(0.05); node.delayTime.value = COMP_LATENCY; return { in: node, out: node }; },
    set() {},
  },
  duck: {
    needed: () => true,
    build: (ctx) => { const node = ctx.createGain(); return { in: node, out: node, node }; },
    set() {},
  },
  eq: {
    needed: (t) => Math.abs(t.mixer.low) + Math.abs(t.mixer.mid) + Math.abs(t.mixer.high) > 0.05,
    build(ctx) {
      const low = biquad(ctx, 'lowshelf', 120);
      const mid = biquad(ctx, 'peaking', 1200, { q: 0.8 });
      const high = biquad(ctx, 'highshelf', 6000);
      return { ...chain(low, mid, high), low, mid, high };
    },
    set(m, t, set) {
      set(m.low.gain, t.mixer.low);
      set(m.mid.gain, t.mixer.mid);
      set(m.high.gain, t.mixer.high);
      set(m.low.frequency, t.fx.lowFreq);
      set(m.mid.frequency, t.fx.midFreq);
      set(m.mid.Q, t.fx.midQ);
      set(m.high.frequency, t.fx.highFreq);
    },
  },
  bell: {
    needed: (t) => Math.abs(t.fx.bell) > 0.05,
    build: (ctx) => { const node = biquad(ctx, 'peaking', 400); return { in: node, out: node, node }; },
    set(m, t, set) {
      set(m.node.gain, t.fx.bell);
      set(m.node.frequency, t.fx.bellFreq);
      set(m.node.Q, t.fx.bellQ);
    },
  },
  lowCut: cutModule('highpass', (t) => lowCutOn(t.fx), 'lowCut'),
  highCut: cutModule('lowpass', (t) => highCutOn(t.fx), 'highCut'),
  // Once a group compresses, whatever does not go through a group compressor waits for it.
  late: {
    needed: (t, at) => at.late,
    build: (ctx) => { const node = ctx.createDelay(0.05); node.delayTime.value = COMP_LATENCY; return { in: node, out: node }; },
    set() {},
  },
};
const MODULE_IDS = Object.keys(MODULES);

/** Which effect inside the sound a big control turns, or null. */
const effectOf = (t, param) => { const key = macroOf(t, param)?.[1][0] ?? ''; return key.startsWith('craft.fx.') ? key.slice(9) : null; };

function paramSetter(ctx, immediate) {
  const now = ctx.currentTime;
  return (param, value) => {
    if (immediate) param.value = value;
    else param.setTargetAtTime(value, now, RAMP);
  };
}

/** Optional equalizer stages of the master, the same modules the tracks use. */
const MASTER_EXTRA = ['bell', 'lowCut', 'highCut'];
const stage = (p, x, group) => {
  const compressing = groupsOf(p).some(usesComp);
  return { group, late: compressing && (group ? !usesComp(x) : !x.group), pedal: !group && pedalMoves(p, x), moved: group ? null : effectsMoved(p, x), bpm: p.bpm };
};
const automated = (p, target) => p.curves.some((c) => c.target === target) || Object.values(p.patterns).some((x) => x.automation.some((l) => l.target === target));
const pedalsOf = (t) => (t.type === 'synth' ? MACRO_PARAMS.map((param) => [param, macroOf(t, param)]).filter(([, m]) => m && onTrack(m)) : []);
/** Does something in the song automate the amplifier of this track? */
const pedalMoves = (p, t) => pedalsOf(t).some(([param, m]) => m[1][0] === 'fx.amp' && automated(p, `${t.id}.${param}`));
/** Effects inside the sound that the song automates: they have to be there even when they rest at zero. */
const effectsMoved = (p, t) => new Set(pedalsOf(t).filter(([param, m]) => m[1][0].startsWith('craft.') && automated(p, `${t.id}.${param}`)).map(([, m]) => m[1][0].split('.')[2]));

/** Master section from `input` to `output`. Returns its controls. */
export function buildMaster(ctx, project, input, output = ctx.destination) {
  const low = biquad(ctx, 'lowshelf', 120);
  const mid = biquad(ctx, 'peaking', 1000, { q: 0.8 });
  const high = biquad(ctx, 'highshelf', 7000);
  const push = ctx.createGain();
  const compressor = ctx.createDynamicsCompressor();
  compressor.knee.value = 8;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.2;
  const makeup = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.knee.value = 0;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.08;
  // Soft clipper after the limiter: catches the few overshoots so the export never passes −0.3 dBFS.
  const clipper = ctx.createWaveShaper();
  clipper.oversample = '4x';
  const volume = ctx.createGain();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  chain(input, low, mid, high, push, compressor, makeup, limiter, clipper, volume, analyser, output);
  let clipOn = null;
  let extra = [];
  function wireExtra(m) {
    const active = MASTER_EXTRA.filter((id) => MODULES[id].needed({ fx: m }));
    if (active.join() === extra.map((x) => x.id).join()) return;
    high.disconnect();
    for (const x of extra) x.out.disconnect();
    extra = active.map((id) => extra.find((x) => x.id === id) ?? { id, ...MODULES[id].build(ctx) });
    let from = high;
    for (const x of extra) { from.connect(x.in); from = x.out; }
    from.connect(push);
  }
  function apply(p, immediate, volumeBusy = false) {
    const set = paramSetter(ctx, immediate);
    const m = p.master;
    if (!volumeBusy) set(volume.gain, m.volume);
    set(push.gain, 10 ** (m.push / 20));
    const wantClip = m.push > 0 || m.limiter;
    if (wantClip !== clipOn) clipper.curve = wantClip ? softClipCurve(0.966) : null;
    clipOn = wantClip;
    set(low.gain, m.low);
    set(mid.gain, m.mid);
    set(high.gain, m.high);
    set(low.frequency, m.lowFreq);
    set(mid.frequency, m.midFreq);
    set(mid.Q, m.midQ);
    set(high.frequency, m.highFreq);
    wireExtra(m);
    for (const x of extra) MODULES[x.id].set(x, { fx: m }, set);
    set(compressor.threshold, m.compThreshold);
    set(compressor.ratio, m.compRatio);
    set(compressor.attack, m.compAttack);
    set(compressor.release, m.compRelease);
    set(compressor.knee, m.compKnee);
    set(makeup.gain, 10 ** (m.compMakeup / 20));
    set(limiter.threshold, m.limiter ? -1 : 0);
    set(limiter.ratio, m.limiter ? 20 : 1);
  }
  apply(project, true);
  return { apply, volume, analyser, limiter, compressor, tap: push };
}

/**
 * Build the mixer on any BaseAudioContext (live or offline).
 * @param {{ raw?: boolean, meters?: boolean }} options raw: skip the master section (stems and
 *   partial renders); meters: one analyser per track for the live mixer
 * @param {() => number} options.soloRest level of the other tracks during a solo; only while listening
 * @param {AudioNode} options.output where the master goes: the speakers, or the listening tools when live
 */
export function buildGraph(ctx, project, { raw = false, meters = false, output = ctx.destination, soloRest = () => 0 } = {}) {
  const bus = ctx.createGain();
  const master = raw ? null : buildMaster(ctx, project, bus, output);
  if (raw) bus.connect(ctx.destination);

  const reverbIn = ctx.createGain();
  const convolver = ctx.createConvolver();
  reverbIn.connect(convolver).connect(bus);

  const delayIn = ctx.createGain();
  const delay = ctx.createDelay(4);
  const feedback = ctx.createGain();
  const delayTone = biquad(ctx, 'lowpass', 3000);
  delayIn.connect(delay).connect(delayTone);
  delayTone.connect(feedback).connect(delay);
  delayTone.connect(bus);

  // Browsers put the reverb and the echo to sleep in a pause, at a moment that depends on when they tidy their
  // memory, and the next note then rang differently in each export. A source of silence keeps both awake.
  const silence = ctx.createConstantSource();
  silence.offset.value = 0;
  silence.connect(reverbIn);
  silence.connect(delayIn);
  silence.start();

  // Metronome and input monitoring bypass the mix so they never reach exports.
  const click = ctx.createGain();
  click.connect(ctx.destination);

  const strips = new Map();
  let reverbKey = null;
  let current = project;
  let watched = null; // strip whose spectrum is on screen
  let spectrum = null;

  function strip(id) {
    let s = strips.get(id);
    if (s) return s;
    const fader = ctx.createGain();
    const pan = ctx.createStereoPanner();
    const reverb = ctx.createGain();
    const delaySend = ctx.createGain();
    fader.connect(pan).connect(bus);
    fader.connect(reverb).connect(reverbIn);
    fader.connect(delaySend).connect(delayIn);
    s = { id, input: ctx.createGain(), fader, pan, reverb, delay: delaySend, modules: {}, wiring: '', head: null, last: null, meter: null, to: bus, held: 1, source: null };
    if (meters) {
      s.meter = ctx.createAnalyser();
      s.meter.fftSize = 512;
      pan.connect(s.meter);
    }
    strips.set(id, s);
    return s;
  }

  /** Connect only the modules this track uses. Rewires when one is switched on or off. */
  function wire(s, t, at) {
    const active = MODULE_IDS.filter((id) => MODULES[id].needed(t, at));
    const key = active.join();
    if (key === s.wiring) return;
    s.input.disconnect();
    for (const m of Object.values(s.modules)) m.out.disconnect();
    for (const [id, m] of Object.entries(s.modules)) {
      if (active.includes(id)) continue;
      m.dispose?.();
      delete s.modules[id];
    }
    let from = s.input;
    s.head = null;
    for (const id of active) {
      const fresh = !s.modules[id];
      const m = (s.modules[id] ??= MODULES[id].build(ctx));
      if (fresh && songClock) late.push(m);
      s.head ??= m.in;
      from.connect(m.in);
      from = m.out;
    }
    from.connect(s.fader);
    s.last = from;
    s.wiring = key;
    if (watched === s.id) from.connect(spectrum);
  }

  /** Values shared by tracks and groups. */
  function applyStrip(p, x, set, group) {
    const s = strip(x.id);
    s.group = group;
    const at = stage(p, x, group);
    wire(s, x, at);
    for (const [id, m] of Object.entries(s.modules)) MODULES[id].set(m, x, set, at);
    for (const m of late.splice(0)) placeSways(m);
    set(s.pan.pan, x.mixer.pan);
    // Whoever was holding this strip down may have changed: let it come back up.
    const source = x.mixer.duck > 0 ? x.mixer.duckFrom : null;
    if (source !== s.source && s.held < 1) duckTo(x.id, 0, ctx.currentTime);
    s.source = source;
    return s;
  }
  /** Sends follow the fader of the group, like the sound they come from. */
  const groupLevel = (p, t) => groupById(p, t.group)?.mixer.volume ?? 1;

  /** Push every mixer and effect value of the project into the graph. */
  function apply(p, immediate = false) {
    current = p;
    const busy = new Set([...driven].flatMap(paramsOf));
    const write = paramSetter(ctx, immediate);
    const set = (param, value) => { if (!busy.has(param)) write(param, value); };
    for (const g of groupsOf(p)) {
      const s = applyStrip(p, g, set, true);
      set(s.fader.gain, g.mixer.mute ? 0 : g.mixer.volume);
      set(s.reverb.gain, g.mixer.reverb);
      set(s.delay.gain, g.mixer.delay);
    }
    for (const t of p.tracks) {
      const s = applyStrip(p, t, set, false);
      const to = groupById(p, t.group) ? strip(t.group).input : bus;
      if (to !== s.to) {
        s.pan.disconnect(s.to);
        s.pan.connect(to);
        s.to = to;
      }
      set(s.fader.gain, t.mixer.volume * heardLevel(p, t, soloRest()));
      set(s.reverb.gain, t.mixer.reverb * groupLevel(p, t));
      set(s.delay.gain, t.mixer.delay * groupLevel(p, t));
    }
    for (const [id, s] of strips) {
      if (p.tracks.some((t) => t.id === id) || groupById(p, id)) continue;
      s.input.disconnect();
      s.fader.disconnect();
      strips.delete(id);
    }
    const m = p.master;
    master?.apply(p, immediate, driven.has('master.volume'));
    set(delay.delayTime, clamp((m.delayBeats * 60) / p.bpm, 0.01, 4));
    set(feedback.gain, m.delayFeedback);
    set(delayTone.frequency, m.delayTone);
    const key = `${m.reverbSize}:${m.reverbDecay}`;
    if (key !== reverbKey) {
      reverbKey = key;
      convolver.buffer = makeImpulse(ctx, m.reverbSize, m.reverbDecay);
    }
  }

  /** Targets an automation is writing right now: the mixer must not write over them. */
  const driven = new Set();
  function paramsOf(targetId) {
    const { owner, param } = parseTarget(targetId);
    if (owner === 'master') return [{ volume: master?.volume.gain, delayFeedback: feedback.gain }[param]].filter(Boolean);
    const s = strips.get(owner);
    if (!s) return [];
    const effect = effectOf(current.tracks.find((x) => x.id === owner), param);
    if (effect) return s.modules[effect] ? CRAFT_MODULES[effect].amount(s.modules[effect], 0).map(([x]) => x) : [];
    return [{ volume: s.fader.gain, pan: s.pan.pan, reverb: s.reverb.gain, delay: s.delay.gain, fxFreq: s.modules.filter?.node.frequency, m1: s.modules.amp?.push.gain }[param]].filter(Boolean);
  }
  /** Forget what automation had written ahead, so that the mixer rules again. */
  function release(targets = [...driven]) {
    for (const id of targets) {
      for (const param of paramsOf(id)) param.cancelScheduledValues(ctx.currentTime);
      driven.delete(id);
    }
  }

  /** Drive a mixer, insert or master parameter from an automation lane at `time` (`jump`: without the short glide). */
  function automate(targetId, value, time, jump = false) {
    const { owner, param } = parseTarget(targetId);
    const at = Math.max(time, ctx.currentTime);
    const to = (audioParam, v) => (jump ? audioParam.setValueAtTime(v, at) : audioParam.setTargetAtTime(v, at, 0.01));
    if (owner === 'master') {
      if (param === 'volume' && master) to(master.volume.gain, value);
      if (param === 'delayFeedback') to(feedback.gain, value);
      return;
    }
    const t = current.tracks.find((x) => x.id === owner);
    if (!t) return;
    const s = strip(owner);
    if (param === 'fxFreq') {
      if (s.modules.filter) to(s.modules.filter.node.frequency, value);
      return;
    }
    const macro = macroOf(t, param);
    const effect = effectOf(t, param);
    if (effect && s.modules[effect]) for (const [x, v] of CRAFT_MODULES[effect].amount(s.modules[effect], value)) to(x, v);
    if (macro && !effect && onTrack(macro) && s.modules.amp) to(s.modules.amp.push.gain, ampPush(value));
    if (!isMixerParam(param)) return;
    if (param === 'volume') to(s.fader.gain, value * heardLevel(current, t, soloRest()));
    if (param === 'pan') to(s.pan.pan, value);
    if (param === 'reverb') to(s.reverb.gain, value * groupLevel(current, t));
    if (param === 'delay') to(s.delay.gain, value * groupLevel(current, t));
  }

  // Chorus and echo waves follow the song: where it was at a moment of the audio clock. Modules that arrive later join it.
  let songClock = null;
  const late = [];
  function placeSways(m) {
    const at = Math.max(ctx.currentTime, songClock.at);
    for (const w of m.sways ?? []) w.place(at, songClock.seconds + at - songClock.at);
  }
  /** From the audio time `at`, the song is `seconds` after its start. */
  function clock(at, seconds) {
    songClock = { at, seconds };
    for (const s of strips.values()) for (const m of Object.values(s.modules)) placeSways(m);
  }

  /** Sidechain: dip a track's level right after a kick at `time` (the 808 makes room for the kick). */
  function duck(trackId, amount, time) {
    const g = strip(trackId).modules.duck?.node.gain;
    if (!g) return;
    const at = Math.max(time, ctx.currentTime);
    g.setTargetAtTime(1 - amount * 0.85, at, 0.003);
    g.setTargetAtTime(1, at + 0.035, 0.07);
  }

  /** Hold a strip down by `amount` until told otherwise; a voice or a melody makes room this way. */
  function duckTo(id, amount, time) {
    const s = strip(id);
    const g = s.modules.duck?.node.gain;
    const target = 1 - amount * 0.85;
    if (!g || Math.abs(target - s.held) < 1e-3) return;
    g.setTargetAtTime(target, Math.max(time, ctx.currentTime), target < s.held ? 0.012 : 0.12);
    s.held = target;
  }

  /** Show the spectrum of one strip ('master' or null too). A single analyser follows the open editor. */
  function watch(id) {
    const node = (x) => (x === 'master' ? master?.tap : strips.get(x)?.last);
    if (watched === id) return spectrum;
    if (watched) try { node(watched)?.disconnect(spectrum); } catch { /* that strip is gone */ }
    watched = id;
    if (!id) return null;
    if (!spectrum) {
      spectrum = ctx.createAnalyser();
      spectrum.fftSize = 8192;
      spectrum.smoothingTimeConstant = 0.82;
    }
    node(id)?.connect(spectrum);
    return spectrum;
  }
  /** Gain reduction in dB right now (0 or negative). */
  const reduction = (id) => (id === 'master' ? master?.compressor : strips.get(id)?.modules.comp?.comp)?.reduction ?? 0;

  /**
   * Stop everything that is sounding or already scheduled: each track gets a fresh input and the
   * old one fades out in a few milliseconds. Reverb and echo tails still ring out.
   */
  function cut() {
    const now = ctx.currentTime;
    for (const s of strips.values()) {
      if (!s.group) { // the tracks of a group stay connected to its input
        const old = s.input;
        old.gain.setTargetAtTime(0, now, 0.006);
        setTimeout(() => old.disconnect(), 120);
        s.input = ctx.createGain();
        if (s.head) s.input.connect(s.head);
      }
      s.held = 1;
      const g = s.modules.duck?.node.gain;
      if (g) {
        g.cancelScheduledValues(now);
        g.setTargetAtTime(1, now, 0.01);
      }
    }
  }

  /** The same for one track at a moment that is still to come: what is scheduled afterwards is not touched. */
  function cutTrack(id, at, fade = 0.006) {
    const s = strips.get(id);
    if (!s || s.group) return;
    const old = s.input;
    old.gain.setTargetAtTime(0, at, fade);
    setTimeout(() => old.disconnect(), Math.max(0, at - ctx.currentTime) * 1000 + Math.max(120, fade * 8000));
    s.input = ctx.createGain();
    if (s.head) s.input.connect(s.head);
  }

  apply(project, true);
  return { input: (id) => strip(id).input, cutTrack, meter: (id) => strips.get(id)?.meter ?? null, clock, apply, automate, driven, release, duck, duckTo, cut, watch, reduction, analyser: master?.analyser, limiter: master?.limiter, click, bus };
}
