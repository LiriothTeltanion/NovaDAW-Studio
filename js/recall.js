// «Get back what I just played»: turns the last minute of played notes into pattern notes.
import { clamp, stepSeconds } from './util.js';

export const RECALL_SECONDS = 60;
const GAP = 4; // seconds of silence that separate two phrases

/**
 * Last phrase of `events` ({ track, pitch, velocity, on, off, pattern, local }, times in seconds).
 * Notes played over a pattern keep their place in it; notes played in silence start at step 0.
 */
export function lastPhrase(events, { bpm, grid = 1, now = Infinity, total = () => Infinity, max = 128 }) {
  const list = events.filter((e) => now === Infinity || now - (e.off ?? now) < RECALL_SECONDS);
  const last = list.at(-1);
  if (!last) return null;
  const phrase = [last];
  for (let i = list.length - 2; i >= 0; i--) {
    const e = list[i];
    if (e.track !== last.track) continue;
    if (e.pattern !== last.pattern || phrase[0].on - (e.off ?? phrase[0].on) > GAP) break;
    phrase.unshift(e);
  }
  const snap = (v) => Math.round(v / grid) * grid;
  const inPattern = last.pattern !== null;
  const limit = inPattern ? total(last.pattern) : max;
  const seconds = stepSeconds(bpm);
  const notes = [];
  for (const e of phrase) {
    let step = snap(inPattern ? e.local : (e.on - phrase[0].on) / seconds);
    if (inPattern) step %= limit;
    if (step >= limit) break;
    const length = clamp(snap(((e.off ?? e.on + seconds) - e.on) / seconds), grid, limit - step, grid);
    if (!notes.some((n) => n.step === step && n.pitch === e.pitch)) notes.push({ step, pitch: e.pitch, length, velocity: clamp(e.velocity, 0.05, 1, 0.8) });
  }
  const end = Math.max(...notes.map((n) => n.step + n.length));
  return { track: last.track, pattern: last.pattern, notes, bars: Math.max(1, Math.ceil(end / 16)) };
}
