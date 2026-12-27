// Chords and automation curves belong to the song, not to a track: they travel with the sections.
import { closeChords, extractChords, openChords } from './chords.js';
import { closeCurves, extractCurves, openCurves, pasteCurves } from './curves.js';
import { uid } from './util.js';

export const extractLanes = (p, start, length) => ({ chords: extractChords(p.chords, start, length), curves: extractCurves(p.curves, start, length) });

/** Open an empty gap at `at`. */
export function openLanes(p, at, length) {
  p.chords = openChords(p.chords, at, length);
  p.curves = openCurves(p.curves, at, length);
}

/** Remove a stretch and close the gap. */
export function closeLanes(p, start, length) {
  p.chords = closeChords(p.chords, start, length);
  p.curves = closeCurves(p.curves, start, length);
}

export function pasteLanes(p, lanes, at, length) {
  p.chords = [...p.chords, ...lanes.chords.map((c) => ({ ...c, id: uid('h'), start: c.start + at }))].sort((a, b) => a.start - b.start);
  p.curves = pasteCurves(p.curves, lanes.curves, at, length);
}

/** Curves of a track, when the track is copied or removed. */
export function copyTrackCurves(p, from, to) {
  for (const c of p.curves.filter((x) => x.target.startsWith(`${from}.`))) p.curves.push({ ...structuredClone(c), target: `${to}.${c.target.split('.')[1]}` });
}
export function dropTrackCurves(p, id) {
  p.curves = p.curves.filter((c) => !c.target.startsWith(`${id}.`));
}
