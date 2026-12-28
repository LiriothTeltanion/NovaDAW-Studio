// Chord lane of the song: chords with a place on the timeline, their names, voicings and progressions.
// Pure data and theory: nothing here knows about patterns, clips or sound.
import { degreePitch, KEY_SOLFEGE, MODES, scaleClasses } from './theory.js';
import { clamp, uid } from './util.js';

const pc = (n) => ((n % 12) + 12) % 12;
const STEPS_PER_BAR = 16;
const MAX_STEP = 400 * STEPS_PER_BAR;
const MAX_CHORDS = 1600;

/** Chord types: what is written after the root, a plain name and the semitones from the root. */
export const QUALITIES = {
  maj: { suffix: '', name: 'Mayor', steps: [0, 4, 7] },
  min: { suffix: 'm', name: 'Menor', steps: [0, 3, 7] },
  five: { suffix: '5', name: 'Quinta (sin tercera)', steps: [0, 7] },
  seven: { suffix: '7', name: 'Séptima', steps: [0, 4, 7, 10] },
  maj7: { suffix: 'maj7', name: 'Mayor con séptima mayor', steps: [0, 4, 7, 11] },
  min7: { suffix: 'm7', name: 'Menor con séptima', steps: [0, 3, 7, 10] },
  add9: { suffix: 'add9', name: 'Mayor con novena', steps: [0, 4, 7, 14] },
  madd9: { suffix: 'm(add9)', name: 'Menor con novena', steps: [0, 3, 7, 14] },
  sus2: { suffix: 'sus2', name: 'Suspendido, segunda', steps: [0, 2, 7] },
  sus4: { suffix: 'sus4', name: 'Suspendido, cuarta', steps: [0, 5, 7] },
  dim: { suffix: 'dim', name: 'Disminuido', steps: [0, 3, 6] },
  halfdim: { suffix: 'm7b5', name: 'Semidisminuido', steps: [0, 3, 6, 10] },
  dim7: { suffix: 'dim7', name: 'Disminuido con séptima', steps: [0, 3, 6, 9] },
  aug: { suffix: 'aum', name: 'Aumentado', steps: [0, 4, 8] },
};

/** Pitch classes of a chord, root first. The bass is added when it is not one of its notes. */
export function chordClasses(c) {
  const tones = QUALITIES[c.quality].steps.map((s) => pc(c.root + s));
  return c.bass !== null && c.bass !== undefined && !tones.includes(c.bass) ? [...tones, c.bass] : tones;
}
export const bassClass = (c) => c.bass ?? c.root;

const FLAT_NAMES = ['Do', 'Re♭', 'Re', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
/** Semitones from the first note of a mode up to its relative major. */
const TO_MAJOR = { ionian: 0, dorian: 10, phrygian: 8, lydian: 7, mixolydian: 5, aeolian: 3, locrian: 1, harmonicMinor: 3, phrygianDominant: 8, minorPentatonic: 3, majorPentatonic: 0, blues: 3 };
const FLAT_MAJORS = new Set([5, 10, 3, 8, 1]); // Fa, Si♭, Mi♭, La♭ and Re♭ major are written with flats
/** True if the key signature has flats: in C minor the chord is Mi♭, not Re#. */
export const usesFlats = (key, mode) => FLAT_MAJORS.has(pc(key + (TO_MAJOR[mode] ?? 0)));

let names = KEY_SOLFEGE;
/** Write chord names from now on as the key of the open song does. */
export function spellChordsIn(key, mode) { names = usesFlats(key, mode) ? FLAT_NAMES : KEY_SOLFEGE; }

/** Name as written on a chord sheet: «Lam», «Fa/Do». */
export function chordLabel(c) {
  const name = `${names[c.root]}${QUALITIES[c.quality].suffix}`;
  return bassClass(c) === c.root ? name : `${name}/${names[c.bass]}`;
}

/** Change the root or the type and keep the inversion it had. */
export function changeChord(c, patch) {
  const place = c.bass === null ? 0 : QUALITIES[c.quality].steps.findIndex((s) => pc(c.root + s) === c.bass);
  Object.assign(c, patch);
  const steps = QUALITIES[c.quality].steps;
  if (place > 0) c.bass = pc(c.root + steps[Math.min(place, steps.length - 1)]);
  else if (c.bass === c.root) c.bass = null;
}

export const chordEnd = (c) => c.start + c.length;
export const chordAt = (list, step) => list.find((c) => step >= c.start && step < chordEnd(c)) ?? null;
const sameChord = (a, b) => Boolean(a && b) && a.root === b.root && a.quality === b.quality && bassClass(a) === bassClass(b);

// ---------- editing the lane (lists are kept sorted and never overlap) ----------

const sort = (list) => list.sort((a, b) => a.start - b.start);

/** Free a stretch: chords inside go, chords across are trimmed or split. */
export function carveChords(list, start, length, keep = null) {
  const end = start + length;
  const out = [];
  for (const c of list) {
    if (c.id === keep || chordEnd(c) <= start || c.start >= end) {
      out.push(c);
      continue;
    }
    if (c.start < start) out.push({ ...c, length: start - c.start });
    if (chordEnd(c) > end) out.push({ ...c, id: c.start < start ? uid('h') : c.id, start: end, length: chordEnd(c) - end });
  }
  return sort(out);
}

/** Put a chord on the lane, replacing what was under it. Returns the chord. */
export function placeChord(p, chord) {
  const c = { id: uid('h'), quality: 'maj', bass: null, ...chord };
  c.start = Math.round(clamp(c.start, 0, MAX_STEP - 1, 0));
  c.length = Math.round(clamp(c.length, 1, MAX_STEP - c.start, STEPS_PER_BAR));
  p.chords = sort([...carveChords(p.chords.filter((x) => x.id !== c.id), c.start, c.length), c]);
  return c;
}

/** Validate the lane of a stored song. */
export function normalizeChords(raw) {
  const p = { chords: [] };
  const seen = new Set();
  const list = (Array.isArray(raw) ? raw : []).filter((c) => c && Number.isFinite(c.start) && Number.isFinite(c.length) && Number.isFinite(c.root) && Object.hasOwn(QUALITIES, String(c.quality)));
  for (const c of list.slice(0, MAX_CHORDS)) {
    const id = typeof c.id === 'string' && /^[\w-]{1,64}$/.test(c.id) && !seen.has(c.id) ? c.id : uid('h');
    seen.add(id);
    const root = pc(Math.round(c.root));
    const bass = Number.isFinite(c.bass) && pc(Math.round(c.bass)) !== root ? pc(Math.round(c.bass)) : null;
    const start = Math.round(clamp(c.start, 0, MAX_STEP - 1));
    p.chords.push({ id, start, length: Math.round(clamp(c.length, 1, MAX_STEP - start)), root, quality: c.quality, bass });
  }
  sort(p.chords);
  // Two chords cannot sound at once: the later one starts where it says.
  p.chords = p.chords.filter((c, i) => {
    const next = p.chords[i + 1];
    if (next) c.length = Math.min(c.length, next.start - c.start);
    return c.length > 0;
  });
  return p.chords;
}

export function transposeChords(list, delta) {
  for (const c of list) {
    c.root = pc(c.root + delta);
    if (c.bass !== null) c.bass = pc(c.bass + delta);
  }
}

// ---------- chords of a key ----------

/** Five and six note scales borrow the chords of the full scale they come from. */
const PARENT = { minorPentatonic: 'aeolian', blues: 'aeolian', majorPentatonic: 'ionian' };
const TRIADS = { '4,7': 'maj', '3,7': 'min', '3,6': 'dim', '4,8': 'aug' };
export const chordMode = (mode) => PARENT[mode] ?? (MODES[mode] ? mode : 'aeolian');

/** Chord built on a degree of the key (0 = the first). */
export function degreeChord(key, mode, degree) {
  const m = chordMode(mode);
  const [r, t, f] = [0, 2, 4].map((d) => degreePitch(key, m, degree + d, 48));
  return { root: pc(r), quality: TRIADS[`${t - r},${f - r}`] ?? 'five', bass: null };
}
export const keyChords = (key, mode) => [0, 1, 2, 3, 4, 5, 6].map((d) => degreeChord(key, mode, d));

/** Six progressions per mode, as degrees, with what they are good for. */
const PROGRESSIONS = {
  ionian: [['Himno', [0, 4, 5, 3]], ['Luz que vuelve', [5, 3, 0, 4]], ['Balada clásica', [0, 5, 3, 4]], ['Camino abierto', [0, 3, 1, 4]], ['Paseo que sube', [0, 2, 3, 4]], ['Caída suave', [3, 4, 2, 5]]],
  aeolian: [['Noche de neón', [0, 5, 2, 6]], ['Descenso', [0, 6, 5, 4]], ['Marea lenta', [0, 3, 5, 4]], ['Épica contenida', [5, 6, 0, 0]], ['Sin salida', [0, 5, 3, 6]], ['Dos sombras', [0, 0, 5, 5]]],
  dorian: [['Menor con esperanza', [0, 3, 0, 3]], ['Carretera', [0, 6, 3, 0]], ['Paso ligero', [0, 1, 2, 3]], ['Giro de luz', [0, 2, 3, 6]], ['Ida y vuelta', [0, 6, 0, 3]], ['Calma tensa', [0, 1, 0, 6]]],
  phrygian: [['Medio tono', [0, 1, 0, 1]], ['Amenaza', [0, 1, 2, 1]], ['Muro', [0, 0, 1, 5]], ['Bajada al sótano', [3, 2, 1, 0]], ['Vuelta oscura', [0, 5, 1, 0]], ['Marcha', [0, 6, 1, 0]]],
  lydian: [['Flotar', [0, 1, 0, 1]], ['Horizonte', [0, 1, 4, 0]], ['Descubrimiento', [0, 4, 1, 5]], ['Amanecer', [5, 1, 0, 4]], ['Ingravidez', [0, 2, 1, 0]], ['Asombro', [0, 1, 5, 4]]],
  mixolydian: [['Rock abierto', [0, 6, 3, 0]], ['Celebración', [0, 3, 6, 3]], ['Desierto', [0, 6, 0, 6]], ['Regreso', [0, 4, 6, 3]], ['Empuje', [0, 0, 6, 3]], ['Tarde larga', [0, 5, 6, 3]]],
  locrian: [['Inestable', [0, 1, 0, 4]], ['Grieta', [0, 4, 1, 0]], ['Giro roto', [0, 2, 1, 0]], ['Vértigo', [0, 5, 4, 1]], ['Nudo', [0, 3, 1, 0]], ['Falso reposo', [4, 5, 1, 0]]],
  harmonicMinor: [['Drama', [0, 3, 4, 0]], ['Ritual', [0, 5, 4, 0]], ['Caída y golpe', [0, 5, 3, 4]], ['Persecución', [0, 4, 0, 4]], ['Vals negro', [0, 3, 6, 0]], ['Última carta', [5, 3, 4, 0]]],
  phrygianDominant: [['Desierto de noche', [0, 1, 0, 1]], ['Danza', [0, 1, 6, 0]], ['Mercado', [0, 3, 1, 0]], ['Procesión', [0, 6, 1, 0]], ['Fuego', [3, 1, 0, 0]], ['Espejismo', [0, 3, 6, 1]]],
};

/** Suggestions for the key: [{ name, chords: [{ root, quality, bass }] }]. */
export function progressionsFor(key, mode) {
  return PROGRESSIONS[chordMode(mode)].map(([name, degrees]) => ({ name, chords: degrees.map((d) => degreeChord(key, mode, d)) }));
}

/** Repeat a progression along a stretch. With `keep`, the chords already there stay and only the gaps are filled. */
export function layProgression(p, chords, { start, length, each, keep = false }) {
  const end = start + length;
  const before = keep ? p.chords.filter((c) => c.start < end && chordEnd(c) > start) : [];
  for (let i = 0, at = start; at < end; i++, at += each) {
    let pieces = [{ start: at, length: Math.min(each, end - at) }];
    for (const c of before) pieces = carveChords(pieces, c.start, c.length);
    for (const piece of pieces) placeChord(p, { ...chords[i % chords.length], start: piece.start, length: piece.length });
  }
}

// ---------- voicings ----------

const combos = new Map();
function choose(n, k) {
  const key = `${n},${k}`;
  if (!combos.has(key)) {
    const out = [];
    const pick = (from, set) => {
      if (set.length === k) return out.push(set);
      for (let i = from; i <= n - (k - set.length); i++) pick(i + 1, [...set, i]);
    };
    pick(0, []);
    combos.set(key, out);
  }
  return combos.get(key);
}
const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;

/**
 * Notes for a chord with `voices` voices that move as little as possible from `from` (the last voicing)
 * and stay near `center`. The bass note goes at the bottom when the chord asks for an inversion.
 */
export function voiceChord(chord, { voices = 3, from = null, center = 60 } = {}) {
  const classes = chordClasses(chord);
  const essential = QUALITIES[chord.quality].steps.length > 2 ? [classes[0], classes[1]] : [classes[0]];
  const count = clamp(voices, 1, 6);
  const reach = count > 4 ? 14 : 11;
  const tones = [];
  for (let n = Math.round(center) - reach; n <= Math.round(center) + reach; n++) if (classes.includes(pc(n)) && n >= 12 && n <= 108) tones.push(n);
  const size = Math.min(count, tones.length);
  let best = null;
  let cost = Infinity;
  for (const set of choose(tones.length, size)) {
    const notes = set.map((i) => tones[i]);
    const heard = new Set(notes.map(pc));
    let c = Math.abs(mean(notes) - center) * 0.7;
    if (from?.length) {
      const ref = from.length === size ? from : null;
      c += ref ? notes.reduce((s, n, i) => s + Math.abs(n - ref[i]), 0) : Math.abs(mean(notes) - mean(from)) * size;
    }
    if (size >= essential.length) for (const e of essential) if (!heard.has(e)) c += 14;
    c += (Math.min(size, classes.length) - Math.min(heard.size, classes.length)) * 7;
    for (let i = 1; i < size; i++) {
      const gap = notes[i] - notes[i - 1];
      if (gap < 3) c += gap === 1 ? 5 : 1.5;
      if (gap > 5) c += (gap - 5) * 0.6;
    }
    if (chord.bass !== null && chord.bass !== undefined && size > 2 && pc(notes[0]) !== chord.bass) c += 9;
    if (c < cost - 1e-9) { cost = c; best = notes; }
  }
  return best ?? [];
}

/** Nearest pitch whose class is in `classes`; ties go down. */
export function nearestTone(pitch, classes, dir = 0) {
  for (let d = 0; d < 12; d++) {
    if (dir <= 0 && classes.includes(pc(pitch - d))) return pitch - d;
    if (classes.includes(pc(pitch + d))) return pitch + d;
    if (classes.includes(pc(pitch - d))) return pitch - d;
  }
  return pitch;
}

/** Classes a melody may use over a chord: the chord first, then the notes of the key that do not rub against it. */
export function melodyClasses(chord, key, mode) {
  const tones = chordClasses(chord);
  const altered = tones.filter((t) => !scaleClasses(key, chordMode(mode)).has(t));
  return [...new Set([...tones, ...[...scaleClasses(key, mode)].filter((s) => !altered.some((t) => [1, 11].includes(pc(s - t))))])];
}

// ---------- chord sheet ----------

/** Lines of text: one per section (or one for the song) with the chords of each bar. */
export function chordSheet(p) {
  if (!p.chords.length) return [];
  const end = Math.max(...p.chords.map(chordEnd));
  const covered = p.sections.filter((s) => p.chords.some((c) => c.start < s.start + s.length && chordEnd(c) > s.start));
  const outside = p.chords.some((c) => !p.sections.some((s) => c.start >= s.start && c.start < s.start + s.length));
  const parts = covered.length && !outside ? covered : [{ label: 'Canción', start: 0, length: Math.ceil(end / STEPS_PER_BAR) * STEPS_PER_BAR }];
  return parts.map((s) => {
    const bars = [];
    for (let at = s.start; at < s.start + s.length; at += STEPS_PER_BAR) {
      const inBar = p.chords.filter((c) => c.start < Math.min(at + STEPS_PER_BAR, s.start + s.length) && chordEnd(c) > at);
      bars.push(inBar.length ? inBar.map((c) => (c.start < at && at > s.start ? '%' : chordLabel(c))).join(' ') : '–');
    }
    return { label: s.label, bar: Math.floor(s.start / STEPS_PER_BAR) + 1, text: `| ${bars.join(' | ')} |` };
  });
}

// ---------- when time is inserted or removed ----------

export function extractChords(list, start, length) {
  const end = start + length;
  return list.filter((c) => c.start < end && chordEnd(c) > start).map((c) => {
    const from = Math.max(start, c.start);
    return { ...c, start: from - start, length: Math.min(end, chordEnd(c)) - from };
  });
}
export function openChords(list, at, length) {
  const out = [];
  for (const c of list) {
    if (c.start >= at) out.push({ ...c, start: c.start + length });
    else if (chordEnd(c) > at) out.push({ ...c, length: at - c.start }, { ...c, id: uid('h'), start: at + length, length: chordEnd(c) - at });
    else out.push(c);
  }
  return sort(out);
}
export function closeChords(list, start, length) {
  const out = [];
  for (const c of carveChords(list, start, length)) {
    const next = c.start >= start + length ? { ...c, start: c.start - length } : c;
    const last = out.at(-1);
    // A chord that crossed the stretch becomes one again.
    if (next !== c && next.start === start && last && chordEnd(last) === start && sameChord(last, next) && list.some((x) => x.id === last.id && chordEnd(x) > start)) last.length += next.length;
    else out.push(next === c ? { ...c } : next);
  }
  return out;
}

/** Notes of a chord close together, between F#3 and F4, with its root below. */
export function chordNotes(chord, low = 54) {
  const near = (pc) => low + ((((pc - low) % 12) + 12) % 12);
  const upper = chordClasses(chord).map(near).sort((a, b) => a - b);
  return [near(chord.root) - 12, ...upper];
}
