// The line of a voice or a whistle: pitch, loudness and clarity every 10 ms.
// Each instant proposes several pitches (difference function, the idea behind YIN) and the smoothest path through them
// wins, so a breathy instant or a strong overtone does not send the line an octave away. When the small network of
// `js/ear` has listened too, it says whether somebody is singing and in which octave; this file keeps the decimals.
import { trackAt } from '../ear/track.js';

const RATE = 16000;
export const HOP = 0.01;
const STEP = RATE * HOP;
const WINDOW = 560; // 35 ms
const LONGEST = 266; // 60 Hz
const SHORTEST = 4; // 4000 Hz, the top of a whistle
const REST = 0.4; // cost of calling an instant «no pitch»

/** Mono copy at 16 kHz, softened so that nothing above the new range folds back. */
export function mono(channels, sampleRate) {
  const ratio = sampleRate / RATE;
  const out = new Float32Array(Math.floor(channels[0].length / ratio));
  const reach = Math.max(1, ratio);
  for (let i = 0; i < out.length; i++) {
    const at = i * ratio;
    let sum = 0;
    let weight = 0;
    for (let j = Math.ceil(at - reach); j <= at + reach; j++) {
      if (j < 0 || j >= channels[0].length) continue;
      const w = 1 - Math.abs(j - at) / (reach + 1e-9) + 1e-6;
      for (const c of channels) sum += c[j] * w;
      weight += w;
    }
    out[i] = weight ? sum / weight / channels.length : 0;
  }
  return out;
}

const curve = new Float32Array(LONGEST + 2);

/** Pitches that could sound around a sample: [{ midi, cost }], the likeliest first. */
function candidates(x, centre) {
  let run = 0;
  for (let lag = 1; lag <= LONGEST + 1; lag++) {
    const from = centre - ((WINDOW + lag) >> 1);
    let s = 0;
    for (let i = from; i < from + WINDOW; i += 2) { const e = x[i] - x[i + lag]; s += e * e; }
    run += s;
    curve[lag] = run ? (s * lag) / run : 1;
  }
  const found = [];
  for (let lag = SHORTEST; lag <= LONGEST; lag++) {
    if (curve[lag] > 0.6 || curve[lag] > curve[lag - 1] || curve[lag] > curve[lag + 1]) continue;
    // The true bottom of a short valley falls between two samples.
    const [a, c, bend] = [curve[lag - 1], curve[lag + 1], curve[lag - 1] - 2 * curve[lag] + curve[lag + 1]];
    const depth = Math.max(0, curve[lag] - (bend > 1e-9 && lag < 30 ? (a - c) ** 2 / (8 * bend) : 0));
    if (depth > 0.5) continue;
    let fine = valley(lag);
    // Short periods are a few samples long: measuring many of them at once gives the decimals.
    if (lag < 40) {
      const many = Math.floor(200 / fine);
      if (many > 1) {
        let at = Math.round(fine * many);
        for (const d of [-1, 1]) if (curve[at + d] < curve[at]) at += d;
        fine = valley(at) / many;
      }
    }
    found.push({ midi: 69 + 12 * Math.log2(RATE / fine / 440), cost: depth + 0.02 * Math.log2(lag / SHORTEST) });
  }
  return found.sort((a, b) => a.cost - b.cost).slice(0, 6);
}
function valley(lag) {
  const [a, b, c] = [curve[lag - 1], curve[lag], curve[lag + 1]];
  const bend = a - 2 * b + c;
  return lag + (bend > 1e-9 ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * bend))) : 0);
}

const percentile = (list, share) => Float32Array.from(list).sort()[Math.min(list.length - 1, Math.floor(share * list.length))] ?? 0;

const TOP = 95.5; // above this note the network does not listen: whistles go on as before

/** What the network says weighs on what each instant proposes. */
function advise(list, { midi, sure }) {
  if (sure < 0.5) return { list: list.map((c) => (c.midi > TOP ? c : { midi: c.midi, cost: c.cost + (0.5 - sure) * 1.1 })), rest: REST };
  const out = list.map((c) => ({ midi: c.midi, cost: c.midi > TOP ? c.cost + 0.3 * sure : 0.4 * c.cost + Math.min(1.1, Math.max(0, Math.abs(c.midi - midi) - 0.25)) * sure }));
  if (!out.some((c) => Math.abs(c.midi - midi) < 0.35)) out.push({ midi, cost: 0.08 + 0.3 * (1 - sure) });
  return { list: out, rest: REST + 0.6 * sure };
}

/** Reads a recording piece by piece, so a page can keep drawing meanwhile. `track` is what the network heard, if it did. */
export function voiceReader(channels, sampleRate, track = null) {
  const body = mono(channels, sampleRate);
  const pad = WINDOW + LONGEST;
  const x = new Float32Array(body.length + 2 * pad);
  x.set(body, pad);
  const count = Math.floor(body.length / STEP);
  const level = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    let e = 0;
    for (let j = pad + i * STEP - 160; j < pad + i * STEP + 160; j++) e += x[j] * x[j];
    level[i] = Math.sqrt(e / 320);
  }
  // How open the vowel is: energy above 1.2 kHz against all of it. «Uh» is dark, «ih» and «ah» are bright.
  const bright = new Float32Array(count);
  const soft = 1 - Math.exp((-2 * Math.PI * 1200) / RATE);
  let slow = 0;
  let slower = 0;
  for (let i = 0; i < count; i++) {
    let high = 0;
    let all = 1e-9;
    for (let j = pad + i * STEP; j < pad + (i + 1) * STEP; j++) {
      slow += (x[j] - slow) * soft;
      slower += (slow - slower) * soft;
      high += (x[j] - slower) ** 2;
      all += slower ** 2;
    }
    bright[i] = 10 * Math.log10((high + 1e-9) / all);
  }
  const loud = percentile(level, 0.95);
  const floor = Math.max(0.0008, Math.min(loud * 0.2, Math.max(loud * 0.035, percentile(level, 0.08) * 2)));
  const options = new Array(count);
  let done = 0;
  // Softer than the noise of the room, and the network does not hear a voice either.
  const silent = (i) => level[i] < floor && !(track && level[i] > 0.0004 && trackAt(track, i * HOP).sure > 0.6);
  return {
    count,
    get progress() { return count ? done / count : 1; },
    /** Read some more instants; true while there is work left. */
    read(most = Infinity) {
      for (const stop = Math.min(count, done + most); done < stop; done++) options[done] = silent(done) ? [] : candidates(x, pad + done * STEP);
      return done < count;
    },
    finish() {
      let rests = null;
      if (track) {
        rests = new Float32Array(count);
        for (let i = 0; i < count; i++) { const a = silent(i) ? { list: [], rest: 0 } : advise(options[i], trackAt(track, i * HOP)); options[i] = a.list; rests[i] = a.rest; }
      }
      return { ...walk(options, level, floor, rests), bright, trained: Boolean(track) };
    },
  };
}

/** Cheapest path through the options of every instant. */
function walk(options, level, floor, rests = null) {
  const n = options.length;
  const midi = new Float32Array(n);
  const clear = new Float32Array(n);
  const back = new Array(n);
  let before = [{ midi: 0, cost: 0 }];
  options.forEach((list, i) => {
    const quiet = level[i] < floor;
    const now = [{ midi: 0, own: rests ? rests[i] : quiet ? 0 : REST }, ...list.map((c) => ({ midi: c.midi, own: c.cost }))];
    back[i] = now.map((s) => {
      let best = 0;
      let cost = Infinity;
      before.forEach((b, j) => {
        const move = b.midi && s.midi ? Math.min(0.55, Math.abs(b.midi - s.midi) * 0.06) : b.midi === s.midi ? 0 : 0.09;
        if (b.cost + move < cost) { cost = b.cost + move; best = j; }
      });
      s.cost = cost + s.own;
      return best;
    });
    before = now;
    options[i] = now;
  });
  let at = before.reduce((best, s, i) => (s.cost < before[best].cost ? i : best), 0);
  for (let i = n - 1; i >= 0; i--) {
    const s = options[i][at];
    midi[i] = s.midi;
    clear[i] = s.midi ? Math.max(0, 1 - s.own) : 0;
    at = back[i][at];
  }
  return { hop: HOP, midi, level, clear, floor };
}

/** The whole line at once. @returns {{ hop: number, midi: Float32Array, level: Float32Array, clear: Float32Array, floor: number }} midi 0 = no pitch */
export function voiceLine(channels, sampleRate, track = null) {
  const r = voiceReader(channels, sampleRate, track);
  r.read();
  return r.finish();
}

/** Pitch of one short block, for drawing while somebody sings. 0 when there is none. */
export function pitchNow(block, sampleRate) {
  const x = mono([block], sampleRate);
  if (x.length < WINDOW + 40) return 0;
  const pad = WINDOW + LONGEST;
  const wide = new Float32Array(x.length + 2 * pad);
  wide.set(x, pad);
  const best = candidates(wide, pad + (x.length >> 1))[0];
  return best && best.cost < 0.32 ? best.midi : 0;
}
