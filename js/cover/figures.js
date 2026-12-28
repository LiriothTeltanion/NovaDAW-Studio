// Instrument that represents a song on its cover, cut from the photographs of the hall of musicians.
import { CATALOG } from '../library/catalog.js';
import { FIGURE_BOXES, figureOf as photoOf } from '../ui/plugins/figures.js';
import { canvasOf } from './paint.js';

const OF_KIND = { guitar: 'solida', acoustic: 'archtop', keys: 'piano', strings: 'violines', bass: 'bajo-vintage', lead: 'saxo', bells: 'glockenspiel', pad: 'organo' };
/** Relatives of each instrument, so that the same song can show another of its musicians. */
const KIN = { guitar: ['solida', 'semihueca', 'hueca-oscura', 'mic-cinta'], acoustic: ['archtop', 'arpa', 'chelo'], keys: ['piano', 'piano-vertical', 'organo', 'clavecin'], strings: ['violines', 'chelo', 'violin', 'violas', 'contrabajo'], bass: ['bajo-vintage', 'bajo-moderno', 'contrabajo-jazz', 'bajo-clasico'], lead: ['saxo', 'trompeta', 'clarinete'], bells: ['glockenspiel', 'vibrafono', 'campanas'], pad: ['organo', 'arpa'], voice: ['mic-cinta', 'mic-sala'] };
const cuts = new Map();

/** `turn` 0 is the instrument that leads; any other number walks through the ones that play. */
export async function figureOf(traits, image, turn = 0) {
  const entry = CATALOG.find((x) => x.id === traits.solo);
  const own = entry ? photoOf(entry) : OF_KIND[traits.parts.find((x) => OF_KIND[x.kind])?.kind] ?? 'solida';
  const kinds = [...new Set(traits.parts.map((x) => x.kind))].filter((k) => KIN[k]).slice(0, 4);
  const others = [own, ...kinds.flatMap((k) => KIN[k].slice(0, 3))];
  const id = turn ? others[turn % others.length] : own;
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
