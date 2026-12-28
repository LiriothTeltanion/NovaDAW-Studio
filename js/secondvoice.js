// A second voice made from the first one: the same recording on other notes of the key, in its own track.
import { MAX_TRACKS, trackOf } from './project.js';
import { snapToScale } from './theory.js';
import { cent, normalizeFix, REACH } from './tune.js';
import { clamp, uid } from './util.js';

export const VOICES = [
  ['third', 'Tercera arriba', 2, 'La que más se usa en estribillos.'],
  ['thirdDown', 'Tercera abajo', -2, 'Da cuerpo sin tapar la voz principal.'],
  ['fifth', 'Quinta arriba', 4, 'Abierta y épica.'],
  ['octave', 'Octava abajo', -7, 'Peso, casi un susurro grave.'],
];
/** Walk along the scale: a third up from «do» is «mi», from «re» is «fa». */
export function alongScale(pitch, degrees, key, mode) {
  let at = snapToScale(Math.round(pitch), key, mode);
  const dir = Math.sign(degrees);
  for (let i = 0; i < Math.abs(degrees); i++) { at += dir; while (snapToScale(at, key, mode) !== at) at += dir; }
  return at;
}
/** The same words sung on other notes of the key. */
export const secondVoice = (notes, degrees, key, mode) => notes.map((n) => {
  const goal = alongScale(n.midi + n.by, degrees, key, mode);
  return { a: n.a, b: n.b, midi: n.midi, by: cent(clamp(goal - n.midi, -REACH, REACH)), flat: Math.max(n.flat, 0.3) };
});
/** A new track under the one that sings, with the same recording on other notes. @returns {string | null} its id */
export function addSecondVoice(p, clipId, take, notes, id) {
  const c = p.clips.find((x) => x.id === clipId);
  const lead = c && trackOf(p, c.track);
  const [, name, degrees] = VOICES.find((v) => v[0] === id) ?? [];
  if (!lead || !name || p.tracks.length >= MAX_TRACKS) return null;
  const t = structuredClone(lead);
  t.id = uid('t');
  t.name = `${lead.name.slice(0, 22)} · ${name.toLowerCase()}`;
  delete t.frozen;
  t.mixer.volume *= 0.55;
  t.mixer.solo = false;
  t.mixer.pan = clamp(lead.mixer.pan + (degrees > 0 ? 0.35 : -0.35), -1, 1);
  p.tracks.splice(p.tracks.indexOf(lead) + 1, 0, t);
  const made = { ...structuredClone(c), id: uid('c'), track: t.id, active: take, takes: [take] };
  delete made.comp;
  made.fix = normalizeFix({ [take]: { notes: secondVoice(notes, degrees, p.key, p.mode), marks: c.fix?.[take]?.marks ?? [] } }, [take]);
  p.clips.push(made);
  return t.id;
}
