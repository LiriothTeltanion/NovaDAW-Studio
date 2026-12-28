// What makes a drum kit sound played and placed in a room: hits that never repeat, two hands, microphones that hear
// their neighbours, a room squeezed by a compressor, and layers of the app's own under a kick or a snare.
// Every part is off until a song asks for it (see DRUM_MORE_SPEC), so older songs keep their sound.
import { rand } from '../rand.js';

const db = (x) => 10 ** (x / 20);
/** Two hits closer than this come from two hands (or two feet). */
export const FAST = 0.22;
const SKINS = new Set(['kick', 'snare', 'tom', 'clap', 'perc']);

const players = new WeakMap(); // place in the mix → what its drummer did last
const homeOf = (dest) => dest.novaHome ?? dest;
export const newPlayer = () => ({ recent: [], hand: 0, last: -9, ring: null });
export function playerOf(dest) {
  const home = homeOf(dest);
  if (!players.has(home)) players.set(home, newPlayer());
  return players.get(home);
}

const nameOf = (z) => `${z.v0}:${z.r}`;
/**
 * The recording of the next hit: any take of this strength, or of the next one when the hit is near the border,
 * but none of the last few. `near` are the takes of the neighbouring strengths.
 */
export function nextTake(own, near, recent, dice) {
  const all = [...new Set([...own, ...near].map(nameOf))];
  if (!all.length) return [];
  const rest = Math.min(3, all.length - 1);
  const tired = new Set(rest ? recent.slice(-rest) : []);
  const fresh = all.filter((n) => !tired.has(n));
  const chosen = fresh[Math.floor(dice * fresh.length) % fresh.length];
  recent.push(chosen);
  if (recent.length > 6) recent.shift();
  return [...own, ...near].filter((z) => nameOf(z) === chosen);
}

/** Small differences of one hit: cents, how loud and how bright. The other hand is a little softer, lower and darker. */
export function touch(player, time, amount) {
  const fast = time - player.last < FAST && time >= player.last;
  player.hand = fast ? 1 - player.hand : 0;
  player.last = time;
  const off = player.hand ? 1 : 0;
  return { cents: amount * ((rand() - 0.5) * 16 - off * 9), level: db(amount * ((rand() - 0.5) * 1.4 - off * 0.9)), bright: amount * ((rand() - 0.5) * 3 - off * 1.8), fast };
}

/** A new stroke on a skin stops most of what was still ringing on it. */
export function muffleLast(player, kind, time, out, amount, fast) {
  if (fast && player.ring && SKINS.has(kind)) player.ring.gain.setTargetAtTime(player.ring.level * (1 - 0.7 * amount), time, 0.006);
  player.ring = { gain: out.gain, level: out.gain.value };
}

// ---------- the room ----------

/** Seconds a cut room lasts after the hit. */
export const cutAt = (amount) => 0.44 - 0.32 * amount;
const rooms = new WeakMap();
/** One compressor per drum in the mix, shared by all its hits, as an engineer would squeeze a room track. */
function crusher(ctx, dest) {
  const home = homeOf(dest);
  if (rooms.has(home)) return rooms.get(home);
  const input = ctx.createGain();
  const low = ctx.createBiquadFilter();
  Object.assign(low, { type: 'highpass' });
  low.frequency.value = 85;
  const press = ctx.createDynamicsCompressor();
  press.threshold.value = -40;
  press.knee.value = 4;
  press.ratio.value = 14;
  press.attack.value = 0.004;
  press.release.value = 0.16;
  const door = ctx.createGain();
  input.connect(low).connect(press).connect(door).connect(home);
  const room = { input, door };
  rooms.set(home, room);
  return room;
}
export const CRUSH_LEVEL = 0.84; // the squeezed room at 100 % is about 2 dB under the close microphone (measured with a kick, a snare and a tom)

/** Send the room of one hit to the squeezed room. `level` 0–1.5, `cut` 0–1 closes it before its natural end. */
export function crush(ctx, dest, { buffer, rate, level, force, time, cut }) {
  const { input, door } = crusher(ctx, dest);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = force;
  src.connect(g).connect(input);
  src.start(time);
  src.stop(time + buffer.duration / rate);
  const open = level * CRUSH_LEVEL;
  door.gain.cancelScheduledValues(time);
  door.gain.setValueAtTime(open, time);
  if (cut > 0.01) {
    door.gain.setValueAtTime(open, time + cutAt(cut));
    door.gain.linearRampToValueAtTime(0, time + cutAt(cut) + 0.025);
  }
}

// ---------- bleed ----------

/** Where the microphones that overhear each drum stand: [metres away, side, loudness in dB]. */
const NEIGHBOURS = {
  kick: [[0.9, 0.05, -14], [1.3, 0.5, -19]], snare: [[0.7, 0, -25], [0.5, -0.45, -29]], hat: [[0.45, 0, -19], [1.2, 0.3, -30]],
  openhat: [[0.45, 0, -18], [1.2, 0.3, -28]], tom: [[0.6, 0, -21], [0.9, 0.5, -25]], ride: [[0.7, 0.45, -21], [1.3, 0, -29]], crash: [[0.8, -0.3, -21], [1, 0.4, -24]],
};
/** The same hit as the closed microphones of the other drums hear it: later, dull and small; and the wires of the snare that shake with a kick or a tom. */
export function bleed(ctx, kind, out, { buffer, rate, level, time, v, amount }, { filter, noiseSource, percEnvelope }) {
  const far = NEIGHBOURS[kind];
  if (!far) return;
  for (const [metres, side, loud] of far) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = level * amount * db(loud + 8);
    const p = ctx.createStereoPanner();
    p.pan.value = side;
    src.connect(filter(ctx, 'lowpass', 5200 - metres * 2200)).connect(filter(ctx, 'highpass', kind === 'kick' || kind === 'tom' ? 62 : 140)).connect(g).connect(p).connect(out);
    src.start(time + metres / 343);
    src.stop(time + metres / 343 + buffer.duration / rate);
  }
  if (kind !== 'kick' && kind !== 'tom') return;
  const wires = noiseSource(ctx, time + 0.004, 0.22);
  wires.connect(filter(ctx, 'bandpass', 4200, 0.7)).connect(percEnvelope(ctx, out, time + 0.004, 0.05 * amount * v, 0.13));
}

// ---------- layers ----------

/** Where the weight of each drum lives, in hertz. */
const WEIGHT = { kick: [32, 105], snare: [130, 290], tom: [55, 230] };
const bodies = new WeakMap();
/**
 * The weight of a recording: its pitch, when its first big swing peaks, to which side, and how tall it is.
 * A layer that ignored this would fight the drum: half of the times it took weight away instead of adding it.
 */
export function bodyOf(buffer, kind) {
  if (!bodies.has(buffer)) bodies.set(buffer, {});
  const known = bodies.get(buffer);
  if (known[kind]) return known[kind];
  const rate = buffer.sampleRate;
  const n = Math.min(buffer.length, Math.round(rate * 0.35));
  const x = Float32Array.from(buffer.getChannelData(0).subarray(0, n));
  let tall = 0;
  for (const v of x) tall = Math.max(tall, Math.abs(v));
  const [lo, hi] = WEIGHT[kind] ?? WEIGHT.kick;
  // Forwards and backwards, so that filtering does not move the peaks.
  const smooth = (data, hz) => {
    const k = 1 - Math.exp((-2 * Math.PI * hz) / rate);
    const y = Float32Array.from(data);
    for (let s = 0, i = 0; i < n; i++) y[i] = s += k * (y[i] - s);
    for (let s = 0, i = n - 1; i >= 0; i--) y[i] = s += k * (y[i] - s);
    return y;
  };
  const low = smooth(smooth(x, hi * 1.5), hi * 1.5);
  const floor = smooth(low, lo * 0.5);
  let peak = 0;
  for (let i = 0; i < n; i++) { low[i] -= floor[i]; peak = Math.max(peak, Math.abs(low[i])); }
  let at = 0;
  for (let i = 1; i < n - 1; i++) if (Math.abs(low[i]) >= peak * 0.6 && Math.abs(low[i]) >= Math.abs(low[i - 1]) && Math.abs(low[i]) > Math.abs(low[i + 1])) { at = i; break; }
  const crossings = [];
  let big = 0;
  for (let i = at + 1; i < n && crossings.length < 7; i++) {
    big = Math.max(big, Math.abs(low[i]));
    if (low[i - 1] < 0 !== low[i] < 0) { if (crossings.length && big < peak * 0.12) break; crossings.push(i); big = 0; }
  }
  const hz = crossings.length > 1 ? ((crossings.length - 1) * rate) / (2 * (crossings.at(-1) - crossings[0])) : Math.sqrt(lo * hi);
  return (known[kind] = { hz: Math.min(hi, Math.max(lo, hz)), at: at / rate, side: low[at] < 0 ? -1 : 1, peak, tall });
}

const TOMS = { 'tom-suelo': 74, 'tom-medio': 98 };
/** Drums that can have a low layer under them. */
export const HAS_FLOOR = new Set(['kick', 'snare', 'tom']);
/**
 * Layers of the app's own over a hit: `ataque` is the first instant (beater, stick) and `fondo` the weight below it.
 * `hit` is the recording they go with, when there is one: { buffer, rate, level }. They take its pitch, its moment and its size.
 */
export function layers(ctx, kind, time, v, dest, dp, { filter, noiseSource, percEnvelope, sweep }, recorded = null) {
  const tune = 2 ** ((dp.tune ?? 0) / 12);
  const long = dp.decay ?? 1;
  const body = recorded && bodyOf(recorded.buffer, kind);
  const hit = recorded ? recorded.level * body.tall * 1.3 : v ** 1.5;
  const { ataque = 0, fondo = 0 } = dp;
  if (ataque > 0.005) {
    const tick = (hz, q, level, seconds, type = 'bandpass') => noiseSource(ctx, time, seconds * 3).connect(filter(ctx, type, hz, q)).connect(percEnvelope(ctx, dest, time, hit * ataque * level, seconds));
    if (kind === 'kick') {
      sweep(ctx, dest, time, { from: 5200, to: 1500, glide: 0.005, level: hit * ataque * 0.32, decay: 0.011 });
      tick(3600, 0.9, 0.5, 0.012);
    } else if (kind === 'snare') {
      sweep(ctx, dest, time, { from: 900, to: 330, glide: 0.006, level: hit * ataque * 0.4, decay: 0.018 });
      tick(2600, 0.7, 0.75, 0.014);
      tick(7200, 0.7, 0.3, 0.02, 'highpass');
    } else if (kind === 'tom') {
      sweep(ctx, dest, time, { from: 1400, to: 420, glide: 0.006, level: hit * ataque * 0.3, decay: 0.014 });
      tick(2200, 0.8, 0.5, 0.012);
    } else tick(kind === 'clap' ? 2400 : 8200, 0.8, 0.4, 0.007, kind === 'clap' ? 'bandpass' : 'highpass');
  }
  if (fondo > 0.005 && HAS_FLOOR.has(kind)) {
    if (recorded) {
      const hz = body.hz * recorded.rate;
      const swing = ctx.createOscillator();
      swing.frequency.value = hz;
      const start = time + Math.max(0, body.at / recorded.rate - 1 / (4 * hz));
      const seconds = { kick: 0.62, snare: 0.3, tom: 0.85 }[kind] * long;
      const side = ctx.createGain();
      side.gain.value = body.side;
      swing.connect(side).connect(percEnvelope(ctx, dest, start, fondo * recorded.level * body.peak * 1.2, seconds));
      swing.start(start);
      swing.stop(start + seconds + 0.05);
      if (kind === 'snare') noiseSource(ctx, time, 0.4).connect(filter(ctx, 'bandpass', 3400, 0.5)).connect(percEnvelope(ctx, dest, time, hit * fondo * 0.2, 0.2 * long));
    } else if (kind === 'kick') sweep(ctx, dest, time, { from: 128 * tune, to: 47 * tune, glide: 0.045, level: hit * fondo * 0.75, decay: 0.2 * long });
    else if (kind === 'snare') {
      sweep(ctx, dest, time, { from: 262 * tune, to: 186 * tune, glide: 0.02, level: hit * fondo * 0.5, decay: 0.095 * long });
      noiseSource(ctx, time, 0.4).connect(filter(ctx, 'bandpass', 3400, 0.5)).connect(percEnvelope(ctx, dest, time, hit * fondo * 0.26, 0.12 * long));
    } else {
      const at = (TOMS[dp.piece] ?? 124) * tune;
      sweep(ctx, dest, time, { from: at * 1.5, to: at, glide: 0.035, level: hit * fondo * 0.55, decay: 0.26 * long });
    }
  }
}
