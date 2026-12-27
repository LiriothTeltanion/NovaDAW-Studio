// Small shared helpers.

/** Clamp a number into [min, max]; non-finite values fall back to `fallback`. */
export function clamp(value, min, max, fallback = min) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Seconds per sixteenth-note step at the given tempo. */
export function stepSeconds(bpm) {
  return 60 / bpm / 4;
}

/** MIDI note number to frequency in Hz (A4 = 69 = 440 Hz). */
export function midiToHz(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** MIDI note number to a name such as "C4". */
const SOLFA = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
let noteNames = NOTE_NAMES;
/** Letters or solfège, for everything that shows a note. */
export const setNoteNames = (kind) => { noteNames = kind === 'solfa' ? SOLFA : NOTE_NAMES; };

export function midiToName(midi) {
  return `${noteNames[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** True for the black keys of a piano. */
export function isBlackKey(midi) {
  return [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
}

/** Short unique id for clips, sections, notes and songs. */
export function uid(prefix = 'x') {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

/** File-name-safe version of a title (keeps Hebrew letters readable). */
export function slug(text) {
  return String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u05d0-\u05ea]+/g, '-').replace(/^-|-$/g, '') || 'nova-daw';
}

/** Seconds as m:ss. */
export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
