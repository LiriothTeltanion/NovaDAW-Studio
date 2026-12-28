// Tuning of a track: how many cents each of the twelve notes moves away from equal temperament.
// Optional: a track without it sounds, and is stored, exactly as before.
import { clamp } from './util.js';

const pc = (n) => ((n % 12) + 12) % 12;
export const MAX_CENTS = 100;
const idText = (v) => (typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : null);

/** Clean tuning, or null when every note stays where it was. `cents` starts on C. */
export function normalizeTuning(raw) {
  if (!raw || !Array.isArray(raw.cents)) return null;
  const cents = Array.from({ length: 12 }, (_, i) => Math.round(clamp(raw.cents[i], -MAX_CENTS, MAX_CENTS, 0) * 10) / 10);
  if (cents.every((c) => c === 0)) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 40) : '';
  const id = idText(raw.id);
  return { ...(id && { id }), name: name || 'Afinación propia', cents };
}

/**
 * Seat a scale written in cents on twelve keys. Every degree takes the nearest free key; the rest of its distance
 * becomes the tuning of that key.
 * @param {number[]} scale cents from the tonic, ascending, without the octave
 * @returns {{ steps: number[], cents: number[] }} semitones from the tonic and cents per key, both from the tonic
 */
export function seatScale(scale) {
  const steps = [];
  const cents = new Array(12).fill(0);
  for (const value of scale) {
    let step = Math.round(value / 100);
    // Two degrees less than a semitone apart cannot share a key.
    if (steps.length && step <= steps.at(-1)) step = steps.at(-1) + 1;
    if (step > 11) break;
    steps.push(step);
    cents[step] = Math.round((value - step * 100) * 10) / 10;
  }
  return { steps, cents };
}

/** Tuning of a scale on a key, ready for a track; null when the scale already is equal tempered. */
export function tuningFor({ id, name, cents: scale }, key) {
  const seat = seatScale(scale);
  const cents = Array.from({ length: 12 }, (_, i) => seat.cents[pc(i - key)]);
  return normalizeTuning({ id, name, cents });
}

/** Cents of a played note. */
export const centsOf = (tuning, midi) => tuning?.cents[pc(Math.round(midi))] ?? 0;

/** The same tuning after moving the song some semitones. */
export function turnTuning(tuning, semitones) {
  return tuning && { ...tuning, cents: tuning.cents.map((_, i) => tuning.cents[pc(i - semitones)]) };
}
