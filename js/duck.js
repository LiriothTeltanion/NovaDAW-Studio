// Ducking from any track. A drum dips the others on each hit (engine.duck); a melody or a voice keeps
// them down while it sounds. It is worked out from the notes and the recorded audio, never from the
// rendered signal, so every thread of an export and every stem gets the same dips.
import { groupsOf, muted } from './groups.js';

const FLOOR_DB = -48; // a voice this quiet does not move anything…
const FULL_DB = -22; // …and from here on it ducks completely

const duckers = (p) => [...p.tracks, ...groupsOf(p)].filter((x) => x.mixer.duck > 0);

/** Who dips when this drum track is hit: those that name it, and with a kick those that name nobody. */
export function duckedByHit(p, t, source = t) {
  if (muted(p, source)) return [];
  return duckers(p).filter((x) => (x.mixer.duckFrom ? x.mixer.duckFrom === t.id : t.kind === 'kick'));
}

/** Loudest note sounding at each point of a step where something starts or ends: [[0..1 within the step, 0..1 level]]. */
export function noteLevels(notes, local) {
  const near = notes.filter((n) => n.step < local + 1 && n.step + n.length > local);
  const points = new Set([local]);
  for (const n of near) for (const x of [n.step, n.step + n.length]) if (x > local && x < local + 1) points.add(x);
  return [...points].sort((a, b) => a - b).map((x) => [x - local, near.reduce((max, n) => (n.step <= x && n.step + n.length > x ? Math.max(max, Math.min(1, n.velocity + 0.2)) : max), 0)]);
}

/** Level 0..1 of a region between two moments (seconds from its start), from its recorded audio. */
export function clipLevel(clip, buffer, from, to) {
  const rate = 2 ** ((clip.pitch + (clip.fine ?? 0) / 100) / 12);
  const nudge = clip.nudgeMs / 1000;
  const lead = Math.max(0, nudge);
  const at = (s) => clip.trimMs / 1000 + (Math.max(0, -nudge) + s - lead) * rate;
  let [a, b] = [Math.max(at(Math.max(from, lead)), 0), at(to)].map((s) => Math.floor(s * buffer.sampleRate));
  b = Math.min(b, buffer.length);
  if (b <= a) return 0;
  if (clip.reverse) [a, b] = [buffer.length - b, buffer.length - a];
  const data = buffer.getChannelData(0);
  let sum = 0;
  for (let i = a; i < b; i += 4) sum += data[i] * data[i];
  const db = 10 * Math.log10(sum / Math.ceil((b - a) / 4) + 1e-12) + 20 * Math.log10(clip.gain + 1e-6);
  return Math.min(1, Math.max(0, (db - FLOOR_DB) / (FULL_DB - FLOOR_DB)));
}

/** Ducking held by melodies, voices and recorded audio during one step. */
export function duckHeld(graph, { project: p, mode, step, time, sps, spans, buffers, only, skip }) {
  const held = duckers(p).filter((x) => x.mixer.duckFrom && (!only || only.has(x.id) || p.tracks.some((t) => t.group === x.id && only.has(t.id))));
  if (!held.length) return;
  const levels = new Map();
  const levelsOf = (t) => {
    if (levels.has(t.id)) return levels.get(t.id);
    let out = [[0, 0]];
    if (!muted(p, t)) {
      if (t.type === 'synth') for (const s of spans) if (s.track === t) out = s.pattern.notes[t.id] ? noteLevels(s.pattern.notes[t.id], s.local) : out;
      if (t.type === 'audio' && mode === 'song' && buffers && t.id !== skip) {
        const c = p.clips.findLast((x) => x.takes && !x.mute && x.track === t.id && step >= x.start && step < x.start + x.length);
        const buffer = c && buffers.get(c.active);
        if (buffer) out = [0, 0.5].map((x) => [x, clipLevel(c, buffer, (step - c.start + x) * sps, (step - c.start + x + 0.5) * sps)]);
      }
    }
    levels.set(t.id, out);
    return out;
  };
  for (const x of held) {
    const source = p.tracks.find((t) => t.id === x.mixer.duckFrom);
    if (!source || source.type === 'drum') continue;
    for (const [at, level] of levelsOf(source)) graph.duckTo(x.id, x.mixer.duck * level, time + at * sps);
  }
}
