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

/** Inserts that come before the effects a sound carries inside: without them, those effects cannot be printed in their place. */
const BEFORE = ['filterType', 'filterFreq', 'filterQ', 'drive', 'amp', 'crush', 'chorus', 'chorusRate'];
const inserts = (fx) => Object.fromEntries(BEFORE.map((k) => [k, fx[k]]));
const carriesEffects = (t) => Boolean(t.synth?.craft?.fx);

/**
 * Song that contains only what has to be rendered, with the track heard whatever its buttons say.
 * `dry`: exactly the sound, for whoever puts every insert of the track after it.
 */
export function bounceSong(p, id, { effects = true, dry = false } = {}) {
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
    t.fx = carriesEffects(t) && !dry ? { ...plain.fx, ...inserts(t.fx) } : plain.fx;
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
    t.fx = { ...structuredClone(src.fx), ...(carriesEffects(src) && inserts(t.fx)) };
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

/** «Congelar»: the whole track as audio, to be taken away again when the notes come back. */
export function freeze(p, id, take) {
  const out = placeBounce(p, id, take);
  trackOf(p, id).frozen.quick = true;
  return out;
}

/** Has someone worked on the audio of a frozen track? Its place, name and mute button do not count. */
function reworked(p, src, audio) {
  const clips = p.clips.filter((c) => c.track === audio.id);
  const plain = makeTrack({ kind: 'audio' });
  const flat = { ...plain.mixer, volume: 1, mute: audio.mixer.mute, solo: audio.mixer.solo };
  const same = (a, b) => Object.keys({ ...a, ...b }).every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
  if (clips.length !== 1 || !same(audio.mixer, flat) || !same(audio.fx, plain.fx) || audio.vstfx) return true;
  const [c] = clips;
  const untouched = placeTake({ clips: [], pool: [], bpm: p.bpm }, audio.id, { id: c.active }, 0, 1);
  const moved = c.start !== 0 || c.mute || c.length !== c.ring || c.warp?.semis || c.warp?.cents || !c.warp?.follow;
  const rest = ({ id, start, length, ring, fadeInMs, warp, mute, ...x }) => x;
  return moved || c.fadeInMs !== 0 || !same(rest(c), rest(untouched)) || p.curves.some((l) => l.target.startsWith(`${audio.id}.`)) || Object.values(p.patterns).some((x) => x.automation.some((l) => l.target.startsWith(`${audio.id}.`)));
}

/**
 * Undo `freeze`: the song is again what it was, without the audio track or its take. When someone has
 * worked on that audio it stays, silenced, as `thaw` does. Returns the track that stayed, or null.
 */
export function melt(p, id) {
  const src = trackOf(p, id);
  const audio = trackOf(p, src.frozen?.to);
  if (!audio) return thaw(p, id);
  // Its buttons were the ones of the frozen track.
  Object.assign(src.mixer, { mute: audio.mixer.mute, solo: audio.mixer.solo });
  if (reworked(p, src, audio)) return thaw(p, id);
  delete src.frozen;
  const takes = p.clips.filter((c) => c.track === audio.id).flatMap((c) => c.takes);
  p.tracks.splice(p.tracks.indexOf(audio), 1);
  p.clips = p.clips.filter((c) => c.track !== audio.id);
  p.pool = p.pool.filter((x) => !takes.includes(x.id) || p.clips.some((c) => c.takes?.includes(x.id)) || p.tracks.some((t) => t.synth?.sample === x.id || t.drumParams?.sample === x.id));
  return null;
}

/** Track whose place this audio track takes, or null. */
export const sourceOf = (p, audioId) => p.tracks.find((t) => t.frozen?.to === audioId) ?? null;

/** Seconds of music between two steps (the whole song without a range). */
export const rangeSeconds = (p, range) => ((range?.end ?? songSteps(p)) - (range?.start ?? 0)) * stepSeconds(p.bpm);
