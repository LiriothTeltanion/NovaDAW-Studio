// Puts the manual together: one map of pages, the reading order and the words that link to the glossary.
import { CHAPTERS, PARTS_OF_MANUAL } from './chapters.js';
import { MUSIC_TERMS } from './glossary-music.js';
import { SOUND_TERMS } from './glossary-sound.js';
import { RECIPES } from './recipes.js';
import { fold } from './text.js';

export const TERM_GROUPS = [
  ['armonia', 'Notas y armonía'], ['ritmo', 'Ritmo'], ['forma', 'Forma de la canción'], ['bateria', 'Batería y estilos'], ['orquesta', 'Orquesta'],
  ['sintesis', 'Sonido y síntesis'], ['mezcla', 'Mezcla'], ['grabacion', 'Grabación'], ['samples', 'Samples'], ['estudio', 'Estudio y archivos'],
];
export const RECIPE_GROUPS = [...new Set(RECIPES.map((r) => r.group))];

export const TERMS = [...MUSIC_TERMS, ...SOUND_TERMS]
  .map(([id, name, group, text, here, links, words = '', drawing = null]) => ({ id, name, group, text, here, links, words, drawing }))
  .sort((a, b) => a.name.localeCompare(b.name, 'es'));

const partOf = (id) => PARTS_OF_MANUAL.find((p) => p.id === id);
/** id → { id, type, title, crumbs, item, number? } */
export const PAGES = new Map([
  ...CHAPTERS.map((c, i) => [c.id, { id: c.id, type: 'chapter', title: c.title, number: i + 1, crumbs: [partOf(c.part).title], item: c }]),
  ['recetas', { id: 'recetas', type: 'recipes', title: 'Recetas', crumbs: [] }],
  ...RECIPES.map((r) => [r.id, { id: r.id, type: 'recipe', title: r.title, crumbs: ['Recetas', r.group], item: r }]),
  ['glosario', { id: 'glosario', type: 'glossary', title: 'Glosario', crumbs: [] }],
  ...TERMS.map((t) => [t.id, { id: t.id, type: 'term', title: t.name, crumbs: ['Glosario', TERM_GROUPS.find((g) => g[0] === t.group)[1]], item: t }]),
]);
/** Reading order for «Anterior» and «Siguiente». */
export const ORDER = ['inicio', ...PAGES.keys()];
export const titleOf = (id) => PAGES.get(id)?.title ?? id;

// Words so common that a link on them would be noise.
const PLAIN_WORDS = new Set(['nota', 'modo', 'mayor', 'menor', 'frase', 'grado', 'paso', 'cuenta', 'registro', 'final', 'caida', 'local', 'version', 'proyecto', 'energia', 'intro', 'verso', 'coro', 'puente', 'drop', 'contraste', 'atajo', 'variacion', 'grupo', 'referencia', 'margen', 'corte', 'metal', 'trap', 'house', 'audio', 'mezcla', 'patron', 'clip', 'seccion', 'arreglo', 'bajo', 'eco', 'seco y mojado', 'operador', 'distancia al microfono', 'aro', 'kit', 'bucle', 'daw', 'azar', 'letra', 'pico', 'motivo', 'lead', 'silaba', 'rima', 'capas de fuerza', 'transicion', 'relleno', 'caja', 'tonica', 'ancho (q)', 'al reves', 'subir al maximo', 'mando grande (macro)', 'al unisono', 'sonido (preset)', 'oirte mientras grabas', 'grabar', 'bateria', 'fuerza (velocity)', 'automatizacion', 'afinacion', 'melodia', 'acorde']);
const plural = (w) => (/[aeiouáéó]$/.test(w) ? `${w}s` : /z$/.test(w) ? `${w.slice(0, -1)}ces` : `${w}es`);
const EXTRA_WORDS = [['sidechain', 'hueco-g'], ['BPM', 'tempo'], ['dB', 'db'], ['decibelios', 'db'], ['armónicos', 'armonicos'], ['compases', 'compas'], ['transponen', 'transponer'], ['subgraves', 'sub'], ['unísono', 'unisono-o'], ['envolventes', 'envolvente'], ['trocea', 'trocear'], ['inversiones', 'inversion'], ['tríadas', 'triada']];
/** Words that become links the first time they appear on a page, longest first. */
export const LINK_WORDS = [
  ...TERMS.filter((t) => !PLAIN_WORDS.has(fold(t.name)) && !t.name.includes('(')).flatMap((t) => [[t.name, t.id], [plural(t.name), t.id]]),
  ...EXTRA_WORDS,
].sort((a, b) => b[0].length - a[0].length);

/** Texts of a chapter one after another, for the search, the tests and the «appears in» list. */
export function textsOf(page) {
  const x = page.item;
  if (!x) return [];
  if (page.type === 'term') return [x.text, x.here];
  if (page.type === 'recipe') return [x.result, x.needs, ...x.steps, x.listen, x.vary];
  return [x.what, x.when, ...x.sections.flatMap((s) => [s.t, s.p, ...(s.steps ?? []), ...(s.list ?? []), ...(s.table?.rows.flat() ?? []), s.tip, s.oops])].filter(Boolean);
}
