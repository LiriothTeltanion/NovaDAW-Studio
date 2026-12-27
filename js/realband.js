// «Tocada de verdad»: swaps the synthetic sounds of a song for recorded instruments that do the same job.
// Notes, faders and effects stay; every recorded sound was levelled like the one it replaces.
import { libraryEntry } from './library/bank.js';
import { LIBRARY_PRESETS } from './library/presets.js';
import { setTrackPreset, SYNTH_PRESETS } from './genres.js';
import { MIC_SPEC } from './project.js';

export const KITS = [['bateria-estudio', 'Natural de estudio'], ['bateria-oxido', 'Rock con cuerpo'], ['bateria-salvaje', 'Agresiva'], ['bateria-marcha', 'Escobillas y marcha']];

/** Recorded sound for a track, or null when a synth is what the part asks for. */
function standIn(t) {
  const name = `${t.name} ${SYNTH_PRESETS[t.preset]?.name ?? ''}`.toLowerCase();
  const dirty = (t.fx.amp ?? 0) > 0.3 || t.preset === 'guitarHigh' || t.preset === 'chug';
  if (t.kind === 'bass') return /808|sub|reese|sinte|graver|roto|desliza/.test(name) || /^(graveLargo|graveDesliza|graveRoto|bassDark|reese|acid)/.test(t.preset ?? '') ? null : dirty ? 'lib-bajo-metal' : 'lib:bajo-pua';
  if (t.kind === 'guitar') return /solo|melod|lead/.test(name) || t.preset === 'guitarLead' ? 'lib-gtr-solista' : /limpia|clean/.test(name) ? 'lib-gtr-cristal' : 'lib-gtr-crujido';
  if (t.kind === 'acoustic') return /limpia|el[eé]ctrica/.test(name) ? 'lib-gtr-cristal' : 'lib-gtr-caja';
  if (t.kind === 'strings') return 'lib-cuerdas-epicas';
  if (/piano/.test(name)) return 'lib:piano';
  if (/[oó]rgano|organ/.test(name)) return 'lib:organo';
  if (/flauta|flute/.test(name)) return 'lib:flauta';
  if (/cuerdas|violin/.test(name)) return 'lib-cuerdas-epicas';
  if (/vibr[aá]fono/.test(name)) return 'lib:vibrafono';
  if (/marimba/.test(name)) return 'lib:marimba';
  if (/kalimba/.test(name)) return 'lib:kalimba';
  if (/metales|trompeta|brass/.test(name)) return 'lib:trompeta';
  if (/saxo|sax/.test(name)) return 'lib:saxo';
  return null;
}

/** Mutates `p`. @returns {{ changed: string[], kept: string[] }} track names */
export function playForReal(p, { kit = 'bateria-estudio', drums = true, instruments = true } = {}) {
  const changed = [];
  const kept = [];
  const { pieces } = libraryEntry(kit);
  const others = ['percusion-latina', 'palmadas'].map((id) => [id, libraryEntry(id)?.pieces ?? {}]);
  for (const t of p.tracks) {
    if (t.id.startsWith('orq-')) continue; // the orchestra is recorded already
    if (t.type === 'drum' && drums) {
      const from = [[kit, pieces], ...others].find(([, list]) => list[t.kind] || Object.values(list).some((x) => x.kind === t.kind));
      if (!from || t.drumParams.sample) { kept.push(t.name); continue; }
      const [id, list] = from;
      const piece = list[t.kind] ? t.kind : Object.keys(list).find((x) => list[x].kind === t.kind);
      Object.assign(t.drumParams, { kit: id, ...Object.fromEntries(Object.entries(MIC_SPEC).map(([k, v]) => [k, v[2]])), tune: 0, humanTime: Math.max(4, t.drumParams.humanTime ?? 0), humanVel: Math.max(0.12, t.drumParams.humanVel ?? 0) });
      if (piece === t.kind) delete t.drumParams.piece;
      else t.drumParams.piece = piece;
      changed.push(t.name);
    } else if (t.type === 'synth' && t.kind !== 'voice' && instruments && t.synth.engine !== 'library') {
      const id = standIn(t);
      if (!id || !LIBRARY_PRESETS[id]) { kept.push(t.name); continue; }
      const { octave } = t.synth;
      setTrackPreset(t, id);
      t.synth.octave = octave ?? 0;
      changed.push(t.name);
    }
  }
  return { changed, kept };
}
