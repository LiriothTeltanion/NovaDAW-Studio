// Runs the heavy audio work off the main thread. One job per message.
import { detectTempo, warpAudio } from './stretch.js';

addEventListener('message', ({ data: { id, op, channels, sampleRate, ratio, semis } }) => {
  try {
    if (op === 'tempo') return postMessage({ id, result: detectTempo(channels, sampleRate) });
    const result = warpAudio(channels, sampleRate, ratio, semis);
    postMessage({ id, result }, result.map((c) => c.buffer));
  } catch (err) {
    postMessage({ id, error: err.message });
  }
});
