// Tempo and pitch of an audio region, each on its own. A region may carry
// `warp`: { bpm, follow, semis, cents }: the tempo the audio was played at, whether it follows the
// song, and a change of pitch that keeps the speed. The processed audio is a derived buffer kept in
// memory under `warpKey`; the stored take never changes.
import { workKey, workOf } from './tune.js';
import { clamp } from './util.js';

export const TEMPO_RANGE = [40, 240];
/** Beyond these ratios stretching is easy to hear. */
export const CLEAN_RATIO = [0.75, 1.34];

/** Output length divided by source length: 1 when the region does not follow the song. */
export const ratioOf = (p, c) => (c.warp?.follow && c.warp.bpm ? c.warp.bpm / p.bpm : 1);
export const semisOf = (c) => (c.warp ? c.warp.semis + c.warp.cents / 100 : 0);

const near = (a, b) => Math.abs(a - b) < 1e-4;
/** Name of the derived audio of a take in this region, or null when the take plays as recorded. */
export function warpKey(p, c, take) {
  const ratio = ratioOf(p, c);
  const semis = semisOf(c);
  const work = workOf(c, take); // notes and marks corrected by hand, see tune.js
  if (work) return `${take}|${ratio.toFixed(5)}|${semis.toFixed(2)}|${workKey(work)}`;
  return near(ratio, 1) && near(semis, 0) ? null : `${take}|${ratio.toFixed(5)}|${semis.toFixed(2)}`;
}

/** Every derived buffer the song needs: key → { take, ratio, semis, work? }. */
export function neededWarps(p) {
  const out = new Map();
  for (const c of p.clips) {
    if ((!c.warp && !c.fix) || !c.takes) continue;
    for (const take of c.comp ? new Set(c.comp.map((x) => x.take)) : [c.active]) {
      const key = warpKey(p, c, take);
      const work = key && workOf(c, take);
      if (key) out.set(key, { take, ratio: ratioOf(p, c), semis: semisOf(c), ...(work && { work }) });
    }
  }
  return out;
}

/** Valid stored settings, or null when they change nothing. */
export function normalizeWarp(w) {
  if (!w || typeof w !== 'object') return null;
  const bpm = Number.isFinite(w.bpm) && w.bpm > 0 ? Math.round(clamp(w.bpm, ...TEMPO_RANGE) * 100) / 100 : null;
  const out = { bpm, follow: w.follow === true && bpm !== null, semis: Math.round(clamp(w.semis, -12, 12, 0)), cents: Math.round(clamp(w.cents, -50, 50, 0)) };
  return bpm === null && !out.semis && !out.cents ? null : out;
}

/**
 * Change the settings of a region. The same audio stays inside it: its length in the song grows or
 * shrinks with the ratio, up to the next clip of the track.
 */
export function setWarp(p, c, patch) {
  const before = ratioOf(p, c);
  const next = normalizeWarp({ bpm: null, follow: false, semis: 0, cents: 0, ...c.warp, ...patch });
  if (next) c.warp = next;
  else delete c.warp;
  const scale = ratioOf(p, c) / before;
  if (near(scale, 1)) return;
  const room = Math.min(...p.clips.filter((x) => x !== c && x.track === c.track && x.start >= c.start + c.length).map((x) => x.start), Infinity) - c.start;
  c.length = Math.max(1, Math.min(room, Math.round(c.length * scale)));
  if (c.comp) c.comp = c.comp.map((x) => ({ ...x, from: Math.round(x.from * scale * 8) / 8 }));
}
