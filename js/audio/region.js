// Plays an audio region of the timeline: one take, or a combination of takes joined by short
// crossfades, each with its own tempo and pitch already applied.
import { CROSSFADE, piecesOf } from '../takes.js';
import { ratioOf, warpKey } from '../warp.js';
import { playClip } from './instruments.js';

/** Audio of a take in this region. While its processed version is not ready, the take as recorded. */
export function takeAudio(p, c, take, buffers) {
  const key = warpKey(p, c, take);
  const done = key && buffers.get(key);
  return done ? { buffer: done, ratio: ratioOf(p, c), ready: true } : { buffer: buffers.get(take), ratio: 1, ready: !key };
}

/**
 * @param {number} time when the region starts on the audio clock
 * @param {number} sps seconds per step
 * @param {number} [from] seconds of the region already behind the playhead
 * @returns {{ end: number, kill(at: number): void } | null}
 */
export function playRegion(ctx, p, c, buffers, time, sps, dest, from = 0) {
  const total = c.length * sps;
  // A bounced track starts at full level, and its echoes ring past the clip until it is reshaped.
  const hard = Boolean(c.ring && !c.trimMs && !c.fadeInMs);
  const pieces = piecesOf(c);
  if (pieces.length === 1) {
    const { buffer, ratio } = takeAudio(p, c, pieces[0].take, buffers);
    return buffer ? playClip(ctx, buffer, time, ratio === 1 && !hard ? c : { ...c, trimMs: c.trimMs * ratio, hard }, c.ring === c.length ? Infinity : total, dest, from) : null;
  }

  // The fades and the gain belong to the whole region; each piece only fades across its cuts.
  const rate = 2 ** ((c.pitch + (c.fine ?? 0) / 100) / 12);
  const lead = Math.max(0, c.nudgeMs / 1000);
  const ahead = Math.max(0, -c.nudgeMs / 1000);
  const out = ctx.createGain();
  out.connect(dest);
  const span = total - lead;
  const fadeIn = hard ? 0 : Math.max(0.002, Math.min(c.fadeInMs / 1000, span / 2));
  const fadeEnd = Math.max(0.002, Math.min(c.fadeOutMs / 1000, span / 2));
  const levelAt = (x) => c.gain * Math.max(0, Math.min(1, fadeIn ? x / fadeIn : 1, (span - x) / fadeEnd));
  const begin = Math.max(0, from - lead);
  const start = time + lead - from + begin; // clock time of `begin`
  out.gain.setValueAtTime(levelAt(begin), start);
  if (begin < fadeIn) out.gain.linearRampToValueAtTime(levelAt(fadeIn), start + fadeIn - begin);
  if (begin < span - fadeEnd) out.gain.setValueAtTime(c.gain, start + span - fadeEnd - begin);
  out.gain.linearRampToValueAtTime(0, start + span - begin);

  const voices = [];
  pieces.forEach((x, i) => {
    const { buffer, ratio } = takeAudio(p, c, x.take, buffers);
    if (!buffer) return;
    const first = i === 0;
    const last = i === pieces.length - 1;
    const a = Math.max(lead, first ? 0 : x.from * sps - CROSSFADE / 2);
    const b = last ? total : x.to * sps + CROSSFADE / 2;
    if (b <= a || b <= from) return;
    const piece = { gain: 1, pitch: c.pitch, fine: c.fine, reverse: c.reverse, nudgeMs: 0, trimMs: c.trimMs * ratio + (ahead + a - lead) * rate * 1000, hard: first, fadeInMs: first ? 0 : CROSSFADE * 1000, fadeOutMs: last ? 0 : CROSSFADE * 1000 };
    // `time - from` is where the region would have begun.
    voices.push(playClip(ctx, buffer, Math.max(time, time - from + a), piece, b - a, out, Math.max(0, from - a)));
  });
  const live = voices.filter(Boolean);
  if (!live.length) return null;
  return { end: Math.max(...live.map((v) => v.end)), kill(at) { live.forEach((v) => v.kill(at)); } };
}
