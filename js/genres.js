// Genre and subgenre templates, synth presets and the pattern generator.
import { LIBRARY_PRESETS } from './library/presets.js';
import { bookFromText, cloneProject, createEmptyProject, defaultSynth, defaultVoiceSynth, emptyPattern, ensureTrack, layoutSong, lyricText, makeTrack, MAX_STEPS, normalizeLayerSound, normalizeProject, STEPS_PER_BAR } from './project.js';
import { normalizeHz } from './horizonte.js';
import { dropDetail } from './stepdetail.js';
import { degreePitch, MODES, triad } from './theory.js';
import { rngFrom } from './rand.js';
import { assignLyrics, lyricCounts, sectionKey } from './lyrics.js';
import { engineDefaults } from './engines.js';
import { CLASSIC_CATS, NOVA_PRESETS } from './sounds.js';
import { NOVA_LEVELS } from './sound-levels.js';
import { BANKS, VOICES } from './banks/index.js';
import { stylePart } from './parts.js';
import { FAMILY_ORDER, MORE_VARIANTS, NEW_FAMILIES } from './variants.js';
import { VARIANT_LEVELS } from './variant-levels.js';
import { KINDS } from './tracks.js';

// ---------- synth presets ----------

export const SYNTH_PRESETS = {
  bassSynthwave: { name: 'Bajo synthwave', synth: { level: 5.29, wave: 'sawtooth', wave2: 'square', osc2Semi: -12, osc2Fine: 4, oscMix: 0.35, cutoff: 520, resonance: 4, envAmount: 0.35, filterDecay: 0.18, attack: 0.004, decay: 0.18, sustain: 0.5, release: 0.08, detune: 4, width: 0.1 } },
  bassDark: { name: 'Bajo darksynth', synth: { level: 3.49, wave: 'sawtooth', wave2: 'sawtooth', osc2Semi: -12, oscMix: 0.5, cutoff: 700, resonance: 6, envAmount: 0.5, filterDecay: 0.2, drive: 0.65, attack: 0.003, decay: 0.2, sustain: 0.55, release: 0.1, detune: 10, sub: 0.3, width: 0.15 } },
  bass808: { name: '808', synth: { level: 2.05, wave: 'sine', wave2: 'triangle', osc2Semi: 12, oscMix: 0.15, cutoff: 900, resonance: 0.7, envAmount: 0.1, filterDecay: 0.3, drive: 0.35, attack: 0.004, decay: 1.2, sustain: 0.7, release: 0.35, detune: 0, sub: 0.2, width: 0 } },
  reese: { name: 'Reese', synth: { level: 1.68, wave: 'sawtooth', wave2: 'sawtooth', osc2Fine: 25, oscMix: 0.5, detune: 28, cutoff: 650, resonance: 3, envAmount: 0.15, drive: 0.3, attack: 0.01, decay: 0.5, sustain: 0.9, release: 0.2, lfoTarget: 'cutoff', lfoRate: 0.4, lfoDepth: 0.35, sub: 0.35, width: 0.5 } },
  acid: { name: 'Acid 303', synth: { level: 3.95, wave: 'sawtooth', wave2: 'sawtooth', oscMix: 0, cutoff: 420, resonance: 15, envAmount: 0.75, filterDecay: 0.14, drive: 0.4, attack: 0.003, decay: 0.15, sustain: 0.3, release: 0.06, detune: 0, width: 0 } },
  subPluck: { name: 'Sub house', synth: { level: 4.44, wave: 'sine', wave2: 'square', osc2Semi: 12, oscMix: 0.2, cutoff: 1200, resonance: 1, envAmount: 0.4, filterDecay: 0.12, attack: 0.003, decay: 0.2, sustain: 0.35, release: 0.08, detune: 0, sub: 0.4, width: 0 } },
  chug: { name: 'Bajo metal (chug)', synth: { level: 4.78, wave: 'square', wave2: 'sawtooth', osc2Semi: -12, oscMix: 0.5, cutoff: 1100, resonance: 2, envAmount: 0.45, filterDecay: 0.08, drive: 0.9, attack: 0.002, decay: 0.12, sustain: 0.4, release: 0.05, detune: 12, sub: 0.25, width: 0.3 } },
  pluck: { name: 'Pluck brillante', synth: { level: 5.68, wave: 'square', wave2: 'sawtooth', osc2Semi: 12, oscMix: 0.3, cutoff: 2600, resonance: 2, envAmount: 0.5, filterDecay: 0.12, attack: 0.003, decay: 0.12, sustain: 0.2, release: 0.12, detune: 6, width: 0.6 } },
  supersaw: { name: 'Lead supersaw', synth: { level: 4.09, wave: 'sawtooth', wave2: 'sawtooth', osc2Fine: 18, oscMix: 0.5, detune: 26, cutoff: 5200, resonance: 1.2, envAmount: 0.25, filterDecay: 0.3, attack: 0.01, decay: 0.3, sustain: 0.75, release: 0.3, width: 0.9, lfoTarget: 'pitch', lfoRate: 5.5, lfoDepth: 0.12 } },
  squareLead: { name: 'Lead cuadrado', synth: { level: 2.89, wave: 'square', wave2: 'square', osc2Fine: 8, oscMix: 0.4, cutoff: 3200, resonance: 1.5, envAmount: 0.3, attack: 0.006, decay: 0.2, sustain: 0.6, release: 0.18, detune: 6, width: 0.5, lfoTarget: 'pitch', lfoRate: 5, lfoDepth: 0.08 } },
  bells: { name: 'Campanas', synth: { level: 3.97, wave: 'sine', wave2: 'triangle', osc2Semi: 19, osc2Fine: 3, oscMix: 0.45, cutoff: 7000, resonance: 0.7, envAmount: 0.2, attack: 0.002, decay: 0.6, sustain: 0.1, release: 0.9, detune: 2, width: 0.7 } },
  tremolo: { name: 'Guitarra trémolo', synth: { level: 2.17, wave: 'sawtooth', wave2: 'square', osc2Semi: 12, osc2Fine: 10, oscMix: 0.35, cutoff: 3000, resonance: 1.5, envAmount: 0.2, drive: 0.85, attack: 0.004, decay: 0.08, sustain: 0.75, release: 0.08, detune: 14, width: 0.8 } },
  keys: { name: 'Piano eléctrico', synth: { level: 4.22, wave: 'triangle', wave2: 'sine', osc2Semi: 12, oscMix: 0.3, cutoff: 2400, resonance: 0.8, envAmount: 0.35, filterDecay: 0.5, attack: 0.004, decay: 0.8, sustain: 0.25, release: 0.4, detune: 3, width: 0.4, lfoTarget: 'amp', lfoRate: 4.5, lfoDepth: 0.15 } },
  padWarm: { name: 'Colchón cálido', synth: { level: 2.68, wave: 'sawtooth', wave2: 'sawtooth', osc2Fine: 14, oscMix: 0.5, cutoff: 1400, resonance: 0.8, envAmount: 0.15, filterDecay: 0.8, attack: 0.6, decay: 0.8, sustain: 0.8, release: 1.4, detune: 18, width: 0.9, lfoTarget: 'cutoff', lfoRate: 0.3, lfoDepth: 0.2 } },
  padDark: { name: 'Colchón oscuro', synth: { level: 3.46, wave: 'sawtooth', wave2: 'triangle', osc2Semi: -12, oscMix: 0.4, cutoff: 650, resonance: 2, envAmount: 0.1, attack: 1.2, decay: 1, sustain: 0.85, release: 2.5, detune: 22, noise: 0.08, width: 1, lfoTarget: 'cutoff', lfoRate: 0.15, lfoDepth: 0.35 } },
  padGlass: { name: 'Colchón de cristal', synth: { level: 2.65, wave: 'triangle', wave2: 'sine', osc2Semi: 12, osc2Fine: 6, oscMix: 0.5, cutoff: 5000, resonance: 1, envAmount: 0.1, attack: 0.8, decay: 1, sustain: 0.8, release: 2, detune: 10, width: 1, lfoTarget: 'amp', lfoRate: 0.5, lfoDepth: 0.2 } },
  strings: { name: 'Cuerdas', synth: { level: 2.64, wave: 'sawtooth', wave2: 'sawtooth', osc2Fine: 9, oscMix: 0.5, cutoff: 2800, resonance: 0.6, envAmount: 0.05, attack: 0.35, decay: 0.6, sustain: 0.85, release: 0.9, detune: 14, width: 0.85, lfoTarget: 'pitch', lfoRate: 5.2, lfoDepth: 0.06 } },
  nylon: { name: 'Guitarra de nylon', synth: { level: 2.62, engine: 'pluck', cutoff: 2000, decay: 0.85, release: 0.35, velSens: 0.65, width: 0.35 } },
  steel: { name: 'Guitarra acústica (acero)', synth: { level: 2.72, engine: 'pluck', cutoff: 5200, decay: 1.1, release: 0.4, velSens: 0.6, width: 0.45 } },
  guitarHigh: { name: 'Guitarra distorsionada', synth: { engine: 'guitar', cutoff: 6500, decay: 1.2, release: 0.06, velSens: 0.5, detune: 0, width: 0 }, fx: { amp: 0.7 } },
  guitarLead: { name: 'Guitarra solista', synth: { engine: 'guitar', cutoff: 7500, decay: 1.8, release: 0.12, velSens: 0.3, detune: 3, width: 0, lfoTarget: 'pitch', lfoRate: 5.2, lfoDepth: 0.12 }, fx: { amp: 0.6 } },
  piano: { name: 'Piano suave', synth: { level: 4.07, wave: 'triangle', wave2: 'sawtooth', osc2Semi: 12, osc2Fine: 2, oscMix: 0.14, cutoff: 1900, resonance: 0.5, envAmount: 0.42, filterDecay: 0.35, attack: 0.002, decay: 1.1, sustain: 0.08, release: 0.3, detune: 3, noise: 0.01, velSens: 0.75, width: 0.45 } },
  whistle: { name: 'Silbido', synth: { level: 2.76, wave: 'sine', wave2: 'triangle', osc2Semi: 12, oscMix: 0.12, cutoff: 5000, resonance: 0.6, envAmount: 0, attack: 0.04, decay: 0.2, sustain: 0.85, release: 0.16, detune: 0, noise: 0.04, width: 0.1, lfoTarget: 'pitch', lfoRate: 5.6, lfoDepth: 0.16 } },
  toy: { name: 'Teclado de juguete', synth: { level: 3.15, wave: 'square', wave2: 'triangle', osc2Semi: 7, oscMix: 0.18, cutoff: 3600, resonance: 1.4, envAmount: 0.2, filterDecay: 0.1, attack: 0.004, decay: 0.16, sustain: 0.5, release: 0.1, detune: 9, width: 0.3, drift: 12 } },
  organ: { name: 'Órgano', synth: { level: 1.48, wave: 'sine', wave2: 'sine', osc2Semi: 12, oscMix: 0.4, sub: 0.4, cutoff: 6000, resonance: 0.5, envAmount: 0, attack: 0.01, decay: 0.1, sustain: 1, release: 0.08, detune: 2, width: 0.3, lfoTarget: 'amp', lfoRate: 6, lfoDepth: 0.12 } },
};

for (const [id, cat] of Object.entries(CLASSIC_CATS)) SYNTH_PRESETS[id].cat = cat;
for (const [id, preset] of Object.entries(NOVA_PRESETS)) {
  const synth = { ...preset.synth, level: NOVA_LEVELS[id] ?? 1 };
  if (synth.hz) synth.hz = normalizeHz(synth.hz, normalizeLayerSound);
  SYNTH_PRESETS[id] = { ...preset, synth };
}

for (const { synth } of Object.values(BANKS)) if (synth.hz) synth.hz = normalizeHz(synth.hz, normalizeLayerSound);
Object.assign(SYNTH_PRESETS, BANKS, LIBRARY_PRESETS);
/** Factory sound with this id, voices included. */
export const presetOf = (id) => SYNTH_PRESETS[id] ?? VOICES[id] ?? null;

/** Put a preset on a track: its sound and, when the sound depends on it, its effects. */
export function setTrackPreset(t, presetId) {
  const preset = presetOf(presetId);
  if (!preset || (preset.synth.engine === 'vocal') !== (t.kind === 'voice')) return;
  t.synth = applyPreset(t.synth, presetId);
  t.fx.amp = preset.fx?.amp ?? 0;
  t.preset = presetId;
}

/** Sound each instrument starts with. */
const KIND_PRESETS = { bass: 'subPluck', guitar: 'guitarHigh', acoustic: 'steel', keys: 'piano', arp: 'pluck', lead: 'squareLead', pad: 'padWarm', strings: 'strings', bells: 'bells' };

/** Track of a kind with a finished sound, as added from the interface. */
export function newTrack(kind, options = {}) {
  const t = makeTrack({ kind, ...options });
  setTrackPreset(t, KIND_PRESETS[kind]);
  return t;
}

/** Empty song with the usual instruments ready to play. */
export function createBlankProject() {
  const p = createEmptyProject();
  p.tracks = p.tracks.map((t) => newTrack(t.kind, { id: t.id }));
  return p;
}

const DRUM_MODEL_BY_GENRE = { metal: 'metal', trap: 'trap', hiphop: 'trap', synthwave: 'retro80', house: 'club', techno: 'club', dnb: 'club', rock: 'rock', reggae: 'acoustic', latin: 'urbano' };

export function applyPreset(synth, presetId) {
  const preset = presetOf(presetId);
  if (preset?.synth.engine === 'vocal') return { ...defaultVoiceSynth(), ...structuredClone(preset.synth), octave: synth?.octave ?? 0 };
  return preset ? { ...defaultSynth(), ...engineDefaults(preset.synth.engine), ...structuredClone(preset.synth), octave: synth?.octave ?? 0 } : synth;
}

// ---------- genres ----------
// Drum strings: one bar of 16 steps (or 32 for two bars), repeated to fill the pattern.
// X = accent (1.0), x = normal (0.8), o = ghost (0.45), . = rest.

const FOUR = 'x...x...x...x...';
const BACK = '....x.......x...';
const HATS8 = 'x.x.x.x.x.x.x.x.';
const OFF8 = '..x...x...x...x.';
const HATS16 = 'Xoxoxoxoxoxoxoxo';

export const GENRES = [
  {
    id: 'synthwave', name: 'Synthwave',
    subgenres: [
      { id: 'outrun', name: 'Outrun', desc: 'Neón de los 80: bombo a negras, arpegios rápidos y caja con reverb.', bpm: 110, swing: 0, key: 9, mode: 'aeolian', prog: [0, 5, 2, 6], progB: [5, 3, 0, 4], drums: { kick: FOUR, snare: BACK, hat: OFF8, openhat: '..............x.' }, bass: 'octave8', arp: 'up16', pad: 'sustain', sound: { bass: 'bassSynthwave', arp: 'pluck', pad: 'padWarm' } },
      { id: 'darksynth', name: 'Darksynth', desc: 'Agresivo y oscuro: bajo saturado, menor armónica y más pegada.', bpm: 118, swing: 0, key: 4, mode: 'harmonicMinor', prog: [0, 5, 3, 4], progB: [0, 6, 5, 4], drums: { kick: 'x...x...x...x.x.', snare: BACK, clap: BACK, hat: HATS16, openhat: '......x.......x.' }, bass: 'gallop', arp: 'random16', pad: 'sustain', sound: { bass: 'bassDark', arp: 'supersaw', pad: 'padDark' } },
      { id: 'dreamwave', name: 'Dreamwave', desc: 'Nostálgico y suave: tempo lento, colchones amplios y melodía.', bpm: 88, swing: 0, key: 2, mode: 'dorian', prog: [0, 3, 6, 4], progB: [3, 4, 0, 0], drums: { kick: 'x.......x.......', snare: BACK, hat: HATS8 }, bass: 'root4', arp: 'melody', pad: 'sustain', sound: { bass: 'bassSynthwave', arp: 'bells', pad: 'padGlass' } },
    ],
  },
  {
    id: 'metal', name: 'Metal',
    subgenres: [
      { id: 'metalcore', name: 'Metalcore', desc: 'Doble bombo, caja en contratiempo y breakdown en el patrón B.', bpm: 140, swing: 0, key: 2, mode: 'aeolian', prog: [0, 5, 2, 6], progB: [0, 0, 1, 0], drums: { kick: 'xxxxxxxxxxxxxxxx', snare: BACK, hat: HATS8, openhat: 'x...............' }, drumsB: { kick: 'x..x..x...x..x..', snare: '........x.......', hat: 'x...x...x...x...' }, bass: 'followKick', arp: 'tremolo', pad: 'sustain', sound: { bass: 'chug', arp: 'tremolo', pad: 'strings' } },
      { id: 'djent', name: 'Djent', desc: 'Chugs sincopados en frigio, caja a medio tiempo.', bpm: 120, swing: 0, key: 6, mode: 'phrygian', prog: [0, 0, 1, 0], progB: [0, 5, 1, 0], drums: { kick: 'x..x..x.x..x..x.', snare: '........x.......', hat: 'x...x...x...x...' }, bass: 'followKick', arp: 'melody', pad: 'sustain', sound: { bass: 'chug', arp: 'squareLead', pad: 'padDark' } },
      { id: 'blackgaze', name: 'Blackgaze', desc: 'Blast beats y trémolo: de la oscuridad a la luz.', bpm: 170, swing: 0, key: 7, mode: 'aeolian', prog: [0, 5, 2, 6], progB: [5, 2, 6, 3], drums: { kick: 'x.x.x.x.x.x.x.x.', snare: '.x.x.x.x.x.x.x.x', hat: HATS8 }, drumsB: { kick: FOUR, snare: BACK, hat: HATS8, openhat: 'x.......x.......' }, bass: 'root8', arp: 'tremolo', pad: 'sustain', sound: { bass: 'chug', arp: 'tremolo', pad: 'padWarm' } },
      { id: 'posthardcore', name: 'Post-hardcore', desc: 'Energía y melodía: ritmo recto con aperturas.', bpm: 160, swing: 0, key: 4, mode: 'ionian', prog: [0, 4, 5, 3], progB: [5, 3, 0, 4], drums: { kick: 'x.....x.x.......', snare: BACK, hat: HATS8, openhat: '..............x.' }, bass: 'root8', arp: 'melody', pad: 'sustain', sound: { bass: 'chug', arp: 'squareLead', pad: 'strings' } },
    ],
  },
  {
    id: 'hiphop', name: 'Hip hop',
    subgenres: [
      { id: 'boombap', name: 'Boom bap', desc: 'Swing de los 90, bombo pesado y caja seca.', bpm: 90, swing: 0.22, key: 2, mode: 'dorian', prog: [0, 3, 0, 4], progB: [3, 4, 0, 0], drums: { kick: 'x......x..x.....', snare: BACK, hat: HATS8 }, bass: 'root4', arp: 'stabs', pad: 'half', sound: { bass: 'subPluck', arp: 'keys', pad: 'strings' } },
      { id: 'trap', name: 'Trap', desc: '808 largos, charles en semicorcheas y caja a medio tiempo.', bpm: 140, swing: 0, key: 1, mode: 'aeolian', prog: [0, 5, 3, 4], progB: [5, 3, 0, 4], drums: { kick: 'x......x..x.....x.......x.x.....', clap: '........x...............x.......', snare: '........x...............x.......', hat: 'xxxxxxxxxxxxxXXXxxxxxxxxXxXxXxXx' }, bass: 'sub808', arp: 'melody', pad: 'sustain', sound: { bass: 'bass808', arp: 'bells', pad: 'padDark' } },
      { id: 'lofi', name: 'Lo-fi', desc: 'Relajado y con swing: acordes de piano eléctrico.', bpm: 78, swing: 0.3, key: 5, mode: 'dorian', prog: [1, 4, 0, 5], progB: [3, 2, 1, 4], drums: { kick: 'x.......xx......', snare: BACK, hat: HATS8 }, bass: 'root4', arp: 'none', pad: 'half', sound: { bass: 'subPluck', arp: 'keys', pad: 'keys' } },
    ],
  },
  {
    id: 'house', name: 'House',
    subgenres: [
      { id: 'deep', name: 'Deep house', desc: 'Cálido: bajo en contratiempo y acordes de órgano.', bpm: 122, swing: 0.08, key: 5, mode: 'dorian', prog: [0, 3, 0, 4], progB: [3, 4, 2, 0], drums: { kick: FOUR, clap: BACK, hat: OFF8, openhat: OFF8 }, bass: 'offbeat', arp: 'stabs', pad: 'half', sound: { bass: 'subPluck', arp: 'organ', pad: 'padWarm' } },
      { id: 'tech', name: 'Tech house', desc: 'Groove seco, bajo rodante y percusión marcada.', bpm: 126, swing: 0.05, key: 7, mode: 'mixolydian', prog: [0, 0, 0, 0], progB: [0, 6, 0, 6], drums: { kick: FOUR, clap: BACK, hat: HATS16, openhat: OFF8 }, bass: 'rolling', arp: 'stabs', pad: 'none', sound: { bass: 'acid', arp: 'pluck', pad: 'padWarm' } },
      { id: 'progressive', name: 'Progressive', desc: 'Épico y luminoso: arpegios largos y colchones abiertos.', bpm: 128, swing: 0, key: 1, mode: 'lydian', prog: [0, 4, 5, 3], progB: [3, 4, 5, 0], drums: { kick: FOUR, clap: BACK, hat: OFF8, openhat: '..............x.' }, bass: 'offbeat', arp: 'up16', pad: 'sustain', sound: { bass: 'subPluck', arp: 'supersaw', pad: 'padGlass' } },
    ],
  },
  {
    id: 'techno', name: 'Techno',
    subgenres: [
      { id: 'minimal', name: 'Minimal', desc: 'Pocos elementos que cambian despacio; ideal para automatizar el filtro.', bpm: 128, swing: 0, key: 9, mode: 'phrygian', prog: [0, 0, 0, 0], progB: [0, 1, 0, 1], drums: { kick: FOUR, hat: OFF8, clap: '............x...' }, bass: 'rolling', arp: 'random16', pad: 'none', sound: { bass: 'acid', arp: 'pluck', pad: 'padDark' } },
      { id: 'industrial', name: 'Industrial', desc: 'Duro y saturado: bombo distorsionado y ruido.', bpm: 135, swing: 0, key: 6, mode: 'locrian', prog: [0, 0, 1, 0], progB: [0, 4, 1, 0], drums: { kick: 'x...x...x...x..x', snare: BACK, clap: BACK, hat: HATS16, openhat: OFF8 }, bass: 'rolling', arp: 'random16', pad: 'sustain', sound: { bass: 'bassDark', arp: 'acid', pad: 'padDark' } },
      { id: 'melodic', name: 'Melodic techno', desc: 'Hipnótico y emocional: arpegios y colchones largos.', bpm: 124, swing: 0, key: 4, mode: 'aeolian', prog: [0, 5, 3, 6], progB: [5, 6, 0, 0], drums: { kick: FOUR, clap: BACK, hat: OFF8 }, bass: 'offbeat', arp: 'updown8', pad: 'sustain', sound: { bass: 'reese', arp: 'pluck', pad: 'padWarm' } },
    ],
  },
  {
    id: 'dnb', name: 'Drum & bass',
    subgenres: [
      { id: 'liquid', name: 'Liquid', desc: 'Rápido pero suave: acordes cálidos y bajo redondo.', bpm: 174, swing: 0, key: 2, mode: 'dorian', prog: [0, 3, 5, 4], progB: [3, 4, 0, 5], drums: { kick: 'x.........x.....', snare: BACK, hat: HATS8, openhat: '..............x.' }, bass: 'reese', arp: 'melody', pad: 'sustain', sound: { bass: 'subPluck', arp: 'keys', pad: 'padGlass' } },
      { id: 'neuro', name: 'Neurofunk', desc: 'Bajo reese con movimiento y percusión cortante.', bpm: 174, swing: 0, key: 5, mode: 'phrygian', prog: [0, 0, 1, 0], progB: [0, 5, 1, 0], drums: { kick: 'x.........x..x..', snare: BACK, hat: HATS16 }, bass: 'reese', arp: 'random16', pad: 'none', sound: { bass: 'reese', arp: 'acid', pad: 'padDark' } },
      { id: 'jungle', name: 'Jungle', desc: 'Breaks sincopados con fantasmas y bajo profundo.', bpm: 168, swing: 0.1, key: 7, mode: 'aeolian', prog: [0, 5, 0, 6], progB: [3, 4, 0, 0], drums: { kick: 'x.........x.....', snare: '....x..o.o..x..o', hat: HATS8, openhat: '......x.........' }, bass: 'reese', arp: 'none', pad: 'sustain', sound: { bass: 'bass808', arp: 'keys', pad: 'padWarm' } },
    ],
  },
  {
    id: 'pop', name: 'Pop',
    subgenres: [
      { id: 'synthpop', name: 'Synthpop', desc: 'Pegadizo: acordes brillantes y bajo en corcheas.', bpm: 118, swing: 0, key: 0, mode: 'ionian', prog: [0, 4, 5, 3], progB: [3, 4, 0, 0], drums: { kick: FOUR, snare: BACK, clap: BACK, hat: HATS8 }, bass: 'root8', arp: 'stabs', pad: 'sustain', sound: { bass: 'bassSynthwave', arp: 'pluck', pad: 'strings' } },
      { id: 'altpop', name: 'Alt-pop', desc: 'Medio tiempo, sub grave y melodía íntima.', bpm: 100, swing: 0.05, key: 7, mode: 'aeolian', prog: [5, 3, 0, 4], progB: [0, 4, 5, 3], drums: { kick: 'x.....x...x.....', snare: BACK, hat: HATS8 }, bass: 'sub808', arp: 'melody', pad: 'half', sound: { bass: 'bass808', arp: 'keys', pad: 'padWarm' } },
      { id: 'emorap', name: 'Emo-rap', desc: 'Trap melancólico con guitarra y 808.', bpm: 150, swing: 0, key: 11, mode: 'aeolian', prog: [0, 5, 2, 6], progB: [5, 2, 6, 0], drums: { kick: 'x.......x.x.....', snare: '........x.......', hat: 'x.x.x.x.x.xxx.x.' }, bass: 'sub808', arp: 'updown8', pad: 'none', sound: { bass: 'bass808', arp: 'tremolo', pad: 'padDark' } },
    ],
  },
  {
    id: 'ambient', name: 'Ambient y cine',
    subgenres: [
      { id: 'ambient', name: 'Ambient', desc: 'Sin prisa: colchones de cristal y campanas dispersas.', bpm: 70, swing: 0, key: 0, mode: 'lydian', prog: [0, 1, 0, 4], progB: [5, 3, 0, 1], drums: {}, bass: 'reese', arp: 'sparse', pad: 'sustain', sound: { bass: 'padDark', arp: 'bells', pad: 'padGlass' } },
      { id: 'darkambient', name: 'Dark ambient', desc: 'Oscuridad y textura: frigio, ruido y bajo grave.', bpm: 60, swing: 0, key: 1, mode: 'phrygian', prog: [0, 1, 0, 6], progB: [0, 5, 1, 0], drums: { kick: 'x...............' }, bass: 'reese', arp: 'sparse', pad: 'sustain', sound: { bass: 'reese', arp: 'bells', pad: 'padDark' } },
      { id: 'cinematic', name: 'Cinematográfico', desc: 'Épico: cuerdas, percusión grave y progresión que sube.', bpm: 90, swing: 0, key: 2, mode: 'aeolian', prog: [0, 5, 2, 6], progB: [3, 4, 5, 6], drums: { kick: 'x.....x.x.......', snare: '............x...', openhat: '..............x.' }, bass: 'root4', arp: 'updown8', pad: 'sustain', sound: { bass: 'bass808', arp: 'strings', pad: 'strings' } },
    ],
  },
  {
    id: 'latin', name: 'Latino',
    subgenres: [
      { id: 'reggaeton', name: 'Reggaetón', desc: 'Dembow clásico: bombo a negras y caja en 3-3-2.', bpm: 95, swing: 0, key: 5, mode: 'aeolian', prog: [0, 5, 2, 6], progB: [5, 6, 0, 0], drums: { kick: FOUR, snare: '...x..x....x..x.', hat: HATS8 }, bass: 'dembow', arp: 'stabs', pad: 'none', sound: { bass: 'bass808', arp: 'pluck', pad: 'padWarm' } },
      { id: 'romantico', name: 'Reggaetón romántico', desc: 'Dembow suave a 90 BPM, guitarra de nylon punteada, 808 cálido y coro que abre con palmas.', bpm: 90, swing: 0, key: 2, mode: 'aeolian', prog: [0, 5, 2, 6], progB: [5, 2, 6, 0],
        drums: { kick: 'x.......x.......', snare: '...x..x....x..x.', hat: 'o.o.o.o.o.o.o.o.' },
        drumsB: { kick: FOUR, snare: '...x..x....x..x.', clap: '...x..x....x..x.', hat: 'oxoxoxoxoxoxoxox', openhat: '..............x.' },
        introDrums: {}, bass: 'dembow', arp: 'guitar', arpB: 'strum', pad: 'sustain', voice: 'romantic',
        sound: { bass: 'bass808', arp: 'nylon', pad: 'padWarm' },
        mix: {
          voice: { mixer: { volume: 0.42, reverb: 0.32, delay: 0.18, low: -4, mid: 1.5, high: 3 }, fx: { filterType: 'highpass', filterFreq: 150, chorus: 0.3, comp: 0.5 } },
          arp: { mixer: { volume: 0.62, reverb: 0.22, delay: 0.08, pan: -0.12, mid: -1.5, duck: 0.12 } },
          pad: { mixer: { volume: 0.16, reverb: 0.5, pan: 0, duck: 0.3 }, fx: { filterType: 'lowpass', filterFreq: 2400 } },
          bass: { mixer: { volume: 0.72, reverb: 0, delay: 0, duck: 0.65 } },
          kick: { mixer: { volume: 0.85 } },
          snare: { mixer: { volume: 0.5, reverb: 0.15 } },
          clap: { mixer: { volume: 0.32, reverb: 0.25, pan: 0.05 } },
          hat: { mixer: { volume: 0.22, pan: 0.22 } },
          openhat: { mixer: { volume: 0.18, pan: -0.2 } },
        },
        master: { push: 5, compThreshold: -16, compRatio: 3, low: 1, high: 1.5, reverbSize: 2.2, reverbDecay: 3.5 } },
      { id: 'moombahton', name: 'Moombahton', desc: 'Dembow con energía de club y lead brillante.', bpm: 108, swing: 0, key: 9, mode: 'phrygianDominant', prog: [0, 1, 0, 6], progB: [5, 6, 0, 1], drums: { kick: FOUR, snare: '...x..x....x..x.', clap: BACK, hat: OFF8 }, bass: 'dembow', arp: 'random16', pad: 'none', sound: { bass: 'bassDark', arp: 'squareLead', pad: 'padWarm' } },
      { id: 'cumbia', name: 'Cumbia electrónica', desc: 'Guacharaca en charles y bajo que salta entre raíz y quinta.', bpm: 96, swing: 0.05, key: 7, mode: 'ionian', prog: [0, 4, 0, 4], progB: [3, 4, 0, 0], drums: { kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx' }, bass: 'cumbia', arp: 'stabs', pad: 'none', sound: { bass: 'subPluck', arp: 'organ', pad: 'padWarm' } },
    ],
  },
];

for (const genre of GENRES) genre.subgenres.push(...(MORE_VARIANTS[genre.id] ?? []));
GENRES.push(...NEW_FAMILIES);
GENRES.sort((a, b) => FAMILY_ORDER.indexOf(a.id) - FAMILY_ORDER.indexOf(b.id));

export function findGenre(genreId, subId) {
  const genre = GENRES.find((g) => g.id === genreId) ?? GENRES.find((g) => g.id === 'synthwave');
  const sub = genre.subgenres.find((s) => s.id === subId) ?? genre.subgenres[0];
  return { genre, sub };
}

// ---------- generator ----------

/** Seeded PRNG so a seed always gives the same variation. */
export const rng = rngFrom;

const VEL = { X: 1, x: 0.8, o: 0.45 };

export function drumStringToSteps(str, bars) {
  const steps = new Array(MAX_STEPS).fill(0);
  if (!str) return steps;
  const total = bars * STEPS_PER_BAR;
  for (let i = 0; i < total; i++) steps[i] = VEL[str[i % str.length]] ?? 0;
  return steps;
}

const bassBase = (key) => (key >= 4 ? 24 : 36); // root lands between E1 and D#2
const midBase = (key) => (key >= 5 ? 48 : 60);
const padBase = (key) => (key >= 7 ? 36 : 48);

function bassNotes(style, ctx) {
  const styled = stylePart(style, ctx, 'bass');
  if (styled) return styled;
  const { key, mode, prog, bars, random, kickSteps } = ctx;
  const notes = [];
  const add = (step, pitch, length = 1, velocity = 0.85) => notes.push({ step, pitch, length, velocity });
  for (let bar = 0; bar < bars; bar++) {
    const deg = prog[bar % prog.length];
    const root = degreePitch(key, mode, deg, bassBase(key));
    const fifth = degreePitch(key, mode, deg + 4, bassBase(key));
    const s = bar * STEPS_PER_BAR;
    switch (style) {
      case 'octave8': for (let i = 0; i < 16; i += 2) add(s + i, root + (i % 4 === 2 ? 12 : 0), 1, i % 4 === 0 ? 0.95 : 0.75); break;
      case 'root8': for (let i = 0; i < 16; i += 2) add(s + i, root, 1, i % 4 === 0 ? 0.95 : 0.75); break;
      case 'root4': for (let i = 0; i < 16; i += 4) add(s + i, i === 8 && random() < 0.5 ? fifth : root, 3, 0.9); break;
      case 'offbeat': for (let i = 2; i < 16; i += 4) add(s + i, root, 2, 0.9); break;
      case 'rolling': for (let i = 0; i < 16; i++) if (i % 4 !== 0) add(s + i, root + (random() < 0.15 ? 12 : 0), 1, i % 2 ? 0.7 : 0.9); break;
      case 'gallop': for (let i = 0; i < 16; i += 4) { add(s + i, root, 1, 1); add(s + i + 2, root, 1, 0.75); add(s + i + 3, root, 1, 0.75); } break;
      case 'sub808': add(s, root, 6, 1); add(s + 7, root, 3, 0.85); if (random() < 0.6) add(s + 10, fifth > root + 7 ? fifth - 12 : fifth, 6, 0.85); break;
      case 'reese': add(s, root, 16, 0.9); break;
      case 'dembow': add(s, root, 3, 1); add(s + 3, root, 2, 0.8); add(s + 6, root, 2, 0.85); add(s + 8, root, 3, 1); add(s + 11, root, 2, 0.8); add(s + 14, fifth - 12 >= 24 ? fifth - 12 : fifth, 2, 0.8); break;
      case 'cumbia': for (let i = 0; i < 16; i += 4) add(s + i, i % 8 === 0 ? root : fifth - 12 >= 24 ? fifth - 12 : fifth, 2, 0.9); break;
      case 'followKick':
        for (let i = 0; i < 16; i++) if (kickSteps[s + i] > 0) add(s + i, root, 1, kickSteps[s + i] >= 0.95 ? 1 : 0.85);
        break;
      default: break;
    }
  }
  return notes;
}

function arpNotes(style, ctx, role = 'arp') {
  const styled = stylePart(style, ctx, role);
  if (styled) return styled;
  const { key, mode, prog, bars, random } = ctx;
  const notes = [];
  const add = (step, pitch, length = 1, velocity = 0.75) => notes.push({ step, pitch, length, velocity });
  let last = degreePitch(key, mode, 0, midBase(key) + 12);
  for (let bar = 0; bar < bars; bar++) {
    const deg = prog[bar % prog.length];
    const chord = triad(key, mode, deg, midBase(key));
    const tones = [...chord, chord[0] + 12];
    const s = bar * STEPS_PER_BAR;
    switch (style) {
      case 'up16': for (let i = 0; i < 16; i++) add(s + i, [tones[0], tones[1], tones[2], tones[1]][i % 4], 1, i % 4 === 0 ? 0.9 : 0.65); break;
      case 'updown8': for (let i = 0; i < 16; i += 2) add(s + i, [tones[0], tones[1], tones[2], tones[3], tones[2], tones[1], tones[0], tones[1]][(i / 2) % 8], 2, 0.75); break;
      case 'random16': for (let i = 0; i < 16; i++) if (random() < 0.7) add(s + i, tones[Math.floor(random() * 4)] + (random() < 0.2 ? 12 : 0), 1, 0.55 + random() * 0.4); break;
      case 'stabs': for (const i of [2, 6, 10, 14]) chord.forEach((p) => add(s + i, p + 12, 1, i % 8 === 6 ? 0.85 : 0.7)); break;
      case 'tremolo': for (let i = 0; i < 16; i++) add(s + i, tones[i < 8 ? 2 : 3], 1, i % 4 === 0 ? 0.9 : 0.7); break;
      case 'sparse': if (random() < 0.8) add(s + Math.floor(random() * 4) * 4, tones[Math.floor(random() * 4)] + 12, 6, 0.6); break;
      // Fingerpicked guitar in the 3-3-2 dembow feel: bass note, then the chord climbing.
      case 'guitar': {
        const pickSteps = [0, 3, 6, 8, 11, 14];
        const pickTones = [chord[0] - 12, chord[1], chord[2], chord[0] + 12, chord[1] + 12, chord[2]];
        pickSteps.forEach((st, i) => add(s + st, pickTones[i], i === 0 ? 8 : 3, i === 0 ? 0.85 : 0.55 + random() * 0.15));
        break;
      }
      // Strummed chords on the dembow accents (chorus energy).
      case 'strum': for (const st of [0, 3, 6, 8, 11, 14]) [chord[0] - 12, ...chord, chord[0] + 12].forEach((pitch) => add(s + st, pitch, st === 6 || st === 14 ? 2 : 3, st % 8 === 0 ? 0.8 : 0.6)); break;
      case 'melody': {
        for (let i = 0; i < 16; i += 2) {
          if (random() < 0.3 && i !== 0) continue;
          const target = i === 0 ? tones[Math.floor(random() * 3)] + 12 : last + Math.round((random() - 0.5) * 6);
          const choices = [];
          for (let d = 0; d < 28; d++) { const c = degreePitch(key, mode, d, midBase(key)); if (c <= midBase(key) + 26) choices.push(c); }
          let best = choices[0];
          for (const c of choices) if (Math.abs(c - target) < Math.abs(best - target)) best = c;
          last = best;
          add(s + i, last, random() < 0.3 ? 4 : 2, 0.7 + random() * 0.25);
        }
        break;
      }
      default: break;
    }
  }
  return notes.filter((n) => n.step + n.length <= bars * STEPS_PER_BAR);
}

function padNotes(style, ctx) {
  const styled = style === 'half' ? null : stylePart(style, ctx, 'pad');
  if (styled) return styled;
  const { key, mode, prog, bars } = ctx;
  const notes = [];
  for (let bar = 0; bar < bars; bar++) {
    const chord = triad(key, mode, prog[bar % prog.length], padBase(key) + 12);
    const s = bar * STEPS_PER_BAR;
    const hit = (step, length, velocity = 0.7) => chord.forEach((pitch) => notes.push({ step, pitch, length, velocity }));
    if (style === 'sustain') hit(s, 16);
    else if (style === 'half') { hit(s, 8); hit(s + 8, 8, 0.6); }
    else if (style === 'stabs') { hit(s + 4, 2); hit(s + 12, 2); }
  }
  return notes;
}


/** Strong-to-weak order to fill a bar with sung syllables (downbeat, backbeat, off-beats…). */
const SLOT_ORDER = [0, 8, 4, 12, 2, 10, 6, 3, 11, 7, 1, 9, 5, 13]; // steps 14–15 stay free to breathe
const SLOT_ORDER_DEMBOW = [0, 6, 3, 8, 11, 12, 4, 10, 2, 7, 9, 1, 5, 13]; // 3-3-2 phrasing
const DEFAULT_SYL = ['na', 'na', 'la', 'oh', 'eh', 'na'];

/**
 * Sung melody: one note per syllable when `count` is given, otherwise a density by section style.
 * Phrases breathe at the end of every bar and resolve on chord tones.
 */
function vocalNotes(style, ctx) {
  const { key, mode, prog, bars, random } = ctx;
  if (style === 'none') return [];
  const n = MODES[mode].steps.length;
  const base = key > 7 ? 48 : 60; // keeps the tonic between G#3 and G4
  const lift = style === 'chorus' ? 2 : style === 'bridge' ? 1 : 0;
  const perBarDefault = { verse: 7, chorus: 5, bridge: 4, romantic: 6, hum: 2 }[style] ?? 6;
  const counts = new Array(bars).fill(perBarDefault);
  if (Number.isFinite(ctx.count) && ctx.count > 0) {
    const each = Math.floor(ctx.count / bars);
    counts.fill(Math.min(14, each));
    for (let b = 0; b < ctx.count - each * bars && b < bars; b++) counts[b] = Math.min(14, counts[b] + 1);
  }
  const notes = [];
  let deg = prog[0] + n + lift; // start on the first chord's root, an octave up in degree space
  for (let bar = 0; bar < bars; bar++) {
    const chordRoot = prog[bar % prog.length];
    const chordTones = [0, 2, 4].map((x) => (chordRoot + x) % n);
    const k = style === 'hum' && bar % 2 && !Number.isFinite(ctx.count) ? 0 : counts[bar];
    const slots = (ctx.groove === 'dembow' ? SLOT_ORDER_DEMBOW : SLOT_ORDER).slice(0, k).sort((a, b) => a - b);
    slots.forEach((slot, i) => {
      const next = i + 1 < slots.length ? slots[i + 1] : 15;
      const last = i === slots.length - 1;
      const strong = slot % 4 === 0;
      // Melodic walk: mostly steps, sometimes a leap, pulled toward chord tones on strong beats.
      deg += random() < 0.7 ? (random() < 0.5 ? -1 : 1) : (random() < 0.5 ? -2 : 2);
      if (strong || last) {
        let best = null;
        for (let d = deg - 2; d <= deg + 2; d++) {
          if (chordTones.includes(((d % n) + n) % n) && (best === null || Math.abs(d - deg) < Math.abs(best - deg))) best = d;
        }
        if (best !== null) deg = best;
      }
      deg = Math.max(n - 2 + lift, Math.min(2 * n + 2 + lift, deg));
      const prev = notes.slice(-2);
      if (prev.length === 2 && prev.every((x) => x.pitch === degreePitch(key, mode, deg - n, base))) deg += random() < 0.5 ? 1 : -1;
      const pitch = degreePitch(key, mode, deg - n, base);
      const length = Math.max(1, Math.min(last ? 16 - slot - 1 : next - slot, style === 'hum' ? 12 : 6));
      const syl = style === 'hum' ? 'uh' : DEFAULT_SYL[Math.floor(random() * DEFAULT_SYL.length)];
      notes.push({ step: bar * STEPS_PER_BAR + slot, pitch, length, velocity: strong ? 0.9 : 0.75, syl });
    });
  }
  return notes;
}

const BASIC_DRUMS = ['kick', 'snare', 'clap', 'hat', 'openhat'];
const EXTRA_DRUMS = ['rim', 'ride', 'crash', 'tom', 'perc', 'cowbell'];

/** The lead keeps its hook for the chorus and only hints at it elsewhere, so the voice has room. */
function leadFor(style, section) {
  if (section === 'coro' || section === 'drop') return style;
  if (section === 'intro') return style === 'hook' ? 'hook' : 'none';
  if (section === 'verso') return ['random16', 'tremolo', 'sparse'].includes(style) ? 'sparse' : 'none';
  return section === 'puente' ? 'sparse' : 'none';
}

const VOICE_STYLE = { intro: 'hum', outro: 'hum', coro: 'chorus', puente: 'bridge', precoro: 'verse', drop: 'none', breakdown: 'hum' };

function buildPattern(sub, { key, mode, prog, drums, seed, parts, previous, styles = {}, label = '', counts = {} }) {
  const bars = 4;
  const random = rng(seed);
  const pattern = previous ? JSON.parse(JSON.stringify(previous)) : emptyPattern(bars);
  pattern.bars = bars;
  pattern.label = label || pattern.label;
  sub = { ...sub, ...styles };
  if (parts.drums) {
    for (const id of [...BASIC_DRUMS, ...EXTRA_DRUMS]) {
      dropDetail(pattern, id);
      if (!drums[id] && EXTRA_DRUMS.includes(id)) { delete pattern.drums[id]; continue; }
      pattern.drums[id] = drumStringToSteps(drums[id], bars);
      // A single crash per bar would never stop ringing: it only marks the start of the pattern.
      if (id === 'crash' && /^x\.+$/.test(drums[id] ?? '')) pattern.drums.crash.fill(0, 1);
    }
    // A touch of variation: ghost hats and a fill on the last bar.
    if (drums.hat && random() < 0.6) pattern.drums.hat[bars * 16 - 1] = pattern.drums.hat[bars * 16 - 1] || 0.45;
    if (drums.snare && random() < 0.5) [bars * 16 - 3, bars * 16 - 2].forEach((i) => { pattern.drums.snare[i] = pattern.drums.snare[i] || 0.55; });
  }
  // Romantic/pop arrangements stop the drums for the last beat of the verse: the chorus lands harder.
  if (parts.drums && sub.voice === 'romantic' && sectionKey(pattern.label) === 'verso') {
    for (const id of Object.keys(pattern.drums)) for (let i = bars * 16 - 4; i < bars * 16; i++) pattern.drums[id][i] = 0;
  }
  const ctx = { key, mode, prog, bars, random, kickSteps: pattern.drums.kick ?? [] };
  if (parts.bass) pattern.notes.bass = bassNotes(sub.bass, ctx);
  if (parts.arp) pattern.notes.arp = arpNotes(sub.arp, ctx);
  if (parts.arp && sub.lead) pattern.notes.lead = arpNotes(leadFor(sub.lead, sectionKey(pattern.label)), ctx, 'lead');
  else if (parts.arp) delete pattern.notes.lead;
  if (parts.pad) pattern.notes.pad = padNotes(sub.pad, ctx);
  if (parts.voice) {
    const section = sectionKey(pattern.label);
    const style = VOICE_STYLE[section] ?? (sub.voice === 'romantic' ? 'romantic' : 'verse');
    pattern.notes.voice = vocalNotes(style, { ...ctx, random: rng(seed * 7 + 3), count: counts[section], groove: sub.bass === 'dembow' ? 'dembow' : 'straight' });
  }
  return pattern;
}

/** Names the generator gives by itself; it may replace them, never a name typed by hand. */
const AUTO_NAMES = new Set([
  ...Object.values(SYNTH_PRESETS).map((x) => x.name),
  ...GENRES.flatMap((g) => g.subgenres).flatMap((x) => Object.values(x.names ?? {}).map(([name]) => name)),
]);

/**
 * Generate patterns A (verse) and B (chorus or breakdown) plus a song order from a subgenre.
 * Returns a new project; other patterns, audio clips and automation lanes are kept.
 */
export function generateFromGenre(project, { genreId, subId, key, mode, seed = 1, parts = { drums: true, bass: true, arp: true, pad: true, voice: true }, applySound = true, fullSong = true, lyrics, bpm }) {
  const { genre, sub } = findGenre(genreId, subId);
  const p = cloneProject(project);
  BASIC_DRUMS.forEach((id) => ensureTrack(p, id));
  const own = { ...sub.drums, ...sub.drumsB };
  for (const id of EXTRA_DRUMS) if (own[id] && !p.tracks.some((t) => t.id === id)) p.tracks.splice(p.tracks.findIndex((t) => t.type !== 'drum'), 0, makeTrack({ id, kind: id }));
  ['bass', 'arp', 'pad', 'voice'].forEach((id) => ensureTrack(p, id));
  if (sub.lead && sub.lead !== 'none' && !p.tracks.some((t) => t.id === 'lead')) p.tracks.splice(p.tracks.findIndex((t) => t.id === 'arp') + 1, 0, makeTrack({ id: 'lead', kind: 'lead' }));
  p.genre = genre.id;
  p.subgenre = sub.id;
  p.key = key ?? sub.key;
  p.mode = mode ?? sub.mode;
  if (applySound) {
    p.bpm = sub.bpm;
    p.swing = sub.swing;
    for (const [trackId, presetId] of Object.entries(sub.sound)) {
      const t = ensureTrack(p, trackId);
      setTrackPreset(t, presetId);
      // The arpeggio and lead tracks take the name of what they play (a guitar, a piano…), unless renamed manually.
      if (trackId === 'arp' || trackId === 'lead') if (t.name === KINDS[t.kind].name || AUTO_NAMES.has(t.name)) t.name = SYNTH_PRESETS[presetId].name;
    }
    const kit = sub.kit ?? DRUM_MODEL_BY_GENRE[genre.id] ?? 'acoustic';
    for (const t of p.tracks) {
      if (t.type === 'drum') { t.drumParams.model = kit; t.drumParams.tune = sub.tune?.[t.id] ?? 0; }
      if (AUTO_NAMES.has(t.name) && !sub.sound[t.id]) { t.name = KINDS[t.kind].name; t.icon = null; }
      if (sub.names?.[t.id]) [t.name, t.icon] = sub.names[t.id];
      if (VARIANT_LEVELS[sub.id]?.[t.id]) t.mixer.volume = VARIANT_LEVELS[sub.id][t.id];
    }
    ensureTrack(p, 'kick').drumParams.drive = sub.kickDrive ?? (genre.id === 'metal' || sub.id === 'industrial' ? 0.4 : 0);
    Object.assign(p.master, sub.master ?? {});
    for (const [trackId, cfg] of Object.entries(sub.mix ?? {})) {
      const t = ensureTrack(p, trackId);
      Object.assign(t.mixer, cfg.mixer ?? {});
      Object.assign(t.fx, cfg.fx ?? {});
    }
  }
  const drumsB = { ...sub.drums, ...(sub.drumsB ?? {}) };
  if (!sub.drumsB && sub.drums.hat) drumsB.openhat = sub.drums.openhat ?? '..............x.';
  if (typeof lyrics === 'string') p.lyricBook = bookFromText(lyrics.slice(0, 6000));
  const counts = lyricCounts(lyricText(p));
  const common = { key: p.key, mode: p.mode, parts, counts };
  p.patterns.A = buildPattern(sub, { ...common, prog: sub.prog, drums: sub.drums, seed, previous: p.patterns.A, label: 'Verso' });
  p.patterns.B = buildPattern(sub, { ...common, prog: sub.progB ?? sub.prog, drums: drumsB, seed: seed + 101, previous: p.patterns.B, label: 'Coro', styles: sub.arpB ? { arp: sub.arpB } : {} });
  if (fullSong) {
    const bridgeProg = [...(sub.progB ?? sub.prog)].reverse();
    p.patterns.C = buildPattern(sub, { ...common, prog: sub.prog, seed: seed + 202, previous: p.patterns.C, label: 'Intro', drums: sub.introDrums ?? { kick: sub.drums.kick ? 'x...............' : undefined, hat: sub.drums.hat ? OFF8 : undefined, perc: sub.drums.perc }, styles: sub.introDrums ? { bass: 'none', pad: 'sustain' } : { bass: 'reese', arp: sub.arp === 'none' ? 'none' : 'sparse', pad: 'sustain' } });
    p.patterns.D = buildPattern(sub, { ...common, prog: bridgeProg, seed: seed + 303, previous: p.patterns.D, label: 'Puente', drums: { kick: sub.drums.kick ? 'x.......x.......' : undefined, rim: sub.drums.rim, snare: sub.drums.snare ? '............x...' : undefined, hat: sub.drums.hat ? HATS8 : undefined }, styles: { bass: 'root4', arp: sub.arp === 'none' ? 'none' : 'updown8', pad: 'half' } });
    p.patterns.E = buildPattern(sub, { ...common, prog: sub.prog, seed: seed + 404, previous: p.patterns.E, label: 'Outro', drums: { kick: sub.drums.kick ? 'x...............' : undefined }, styles: { bass: 'reese', arp: 'sparse', pad: 'sustain' } });
  }
  layoutSong(p, fullSong ? ['C', 'A', 'B', 'A', 'B', 'D', 'B', 'E'] : ['A', 'A', 'B', 'B', 'A', 'B']);
  if (Number.isFinite(bpm)) p.bpm = Math.round(Math.min(220, Math.max(40, bpm)));
  if (parts.voice && lyricText(p)) assignLyrics(p);
  p.currentPattern = 'A';
  p.name = `${genre.name} · ${sub.name}`;
  return normalizeProject(p);
}

/** First-run demo: a full synthwave song (intro, verse, chorus, bridge, outro). */
export function createDemoProject() {
  const p = generateFromGenre(createEmptyProject(), { genreId: 'synthwave', subId: 'outrun', seed: 7 });
  p.name = 'Demo synthwave · Outrun';
  p.playMode = 'song';
  return p;
}
