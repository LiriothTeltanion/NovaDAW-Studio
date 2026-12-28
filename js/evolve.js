// Turning one sound into another: directions a musician would ask for («más oscuro», «más corto»), the blend of
// two sounds and the dress of the second engine for the invented ones. Pure functions over plain settings.
import { cloneCraft, craftSpec, DOUBLES, isCraftKey, isCrafted, MODS, normalizeCraft, readCraft, writeCraft } from './craft.js';
import { ENGINE_SPEC } from './engines.js';
import { LAYER_ENGINES, normalizeHz } from './horizonte.js';
import { normalizeFm } from './operador.js';
import { defaultSynth, normalizeLayerSound, SYNTH_SPEC, VOICE_SPEC } from './project.js';
import { clamp } from './util.js';

const specFor = (engine, key) => (isCraftKey(key) ? craftSpec(key) : (engine === 'vocal' ? VOICE_SPEC[key] : ENGINE_SPEC[engine]?.[key]) ?? SYNTH_SPEC[key]);
const heard = (spec) => spec[0] > 0 && spec[1] / spec[0] > 8; // times and frequencies are even to the ear on a log scale

/** What each direction moves: a factor («×») or an addition («+»). The opposite direction undoes it. */
const WAYS = {
  oscuro: { '×': { cutoff: 0.6, fmIndex: 0.82, index: 0.75 }, '+': { envAmount: -0.05, hardness: -0.14, color: -0.18, brightness: -0.18, noise: -0.03, 'craft.velTone': -0.05, 'craft.fx.roomTone': -0.14, 'craft.fx.warmTone': -0.12, 'craft.fx.echoTone': -0.1 } },
  ancho: { '×': { detune: 1.35 }, '+': { spread: 0.16, width: 0.22, double: 0.2, 'craft.uniWide': 0.2, 'craft.fx.wide': 0.18, 'craft.fx.room': 0.05 } },
  corto: { '×': { decay: 0.6, release: 0.55, filterDecay: 0.65, attack: 0.55, ring: 0.65, fmTime: 0.65, indexDecay: 0.65, morphTime: 0.7, entry: 0.5, 'craft.fx.roomSize': 0.75 }, '+': { sustain: -0.18, 'craft.fx.room': -0.05 } },
  sucio: { '×': {}, '+': { drive: 0.14, grit: 0.16, fmFeedback: 0.2, breath: 0.12, 'craft.push': 0.18, 'craft.fx.warm': 0.16 } },
  movido: { '×': {}, '+': { morphEnv: 0.15, motion: 0.3, orbitSize: 0.2, 'craft.drift': 0.15 } },
};
/** [direction, name, sign] in the order the panel shows them. */
export const DIRECTIONS = [
  ['oscuro', 'Más oscuro', 1], ['oscuro', 'Más brillante', -1], ['ancho', 'Más ancho', 1], ['ancho', 'Más centrado', -1], ['corto', 'Más corto', 1],
  ['corto', 'Más largo', -1], ['sucio', 'Más sucio', 1], ['sucio', 'Más limpio', -1], ['movido', 'Más vivo', 1], ['movido', 'Más quieto', -1],
];

function copy(s) {
  const out = cloneCraft(s);
  if (s.fm) out.fm = structuredClone(s.fm);
  if (s.hz) out.hz = structuredClone(s.hz);
  if (out.craft?.mods) out.craft.mods = structuredClone(out.craft.mods);
  return out;
}

/** The sound a step further in one direction; `amount` below zero goes the other way. */
export function steer(synth, way, amount = 1) {
  const s = copy(synth);
  const crafted = isCrafted(s);
  const move = (key, change) => {
    const spec = specFor(s.engine ?? 'subtractive', key);
    if (!spec || (isCraftKey(key) ? !crafted && !key.startsWith('craft.fx.') : s[key] === undefined)) return;
    const now = isCraftKey(key) ? readCraft(s, key) : s[key];
    const next = clamp(change(now), spec[0], spec[1], spec[2]);
    if (!isCraftKey(key)) s[key] = next;
    else writeCraft(s, key, next === spec[2] ? undefined : next);
  };
  for (const [key, k] of Object.entries(WAYS[way]['×'])) move(key, (v) => v * k ** amount);
  for (const [key, d] of Object.entries(WAYS[way]['+'])) {
    // The tone of an effect that is off is nobody's business.
    const effect = /^craft\.fx\.(room|echo|warm)Tone$/.exec(key)?.[1];
    if (effect && !(readCraft(s, `craft.fx.${effect}`) > 0)) continue;
    if (key === 'morphEnv') move(key, (v) => v + d * amount * (v < 0 ? -1 : 1)); else move(key, (v) => v + d * amount);
  }
  if (way === 'ancho' && crafted && DOUBLES.includes(s.engine ?? 'subtractive')) move('craft.uni', (v) => Math.round(v + Math.sign(amount)));
  if (way === 'movido' && crafted) {
    const mods = [...(s.craft.mods ?? [])];
    const i = mods.findIndex((m) => m.from === 'lfo2');
    if (i >= 0) mods[i] = { ...mods[i], amount: clamp(mods[i].amount * (amount > 0 ? 1.4 : 0.6), -1, 1, 0) };
    else if (amount > 0 && mods.length < MODS) mods.push({ from: 'lfo2', to: 'cutoff', amount: 0.14 });
    if (mods.length) s.craft.mods = mods;
  }
  const craft = normalizeCraft(s.craft);
  if (craft) s.craft = craft; else delete s.craft;
  return s;
}

const lerp = (a, b, x, spec) => (spec && heard(spec) && a > 0 && b > 0 ? a * (b / a) ** x : a + (b - a) * x);
/** Mixes two values of the same shape: numbers slide, everything else jumps in the middle. */
function weave(a, b, x) {
  if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, x);
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.map((v, i) => weave(v, b[i], x));
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) return Object.fromEntries(Object.keys({ ...a, ...b }).map((k) => [k, a[k] === undefined ? b[k] : b[k] === undefined ? a[k] : weave(a[k], b[k], x)]));
  return structuredClone(x < 0.5 ? a : b);
}
function blendCraft(a, b, x) {
  if (!a.craft && !b.craft) return undefined;
  const out = {};
  if (isCrafted(x < 0.5 ? a : b)) {
    out.v = 2;
    for (const key of ['drift', 'glide', 'uni', 'uniWide', 'push', 'velTone', 'track', 'body', 'lfo2Rate', 'lfo2Fade', 'envA', 'envD', 'envS', 'envR', 'wheel', 'press']) out[key] = lerp(readCraft(a, `craft.${key}`), readCraft(b, `craft.${key}`), x, craftSpec(`craft.${key}`));
    const near = (x < 0.5 ? a : b).craft;
    for (const key of ['filter', 'lfo2Wave', 'lfo2Sync', 'solo']) if (near[key] !== undefined) out[key] = near[key];
    const rows = new Map();
    for (const [s, k] of [[a, 1 - x], [b, x]]) for (const m of s.craft?.mods ?? []) {
      const id = `${m.from}>${m.to}>${m.via ?? ''}`;
      rows.set(id, { ...m, amount: (rows.get(id)?.amount ?? 0) + m.amount * k });
    }
    out.mods = [...rows.values()].filter((m) => Math.abs(m.amount) > 0.01).sort((p, q) => Math.abs(q.amount) - Math.abs(p.amount)).slice(0, MODS);
  }
  const fx = {};
  for (const key of ['warm', 'warmTone', 'wide', 'wideRate', 'echo', 'echoBack', 'echoTone', 'echoWow', 'room', 'roomSize', 'roomTone', 'out']) fx[key] = lerp(readCraft(a, `craft.fx.${key}`), readCraft(b, `craft.fx.${key}`), x, craftSpec(`craft.fx.${key}`));
  for (const [key, amount] of [['warmType', 'warm'], ['echoTime', 'echo'], ['roomType', 'room']]) {
    const from = readCraft(a, `craft.fx.${amount}`) * (1 - x) >= readCraft(b, `craft.fx.${amount}`) * x ? a : b; // the one that is heard more
    if (from.craft?.fx?.[key]) fx[key] = from.craft.fx[key];
  }
  out.fx = fx;
  return normalizeCraft(out);
}

const engineOf = (s) => s.engine ?? 'subtractive';
/** Two sounds can be mixed when they come from the same instrument, or when both fit in a layer of «Horizonte». */
export const canBlend = (a, b) => engineOf(a) === engineOf(b) || [a, b].every((s) => LAYER_ENGINES.includes(engineOf(s)));

/** The sound that lies between two: at 0 it is `a`, at 1 it is `b`. Different instruments become two layers. */
export function blend(a, b, x) {
  if (!canBlend(a, b)) return null;
  if (engineOf(a) !== engineOf(b)) return layered(a, b, x);
  const out = copy(x < 0.5 ? a : b);
  for (const key of Object.keys({ ...a, ...b })) {
    if (key === 'craft' || key === 'fm' || key === 'hz') continue;
    if (typeof a[key] === 'number' && typeof b[key] === 'number') out[key] = lerp(a[key], b[key], x, specFor(engineOf(a), key));
  }
  for (const key of ['voices', 'octave', 'osc2Semi']) if (typeof out[key] === 'number') out[key] = Math.round(out[key]);
  // Half a ratio is out of tune: the pitches of the metal jump instead of sliding.
  if (engineOf(a) === 'prisma') for (const key of ['ratio', 'ratio2']) out[key] = (x < 0.5 ? a : b)[key] ?? out[key];
  if (a.fm && b.fm) {
    const fm = weave(a.fm, b.fm, x);
    const near = (x < 0.5 ? a : b).fm;
    fm.ops?.forEach((op, i) => { for (const key of ['ratio', 'fine', 'hz', 'fixed', 'wave']) if (near.ops[i][key] !== undefined) op[key] = near.ops[i][key]; });
    out.fm = normalizeFm(fm);
  }
  if (a.hz && b.hz) out.hz = normalizeHz(structuredClone((x < 0.5 ? a : b).hz), normalizeLayerSound);
  const craft = blendCraft(a, b, x);
  if (craft) out.craft = craft; else delete out.craft;
  return out;
}
function layered(a, b, x) {
  const layer = (s, share) => { const { craft, ...sound } = copy(s); return { on: true, level: clamp(Math.cos((share * Math.PI) / 2), 0, 1, 0.7), sound: normalizeLayerSound(sound) }; };
  const out = { ...defaultSynth(), engine: 'horizonte', cutoff: 14000, resonance: 0.5, envAmount: 0, attack: 0.002, sustain: 1, release: Math.max(a.release ?? 0.3, b.release ?? 0.3), orbitX: 0, orbitY: 0, orbitSize: 0, orbitRate: 0.1, motion: 1, entry: 1 };
  out.hz = normalizeHz({ layers: [layer(a, x), layer(b, 1 - x), { on: false }, { on: false }] }, normalizeLayerSound);
  const craft = blendCraft({ craft: a.craft?.fx && { fx: a.craft.fx } }, { craft: b.craft?.fx && { fx: b.craft.fx } }, x);
  if (craft) out.craft = craft;
  return out;
}

const range = (random, a, b) => a + (b - a) * random();
const oneOf = (random, list) => list[Math.floor(random() * list.length)];
/** Second engine for an invented sound: filter, life, hands and room that suit its family. */
export function dress(synth, cat, random = Math.random) {
  const low = cat === 'bass';
  const long = cat === 'pad' || cat === 'hits';
  const craft = {
    v: 2, drift: range(random, 0.12, long ? 0.7 : 0.4), velTone: range(random, 0.35, 0.85), track: low ? 0 : range(random, 0, 0.4),
    ...(synth.cutoff !== undefined && !['guitar', 'pluck', 'vocal'].includes(synth.engine) && { filter: oneOf(random, low ? ['escalera', 'escalera', 'acido', 'limpio'] : long ? ['limpio', 'escalera', 'fase', 'limpio'] : ['escalera', 'limpio', 'escalera', 'vocal']) }),
    push: random() < 0.4 ? range(random, 0.1, 0.5) : 0,
    mods: [], fx: { warm: range(random, 0, 0.35) },
  };
  if (cat === 'lead' || cat === 'brass') { craft.mods.push({ from: 'lfo2', to: 'pitch', amount: range(random, 0.1, 0.22), via: 'rueda' }, { from: 'presion', to: 'cutoff', amount: 0.3 }); craft.lfo2Rate = range(random, 4.6, 6); }
  else if (long) { craft.mods.push({ from: 'lfo2', to: oneOf(random, ['cutoff', 'pan', 'shape']), amount: range(random, 0.1, 0.35) }); craft.lfo2Rate = range(random, 0.05, 0.6); craft.lfo2Wave = oneOf(random, ['sine', 'random', 'triangle']); }
  else craft.mods.push({ from: 'azar', to: 'pan', amount: range(random, 0, 0.35) }, { from: 'rueda', to: 'cutoff', amount: 0.4 });
  if (low) { craft.solo = random() < 0.5; craft.fx.warm = range(random, 0.1, 0.5); craft.fx.warmType = oneOf(random, ['cinta', 'valvula']); }
  else {
    craft.fx.room = range(random, 0.1, long ? 0.6 : 0.3);
    craft.fx.roomType = oneOf(random, long ? ['catedral', 'abismo', 'placa'] : ['placa', 'sala']);
    craft.fx.roomSize = long ? range(random, 3, 7) : range(random, 0.8, 2.4);
    if (random() < 0.4) { craft.fx.echo = range(random, 0.12, 0.35); craft.fx.echoTime = oneOf(random, ['1/8', '1/8.', '1/4']); }
    if (random() < 0.4) craft.fx.wide = range(random, 0.15, 0.5);
  }
  synth.craft = normalizeCraft(craft);
  return synth;
}
