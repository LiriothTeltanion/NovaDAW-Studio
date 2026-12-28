// When the computer cannot keep up with the audio: noticing it, and finding the track that costs most.
import { craftOf, DOUBLES, isCrafted } from './craft.js';
import { frozenAt, isFrozen } from './frozen.js';
import { audible } from './groups.js';
import { patternOf, patternSteps, songSteps } from './project.js';

/** Work of one note of a track, compared with a plain oscillator. */
export const voiceCost = (t) => ((t.type === 'synth' ? { vocal: 6, guitar: 3, pluck: 2, sampler: 1, operador: 5, horizonte: 16 }[t.synth.engine] ?? 1 + (t.synth.voices ?? 1) / 2 : 1) + (t.fx.amp > 0 ? 3 : 0)) * (isCrafted(t.synth) ? 1.2 * (DOUBLES.includes(t.synth.engine ?? 'subtractive') ? craftOf(t.synth).uni ?? 1 : 1) : 1);

/** Work of a whole track: its notes, for as long as they sound, spread over the song. */
export function trackCost(p, t) {
  if (t.type !== 'synth') return 0;
  const tail = ((t.synth.release ?? 0) * p.bpm * 4) / 60;
  const work = (pattern) => (pattern?.notes[t.id] ?? []).reduce((sum, n) => sum + n.length + tail, 0);
  const inSong = p.clips.filter((c) => c.track === t.id && !c.mute && c.pattern && !frozenAt(p, t, c.start)).reduce((sum, c) => sum + (work(p.patterns[c.pattern]) * c.length) / patternSteps(p.patterns[c.pattern]), 0);
  const pattern = patternOf(p);
  const steps = p.playMode === 'song' ? inSong / Math.max(1, songSteps(p)) : work(pattern) / patternSteps(pattern);
  return voiceCost(t) * steps;
}

/** The heaviest track that can be frozen, or null. `spare`: tracks that must not be offered. */
export function heaviest(p, spare = new Set()) {
  const list = p.tracks.filter((t) => t.type === 'synth' && !spare.has(t.id) && !isFrozen(p, t) && audible(p, t) && p.clips.some((c) => c.track === t.id && !c.mute));
  const best = list.map((t) => [trackCost(p, t), t]).sort((a, b) => b[0] - a[0])[0];
  return best?.[0] > 0 ? best[1] : null;
}

const WINDOW = 3; // seconds
const LATE = 0.012; // share of the time without sound that is clearly heard
/**
 * Watches a context while it plays. `sample(ctx, now)` once in a while tells whether the last seconds had
 * dropouts: from the statistics of the browser and, where there are none, from an audio clock that falls behind.
 */
export function createStrain() {
  let marks = [];
  const read = (ctx, now) => ({ now, lost: ctx.playbackStats ? ctx.playbackStats.underrunDuration : now - ctx.currentTime });
  return {
    reset() { marks = []; },
    sample(ctx, now = performance.now() / 1000) {
      marks.push(read(ctx, now));
      while (marks.length > 2 && now - marks[1].now >= WINDOW) marks.shift();
      const first = marks[0];
      if (now - first.now < WINDOW) return false;
      const limit = ctx.playbackStats ? LATE : LATE * 3; // the clock moves in blocks: leave it some room
      return (marks.at(-1).lost - first.lost) / (now - first.now) > limit;
    },
  };
}
