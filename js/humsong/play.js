// Gives a sung line to a recorded instrument: octave, articulation, dynamics, vibrato and slides, as normal notes.
import { libraryEntries, libraryEntry } from '../library/bank.js';
import { normalizeExpression } from '../notedetail.js';
import { TICKS } from '../project.js';
import { LIBRARY_PRESETS } from '../library/presets.js';
import { clamp } from '../util.js';

/** Where each instrument sings best: not all it can reach, but where a tune sounds good on it. */
const REGISTER = {
  violines: [62, 84], violas: [53, 74], chelos: [41, 64], contrabajo: [28, 50], violin: [60, 88], chelo: [45, 69], arpa: [48, 84],
  flauta: [67, 89], flautin: [84, 100], oboe: [62, 81], clarinete: [55, 81], fagot: [41, 64], saxo: [50, 74], 'saxo-alto': [54, 76],
  trompa: [48, 70], trompeta: [58, 78], trombon: [43, 65], tuba: [33, 53], piano: [55, 84], 'piano-vertical': [55, 84], clavecin: [48, 79], organo: [50, 81],
  ocarina: [71, 84], erhu: [63, 79], kalimba: [62, 82], 'dan-tranh': [52, 79], citara: [69, 91], marimba: [52, 84], vibrafono: [57, 82],
  xilofono: [72, 96], glockenspiel: [82, 103], campanas: [62, 76], 'semihueca-brillante': [52, 76], 'hueca-oscura': [50, 74], solida: [52, 79], 'arpa-jazz': [48, 74],
  'bajo-moderno': [28, 50], 'bajo-pua': [28, 48], 'bajo-rugido': [28, 48], 'bajo-clasico': [28, 50], 'contrabajo-jazz': [28, 52],
};
/** Families whose notes are held by a bow or by breath: only they can swell, shake or slide. */
const HELD = new Set(['cuerdas', 'maderas', 'metales']);
const HELD_TOO = new Set(['erhu', 'ocarina']);
const SHORT = ['corto', 'pizz'];

export const holdsNotes = (entry) => (HELD.has(entry.family) || HELD_TOO.has(entry.id)) && entry.id !== 'arpa';
/** Guitars and basses cannot swell a note, but fingers do bend and shake the string. */
export const bendsNotes = (entry) => holdsNotes(entry) || entry.family === 'guitarras' || entry.family === 'bajos';
export function registerOf(entry) {
  const [lo, hi] = REGISTER[entry.id] ?? [entry.lo + (entry.hi - entry.lo) * 0.25, entry.lo + (entry.hi - entry.lo) * 0.8];
  return [Math.max(lo, entry.lo), Math.min(hi, entry.hi)];
}
/** Instruments that can sing a tune, by family. */
export const singers = () => libraryEntries().filter((x) => x.kind !== 'drum' && x.id !== 'timbales' && x.arts?.length);

/** Octaves to move a line so that it sits where the instrument sounds best. */
export function bestOctave(notes, entry) {
  if (!notes.length) return 0;
  const [low, high] = registerOf(entry);
  let best = { octave: 0, cost: Infinity };
  for (let octave = -5; octave <= 5; octave++) {
    let cost = Math.abs(octave) * 0.12;
    for (const n of notes) {
      const p = n.pitch + 12 * octave;
      const w = Math.min(8, n.length) / notes.length / 3;
      cost += w * (Math.max(0, low - p) + Math.max(0, p - high));
      if (p < entry.lo || p > entry.hi) cost += 5 * w;
      cost += w * 0.04 * Math.abs(p - (low + high) / 2);
    }
    if (cost < best.cost - 1e-9) best = { octave, cost };
  }
  return best.octave;
}

/** How the player reads the line. Every amount goes from 0 (exact, plain) to 1 (as it was sung). */
export const PLAYER = {
  lib: 'violin', octave: null, timing: 0.35, dynamics: 0.7, vibrato: 0.8, slides: 0.7, short: 'auto',
  attack: 0.2, brightness: 0, body: 0, second: 0, grit: 0, volume: 1,
};

const tick = (v) => Math.round(v * TICKS) / TICKS;

/** Articulation for one note, or null to keep the one of the track. */
function articulation(entry, note, seconds, detached, how) {
  const arts = entry.arts.map((a) => a.id);
  const short = SHORT.filter((id) => arts.includes(id));
  if (how === 'nunca' || !short.length) return null;
  const brief = seconds < 0.24 || (detached && seconds < 0.34);
  if (!brief) return null;
  if (how !== 'auto') return arts.includes(how) ? how : short[0];
  return short[0];
}

/**
 * Notes for the instrument from notes on the grid: [{ step, pitch, length, velocity, x? }].
 * @param {object[]} notes from `hear` or edited by hand: { step, length, pitch, exact?, exactEnd?, level?, vibrato?, bend?, fall? }
 */
export function perform(notes, player, { bpm }) {
  const how = { ...PLAYER, ...player };
  const entry = libraryEntry(how.lib);
  const octave = how.octave ?? bestOctave(notes, entry);
  const secs = 60 / bpm / 4;
  const top = Math.max(...notes.map((n) => n.level ?? 0), 1e-6);
  const held = holdsNotes(entry);
  const bends = bendsNotes(entry);
  const out = notes.map((n, i) => {
    const next = notes[i + 1];
    let pitch = n.pitch + 12 * octave;
    while (pitch < entry.lo) pitch += 12;
    while (pitch > entry.hi) pitch -= 12;
    const exact = Number.isFinite(n.exact) ? clamp(n.exact, n.step - 0.6, n.step + 0.6) : n.step;
    const step = Math.max(0, tick(n.step + (exact - n.step) * how.timing));
    // Loudness in decibels under the strongest note; 24 dB below is as soft as it gets.
    const under = n.level ? clamp(20 * Math.log10(n.level / top), -24, 0) : -5;
    const sung = 0.97 + under * 0.026;
    const accent = n.step % 16 === 0 ? 0.04 : n.step % 4 === 0 ? 0.015 : 0;
    const velocity = clamp(0.76 + (sung - 0.76) * how.dynamics + accent * (1 - how.dynamics), 0.2, 1);
    const x = {};
    if (bends) {
      if (n.vibrato?.cents) x.vib = Math.min(70, n.vibrato.cents * how.vibrato);
      if (n.bend) x.bend = clamp(n.bend, -500, 500) * how.slides;
      if (n.fall && (n.phraseEnd ?? true)) x.fall = clamp(n.fall, -500, 500) * how.slides;
      for (const k of ['bend', 'fall']) if (Math.abs(x[k] ?? 0) < 25) delete x[k];
      if (x.vib < 5) delete x.vib;
    }
    const gap = next ? next.step - n.step - n.length : 4;
    const art = articulation(entry, n, n.length * secs, gap >= 0.5, how.short);
    if (art) x.art = art;
    const out = { step, pitch, length: n.length, velocity: Math.round(velocity * 100) / 100 };
    const detail = normalizeExpression(x);
    if (detail) out.x = detail;
    return out;
  });
  out.forEach((n, i) => {
    const next = out[i + 1];
    const stop = notes[i].step + notes[i].length;
    // Joined notes stay joined whatever their attacks do; the rest end where they were written.
    const joined = next && stop === notes[i + 1].step;
    n.length = Math.max(0.25, tick((joined ? next.step : next ? Math.min(stop, next.step) : stop) - n.step));
    if (joined && held && !n.x?.art) n.length = tick(n.length);
  });
  return out;
}

/** Sound settings of the melody track: { preset, synth, fx }. */
export function soundOf(player) {
  const how = { ...PLAYER, ...player };
  const entry = libraryEntry(how.lib);
  const base = LIBRARY_PRESETS[`lib:${how.lib}`].synth;
  const arts = entry.arts.map((a) => a.id);
  const held = holdsNotes(entry);
  // With the singer's own vibrato on top, a plain sample is the better start.
  const plain = ['liso', 'recta'].find((id) => arts.includes(id));
  const synth = { attack: 0.003 + 0.22 * how.attack ** 2, air: Math.round(how.brightness * 7 * 10) / 10, body: Math.round(((base.body ?? 0) + how.body * 6) * 10) / 10, double: how.second };
  if (how.vibrato > 0.55 && plain) synth.art = plain;
  if (how.brightness < 0) synth.cutoff = Math.round((base.cutoff ?? 14000) * 2 ** (how.brightness * 2.2));
  if (held) Object.assign(synth, { legato: Math.round(0.65 * how.slides * 100) / 100, release: Math.max(base.release ?? 0.2, 0.25) });
  const guitar = entry.family === 'guitarras' || entry.family === 'bajos';
  if (how.grit && !guitar) synth.drive = Math.round(how.grit * 0.5 * 100) / 100;
  return { preset: `lib:${how.lib}`, synth, fx: guitar && how.grit ? { amp: Math.round(how.grit * 0.85 * 100) / 100 } : {} };
}

/** Track kind that suits an instrument, for its icon and colour. */
export function kindOf(entry) {
  if (entry.id === 'arpa') return 'keys';
  return { cuerdas: 'strings', guitarras: 'guitar', bajos: 'bass', teclas: 'keys', laminas: 'bells' }[entry.family] ?? 'lead';
}
