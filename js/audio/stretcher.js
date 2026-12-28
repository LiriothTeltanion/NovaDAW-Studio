// Keeps the derived audio of the song ready: what `warp.js` asks for, computed in a worker and
// stored next to the takes under its own key. Live playback, the timeline and exports all read it.
import { neededWarps } from '../warp.js';

const SPARE = 6; // derived buffers kept after the song stops using them, for undo

let worker = null;
let serial = 0;
const waiting = new Map();

function ask(message) {
  if (!worker) {
    worker = new Worker(new URL('./stretch-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const job = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) job?.reject(new Error(data.error));
      else job?.resolve(data.result);
    };
    worker.onerror = (e) => {
      const why = new Error(e.message || 'el proceso de audio se detuvo');
      for (const job of waiting.values()) job.reject(why);
      waiting.clear();
      worker.terminate();
      worker = null;
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++serial;
    waiting.set(id, { resolve, reject });
    worker.postMessage({ ...message, id });
  });
}

const channelsOf = (b) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));

/** Tempo of a take: { bpm, sure }, or null when it has no clear pulse. */
export const tempoOf = (buffer) => ask({ op: 'tempo', channels: channelsOf(buffer), sampleRate: buffer.sampleRate });

/** Notes sung in a take and where its sounds start: { frames, notes, starts }, in seconds. */
export const voiceOf = (buffer) => ask({ op: 'voice', channels: channelsOf(buffer), sampleRate: buffer.sampleRate });

const pending = new Map(); // key → promise
const failed = new Set();
function make(key, { take, ratio, semis, work = null }, buffers) {
  if (buffers.has(key)) return Promise.resolve();
  if (pending.has(key)) return pending.get(key);
  const source = buffers.get(take);
  if (!source) return Promise.resolve();
  const job = ask({ op: 'warp', channels: channelsOf(source), sampleRate: source.sampleRate, ratio, semis, work }).then((channels) => {
    const out = new AudioBuffer({ length: Math.max(1, channels[0].length), numberOfChannels: channels.length, sampleRate: source.sampleRate });
    channels.forEach((c, i) => out.copyToChannel(c, i));
    buffers.set(key, out);
  }).finally(() => pending.delete(key));
  pending.set(key, job);
  return job;
}

/** Everything the song needs, ready before an export starts. Throws when a take cannot be processed. */
export async function prepareWarps(p, buffers) {
  if (!buffers) return;
  await Promise.all([...neededWarps(p)].map(([key, spec]) => make(key, spec, buffers)));
}

/** Is any of this region's audio still being computed? */
export const isWarping = (key) => pending.has(key) || scheduled.has(key);
export const warpFailed = (key) => failed.has(key);

const scheduled = new Set();
let timer = null;
/**
 * Follow the open song. A dragged tempo asks for many ratios, so work starts when it rests.
 * @param {(error?: Error) => void} onReady called after new audio arrives or fails
 */
export function followWarps(getProject, buffers, onReady) {
  clearTimeout(timer);
  scheduled.clear();
  const missing = [...neededWarps(getProject())].filter(([key, x]) => !buffers.has(key) && !failed.has(key) && buffers.has(x.take));
  if (!missing.length) return;
  for (const [key] of missing) scheduled.add(key);
  timer = setTimeout(async () => {
    scheduled.clear();
    const need = neededWarps(getProject());
    const old = [...buffers.keys()].filter((k) => k.includes('|') && !need.has(k));
    for (const key of old.slice(0, Math.max(0, old.length - SPARE))) buffers.delete(key);
    for (const [key, spec] of need) {
      if (buffers.has(key) || failed.has(key)) continue;
      make(key, spec, buffers).then(() => onReady(), (err) => { failed.add(key); onReady(err); });
    }
  }, 250);
}
