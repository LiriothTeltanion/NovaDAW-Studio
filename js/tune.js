// What was corrected in the takes of a region, apart from the recording, which never changes:
// `fix` = { [take]: { notes: [{ a, b, midi, by, flat }], marks: [{ at, to }] } }, in seconds of the take.
// `by` moves a note (semitones), `flat` takes out its trembling (0…1); a mark says «what sounds at `at` goes to `to`».
import { MAX_TRACKS, trackOf } from './project.js';
import { snapToScale } from './theory.js';
import { clamp, uid } from './util.js';

const cent = (v) => Math.round(v * 100) / 100;
const ms = (v) => Math.round(v * 1000) / 1000;
const NEAR = 0.03; // two marks need this much between them
export const REACH = 12;

export function normalizeFix(fix, takes) {
  if (!fix || typeof fix !== 'object') return null;
  const out = {};
  for (const take of takes) {
    const src = Object.hasOwn(fix, take) ? fix[take] : null;
    if (!src || typeof src !== 'object') continue;
    const notes = [];
    for (const n of Array.isArray(src.notes) ? src.notes.slice(0, 3000) : []) {
      if (!n || ![n.a, n.b, n.midi].every(Number.isFinite) || n.a < 0 || n.b - n.a < 0.02 || n.b > 7200) continue;
      notes.push({ a: ms(n.a), b: ms(n.b), midi: cent(clamp(n.midi, 0, 127)), by: cent(clamp(n.by, -REACH, REACH, 0)), flat: cent(clamp(n.flat, 0, 1, 0)) });
    }
    notes.sort((x, y) => x.a - y.a);
    const marks = tidyMarks((Array.isArray(src.marks) ? src.marks.slice(0, 2000) : []).filter((m) => m && Number.isFinite(m.at) && Number.isFinite(m.to) && m.at > 0 && m.to > 0 && m.at < 7200 && m.to < 7200));
    if (notes.length || marks.length) out[take] = { notes, marks };
  }
  return Object.keys(out).length ? out : null;
}

/** Marks in order, none crossing another or sitting on top of it. */
export function tidyMarks(marks) {
  const out = [];
  for (const m of [...marks].sort((x, y) => x.at - y.at)) {
    const last = out.at(-1);
    if (last && (m.at - last.at < NEAR || m.to - last.to < NEAR)) continue;
    out.push({ at: ms(m.at), to: ms(m.to) });
  }
  return out;
}

/** What has to be computed for a take, or null when it plays as recorded. */
export function workOf(c, take) {
  const f = c.fix?.[take];
  if (!f) return null;
  const notes = f.notes.filter((n) => n.by || n.flat);
  const marks = f.marks.some((m) => m.at !== m.to) ? f.marks : [];
  return notes.length || marks.length ? { notes, marks } : null;
}
/** A short name for that work, to keep its audio under. */
export function workKey(work) {
  const text = JSON.stringify(work);
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < text.length; i++) { const x = text.charCodeAt(i); a = Math.imul(a ^ x, 0x01000193); b = Math.imul(b, 33) + x; }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

// ---------- time ----------

/** Straight lines through the marks, from the start of the take to its end. */
export function timeMap(marks, seconds) {
  const inside = marks.filter((m) => m.at < seconds - NEAR && m.to < seconds - NEAR);
  const points = [{ at: 0, to: 0 }, ...inside, { at: seconds, to: seconds }];
  const read = (from, to) => (x) => {
    let i = 1;
    while (i < points.length - 1 && x > points[i][from]) i++;
    const p = points[i - 1];
    const q = points[i];
    return p[to] + ((x - p[from]) * (q[to] - p[to])) / (q[from] - p[from]);
  };
  return { out: read('at', 'to'), back: read('to', 'at') };
}

// ---------- notes ----------

/** What the ear finds with what was corrected on top. A corrected or cut note replaces what it covers. */
export function notesOver(found, kept) {
  const free = found.filter((n) => !kept.some((k) => Math.min(k.b, n.b) - Math.max(k.a, n.a) > 0.5 * Math.min(k.b - k.a, n.b - n.a)));
  return [...free, ...kept].sort((x, y) => x.a - y.a).map((n) => ({ by: 0, flat: 0, ...n }));
}
/** Only what was touched is stored; two halves of a cut note stay cut. */
export const toKeep = (notes) => notes.filter((n) => n.by || n.flat || n.cut).map(({ a, b, midi, by, flat }) => ({ a, b, midi, by, flat }));

/** Every note goes to the nearest one of the key and keeps `1 - much` of how far it was from being exact. */
export function tuneToKey(notes, { key, mode, much = 1, flat = 0, scale = true }) {
  return notes.map((n) => {
    const goal = scale ? snapNear(n.midi, key, mode) : Math.round(n.midi);
    return { ...n, by: cent(goal - n.midi + (n.midi - Math.round(n.midi)) * (1 - much)), flat };
  });
}
/** The note of the scale closest to a pitch that falls between keys. */
export function snapNear(midi, key, mode) {
  const down = snapToScale(Math.floor(midi), key, mode);
  const up = snapToScale(Math.ceil(midi), key, mode);
  const all = [down, up, snapToScale(Math.round(midi), key, mode)];
  return all.reduce((best, v) => (Math.abs(v - midi) < Math.abs(best - midi) ? v : best));
}

// ---------- timing ----------

/**
 * Marks that put every start on the grid. @param starts seconds of the take @param grid seconds between lines
 * @param first where a line of the grid falls, in seconds of the take
 */
export function marksToGrid(starts, { grid, first = 0, much = 1, seconds }) {
  const out = [];
  for (const at of starts) {
    if (at < 0.02 || at > seconds - 0.05) continue;
    const line = first + Math.round((at - first) / grid) * grid;
    // Further than half a line it was not meant for it.
    out.push({ at, to: Math.max(0.02, at + (line - at) * much) });
  }
  return tidyMarks(out);
}

// ---------- second voices ----------

export const VOICES = [
  ['third', 'Tercera arriba', 2, 'La que más se usa en estribillos.'],
  ['thirdDown', 'Tercera abajo', -2, 'Da cuerpo sin tapar la voz principal.'],
  ['fifth', 'Quinta arriba', 4, 'Abierta y épica.'],
  ['octave', 'Octava abajo', -7, 'Peso, casi un susurro grave.'],
];
/** Walk along the scale: a third up from «do» is «mi», from «re» is «fa». */
export function alongScale(pitch, degrees, key, mode) {
  let at = snapToScale(Math.round(pitch), key, mode);
  const dir = Math.sign(degrees);
  for (let i = 0; i < Math.abs(degrees); i++) { at += dir; while (snapToScale(at, key, mode) !== at) at += dir; }
  return at;
}
/** The same words sung on other notes of the key. */
export const secondVoice = (notes, degrees, key, mode) => notes.map((n) => {
  const goal = alongScale(n.midi + n.by, degrees, key, mode);
  return { a: n.a, b: n.b, midi: n.midi, by: cent(clamp(goal - n.midi, -REACH, REACH)), flat: Math.max(n.flat, 0.3) };
});
/** A new track under the one that sings, with the same recording on other notes. @returns {string | null} its id */
export function addSecondVoice(p, clipId, take, notes, id) {
  const c = p.clips.find((x) => x.id === clipId);
  const lead = c && trackOf(p, c.track);
  const [, name, degrees] = VOICES.find((v) => v[0] === id) ?? [];
  if (!lead || !name || p.tracks.length >= MAX_TRACKS) return null;
  const t = structuredClone(lead);
  t.id = uid('t');
  t.name = `${lead.name.slice(0, 22)} · ${name.toLowerCase()}`;
  delete t.frozen;
  t.mixer.volume *= 0.55;
  t.mixer.solo = false;
  t.mixer.pan = clamp(lead.mixer.pan + (degrees > 0 ? 0.35 : -0.35), -1, 1);
  p.tracks.splice(p.tracks.indexOf(lead) + 1, 0, t);
  const made = { ...structuredClone(c), id: uid('c'), track: t.id, active: take, takes: [take] };
  delete made.comp;
  made.fix = normalizeFix({ [take]: { notes: secondVoice(notes, degrees, p.key, p.mode), marks: c.fix?.[take]?.marks ?? [] } }, [take]);
  p.clips.push(made);
  return t.id;
}
