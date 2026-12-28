// Cut-out photographs of instruments and microphones, six on each sheet, and which one stands for each recording.
import { makeCanvas, picture } from './scene.js';

/** id → [sheet, x, y, width, height] in pixels of the sheet, and how tall it stands beside the others (1 = a cello). */
const FIGURES = {
  violin: ['cuerdas', 179, 26, 155, 420, 0.78], viola: ['cuerdas', 674, 17, 186, 443, 0.84], chelo: ['cuerdas', 1198, 11, 163, 476, 1.02],
  contrabajo: ['cuerdas', 170, 523, 175, 487, 1.16], arpa: ['cuerdas', 632, 528, 260, 466, 1.16], violines: ['cuerdas', 1069, 592, 422, 326, 0.74],
  flauta: ['maderas', 214, 19, 85, 466, 0.92], flautin: ['maderas', 720, 19, 98, 466, 0.72], oboe: ['maderas', 1239, 16, 84, 468, 0.88],
  clarinete: ['maderas', 211, 531, 92, 465, 0.92], fagot: ['maderas', 710, 517, 146, 478, 1.08], saxo: ['maderas', 1165, 534, 201, 458, 0.96],
  trompa: ['metales', 68, 80, 414, 327, 0.62], trompeta: ['metales', 536, 65, 473, 290, 0.5], trombon: ['metales', 1039, 53, 462, 393, 0.78],
  tuba: ['metales', 97, 514, 300, 466, 0.9], 'saxo-alto': ['metales', 621, 518, 241, 461, 0.86], timbales: ['metales', 1037, 602, 474, 304, 0.78],
  piano: ['teclas', 55, 20, 409, 453, 1.08], 'piano-vertical': ['teclas', 553, 63, 420, 387, 0.92], clavecin: ['teclas', 1085, 25, 394, 443, 1.02],
  organo: ['teclas', 99, 536, 315, 445, 1.16], semihueca: ['teclas', 670, 527, 194, 457, 1], solida: ['teclas', 1192, 526, 173, 457, 1],
  'bajo-moderno': ['bajos', 192, 20, 145, 476, 1.06], 'bajo-vintage': ['bajos', 699, 13, 141, 482, 1.06], 'contrabajo-jazz': ['bajos', 1183, 12, 187, 489, 1.14],
  archtop: ['bajos', 158, 529, 197, 481, 1.02], marimba: ['bajos', 532, 649, 466, 266, 0.76], vibrafono: ['bajos', 1054, 642, 451, 275, 0.76],
  xilofono: ['mundo', 22, 103, 465, 335, 0.78], glockenspiel: ['mundo', 529, 164, 475, 201, 0.44], campanas: ['mundo', 1125, 17, 333, 466, 1.12],
  kalimba: ['mundo', 93, 561, 319, 419, 0.66], erhu: ['mundo', 688, 521, 168, 487, 0.94], citara: ['mundo', 1031, 663, 494, 243, 0.62],
  zither: ['propias', 26, 150, 458, 260, 0.6], 'dan-tranh': ['propias', 536, 178, 464, 228, 0.6], 'bajo-pua': ['propias', 1210, 12, 148, 480, 1.06],
  'bajo-rugido': ['propias', 165, 523, 186, 478, 1.06], 'bajo-clasico': ['propias', 680, 528, 176, 473, 1.04], 'hueca-oscura': ['propias', 1181, 528, 197, 474, 1.02],
  violas: ['secciones', 72, 70, 370, 369, 0.82], chelos: ['secciones', 580, 30, 376, 437, 1.02],
  'mic-lapiz': ['micros', 1189, 24, 69, 452, 1], 'mic-caja': ['micros', 226, 24, 114, 459, 1], 'mic-bombo': ['micros', 544, 32, 436, 450, 1], 'mic-par': ['micros', 1189, 24, 192, 452, 1],
  'mic-sala': ['micros', 116, 530, 292, 464, 1], 'mic-cinta': ['micros', 649, 528, 227, 470, 1], ocarina: ['micros', 1040, 608, 459, 302, 0.42],
};
export const FIGURE_BOXES = FIGURES;
export const FIGURE_IDS = Object.keys(FIGURES);
const ratio = (f) => f[3] / f[4];

/** Recording of the library → its photograph. A recording that is missing here takes the one of its family. */
const OF_INSTRUMENT = {
  'semihueca-brillante': 'semihueca', 'arpa-jazz': 'archtop', citara: 'zither',
};
const OF_FAMILY = { cuerdas: 'violines', maderas: 'clarinete', metales: 'trompeta', teclas: 'piano', guitarras: 'solida', bajos: 'bajo-vintage', laminas: 'marimba', percusion: 'timbales', mundo: 'kalimba' };
export const figureOf = (entry) => OF_INSTRUMENT[entry?.id] ?? (FIGURES[entry?.id] ? entry.id : OF_FAMILY[entry?.family] ?? 'piano');

const cuts = new Map();
/** A figure on its own canvas, once its sheet has arrived: { canvas, ratio, tall } or null. `done` runs when it is ready. */
export function figure(id, done) {
  const f = FIGURES[id];
  if (!f) return null;
  if (cuts.has(id)) return cuts.get(id);
  picture(`art/figures/fig-${f[0]}.webp`, (img) => {
    if (!img) return;
    if (!cuts.has(id)) {
      const c = makeCanvas(f[3], f[4]);
      c.getContext('2d').drawImage(img, f[1], f[2], f[3], f[4], 0, 0, f[3], f[4]);
      cuts.set(id, { canvas: c, ratio: ratio(f), tall: f[5] });
    }
    done?.();
  });
  return cuts.get(id) ?? null;
}
