// The page's side of the ear. Everything stays on this computer: the network is a file of the app (135 KB).
import { voiceReader } from '../humsong/pitch.js';

let worker = null;
let serial = 0;
const jobs = new Map();

function ears() {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => jobs.get(data.id)?.(data);
  worker.onerror = (e) => {
    worker.terminate();
    worker = null;
    for (const [id, tell] of [...jobs]) { jobs.delete(id); tell({ id, error: e.message || 'el oído se detuvo' }); }
  };
  return worker;
}

/** The line of a recording (see `voiceLine`), heard away from the page. */
export async function hearLine(channels, sampleRate, onProgress = null) {
  try {
    return await new Promise((resolve, reject) => {
      const id = ++serial;
      jobs.set(id, (m) => {
        if (m.progress !== undefined) return onProgress?.(m.progress);
        jobs.delete(id);
        return m.error ? reject(new Error(m.error)) : resolve(m.result);
      });
      ears().postMessage({ id, op: 'line', channels, sampleRate });
    });
  } catch (err) {
    console.warn('The ear runs in the page this time:', err.message);
    const reader = voiceReader(channels, sampleRate);
    while (reader.read(120)) { onProgress?.(reader.progress); await new Promise((r) => { setTimeout(r, 0); }); }
    return reader.finish();
  }
}

/** Follow a voice as it sings. `onHeard` gets { first, midi, sure, level }, instants of 16 ms; `push` takes blocks of one channel. */
export function followVoice(sampleRate, onHeard, onError = () => {}) {
  const id = ++serial;
  jobs.set(id, (m) => { if (m.heard) onHeard(m.heard); if (m.error) onError(m.error); });
  ears().postMessage({ id, op: 'live', sampleRate });
  return {
    push(block, last = false) { worker?.postMessage({ id, op: 'push', block, last }); },
    stop() { worker?.postMessage({ id, op: 'end' }); jobs.delete(id); },
  };
}
