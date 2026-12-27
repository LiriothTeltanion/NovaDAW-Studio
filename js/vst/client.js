// Talks to the local server about plugins. In the public edition there is no server and nothing is asked.
import { LOCAL_SERVER } from '../runtime.js';

const failure = async (r) => {
  let text = 'No se pudo hablar con los plugins.';
  try { text = (await r.json()).error ?? text; } catch { /* the plain message is enough */ }
  return Object.assign(new Error(text), { status: r.status });
};

/** JSON, saved sounds and audio in one body. `effects` are the ones that follow the plugin: { plugin, state }. */
export function packBody(json, state = null, input = null, effects = []) {
  const chain = effects.length ? { effects: effects.map((x) => ({ plugin: x.plugin, stateBytes: x.state?.byteLength ?? 0 })) } : {};
  const text = new TextEncoder().encode(JSON.stringify({ ...json, stateBytes: state?.byteLength ?? 0, ...chain }));
  const head = new Uint8Array(4);
  new DataView(head.buffer).setUint32(0, text.length, true);
  return new Blob([head, text, state, ...effects.map((x) => x.state), input].filter(Boolean));
}

/** Read the WAV of the helper: stereo, 32-bit float. */
export function readWav(bytes) {
  const view = new DataView(bytes);
  if (bytes.byteLength < 58 || view.getUint32(0) !== 0x52494646 || view.getUint16(20, true) !== 3 || view.getUint16(22, true) !== 2) throw new Error('El audio del plugin llegó incompleto.');
  const frames = Math.floor(Math.min(view.getUint32(54, true), bytes.byteLength - 58) / 8);
  const channels = [new Float32Array(frames), new Float32Array(frames)];
  const all = new Float32Array(bytes.slice(58, 58 + frames * 8));
  for (let i = 0; i < frames; i++) { channels[0][i] = all[i * 2]; channels[1][i] = all[i * 2 + 1]; }
  return { channels, sampleRate: view.getUint32(24, true) };
}
export function interleave([left, right = left]) {
  const out = new Float32Array(left.length * 2);
  for (let i = 0; i < left.length; i++) { out[i * 2] = left[i]; out[i * 2 + 1] = right[i]; }
  return out;
}

export async function renderPlugin(job, state, input, signal) {
  if (!LOCAL_SERVER) throw Object.assign(new Error('Los plugins solo funcionan en la edición de tu PC.'), { status: 404 });
  const r = await fetch('/__vst/render', { method: 'POST', body: packBody(job, state, input), signal });
  if (!r.ok) throw await failure(r);
  return readWav(await r.arrayBuffer());
}
async function post(path, body = '') {
  const r = await fetch(path, { method: 'POST', body });
  if (!r.ok) throw await failure(r);
  return r.json();
}
export const startSession = (json, state, input, effects) => post('/__vst/live', packBody(json, state, input, effects)).then((x) => x.session);
export const sendOrders = (session, orders) => post(`/__vst/send?session=${session}`, JSON.stringify(orders));
export const rescan = () => post('/__vst/scan');
export const askFolder = () => post('/__vst/folder');
export const forgetFolder = (index) => post('/__vst/folder/remove', JSON.stringify({ index }));
export async function takePicture(plugin, signal) {
  const r = await fetch('/__vst/picture', { method: 'POST', body: JSON.stringify({ plugin }), signal });
  if (!r.ok) throw await failure(r);
  return r.json();
}
export const pictureUrl = (name) => `/__vst/picture?name=${encodeURIComponent(name)}`;
export async function fetchPlugins() {
  if (!LOCAL_SERVER) return { supported: false, available: false, plugins: [], broken: [], scanning: null };
  const r = await fetch('/__vst/plugins');
  if (!r.ok) throw await failure(r);
  return r.json();
}
