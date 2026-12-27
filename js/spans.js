// What plays at a step: shared by the sequencer and the modulators that listen to a track.
import { patternSteps } from './project.js';

/** What each track plays at a step: its pattern, the step inside it and how much of the clip is left. */
export function spansAt(p, mode, step) {
  const out = [];
  if (mode === 'pattern') {
    const pattern = p.patterns[p.currentPattern];
    const local = step % patternSteps(pattern);
    for (const t of p.tracks) if (t.type !== 'audio') out.push({ track: t, pattern, local, left: Infinity });
    out.push({ track: null, pattern, local, left: Infinity });
    return out;
  }
  for (const c of p.clips) {
    if (c.mute || step < c.start || step >= c.start + c.length || c.takes) continue;
    const pattern = p.patterns[c.pattern];
    const track = c.track === 'master' ? null : p.tracks.find((t) => t.id === c.track);
    if (!pattern || track === undefined) continue;
    out.push({ track, pattern, local: (step - c.start + c.offset) % patternSteps(pattern), left: c.start + c.length - step });
  }
  return out;
}
