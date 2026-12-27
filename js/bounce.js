// A track turned into audio. The original keeps every note, sound and fader; it only carries
// `frozen`: { to, start, end }, the audio track that plays in its place and the stretch it covers
// (start and end are null for the whole song). Removing the mark brings the notes back as they were.
import { placeTake } from './arrange.js';
import { makeTrack, MAX_SONG_STEPS, MAX_TRACKS, MIXER_AUTO, songSteps, trackOf } from './project.js';
import { stepSeconds } from './util.js';
import { trackLook } from './tracks.js';

/** Silence before the music in a part render: scheduling margin plus the delay every strip has. */
export const HEAD_SECONDS = 0.026;
const QUIET = 10 ** (-84 / 20);

/** Name of the stretch that can be bounced, or why it cannot. */
export function bounceProblem(p, id, range = null) {
  const t = trackOf(p, id);
  if (t.frozen && trackOf(p, t.frozen.to)) return 'Esta pista ya suena como audio.';
  if (p.tracks.length >= MAX_TRACKS) return `La canción ya tiene ${MAX_TRACKS} pistas. Quita una y vuelve a probar.`;
  const [start, end] = range ? [range.start, range.end] : [0, MAX_SONG_STEPS];
  const heard = p.clips.some((c) => c.track === id && !c.mute && c.start < end && c.start + c.length > start);
  return heard ? null : range ? 'La pista no tiene clips en ese tramo.' : 'La pista no tiene clips en el arreglo.';
}

/** Song that contains only what has to be rendered, with the track heard whatever its buttons say. */
export function bounceSong(p, id, { effects = true } = {}) {
  const q = structuredClone(p);
  // Print the channel before its group. The audio replacement goes back
  // through that bus alongside its peers so compression is only applied once.
  q.groups = [];
  for (const t of q.tracks) { t.mixer.solo = false; t.group = null; }
  const t = trackOf(q, id);
  delete t.frozen;
  t.mixer.mute = false;
  if (!effects) {
    const plain = makeTrack({ kind: 'audio' });
    t.mixer = { ...plain.mixer, volume: 1 };
    t.fx = plain.fx;
    delete t.vstfx;
    q.curves = (q.curves ?? []).filter((l) => l.target.split('.')[0] !== id || !MIXER_AUTO.includes(l.target.split('.')[1]));
    for (const pattern of Object.values(q.patterns)) pattern.automation = pattern.automation.filter((l) => l.target.split('.')[0] !== id || !MIXER_AUTO.includes(l.target.split('.')[1]));
  }
  return q;
}

/** Cut the render: no head, and the tail only while something is still sounding. */
export function trimRender(channels, sampleRate, seconds) {
  const from = Math.round(HEAD_SECONDS * sampleRate);
  let end = channels[0].length;
  const least = Math.min(end, from + Math.round(seconds * sampleRate));
  while (end > least && channels.every((c) => Math.abs(c[end - 1]) < QUIET)) end--;
  return channels.map((c) => c.slice(from, end));
}

/**
 * Put the rendered take on a new track under the original and silence the original.
 * @param {{ id: string, name: string, seconds: number }} take
 */
export function placeBounce(p, id, take, { range = null, effects = true } = {}) {
  const src = trackOf(p, id);
  const look = trackLook(src);
  const t = makeTrack({ kind: 'audio', name: `${src.name.slice(0, 32)} · audio` });
  Object.assign(t, { color: look.color, icon: look.icon });
  if (effects) t.mixer.volume = 1;
  else {
    t.mixer = { ...structuredClone(src.mixer) };
    t.fx = structuredClone(src.fx);
    if (src.vstfx) t.vstfx = structuredClone(src.vstfx);
  }
  t.group = src.group ?? null;
  t.mixer.mute = src.mixer.mute;
  t.mixer.solo = src.mixer.solo;
  p.tracks.splice(p.tracks.indexOf(src) + 1, 0, t);
  const start = range?.start ?? 0;
  const end = range?.end ?? songSteps(p);
  const c = placeTake(p, t.id, take, start, take.seconds);
  // The clip covers the same bars as the notes did, and while it keeps that length its echoes ring
  // past the end, as they do on the original.
  c.length = Math.max(1, end - start);
  c.ring = c.length;
  c.fadeInMs = 0;
  c.warp = { bpm: p.bpm, follow: true, semis: 0, cents: 0 };
  src.frozen = { to: t.id, start: range?.start ?? null, end: range?.end ?? null };
  return { track: t, clip: c };
}

/** Bring the notes back: the original sounds again and its audio track stays, silenced. */
export function thaw(p, id) {
  const src = trackOf(p, id);
  const audio = trackOf(p, src.frozen?.to);
  delete src.frozen;
  if (audio) {
    audio.mixer.solo = false;
    // Muted clips, not a muted track: separate tracks for another DAW leave them out.
    for (const c of p.clips) if (c.track === audio.id) c.mute = true;
  }
  return audio ?? null;
}

/** Track whose place this audio track takes, or null. */
export const sourceOf = (p, audioId) => p.tracks.find((t) => t.frozen?.to === audioId) ?? null;

/** Seconds of music between two steps (the whole song without a range). */
export const rangeSeconds = (p, range) => ((range?.end ?? songSteps(p)) - (range?.start ?? 0)) * stepSeconds(p.bpm);
