// What the second engine and the built-in effects add to a sound. It lives in `synth.craft`, which only exists
// when something of it is used, and holds nothing but what differs from the defaults: a song that does not
// use it is stored, and sounds, exactly as before.
import { SYNC_IDS } from './horizonte.js';
import { clamp } from './util.js';

/** Engine 2: free phases, drift, 24 dB filters, force that opens the sound and a modulation matrix. */
export const MOTOR = 2;
export const FILTERS = ['limpio', 'escalera', 'acido', 'vocal', 'fase'];
export const LFO2_WAVES = ['sine', 'triangle', 'sawtooth', 'square', 'random', 'steps'];
export const WARMTHS = ['cinta', 'valvula', 'duro'];
export const ROOMS = ['sala', 'placa', 'catedral', 'abismo', 'inversa'];
export const ECHO_TIMES = ['1/16', '1/8', '1/8.', '1/4', '1/4.', '1/2'];

/** [min, max, default] */
export const CRAFT_SPEC = {
  drift: [0, 1, 0.2], // slow wandering of pitch, plus small differences between one note and the next
  glide: [0, 1, 0], // seconds between two notes
  uni: [1, 5, 1], uniWide: [0, 1, 0.4], // copies of the whole source, on engines without a stack of their own
  push: [0, 1, 0], // level into the saturation inside the filter
  velTone: [0, 1, 0.45], // how much the force opens the filter
  track: [0, 1, 0], // the filter follows the keyboard
  body: [0, 1, 0.5], // resonance of the box, only on strings
  lfo2Rate: [0.02, 20, 0.5], lfo2Fade: [0, 4, 0],
  envA: [0.002, 8, 0.01], envD: [0.01, 8, 0.5], envS: [0, 1, 0], envR: [0.01, 8, 0.4],
  wheel: [0, 1, 0], press: [0, 1, 0],
};
export const CRAFT_ENUMS = { filter: FILTERS, lfo2Wave: LFO2_WAVES, lfo2Sync: SYNC_IDS };
/** Effects that travel with the sound, in the order they are heard. */
export const CRAFT_FX_SPEC = {
  warm: [0, 1, 0], warmTone: [0, 1, 0.5],
  wide: [0, 1, 0], wideRate: [0.05, 6, 0.5],
  echo: [0, 1, 0], echoBack: [0, 0.9, 0.35], echoTone: [0, 1, 0.45], echoWow: [0, 1, 0.25],
  room: [0, 1, 0], roomSize: [0.3, 8, 2], roomTone: [0, 1, 0.5],
  out: [-18, 12, 0], // decibels at the very end: what evens out a sound that goes through an amplifier
};
export const CRAFT_FX_ENUMS = { warmType: WARMTHS, echoTime: ECHO_TIMES, roomType: ROOMS };
const FX_DEFAULT = { echoTime: '1/8.' };

/** Where a modulation can come from and what it can move. */
export const MOD_FROM = ['lfo1', 'lfo2', 'env', 'fuerza', 'nota', 'azar', 'rueda', 'presion'];
export const MOD_TO = ['pitch', 'cutoff', 'resonance', 'level', 'pan', 'shape'];
export const MOD_VIA = ['', 'rueda', 'presion', 'fuerza', 'env'];
export const MODS = 6;

/** What «shape» is on each engine; engines that are not here have nothing of their own to move. */
export const SHAPE_OF = { subtractive: 'Mezcla 1-2', neon: 'Segunda onda', pliegue: 'Forma', grave: 'Armónicos', prisma: 'Modulación', operador: 'Brillo FM', vocal: 'Tamaño' };
/** Engines whose sound can be doubled; the rest stack voices of their own. */
export const DOUBLES = ['subtractive', 'prisma', 'guitar', 'pluck', 'vocal', 'grave', 'madera'];
/** Engines that can play with the second engine. */
export const CRAFTED = ['subtractive', 'neon', 'pliegue', 'grave', 'prisma', 'madera', 'niebla', 'operador', 'horizonte', 'guitar', 'pluck', 'vocal'];

export const isCrafted = (s) => s?.craft?.v === MOTOR;
const defaults = (spec, enums, over = {}) => Object.freeze({ ...Object.fromEntries(Object.entries(spec).map(([k, v]) => [k, v[2]])), ...Object.fromEntries(Object.entries(enums).map(([k, v]) => [k, v[0]])), ...over });
export const CRAFT_DEFAULTS = defaults(CRAFT_SPEC, CRAFT_ENUMS);
export const CRAFT_FX_DEFAULTS = defaults(CRAFT_FX_SPEC, CRAFT_FX_ENUMS, FX_DEFAULT);
/** Every setting with its value, whether it is stored or not. */
export const craftOf = (s) => ({ ...CRAFT_DEFAULTS, mods: [], solo: false, ...s?.craft });
export const craftFxOf = (s) => ({ ...CRAFT_FX_DEFAULTS, ...s?.craft?.fx });

/** Only what is valid and differs from the default. */
function sparse(raw, spec, enums, base) {
  const out = {};
  for (const [key, [min, max, def]] of Object.entries(spec)) {
    if (raw?.[key] === undefined) continue;
    const v = clamp(raw[key], min, max, def);
    if (v !== def) out[key] = v;
  }
  for (const [key, values] of Object.entries(enums)) if (values.includes(raw?.[key]) && raw[key] !== base[key]) out[key] = raw[key];
  return out;
}
const cleanMod = (m) => {
  if (!MOD_FROM.includes(m?.from) || !MOD_TO.includes(m?.to)) return null;
  const amount = clamp(m.amount, -1, 1, 0);
  return { from: m.from, to: m.to, amount, ...(MOD_VIA.includes(m.via) && m.via && { via: m.via }) };
};

/** Valid craft settings, or undefined when nothing is left: then the sound has no `craft` at all. */
export function normalizeCraft(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const motor = raw.v === MOTOR;
  const out = motor ? { v: MOTOR, ...sparse(raw, CRAFT_SPEC, CRAFT_ENUMS, CRAFT_DEFAULTS) } : {};
  if (motor) {
    if (out.uni) out.uni = Math.round(out.uni);
    if (out.uni === 1) delete out.uni;
    if (raw.solo === true) out.solo = true;
    const mods = (Array.isArray(raw.mods) ? raw.mods : []).map(cleanMod).filter(Boolean).slice(0, MODS);
    if (mods.length) out.mods = mods;
  }
  const fx = sparse(raw.fx, CRAFT_FX_SPEC, CRAFT_FX_ENUMS, CRAFT_FX_DEFAULTS);
  if (Object.keys(fx).length) out.fx = fx;
  return Object.keys(out).length ? out : undefined;
}

// ---------- one setting, by its path: «craft.wheel», «craft.fx.room» ----------

export const isCraftKey = (key) => key.startsWith('craft.');
const split = (key) => { const parts = key.split('.'); return parts.length > 2 ? ['fx', parts[2]] : ['', parts[1]]; };
export const craftSpec = (key) => { const [box, name] = split(key); return (box ? CRAFT_FX_SPEC : CRAFT_SPEC)[name]; };
/** The stored value, or undefined when the sound does not carry it. */
export const storedCraft = (s, key) => { const [box, name] = split(key); return (box ? s.craft?.fx : s.craft)?.[name]; };
export const readCraft = (s, key) => storedCraft(s, key) ?? craftSpec(key)[2];
/** Change one setting. `undefined` takes it away, and with the last one goes the whole block. */
export function writeCraft(s, key, value) {
  const [box, name] = split(key);
  const craft = (s.craft ??= {});
  const where = box ? (craft.fx ??= {}) : craft;
  if (value === undefined) delete where[name];
  else where[name] = value;
  if (craft.fx && !Object.keys(craft.fx).length) delete craft.fx;
  if (!Object.keys(craft).length) delete s.craft;
  return s;
}
/** A copy whose craft can be changed without touching the original. */
export const cloneCraft = (s) => (s.craft ? { ...s, craft: { ...s.craft, ...(s.craft.fx && { fx: { ...s.craft.fx } }) } } : { ...s });

/** Turn the second engine on or off. Off, the sound is again the one of the first engine; its effects stay. */
export function setMotor(s, on) {
  const { fx } = s.craft ?? {};
  if (on) s.craft = { ...s.craft, v: MOTOR };
  else if (fx) s.craft = { fx };
  else delete s.craft;
  return s;
}
export const usesFx = (s, name) => (s?.craft?.fx?.[name] ?? 0) >= 0.005;
