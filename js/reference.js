// Reference track of a song: which one it is and how it is matched to the mix. The audio itself
// stays in this browser (see store.js) and never becomes part of the song, its package or an export.
import { clamp } from './util.js';

/** Quieter than this there is nothing to match. */
const SILENCE = -60;

export function normalizeReference(src) {
  if (typeof src?.take !== 'string' || !/^[\w-]{1,64}$/.test(src.take)) return null;
  return {
    take: src.take,
    name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 60) : 'Referencia',
    seconds: clamp(src.seconds, 0, 36000, 0),
    lufs: clamp(src.lufs, -120, 20, -14),
    start: clamp(src.start, 0, 36000, 0),
  };
}

/** Linear gains that bring two loudnesses together by lowering the louder one, never raising. */
export function matchGains(mixLufs, referenceLufs) {
  if (!(mixLufs > SILENCE) || !(referenceLufs > SILENCE)) return { mix: 1, reference: 1 };
  const d = mixLufs - referenceLufs;
  return { mix: Math.min(1, 10 ** (-d / 20)), reference: Math.min(1, 10 ** (d / 20)) };
}

/** Second of the reference that goes with a second of the song; a short reference starts over. */
export function referenceAt(reference, seconds) {
  const length = reference.seconds || 1;
  return (((reference.start + seconds) % length) + length) % length;
}
