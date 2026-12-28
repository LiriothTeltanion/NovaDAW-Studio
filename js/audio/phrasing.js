// How a recorded instrument is played from one note to the next: tied notes, a line that breathes, no recording twice
// in a row, strengths without steps, and a section of players instead of one. All of it is off until a sound asks for it.
import { rand } from '../rand.js';
import { clamp } from '../util.js';

const db = (x) => 10 ** (x / 20);

export const newPhrase = () => ({ memory: new Map(), chord: false });

/**
 * What the line asks of a note.
 * @param last state of the note before: { key, start, end, phrase } or nothing
 * @param now { time, key, held: the way of playing keeps its sound }
 * @returns tied 0–1, `from` semitones where the slide starts, `skip` seconds of attack left out, `level`, `recent` takes of this key
 */
export function phraseOf(last, { time, key, held }, amount) {
  const before = last?.phrase ?? newPhrase();
  const together = Boolean(last) && Math.abs(time - last.start) < 0.03; // notes of one chord
  const near = Boolean(last) && !together && time - last.end < 0.06 && time > last.start;
  const jump = last ? key - last.key : 0;
  const far = Math.abs(jump);
  const { memory } = before;
  if (!memory.has(key)) memory.set(key, []);
  const out = { memory, recent: memory.get(key), held, chord: together, tied: 0, from: 0, skip: 0, level: 1 };
  if (near && held && !before.chord && far >= 1 && far <= 12) {
    out.tied = amount * (far <= 2 ? 1 : far <= 7 ? 0.85 : 0.65);
    out.from = clamp(-jump, -2, 2, 0) * 0.7 * out.tied;
    out.skip = 0.05 + 0.07 * out.tied;
  }
  if (last && !together && time - last.start < 1.6) {
    // A line that climbs grows and one that falls rests; the same note again comes from the other bow or breath.
    const again = far === 0 && time - last.start < 0.4;
    out.turn = again ? 1 - (before.turn ?? 0) : 0;
    out.level = db(amount * (clamp(jump * 0.3, -1.4, 1.4, 0) - (out.turn ? 0.9 : 0)));
  }
  return out;
}

/** Decibels of brightness that carry a recording from the soft to the strong end of its own band, so that strengths meet. */
export function shadeOf(zones, own, vel, amount) {
  if (!own.length) return 0;
  const { v0, v1 } = own[0];
  const top = Math.min(1, v1);
  const alone = v0 <= 0.01 && top >= 0.99;
  return amount * (alone ? clamp((vel - 0.75) * 12, -8, 2.5, 0) : clamp((vel - (v0 + top) / 2) / Math.max(0.05, top - v0), -0.5, 0.5, 0) * 5);
}

const settled = new WeakMap();
/** Seconds that a recording needs to reach its full sound: the bow or the breath getting going. */
export function settledAt(buffer) {
  if (settled.has(buffer)) return settled.get(buffer);
  const list = strengths(buffer, 0.9);
  const body = [...list.slice(Math.min(30, list.length >> 1))].sort((a, b) => a - b);
  const full = body[body.length >> 1] ?? 0;
  const at = Math.max(0, list.findIndex((x) => x >= full * 0.75)) / 100;
  const found = Math.min(0.4, buffer.duration * 0.3, at);
  settled.set(buffer, found);
  return found;
}
/** Strength of every hundredth of a second. */
function strengths(buffer, seconds) {
  const x = buffer.getChannelData(0);
  const n = Math.round(buffer.sampleRate / 100);
  const out = [];
  for (let i = 0; i + n <= Math.min(x.length, buffer.sampleRate * seconds); i += n) { let e = 0; for (let j = i; j < i + n; j++) e += x[j] * x[j]; out.push(Math.sqrt(e / n)); }
  return out;
}
const loudness = new WeakMap();
const loudOf = (buffer) => {
  if (!loudness.has(buffer)) { const list = strengths(buffer, 1.2).slice(8); loudness.set(buffer, 10 * Math.log10(list.reduce((s, x) => s + x * x, 0) / Math.max(1, list.length) + 1e-9)); }
  return loudness.get(buffer);
};
/**
 * Decibels that carry a recording to where its strength falls between two bands, so that playing a little harder is
 * a little louder and not another instrument. `find` looks for notes, `sample` gives their sound when it is in memory.
 */
export function evenOf(find, zones, own, want, sample, amount) {
  if (!own.length) return 0;
  const { v0, v1 } = own[0];
  const top = Math.min(1, v1);
  const mid = (v0 + top) / 2;
  const up = want.vel > mid;
  if (up ? top >= 0.99 : v0 <= 0.01) return 0;
  const other = find(zones, { ...want, vel: up ? Math.min(1, top + 0.02) : Math.max(0.01, v0 - 0.02) }).find((z) => z.v0 !== v0 && sample(z));
  const mine = sample(own[0]);
  if (!other || !mine) return 0;
  const middle = (other.v0 + Math.min(1, other.v1)) / 2;
  const step = other.g + loudOf(sample(other)) - own[0].g - loudOf(mine);
  return clamp((amount * step * (want.vel - mid)) / (middle - mid), -9, 9, 0);
}

/** A held note that opens and rests instead of standing still. Returns where the voice has to be connected. */
export function swell(ctx, dest, { time, attack, amount, tied }) {
  const arc = ctx.createGain();
  arc.novaHome = dest;
  const low = 1 - (tied ? 0.08 : 0.2) * amount;
  arc.gain.setValueAtTime(low, time);
  arc.gain.setTargetAtTime(1 + 0.06 * amount, time + attack * 0.5, 0.16);
  arc.gain.setTargetAtTime(1 - 0.1 * amount, time + attack + 0.9, 0.7);
  arc.connect(dest);
  return arc;
}

/** Players of a section, besides the first one. */
export const playersOf = (amount) => (amount > 0.01 ? Math.max(1, Math.round(amount * 6)) : 0);
/** Chairs of the section, from side to side, further apart when there are more players. */
export function seatsOf(amount) {
  const n = playersOf(amount);
  return Array.from({ length: n }, (_, i) => clamp((i % 2 ? 1 : -1) * (0.35 + (0.5 * ((i >> 1) + 1)) / Math.ceil(n / 2)) * Math.min(1, 0.5 + amount * 0.5), -0.9, 0.9, 0));
}
/**
 * The rest of the section: each player takes the recording of a neighbouring note when there is one, comes in at a
 * moment of its own, sits in another chair and is never exactly in tune.
 * @param pick (semitones away) → zones @param add (zones, { pan, late, level, cents, from })
 * @returns {number} gain that leaves the section as loud as one player
 */
export function addPlayers(amount, { pick, add, held }) {
  const seats = seatsOf(amount);
  const used = new Set(pick(0).map((z) => z.f));
  const others = [];
  for (const by of [1, -1, 2, -2, 3, -3, 4, -4]) {
    const zones = pick(by);
    if (zones.length && !used.has(zones[0].f)) { others.push(zones); zones.forEach((z) => used.add(z.f)); }
  }
  const all = [...others, pick(0)].filter((z) => z.length);
  let sum = 1;
  for (let i = 0; i < seats.length && all.length; i++) {
    const zones = all[i % all.length];
    const level = 0.82 - 0.03 * i;
    add(zones, { pan: seats[i], late: 0.004 + rand() * (held ? 0.03 : 0.018), level, cents: (rand() * 2 - 1) * 8 + (i % 2 ? 2 : -2), from: held ? 0.03 + rand() * 0.12 : 0 });
    sum += level * level;
  }
  return 1 / Math.sqrt(sum);
}
