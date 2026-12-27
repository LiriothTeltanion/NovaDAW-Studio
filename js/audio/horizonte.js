// «Horizonte»: up to four complete voices under one envelope, a path that carries the mix from one
// to another, and two movements that act on every layer.
import { rand, rngFrom } from '../rand.js';
import { clamp } from '../util.js';
import { CORNERS, hertz, orbitGains } from '../horizonte.js';

// ---------- control signals ----------

const waves = new WeakMap();
const CURVES = [1, -1].map((side) => Float32Array.from({ length: 513 }, (_, i) => Math.sqrt((1 + side * (i / 256 - 1)) / 2)));

function cosine(ctx) {
  if (!waves.has(ctx)) waves.set(ctx, ctx.createPeriodicWave(new Float32Array([0, 1]), new Float32Array([0, 0]), { disableNormalization: true }));
  return waves.get(ctx);
}

const WALK_POINTS = 64;
const WALK_RATE = 8000;
const PER_POINT = 128;
const walks = new Map();
/** Random path between points: gliding or in steps. It loops without a jump. */
function walk(ctx, stepped) {
  if (walks.has(stepped)) return walks.get(stepped);
  const random = rngFrom(stepped ? 97 : 53);
  const points = Array.from({ length: WALK_POINTS }, () => random() * 2 - 1);
  const buffer = ctx.createBuffer(1, WALK_POINTS * PER_POINT, WALK_RATE);
  const y = buffer.getChannelData(0);
  for (let i = 0; i < y.length; i++) {
    const p = Math.floor(i / PER_POINT);
    const u = stepped ? clamp((i % PER_POINT) / 6, 0, 1) : 0.5 - 0.5 * Math.cos((Math.PI * (i % PER_POINT)) / PER_POINT);
    const [a, b] = stepped ? [points[(p + WALK_POINTS - 1) % WALK_POINTS], points[p]] : [points[p], points[(p + 1) % WALK_POINTS]];
    y[i] = a + (b - a) * u;
  }
  walks.set(stepped, buffer);
  return buffer;
}

/** Signal between −1 and 1 that repeats `rate` times per second. */
export function signal(v, shape, rate) {
  const { ctx, time } = v;
  let node;
  if (shape === 'random' || shape === 'steps') {
    node = ctx.createBufferSource();
    node.buffer = walk(ctx, shape === 'steps');
    node.loop = true;
    node.playbackRate.value = (rate * PER_POINT) / WALK_RATE;
    node.start(time, rand() * node.buffer.duration);
  } else {
    node = ctx.createOscillator();
    if (shape === 'cosine') node.setPeriodicWave(cosine(ctx));
    else node.type = shape;
    node.frequency.value = rate;
    node.start(time);
  }
  v.extra(node);
  return node;
}

function scaled(ctx, from, amount) {
  const g = ctx.createGain();
  g.gain.value = amount;
  from.connect(g);
  return g;
}

/** Two pairs of signals, one per axis: they open one side of the orbit while they close the other, at even power. */
function orbit(v) {
  const { ctx, s, time } = v;
  const rate = hertz(s.orbitRate, s.orbitSync, s.bpm);
  const axes = { circulo: [['cosine', rate], ['sine', rate]], ocho: [['sine', rate], ['sine', rate * 2]], linea: [['cosine', rate], null], azar: [['random', rate * 4], ['random', rate * 4]] }[s.orbitShape];
  return axes.map((axis, n) => {
    const center = ctx.createConstantSource();
    center.offset.value = n ? s.orbitY : s.orbitX;
    center.start(time);
    v.extra(center);
    const moving = axis && scaled(ctx, signal(v, ...axis), s.orbitSize);
    if (moving) v.sizes.push(moving.gain);
    return CURVES.map((curve) => {
      const shaper = ctx.createWaveShaper();
      shaper.curve = curve;
      center.connect(shaper);
      moving?.connect(shaper);
      return shaper;
    });
  });
}

/** The two movements as [one way, the other way], or null when they are still. */
function movements(v) {
  const { ctx, s } = v;
  return s.hz.moves.map((move) => {
    const depth = move.depth * s.motion;
    if (depth < 0.005) return null;
    const source = signal(v, move.shape, hertz(move.rate, move.sync, s.bpm) * (move.shape === 'random' || move.shape === 'steps' ? 2 : 1));
    const amount = { filter: 2400, pan: 1, level: 0.5, pitch: 60 }[move.target] * Math.min(1.5, depth);
    return { target: move.target, amount, ways: [scaled(ctx, source, amount), move.cross ? scaled(ctx, source, -amount) : null] };
  });
}

/** For each layer: `lfo`, its own slow oscillator, and `gate`, the signal and resting value of its level (null when still). */
function layerSignals(v, sides, moves, voiceLfo, sources) {
  const { ctx, s, time } = v;
  let n = -1;
  return s.hz.layers.map((layer, i) => {
    if (!sounds(layer)) return null;
    n++;
    const lfo = lfoOf(layer) ? voiceLfo(ctx, layer.sound, time + layer.delay * s.entry, sources) : null;
    const factors = sides ? sides.map((side, axis) => ({ rest: 0, from: [side[CORNERS[i][axis] > 0 ? 0 : 1]] })) : [];
    const swell = moves.filter((m) => m?.target === 'level');
    if (swell.length) factors.push({ rest: swell.reduce((x, m) => x * (1 - Math.min(0.5, m.amount)), 1), from: swell.map((m) => wayOf(m, n)) });
    if (lfoOf(layer) === 'amp') factors.push({ rest: 1 - layer.sound.lfoDepth * 0.5, from: [lfo] });
    if (factors.length < 2) return { lfo, gate: factors[0] ?? null };
    // One product for the chord instead of a row of gains in every note.
    const last = factors.reduce((before, { rest, from }) => {
      let node;
      if (before) {
        node = ctx.createGain();
        node.gain.value = rest;
        before.connect(node);
        for (const x of from) x.connect(node.gain);
      } else if (rest) {
        node = ctx.createGain();
        const still = ctx.createConstantSource();
        still.offset.value = rest;
        still.start(time);
        v.extra(still);
        still.connect(node);
        for (const x of from) x.connect(node);
      } else [node] = from;
      return node;
    }, null);
    return { lfo, gate: { rest: 0, from: [last], slow: sides && factors.length === 2 && hertz(s.orbitRate, s.orbitSync, s.bpm) <= 0.5 } };
  });
}
/** The orbit turns, or automation can make it turn at any moment. */
const turns = (s) => s.orbitSize > 0.005 || Boolean(s.moving?.includes('orbitSize'));
const sounds = (layer) => layer.on && layer.level > 0;
const lfoOf = ({ sound }) => (sound.lfoDepth > 0.001 ? sound.lfoTarget : null);
/** Crossed movements push half of the layers one way and half the other. */
const wayOf = (move, n) => (n % 2 && move.ways[1]) || move.ways[0];
/** Sources with a single channel: a panner in the middle makes them quieter, so it cannot be left out. */
const single = (s) => s.engine === 'prisma' || (['neon', 'pliegue'].includes(s.engine) && s.width < 0.01);

const chords = new WeakMap();
/**
 * Notes that start together move together, so a chord needs these signals once and not once per note:
 * the orbit, the movements and, for each layer, its LFO and everything that acts on its level multiplied.
 * The sources end when the last of its notes has ended.
 */
function controls(v, voiceLfo) {
  const { ctx, s, time } = v;
  const key = JSON.stringify([time, s.bpm, s.motion, s.orbitX, s.orbitY, s.orbitSize, s.orbitRate, s.orbitShape, s.orbitSync, s.entry]);
  let last = chords.get(ctx);
  if (last?.hz !== s.hz || last.key !== key) {
    const sources = [];
    const own = { ctx, s, time, sizes: [], extra: (n) => sources.push(n) };
    const sides = turns(s) ? orbit(own) : null;
    const moves = movements(own);
    last = { hz: s.hz, key, sources, open: 0, until: 0, moves, sizes: own.sizes, layers: layerSignals(own, sides, moves, voiceLfo, sources) };
    chords.set(ctx, last);
  }
  const chord = last;
  const stopAll = (at) => { for (const n of chord.sources) n.stop(at); };
  if (!chord.open && chord.until) stopAll(time + 86400); // a new note joins after the others planned their end
  chord.open++;
  let mine = 0;
  v.extra({
    stop(at) {
      if (!mine) chord.open--;
      mine = at;
      chord.until = Math.max(chord.until, at);
      if (!chord.open) stopAll(chord.until);
    },
  });
  return chord;
}

// ---------- grains ----------

const CLOUD_SECONDS = 4;
const clouds = new WeakMap();
/** Seamless loop made of many short pieces of a sample, each one from a slightly different place. */
export function grainBuffer(ctx, sample, g, semitones, seed = 11) {
  const key = [ctx.sampleRate, g.pos, g.spray, g.travel, g.size, g.density, g.shimmer, semitones].map((x) => (typeof x === 'number' ? x.toFixed(3) : x)).join();
  let cache = clouds.get(sample);
  if (!cache) clouds.set(sample, (cache = new Map()));
  if (cache.has(key)) return cache.get(key);
  const sr = ctx.sampleRate;
  const length = CLOUD_SECONDS * sr;
  const buffer = ctx.createBuffer(2, length, sr);
  const out = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const from = [sample.getChannelData(0), sample.getChannelData(sample.numberOfChannels > 1 ? 1 : 0)];
  const random = rngFrom(seed);
  const size = Math.max(64, Math.round(g.size * sr));
  const count = Math.max(4, Math.round(g.density * CLOUD_SECONDS));
  const speed = (sample.sampleRate / sr) * 2 ** (semitones / 12);
  for (let n = 0; n < count; n++) {
    const at = Math.floor(((n + random() * 0.8) / count) * length);
    const rate = speed * (random() < g.shimmer * 0.5 ? 2 : 1);
    const last = Math.max(0, sample.length - size * rate - 2);
    const place = clamp(g.pos + (n / count) * g.travel + (random() - 0.5) * g.spray, 0, 1);
    const pan = (random() * 2 - 1) * 0.7;
    const left = Math.cos(((pan + 1) * Math.PI) / 4);
    const right = Math.sin(((pan + 1) * Math.PI) / 4);
    let x = place * last;
    for (let i = 0; i < size && x < sample.length - 1; i++, x += rate) {
      const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
      const j = x | 0;
      const u = x - j;
      const k = (at + i) % length;
      out[0][k] += w * left * (from[0][j] + (from[0][j + 1] - from[0][j]) * u);
      out[1][k] += w * right * (from[1][j] + (from[1][j + 1] - from[1][j]) * u);
    }
  }
  // Quiet samples and thin clouds end up as loud as the rest.
  let power = 0;
  for (const data of out) for (let i = 0; i < length; i += 7) power += data[i] * data[i];
  const rms = Math.sqrt((power * 7) / length / 2);
  if (rms > 1e-5) for (const data of out) for (let i = 0; i < length; i++) data[i] *= 0.24 / rms;
  if (cache.size > 24) cache.delete(cache.keys().next().value);
  cache.set(key, buffer);
  return buffer;
}

/** Source builder for a layer that reads grains. */
export function grano(v) {
  const { ctx, s, midi, time, mix, buffers } = v;
  const sample = buffers?.get(s.sample);
  if (!sample) return;
  const pitch = midi + 12 * s.octave;
  const zone = Math.round(pitch / 4) * 4;
  const src = ctx.createBufferSource();
  src.buffer = grainBuffer(ctx, sample, s, zone - (s.root ?? 60));
  src.loop = true;
  src.playbackRate.value = 2 ** ((pitch - zone) / 12);
  src.connect(mix);
  src.start(time, rand() * CLOUD_SECONDS);
  v.track(src);
}

// ---------- the instrument ----------

/** Layers are complete voices, already scaled for a track: bring them back to what the shared chain expects. */
const LOUD = 5;
const MOST_NOTES = 10;
const ringing = new WeakMap();
/**
 * Long tails pile up: with too many notes in the air, the oldest ones already let go fade out early.
 * It depends only on the times of the notes, so an export makes the same choice as the live sound.
 */
function makeRoom(ctx, key, time) {
  if (!ringing.has(ctx)) ringing.set(ctx, new WeakMap());
  const tracks = ringing.get(ctx);
  // Finished notes leave the graph: the browser would go on computing their filters.
  const notes = (tracks.get(key) ?? []).filter((n) => n.over > ctx.currentTime || n.parts.forEach((p) => p.out.disconnect()));
  tracks.set(key, notes);
  const sounding = notes.filter((n) => !n.leaving && n.over > time);
  const old = sounding.filter((n) => n.end <= time).sort((a, b) => a.end - b.end);
  for (const n of old.slice(0, Math.max(0, sounding.length + 1 - MOST_NOTES))) {
    Object.assign(n, { leaving: true, over: time + 0.45 });
    n.mix.gain.setTargetAtTime(0, time, 0.06);
    for (const p of n.parts) p.voice.kill(time + 0.35);
  }
  return notes;
}

/**
 * @param {Function} startVoice complete voice of any other engine (instruments.js)
 * @param {Function} voiceLfo slow oscillator of a sound
 */
export function horizonte(v, startVoice, voiceLfo) {
  const { ctx, s, midi, time, vel, mix, buffers } = v;
  if (!s.hz) return;
  const still = orbitGains(s.orbitX, s.orbitY);
  const parts = [];
  const note = { end: Infinity, over: Infinity, parts, mix };
  makeRoom(ctx, s.hz, time).push(note);
  // Every node counts here: a chord with tails keeps hundreds of them, and they have to fit in a processor's cache.
  const turning = turns(s);
  const acting = (target) => s.hz.moves.some((m) => m.target === target && m.depth * s.motion >= 0.005);
  let count = 0;
  s.hz.layers.forEach((layer, i) => {
    if (!sounds(layer)) return;
    const order = count++;
    if (!turning && still[i] < 1e-4) return; // the resting point leaves this corner silent
    const gate = turning || acting('level') || lfoOf(layer) === 'amp' ? ctx.createGain() : null;
    const pan = layer.pan || acting('pan') || single(layer.sound) ? ctx.createStereoPanner() : null;
    if (pan) pan.pan.value = layer.pan;
    const chain = [gate, pan, mix].filter(Boolean);
    chain.reduce((from, to) => from.connect(to));
    const start = time + layer.delay * s.entry;
    const sound = { ...layer.sound, cutoff: clamp(layer.sound.cutoff * 2 ** layer.cut, 60, 18000), release: Math.min(layer.sound.release, s.release * 1.5), level: layer.sound.level * layer.level * LOUD * (turning ? 1 : still[i]) };
    const voice = startVoice(ctx, sound, midi + 12 * (s.octave + layer.octave), start, vel, chain[0], undefined, buffers, true);
    // Slow movements do not need a new filter for every sample: steps of 3 ms cost far less.
    for (const param of [voice.parts.vcf.detune, voice.parts.vcf.frequency, pan?.pan]) if (param) param.automationRate = 'k-rate';
    // The wheel, slides and vibrato of the whole note reach every oscillator of every layer.
    for (const n of voice.parts.tuned) {
      if (n.detune && layer.tune) n.detune.value += layer.tune * 100;
      if (n.detune && !(n instanceof AudioBufferSourceNode)) n.detune.automationRate = 'k-rate';
      v.tune(n);
    }
    parts.push({ i, n: order, layer, gate, pan, voice, start, out: pan ?? gate ?? voice.parts.out });
  });
  if (!parts.length) return;
  const { layers, moves, sizes } = controls(v, voiceLfo);
  v.moves.orbitSize = (x, at, glide) => { for (const size of sizes) size.setTargetAtTime(x, at, glide); };
  parts.forEach(({ i, n, layer, gate, pan, voice: { parts: { vcf, tuned, pan: swing } } }) => {
    const signals = layers[i];
    if (gate) {
      gate.gain.value = signals.gate.rest;
      if (signals.gate.slow) gate.gain.automationRate = 'k-rate';
      for (const x of signals.gate.from) x.connect(gate.gain);
    }
    const reach = (target, from) => {
      if (target === 'pitch') for (const t of tuned) t.detune && from.connect(t.detune);
      else from.connect(vcf.detune);
    };
    const own = lfoOf(layer);
    if (own === 'pan') signals.lfo.connect(swing.pan);
    else if (own && own !== 'amp') reach(own, signals.lfo);
    for (const move of moves) {
      if (!move || move.target === 'level') continue;
      if (move.target === 'pan') wayOf(move, n).connect(pan.pan);
      else reach(move.target, wayOf(move, n));
    }
  });

  // Layers that fade out before the note stop calculating then, not with the longest one.
  v.extra({ stop(at) { for (const p of parts) if (!(p.voice.end <= at)) p.voice.kill(at); } });
  // A layer that has not started when the key goes up stays silent.
  v.onRelease = (end) => {
    Object.assign(note, { end, over: end + s.release * 1.6 });
    for (const p of parts) p.start < end ? p.voice.release(end) : p.voice.kill(p.start);
  };
}
