// Synthetic singers with a known truth, to measure how well a hum is understood. Pure code: no recordings.
import { rngFrom } from '../../js/rand.js';
import { scaleClasses } from '../../js/theory.js';

export const RATE = 44100;
const TAU = 2 * Math.PI;

/** Singers: range centre and how strong each harmonic of the throat is. */
export const SINGERS = {
  hombre: { center: 52, tilt: 1.1, formants: [[600, 130], [1050, 160], [2500, 300]] },
  mujer: { center: 66, tilt: 1.2, formants: [[750, 150], [1250, 180], [2900, 320]] },
  mmm: { center: 57, tilt: 2, formants: [[270, 120], [1000, 500]] },
  silbido: { center: 87, whistle: true },
};

/** Bars of melody rhythm, in 16ths. The last one ends a phrase and leaves room to breathe. */
const RHYTHMS = [[4, 4, 4, 4], [2, 2, 4, 4, 4], [4, 2, 2, 4, 4], [6, 2, 4, 4], [2, 2, 2, 2, 4, 4], [8, 4, 4], [4, 4, 2, 2, 4], [6, 2, 8], [3, 3, 2, 4, 4], [4, 4, 8]];
const ENDINGS = [[4, 4, -8], [8, -8], [4, 6, -6], [2, 2, 8, -4], [12, -4]];

/** A singable line in a key: steps, thirds and some leaps, ending at home. [{ step, length, pitch }] */
export function writeMelody({ key, mode, bars = 8, center = 60, seed = 1, leaps = 0.15 }) {
  const random = rngFrom(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const classes = scaleClasses(key, mode);
  const ladder = [];
  for (let n = center - 9; n <= center + 10; n++) if (classes.has(((n % 12) + 12) % 12)) ladder.push(n);
  const home = ladder.reduce((best, n, i) => ((n - key) % 12 === 0 && Math.abs(n - center) < Math.abs(ladder[best] - center) ? i : best), ladder.findIndex((n) => (n - key) % 12 === 0));
  const notes = [];
  let at = home + pick([0, 0, 2, 4]);
  for (let bar = 0; bar < bars; bar++) {
    const last = bar === bars - 1;
    const rhythm = bar % 2 ? pick(ENDINGS) : pick(RHYTHMS);
    let step = bar * 16;
    rhythm.forEach((r, i) => {
      if (r > 0) {
        if (notes.length) {
          const jump = random();
          const by = jump < leaps ? pick([4, 5, 7, 3]) : jump < leaps + 0.25 ? 2 : jump < leaps + 0.4 ? 0 : 1;
          at += by * (at > home + 4 ? -1 : at < home - 1 ? 1 : random() < 0.5 ? 1 : -1);
        }
        // Strong beats prefer the notes of the home chord, as real tunes do.
        const degree = (((at - home) % 7) + 7) % 7;
        if (step % 16 === 0 && [1, 3, 6].includes(degree) && random() < 0.6) at += random() < 0.5 ? 1 : -1;
        at = Math.max(0, Math.min(ladder.length - 1, at));
        if (last && !rhythm.slice(i + 1).some((x) => x > 0)) at = home;
        notes.push({ step, length: r, pitch: ladder[at] });
      }
      step += Math.abs(r);
    });
  }
  return notes;
}

const gaussOf = (random) => () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(TAU * random());

/**
 * Sing a melody. `rough` 0 is a careful singer in a quiet room; 1 is a tired one beside a fan.
 * @returns {{ samples: Float32Array, rate: number, notes: { start, end, pitch, vib }[] }} times in seconds
 */
export function sing(melody, { bpm = 100, singer = 'hombre', syllable = 'ta', rough = 0, seed = 1, lead = 0.35, vibrato = 0.35, tuning = 0, rate = RATE } = {}) {
  const random = rngFrom(seed * 7919 + 13);
  const gauss = gaussOf(random);
  const voice = SINGERS[singer];
  const sps = 60 / bpm / 4;
  const total = melody.at(-1).step + melody.at(-1).length;
  const length = lead + total * sps + 0.6;
  const n = Math.ceil(length * rate);
  const cents = tuning + (rough ? (random() - 0.5) * 60 : 0);
  const drift = rough * (random() < 0.5 ? -1 : 1) * 45;
  const truth = melody.map((m, i) => {
    const next = melody[i + 1];
    const start = lead + m.step * sps + gauss() * (0.006 + rough * 0.02);
    const legato = next && next.step === m.step + m.length;
    const off = lead + (m.step + m.length) * sps - (legato ? 0 : 0.06 + random() * 0.05);
    return { start, end: off, pitch: m.pitch, legato, vib: m.length >= 4 && random() < 0.75 ? 100 * vibrato * (0.7 + 0.6 * random()) : 0, level: 0.55 + 0.45 * random(), wrong: gauss() * (4 + rough * 16), scoop: random() < 0.08 + 0.22 * rough ? -(0.7 + 1.1 * random()) : 0, step: m.step, length: m.length };
  });
  truth.forEach((t, i) => { if (t.legato) t.end = truth[i + 1].start; });

  // Control curves every 2 ms: pitch (semitones), loudness and noise.
  const tick = 0.002;
  const frames = Math.ceil(length / tick) + 1;
  const pitch = new Float64Array(frames);
  const amp = new Float64Array(frames);
  const spit = new Float64Array(frames);
  let wander = 0;
  truth.forEach((t, i) => {
    const before = i && truth[i - 1].legato ? truth[i - 1] : null;
    const glide = syllable === 'legato' ? 0.035 + 0.05 * random() : 0.025;
    const rateHz = 5 + random();
    const from = Math.max(0, Math.round(t.start / tick));
    const to = Math.min(frames, Math.round(t.end / tick));
    for (let f = from; f < to; f++) {
      const s = (f - from) * tick;
      const left = (to - f) * tick;
      wander = wander * 0.995 + gauss() * (0.0012 + rough * 0.0022);
      let v = t.pitch + (cents + t.wrong + drift * (f / frames)) / 100 + wander;
      if (t.scoop) v += t.scoop * Math.max(0, 1 - s / 0.09);
      if (before && !t.scoop) v += (before.pitch - t.pitch) * Math.max(0, 1 - s / glide);
      if (t.vib) v += (t.vib / 100) * Math.min(1, Math.max(0, (s - 0.12) / 0.15)) * Math.sin(TAU * rateHz * s);
      pitch[f] = v;
      const attack = { ta: 0.012, da: 0.025, la: 0.03, legato: 0.03 }[syllable];
      const soft = before ? { ta: 0, da: 0.12, la: 0.42, legato: before.pitch === t.pitch ? 0.3 : 0.85 }[syllable] : 0;
      let a = t.level * (soft + (1 - soft) * Math.min(1, s / attack));
      if (!t.legato) a *= Math.min(1, left / 0.05);
      else if (syllable === 'ta') a *= left < 0.035 ? 0 : Math.min(1, (left - 0.035) / 0.015);
      else a *= Math.min(1, Math.max(soft || 0.12, left / 0.03));
      amp[f] = a * (1 + 0.12 * Math.sin(TAU * 0.7 * s)) * (t.vib ? 1 + 0.12 * Math.sin(TAU * rateHz * s + 1) : 1);
      if (syllable === 'ta' && s < 0.012) spit[f] = 0.25 * t.level;
    }
  });
  for (let f = 1; f < frames; f++) if (!pitch[f]) pitch[f] = pitch[f - 1];

  const out = new Float32Array(n);
  const harmonics = voice.whistle ? 2 : 24;
  const gains = new Float64Array(harmonics + 1);
  let phase = 0;
  let hiss = 0;
  let level = 0;
  for (let i = 0; i < n; i++) {
    const at = i / rate / tick;
    const f = Math.min(frames - 2, Math.floor(at));
    const x = at - f;
    const hz = 440 * 2 ** ((pitch[f] * (1 - x) + pitch[f + 1] * x - 69) / 12);
    if (i % 64 === 0) for (let h = 1; h <= harmonics; h++) {
      if (voice.whistle) { gains[h] = h === 1 ? 1 : 0.02; continue; }
      const g = voice.formants.reduce((s, [c, w]) => s + 1 / (1 + ((hz * h - c) / w) ** 2), 0.12);
      gains[h] = hz * h < rate / 2.3 ? g / h ** voice.tilt : 0;
    }
    phase += hz / rate;
    phase -= Math.floor(phase);
    level += ((amp[f] * (1 - x) + amp[f + 1] * x) - level) * 0.02;
    let v = 0;
    for (let h = 1; h <= harmonics; h++) if (gains[h]) v += gains[h] * Math.sin(TAU * phase * h);
    hiss = 0.6 * hiss + 0.4 * (random() * 2 - 1);
    const breath = hiss * (0.012 + 0.05 * rough) * (voice.whistle ? 1.6 : 1);
    out[i] = level * (v * 0.3 + breath) + spit[f] * hiss * 0.5 + hiss * (0.0006 + 0.004 * rough);
  }
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < n; i++) out[i] *= 0.5 / top;
  return { samples: out, rate, notes: truth };
}

/** Beatbox hits: [[seconds, 'kick'|'snare'|'hat'|'openhat'|'tom'|'clap'|'rim'|'crash', loudness]]. `phone`: a small microphone, deaf below 300 Hz. */
export function beatbox(hits, { rough = 0, seed = 1, rate = RATE, phone = false } = {}) {
  const random = rngFrom(seed * 31 + 5);
  const out = new Float32Array(Math.ceil((hits.at(-1)[0] + 0.6) * rate));
  for (const [time, kind, loud = 1] of hits) {
    const from = Math.floor(time * rate);
    const tone = 1 + (random() - 0.5) * 0.3 * (0.4 + rough);
    let phase = 0;
    let low = 0;
    let last = 0;
    const size = { kick: 0.13, snare: 0.17, hat: 0.06, openhat: 0.28, tom: 0.24, clap: 0.12, rim: 0.05, crash: 0.55 }[kind];
    for (let i = 0; i < size * rate && from + i < out.length; i++) {
      const t = i / rate;
      const noise = random() * 2 - 1;
      let v;
      if (kind === 'kick') {
        phase += (tone * (70 + 130 * Math.exp(-t / 0.02))) / rate;
        low += (noise - low) * 0.12;
        v = Math.sin(TAU * phase) * Math.exp(-t / 0.045) + low * 0.9 * Math.exp(-t / 0.01);
      } else if (kind === 'snare') {
        low += (noise - low) * Math.min(1, 0.42 * tone);
        phase += (190 * tone) / rate;
        v = low * 1.1 * Math.exp(-t / 0.055) + 0.25 * Math.sin(TAU * phase) * Math.exp(-t / 0.03);
      } else if (kind === 'tom') {
        phase += (tone * (120 + 90 * Math.exp(-t / 0.05))) / rate;
        v = 0.9 * Math.sin(TAU * phase) * Math.exp(-t / 0.09) + 0.25 * Math.sin(TAU * phase * 2) * Math.exp(-t / 0.05);
      } else if (kind === 'clap') {
        low += (noise - low) * 0.22 * tone; // a hollow «pah», without the voice of a snare
        v = 1.5 * (low - last * 0.6) * Math.exp(-t / 0.03);
        last = low;
      } else if (kind === 'rim') {
        phase += (1150 * tone) / rate;
        v = 0.8 * Math.sin(TAU * phase) * Math.exp(-t / 0.008);
      } else {
        const high = noise - last;
        last = noise;
        v = 0.42 * high * Math.exp(-t / ({ hat: 0.016, crash: 0.24 }[kind] ?? 0.11));
      }
      out[from + i] += v * loud * 0.6 * Math.min(1, i / 40, (size * rate - i) / 400);
    }
  }
  if (phone) for (let pass = 0; pass < 2; pass++) {
    const keep = 1 / (1 + (TAU * 300) / rate);
    let before = 0;
    let y = 0;
    for (let i = 0; i < out.length; i++) { const x = out[i]; y = keep * (y + x - before); before = x; out[i] = y; }
  }
  for (let i = 0; i < out.length; i++) out[i] += (random() * 2 - 1) * (0.0008 + 0.006 * rough);
  return { samples: out, rate };
}
