// Sound core of «Operador»: phase modulation between six operators, sample by sample. It runs inside
// the audio worklet and, where worklets do not exist, on the page. It knows nothing about Web Audio.
import { rngFrom } from '../rand.js';
import { clamp } from '../util.js';
import { OPS } from '../operador.js';

const RANGE = 12; // doublings between silence and full level: 72 dB
const FLOOR = 2 ** -RANGE;
/** Level 0…1 to gain, linear in decibels, with a true zero. */
export const levelGain = (x) => (x <= 0 ? 0 : (2 ** ((x - 1) * RANGE) - FLOOR) / (1 - FLOOR));

/** Phase swing, in cycles, of a full-level modulator through a full connection (12.6 radians). */
export const FULL_SWING = 2;
const FULL_LOOP = 1;
/** Peak modulation index in radians: what a connection does to the operator it reaches. */
export const indexOf = (amount, level) => 2 * Math.PI * FULL_SWING * amount * levelGain(level);

// ---------- waves ----------

const SIZE = 4096;
const MASK = SIZE - 1;
const SAFE = SIZE * 512; // keeps phases positive, so that a bit mask can wrap them
const PARTIALS = {
  seno: (h) => (h === 1 ? 1 : 0),
  triangulo: (h) => (h % 2 ? (h % 4 === 1 ? 1 : -1) / h ** 2 : 0),
  sierra: (h) => 1 / h,
  cuadrada: (h) => (h % 2 ? 1 / h : 0),
  media: (h) => (h === 1 ? 1 : h % 2 ? 0 : -0.85 / (h * h - 1) * 2),
  organo: (h) => ({ 1: 1, 2: 0.7, 3: 0.5, 4: 0.45, 6: 0.25, 8: 0.3 })[h] ?? 0,
};
const tables = new Map();
/** One period with at most `top` harmonics, so that no wave starts out aliased. */
function table(wave, top) {
  const key = `${wave}${top}`;
  if (tables.has(key)) return tables.get(key);
  const y = new Float32Array(SIZE + 1);
  if (wave === 'ruido') {
    const random = rngFrom(4801);
    for (let i = 0; i < SIZE; i++) y[i] = random() * 2 - 1;
  } else {
    for (let h = 1; h <= top; h++) {
      const a = PARTIALS[wave](h) * (top > 1 ? Math.cos((Math.PI * (h - 1)) / (2 * top)) : 1);
      if (a) for (let i = 0; i < SIZE; i++) y[i] += a * Math.sin((2 * Math.PI * ((h * i) % SIZE)) / SIZE);
    }
    let peak = 0;
    for (const v of y) peak = Math.max(peak, Math.abs(v));
    for (let i = 0; i < SIZE; i++) y[i] /= peak;
  }
  y[SIZE] = y[0];
  tables.set(key, y);
  return y;
}
const NOISE_CYCLES = 128; // the noise table spans this many periods, so its loop is not heard

// ---------- one note ----------

/** Louder or softer with the distance to the break point; exponential curves start slowly. */
const keyLevel = (op, midi) => {
  const d = midi - op.kbp;
  const [k, curve] = d < 0 ? [op.kl, op.klc] : [op.kr, op.krc];
  const third = Math.abs(d) / 3;
  return (k * (curve === 'exp' ? 4 * (2 ** (third / 5) - 1) : 8 * third)) / 96;
};
const METAL = [0, 0.071, 0.113, 0.191, 0.307, 0.433];

/**
 * Everything one note needs, worked out from the settings: frequencies, gains and times.
 * Plain data: it travels to the audio thread.
 * @param {object} s synth settings with `fm`
 */
export function planNote(s, midi, vel, seed = 1) {
  const f0 = 440 * 2 ** ((midi - 69) / 12);
  const { ops, mat, pitch } = s.fm;
  const voices = Math.round(clamp(s.voices, 1, 5, 1));
  const spread = clamp(s.spread, 0, 1, 0);
  const swing = mat.map((row, a) => row.map((v, b) => (a === b ? v * v * FULL_LOOP * s.fmFeedback : v * FULL_SWING * s.fmIndex)));
  const list = ops.map((op, i) => {
    const bent = op.out > 0 ? 1 : 1 + s.fmMetal * METAL[i];
    const level = clamp(op.level + op.vel * (vel - 0.8) * 0.42 + keyLevel(op, midi), 0, 1.04, 0);
    const quick = 2 ** (-op.rate * 7 * clamp(midi / 3 - 7, 0, 31) / 32);
    return {
      f: (op.fixed ? op.hz : f0 * op.ratio * bent) * 2 ** (op.fine / 1200),
      wave: op.wave, gain: op.level > 0 ? levelGain(level) : 0, ams: op.ams, out: op.out, pan: op.pan,
      t: op.env.t.map((t, n) => t * quick * (n ? s.fmTime : 1)), l: op.env.l,
    };
  });
  return {
    ops: list, swing, voices, cents: 4 + spread * 46, width: spread > 0 ? clamp(s.width, 0, 1, 0.5) : 0, seed,
    pitch: pitch.l.some(Boolean) ? { t: pitch.t.map((t) => t * s.fmTime), l: pitch.l } : null,
    lfo: { wave: s.fmWave, rate: s.fmRate, delay: s.fmDelay, vib: s.fmVib, trem: s.fmTrem },
  };
}

/** Four stages towards four levels; the third is held until the key is released. */
class Envelope {
  constructor({ t, l }, start) {
    Object.assign(this, { t, l, x: start, from: start, stage: 0, pos: 0 });
  }

  release() {
    this.stage = 3;
    this.from = this.x;
    this.pos = 0;
  }

  /** Advance `dt` seconds. Rising goes fast at first, falling is even: both sound natural in decibels. */
  step(dt) {
    while (this.stage < 4 && this.stage !== 2.5) {
      const length = this.t[this.stage];
      const to = this.l[this.stage];
      this.pos += dt;
      if (this.pos < length) {
        const u = this.pos / length;
        this.x = this.from + (to - this.from) * (to > this.from ? 1 - (1 - u) ** 3 : u);
        return this.x;
      }
      dt = this.pos - length;
      this.x = this.from = to;
      this.pos = 0;
      this.stage = this.stage === 2 ? 2.5 : this.stage + 1;
    }
    return this.x;
  }
}

// Halfband low-pass (63 taps, Kaiser) that brings the double-rate sound back to the output rate.
const TAPS = 63;
const HALF = (() => {
  const bessel = (x) => { let sum = 1; let term = 1; for (let k = 1; k < 30; k++) { term *= (x / (2 * k)) ** 2; sum += term; } return sum; };
  const out = [];
  for (let k = 1; k <= 31; k += 2) out.push((Math.sin((Math.PI * k) / 2) / (Math.PI * k)) * bessel(8 * Math.sqrt(1 - (k / 32) ** 2)) / bessel(8));
  const sum = 0.5 + 2 * out.reduce((a, b) => a + b, 0);
  return Float64Array.from(out, (v) => v / sum);
})();

const BLOCK = 16; // output samples between two updates of envelopes and vibrato

export class OperatorVoice {
  constructor(plan, sampleRate) {
    this.sr = sampleRate;
    this.plan = plan;
    const n = plan.voices;
    const random = rngFrom(plan.seed);
    this.random = random;
    // Only operators that can be heard, straight or through others.
    const reach = new Set();
    this.cyclic = false;
    const visit = (i) => {
      if (reach.has(i) || !(plan.ops[i].gain > 0)) return;
      reach.add(i);
      for (let a = 0; a < OPS; a++) if (plan.swing[a][i] > 0) visit(a);
    };
    plan.ops.forEach((op, i) => { if (op.out > 0) visit(i); });
    const order = this.sort(reach);
    // Notes whose sidebands stay low need no oversampling: half the work, same sound.
    this.order = order;
    const limit = this.limits(order, plan.room);
    const link = plan.room ? this.limits(order).link : limit.link;
    this.over = limit.width < sampleRate * 0.4 ? 1 : 2;
    this.rate = sampleRate * this.over;
    this.ops = order.map((i) => {
      const op = plan.ops[i];
      const noise = op.wave === 'ruido';
      return {
        i, op, noise, table: table(op.wave, limit.top[i]), env: new Envelope(op, op.l[3] > 0 ? op.l[3] : 0), amp: 0, next: 0, x: -1, gain: 0,
        from: [], by: [], loop: plan.swing[i][i] * 0.5 * limit.loop[i] * SIZE,
        left: op.out * Math.cos(((op.pan + 1) * Math.PI) / 4) * Math.SQRT2, right: op.out * Math.sin(((op.pan + 1) * Math.PI) / 4) * Math.SQRT2,
      };
    });
    this.ops.forEach((o) => {
      for (const a of this.ops) if (a !== o && plan.swing[a.i][o.i] > 0) { o.from.push(a.i); o.by.push(plan.swing[a.i][o.i] * link[o.i] * SIZE / (o.noise ? NOISE_CYCLES : 1)); }
    });
    this.aim = 1; // modulation asked for by automation, times the one it started with
    this.reach = 1; // and the one it has
    this.stack = Array.from({ length: n }, (_, v) => {
      const x = n < 2 ? 0 : (v / (n - 1)) * 2 - 1;
      return {
        tune: 2 ** ((Math.sign(x) * Math.abs(x) ** 1.4 * plan.cents) / 1200),
        left: Math.cos(((x * plan.width + 1) * Math.PI) / 4) * Math.SQRT2, right: Math.sin(((x * plan.width + 1) * Math.PI) / 4) * Math.SQRT2,
        phase: Float64Array.from({ length: OPS }, () => (v ? random() * SIZE : 0)), last: new Float64Array(OPS), prev: new Float64Array(OPS),
      };
    });
    this.gain = 1 / Math.sqrt(n);
    this.stereo = (n > 1 && plan.width > 0) || this.ops.some((o) => o.op.out > 0 && o.op.pan);
    this.buses = Array.from({ length: OPS + 1 }, () => new Float64Array(BLOCK * 2));
    this.nothing = new Float64Array(BLOCK * 2);
    this.mixL = new Float64Array(BLOCK * 2);
    this.mixR = new Float64Array(BLOCK * 2);
    this.lineL = new Float64Array(TAPS + BLOCK * 2);
    this.lineR = new Float64Array(TAPS + BLOCK * 2);
    this.outL = new Float64Array(BLOCK);
    this.outR = new Float64Array(BLOCK);
    this.at = BLOCK; // position inside the finished block
    this.time = 0;
    this.bend = 0;
    this.pitchEnv = plan.pitch && new Envelope(plan.pitch, plan.pitch.l[3]);
    this.lfoPhase = 0;
    this.lfoHold = random() * 2 - 1;
    this.released = false;
    this.silent = this.ops.length === 0;
  }

  /** Modulators first. Operators that modulate each other in a circle need one-sample steps instead. */
  sort(reach) {
    const { swing } = this.plan;
    const left = [...reach].sort((a, b) => b - a);
    const order = [];
    while (left.length) {
      const k = left.findIndex((i) => !left.some((a) => a !== i && swing[a][i] > 0));
      this.cyclic ||= k < 0;
      order.push(...left.splice(Math.max(0, k), 1));
    }
    return order;
  }

  /**
   * How much modulation fits before sidebands fold back into the audible band. The filter removes
   * everything up to one and a half times the output rate; a note gives up index only beyond that.
   * `top` is the number of harmonics each wave may keep, `width` the highest frequency of the note.
   */
  limits(order, room = 1) {
    const { ops } = this.plan;
    const swing = room === 1 ? this.plan.swing : this.plan.swing.map((row, a) => row.map((x, b) => (a === b ? x : x * room)));
    const ceiling = this.sr * 1.4;
    const slope = new Array(OPS).fill(0);
    const width = new Array(OPS).fill(0);
    const link = new Array(OPS).fill(1);
    const loop = new Array(OPS).fill(1);
    const top = new Array(OPS).fill(1);
    for (const i of order) {
      const { f, wave, gain } = ops[i];
      const mods = order.filter((a) => a !== i && swing[a][i] > 0).map((a) => [2 * Math.PI * swing[a][i] * ops[a].gain, slope[a] || ops[a].f, width[a] || ops[a].f]);
      // Sidebands fade out a little after the index: J_n(x) is inaudible from about x + 2.4·∛x + 1.5.
      const reachOf = (k) => mods.reduce((sum, [x, from, wide]) => sum + (x * k + 2.4 * Math.cbrt(x * k)) * from + 1.5 * wide, f);
      // Every harmonic of a wave carries its own share of the modulation.
      const most = wave === 'seno' || wave === 'ruido' ? 1 : 16;
      top[i] = [16, 8, 4, 2, 1].find((h) => h <= most && (h === 1 || h * reachOf(1) < this.sr * 0.42));
      if (reachOf(1) > ceiling) {
        let hi = 1;
        link[i] = 0;
        for (let n = 0; n < 12; n++) {
          const mid = (link[i] + hi) / 2;
          if (reachOf(mid) > ceiling) hi = mid;
          else link[i] = mid;
        }
      }
      loop[i] = clamp(1.25 - f / 5200, 0.12, 1);
      const fed = f * swing[i][i] * gain * loop[i];
      slope[i] = f * Math.sqrt(top[i]) + mods.reduce((sum, [x, from]) => sum + x * link[i] * from, 0) + fed * 3;
      width[i] = top[i] * reachOf(link[i]) + fed * 40;
    }
    return { link, loop, top, width: Math.max(0, ...width) };
  }

  /** Glide towards the modulation that automation asks for, within what fits without folding back. */
  turn() {
    const next = this.reach + (this.aim - this.reach) * 0.25;
    this.reach = Math.abs(next - this.aim) < 1e-4 ? this.aim : next;
    const { link } = this.limits(this.order, this.reach);
    for (const o of this.ops) o.by = o.from.map((a) => this.plan.swing[a][o.i] * this.reach * link[o.i] * SIZE / (o.noise ? NOISE_CYCLES : 1));
  }

  release() {
    if (this.released) return;
    this.released = true;
    for (const o of this.ops) o.env.release();
    this.pitchEnv?.release();
  }

  /** Nothing left to hear, now or later. */
  get finished() {
    return this.silent;
  }

  lfo(dt) {
    const { wave, rate, delay, vib, trem } = this.plan.lfo;
    if (!(vib > 0 || trem > 0)) return 0;
    this.lfoPhase += dt * rate;
    if (this.lfoPhase >= 1) {
      this.lfoPhase %= 1;
      this.lfoHold = this.random() * 2 - 1;
    }
    const x = this.lfoPhase;
    const y = wave === 'square' ? (x < 0.5 ? 1 : -1) : wave === 'sawtooth' ? 1 - 2 * x : wave === 'triangle' ? 1 - 4 * Math.abs(((x + 0.25) % 1) - 0.5) : wave === 'random' ? this.lfoHold : Math.sin(2 * Math.PI * x);
    return y * (delay > 0 ? clamp((this.time - delay) / (delay * 0.5 + 0.05), 0, 1) : 1);
  }

  block() {
    const n = BLOCK * this.over;
    const { mixL, mixR, lineL, lineR, stereo } = this;
    mixL.fill(0);
    if (stereo) mixR.fill(0);
    if (this.aim !== this.reach) this.turn();
    if (!this.silent) {
      const dt = BLOCK / this.sr;
      const wobble = this.lfo(dt);
      this.time += dt;
      const cents = this.bend + this.plan.lfo.vib * wobble + (this.pitchEnv ? this.pitchEnv.step(dt) * 100 : 0);
      const tune = cents ? 2 ** (cents / 1200) : 1;
      const dip = this.plan.lfo.trem * (0.5 - 0.5 * wobble);
      let heard = false;
      for (const o of this.ops) {
        const x = o.env.step(dt);
        if (x !== o.x) { // held levels cost nothing
          o.x = x;
          o.gain = levelGain(x) * o.op.gain;
        }
        o.next = dip ? o.gain * (1 - dip * o.op.ams) : o.gain;
        if (o.op.out > 0 && (o.next > 0 || o.amp > 0 || o.env.stage < 2.5 || o.env.l[3] > 0)) heard = true;
      }
      this.silent = !heard;
      for (const voice of this.stack) this.cyclic ? this.bySample(voice, tune) : this.byOperator(voice, tune);
      for (const o of this.ops) o.amp = o.next;
    }
    if (this.over === 1) {
      for (let k = 0; k < n; k++) this.outL[k] = mixL[k];
      if (stereo) for (let k = 0; k < n; k++) this.outR[k] = mixR[k];
    } else {
      lineL.copyWithin(0, n);
      lineL.set(mixL, TAPS);
      this.decimate(lineL, this.outL);
      if (stereo) {
        lineR.copyWithin(0, n);
        lineR.set(mixR, TAPS);
        this.decimate(lineR, this.outR);
      }
    }
    this.at = 0;
  }

  /** Fast path: each operator writes a whole block, then feeds the next ones. */
  byOperator(voice, tune) {
    const n = BLOCK * this.over;
    const { mixL, mixR, buses, stereo } = this;
    for (const o of this.ops) {
      const { i, from, by, table: wave, loop, noise } = o;
      const out = buses[i];
      const step = ((o.op.f * tune * voice.tune) / this.rate / (noise ? NOISE_CYCLES : 1)) * SIZE;
      const grow = (o.next - o.amp) / n;
      let phase = voice.phase[i] + SAFE;
      let amp = o.amp;
      if (amp === 0 && o.next === 0) { // an operator that has died away only keeps its place
        if (!o.quiet) out.fill(0);
        o.quiet = true;
        phase += step * n;
        voice.phase[i] = phase - Math.floor(phase / SIZE) * SIZE;
        voice.last[i] = voice.prev[i] = 0;
        continue;
      }
      o.quiet = false;
      let mod = from.length ? buses[from[0]] : this.nothing;
      let g = from.length ? by[0] : 0;
      if (from.length > 1) {
        mod = buses[OPS];
        for (let k = 0; k < n; k++) mod[k] = buses[from[0]][k] * g;
        for (let e = 1; e < from.length; e++) {
          const a = buses[from[e]];
          const h = by[e];
          for (let k = 0; k < n; k++) mod[k] += a[k] * h;
        }
        g = 1;
      }
      if (loop > 0) {
        let y1 = voice.last[i];
        let y2 = voice.prev[i];
        for (let k = 0; k < n; k++) {
          phase += step;
          amp += grow;
          const x = phase + mod[k] * g + (y1 + y2) * loop;
          const j = x | 0;
          const a = wave[j & MASK];
          y2 = y1;
          y1 = (a + (x - j) * (wave[(j & MASK) + 1] - a)) * amp;
          out[k] = y1;
        }
        voice.last[i] = y1;
        voice.prev[i] = y2;
      } else {
        for (let k = 0; k < n; k++) {
          phase += step;
          amp += grow;
          const x = phase + mod[k] * g;
          const j = x | 0;
          const a = wave[j & MASK];
          out[k] = (a + (x - j) * (wave[(j & MASK) + 1] - a)) * amp;
        }
      }
      voice.phase[i] = phase - Math.floor(phase / SIZE) * SIZE;
      if (!(o.op.out > 0)) continue;
      const left = this.gain * o.left * (stereo ? voice.left : 1);
      for (let k = 0; k < n; k++) mixL[k] += out[k] * left;
      if (stereo) {
        const right = this.gain * o.right * voice.right;
        for (let k = 0; k < n; k++) mixR[k] += out[k] * right;
      }
    }
  }

  /** Free matrices may loop back; operators then read what the others did one sample ago. */
  bySample(voice, tune) {
    const n = BLOCK * this.over;
    const { mixL, mixR, ops, stereo } = this;
    const { phase, last, prev } = voice;
    for (let k = 0; k < n; k++) {
      let l = 0;
      let r = 0;
      for (let q = 0; q < ops.length; q++) {
        const o = ops[q];
        const { i, from, by, table: wave } = o;
        let x = SAFE + (phase[i] += ((o.op.f * tune * voice.tune) / this.rate / (o.noise ? NOISE_CYCLES : 1)) * SIZE);
        if (o.loop > 0) x += (last[i] + prev[i]) * o.loop;
        for (let e = 0; e < from.length; e++) x += last[from[e]] * by[e];
        const j = x | 0;
        const a = wave[j & MASK];
        const y = (a + (x - j) * (wave[(j & MASK) + 1] - a)) * (o.amp + ((o.next - o.amp) * (k + 1)) / n);
        prev[i] = last[i];
        last[i] = y;
        l += y * o.left;
        r += y * o.right;
      }
      mixL[k] += l * this.gain * (stereo ? voice.left : 1);
      if (stereo) mixR[k] += r * this.gain * voice.right;
    }
    for (let i = 0; i < OPS; i++) phase[i] -= Math.floor(phase[i] / SIZE) * SIZE;
  }

  decimate(line, out) {
    for (let k = 0; k < BLOCK; k++) {
      const mid = 2 * k + 33;
      let y = line[mid] * 0.5;
      for (let j = 0; j < 16; j++) y += HALF[j] * (line[mid - 2 * j - 1] + line[mid + 2 * j + 1]);
      out[k] = y;
    }
  }

  /** Write `count` samples from `offset`. The result does not depend on how the calls are cut. */
  render(left, right, offset, count) {
    for (let i = 0; i < count; i++) {
      if (this.at === BLOCK) this.block();
      left[offset + i] = this.outL[this.at];
      right[offset + i] = this.stereo ? this.outR[this.at] : this.outL[this.at];
      this.at++;
    }
  }
}

/** A whole note as two channels, for places without an audio worklet. */
export function renderNote(plan, sampleRate, seconds, gate = Infinity) {
  const voice = new OperatorVoice(plan, sampleRate);
  const length = Math.ceil(seconds * sampleRate);
  const out = [new Float32Array(length), new Float32Array(length)];
  const off = Math.min(length, Math.round(gate * sampleRate));
  voice.render(out[0], out[1], 0, off);
  if (off < length) {
    voice.release();
    voice.render(out[0], out[1], off, length - off);
  }
  return out;
}
