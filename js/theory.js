// Music theory helpers: keys, modes, scale snapping and diatonic chords.

export const KEY_LETTERS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const KEY_SOLFEGE = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];

/** Modes and scales: semitone steps from the root, plus a short mood note in Spanish. */
export const MODES = {
  ionian: { name: 'Jónico (mayor)', steps: [0, 2, 4, 5, 7, 9, 11], mood: 'Luminoso y estable: pop, himnos.' },
  dorian: { name: 'Dórico', steps: [0, 2, 3, 5, 7, 9, 10], mood: 'Menor con esperanza: synthwave, funk, lo-fi.' },
  phrygian: { name: 'Frigio', steps: [0, 1, 3, 5, 7, 8, 10], mood: 'Oscuro y tenso: metal, djent, techno.' },
  lydian: { name: 'Lidio', steps: [0, 2, 4, 6, 7, 9, 11], mood: 'Soñador y épico: cine, ambient.' },
  mixolydian: { name: 'Mixolidio', steps: [0, 2, 4, 5, 7, 9, 10], mood: 'Rockero y abierto: rock, house.' },
  aeolian: { name: 'Eólico (menor natural)', steps: [0, 2, 3, 5, 7, 8, 10], mood: 'Melancólico: synthwave, pop oscuro, trap.' },
  locrian: { name: 'Locrio', steps: [0, 1, 3, 5, 6, 8, 10], mood: 'Inestable e inquietante.' },
  harmonicMinor: { name: 'Menor armónica', steps: [0, 2, 3, 5, 7, 8, 11], mood: 'Dramático: darksynth, metal neoclásico.' },
  phrygianDominant: { name: 'Frigio dominante', steps: [0, 1, 4, 5, 7, 8, 10], mood: 'Exótico, de Oriente Medio.' },
  minorPentatonic: { name: 'Pentatónica menor', steps: [0, 3, 5, 7, 10], mood: 'Directa y segura para melodías.' },
  majorPentatonic: { name: 'Pentatónica mayor', steps: [0, 2, 4, 7, 9], mood: 'Alegre y sin choques.' },
  blues: { name: 'Blues', steps: [0, 3, 5, 6, 7, 10], mood: 'Pentatónica menor con la nota de blues.' },
};

export const MODE_IDS = Object.keys(MODES);

export function keyLabel(key) {
  return `${KEY_SOLFEGE[key]} (${KEY_LETTERS[key]})`;
}

const pc = (n) => ((n % 12) + 12) % 12;

/** Pitch classes (0–11) that belong to the scale. */
export function scaleClasses(key, mode) {
  const steps = (MODES[mode] ?? MODES.aeolian).steps;
  return new Set(steps.map((s) => pc(key + s)));
}

export function inScale(pitch, key, mode) {
  return scaleClasses(key, mode).has(pc(pitch));
}

/** Nearest pitch inside the scale; ties go down. */
export function snapToScale(pitch, key, mode) {
  const set = scaleClasses(key, mode);
  for (let d = 0; d < 12; d++) {
    if (set.has(pc(pitch - d))) return pitch - d;
    if (set.has(pc(pitch + d))) return pitch + d;
  }
  return pitch;
}

/**
 * Pitch of a scale degree (0 = root). Degrees beyond the scale length climb octaves.
 * @param {number} base MIDI number of a C (e.g. 48 = C3) that anchors the octave
 */
export function degreePitch(key, mode, degree, base) {
  const steps = (MODES[mode] ?? MODES.aeolian).steps;
  const n = steps.length;
  const octave = Math.floor(degree / n);
  const idx = ((degree % n) + n) % n;
  return base + key + steps[idx] + 12 * octave;
}

/** Diatonic triad built by stacking scale thirds on a degree. */
export function triad(key, mode, degree, base) {
  return [0, 2, 4].map((d) => degreePitch(key, mode, degree + d, base));
}

/** Human chord name for a degree, e.g. "Lam" or "Fa". */
export function chordName(key, mode, degree) {
  const [r, t, f] = triad(key, mode, degree, 48);
  const third = t - r;
  const fifth = f - r;
  let quality = '';
  if (third === 3 && fifth === 7) quality = 'm';
  else if (third === 3 && fifth === 6) quality = 'dim';
  else if (third === 4 && fifth === 8) quality = 'aum';
  else if (third !== 4 || fifth !== 7) quality = 'sus';
  return `${KEY_SOLFEGE[pc(r)]}${quality}`;
}
