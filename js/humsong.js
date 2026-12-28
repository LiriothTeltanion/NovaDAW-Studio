// «Tararear y crear música»: from a hum, a whistle or some beatbox to editable music. Pure data, no sound and no page.
// pitch.js follows the voice, listen.js finds the notes, pulse.js the tempo and key, beatbox.js the hits,
// play.js gives the line to an instrument, harmony.js puts chords under it and build.js writes the band.
import { heardNotes, inKey } from './humsong/listen.js';
import { voiceLine } from './humsong/pitch.js';
import { findBar, findKey, findPulse, followBeats, onGrid } from './humsong/pulse.js';

/**
 * Understand a recording.
 * @param {{ line?: object, bpm?: number|null, first?: number|null, key?: number|null, mode?: string|null, grid?: number, free?: boolean, strict?: boolean }} o
 *   what is given is respected, the rest is found. `free`: the beats follow the singer.
 */
export function hear(channels, sampleRate, o = {}) {
  const line = o.line ?? voiceLine(channels, sampleRate);
  return understand(line, heardNotes(line, o.ear), o);
}

/** Tempo, key and places for notes already found, or corrected by hand. */
export function understand(line, found, { bpm = null, first = null, key = null, mode = null, grid = 1, free = false, strict = false, hint = null } = {}) {
  if (!found.length) return { line, heard: [], notes: [], bpm: bpm ?? 100, first: 0, key: key ?? 0, mode: mode ?? 'ionian', sure: { tempo: 0, key: 0 } };
  const times = found.map((n) => n.start);
  const pulse = findPulse(times, { fixed: bpm, hint });
  const start = first ?? findBar(found, pulse);
  const tone = key === null ? findKey(found) : { key, mode: mode ?? 'ionian', sure: 1 };
  if (mode !== null) tone.mode = mode;
  const heard = inKey(found, tone.key, tone.mode, strict);
  const clock = { beat: pulse.beat, first: start, beats: free ? followBeats(times, { beat: pulse.beat, first: start }) : null };
  return { line, heard, notes: onGrid(heard, clock, { grid }), bpm: Math.round(pulse.bpm * 10) / 10, first: start, clock, key: tone.key, mode: tone.mode, sure: { tempo: pulse.sure, key: tone.sure } };
}

export { beatPattern, heardHits, looksLikeBeats } from './humsong/beatbox.js';
export { addToSong, barsOf, buildSong, layersOf, sketchOf } from './humsong/build.js';
export { agreement, choicesFor, harmonies } from './humsong/harmony.js';
export { EAR, heardNotes } from './humsong/listen.js';
export { bestOctave, perform, PLAYER, PLAYS, playerEntry, registerOf, singers, SYNTH_FAMILIES, synthSingers, VOICES } from './humsong/play.js';
export { FORMS, LAYER_IDS, LAYERS, STYLES, styleOf } from './humsong/styles.js';
