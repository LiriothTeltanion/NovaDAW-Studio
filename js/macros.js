// The big controls of every instrument: what each one moves, how to read it and set it, and what
// automation can do with them.
import { ENGINE_SPEC } from './engines.js';
import { FX_SPEC, SYNTH_SPEC, VOICE_SPEC } from './project.js';
import { clamp } from './util.js';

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
export function setMacro(t, macro, x) {
  const [, ...params] = macro;
  for (const p of params) {
    const [min, max] = specOf(t.synth.engine, p[0]);
    const value = clamp(at(p, x), min, max);
    if (p[0].startsWith('fx.')) t.fx[p[0].slice(3)] = value;
    else t.synth[p[0]] = value;
  }
}
/** A hand on a big control of a track: the same as `setMacro`, and «Grabar mandos» knows which one it was. */
export function turnMacro(t, macro, x) {
  setMacro(t, macro, x);
  const i = MACROS[engineOf(t)].indexOf(macro);
  hand = t.id && i >= 0 && macroOf(t, MACRO_PARAMS[i]) ? `${t.id}.${MACRO_PARAMS[i]}` : null;
}

// ---------- automation ----------

/** Automation knows them by their place, m1…m4: what each one is depends on the instrument of the track. */
export const MACRO_PARAMS = ['m1', 'm2', 'm3', 'm4'];
/** The classic synth leaves its engine out of the song. */
const engineOf = (t) => t.synth.engine ?? 'subtractive';
/** The macro behind an automation parameter of a track, or undefined. Voices and plugins have their own lists. */
export function macroOf(t, param) {
  if (t?.type !== 'synth' || !t.synth || ['vocal', 'vst'].includes(t.synth.engine)) return undefined;
  return MACROS[engineOf(t)]?.[MACRO_PARAMS.indexOf(param)];
}
/** Does it act on the whole track, like a pedal, and not on its notes? */
export const onTrack = (macro) => macro[1][0].startsWith('fx.');

const FILTER = ['cutoff', 'resonance'];
/** Values that each engine can change inside a note that is already sounding. The rest wait for the next note. */
const INSIDE = {
  subtractive: FILTER, neon: FILTER, pliegue: [...FILTER, 'morph'], grave: FILTER, prisma: [...FILTER, 'index'],
  madera: FILTER, niebla: FILTER, operador: [...FILTER, 'fmIndex'], horizonte: [...FILTER, 'orbitSize'],
};
/** When automation of a parameter is heard, for the panels; '' for the mixer, which always moves at once. */
export function heardWhen(t, param) {
  if (!t || t.type !== 'synth') return '';
  const macro = macroOf(t, param);
  if (macro) return movesInside(t, macro) ? 'Se mueve también dentro de cada nota.' : 'Cambia al empezar cada nota.';
  return param in t.synth ? 'Cambia al empezar cada nota.' : '';
}
export const movesInside = (t, macro) => onTrack(macro) || macro.slice(1).every(([key]) => INSIDE[engineOf(t)]?.includes(key));

/** Raw values behind a macro, to put them back exactly as they were. */
export const macroValues = (t, [, ...params]) => params.map(([key]) => (key.startsWith('fx.') ? t.fx[key.slice(3)] : t.synth[key]));
export function setMacroValues(t, [, ...params], values) {
  params.forEach(([key], i) => { (key.startsWith('fx.') ? t.fx : t.synth)[key.replace('fx.', '')] = values[i]; });
}

/** Synth settings with some macros at other positions ({ m1: 0…1 }). Where nothing moves, the sound keeps its own values. */
export function withMacros(t, positions) {
  const copy = { ...t, synth: { ...t.synth }, fx: { ...t.fx } };
  for (const [param, x] of Object.entries(positions)) {
    const macro = macroOf(t, param);
    if (macro && Math.abs(macroValue(t, macro) - x) > 1e-4) setMacro(copy, macro, x);
  }
  return copy.synth;
}

// ---------- the hand ----------

let hand = null;
/** Automation target of the big control moved since the last call: one gesture, however many values it drags. */
export function takeHand() {
  const target = hand;
  hand = null;
  return target;
}
