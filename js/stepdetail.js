// Detail of single drum steps: chance of sounding, micro timing, pitch and pan.
// Stored sparsely as pattern.detail[track][step] = { chance, shift, tune, pan }, and only with the
// values that differ from normal, so a song that does not use it stays exactly as it was.
import { rngFrom } from './rand.js';
import { clamp } from './util.js';

/** shift is a fraction of a step (negative = earlier), tune is in semitones. */
export const DETAIL_SPEC = {
  chance: { min: 0, max: 1, def: 1, step: 0.05 },
  shift: { min: -0.5, max: 0.5, def: 0, step: 0.02 },
  tune: { min: -12, max: 12, def: 0, step: 1 },
  pan: { min: -1, max: 1, def: 0, step: 0.05 },
};
export const DETAIL_IDS = Object.keys(DETAIL_SPEC);

/** Clean value of a parameter; the normal value comes back exactly, so that it can be left out. */
export function detailValue(param, value) {
  const { min, max, def, step } = DETAIL_SPEC[param];
  const v = clamp(value, min, max, def);
  const clean = param === 'tune' ? Math.round(v) : Math.round(v * 1000) / 1000;
  return Math.abs(clean - def) < step / 4 ? def : clean;
}

export const detailOf = (pattern, id, step) => pattern.detail?.[id]?.[step] ?? null;
export const readDetail = (pattern, id, step, param) => detailOf(pattern, id, step)?.[param] ?? DETAIL_SPEC[param].def;
export const hasDetail = (pattern, id) => Object.keys(pattern.detail?.[id] ?? {}).length > 0;

/** Change one value of a step. Normal values are removed, and so are the entries left empty. */
export function setDetail(pattern, id, step, param, value) {
  const v = detailValue(param, value);
  if (v === DETAIL_SPEC[param].def) {
    const own = pattern.detail?.[id];
    if (!own?.[step]) return;
    delete own[step][param];
    if (!Object.keys(own[step]).length) dropDetail(pattern, id, step);
    return;
  }
  (((pattern.detail ??= {})[id] ??= {})[step] ??= {})[param] = v;
}

/** Forget the detail of a step, or of the whole track in this pattern. */
export function dropDetail(pattern, id, step = null) {
  const own = pattern.detail?.[id];
  if (!own) return;
  if (step !== null) delete own[step];
  if (step === null || !Object.keys(own).length) delete pattern.detail[id];
  if (!Object.keys(pattern.detail).length) delete pattern.detail;
}

/** Keep detail only on steps that still have a hit. */
export function pruneDetail(pattern, id) {
  for (const k of Object.keys(pattern.detail?.[id] ?? {})) if (!(pattern.drums[id]?.[k] > 0)) dropDetail(pattern, id, k);
}

/** Give a track the detail another one has (the same pattern or a different one). */
export function copyDetail(from, fromId, to, toId = fromId) {
  if (hasDetail(from, fromId)) (to.detail ??= {})[toId] = structuredClone(from.detail[fromId]);
}

/** Move the detail and the repeats along with the hits when a row turns by `by` steps. */
export function turnSteps(pattern, id, by, total) {
  const turn = (own) => Object.fromEntries(Object.entries(own).map(([k, v]) => [Number(k) < total ? (Number(k) + by + total) % total : k, v]));
  if (pattern.detail?.[id]) pattern.detail[id] = turn(pattern.detail[id]);
  if (pattern.rolls[id]) pattern.rolls[id] = turn(pattern.rolls[id]);
}

/** Detail as read from a file: only known values, only on steps with a hit. Null when there is none. */
export function normalizeDetail(raw, steps) {
  const out = {};
  for (const [k, d] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (!/^\d+$/.test(k) || !(steps[k] > 0) || !d || typeof d !== 'object') continue;
    const own = {};
    for (const param of DETAIL_IDS) {
      const v = d[param] === undefined || d[param] === null ? DETAIL_SPEC[param].def : detailValue(param, d[param]);
      if (v !== DETAIL_SPEC[param].def) own[param] = v;
    }
    if (Object.keys(own).length) out[k] = own;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * Does this hit sound? The draw depends only on the track and the position in the song: it changes
 * from bar to bar, and it is the same every time the song plays or is exported.
 */
export function stepSounds(detail, trackIndex, step) {
  if (detail?.chance === undefined) return true;
  const seed = Math.imul(trackIndex + 1, 0x9e3779b1) ^ Math.imul(step + 1, 0x85ebca6b);
  return rngFrom(seed)() < detail.chance;
}
