// Project model v3: free tracks, patterns A–Z, a timeline of clips, sections, notes and a lyric book.
// Everything here is plain data (JSON-safe); recorded audio lives in IndexedDB (see store.js).
import { normalizeExpression } from './notedetail.js';
import { clamp, uid } from './util.js';
import { normalizeCover } from './cover/recipe.js';
import { MODE_IDS } from './theory.js';
import { KINDS } from './tracks.js';
import { normalizeChords } from './chords.js';
import { normalizeCurves } from './curves.js';
import { ENGINE_ENUMS, ENGINE_SPEC, engineDefaults } from './engines.js';
import { GRAIN_SPEC, LAYER_ENGINES, normalizeHz } from './horizonte.js';
import { normalizeCraft } from './craft.js';
import { macroOf, macroValue, MACRO_PARAMS, offered } from './macros.js';
import { normalizeFm } from './operador.js';
import { normalizeDetail } from './stepdetail.js';
import { normalizeFx, normalizeRouting } from './groups.js';
import { normalizeReference } from './reference.js';
import { normalizeFrozen } from './frozen.js';
import { normalizeComp } from './takes.js';
import { normalizeMods } from './modulators.js';
import { normalizePocket } from './pocket.js';
import { normalizeSession } from './session.js';
import { normalizeFix } from './tune.js';
import { normalizeWarp } from './warp.js';
import { normalizeTuning } from './tuning.js';
import { normalizeEffects, normalizeRef } from './vst/model.js';

export const PROJECT_VERSION = 3;
export const STEPS_PER_BAR = 16;
export const MAX_BARS = 8;
export const MAX_STEPS = STEPS_PER_BAR * MAX_BARS;
export const PATTERN_IDS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
/** Longest song: 400 bars, about 13 minutes at 120 BPM. */
export const MAX_SONG_STEPS = 400 * STEPS_PER_BAR;
/** Finest note position: 1/24 of a step, enough for 1/32 notes and triplets. */
export const TICKS = 24;
export const ROLLS = [1, 2, 3, 4, 6];
export const WAVES = ['sine', 'triangle', 'sawtooth', 'square'];
export const FILTER_TYPES = ['lowpass', 'highpass', 'bandpass', 'notch'];
export const LFO_WAVES = ['sine', 'triangle', 'square', 'sawtooth'];
export const LFO_TARGETS = ['cutoff', 'pitch', 'amp', 'pan'];
export const DELAY_BEATS = [0.25, 0.5, 0.75, 1];

/** Tracks of a brand-new project and of the genre generator (ids are stable since 0.1.0). */
export const TRACK_DEFS = [
  { id: 'kick', kind: 'kick' },
  { id: 'snare', kind: 'snare' },
  { id: 'clap', kind: 'clap' },
  { id: 'hat', kind: 'hat' },
  { id: 'openhat', kind: 'openhat' },
  { id: 'bass', kind: 'bass' },
  { id: 'arp', kind: 'arp' },
  { id: 'pad', kind: 'pad' },
  { id: 'voice', kind: 'voice' },
  { id: 'vox', kind: 'mic' },
];
const LEGACY_KINDS = { ...Object.fromEntries(TRACK_DEFS.map((d) => [d.id, d.kind])), audio1: 'audio', audio2: 'audio' };
export const MAX_TRACKS = 48;

export const drumTracks = (p) => p.tracks.filter((t) => t.type === 'drum');
export const synthTracks = (p) => p.tracks.filter((t) => t.type === 'synth');
export const audioTracks = (p) => p.tracks.filter((t) => t.type === 'audio');

// [min, max, default]
export const SYNTH_SPEC = {
  level: [0, 24, 1], // output gain; presets use it to sound equally loud
  octave: [-2, 2, 0],
  detune: [0, 50, 8],
  osc2Semi: [-24, 24, 0],
  osc2Fine: [-50, 50, 7],
  oscMix: [0, 1, 0.5],
  sub: [0, 1, 0],
  noise: [0, 1, 0],
  width: [0, 1, 0.4],
  cutoff: [80, 14000, 1800],
  resonance: [0.1, 18, 1],
  envAmount: [0, 1, 0.4],
  filterDecay: [0.02, 2, 0.25],
  drive: [0, 1, 0],
  attack: [0.003, 2, 0.005],
  decay: [0.02, 2, 0.25],
  sustain: [0, 1, 0.6],
  release: [0.02, 4, 0.25],
  velSens: [0, 1, 0.6],
  lfoRate: [0.05, 20, 4],
  lfoDepth: [0, 1, 0],
};
export const SYNTH_ENUMS = { wave: WAVES, wave2: WAVES, filterType: FILTER_TYPES, lfoWave: LFO_WAVES, lfoTarget: LFO_TARGETS };
const SYNTH_ENUM_DEFAULTS = { wave: 'sawtooth', wave2: 'sawtooth', filterType: 'lowpass', lfoWave: 'sine', lfoTarget: 'cutoff' };
/** Sound engines of the synth tracks: subtractive oscillators or a plucked string (Karplus-Strong), palm-muted electric guitar or an imported sample. */
export const SYNTH_ENGINES = ['subtractive', 'pluck', 'guitar', 'sampler', 'vst', ...Object.keys(ENGINE_SPEC)];

/** Singing-voice engine (formant synthesis) used by the «voice» track. */
export const VOWELS = ['a', 'e', 'i', 'o', 'u'];
export const VOICE_SPEC = {
  formant: [0.7, 1.5, 1], // vocal tract size: < 1 deeper and darker, > 1 brighter and higher
  vibRate: [0.5, 9, 5.5],
  vibDepth: [0, 120, 18], // cents
  vibDelay: [0, 1.5, 0.35], // seconds before vibrato starts
  glide: [0, 400, 40], // ms portamento between consecutive notes
  breath: [0, 1, 0.15],
  drift: [0, 40, 3], // cents of random pitch drift per note (human intonation)
  brightness: [0, 1, 0.5],
  consonants: [0, 1, 0.6],
};
const VOICE_SYNTH = { octave: 0, attack: 0.04, decay: 0.3, sustain: 0.85, release: 0.18, velSens: 0.5 };

/** Microphones of a recorded kit: close, over the kit and in the room. */
export const MIC_SPEC = { cerca: [0, 1.5, 1], aire: [0, 1.5, 0.75], sala: [0, 1.5, 0.35] };
/** Written only when they are used, so that songs without them stay exactly as they were:
 * the room the app works out for kits recorded without one, and how far to the side each microphone stands. */
export const MIC_MORE_SPEC = { simulada: [0, 1.5, 0], cercaLado: [-1, 1, 0], aireLado: [-1, 1, 0], salaLado: [-1, 1, 0] };
/** Also written only when they are used: hits that never repeat (vivo), layers of the app's own (ataque, fondo),
 * microphones that hear their neighbours (sangrado), the room squeezed by a compressor (aplaste) and closed early (corte). */
export const DRUM_MORE_SPEC = { vivo: [0, 1, 0], ataque: [0, 1, 0], fondo: [0, 1, 0], sangrado: [0, 1, 0], aplaste: [0, 1.5, 0], corte: [0, 1, 0] };
export const DRUM_SPEC = {
  tune: [-12, 12, 0],
  decay: [0.3, 2.5, 1],
  tone: [0, 1, 0.5],
  drive: [0, 1, 0],
  humanTime: [0, 25, 0],
  humanVel: [0, 0.6, 0],
};
/** Character of the synthesized drum voices. */
export const DRUM_MODELS = ['analog', 'acoustic', 'metal', 'trap', 'retro80', 'rock', 'urbano', 'lofi', 'club'];

export const MIXER_SPEC = {
  volume: [0, 1.2, 0.8],
  pan: [-1, 1, 0],
  reverb: [0, 1, 0],
  delay: [0, 1, 0],
  low: [-12, 12, 0],
  mid: [-12, 12, 0],
  high: [-12, 12, 0],
  duck: [0, 1, 0], // sidechain: how much this track dips under each kick, or under `duckFrom`
};

/** Drawn equalizer. The defaults are the fixed frequencies older songs were mixed with. */
const EQ_SPEC = {
  lowCut: [20, 1000, 20], // at the end of the range the cut is off
  lowFreq: [30, 600, 120],
  bell: [-12, 12, 0],
  bellFreq: [40, 16000, 400],
  bellQ: [0.2, 12, 1],
  midFreq: [40, 16000, 1200],
  midQ: [0.2, 12, 0.8],
  highFreq: [1000, 16000, 6000],
  highCut: [1000, 20000, 20000],
};

export const MASTER_SPEC = {
  volume: [0, 1.2, 0.85],
  delayFeedback: [0, 0.85, 0.35],
  delayTone: [500, 12000, 3800],
  reverbSize: [0.4, 6, 2.6],
  reverbDecay: [1, 8, 3],
  low: [-12, 12, 0],
  mid: [-12, 12, 0],
  high: [-12, 12, 0],
  compThreshold: [-40, 0, -12],
  compRatio: [1, 20, 4],
  countIn: [0, 2, 1],
  push: [0, 12, 0], // dB into the compressor and limiter: perceived loudness
  ...EQ_SPEC,
  midFreq: [40, 16000, 1000],
  highFreq: [1000, 16000, 7000],
  compAttack: [0.0005, 0.2, 0.004],
  compRelease: [0.02, 1, 0.2],
  compKnee: [0, 40, 8],
  compMakeup: [0, 24, 0],
};

export const CLIP_SPEC = {
  gain: [0, 2, 1],
  nudgeMs: [-300, 300, 0],
  trimMs: [0, 3600000, 0],
  fadeInMs: [0, 2000, 5],
  fadeOutMs: [0, 2000, 20],
  pitch: [-12, 12, 0],
  fine: [-100, 100, 0], // cents
};

/** Insert effects every track carries: filter → drive → amp and cabinet → bitcrusher → chorus → compressor. */
export const FX_FILTERS = ['off', 'lowpass', 'highpass', 'bandpass'];
export const FX_SPEC = {
  filterFreq: [40, 18000, 18000],
  filterQ: [0.1, 18, 0.7],
  drive: [0, 1, 0],
  amp: [0, 1, 0], // high-gain amplifier plus speaker cabinet
  crush: [0, 1, 0],
  chorus: [0, 1, 0],
  chorusRate: [0.05, 8, 0.8],
  comp: [0, 1, 0], // single-knob compressor; compMode 'full' uses the fields below instead
  compThreshold: [-60, 0, -18],
  compRatio: [1, 20, 3],
  compAttack: [0.0005, 0.2, 0.01],
  compRelease: [0.02, 1, 0.15],
  compKnee: [0, 40, 8],
  compMakeup: [0, 24, 0],
  ...EQ_SPEC,
};

export function defaultFx() {
  return { filterType: 'off', compMode: 'quick', compEdited: false, ...defaultsOf(FX_SPEC) };
}

export const SECTION_LABELS = ['Intro', 'Verso', 'Precoro', 'Coro', 'Puente', 'Drop', 'Breakdown', 'Outro'];

const MIXER_DEFAULTS = {
  arp: { delay: 0.3, reverb: 0.2, pan: 0.15 },
  lead: { delay: 0.25, reverb: 0.2 },
  pad: { reverb: 0.5, pan: -0.1 },
  strings: { reverb: 0.4 },
  bells: { reverb: 0.4, delay: 0.2 },
  keys: { reverb: 0.2 },
  acoustic: { reverb: 0.2 },
  voice: { reverb: 0.35, delay: 0.15 },
  mic: { reverb: 0.25 },
};

/** Parameters that automation lanes can drive. */
export const AUTO_DEFS = {
  volume: { label: 'Volumen', min: 0, max: 1.2 },
  pan: { label: 'Paneo', min: -1, max: 1 },
  reverb: { label: 'Envío reverb', min: 0, max: 1 },
  delay: { label: 'Envío delay', min: 0, max: 1 },
  cutoff: { label: 'Corte del filtro', min: 80, max: 14000, log: true },
  resonance: { label: 'Resonancia', min: 0.1, max: 18 },
  envAmount: { label: 'Envolvente del filtro', min: 0, max: 1 },
  oscMix: { label: 'Mezcla de osciladores', min: 0, max: 1 },
  lfoDepth: { label: 'Profundidad del LFO', min: 0, max: 1 },
  drive: { label: 'Saturación', min: 0, max: 1 },
  delayFeedback: { label: 'Realimentación del delay', min: 0, max: 0.85 },
  fxFreq: { label: 'Filtro de inserto', min: 40, max: 18000, log: true },
  formant: { label: 'Carácter de la voz', min: 0.7, max: 1.5 },
  vibDepth: { label: 'Vibrato', min: 0, max: 120 },
  breath: { label: 'Aliento', min: 0, max: 1 },
  // The four big controls of the instrument; `autoName` tells which ones they are on each track.
  m1: { label: 'Mando 1', min: 0, max: 1 },
  m2: { label: 'Mando 2', min: 0, max: 1 },
  m3: { label: 'Mando 3', min: 0, max: 1 },
  m4: { label: 'Mando 4', min: 0, max: 1 },
  // The same on every instrument: what they move is in macros.js.
  ...Object.fromEntries(['Calor', 'Conjunto', 'Eco', 'Espacio', 'Rueda', 'Presión', 'Vida'].map((label, i) => [`m${i + 5}`, { label, min: 0, max: 1 }])),
};
export const MIXER_AUTO = ['volume', 'pan', 'reverb', 'delay', 'fxFreq'];
const SYNTH_AUTO = ['cutoff', 'resonance', 'envAmount', 'oscMix', 'lfoDepth', 'drive'];
const VOICE_AUTO = ['formant', 'vibDepth', 'breath'];
const autoParamsOf = (t) => (t.synth?.engine === 'vst' ? [] : [...MACRO_PARAMS.filter((m) => macroOf(t, m)), ...(t.synth?.engine === 'vocal' ? VOICE_AUTO : SYNTH_AUTO)]);
const MASTER_AUTO = ['volume', 'delayFeedback'];

// ---------- helpers ----------

export function pick(spec, src = {}, defaults = {}) {
  const out = {};
  for (const [key, [min, max, def]] of Object.entries(spec)) {
    out[key] = clamp(src?.[key], min, max, defaults[key] ?? def);
  }
  return out;
}

function defaultsOf(spec) {
  return Object.fromEntries(Object.entries(spec).map(([k, v]) => [k, v[2]]));
}

export function defaultSynth(extra = {}) {
  return { ...SYNTH_ENUM_DEFAULTS, ...defaultsOf(SYNTH_SPEC), ...extra };
}

export function defaultVoiceSynth() {
  return { ...defaultSynth(VOICE_SYNTH), engine: 'vocal', vowel: 'a', ...defaultsOf(VOICE_SPEC) };
}

export function defaultDrumParams() {
  return { ...defaultsOf(DRUM_SPEC), model: 'acoustic', sample: null };
}

/** New track of a kind. `color` and `icon` stay null while they follow the instrument. */
export function makeTrack({ id = uid('t'), kind = 'keys', name, ...rest } = {}) {
  const def = KINDS[kind] ?? KINDS.keys;
  const mixer = { ...defaultsOf(MIXER_SPEC), volume: def.volume, ...MIXER_DEFAULTS[kind], ...rest.mixer, duckFrom: null, mute: false, solo: false };
  const t = { id, name: name ?? def.name, type: def.type, kind: KINDS[kind] ? kind : 'keys', color: null, icon: null, preset: rest.preset ?? null, group: null, mixer, fx: { ...defaultFx(), ...rest.fx } };
  if (def.type === 'drum') t.drumParams = { ...defaultDrumParams(), ...rest.drumParams };
  if (def.type === 'synth') t.synth = { ...(kind === 'voice' ? defaultVoiceSynth() : defaultSynth()), ...rest.synth };
  return t;
}

/** Find a track by id, creating it from the default list when the project does not have it. */
export function ensureTrack(p, id) {
  let t = trackOf(p, id);
  if (!t) {
    t = makeTrack({ id, kind: LEGACY_KINDS[id] ?? 'keys' });
    p.tracks.push(t);
  }
  return t;
}

export function emptyPattern(bars = 4, label = '') {
  return { label, bars, drums: {}, rolls: {}, notes: {}, automation: [] };
}

const NO_STEPS = Object.freeze(new Array(MAX_STEPS).fill(0));
const NO_NOTES = Object.freeze([]);
/** Read-only views: a track without content has no entry in the pattern. */
export const stepsOf = (pattern, id) => pattern.drums[id] ?? NO_STEPS;
export const notesOf = (pattern, id) => pattern.notes[id] ?? NO_NOTES;
/** Editable views: create the entry on demand. */
export const editSteps = (pattern, id) => (pattern.drums[id] ??= new Array(MAX_STEPS).fill(0));
export const editNotes = (pattern, id) => (pattern.notes[id] ??= []);

/** Does this track play anything in the pattern? */
export function hasContent(pattern, id) {
  if (!pattern) return false;
  const total = patternSteps(pattern);
  return (pattern.drums[id]?.some((v, i) => v > 0 && i < total) ?? false) || (pattern.notes[id]?.some((n) => n.step < total) ?? false);
}

export function createEmptyProject() {
  return {
    version: PROJECT_VERSION,
    id: uid('song'),
    name: 'Canción sin título',
    bpm: 110,
    swing: 0,
    key: 9,
    mode: 'aeolian',
    genre: 'synthwave',
    subgenre: 'outrun',
    playMode: 'pattern',
    currentPattern: 'A',
    tracks: TRACK_DEFS.map(makeTrack),
    groups: [],
    reference: null,
    patterns: { A: emptyPattern() },
    clips: [],
    sections: [],
    notes: [],
    loop: { on: false, start: 0, end: 64 },
    chords: [],
    curves: [],
    pool: [],
    lyricBook: [],
    done: { mix: false, listen: false, export: false },
    master: { ...defaultsOf(MASTER_SPEC), delayBeats: 0.75, limiter: true, metronome: false },
  };
}

export function cloneProject(p) {
  return JSON.parse(JSON.stringify(p));
}

export function trackOf(p, id) {
  return p.tracks.find((t) => t.id === id);
}

export function patternOf(p, id = p.currentPattern) {
  return p.patterns[id] ?? p.patterns[Object.keys(p.patterns)[0]];
}

export function patternSteps(pattern) {
  return pattern.bars * STEPS_PER_BAR;
}

// ---------- automation targets ----------

/** Name of an automated parameter on its track: the big controls are called as on the instrument. */
export function autoName(p, targetId) {
  const { owner, param, def } = parseTarget(targetId);
  const macro = macroOf(trackOf(p, owner), param);
  if (!macro) return def.label;
  const taken = [...SYNTH_AUTO, ...MIXER_AUTO].some((x) => AUTO_DEFS[x].label === macro[0]);
  return taken ? `${macro[0]} (mando grande)` : macro[0];
}

export function automationTargets(p) {
  const list = MASTER_AUTO.map((param) => ({ id: `master.${param}`, label: `Máster · ${AUTO_DEFS[param].label}` }));
  for (const t of p.tracks) {
    const params = t.type === 'synth' ? [...autoParamsOf(t).filter((x) => !macroOf(t, x) || offered(t, macroOf(t, x))), ...MIXER_AUTO] : MIXER_AUTO;
    for (const param of params) list.push({ id: `${t.id}.${param}`, label: `${t.name} · ${autoName(p, `${t.id}.${param}`)}` });
  }
  return list;
}

export function parseTarget(id) {
  const [owner, param] = String(id).split('.');
  return { owner, param, def: AUTO_DEFS[param] };
}

/** A lane target is valid when its track exists and has that parameter. */
export function isValidTarget(id, tracks) {
  const { owner, param } = parseTarget(id);
  if (owner === 'master') return MASTER_AUTO.includes(param);
  const t = tracks.find((x) => x.id === owner);
  if (!t) return false;
  return MIXER_AUTO.includes(param) || (t.type === 'synth' && autoParamsOf(t).includes(param));
}

/** Normalized 0..1 → parameter value. */
export function denorm(param, n) {
  const d = AUTO_DEFS[param];
  const x = clamp(n, 0, 1, 0);
  return d.log ? d.min * (d.max / d.min) ** x : d.min + (d.max - d.min) * x;
}

/** Parameter value → normalized 0..1. */
export function norm(param, v) {
  const d = AUTO_DEFS[param];
  const x = clamp(v, d.min, d.max, d.min);
  return d.log ? Math.log(x / d.min) / Math.log(d.max / d.min) : (x - d.min) / (d.max - d.min);
}

/** The value a target has when no lane drives it. */
export function baseValue(p, targetId) {
  const { owner, param } = parseTarget(targetId);
  if (owner === 'master') return p.master[param];
  const t = trackOf(p, owner);
  if (param === 'fxFreq') return t.fx.filterFreq;
  const macro = macroOf(t, param);
  if (macro) return macroValue(t, macro);
  return MIXER_AUTO.includes(param) ? t.mixer[param] : t.synth[param];
}

export const isMixerParam = (param) => MIXER_AUTO.includes(param);
export const isSynthAutoParam = (param) => SYNTH_AUTO.includes(param) || VOICE_AUTO.includes(param);

// ---------- validation ----------

const text = (v, max, fallback = '') => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback);
/** Id of a recorded instrument, articulation or drum piece. */
const libId = (v) => typeof v === 'string' && /^[\w:-]{1,64}$/.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v);
const idText = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) && !['__proto__', 'constructor', 'prototype', 'master'].includes(v);
const int = (v, min, max, fallback) => Math.round(clamp(v, min, max, fallback));
const tick = (v) => Math.round(v * TICKS) / TICKS;

function normalizeNotes(list) {
  return (Array.isArray(list) ? list : [])
    .filter((n) => n && Number.isFinite(n.step) && Number.isFinite(n.pitch))
    .map((n) => {
      const step = tick(clamp(n.step, 0, MAX_STEPS - 1));
      const x = normalizeExpression(n.x);
      return {
        step,
        pitch: int(n.pitch, 12, 108),
        length: tick(clamp(n.length, 1 / 4, MAX_STEPS - step, 1)),
        velocity: clamp(n.velocity, 0.05, 1, 0.8),
        ...(typeof n.syl === 'string' && n.syl.trim() ? { syl: n.syl.trim().slice(0, 12) } : {}),
        ...(x ? { x } : {}),
      };
    })
    .slice(0, 4096);
}

function normalizeSteps(list) {
  const steps = new Array(MAX_STEPS).fill(0);
  if (Array.isArray(list)) list.slice(0, MAX_STEPS).forEach((v, i) => { steps[i] = clamp(v, 0, 1, 0); });
  return steps;
}

export function normalizePattern(raw, tracks) {
  const p = emptyPattern(int(raw?.bars, 1, MAX_BARS, 4), text(raw?.label, 24));
  for (const t of tracks) {
    if (t.type === 'drum' && Array.isArray(raw?.drums?.[t.id])) {
      const steps = normalizeSteps(raw.drums[t.id]);
      if (steps.some((v) => v > 0)) p.drums[t.id] = steps;
      const rolls = {};
      for (const [k, v] of Object.entries(raw?.rolls?.[t.id] ?? {})) if (steps[k] > 0 && ROLLS.includes(v) && v > 1) rolls[k] = v;
      if (Object.keys(rolls).length) p.rolls[t.id] = rolls;
      const detail = normalizeDetail(raw?.detail?.[t.id], steps);
      if (detail) (p.detail ??= {})[t.id] = detail;
    }
    if (t.type === 'synth') {
      const notes = normalizeNotes(raw?.notes?.[t.id]);
      if (notes.length) p.notes[t.id] = notes;
    }
  }
  const seen = new Set();
  for (const lane of Array.isArray(raw?.automation) ? raw.automation : []) {
    if (!lane || !isValidTarget(lane.target, tracks) || seen.has(lane.target)) continue;
    seen.add(lane.target);
    const values = new Array(MAX_STEPS).fill(0.5);
    if (Array.isArray(lane.values)) {
      lane.values.slice(0, MAX_STEPS).forEach((v, i) => { values[i] = clamp(v, 0, 1, 0.5); });
      // Patterns used to stop at 64 steps: hold the last drawn value instead of jumping to the middle.
      if (lane.values.length) values.fill(values[Math.min(lane.values.length, MAX_STEPS) - 1], Math.min(lane.values.length, MAX_STEPS));
    }
    p.automation.push({ target: lane.target, values });
  }
  return p;
}

/** Audio settings of a region on the timeline. */
export function defaultRegion() {
  return { ...defaultsOf(CLIP_SPEC), reverse: false };
}

function normalizeRegion(c) {
  const takes = (Array.isArray(c.takes) ? c.takes : []).filter(idText).slice(0, 50);
  if (!takes.length) return null;
  const r = { ...pick(CLIP_SPEC, c), reverse: c.reverse === true, takes, active: takes.includes(c.active) ? c.active : takes[takes.length - 1] };
  r.pitch = Math.round(r.pitch);
  r.fine = Math.round(r.fine);
  const comp = normalizeComp(c.comp, takes);
  const warp = normalizeWarp(c.warp);
  if (comp) r.comp = comp;
  if (warp) r.warp = warp;
  const fix = normalizeFix(c.fix, takes);
  if (fix) r.fix = fix;
  if (Number.isInteger(c.ring) && c.ring > 0) r.ring = c.ring; // see bounce.js
  return r;
}

function normalizeClips(list, p) {
  const out = [];
  const ids = new Set();
  for (const c of Array.isArray(list) ? list : []) {
    const t = c && p.tracks.find((x) => x.id === c.track);
    if ((!t && c?.track !== 'master') || !Number.isFinite(c.start) || !Number.isFinite(c.length)) continue;
    const start = int(c.start, 0, MAX_SONG_STEPS - 1);
    const length = int(c.length, 1, MAX_SONG_STEPS - start);
    const id = idText(c.id) && !ids.has(c.id) ? c.id : uid('c');
    const base = { id, track: c.track, start, length, mute: c.mute === true };
    if (t?.type === 'audio') {
      const region = normalizeRegion(c);
      if (!region) continue;
      out.push({ ...base, ...region });
    } else {
      if (!p.patterns[c.pattern]) continue;
      out.push({ ...base, pattern: c.pattern, offset: int(c.offset, 0, MAX_STEPS - 1, 0) });
    }
    ids.add(id);
    if (out.length >= 4000) break;
  }
  return out;
}

export const LANGS = ['es', 'en', 'he'];

function normalizeBook(list) {
  return (Array.isArray(list) ? list : []).filter((s) => s && typeof s === 'object').slice(0, 40).map((s) => ({
    id: idText(s.id) ? s.id : uid('l'),
    label: text(s.label, 24, 'Verso'),
    lang: LANGS.includes(s.lang) ? s.lang : 'es',
    text: typeof s.text === 'string' ? s.text.slice(0, 4000) : '',
    note: typeof s.note === 'string' ? s.note.slice(0, 1000) : '',
  }));
}

/** Split the old free-text lyrics («[Coro]» headers) into book entries. */
export function bookFromText(source, lang = 'es') {
  const book = [];
  for (const line of String(source ?? '').split(/\r?\n/)) {
    const header = line.trim().match(/^\[(.+)\]$/);
    if (header) book.push({ id: uid('l'), label: header[1].trim().slice(0, 24), lang, text: '', note: '' });
    else if (line.trim() || book.length) {
      if (!book.length) book.push({ id: uid('l'), label: 'Verso', lang, text: '', note: '' });
      const last = book[book.length - 1];
      last.text += `${last.text ? '\n' : ''}${line.trim()}`;
    }
  }
  book.forEach((s) => { s.text = s.text.trim(); });
  return book;
}

/** The whole lyric as text with [Section] headers (used by the generator and the exports). */
export function lyricText(p) {
  return p.lyricBook.filter((s) => s.text.trim()).map((s) => `[${s.label}]\n${s.text.trim()}`).join('\n\n');
}

/** Convert a version 1 project (single loop) into the v2 shape. */
function migrateV1(raw) {
  const tracks = Array.isArray(raw.tracks) ? raw.tracks : [];
  const pattern = { bars: raw.bars, drums: {}, notes: {} };
  const out = { ...raw, version: 2, patterns: { A: pattern }, song: ['A'], currentPattern: 'A', tracks: [] };
  for (const t of tracks) {
    if (!t) continue;
    if (t.type === 'drum') pattern.drums[t.id] = t.steps;
    if (t.type === 'synth') {
      pattern.notes[t.id] = t.notes;
      out.tracks.push({ ...t, synth: { ...t.synth, filterDecay: t.synth?.decay } });
    } else out.tracks.push(t);
  }
  return out;
}

/** Lay a list of patterns end to end: one section and one clip per playing track for each. */
export function layoutSong(p, order) {
  p.clips = p.clips.filter((c) => c.takes);
  p.sections = [];
  let at = 0;
  for (const id of order) {
    const pattern = p.patterns[id];
    if (!pattern) continue;
    const length = patternSteps(pattern);
    p.sections.push({ id: uid('s'), start: at, length, label: pattern.label || id });
    for (const t of p.tracks) if (t.type !== 'audio' && hasContent(pattern, t.id)) p.clips.push({ id: uid('c'), track: t.id, start: at, length, mute: false, pattern: id, offset: 0 });
    if (pattern.automation.some((l) => l.target.startsWith('master.'))) p.clips.push({ id: uid('c'), track: 'master', start: at, length, mute: false, pattern: id, offset: 0 });
    at += length;
  }
  return p;
}

/** v2 (fixed tracks, song as a list of patterns, takes inside patterns) → v3 (timeline). */
function migrateV2(raw) {
  const patterns = raw.patterns && typeof raw.patterns === 'object' ? raw.patterns : {};
  const order = (Array.isArray(raw.song) ? raw.song : []).filter((id) => patterns[id]);
  const out = { ...raw, version: 3, lyricBook: bookFromText(raw.lyrics), clips: [], sections: [], pool: [], order: order.length ? order : [Object.keys(patterns)[0]].filter(Boolean) };
  const used = new Set(Object.values(patterns).flatMap((x) => Object.keys(x?.clips ?? {})));
  // The second and third audio tracks were always visible; keep them only if they hold takes or were renamed.
  out.tracks = raw.tracks.filter((t) => t && (!['audio1', 'audio2'].includes(t.id) || used.has(t.id) || !/^Audio [12]$/.test(t.name ?? '')))
    .map((t) => ({ ...t, kind: LEGACY_KINDS[t.id] }));
  let at = 0;
  for (const id of out.order) {
    const length = int(patterns[id]?.bars, 1, MAX_BARS, 4) * STEPS_PER_BAR;
    for (const [track, c] of Object.entries(patterns[id]?.clips ?? {})) out.clips.push({ ...c, id: uid('c'), track, start: at, length });
    at += length;
  }
  for (const pattern of Object.values(patterns)) for (const c of Object.values(pattern?.clips ?? {})) for (const id of c?.takes ?? []) out.pool.push({ id });
  return out;
}

/**
 * Validate and repair a project from storage or a file. Unknown fields are dropped,
 * numbers clamped, dangling references removed. Throws on files that are not projects.
 */
export function normalizeProject(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.tracks)) {
    throw new Error('El archivo no es un proyecto de Nova DAW.');
  }
  let raw = input;
  if (raw.version === 1 || raw.version === undefined) raw = migrateV1(raw);
  if (raw.version === 2) raw = migrateV2(raw);
  if (raw.version !== PROJECT_VERSION) throw new Error(`Este proyecto es de una versión más nueva de Nova DAW (formato ${raw.version}). Actualiza la app para abrirlo.`);

  const base = createEmptyProject();
  const p = {
    version: PROJECT_VERSION,
    id: idText(raw.id) ? raw.id : base.id,
    name: text(raw.name, 80, base.name),
    bpm: int(raw.bpm, 40, 220, base.bpm),
    swing: clamp(raw.swing, 0, 0.5, 0),
    key: int(raw.key, 0, 11, base.key),
    mode: MODE_IDS.includes(raw.mode) ? raw.mode : base.mode,
    genre: typeof raw.genre === 'string' ? raw.genre.slice(0, 40) : base.genre,
    subgenre: typeof raw.subgenre === 'string' ? raw.subgenre.slice(0, 40) : base.subgenre,
    playMode: raw.playMode === 'song' ? 'song' : 'pattern',
    currentPattern: 'A',
    tracks: [],
    patterns: {},
    clips: [],
    sections: [],
    notes: [],
    loop: { on: raw.loop?.on === true, start: int(raw.loop?.start, 0, MAX_SONG_STEPS - 16, 0), end: int(raw.loop?.end, 1, MAX_SONG_STEPS, 64) },
    chords: normalizeChords(raw.chords),
    curves: [],
    pool: [],
    lyricBook: normalizeBook(raw.lyricBook),
    done: { mix: raw.done?.mix === true, listen: raw.done?.listen === true, export: raw.done?.export === true },
    master: {
      ...pick(MASTER_SPEC, raw.master),
      delayBeats: DELAY_BEATS.includes(raw.master?.delayBeats) ? raw.master.delayBeats : base.master.delayBeats,
      limiter: raw.master?.limiter !== false,
      metronome: raw.master?.metronome === true,
    },
  };
  // Only songs with a cover carry one, so the others keep the same file.
  const cover = normalizeCover(raw.cover);
  if (cover) p.cover = cover;
  p.master.countIn = Math.round(p.master.countIn);
  if (p.loop.end <= p.loop.start) p.loop.end = p.loop.start + STEPS_PER_BAR;

  const seen = new Set();
  for (const src of raw.tracks.slice(0, MAX_TRACKS)) {
    if (!src || !idText(src.id) || seen.has(src.id)) continue;
    const kind = KINDS[src.kind] ? src.kind : LEGACY_KINDS[src.id] ?? { drum: 'perc', synth: 'keys', audio: 'audio' }[src.type];
    if (!kind) continue;
    seen.add(src.id);
    p.tracks.push(normalizeTrack(src, kind));
  }
  if (!p.tracks.length) p.tracks = base.tracks;
  normalizeRouting(p, raw);
  for (const src of raw.tracks) {
    const t = src?.mods && p.tracks.find((x) => x.id === src.id);
    const mods = t && normalizeMods(src.mods, t, p.tracks);
    if (mods) t.mods = mods;
  }
  for (const src of raw.tracks) {
    const t = src?.pocket && p.tracks.find((x) => x.id === src.id);
    const pocket = t && normalizePocket(src.pocket);
    if (pocket) t.pocket = pocket;
  }
  p.reference = normalizeReference(raw.reference);
  for (const src of raw.tracks) {
    const t = src?.frozen && p.tracks.find((x) => x.id === src.id);
    const frozen = t && normalizeFrozen(src, p.tracks);
    if (frozen) t.frozen = frozen;
  }

  for (const id of PATTERN_IDS) {
    if (raw.patterns && typeof raw.patterns === 'object' && raw.patterns[id]) p.patterns[id] = normalizePattern(raw.patterns[id], p.tracks);
  }
  if (!Object.keys(p.patterns).length) p.patterns.A = emptyPattern();
  p.currentPattern = Object.hasOwn(p.patterns, String(raw.currentPattern)) ? raw.currentPattern : Object.keys(p.patterns)[0];
  p.clips = normalizeClips(raw.clips, p);
  const session = normalizeSession(raw.session, p, (c) => normalizeClips([c], p)[0]);
  if (session) p.session = session;
  p.curves = normalizeCurves(raw.curves, (target) => isValidTarget(target, p.tracks));
  if (raw.order) layoutSong(p, raw.order);
  else {
    p.sections = (Array.isArray(raw.sections) ? raw.sections : [])
      .filter((s) => s && Number.isFinite(s.start) && Number.isFinite(s.length))
      .map((s) => ({ id: idText(s.id) ? s.id : uid('s'), start: int(s.start, 0, MAX_SONG_STEPS - 1), length: int(s.length, 1, MAX_SONG_STEPS), label: text(s.label, 24, 'Sección') }))
      .sort((a, b) => a.start - b.start).slice(0, 200);
  }
  p.notes = (Array.isArray(raw.notes) ? raw.notes : [])
    .filter((n) => n && typeof n.text === 'string' && n.text.trim() && Number.isFinite(n.step))
    .map((n) => ({ id: idText(n.id) ? n.id : uid('n'), step: int(n.step, 0, MAX_SONG_STEPS - 1), text: n.text.trim().slice(0, 300), done: n.done === true })).slice(0, 300);

  // Where a composed song comes from: ids of the atlas, only when the song has them.
  const origin = raw.atlas && typeof raw.atlas === 'object' ? raw.atlas : null;
  if (origin && idText(origin.style)) {
    p.atlas = { style: origin.style };
    for (const k of ['scale', 'rhythm', 'method', 'mood', 'place']) p.atlas[k] = idText(origin[k]) ? origin[k] : null;
    p.atlas.instruments = (Array.isArray(origin.instruments) ? origin.instruments : []).filter(idText).slice(0, 12);
    p.atlas.bar = int(origin.bar, 4, 64, STEPS_PER_BAR);
  }

  // Pool: every take the song knows, placed or not, so nothing recorded gets lost.
  const pool = new Map();
  for (const x of Array.isArray(raw.pool) ? raw.pool : []) if (idText(x?.id)) pool.set(x.id, { id: x.id, name: text(x.name, 60, 'Toma'), seconds: clamp(x.seconds, 0, 36000, 0), ...(x.bpm > 0 && { bpm: clamp(x.bpm, 1, 999) }) });
  for (const id of referencedTakes(p)) if (!pool.has(id)) pool.set(id, { id, name: 'Toma', seconds: 0 });
  p.pool = [...pool.values()].slice(0, 500);
  return p;
}

function normalizeTrack(src, kind) {
  const t = makeTrack({ id: src.id, kind });
  t.name = text(src.name, 40, t.name);
  t.color = /^#[0-9a-f]{6}$/i.test(src.color ?? '') ? src.color.toLowerCase() : null;
  t.icon = typeof src.icon === 'string' && /^[a-z]{2,12}$/.test(src.icon) ? src.icon : null;
  t.preset = typeof src.preset === 'string' ? src.preset.slice(0, 40) : null;
  t.mixer = { ...pick(MIXER_SPEC, src.mixer, t.mixer), mute: src.mixer?.mute === true, solo: src.mixer?.solo === true };
  t.fx = normalizeFx(src.fx);
  const vstfx = normalizeEffects(src.vstfx);
  if (vstfx) t.vstfx = vstfx;
  const tuning = t.type === 'synth' && normalizeTuning(src.tuning);
  if (tuning) t.tuning = tuning;
  if (t.type === 'drum') {
    t.drumParams = { ...pick(DRUM_SPEC, src.drumParams), model: DRUM_MODELS.includes(src.drumParams?.model) ? src.drumParams.model : 'analog', sample: idText(src.drumParams?.sample) ? src.drumParams.sample : null };
    Object.assign(t.drumParams, Object.fromEntries(Object.entries(pick(DRUM_MORE_SPEC, src.drumParams)).filter(([, v]) => v)));
    const { kit, piece } = src.drumParams ?? {};
    if (libId(kit)) Object.assign(t.drumParams, { kit, ...(libId(piece) ? { piece } : {}) }, pick(MIC_SPEC, src.drumParams), Object.fromEntries(Object.entries(pick(MIC_MORE_SPEC, src.drumParams)).filter(([, v]) => v)));
  }
  if (t.type === 'synth') {
    const s = src.synth ?? {};
    const vocal = kind === 'voice';
    t.synth = pick(SYNTH_SPEC, s, t.synth);
    for (const [key, values] of Object.entries(SYNTH_ENUMS)) t.synth[key] = values.includes(s[key]) ? s[key] : SYNTH_ENUM_DEFAULTS[key];
    t.synth.octave = Math.round(t.synth.octave);
    t.synth.osc2Semi = Math.round(t.synth.osc2Semi);
    if (!vocal && SYNTH_ENGINES.includes(s.engine) && s.engine !== 'subtractive') t.synth.engine = s.engine;
    if (ENGINE_SPEC[t.synth.engine]) Object.assign(t.synth, engineSettings(s));
    if (t.synth.engine === 'horizonte') t.synth.hz = normalizeHz(s.hz, normalizeLayerSound);
    if (t.synth.engine === 'vst') t.synth.vst = normalizeRef(s.vst);
    if (t.synth.engine === 'library') {
      t.synth.lib = libId(s.lib) ? s.lib : null;
      if (libId(s.art)) t.synth.art = s.art;
    }
    if (t.synth.engine === 'sampler') {
      t.synth.sample = idText(s.sample) ? s.sample : null;
      t.synth.root = int(s.root, 12, 108, 60);
    }
    if (vocal) {
      Object.assign(t.synth, pick(VOICE_SPEC, s), { engine: 'vocal', vowel: VOWELS.includes(s.vowel) ? s.vowel : 'a' });
      if (!src.synth) Object.assign(t.synth, VOICE_SYNTH);
    }
    const craft = normalizeCraft(s.craft);
    if (craft) t.synth.craft = craft;
  }
  return t;
}

/** Controls that only the engine of `s` has. */
function engineSettings(s) {
  const own = pick(ENGINE_SPEC[s.engine], s, engineDefaults(s.engine));
  for (const [key, values] of Object.entries(ENGINE_ENUMS[s.engine] ?? {})) own[key] = values.includes(s[key]) ? s[key] : values[0];
  if (s.engine === 'operador') own.fm = normalizeFm(s.fm);
  return own;
}

/** Sound of one layer of «Horizonte»: the settings of another synth, or grains of a sample of the song. */
export function normalizeLayerSound(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const engine = LAYER_ENGINES.includes(s.engine) ? s.engine : 'neon';
  const out = { ...pick(SYNTH_SPEC, s, defaultSynth()), engine };
  for (const [key, values] of Object.entries(SYNTH_ENUMS)) out[key] = values.includes(s[key]) ? s[key] : SYNTH_ENUM_DEFAULTS[key];
  out.octave = Math.round(out.octave);
  out.osc2Semi = Math.round(out.osc2Semi);
  if (engine !== 'grano') return Object.assign(out, engineSettings({ ...s, engine }));
  return Object.assign(out, pick(GRAIN_SPEC, s), { sample: idText(s.sample) ? s.sample : null, root: int(s.root, 12, 108, 60) });
}

/** Every audio take id the project can play (timeline regions and samples). */
export function referencedTakes(p) {
  const ids = new Set();
  for (const c of p.clips) c.takes?.forEach((id) => ids.add(id));
  for (const s of p.session?.scenes ?? []) for (const c of Object.values(s.cells)) c.takes?.forEach((id) => ids.add(id));
  for (const t of p.tracks) {
    if (t.drumParams?.sample) ids.add(t.drumParams.sample);
    if (t.synth?.sample) ids.add(t.synth.sample);
    for (const l of t.synth?.hz?.layers ?? []) if (l.sound.sample) ids.add(l.sound.sample);
  }
  return ids;
}

/** Last step of the song (end of the last clip or section). */
export function songSteps(p) {
  return Math.max(0, ...p.clips.map((c) => c.start + c.length), ...p.sections.map((s) => s.start + s.length));
}

export function songSeconds(p) {
  return (songSteps(p) * 60) / p.bpm / 4;
}
