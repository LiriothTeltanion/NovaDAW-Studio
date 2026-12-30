// The ear works here, away from the page: a whole recording, or the microphone while somebody sings.
import { voiceReader } from '../humsong/pitch.js';
import { LiveEar } from './live.js';
import { SwiftF0 } from './swift-f0.js';
import { voiceTrack } from './track.js';

const ear = fetch(new URL('../../models/swift-f0/model.onnx', import.meta.url))
  .then((r) => { if (!r.ok) throw new Error(`The pitch model did not load (${r.status})`); return r.arrayBuffer(); })
  .then((file) => new SwiftF0(file));
ear.catch(() => {}); // each request tells about it
let live = null;

/** The whole line of a recording. Without the network it still works, only with less certainty. */
async function line({ id, channels, sampleRate }) {
  const net = await ear.catch(() => null);
  const tell = (from, share) => { let told = 0; return (v) => { const now = from + share * v; if (now - told > 0.02) { told = now; postMessage({ id, progress: now }); } }; };
  const track = net ? voiceTrack(net, channels, sampleRate, tell(0, 0.6)) : null;
  const reader = voiceReader(channels, sampleRate, track);
  const step = tell(net ? 0.6 : 0, net ? 0.4 : 1);
  while (reader.read(200)) step(reader.progress);
  return reader.finish();
}

addEventListener('message', async ({ data }) => {
  const { id, op } = data;
  try {
    if (op === 'line') return postMessage({ id, result: await line(data) });
    if (op === 'live') { const net = await ear; live = { id, ear: new LiveEar(net, data.sampleRate) }; return postMessage({ id, ready: true }); }
    if (op === 'push' && live?.id === id) { const heard = live.ear.push(data.block, data.last); if (heard) postMessage({ id, heard }); return undefined; }
    if (op === 'end' && live?.id === id) live = null;
  } catch (err) {
    postMessage({ id, error: err.message });
  }
  return undefined;
});
