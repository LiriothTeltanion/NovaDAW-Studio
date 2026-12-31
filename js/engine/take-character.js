// What a correct take may still lack: a chorus that grows, some air on top and room to the sides.
// `measureTake` says whether a take came out right; this says whether it moves.

const CHORUS = /^(final |last |post-)?(chorus|hook|drop|coro|estribillo|פזמון)/i;
const VERSE = /^(verse|verso|estrofa|בית)/i;

/**
 * Where each sung part of the lyric falls, from the seconds of its lines.
 * @param {string} lyrics with its [Section] marks
 * @param {{ start: number|null, end: number|null }[]} lines one for each sung line, in order
 * @returns {{ kind: 'chorus'|'verse'|'other', start: number, end: number }[]}
 */
export function sungSpans(lyrics, lines) {
  const out = [];
  let kind = 'other', open = null, at = 0;
  for (const raw of String(lyrics).split('\n')) {
    const text = raw.trim();
    if (!text) continue;
    const mark = text.match(/^\[(.*)\]$/);
    if (mark) { kind = CHORUS.test(mark[1]) ? 'chorus' : VERSE.test(mark[1]) ? 'verse' : 'other'; open = null; continue; }
    const line = lines[at++];
    if (!line || line.start === null || line.end === null || line.end <= line.start) continue;
    if (open) open.end = Math.max(open.end, line.end);
    else out.push(open = { kind, start: line.start, end: line.end });
  }
  return out;
}

/** Second-order filter, low or high, run over a copy. */
function pass(x, sampleRate, freq, high) {
  const w = (2 * Math.PI * Math.min(freq, sampleRate * 0.45)) / sampleRate, c = Math.cos(w), a = Math.sin(w) / Math.SQRT2, n = 1 + a;
  const b1 = (high ? -(1 + c) : 1 - c) / n, b0 = Math.abs(b1) / 2, a1 = (-2 * c) / n, a2 = (1 - a) / n;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
const power = (x, from = 0, to = x.length) => { let s = 0; for (let i = from; i < to; i++) s += x[i] * x[i]; return s / Math.max(1, to - from); };
const db = (v) => 10 * Math.log10(v + 1e-12);
const between = (v, low, high) => Math.max(0, Math.min(1, (v - low) / (high - low)));

/**
 * @returns {{ lift: number|null, air: number, width: number }} in dB: chorus over verse, the top octaves over the
 *   middle, and the sides over the centre.
 */
export function measureCharacter(channels, sampleRate, spans = []) {
  const [l, r = l] = channels;
  const mid = new Float32Array(l.length), side = new Float32Array(l.length);
  for (let i = 0; i < l.length; i++) { mid[i] = (l[i] + r[i]) / 2; side[i] = (l[i] - r[i]) / 2; }
  // The low end says little about how loud something feels, and it is always in the centre.
  const body = pass(mid, sampleRate, 200, true), sides = pass(side, sampleRate, 200, true);
  const level = (kind) => {
    let sum = 0, long = 0;
    for (const s of spans) {
      if (s.kind !== kind) continue;
      const a = Math.max(0, Math.round(s.start * sampleRate)), b = Math.min(l.length, Math.round(s.end * sampleRate));
      if (b > a) { sum += (power(body, a, b) + power(sides, a, b)) * (b - a); long += b - a; }
    }
    return long ? db(sum / long) : null;
  };
  const chorus = level('chorus'), verse = level('verse');
  return {
    lift: chorus === null || verse === null ? null : chorus - verse,
    air: db(power(pass(mid, sampleRate, 7000, true))) - db(power(pass(body, sampleRate, 2500, false))),
    width: db(power(sides)) - db(power(body)),
  };
}

/** Each part from 0 to 1. A chorus of the same size as the verse is worth nothing; three decibels are already felt. */
export const characterParts = ({ lift, air, width }) => ({
  ...(lift !== null && { lift: between(lift, 0, 3.5) }),
  air: between(air, -20, -11),
  width: between(width, -12, -4),
});
export const CHARACTER_PARTS = { lift: 'Estribillo', air: 'Brillo', width: 'Anchura' };
const WEIGHT = { lift: 0.5, air: 0.25, width: 0.25 };

/** The measure of a take with its character counted in: between two correct takes, the one that grows wins. */
export function withCharacter(measure, character) {
  if (!character) return measure;
  const parts = characterParts(character);
  const all = Object.keys(parts).reduce((s, k) => s + WEIGHT[k], 0);
  const share = Object.entries(parts).reduce((s, [k, v]) => s + v * WEIGHT[k], 0) / all;
  return { ...measure, character, parts: { ...measure.parts, ...parts }, score: Math.round(0.75 * measure.score + 25 * share) };
}
