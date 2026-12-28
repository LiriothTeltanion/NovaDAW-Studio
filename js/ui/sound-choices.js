// The fine choices of a sound format: depth, rate and size. The same in «Exportar» and in «Convertir audio».
import { depthsFor, hasDepth, hasRate, MP3_CHOICES, RATES } from '../audio/formats.js';
import { el, select } from './controls.js';

const known = (list, value, fallback) => (list.some(([id]) => id === value) ? value : fallback);

export function soundChoices(app, format, redraw, key) {
  const { bits, rate, kbps } = soundChoices.read(app, format);
  const one = (label, options, value, field) => select({ label, className: 'inline', options, value, key: `${key}:${field}`, onChange: (v) => { app.ui[field] = Number(v); app.saveUi(); redraw(); } });
  return el('div', 'row-wrap sound-choices',
    hasDepth(format) && one('Calidad', depthsFor(format), bits, 'exportBits'),
    format === 'mp3' && one('Tamaño', MP3_CHOICES, kbps, 'exportKbps'),
    hasRate(format) && one('Frecuencia', RATES, rate, 'exportRate'));
}

/** What is chosen, kept inside what the format allows. */
soundChoices.read = ({ ui }, format) => ({
  bits: known(depthsFor(format), ui.exportBits, 24),
  rate: known(RATES, ui.exportRate, 48000),
  kbps: known(MP3_CHOICES, ui.exportKbps, 320),
});
