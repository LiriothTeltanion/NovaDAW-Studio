// «Operador» as a sound source: one worklet node per note. Measured against rendering notes to buffers
// on the page: the same samples, without blocking the scheduler for a chord with long tails.
import { rand } from '../rand.js';
import { defaultFm } from '../operador.js';
import { planNote, renderNote } from './operador-dsp.js';

const ready = new WeakSet();
const loading = new WeakMap();
/** Load the worklet on a context. Resolves to whether notes can use it. */
export function prepareOperador(ctx) {
  if (!ctx.audioWorklet) return Promise.resolve(false); // pages without a secure address
  if (!loading.has(ctx)) {
    loading.set(ctx, ctx.audioWorklet.addModule(new URL('./operador-worklet.js', import.meta.url)).then(() => { ready.add(ctx); return true; }, () => false));
  }
  return loading.get(ctx);
}

const SPARE_SECONDS = 8;
const spare = new Map();
/** The same note as a buffer. Its operators do not hear the key being released, only the shared envelope does. */
function bufferNode(ctx, plan, time) {
  const key = JSON.stringify([ctx.sampleRate, { ...plan, seed: 0 }]);
  let buffer = spare.get(key);
  if (!buffer) {
    buffer = ctx.createBuffer(2, SPARE_SECONDS * ctx.sampleRate, ctx.sampleRate);
    renderNote(plan, ctx.sampleRate, SPARE_SECONDS).forEach((data, c) => buffer.copyToChannel(data, c));
    if (spare.size > 60) spare.delete(spare.keys().next().value);
    spare.set(key, buffer);
  }
  const node = ctx.createBufferSource();
  node.buffer = buffer;
  node.start(time);
  return node;
}

const playing = new WeakMap();
/** Take notes that are over out of the graph: a worklet that has finished keeps the filters after it busy. */
function register(ctx, node) {
  const notes = (playing.get(ctx) ?? []).filter((n) => n.over > ctx.currentTime || n.node.disconnect());
  const note = { node, over: Infinity };
  notes.push(note);
  playing.set(ctx, notes);
  return note;
}

const MOST_INDEX = 1.8; // where the big control ends
export function operador(v) {
  const { ctx, s, midi, time, vel, mix } = v;
  const plan = planNote(s.fm ? s : { ...s, fm: defaultFm() }, midi + 12 * s.octave, vel, 1 + Math.floor(rand() * 2 ** 30));
  if (s.moving?.includes('fmIndex')) plan.room = Math.max(1, MOST_INDEX / Math.max(0.01, s.fmIndex));
  if (!ready.has(ctx)) {
    const node = bufferNode(ctx, plan, time);
    node.connect(mix);
    v.track(node);
    return;
  }
  const node = new AudioWorkletNode(ctx, 'nova-operador', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { plan, start: time } });
  const phase = node.parameters.get('phase');
  const note = register(ctx, node);
  // The voice handle treats every source alike: something with a detune that can be stopped.
  v.track(Object.assign(node, { detune: node.parameters.get('detune'), stop: (at) => { phase.setValueAtTime(2, at); note.over = at + 0.1; } }));
  v.onRelease = (at) => phase.setValueAtTime(1, at);
  v.shapes?.push({ param: node.parameters.get('index'), scale: 1 });
  v.moves.fmIndex = (x, at, glide) => node.parameters.get('index').setTargetAtTime(x / Math.max(0.01, s.fmIndex), at, glide);
  node.connect(mix);
}
