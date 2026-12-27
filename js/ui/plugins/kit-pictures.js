// Photographs of drum kits and where each piece stands in them. Pure data in 0–1 of the picture, plus the rule that
// decides which track of the song owns each piece.
import { pieceOf } from '../../drumkit.js';

const W = 1536;
const H = 1024;
/** Pixels of the photograph to shape: centre, half size, turn (radians) and, for shells, how round the corners are. */
const px = (cx, cy, rx, ry, turn = 0, corner = 0) => [cx / W, cy / H, rx / W, ry / H, turn, corner];
const at = (x, y, size = 1) => [x / W, y / H, size];

/**
 * spot: kind (what it plays) · name · plate (a cymbal swings, a skin jumps) · pieces (recorded pieces that belong here)
 * · tune (for a new synthesized track) · twin (shares the track of its kind instead of asking for a new one)
 * · hit (a larger area to click than the one that moves).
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
    mics: { cerca: [at(545, 800, 1), at(400, 960, 1.35)], aire: [at(768, 200, 1), at(768, 26, 0.72)], sala: [at(1130, 830, 1), at(1420, 950, 1.35)] },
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
    mics: { cerca: [at(760, 850, 1), at(620, 965, 1.35)], aire: [at(768, 190, 1), at(768, 26, 0.72)], sala: [at(1200, 850, 1), at(1420, 950, 1.35)] },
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
  for (const s of spots) if (s.pieces) take(s, [...free].find((t) => t.kind === s.kind && s.pieces.includes(pieceOf(t)) && (pieceOf(t) !== 'tom' || t.drumParams.kit)));
  for (const s of spots) if (!owner.has(s.id) && !s.twin) take(s, [...free].find((t) => t.kind === s.kind));
  for (const s of spots) if (!owner.has(s.id) && s.twin) take(s, [...free].find((t) => t.kind === s.kind));
  for (const s of spots) if (!owner.has(s.id) && s.twin) { const same = tracks.filter((t) => t.kind === s.kind).at(-1); if (same) owner.set(s.id, same); }
  return { owner, rest: [...free] };
}

/** Is a point of the picture inside a shape? Returns how close to its centre it is (1 centre, 0 edge) or -1. */
export function inside([cx, cy, rx, ry, turn = 0, corner = 0], x, y, ratio = W / H) {
  const dx = (x - cx) * ratio;
  const dy = y - cy;
  const c = Math.cos(-turn);
  const s = Math.sin(-turn);
  const u = (dx * c - dy * s) / (rx * ratio);
  const v = (dx * s + dy * c) / ry;
  const d = corner ? Math.max(Math.abs(u), Math.abs(v)) : Math.hypot(u, v);
  return d <= 1 ? 1 - d : -1;
}
