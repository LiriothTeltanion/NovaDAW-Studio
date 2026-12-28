// The neutral song every project reader produces: what a music program saved, in steps of a
// sixteenth, before anything is decided about how it is played here.

export const MAX_FILE = 64 * 1048576;
/** More than any real song has; a damaged file must not fill the memory. */
export const MAX_NOTES = 200000;
export const MAX_CLIPS = 40000;

/** Error whose message is meant for the person reading the screen. */
export class ImportError extends Error {}

/**
 * Song with nothing in it.
 * channels: { id, name, source: 'sampler'|'plugin'|'layer'|'audio'|'midi', plugin, external, vendor, file, color, root, gain, bus, pan, mute, kit, slices, strip }
 * byTrack: the program thinks in tracks (Cubase, Live, REAPER…), so all of them come in and in their order.
 * media: Map of sounds that travel with the project: name → function that hands its bytes.
 * An audio clip may add speed (seconds of recording per second of song), pitch in semitones, gain and loops.
 *   gain is the fader of the channel and bus the one of its mixer strip: linear, 1 where the program starts them. Pan goes from −1 to 1.
 * patterns: { id, name, length, notes: [{ channel, step, length, pitch, velocity, pan, cents, tone, slide }] }
 * clips: { pattern, start, length, offset, mute, lane } · { audio, start, length, trim, lane, mute } (trim in seconds)
 * curves: { param: 'volume'|'pan'|'cutoff'|null, channels, master, over: 'gain'|'bus'|'both', name, points: [{ step, value, hold }] }
 *   volume takes the place of the fader named in `over` (or multiplies both), pan goes from −1 to 1, cutoff from 0 to 1.
 *   Without a param it is only a name: something that moves and has no place here.
 */
export function neutralSong(app) {
  return {
    app, version: '', name: '', bpm: null, swing: 0, meter: { num: 4, den: 4 }, meters: [], tempos: [],
    channels: [], patterns: [], clips: [], markers: [], curves: [], effects: [],
    missing: [], // sentences about things the file has and this reader does not bring
    damaged: false, masked: false,
  };
}

/** Colours for programs that only keep the number of theirs. */
export const PALETTE = ['#ff7a90', '#ffa45e', '#ffd166', '#c5e06a', '#6fe39a', '#48e5c2', '#3ed6f0', '#5cb3ff', '#7b8cff', '#a98cff', '#d58cff', '#ff8cd2', '#c9a45c', '#9fb3c8'];

export const hexColor = (r, g, b) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** File name at the end of a Windows or Mac path. */
export const baseName = (path) => String(path ?? '').split(/[\\/]/).at(-1).trim();
