// Which tracks are played by their audio version (see bounce.js). Kept apart so that the engine
// and the project format can use it without pulling in the editing code.

/** The track is silent at this step because its audio version plays. */
export function frozenAt(p, t, step) {
  const f = t.frozen;
  if (!f || (f.start !== null && (step < f.start || step >= f.end))) return false;
  return p.tracks.some((x) => x.id === f.to);
}
/** Frozen with one click: going back also takes the audio away (see `melt` in bounce.js). */
export const isQuick = (t) => Boolean(t.frozen?.quick);
/** The whole track is replaced by audio, not only a stretch of it. */
export const isFrozen = (p, t) => Boolean(t.frozen && t.frozen.start === null && frozenAt(p, t, 0));

/** Track whose mute button decides whether this one is heard at a step. */
export const heardAs = (p, t, step) => (frozenAt(p, t, step) ? p.tracks.find((x) => x.id === t.frozen.to) : t);

/** Stored marks: only those that point to an audio track of the song survive. */
export function normalizeFrozen(src, tracks) {
  const f = src?.frozen;
  if (!f || f.to === src.id || !tracks.some((t) => t.id === f.to && t.type === 'audio')) return null;
  const range = Number.isInteger(f.start) && Number.isInteger(f.end) && f.start >= 0 && f.end > f.start;
  return { to: f.to, start: range ? f.start : null, end: range ? f.end : null, ...(f.quick === true && !range && { quick: true }) };
}
