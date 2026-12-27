// Knobs bound to one field of the project, shared by the inspector, the mixer and the sound panel.
import { FX_FILTERS, FX_SPEC, MASTER_SPEC, MIXER_SPEC, trackOf } from '../project.js';
import { fmt, knob } from './controls.js';

/** Knob for spec[key]; `where` finds the object that holds the value inside a project. */
export function specKnob(app, spec, key, label, where, format, options = {}) {
  const [min, max, def] = spec[key];
  return knob({ label, min, max, def: options.def ?? def, value: where(app.project)[key] ?? options.def ?? def, format, onInput: (v) => { app.live((p) => { where(p)[key] = v; }); options.after?.(); }, ...options });
}
export const FILTER_NAMES = { off: 'Apagado', lowpass: 'Paso bajo', highpass: 'Paso alto', bandpass: 'Paso banda', notch: 'Rechazo de banda' };
export const filterOptions = (list = FX_FILTERS) => list.map((f) => [f, FILTER_NAMES[f]]);

export function mixerKnob(app, id, key, label, format, options) {
  return specKnob(app, MIXER_SPEC, key, label, (p) => trackOf(p, id).mixer, format, { key: `mix:${id}:${key}:${options?.scope ?? ''}`, ...options });
}
export function fxKnob(app, id, key, label, format, options) {
  return specKnob(app, FX_SPEC, key, label, (p) => trackOf(p, id).fx, format, { key: `fx:${id}:${key}:${options?.scope ?? ''}`, ...options });
}
export function masterKnob(app, key, label, format, options) {
  return specKnob(app, MASTER_SPEC, key, label, (p) => p.master, format, { key: `master:${key}`, ...options });
}
export const MIX = {
  volume: ['Volumen', fmt.gain], pan: ['Paneo', fmt.pan], reverb: ['Reverb', fmt.pct], delay: ['Eco', fmt.pct],
  low: ['Graves', fmt.db], mid: ['Medios', fmt.db], high: ['Agudos', fmt.db], duck: ['Hueco al bombo', fmt.pct],
};
