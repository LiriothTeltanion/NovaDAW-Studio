// Photographs of drum kits and where each piece stands in them. Pure data in 0–1 of the picture, plus the rule that
// decides which track of the song owns each piece.
import { pieceOf } from '../../drumkit.js';

const W = 1536;
const H = 1024;
/** Pixels of the photograph to shape: centre, half size, turn (radians) and, for shells, how round the corners are. */
const px = (cx, cy, rx, ry, turn = 0, corner = 0) => [cx / W, cy / H, rx / W, ry / H, turn, corner];
/** An outline of pixels x, y, x, y… for what is neither round nor square. The first six numbers are the box around it. */
const outline = (...p) => {
  const xs = p.filter((_, i) => i % 2 === 0);
  const ys = p.filter((_, i) => i % 2);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return [...px((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, 0.3), p.map((v, i) => v / (i % 2 ? H : W))];
};
const at = (x, y, size = 1) => [x / W, y / H, size];

/**
 * spot: kind (what it plays) · name · plate (a cymbal swings, a skin jumps) · pieces (recorded pieces that belong here)
 * · tune (for a new synthesized track) · twin (shares the track of its kind instead of asking for a new one)
 * · hit (a larger area to click than the one that moves) · tag (where its name goes) · shares (another spot with the
 * same object in the photograph) · kit (recorded kit that has it when the song's own does not).
 * mics: where each microphone stands when it is closest and when it is out of the picture.
 */
export const KIT_PICTURES = {
  'kit-estudio': {
    name: 'Estudio de madera', color: '#ffb25c', safe: [0.02, 0.05, 0.98, 0.93],
    spots: [
      { id: 'openhat', kind: 'openhat', plate: true, shape: px(144, 320, 102, 22), hit: px(144, 285, 104, 46, 0, 0.3) },
      { id: 'hat', kind: 'hat', plate: true, shape: px(144, 344, 102, 20), hit: px(144, 370, 104, 38, 0, 0.3) },
      { id: 'crash', kind: 'crash', plate: true, shape: px(358, 156, 162, 44, 0.18) },
      { id: 'ride', kind: 'ride', plate: true, shape: px(1227, 157, 232, 72, -0.17) },
      { id: 'tom2', kind: 'tom', name: 'Tom medio', shape: px(640, 334, 122, 96, 0, 0.3), pieces: ['tom-medio'], tune: 0 },
      { id: 'tom1', kind: 'tom', name: 'Tom agudo', shape: px(912, 336, 104, 84, 0, 0.3), pieces: ['tom', 'timbal-alto'], tune: 4 },
      { id: 'floor', kind: 'tom', name: 'Tom de suelo', shape: px(1198, 556, 142, 138, 0, 0.2), pieces: ['tom-suelo'], tune: -5 },
      { id: 'snare', kind: 'snare', shape: px(375, 524, 142, 70, 0, 0.35) },
      { id: 'kick', kind: 'kick', shape: px(764, 672, 242, 242) },
    ],
    mics: { cerca: [at(545, 800, 1), at(400, 960, 1.35)], aire: [at(768, 200, 1), at(768, 26, 0.72)], sala: [at(1130, 790, 0.95), at(1250, 965, 1.35)] },
  },
  'kit-metal': {
    name: 'Escenario rojo', color: '#ff4a4a', safe: [0.01, 0.07, 0.99, 0.9],
    spots: [
      { id: 'openhat', kind: 'openhat', plate: true, shape: px(103, 383, 88, 16), hit: px(103, 350, 92, 42, 0, 0.3) },
      { id: 'hat', kind: 'hat', plate: true, shape: px(103, 404, 88, 14), hit: px(103, 425, 92, 32, 0, 0.3) },
      { id: 'crash', kind: 'crash', plate: true, shape: px(226, 146, 148, 44, 0.24) },
      { id: 'crash2', kind: 'crash', name: 'Crash corto', plate: true, shape: px(419, 252, 138, 38, 0.18), pieces: ['crash-corto', 'crash-chispa'], tune: 4, twin: true },
      { id: 'ride', kind: 'ride', plate: true, shape: px(1272, 214, 214, 58, -0.25) },
      { id: 'tom1', kind: 'tom', name: 'Tom agudo', shape: px(640, 380, 104, 80, 0, 0.3), pieces: ['tom', 'timbal-alto'], tune: 4 },
      { id: 'tom2', kind: 'tom', name: 'Tom medio', shape: px(884, 380, 104, 80, 0, 0.3), pieces: ['tom-medio'], tune: 0 },
      { id: 'floor', kind: 'tom', name: 'Tom de suelo', shape: px(1199, 561, 120, 124, 0, 0.2), pieces: ['tom-suelo'], tune: -5 },
      { id: 'floor2', kind: 'tom', name: 'Segundo tom de suelo', shape: px(1411, 591, 98, 114, 0, 0.2), tune: -7, twin: true },
      { id: 'snare', kind: 'snare', shape: px(266, 536, 108, 54, 0, 0.35) },
      { id: 'kick', kind: 'kick', shape: px(566, 655, 186, 192) },
      { id: 'kick2', kind: 'kick', name: 'Segundo bombo', shape: px(950, 655, 186, 192), pieces: ['bombo-roto'], twin: true },
    ],
    mics: { cerca: [at(700, 800, 0.95), at(620, 965, 1.35)], aire: [at(768, 190, 1), at(768, 26, 0.72)], sala: [at(1200, 790, 0.95), at(1270, 965, 1.35)] },
  },
  'kit-vintage': {
    name: 'Sala de los setenta', color: '#ffc46b', safe: [0.02, 0.07, 0.98, 0.93],
    spots: [
      { id: 'openhat', kind: 'openhat', plate: true, shape: px(166, 320, 121, 19), hit: px(166, 284, 122, 48, 0, 0.3) },
      { id: 'hat', kind: 'hat', plate: true, shape: px(166, 343, 121, 16), hit: px(166, 372, 122, 40, 0, 0.3) },
      { id: 'crash', kind: 'crash', plate: true, shape: px(391, 149, 162, 43, 0.07) },
      { id: 'ride', kind: 'ride', plate: true, shape: px(1244, 154, 217, 60, -0.08) },
      { id: 'tom1', kind: 'tom', name: 'Tom agudo', shape: px(785, 299, 122, 100, 0, 0.3), pieces: ['tom', 'timbal-alto', 'tom-medio'], tune: 3 },
      { id: 'floor', kind: 'tom', name: 'Tom de suelo', shape: px(1175, 526, 160, 160, 0, 0.18), pieces: ['tom-suelo'], tune: -5 },
      { id: 'snare', kind: 'snare', shape: px(406, 452, 148, 77, 0, 0.35) },
      { id: 'kick', kind: 'kick', shape: px(776, 673, 236, 246) },
    ],
    mics: { cerca: [at(560, 800, 1), at(400, 960, 1.35)], aire: [at(640, 160, 1), at(640, 26, 0.72)], sala: [at(1130, 790, 0.95), at(1250, 965, 1.35)] },
  },
  'kit-electro': {
    name: 'Pads de neón', color: '#d56bff', safe: [0.02, 0.02, 0.96, 0.94],
    spots: [
      { id: 'hat', kind: 'hat', plate: true, shape: px(176, 361, 134, 45), hit: px(114, 361, 72, 52, 0, 0.4), tag: at(100, 420) },
      { id: 'openhat', kind: 'openhat', plate: true, shape: px(176, 361, 134, 45), hit: px(246, 361, 66, 52, 0, 0.4), tag: at(250, 306), shares: 'hat' },
      { id: 'crash', kind: 'crash', plate: true, shape: px(418, 118, 194, 78, 0.03) },
      { id: 'ride', kind: 'ride', plate: true, shape: px(1221, 118, 196, 78, -0.03) },
      { id: 'tom1', kind: 'tom', name: 'Tom agudo', shape: outline(598, 217, 738, 217, 793, 298, 738, 385, 600, 393, 537, 298), pieces: ['tom', 'timbal-alto'], tune: 4 },
      { id: 'tom2', kind: 'tom', name: 'Tom medio', shape: outline(894, 217, 1034, 217, 1089, 298, 1034, 387, 896, 385, 835, 298), pieces: ['tom-medio'], tune: 0 },
      { id: 'floor', kind: 'tom', name: 'Tom grave', shape: outline(1108, 431, 1285, 431, 1359, 540, 1285, 673, 1086, 683, 1023, 550), pieces: ['tom-suelo'], tune: -5 },
      { id: 'snare', kind: 'snare', shape: outline(378, 427, 552, 427, 621, 516, 557, 623, 374, 629, 305, 520) },
      { id: 'kick', kind: 'kick', shape: px(804, 628, 181, 184) },
    ],
    mics: { cerca: [at(610, 800, 1), at(480, 960, 1.35)], aire: [at(812, 160, 1), at(812, 26, 0.72)], sala: [at(1130, 790, 0.95), at(1250, 965, 1.35)] },
  },
  'kit-latino': {
    name: 'Terraza al atardecer', color: '#ff9a5c', safe: [0.03, 0.07, 0.97, 0.94],
    spots: [
      { id: 'crash', kind: 'crash', name: 'Plato', plate: true, shape: px(242, 162, 164, 45) },
      { id: 'tumba', kind: 'perc', name: 'Tumba', shape: outline(540, 272, 742, 272, 760, 285, 772, 400, 770, 520, 755, 640, 724, 780, 558, 780, 528, 640, 514, 520, 512, 400, 524, 285), pieces: ['tumba'], kit: 'percusion-latina' },
      { id: 'conga', kind: 'perc', name: 'Conga', shape: outline(812, 298, 990, 298, 1004, 318, 1020, 420, 1015, 540, 1000, 650, 975, 779, 821, 779, 800, 650, 786, 540, 784, 430, 798, 318), pieces: ['conga', 'conga-apagada', 'cuica'], kit: 'percusion-latina' },
      { id: 'bongo1', kind: 'perc', name: 'Bongó agudo', shape: outline(222, 384, 340, 380, 352, 400, 346, 440, 332, 510, 236, 510, 226, 440, 214, 405), pieces: ['bongo-alto'], kit: 'percusion-latina' },
      { id: 'bongo2', kind: 'perc', name: 'Bongó grave', shape: outline(368, 372, 490, 372, 502, 400, 494, 440, 482, 506, 374, 506, 364, 440, 356, 400), pieces: ['bongo-bajo'], kit: 'percusion-latina' },
      { id: 'cowbell', kind: 'cowbell', plate: true, shape: outline(1200, 246, 1330, 224, 1341, 228, 1339, 285, 1325, 285, 1204, 266), pieces: ['cowbell', 'agogo', 'agogo-bajo'], kit: 'percusion-latina' },
      { id: 'tom1', kind: 'tom', name: 'Timbal agudo', shape: px(1134, 383, 100, 64, 0, 0.3), pieces: ['timbal-alto', 'tom'], tune: 4, kit: 'percusion-latina' },
      { id: 'tom2', kind: 'tom', name: 'Timbal grave', shape: px(1347, 383, 104, 64, 0, 0.3), pieces: ['tom', 'tom-suelo'], tune: -2, kit: 'percusion-latina' },
      { id: 'maracas', kind: 'perc', name: 'Maracas', plate: true, shape: outline(167, 860, 180, 830, 215, 814, 270, 820, 300, 805, 345, 811, 390, 848, 402, 866, 480, 893, 495, 915, 480, 931, 430, 919, 409, 926, 400, 941, 370, 937, 300, 906, 250, 921, 200, 916, 172, 890), pieces: ['perc', 'cabasa', 'cascabel', 'pandereta'], kit: 'percusion-latina' },
      { id: 'guiro', kind: 'perc', name: 'Güiro', plate: true, shape: outline(951, 862, 985, 830, 1060, 811, 1160, 803, 1290, 811, 1345, 829, 1353, 880, 1330, 921, 1240, 923, 1234, 943, 976, 921, 976, 905, 990, 898, 960, 882), pieces: ['guiro', 'vibraslap', 'triangulo'], kit: 'percusion-latina' },
    ],
    mics: { cerca: [at(772, 800, 0.95), at(720, 965, 1.35)], aire: [at(840, 190, 1), at(840, 26, 0.72)], sala: [at(1290, 760, 0.95), at(1260, 965, 1.35)] },
  },
  'kit-marcial': {
    name: 'Nave de piedra', color: '#ffcf8a', safe: [0.03, 0.1, 0.97, 0.92],
    spots: [
      { id: 'crash', kind: 'crash', name: 'Platos', plate: true, shape: px(196, 291, 98, 100) },
      { id: 'hat', kind: 'hat', name: 'Plato pequeño', plate: true, shape: px(358, 332, 77, 77), hit: px(340, 332, 60, 78), tag: at(330, 418) },
      { id: 'openhat', kind: 'openhat', name: 'Plato abierto', plate: true, shape: px(358, 332, 77, 77), hit: px(406, 332, 32, 78), tag: at(418, 254), shares: 'hat' },
      { id: 'ride', kind: 'ride', name: 'Gong', plate: true, shape: px(1263, 421, 153, 158) },
      { id: 'tom1', kind: 'tom', name: 'Tom agudo', shape: px(1096, 734, 68, 62, 0, 0.3), pieces: ['tom', 'timbal-alto'], tune: 4 },
      { id: 'tom2', kind: 'tom', name: 'Tom medio', shape: px(1237, 731, 70, 64, 0, 0.3), pieces: ['tom-medio'], tune: 0 },
      { id: 'floor', kind: 'tom', name: 'Tom grave', shape: px(1395, 726, 84, 68, 0, 0.3), pieces: ['tom-suelo'], tune: -5 },
      { id: 'snare', kind: 'snare', name: 'Caja de cuerdas', shape: px(242, 743, 112, 98, 0, 0.3) },
      { id: 'kick', kind: 'kick', name: 'Gran bombo', shape: px(725, 474, 288, 299) },
    ],
    mics: { cerca: [at(500, 800, 0.95), at(560, 965, 1.35)], aire: [at(1010, 170, 1), at(1010, 26, 0.72)], sala: [at(1010, 800, 0.95), at(1130, 965, 1.35)] },
  },
};
export const KIT_PICTURE_IDS = Object.keys(KIT_PICTURES);

/** Drums that no photograph shows, always at hand below the stage. */
export const SIDE_KINDS = ['rim', 'clap', 'cowbell', 'perc'];

/**
 * Give every piece of a photograph its track. First the recorded piece says where it belongs, then the kind; what is
 * left over goes to `rest`. @returns {{ owner: Map<string, track>, rest: track[] }}
 */
export function seat(spots, tracks) {
  const owner = new Map();
  const free = new Set(tracks);
  const take = (spot, t) => { if (t) { owner.set(spot.id, t); free.delete(t); } };
  for (const s of spots) if (s.pieces) take(s, [...free].find((t) => t.kind === s.kind && s.pieces.includes(pieceOf(t)) && (pieceOf(t) !== s.kind || t.drumParams.kit)));
  for (const s of spots) if (!owner.has(s.id) && !s.twin) take(s, [...free].find((t) => t.kind === s.kind));
  for (const s of spots) if (!owner.has(s.id) && s.twin) take(s, [...free].find((t) => t.kind === s.kind));
  for (const s of spots) if (!owner.has(s.id) && s.twin) { const same = tracks.filter((t) => t.kind === s.kind).at(-1); if (same) owner.set(s.id, same); }
  return { owner, rest: [...free] };
}

/** Is a point of the picture inside a shape? Returns how close to its centre it is (1 centre, 0 edge) or -1. */
export function inside([cx, cy, rx, ry, turn = 0, corner = 0, points], x, y, ratio = W / H) {
  if (points) {
    let odd = false;
    for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
      const [ax, ay, bx, by] = [points[i], points[i + 1], points[j], points[j + 1]];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
    }
    if (!odd) return -1;
    return Math.max(0, 1 - Math.hypot((x - cx) / rx, (y - cy) / ry));
  }
  const dx = (x - cx) * ratio;
  const dy = y - cy;
  const c = Math.cos(-turn);
  const s = Math.sin(-turn);
  const u = (dx * c - dy * s) / (rx * ratio);
  const v = (dx * s + dy * c) / ry;
  const d = corner ? Math.max(Math.abs(u), Math.abs(v)) : Math.hypot(u, v);
  return d <= 1 ? 1 - d : -1;
}
