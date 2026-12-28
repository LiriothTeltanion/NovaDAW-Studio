// Runs the heavy audio work off the main thread. One job per message.
import { heardNotes, pitchTrack } from '../hum.js';
import { timeMap } from '../tune.js';
import { detectTempo, findOnsets, warpAudio } from './stretch.js';
import { tuneVoice } from './tune.js';

/** The notes and the marks corrected by hand first, then the tempo and the pitch of the whole region. */
function correct(channels, sampleRate, ratio, semis, work) {
  const tuned = work?.notes.length ? tuneVoice(channels, sampleRate, work.notes) : channels;
  if (!work?.marks.length && Math.abs(ratio - 1) < 1e-5 && !semis) return tuned;
  return warpAudio(tuned, sampleRate, ratio, semis, work?.marks.length ? timeMap(work.marks, channels[0].length / sampleRate) : null);
}

addEventListener('message', ({ data: { id, op, channels, sampleRate, ratio, semis, work } }) => {
  try {
    if (op === 'tempo') return postMessage({ id, result: detectTempo(channels, sampleRate) });
    if (op === 'voice') {
      const frames = pitchTrack(channels, sampleRate);
      return postMessage({ id, result: { frames: Float32Array.from(frames, (f) => f.midi), notes: heardNotes(frames), starts: findOnsets(channels, sampleRate).map((x) => x / sampleRate) } });
    }
    const result = correct(channels, sampleRate, ratio, semis, work);
    postMessage({ id, result }, result.map((c) => c.buffer));
  } catch (err) {
    postMessage({ id, error: err.message });
  }
});
