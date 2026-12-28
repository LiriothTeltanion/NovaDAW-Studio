// The pocket of a track: its own swing and how early or late it plays, against the straight grid of the song.
// Without one, a track swings with the song and nothing changes.
import { clamp, stepSeconds } from './util.js';

/** Seconds a track can play ahead of the beat, and behind it. */
export const EARLY = 0.02;
export const LATE = 0.04;

export function normalizePocket(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const swing = Number.isFinite(raw.swing) ? clamp(raw.swing, 0, 0.5) : null;
  const late = Number.isFinite(raw.late) ? Math.round(clamp(raw.late, -EARLY, LATE) * 10000) / 10000 : 0;
  return swing === null && !late ? null : { swing, late };
}
export const swingOf = (p, t) => t.pocket?.swing ?? p.swing;
const odd = (step) => Math.abs(Math.floor(step) % 2) === 1;

/** Seconds that a track moves away from where the swing of the song puts this step. */
export function pocketShift(p, t, step, sps = stepSeconds(p.bpm)) {
  if (!t.pocket) return 0;
  return (odd(step) ? (swingOf(p, t) - p.swing) * sps : 0) + t.pocket.late;
}
/** The same place counted in steps from the straight grid, for what is written to a file. */
export const placeOf = (p, t, step) => (odd(step) ? swingOf(p, t) : 0) + (t.pocket?.late ?? 0) / stepSeconds(p.bpm);

const HATS = ['hat', 'openhat', 'perc', 'shaker', 'ride', 'cowbell', 'rim'];
const BACK = ['snare', 'clap'];
const BEDS = ['pad', 'keys', 'guitar', 'strings', 'organ'];
/** Ready feels: [id, name, what it does, (track) → pocket or undefined to leave it alone]. */
export const FEELS = [
  ['breathe', 'Charles que respira', 'El charles y la percusión se mecen; bombo y caja siguen rectos.', (t) => (HATS.includes(t.kind) ? { swing: 0.2, late: 0 } : t.type === 'drum' ? { swing: 0, late: 0 } : undefined)],
  ['lazy', 'Caja perezosa', 'La caja llega un pelo tarde. Más peso, menos prisa.', (t) => (BACK.includes(t.kind) ? { swing: null, late: 0.014 } : undefined)],
  ['behind', 'Todo hacia atrás', 'Bajo, caja y acordes esperan al bombo. Para ritmos lentos.', (t) => (BACK.includes(t.kind) ? { swing: 0.12, late: 0.012 } : HATS.includes(t.kind) ? { swing: 0.16, late: 0.006 } : t.kind === 'bass' ? { swing: 0.12, late: 0.008 } : BEDS.includes(t.kind) ? { swing: null, late: 0.01 } : undefined)],
  ['push', 'Empuje', 'El charles y la melodía se adelantan. Sube la urgencia sin subir el tempo.', (t) => (HATS.includes(t.kind) ? { swing: null, late: -0.008 } : t.kind === 'lead' ? { swing: null, late: -0.006 } : undefined)],
];

/** Put a feel on every track it speaks about; the rest keep theirs. Returns how many changed. */
export function applyFeel(p, id) {
  const feel = FEELS.find((x) => x[0] === id)?.[3];
  let n = 0;
  for (const t of p.tracks) {
    const next = feel?.(t);
    if (!next) continue;
    setPocket(t, next);
    n++;
  }
  return n;
}
export function setPocket(t, patch) {
  const next = normalizePocket({ swing: null, late: 0, ...t.pocket, ...patch });
  if (next) t.pocket = next; else delete t.pocket;
}
