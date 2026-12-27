// Sound workshop: what each instrument exposes, its big macro controls, invented sounds and user presets.
import { FAMILIES } from './library/presets.js';
import { ENGINE_SPEC, engineDefaults, SYNTHS } from './engines.js';
import { SYNTH_PRESETS, setTrackPreset } from './genres.js';
import { normalizeHz } from './horizonte.js';
import { normalizeFm } from './operador.js';
import { createEmptyProject, defaultFx, defaultSynth, editNotes, FX_SPEC, makeTrack, normalizeLayerSound, SYNTH_SPEC, VOICE_SPEC } from './project.js';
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

/** Four big controls per engine: [label, [parameter, at 0, at 1, 'log'?]…]. The first parameter gives the position. */
export const MACROS = {
  subtractive: [['Brillo', ['cutoff', 200, 12000, 'log']], ['Grosor', ['detune', 0, 40], ['width', 0.1, 1]], ['Mordida', ['envAmount', 0, 0.9], ['resonance', 0.7, 6]], ['Cola', ['release', 0.04, 3, 'log']]],
  neon: [['Brillo', ['cutoff', 300, 12000, 'log']], ['Anchura', ['spread', 0, 1], ['width', 0.2, 1]], ['Mordida', ['envAmount', 0, 0.9], ['resonance', 0.7, 4]], ['Cola', ['release', 0.04, 3, 'log']]],
  pliegue: [['Forma', ['morph', 0, 1]], ['Viaje', ['morphEnv', -1, 1]], ['Anchura', ['spread', 0, 1], ['width', 0.2, 1]], ['Cola', ['release', 0.04, 3, 'log']]],
  grave: [['Golpe', ['punch', 0, 1]], ['Suciedad', ['grit', 0, 1], ['drive', 0, 0.85]], ['Largo', ['decay', 0.15, 2, 'log'], ['release', 0.05, 0.8, 'log']], ['Deslizamiento', ['glide', 0, 300]]],
  prisma: [['Cristal', ['index', 0, 0.8]], ['Golpe metálico', ['mix2', 0, 0.8]], ['Caída', ['indexDecay', 0.05, 3, 'log'], ['decay', 0.1, 2, 'log']], ['Cola', ['release', 0.04, 3, 'log']]],
  madera: [['Maza', ['hardness', 0, 1]], ['Resonancia', ['ring', 0.2, 3, 'log'], ['release', 0.1, 2.5, 'log']], ['Giro', ['tremRate', 0, 9]], ['Brillo', ['cutoff', 800, 13000, 'log']]],
  niebla: [['Bruma', ['blur', 0, 1]], ['Luz', ['color', 0, 1], ['cutoff', 900, 12000, 'log']], ['Entrada', ['attack', 0.01, 2, 'log']], ['Cola', ['release', 0.1, 4, 'log']]],
  operador: [['Brillo FM', ['fmIndex', 0.2, 1.8]], ['Metal', ['fmMetal', 0, 1]], ['Duración', ['fmTime', 0.25, 4, 'log']], ['Movimiento', ['fmTrem', 0, 1], ['lfoDepth', 0, 0.35]]],
  horizonte: [['Brillo', ['cutoff', 300, 14000, 'log']], ['Órbita', ['orbitSize', 0, 1]], ['Movimiento', ['motion', 0, 2]], ['Cola', ['release', 0.1, 4, 'log']]],
  guitar: [['Distorsión', ['fx.amp', 0, 1]], ['Brillo', ['cutoff', 1500, 9000, 'log']], ['Sostenido', ['decay', 0.1, 2, 'log']], ['Final', ['release', 0.03, 0.8, 'log']]],
  pluck: [['Brillo', ['cutoff', 900, 9000, 'log']], ['Sostenido', ['decay', 0.1, 2, 'log']], ['Anchura', ['width', 0, 1]], ['Final', ['release', 0.05, 2, 'log']]],
  library: [['Brillo', ['cutoff', 500, 14000, 'log']], ['Cuerpo', ['body', -12, 12]], ['Anchura', ['double', 0, 1]], ['Cola', ['release', 0.03, 3, 'log']]],
  sampler: [['Brillo', ['cutoff', 300, 14000, 'log']], ['Entrada', ['attack', 0.003, 1.5, 'log']], ['Sostenido', ['sustain', 0, 1]], ['Cola', ['release', 0.03, 3, 'log']]],
  vocal: [['Tamaño', ['formant', 0.7, 1.5]], ['Brillo', ['brightness', 0, 1]], ['Aliento', ['breath', 0, 1]], ['Vibrato', ['vibDepth', 0, 120]]],
};

/** [min, max, default] of a macro parameter; «fx.» marks an insert effect of the track. */
export const specOf = (engine, key) => (key.startsWith('fx.') ? FX_SPEC[key.slice(3)] : (engine === 'vocal' ? VOICE_SPEC[key] : ENGINE_SPEC[engine]?.[key]) ?? SYNTH_SPEC[key]);
const at = ([, a, b, curve], x) => (curve === 'log' ? a * (b / a) ** x : a + (b - a) * x);

/** Position 0…1 of a macro on a track. */
export function macroValue(t, [, [key, a, b, curve]]) {
  const v = key.startsWith('fx.') ? t.fx[key.slice(3)] : t.synth[key] ?? specOf(t.synth.engine, key)[2];
  return clamp(curve === 'log' ? Math.log(v / a) / Math.log(b / a) : (v - a) / (b - a), 0, 1, 0);
}
export function setMacro(t, [, ...params], x) {
  for (const p of params) {
    const [min, max] = specOf(t.synth.engine, p[0]);
    const value = clamp(at(p, x), min, max);
    if (p[0].startsWith('fx.')) t.fx[p[0].slice(3)] = value;
    else t.synth[p[0]] = value;
  }
}

// ---------- invented sounds ----------

const CHORDS = ['keys', 'pad'];
const TARGET = { bass: -15 };
const PEAK = -1; // dB: a sound with sharp attacks stays a little quieter instead of clipping
export const LEVEL_LIMITS = [0.05, 24];

/** A new sound with every value inside its limits and nothing from other engines. */
export function invent(cat, random = Math.random) {
  const raw = inventSound(cat, random);
  const synth = { ...defaultSynth(), engine: raw.engine, ...engineDefaults(raw.engine) };
  for (const [key, value] of Object.entries(raw)) {
    const spec = specOf(raw.engine, key);
    if (spec) synth[key] = clamp(value, spec[0], spec[1], spec[2]);
    else if (key in synth) synth[key] = value;
  }
  if (raw.fm) synth.fm = normalizeFm(raw.fm);
  if (raw.hz) synth.hz = normalizeHz(raw.hz, normalizeLayerSound);
  if (ENGINE_SPEC[raw.engine].voices) synth.voices = Math.round(synth.voices);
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

/** Loudness and peak of a sound at its current level, rendered offline (nothing reaches the speakers). */
export async function measureSound(synth, cat) {
  const [{ renderStems }, { measureLoudness }] = await Promise.all([import('./audio/sequencer.js'), import('./audio/loudness.js')]);
  const [{ buffer }] = await renderStems(phrase(synth, cat), { mode: 'pattern', tail: 0.3 });
  return measureLoudness([buffer.getChannelData(0), buffer.getChannelData(1)], buffer.sampleRate);
}

/** Output level that makes a sound as loud as the factory ones of its family. */
export async function balance(synth, cat) {
  const { lufs, peakDb } = await measureSound({ ...synth, level: 1 }, cat);
  const gain = Math.min((TARGET[cat] ?? -12) - lufs, PEAK - peakDb);
  return Number.isFinite(lufs) ? +clamp(10 ** (gain / 20), ...LEVEL_LIMITS, 1).toPrecision(3) : 1;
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
