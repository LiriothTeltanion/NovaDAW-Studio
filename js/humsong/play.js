// Gives a sung line to a recorded instrument: octave, articulation, dynamics, vibrato and slides, as normal notes.
import { chordClasses } from '../chords.js';
import { SYNTH_PRESETS } from '../genres.js';
import { libraryEntries, libraryEntry } from '../library/bank.js';
import { normalizeExpression } from '../notedetail.js';
import { TICKS } from '../project.js';
import { scaleClasses } from '../theory.js';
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
export const bendsNotes = (entry) => Boolean(entry.bends) || holdsNotes(entry) || entry.family === 'guitarras' || entry.family === 'bajos';
export function registerOf(entry) {
  const [lo, hi] = entry.best ?? REGISTER[entry.id] ?? [entry.lo + (entry.hi - entry.lo) * 0.25, entry.lo + (entry.hi - entry.lo) * 0.8];
  return [Math.max(lo, entry.lo), Math.min(hi, entry.hi)];
}
/** Instruments that can sing a tune, by family. */
export const singers = () => libraryEntries().filter((x) => x.kind !== 'drum' && x.id !== 'timbales' && x.arts?.length);

// Synths sing too. Each one is described like a recorded instrument, so everything else treats them the same.
const SYNTH_RANGE = { bass: [24, 60, 28, 48], lead: [36, 100, 60, 84], brass: [36, 90, 52, 76], pad: [36, 96, 52, 76], keys: [28, 100, 52, 80], pluck: [36, 100, 57, 84], bells: [48, 108, 67, 91], guitar: [36, 90, 50, 76] };
const SYNTH_KIND = { bass: 'bass', lead: 'lead', brass: 'lead', pad: 'pad', keys: 'keys', pluck: 'arp', bells: 'bells', guitar: 'guitar' };
const SLIDES = new Set(['lead', 'brass', 'pad', 'bass', 'guitar']);
/** Entry of whoever plays: a recorded instrument, or `preset:<id>` for a synth or one of your own sounds. */
export function playerEntry(id) {
  if (!String(id).startsWith('preset:')) return libraryEntry(id);
  const preset = SYNTH_PRESETS[id.slice(7)];
  const range = preset && SYNTH_RANGE[preset.cat];
  if (!range) return null;
  return { id, preset: id.slice(7), name: preset.name, desc: preset.desc ?? '', family: `synth-${preset.cat}`, lo: range[0], hi: range[1], best: [range[2], range[3]], arts: [], kind: SYNTH_KIND[preset.cat], bends: SLIDES.has(preset.cat) };
}
export const SYNTH_FAMILIES = [['synth-lead', 'Sintes que cantan'], ['synth-bass', 'Bajos de sinte'], ['synth-pluck', 'Pulsados'], ['synth-pad', 'Colchones'], ['synth-keys', 'Teclas electrónicas'], ['synth-bells', 'Campanas'], ['synth-brass', 'Metales de sinte'], ['synth-guitar', 'Guitarras de amplificador']];
export const synthSingers = (cat) => Object.entries(SYNTH_PRESETS).filter(([, x]) => x.cat === cat && x.synth.engine !== 'vst').map(([id]) => playerEntry(`preset:${id}`)).filter(Boolean);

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
  follow: 'notas', vowels: 0.3, voices: 'sola',
};

/** Ways of reading the voice, ready to choose. Only what they name changes. */
export const PLAYS = [
  ['natural', 'Natural', 'Corrige lo justo y respeta tu manera de cantar.', { timing: 0.35, dynamics: 0.7, vibrato: 0.8, slides: 0.7, vowels: 0.3, follow: 'notas' }],
  ['voz', 'Igual que mi voz', 'Sigue cada curva, cada deslizamiento y cada temblor.', { timing: 0.9, dynamics: 0.95, vibrato: 1, slides: 1, vowels: 0.7, follow: 'voz' }],
  ['limpio', 'Limpio', 'Notas exactas y parejas, como escritas en partitura.', { timing: 0, dynamics: 0.25, vibrato: 0, slides: 0, vowels: 0, follow: 'notas' }],
  ['sentido', 'Con sentimiento', 'Más vibrato y más contraste entre fuerte y suave.', { timing: 0.5, dynamics: 1, vibrato: 1, slides: 1, vowels: 0.6, follow: 'notas' }],
  ['maquina', 'Máquina', 'Clavado al ritmo y siempre igual de fuerte.', { timing: 0, dynamics: 0, vibrato: 0, slides: 0, vowels: 0, follow: 'notas' }],
];
/** What a single voice becomes. */
export const VOICES = [['sola', 'Una voz'], ['octava', 'Con octava'], ['tercera', 'A dos voces'], ['acorde', 'Acordes'], ['arpegio', 'Arpegio']];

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
  const entry = playerEntry(how.lib);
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
    if (bends && how.follow === 'voz' && n.line) x.line = n.line.map((v) => (Math.abs(v) < 4 ? 0 : v));
    else if (bends) {
      if (n.vibrato?.cents) x.vib = Math.min(70, n.vibrato.cents * how.vibrato);
      if (n.bend) x.bend = clamp(n.bend, -500, 500) * how.slides;
      if (n.fall && (n.phraseEnd ?? true)) x.fall = clamp(n.fall, -500, 500) * how.slides;
      for (const k of ['bend', 'fall']) if (Math.abs(x[k] ?? 0) < 25) delete x[k];
      if (x.vib < 5) delete x.vib;
    }
    if (n.open && how.vowels) x.tone = Math.round(n.open * how.vowels * 60) / 100;
    if (Math.abs(x.tone ?? 0) < 0.06) delete x.tone;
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

const pc = (n) => ((n % 12) + 12) % 12;
/**
 * The other notes that a sung line asks for: an octave, a second voice in the scale, or the chord of each moment.
 * @param {object[]} line what `perform` gave. @param {{ key, mode, chords }} song chords one per bar
 */
export function companions(line, player, { key, mode, chords = [] }) {
  const how = { ...PLAYER, ...player };
  if (how.voices === 'sola') return [];
  const entry = playerEntry(how.lib);
  const inside = (n) => n.pitch >= entry.lo && n.pitch <= entry.hi;
  const under = ({ x, ...n }, by) => ({ ...n, velocity: Math.round(n.velocity * by * 100) / 100, ...(x && { x: { ...x } }) });
  const plain = (n, by) => { const { x, ...rest } = under(n, by); return { ...rest, ...(x?.tone && { x: { tone: x.tone } }) }; };
  if (how.voices === 'octava') return line.map((n) => ({ ...under(n, 0.8), pitch: n.pitch - 12 })).map((n) => (inside(n) ? n : { ...n, pitch: n.pitch + 24 })).filter(inside);
  const scale = scaleClasses(key, mode);
  if (how.voices === 'tercera') return line.map((n) => {
    let pitch = n.pitch;
    for (let left = 2; left > 0;) { pitch--; if (scale.has(pc(pitch))) left--; if (n.pitch - pitch > 6) break; }
    return { ...under(n, 0.78), pitch };
  }).filter(inside);
  const under3 = (pitch, step) => {
    const chord = chords[Math.floor((step + 1e-6) / 16)] ?? chords.at(-1);
    const classes = new Set(chord ? chordClasses(chord) : []);
    const tones = [];
    for (let p = pitch - 3; p > pitch - 24 && tones.length < 3; p--) if (classes.has(pc(p)) && p >= entry.lo) tones.push(p);
    return tones;
  };
  const out = [];
  for (const n of line) {
    if (how.voices === 'acorde') { if (n.length >= 1.5) for (const p of under3(n.pitch, n.step)) out.push({ ...plain(n, 0.72), pitch: p }); continue; }
    // Arpeggio: the tune stays on top and the chord runs under it in eighths, or sixteenths when there is little room.
    const each = n.length >= 4 ? 2 : 1;
    for (let k = 1; k * each < n.length - 0.01; k++) {
      const step = tick(n.step + k * each);
      const tones = under3(n.pitch, step).reverse();
      if (tones.length) out.push({ ...plain(n, 0.62), step, length: each, pitch: tones[(k - 1) % tones.length] });
    }
  }
  return out;
}

/** Sound settings of the melody track: { preset, synth, fx }. */
export function soundOf(player) {
  const how = { ...PLAYER, ...player };
  const entry = playerEntry(how.lib);
  if (entry.preset) {
    const own = SYNTH_PRESETS[entry.preset];
    const synth = {};
    if (how.brightness && own.synth.cutoff) synth.cutoff = Math.round(clamp(own.synth.cutoff * 2 ** (how.brightness * 1.8), 80, 16000));
    if (how.attack > 0.21 && own.synth.attack !== undefined) synth.attack = Math.max(own.synth.attack, 0.003 + 0.22 * how.attack ** 2);
    const amp = how.grit ? Math.round(how.grit * 0.7 * 100) / 100 : 0;
    return { preset: entry.preset, synth, fx: amp ? { amp: Math.max(amp, own.fx?.amp ?? 0) } : {} };
  }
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
  if (entry.preset) return entry.kind;
  if (entry.id === 'arpa') return 'keys';
  return { cuerdas: 'strings', guitarras: 'guitar', bajos: 'bass', teclas: 'keys', laminas: 'bells' }[entry.family] ?? 'lead';
}
