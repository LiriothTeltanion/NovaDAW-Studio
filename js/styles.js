// Everything that can start a song, in one list: hand-written templates and generated variants, with their pictures.
import { createEmptyProject, lyricText, normalizeProject } from './project.js';
import { findGenre, generateFromGenre, GENRES } from './genres.js';
import { dressStyle } from './style-dress.js';
import { createFromTemplate, templateById, TEMPLATES } from './templates.js';
import { artOf } from './variants.js';

const FAMILY_COLOR = { metal: '#ff5d7a', rock: '#ff9b54', synthwave: '#ff7ab8', pop: '#8fd3ff', hiphop: '#a06bff', latin: '#ffc14d', reggae: '#7dd36f', house: '#5dffb0', techno: '#9ed0ff', dnb: '#ffe14d', soul: '#e8b98a', mundo: '#ffb36b', ambient: '#7ff0e0', orquesta: '#ffc27a' };
/** Family where each written template also belongs. */
const TEMPLATE_FAMILY = { altpop: 'pop', surreal: 'pop', emorap: 'hiphop', electronicore: 'metal', djent: 'metal', blackgaze: 'metal', synthwave: 'synthwave', altrock: 'rock', trap: 'hiphop', reggaeton: 'latin', poprock: 'rock', pop: 'pop', house: 'house', dnb: 'dnb', lofi: 'hiphop', ambient: 'ambient', epica: 'orquesta', camara: 'orquesta', misterio: 'orquesta', aventura: 'orquesta', cinehibrido: 'orquesta', directo: 'rock', jazznoche: 'soul', sinfometal: 'metal' };

export const STYLES = [
  ...TEMPLATES.map((t) => ({ id: `tpl:${t.id}`, template: t.id, family: TEMPLATE_FAMILY[t.id], name: t.name, desc: t.desc, bpm: t.bpm, key: t.key, mode: t.mode, color: t.color, scene: t.id, cover: `art/covers/${t.id}.webp` })),
  ...GENRES.flatMap((g) => g.subgenres.map((s) => ({ id: `var:${g.id}/${s.id}`, genreId: g.id, subId: s.id, family: g.id, name: s.name, desc: s.desc, bpm: s.bpm, key: s.key, mode: s.mode, color: FAMILY_COLOR[g.id], scene: artOf(s.id), cover: `art/fondos/min/${artOf(s.id)}.webp` }))),
];
export const FAMILIES = [...(TEMPLATES.some((t) => TEMPLATE_FAMILY[t.id] === 'orquesta') ? [{ id: 'orquesta', name: 'Orquesta y cine', color: FAMILY_COLOR.orquesta }] : []), ...GENRES.map((g) => ({ id: g.id, name: g.name, color: FAMILY_COLOR[g.id] }))];
export const styleById = (id) => STYLES.find((s) => s.id === id) ?? STYLES[0];

/** Build the song of a style. Generated variants change with `seed`; templates are always the same. */
export function buildStyle(style, { bpm, key, mode, seed = 1, name, levels } = {}) {
  if (style.template) return createFromTemplate(style.template, { bpm, key, mode, name });
  const p = generateFromGenre(createEmptyProject(), { genreId: style.genreId, subId: style.subId, key, mode, seed, bpm });
  p.name = name || `${findGenre(style.genreId, style.subId).sub.name}: idea nueva`;
  p.playMode = 'song';
  // Drums this style never plays would only be empty rows.
  p.tracks = p.tracks.filter((t) => t.type !== 'drum' || Object.values(p.patterns).some((x) => x.drums[t.id]?.some(Boolean)));
  p.clips = p.clips.filter((c) => p.tracks.some((t) => t.id === c.track));
  dressStyle(p, style.subId, levels);
  p.currentPattern = 'A';
  return normalizeProject(p);
}

/** Song from an idea card: the style's template with the idea's tempo and key, its hook in the lyrics and the rest as notes. */
export function buildIdea(idea) {
  const p = createFromTemplate(idea.style, { bpm: idea.bpm, key: idea.key, mode: idea.mode, name: idea.title });
  const main = ['Coro', 'Luz', 'Groove', 'Verso'].map((l) => p.lyricBook.find((b) => b.label === l)).find(Boolean) ?? p.lyricBook[0];
  if (main) main.text = idea.hook;
  const at = p.sections[0]?.start ?? 0;
  p.notes.unshift({ id: `n${Date.now().toString(36)}`, step: at, text: `${idea.pitch} Prueba: ${idea.twist}`.slice(0, 280), done: false });
  return p;
}

/** Picture that goes with an open song, or null when it has no style. */
export function sceneOf(p) {
  if (p.subgenre) return artOf(p.subgenre);
  return templateById(p.genre) ? p.genre : null;
}
export const songText = lyricText;
