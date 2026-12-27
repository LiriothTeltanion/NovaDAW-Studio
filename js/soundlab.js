// Sound workshop: what each instrument exposes, its big macro controls, invented sounds and user presets.
import { FAMILIES } from './library/presets.js';
import { usesFx } from './craft.js';
import { ENGINE_SPEC, engineDefaults, SYNTHS } from './engines.js';
import { SYNTH_PRESETS, setTrackPreset } from './genres.js';
import { normalizeHz } from './horizonte.js';
import { normalizeFm } from './operador.js';
import { createEmptyProject, defaultFx, defaultSynth, editNotes, FX_SPEC, makeTrack, normalizeLayerSound, SYNTH_SPEC, VOICE_SPEC } from './project.js';
import { macroValue, MACROS, setMacro, specOf } from './macros.js';
import { rngFrom } from './rand.js';
import { CATS, inventName, inventSound } from './sounds.js';
import { clamp, uid } from './util.js';

// ---------- what does something on each engine ----------

const SHARED = ['level', 'octave', 'sub', 'noise', 'cutoff', 'resonance', 'envAmount', 'filterDecay', 'drive', 'attack', 'decay', 'sustain', 'release', 'velSens', 'lfoRate', 'lfoDepth'];
const OSCILLATORS = ['oscMix', 'osc2Semi', 'osc2Fine'];
/** Shared parameters that change the sound of each engine; the panel hides the rest. */
export const USES = {
  subtractive: new Set([...SHARED, ...OSCILLATORS, 'detune', 'width']),
  neon: new Set([...SHARED, ...OSCILLATORS, 'width']),
  pliegue: new Set([...SHARED, 'width']),
  grave: new Set(SHARED),
  prisma: new Set([...SHARED, 'detune']),
  madera: new Set([...SHARED, 'width']),
  niebla: new Set(SHARED),
  operador: new Set([...SHARED, 'width']),
  horizonte: new Set(SHARED),
  pluck: new Set(['level', 'octave', 'cutoff', 'decay', 'release', 'velSens', 'width']),
  guitar: new Set(['octave', 'cutoff', 'decay', 'release', 'velSens', 'detune', 'lfoRate', 'lfoDepth']),
  library: new Set(['level', 'octave', 'cutoff', 'resonance', 'drive', 'attack', 'decay', 'sustain', 'release', 'velSens', 'lfoRate', 'lfoDepth']),
  sampler: new Set(['level', 'octave', 'cutoff', 'resonance', 'attack', 'decay', 'sustain', 'release', 'velSens']),
  vocal: new Set(['octave', 'attack', 'decay', 'sustain', 'release', 'velSens']),
};

export { macroValue, MACROS, setMacro, specOf };

// ---------- invented sounds ----------

const CHORDS = ['keys', 'pad'];
const TARGET = { bass: -15 };
const PEAK = -1; // dB: a sound with sharp attacks stays a little quieter instead of clipping
export const LEVEL_LIMITS = [0.05, 24];

/** A new sound with every value inside its limits and nothing from other engines; `engine` keeps it in one instrument. */
export function invent(cat, random = Math.random, engine = null) {
  const raw = inventSound(cat, random, engine);
  const synth = { ...defaultSynth(), engine: raw.engine, ...engineDefaults(raw.engine) };
  for (const [key, value] of Object.entries(raw)) {
    const spec = specOf(raw.engine, key);
    if (spec) synth[key] = clamp(value, spec[0], spec[1], spec[2]);
    else if (key in synth) synth[key] = value;
  }
  if (raw.fm) synth.fm = normalizeFm(raw.fm);
  if (raw.hz) synth.hz = normalizeHz(raw.hz, normalizeLayerSound);
  if (ENGINE_SPEC[raw.engine]?.voices) synth.voices = Math.round(synth.voices);
  return { name: inventName(cat, random), cat, synth };
}
export const inventFrom = (cat, seed) => invent(cat, rngFrom(seed));

/** Short phrase that shows a sound of a family: chords, a bass line, one long low note or a melody. */
function phrase(synth, cat) {
  const p = createEmptyProject();
  p.bpm = 120;
  const t = makeTrack({ id: 'x', kind: 'keys', synth });
  Object.assign(t.mixer, { reverb: 0, delay: 0, volume: 1, pan: 0 });
  p.tracks = [t];
  p.patterns.A.bars = 1;
  const notes = editNotes(p.patterns.A, 'x');
  if (cat === 'hits') notes.push({ step: 0, pitch: 48, length: 14, velocity: 0.9 });
  else if (CHORDS.includes(cat)) for (const step of [0, 8]) for (const pitch of [57, 60, 64]) notes.push({ step, pitch, length: 8, velocity: 0.8 });
  else for (let step = 0; step < 16; step += 2) notes.push({ step, pitch: cat === 'bass' ? [33, 33, 36, 31][step >> 2] : [69, 72, 76, 74][(step >> 1) & 3], length: 2, velocity: 0.8 });
  return p;
}

/** The phrase of a sound as a small song, to listen to it without putting it on a track. `steps` is its length. */
export function demoOf({ synth, cat, fx }) {
  const p = phrase({ ...defaultSynth(), ...structuredClone(synth) }, cat);
  Object.assign(p.tracks[0].fx, fx);
  p.steps = (synth.release ?? 0) > 0.8 || synth.craft?.fx?.room > 0.3 ? 40 : 28;
  p.clips = [{ id: 'demo', track: 'x', pattern: 'A', start: 0, length: 16, offset: 0, mute: false }];
  return p;
}

/** Loudness and peak of a sound at its current level, rendered offline (nothing reaches the speakers). */
export async function measureSound(synth, cat) {
  const [{ renderStems }, { measureLoudness }] = await Promise.all([import('./audio/sequencer.js'), import('./audio/loudness.js')]);
  const [{ buffer }] = await renderStems(phrase(synth, cat), { mode: 'pattern', tail: 0.3 });
  return measureLoudness([buffer.getChannelData(0), buffer.getChannelData(1)], buffer.sampleRate);
}

/** Output level that makes a sound as loud as the factory ones of its family. */
export async function balance(synth, cat) {
  let level = 1;
  // A sound that carries saturation does not get louder in step with its level: come closer in a few turns.
  for (let turn = 0; turn < (usesFx(synth, 'warm') ? 4 : 1); turn++) {
    const { lufs, peakDb } = await measureSound({ ...synth, level }, cat);
    if (!Number.isFinite(lufs)) return level;
    const gain = Math.min((TARGET[cat] ?? -12) - lufs, PEAK - peakDb);
    level = +clamp(level * 10 ** (gain / 20), ...LEVEL_LIMITS, 1).toPrecision(3);
    if (Math.abs(gain) < 0.2) break;
  }
  return level;
}

// ---------- User sounds ----------

const OWN = 'my:';
export const ownId = (preset) => (String(preset ?? '').startsWith(OWN) ? preset.slice(OWN.length) : null);
export const ownSounds = (ui) => (Array.isArray(ui.mySounds) ? ui.mySounds : []);
export const ownSound = (ui, preset) => ownSounds(ui).find((x) => x.id === ownId(preset)) ?? null;
export const ownPreset = (sound) => OWN + sound.id;

export function saveOwn(ui, t, name, cat) {
  return addOwn(ui, { name, cat, synth: t.synth, amp: t.fx.amp ?? 0 });
}
/** Keep a sound that is not on any track, such as one that comes from a file. */
export function addOwn(ui, { name, cat, synth, amp = 0 }) {
  const sound = { id: uid('s'), name: String(name).trim().slice(0, 40) || 'Sonido sin nombre', cat, synth: structuredClone(synth), amp };
  ui.mySounds = [...ownSounds(ui), sound];
  return sound;
}

/** Put a factory sound (its id) or an own one («my:id») on a track, keeping the octave of the track. */
export function applySound(t, preset, ui) {
  const own = ownSound(ui, preset);
  if (own) {
    t.synth = { ...defaultSynth(), ...structuredClone(own.synth) };
    t.fx.amp = own.amp ?? defaultFx().amp;
    t.preset = preset;
  } else if (SYNTH_PRESETS[preset]) setTrackPreset(t, preset);
  return t;
}

/** Name of the sound a track plays, or null when it was tuned by hand. */
export const soundName = (ui, preset) => ownSound(ui, preset)?.name ?? SYNTH_PRESETS[preset]?.name ?? null;

/** Select options: own sounds first, then the factory ones by family. */
export function soundOptions(ui, none) {
  const own = ownSounds(ui);
  return [
    ['', none], own.length && { group: 'Mis sonidos', options: own.map((x) => [ownPreset(x), x.name]) },
    ...Object.entries({ ...FAMILIES, ...CATS }).map(([cat, group]) => ({ group, options: Object.entries(SYNTH_PRESETS).filter(([, p]) => p.cat === cat).map(([id, p]) => [id, p.name]) })).filter((x) => x.options.length),
  ].filter(Boolean);
}

/** Factory sounds of an instrument, by family: [[family name, [[id, preset]…]]…] */
export function soundsOf(instrument) {
  const { engine } = SYNTHS[instrument];
  const list = Object.entries(SYNTH_PRESETS).filter(([, p]) => (p.synth.engine ?? 'subtractive') === engine);
  return Object.entries(engine === 'library' ? FAMILIES : CATS).map(([cat, name]) => [name, list.filter(([, p]) => p.cat === cat)]).filter(([, x]) => x.length);
}

export const ENUM_NAMES = {
  table: { sierra: 'Sierra', hueco: 'Hueca', voz: 'Voz', metal: 'Metal', digital: 'Digital', tubos: 'Tubos de órgano' },
  material: { marimba: 'Marimba', vibrafono: 'Vibráfono', kalimba: 'Kalimba', pailas: 'Pailas', vidrio: 'Vidrio', campana: 'Campana', balafon: 'Balafón' },
  fmWave: { sine: 'Seno', triangle: 'Triángulo', sawtooth: 'Sierra', square: 'Cuadrada', random: 'Al azar' },
  orbitShape: { circulo: 'Círculo', ocho: 'Ocho', linea: 'Vaivén', azar: 'Al azar' },
  orbitSync: { libre: 'Libre', '1/16': 'Semicorchea', '1/8': 'Corchea', '1/4': 'Negra', '1/2': 'Blanca', '1/1': '1 compás', '2/1': '2 compases', '4/1': '4 compases' },
  cloud: { coro: 'Coro', cuerdas: 'Cuerdas', cristal: 'Cristal', abismo: 'Abismo', aire: 'Aire' },
};
export const KIT_NAMES = { analog: 'Analógica', acoustic: 'Acústica', metal: 'Metal', trap: 'Trap', retro80: 'Años 80', rock: 'Rock', urbano: 'Urbana', lofi: 'Lo-fi', club: 'Club' };
