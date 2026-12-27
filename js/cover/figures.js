// Instrument that represents a song on its cover, cut from the photographs of the hall of musicians.
import { CATALOG } from '../library/catalog.js';
import { FIGURE_BOXES, figureOf as photoOf } from '../ui/plugins/figures.js';
import { canvasOf } from './paint.js';

const OF_KIND = { guitar: 'solida', acoustic: 'archtop', keys: 'piano', strings: 'violines', bass: 'bajo-vintage', lead: 'saxo', bells: 'glockenspiel', pad: 'organo' };
const cuts = new Map();

export async function figureOf(traits, image) {
  const entry = CATALOG.find((x) => x.id === traits.solo);
  const id = entry ? photoOf(entry) : OF_KIND[traits.parts.find((x) => OF_KIND[x.kind])?.kind] ?? 'solida';
  if (cuts.has(id)) return cuts.get(id);
  const [sheet, x, y, w, h] = FIGURE_BOXES[id];
  const img = await image(`art/figures/fig-${sheet}.webp`);
  if (!img) return null;
  const canvas = canvasOf(w, h);
  canvas.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
  const cut = { canvas, ratio: w / h };
  cuts.set(id, cut);
  return cut;
}
