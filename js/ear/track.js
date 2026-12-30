// What the network heard, lined up with the instants the rest of the app works in.
import { mono } from '../humsong/pitch.js';
import { HOP, RATE } from './swift-f0.js';

/** @returns {{ hop: number, midi: Float32Array, sure: Float32Array }} pitch and certainty every 16 ms */
export function voiceTrack(ear, channels, sampleRate, onProgress = null) {
  const heard = ear.listen(mono(channels, sampleRate), onProgress);
  return { hop: HOP / RATE, midi: heard.hz.map((hz) => 69 + 12 * Math.log2(hz / 440)), sure: heard.sure };
}

/** The track at any second: { midi, sure }. Between two frames it glides, unless they are different notes. */
export function trackAt(track, second) {
  const at = Math.max(0, Math.min(track.sure.length - 1, second / track.hop));
  const i = Math.floor(at);
  const j = Math.min(track.sure.length - 1, i + 1);
  const x = at - i;
  const near = Math.abs(track.midi[i] - track.midi[j]) < 1;
  return { midi: near ? track.midi[i] * (1 - x) + track.midi[j] * x : track.midi[x < 0.5 ? i : j], sure: track.sure[i] * (1 - x) + track.sure[j] * x };
}
