// Data model of «Horizonte», the layered synth: four layers with their own sound, two movements and
// the grains read from a sample of the song. Pure data, shared by the model, the audio and the panel.
import { clamp } from './util.js';

export const LAYERS = 4;
/** Sources a layer can have: the app's own synths plus grains of any audio of the song. */
export const LAYER_ENGINES = ['neon', 'pliegue', 'prisma', 'madera', 'niebla', 'operador', 'grano'];

export const LAYER_SPEC = {
  level: [0, 1, 0.8], pan: [-1, 1, 0], octave: [-3, 3, 0], tune: [-12, 12, 0], cut: [-4, 4, 0], delay: [0, 4, 0],
};
export const GRAIN_SPEC = { pos: [0, 1, 0.2], spray: [0, 1, 0.25], travel: [0, 1, 0.2], size: [0.02, 0.6, 0.14], density: [2, 60, 18], shimmer: [0, 1, 0] };

export const MOVE_SHAPES = ['sine', 'triangle', 'sawtooth', 'random', 'steps'];
export const MOVE_TARGETS = ['filter', 'pan', 'level', 'pitch'];
export const MOVE_SPEC = { rate: [0.02, 12, 0.3], depth: [0, 1, 0] };

/** Length of one turn in quarter notes; «libre» uses the rate in hertz. */
export const SYNCS = { libre: 0, '1/16': 0.25, '1/8t': 1 / 3, '1/8': 0.5, '1/4t': 2 / 3, '1/4': 1, '1/2': 2, '1/1': 4, '2/1': 8, '4/1': 16 };
export const SYNC_IDS = Object.keys(SYNCS);
export const ORBIT_SHAPES = ['circulo', 'ocho', 'linea', 'azar'];
/** Turns per second of something that may follow the tempo. */
export const hertz = (rate, sync, bpm = 120) => (SYNCS[sync] ? bpm / 60 / SYNCS[sync] : rate);

const numbers = (spec, raw) => Object.fromEntries(Object.entries(spec).map(([k, [lo, hi, d]]) => [k, clamp(raw?.[k], lo, hi, d)]));

export const defaultMove = (over = {}) => ({ ...numbers(MOVE_SPEC), shape: 'sine', target: 'filter', sync: 'libre', cross: true, ...over });

/** @param {(raw: object) => object} cleanSound validates the synth settings of a layer (see project.js) */
export function normalizeHz(raw, cleanSound) {
  return {
    layers: Array.from({ length: LAYERS }, (_, i) => {
      const l = raw?.layers?.[i];
      const own = numbers(LAYER_SPEC, l);
      own.octave = Math.round(own.octave);
      return { on: l ? l.on !== false : i === 0, ...own, sound: cleanSound(l?.sound) };
    }),
    moves: [0, 1].map((i) => {
      const m = raw?.moves?.[i];
      const pickOf = (key, list) => (list.includes(m?.[key]) ? m[key] : list[0]);
      return { ...numbers(MOVE_SPEC, m), shape: pickOf('shape', MOVE_SHAPES), target: pickOf('target', MOVE_TARGETS), sync: pickOf('sync', SYNC_IDS), cross: m?.cross !== false };
    }),
  };
}

/** Corner of the orbit where each layer is loudest: [x, y], both −1 or 1. */
export const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
/** Gain of each layer at a point of the orbit; the sum of powers is always 1. */
export const orbitGains = (x, y) => CORNERS.map(([a, b]) => Math.sqrt(((1 + a * clamp(x, -1, 1, 0)) / 2) * ((1 + b * clamp(y, -1, 1, 0)) / 2)));
/** Point of the orbit after `turn` turns (0…1…). The random path has no fixed drawing. */
export function orbitPoint(s, turn) {
  const a = 2 * Math.PI * turn;
  const [dx, dy] = { circulo: [Math.cos(a), Math.sin(a)], ocho: [Math.sin(a), Math.sin(2 * a)], linea: [Math.cos(a), 0] }[s.orbitShape] ?? [0, 0];
  return [clamp(s.orbitX + dx * s.orbitSize, -1, 1), clamp(s.orbitY + dy * s.orbitSize, -1, 1)];
}

/** Whether these settings need the operator worklet loaded before the note starts. */
export const usesOperators = (s) => s?.engine === 'operador' || (s?.engine === 'horizonte' && s.hz?.layers.some((l) => l.on && l.sound.engine === 'operador'));
