// Movement: up to four modulators per track that push its controls around on their own.
// Each one gives a value at any moment of the song (never random between plays), and each cable adds
// that value, times its depth, to where the control already is. Same maths live and when exporting.
import { baseValue, isValidTarget, norm, patternSteps } from './project.js';
import { spansAt } from './spans.js';
import { clamp, uid } from './util.js';

export const MAX_MODS = 4;
export const MAX_CABLES = 4;
export const KINDS_OF_MOD = [['wave', 'Onda'], ['steps', 'Pasos'], ['chance', 'Azar'], ['follow', 'Escucha']];
/** Length of a full turn, in steps. */
export const RATES = [[128, '8 compases'], [64, '4 compases'], [32, '2 compases'], [16, '1 compás'], [8, 'Blanca'], [4, 'Negra'], [8 / 3, 'Negra de tresillo'], [2, 'Corchea'], [4 / 3, 'Corchea de tresillo'], [1, 'Semicorchea']];
export const STEP_RATES = RATES.filter(([r]) => [8, 4, 2, 1].includes(r));
export const SHAPES = [['sine', 'Suave'], ['triangle', 'Recta'], ['up', 'Sube'], ['down', 'Baja'], ['square', 'Interruptor']];
export const CHANCES = [['drift', 'Deriva'], ['jump', 'Saltos']];

/** A modulator as it is created; `to` holds its cables: { param, depth −1…1 }. */
export const makeMod = (kind = 'wave', more = {}) => ({ id: uid('o'), kind, on: true, rate: 16, shape: 'sine', phase: 0, values: [1, 0, 0.5, 0, 1, 0, 0.5, 0, 1, 0, 0.5, 0, 1, 0, 0.75, 0.5], smooth: 0, source: null, hold: 2, to: [], ...more });

const oneOf = (list, v, d) => (list.some(([x]) => x === v) ? v : d);
export function normalizeMods(raw, track, tracks) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const out = raw.filter((m) => m && typeof m === 'object').slice(0, MAX_MODS).map((m) => {
    const kind = oneOf(KINDS_OF_MOD, m.kind, 'wave');
    const base = makeMod(kind);
    const used = new Set();
    const id = typeof m.id === 'string' && /^[\w-]{1,40}$/.test(m.id) && !seen.has(m.id) ? m.id : base.id;
    seen.add(id);
    return {
      id, kind, on: m.on !== false,
      rate: (kind === 'steps' ? STEP_RATES : RATES).find(([r]) => Math.abs(r - m.rate) < 1e-3)?.[0] ?? (kind === 'steps' ? 1 : 16),
      shape: kind === 'chance' ? oneOf(CHANCES, m.shape, 'drift') : oneOf(SHAPES, m.shape, 'sine'),
      phase: clamp(m.phase, 0, 1, 0),
      values: Array.isArray(m.values) && m.values.length === 16 ? m.values.map((v) => clamp(v, 0, 1, 0)) : base.values,
      smooth: clamp(m.smooth, 0, 1, 0),
      source: tracks.some((t) => t.id === m.source && t.type !== 'audio') ? m.source : null,
      hold: clamp(m.hold, 0.25, 16, 2),
      to: (Array.isArray(m.to) ? m.to : []).filter((c) => c && isValidTarget(`${track.id}.${c.param}`, tracks) && !used.has(c.param) && used.add(c.param)).slice(0, MAX_CABLES).map((c) => ({ param: c.param, depth: clamp(c.depth, -1, 1, 0) })),
    };
  });
  return out.length ? out : null;
}

// ---------- values ----------

/** The same number for the same place of the same modulator, always: −1…1. */
function dice(id, n) {
  let h = 2166136261 ^ Math.imul(n + 1, 0x9e3779b1);
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2147483648 - 1;
}
const ease = (x) => x * x * (3 - 2 * x);
const WAVES = {
  sine: (x) => Math.sin(2 * Math.PI * x),
  triangle: (x) => 1 - 4 * Math.abs(((x + 0.25) % 1) - 0.5),
  up: (x) => 2 * x - 1,
  down: (x) => 1 - 2 * x,
  square: (x) => (x < 0.5 ? 1 : -1),
};

/** How hard the listened track plays at a step: [[moment, force, length]…] */
function hitsAt(p, mode, step, id) {
  const out = [];
  if (step < 0 && mode !== 'pattern') return out;
  const real = step < 0 ? step + 64 * patternSteps(p.patterns[p.currentPattern]) : step; // the loop came round
  for (const { track, pattern, local } of spansAt(p, mode, real)) {
    if (track?.id !== id) continue;
    const hit = pattern.drums[id]?.[local];
    if (hit > 0) out.push([step, hit, 0]);
    for (const n of pattern.notes[id] ?? []) if (n.step >= local && n.step < local + 1) out.push([step + n.step - local, n.velocity, n.length]);
  }
  return out;
}
/** Everything the followers need around one step, looked up once. */
export function listener(p, mode) {
  const memo = new Map();
  return (id, step) => {
    const key = `${id}|${step}`;
    if (!memo.has(key)) memo.set(key, hitsAt(p, mode, step, id));
    return memo.get(key);
  };
}

/** Value of a modulator at a moment, in steps. Waves and chance go −1…1; steps and listening, 0…1. */
export function modValue(m, at, hear = null) {
  if (m.kind === 'follow') {
    if (!m.source || !hear) return 0;
    let level = 0;
    const back = Math.min(48, Math.ceil(m.hold * 5) + 8);
    for (let s = Math.floor(at); s > at - back; s--) {
      for (const [from, force, length] of hear(m.source, s)) {
        if (from > at) continue;
        const rest = at - from - length;
        level = Math.max(level, rest <= 0 ? force : force * Math.exp(-rest / m.hold));
      }
    }
    return level;
  }
  if (m.kind === 'steps') {
    const x = (at / m.rate + 1e-9) % 16; // each value lasts one `rate`
    const i = Math.floor(x);
    const now = m.values[i];
    if (!m.smooth) return now;
    const into = x - i;
    const before = m.values[(i + 15) % 16];
    return into < m.smooth ? before + (now - before) * ease(into / m.smooth) : now;
  }
  const turn = at / m.rate + m.phase;
  const n = Math.floor(turn + 1e-9);
  const x = Math.max(0, turn - n);
  if (m.kind === 'chance') return m.shape === 'jump' ? dice(m.id, n) : dice(m.id, n) + (dice(m.id, n + 1) - dice(m.id, n)) * ease(x);
  return WAVES[m.shape](x);
}

/** Cables that are working, by target: Map «track.param» → [[modulator, depth]…]. Null when nothing moves. */
export function cablesOf(p) {
  let out = null;
  for (const t of p.tracks) {
    for (const m of t.mods ?? []) {
      if (!m.on || (m.kind === 'follow' && !m.source)) continue;
      for (const { param, depth } of m.to) {
        if (!depth) continue;
        const target = `${t.id}.${param}`;
        out ??= new Map();
        if (!out.has(target)) out.set(target, []);
        out.get(target).push([m, depth]);
      }
    }
  }
  return out;
}

/** The volume moves in proportion to where it is: −40 % is the same dip on a loud track and on a quiet one. */
export const push = (param, from, amount) => clamp(param === 'volume' ? from * (1 + amount) : from + amount, 0, 1, from);

/** What gets written on a control during a step, [[moment 0…1, position 0…1]…], with its movement added. */
export function moveWrites(cables, writes, step, hear, param = '') {
  return [0, 0.25, 0.5, 0.75].map((x) => {
    const from = writes.findLast(([y]) => y <= x)[1];
    return [x, push(param, from, cables.reduce((sum, [m, depth]) => sum + depth * modValue(m, step + x, hear), 0))];
  });
}
export const restingAt = (p, target) => norm(target.split('.')[1], baseValue(p, target));

/** Ready-made movements. `need` says what the track must have. */
export const IDEAS = [
  { id: 'breath', name: 'Respirar', text: 'El volumen sube y baja despacio.', make: () => makeMod('wave', { rate: 32, to: [{ param: 'volume', depth: -0.3 }] }) },
  { id: 'open', name: 'Abrir y cerrar', text: 'El primer mando del instrumento va y viene cada dos compases.', need: 'm1', make: () => makeMod('wave', { rate: 32, shape: 'triangle', to: [{ param: 'm1', depth: 0.3 }] }) },
  { id: 'walk', name: 'Pasear', text: 'Se mueve de un oído al otro.', make: () => makeMod('wave', { rate: 16, to: [{ param: 'pan', depth: 0.35 }] }) },
  { id: 'gate', name: 'Puerta', text: 'Corta el sonido a ritmo.', make: () => makeMod('steps', { rate: 1, values: [0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1], to: [{ param: 'volume', depth: -0.85 }] }) },
  { id: 'room', name: 'Dejar sitio', text: 'Baja cuando suena otra pista, aunque esté silenciada.', make: (source) => makeMod('follow', { source, hold: 2, to: [{ param: 'volume', depth: -0.5 }] }) },
  { id: 'alive', name: 'Que no se repita', text: 'Un cambio lento y distinto en cada vuelta.', need: 'm1', make: () => makeMod('chance', { rate: 16, shape: 'drift', to: [{ param: 'm1', depth: 0.22 }, { param: 'pan', depth: 0.15 }] }) },
];
