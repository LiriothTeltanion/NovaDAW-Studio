// Writes the recorded instruments of the app, and the settings made with them, in the plain format of «Nova Sonoteca».
import { craftFxOf, ECHO_TIMES, isCrafted, ROOMS } from '../js/craft.js';
import { applyPreset, SYNTH_PRESETS } from '../js/genres.js';
import { CATALOG, FAMILIES } from '../js/library/bank.js';

const TIMES = ['1/16', '1/8', '1/8.', '1/4', '1/4.', '1/2'];
const PLACES = ['Sala', 'Placa', 'Catedral', 'Abismo'];
const SAME = { octave: 'octave', double: 'pair', seccion: 'section', legato: 'legato', attack: 'attack', decay: 'decay', sustain: 'sustain', release: 'release', velSens: 'velSens', level: 'level', cutoff: 'cutoff', resonance: 'resonance', body: 'body', air: 'air', drive: 'drive', lfoRate: 'lfoRate', lfoDepth: 'lfoDepth' };
const clean = (v) => String(Math.round(v * 1e4) / 1e4);
const plain = (text) => String(text ?? '').replace(/[|\n]/g, ' ');

export function recordedLine(id, trims = {}) {
  const preset = SYNTH_PRESETS[id];
  const entry = CATALOG.find((x) => x.id === preset.synth.lib);
  if (!entry) return null;
  const s = applyPreset(null, id);
  const arts = entry.arts?.length ? entry.arts : [{ id: 'normal', name: 'Normal' }];
  const set = [`instrumento=${entry.name}`, `toque=${Math.max(0, arts.findIndex((a) => a.id === s.art)) + 1}`, `lfoTarget=${s.lfoTarget === 'amp' ? 'Volumen' : 'Tono'}`];
  for (const [from, to] of Object.entries(SAME)) if (typeof s[from] === 'number') set.push(`${to}=${clean(s[from])}`);
  // «Fraseo» ties the notes of a line; the closest thing here is a gentle legato.
  if (s.fraseo > 0 && !s.legato) set.push(`legato=${clean(s.fraseo * 0.5)}`);
  if (isCrafted(s)) {
    const fx = craftFxOf(s);
    set.push(`echoTime=${TIMES[Math.max(0, ECHO_TIMES.indexOf(fx.echoTime))] ?? '1/8.'}`, `roomType=${PLACES[Math.max(0, ROOMS.indexOf(fx.roomType))] ?? 'Sala'}`);
    for (const key of ['warm', 'warmTone', 'wide', 'wideRate', 'echo', 'echoBack', 'echoTone', 'room', 'roomSize', 'roomTone']) set.push(`${key}=${clean(fx[key])}`);
  }
  if (preset.fx?.amp) set.push(`amp=${clean(preset.fx.amp)}`, 'room=0.08');
  set.push(`out=${clean(trims[id.replace(':', '-')] ?? 0)}`);
  const family = FAMILIES.find?.((f) => f.id === entry.family)?.name ?? FAMILIES[entry.family]?.name ?? FAMILIES[entry.family] ?? entry.family;
  return [id.replace(':', '-'), plain(preset.name), plain(family), plain(preset.made ? `Hecho con ${entry.name}` : entry.desc), set.join(';'), entry.family].join('|');
}
export const allRecorded = (trims) => Object.keys(SYNTH_PRESETS).filter((id) => SYNTH_PRESETS[id].synth.engine === 'library').sort((a, b) => Number(a.startsWith('lib-')) - Number(b.startsWith('lib-'))).map((id) => recordedLine(id, trims)).filter(Boolean);
