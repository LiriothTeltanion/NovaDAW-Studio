// Expression of one single note: how it starts and ends, its vibrato, tone, place and articulation.
// Everything is optional, so older songs keep the same bytes and the same sound.
import { clamp } from './util.js';

/** [min, max, value that changes nothing]. */
export const NOTE_SPEC = {
  bend: [-1200, 1200, 0], // cents from which the note slides in
  fall: [-1200, 1200, 0], // cents it reaches at its end
  vib: [0, 100, 0], // cents of vibrato
  tone: [-1, 1, 0], // darker … brighter
  pan: [-1, 1, 0],
};
export const MOST_POINTS = 32;
export const NOTE_PARAMS = Object.keys(NOTE_SPEC);
export const readNote = (note, param) => note.x?.[param] ?? NOTE_SPEC[param][2];
export const hasExpression = (note) => Boolean(note.x);

/** Clean expression, or null when nothing differs from a plain note. */
export function normalizeExpression(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const x = {};
  for (const [param, [min, max, rest]] of Object.entries(NOTE_SPEC)) {
    if (!Number.isFinite(raw[param])) continue;
    const value = Math.round(clamp(raw[param], min, max, rest) * 100) / 100;
    if (value !== rest) x[param] = value;
  }
  // The whole path of the voice through the note: cents at evenly spaced instants. It takes the place of bend, fall and vibrato.
  if (Array.isArray(raw.line) && raw.line.length > 1) {
    const line = raw.line.slice(0, MOST_POINTS).map((v) => Math.round(clamp(v, -1200, 1200, 0)));
    if (line.some(Boolean)) x.line = line;
  }
  if (typeof raw.art === 'string' && /^[\w-]{1,24}$/.test(raw.art)) x.art = raw.art;
  return Object.keys(x).length ? x : null;
}

/** Change one parameter of a note; the neutral value removes it. */
export function setExpression(note, param, value) {
  const next = normalizeExpression({ ...note.x, [param]: value });
  if (next) note.x = next;
  else delete note.x;
  return note;
}
