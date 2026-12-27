// Data model of «Operador», the six-operator synth: operators, envelopes, routing matrix and the
// 32 classic algorithms. Pure data, shared by the project model, the audio engine and the panel.
import { clamp } from './util.js';

export const OPS = 6;
export const OP_WAVES = ['seno', 'triangulo', 'sierra', 'cuadrada', 'media', 'organo', 'ruido'];
export const LFO_SHAPES = ['sine', 'triangle', 'sawtooth', 'square', 'random'];

/** Numeric settings of one operator: [min, max, default]. Levels are 0…1 on a decibel scale (see `levelGain`). */
export const OP_SPEC = {
  ratio: [0.01, 64, 1], hz: [0.1, 12000, 440], fine: [-100, 100, 0], level: [0, 1, 0], vel: [0, 1, 0.2],
  rate: [0, 1, 0], ams: [0, 1, 0], out: [0, 1, 0], pan: [-1, 1, 0],
  kbp: [0, 127, 60], kl: [-1, 1, 0], kr: [-1, 1, 0],
};
export const STAGE_MAX = 40; // seconds
export const PITCH_RANGE = 48; // semitones

/**
 * The classic algorithms: who modulates whom ("6>5>4" is a chain), which operators are heard
 * and where the feedback goes.
 */
const CHARTS = [
  ['2>1 6>5>4>3', '13', '66'], ['2>1 6>5>4>3', '13', '22'], ['3>2>1 6>5>4', '14', '66'], ['3>2>1 6>5>4', '14', '46'],
  ['2>1 4>3 6>5', '135', '66'], ['2>1 4>3 6>5', '135', '56'], ['2>1 4>3 6>5>3', '13', '66'], ['2>1 4>3 6>5>3', '13', '44'],
  ['2>1 4>3 6>5>3', '13', '22'], ['3>2>1 5>4 6>4', '14', '33'], ['3>2>1 5>4 6>4', '14', '66'], ['2>1 4>3 5>3 6>3', '13', '22'],
  ['2>1 4>3 5>3 6>3', '13', '66'], ['2>1 5>4>3 6>4', '13', '66'], ['2>1 5>4>3 6>4', '13', '22'], ['2>1 4>3>1 6>5>1', '1', '66'],
  ['2>1 4>3>1 6>5>1', '1', '22'], ['2>1 3>1 6>5>4>1', '1', '33'], ['3>2>1 6>4 6>5', '145', '66'], ['3>1 3>2 5>4 6>4', '124', '33'],
  ['3>1 3>2 6>4 6>5', '1245', '33'], ['2>1 6>3 6>4 6>5', '1345', '66'], ['3>2 6>4 6>5', '1245', '66'], ['6>3 6>4 6>5', '12345', '66'],
  ['6>4 6>5', '12345', '66'], ['3>2 5>4 6>4', '124', '66'], ['3>2 5>4 6>4', '124', '33'], ['2>1 5>4>3', '136', '55'],
  ['4>3 6>5', '1235', '66'], ['5>4>3', '1236', '55'], ['6>5', '12345', '66'], ['', '123456', '66'],
];
export const ALGORITHMS = CHARTS.map(([chains, heard, loop]) => {
  const links = chains.split(' ').filter(Boolean).flatMap((chain) => {
    const ops = chain.split('>').map((n) => n - 1);
    return ops.slice(1).map((to, i) => [ops[i], to]);
  });
  return { links, carriers: [...heard].map((n) => n - 1), feedback: [...loop].map((n) => n - 1) };
});

/** Matrix of an algorithm: `mat[from][to]`, 0…1. The diagonal is each operator's feedback on itself. */
export function algorithmMatrix(n, feedback = 0) {
  const mat = Array.from({ length: OPS }, () => new Array(OPS).fill(0));
  const { links, feedback: [from, to] } = ALGORITHMS[n - 1];
  for (const [a, b] of links) mat[a][b] = 1;
  if (feedback) mat[from][to] = feedback;
  return mat;
}

/** Put an algorithm in place. Levels, tuning and envelopes stay; heard operators get full output. */
export function applyAlgorithm(fm, n) {
  const now = algorithmOf(fm);
  const [from, to] = now ? ALGORITHMS[now - 1].feedback : [];
  const own = now ? fm.mat[from][to] : Math.max(...fm.mat.map((row, i) => row[i]));
  fm.mat = algorithmMatrix(n, own);
  fm.ops.forEach((op, i) => { op.out = ALGORITHMS[n - 1].carriers.includes(i) ? op.out || 1 : 0; });
}

/** Number of the algorithm that has exactly these links and outputs, or null for a free patch. */
export function algorithmOf(fm) {
  const i = ALGORITHMS.findIndex(({ links, carriers, feedback }) => fm.ops.every((op, a) => (op.out > 0) === carriers.includes(a)
    && fm.mat[a].every((v, b) => {
      const loop = a === feedback[0] && b === feedback[1];
      if (loop) return true;
      return (v > 0) === links.some(([x, y]) => x === a && y === b);
    })));
  return i < 0 ? null : i + 1;
}

export const defaultOp = (over = {}) => ({
  wave: 'seno', fixed: false, ...Object.fromEntries(Object.entries(OP_SPEC).map(([k, v]) => [k, v[2]])),
  klc: 'lin', krc: 'lin', env: { t: [0.002, 0.6, 1.5, 0.25], l: [1, 0.85, 0.7, 0] }, ...over,
});

export function defaultFm() {
  return {
    ops: Array.from({ length: OPS }, (_, i) => defaultOp(i === 0 ? { level: 1, out: 1 } : i === 1 ? { level: 0.7, ratio: 2 } : {})),
    mat: algorithmMatrix(1),
    pitch: { t: [0, 0, 0, 0], l: [0, 0, 0, 0] },
  };
}

const list = (raw, fallback, lo, hi) => fallback.map((d, i) => clamp(raw?.[i], lo, hi, d));

/** Clean settings from a song, a preset or a file. Never throws; anything odd becomes its default. */
export function normalizeFm(raw) {
  const base = defaultFm();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ops: base.ops.map((d, i) => {
      const o = raw.ops?.[i];
      if (!o || typeof o !== 'object') return d;
      return {
        wave: OP_WAVES.includes(o.wave) ? o.wave : 'seno',
        fixed: o.fixed === true,
        ...Object.fromEntries(Object.entries(OP_SPEC).map(([k, [lo, hi]]) => [k, clamp(o[k], lo, hi, d[k])])),
        klc: o.klc === 'exp' ? 'exp' : 'lin',
        krc: o.krc === 'exp' ? 'exp' : 'lin',
        env: { t: list(o.env?.t, d.env.t, 0, STAGE_MAX), l: list(o.env?.l, d.env.l, 0, 1) },
      };
    }),
    mat: base.mat.map((row, a) => row.map((v, b) => clamp(raw.mat?.[a]?.[b], 0, 1, Array.isArray(raw.mat) ? 0 : v))),
    pitch: { t: list(raw.pitch?.t, base.pitch.t, 0, STAGE_MAX), l: list(raw.pitch?.l, base.pitch.l, -PITCH_RANGE, PITCH_RANGE) },
  };
}
