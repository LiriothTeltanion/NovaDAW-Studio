// Words to find a sound by. The banks of the second engine write theirs; the rest get the ones their settings say.
import { ALL_TAGS } from './banks/kit.js';

const FAMILY = { bass: ['oscuro'], brass: ['cine'], pad: ['largo'], hits: ['cine'], bells: ['brillante'], pluck: ['corto'] };
/** Tags of a sound: `{ tags?, cat, synth }`. */
export function tagsOf(sound) {
  if (sound.tags) return sound.tags;
  const s = sound.synth ?? {};
  const out = new Set(FAMILY[sound.cat]);
  const cutoff = s.cutoff ?? 1800;
  if (cutoff < 900) { out.add('oscuro'); out.delete('brillante'); } else if (cutoff > 6000) { out.add('brillante'); out.delete('oscuro'); } else if (cutoff < 2200 && sound.cat !== 'bass') out.add('cálido');
  if ((s.drive ?? 0) > 0.45 || (s.grit ?? 0) > 0.6 || (sound.fx?.amp ?? 0) > 0.6) { out.add('sucio'); out.add('agresivo'); } else if (!(s.drive > 0.1) && sound.cat !== 'guitar') out.add('limpio');
  if ((s.attack ?? 0) > 0.2) { out.add('suave'); out.add('largo'); out.delete('corto'); } else if ((s.sustain ?? 1) < 0.2 && (s.decay ?? 1) < 0.35) out.add('corto');
  if ((s.release ?? 0) > 1.2) out.add('largo');
  if ((s.width ?? 0) > 0.7 || (s.spread ?? 0) > 0.6) out.add('ancho');
  if ((s.lfoDepth ?? 0) > 0.15 || Math.abs(s.morphEnv ?? 0) > 0.5 || s.engine === 'horizonte') out.add('con movimiento');
  return ALL_TAGS.filter((x) => out.has(x));
}
const plain = (x) => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** Does a sound match every word typed and every tag picked? */
export function matches(sound, { text = '', tags = [] } = {}) {
  const own = tagsOf(sound);
  if (tags.some((x) => !own.includes(x))) return false;
  const hay = plain(`${sound.name} ${sound.desc ?? ''} ${own.join(' ')}`);
  return plain(text).split(/\s+/).every((w) => hay.includes(w));
}
