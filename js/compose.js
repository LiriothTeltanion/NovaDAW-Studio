// Turns compact written parts (rhythm strings, scale degrees) into notes. Used by the song templates.
import { STEPS_PER_BAR } from './project.js';
import { degreePitch, MODES } from './theory.js';

const VEL = { X: 1, x: 0.8, o: 0.55, m: 0.62 };

/** Shapes stacked on each hit, in scale degrees above it (or fixed semitones for power chords). */
const VOICINGS = {
  single: { degrees: [0] },
  power: { semitones: [0, 7, 12] },
  octave: { semitones: [0, 12] },
  triad: { degrees: [0, 2, 4] },
  seventh: { degrees: [0, 2, 4, 6] },
  open: { degrees: [0, 4, 9] },
  add9: { degrees: [0, 2, 4, 8] },
};

/**
 * @param {object} part
 *   r      rhythm: X accent, x normal, o soft, m muted, - keep holding, . rest (one char per step, repeats)
 *   d      degrees, one per hit, cycling; relative to the bar's chord unless `abs` is true
 *   v      voicing name · o base octave as a MIDI C · hold ring until the next hit
 *   vel    velocity multiplier · resetBar restart `d` on every bar
 * @param {{key:number, mode:string, prog:number[], bars:number}} ctx
 */
export function writePart(part, { key, mode, prog, bars }) {
  const notes = [];
  const rhythm = part.r.replace(/[\s|]/g, '');
  const degrees = part.d ?? [0];
  const voicing = VOICINGS[part.v ?? 'single'];
  const base = part.o ?? 48;
  const total = bars * STEPS_PER_BAR;
  const scale = MODES[mode].steps.length;
  let hit = 0;
  for (let step = 0; step < total; step++) {
    if (part.resetBar && step % STEPS_PER_BAR === 0) hit = 0;
    const char = rhythm[step % rhythm.length];
    const velocity = VEL[char];
    if (!velocity) continue;
    let length = 1;
    while (step + length < total && (rhythm[(step + length) % rhythm.length] === '-' || (part.hold && rhythm[(step + length) % rhythm.length] === '.'))) length++;
    const degree = degrees[hit % degrees.length];
    hit++;
    if (degree === null) continue;
    const chord = part.abs ? 0 : prog[Math.floor(step / STEPS_PER_BAR) % prog.length];
    // Chord roots above the fifth drop an octave so that progressions stay in one register.
    const root = chord > scale / 2 && !part.abs ? chord - scale : chord;
    const pitches = voicing.semitones
      ? voicing.semitones.map((s) => degreePitch(key, mode, root + degree, base) + s)
      : voicing.degrees.map((x) => degreePitch(key, mode, root + degree + x, base));
    for (const pitch of pitches) if (pitch >= 12 && pitch <= 108) notes.push({ step, pitch, length, velocity: Math.min(1, velocity * (part.vel ?? 1)) });
  }
  return notes;
}
