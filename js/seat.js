// Where a musician stands on the stage, in the terms the mixer understands: sideways is pan, and walking away adds
// room, takes volume and softens the highs, as distance does.
import { MIXER_SPEC } from './project.js';
import { clamp } from './util.js';

/** Reverb send at the back of the stage. */
const DEEP = 0.9;
/** What the walk from the front to the back takes away: half the level and 7 dB of highs. */
const FADE = 0.5;
const DULL = 7;
const inside = (key, v) => clamp(v, MIXER_SPEC[key][0], MIXER_SPEC[key][1], MIXER_SPEC[key][2]);
const round = (v) => Math.round(v * 1000) / 1000;

/** 0 at the front of the stage, 1 at the back. */
export const depthOf = (mixer) => clamp(mixer.reverb / DEEP, 0, 1, 0);
/**
 * Mixer of a track after walking from `start` (its mixer when the walk began) to a place. The changes are relative to
 * the start, so going back to the same place gives the same sound.
 */
export function walk(start, { pan = start.pan, depth = depthOf(start) }) {
  const from = depthOf(start);
  const to = clamp(depth, 0, 1, from);
  return {
    pan: round(inside('pan', pan)),
    reverb: to === from ? start.reverb : round(to * DEEP),
    volume: round(inside('volume', (start.volume * (1 - FADE * to)) / (1 - FADE * from))),
    high: round(inside('high', start.high - DULL * (to - from))),
  };
}
