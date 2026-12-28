// Plugin audio on the timeline. A plugin computes each turn of a pattern ahead of time, or a whole track
// for effects; here that audio is prepared, remembered and placed exactly where the notes were.
import { LOCAL_SERVER } from '../runtime.js';
import { audible } from '../groups.js';
import { isFrozen } from '../frozen.js';
import { effectsOf, fingerprint, instrumentWork, RATE, TAIL, trackSignature, turnsOf, usesPlugin } from './model.js';
import { interleave, renderPlugin } from './client.js';
import { blend } from './expression.js';
import { getAudio, getState, putAudio } from './store.js';

const KEEP_BUFFERS = 700 * 1024 * 1024;
const buffers = new Map(); // key → { buffer, used }
const pending = new Map(); // key → { job: promise of the buffer, stop: AbortController, wanted: Set of claims }
const latest = new WeakMap(); // project → Map(«mode|track» → claim of its last preparation)
const lists = new WeakMap(); // project → Map(«mode|track» → turns with their audio)
const heard = new Map(); // «mode|track|start» → last turn that sounded, for when the plugin is missing
const state = new Map(); // track → { kind: 'working'|'missing'|'error', text }
let clock = 0;
let tell = null;
let renderDry = null;
let backend = { render: renderPlugin, getAudio, putAudio, getState, local: LOCAL_SERVER };

/** The sequencer hands over its track renderer (effects need the track before its channel). */
export const setDryRenderer = (fn) => { renderDry = fn; };
/** What a track sounds like before its plugin effects: two channels at 48 kHz. */
export const dryTrack = (p, id, mode, takes) => renderDry(p, id, { buffers: takes, tail: 0, mode });
export const onPluginState = (fn) => { tell = fn; };
/** For tests: another way to compute and to keep audio. */
export const setBackend = (other) => { backend = { ...backend, ...other }; };
export const pluginState = (id) => state.get(id) ?? null;
export function mark(id, value) {
  const old = state.get(id);
  if (old?.kind === value?.kind && old?.text === value?.text) return;
  if (value) state.set(id, value);
  else state.delete(id);
  tell?.();
}

const toBuffer = ({ channels, sampleRate }) => {
  const b = new AudioBuffer({ length: Math.max(1, channels[0].length), numberOfChannels: 2, sampleRate });
  channels.forEach((data, c) => b.copyToChannel(data, c));
  return b;
};
function remember(key, buffer) {
  buffers.set(key, { buffer, used: ++clock });
  let total = [...buffers.values()].reduce((n, x) => n + x.buffer.length * 8, 0);
  for (const [k, x] of [...buffers].sort((a, b) => a[1].used - b[1].used)) {
    if (total <= KEEP_BUFFERS) break;
    if (k === key) continue;
    buffers.delete(k); // whoever is playing it keeps it alive
    total -= x.buffer.length * 8;
  }
  return buffer;
}
export const ready = (key) => { const x = buffers.get(key); if (x) x.used = ++clock; return x?.buffer ?? null; };

/** Audio under a name: from memory, from this browser or computed now. It stops when nobody wants it any more. */
export function obtain(key, claim, compute) {
  const have = ready(key);
  if (have) return Promise.resolve(have);
  let entry = pending.get(key);
  if (!entry) {
    const stop = new AbortController();
    const job = (async () => {
      const kept = await backend.getAudio(key).catch(() => null);
      if (kept) return remember(key, toBuffer(kept));
      const audio = await compute(stop.signal);
      Promise.resolve(backend.putAudio(key, audio)).catch(() => { /* a full disk only means computing it again */ });
      return remember(key, toBuffer(audio));
    })().finally(() => { if (pending.get(key) === entry) pending.delete(key); });
    entry = { job, stop, wanted: new Set() };
    pending.set(key, entry);
  }
  entry.wanted.add(claim);
  return entry.job;
}
/** A newer version of the track replaces this claim: what only it wanted is no longer computed. */
export function release(claim) {
  for (const [key, entry] of pending) if (entry.wanted.delete(claim) && !entry.wanted.size) { pending.delete(key); entry.stop.abort(); }
}
/** Take the place of the previous preparation of the same track. */
function claimFor(p, t, mode) {
  if (!latest.has(p)) latest.set(p, new Map());
  const name = `${mode}|${t.id}`;
  const old = latest.get(p).get(name);
  const claim = { current: () => latest.get(p).get(name) === claim, old };
  latest.get(p).set(name, claim);
  return claim;
}

async function stateOf(hash) {
  if (!hash) return null;
  const bytes = await backend.getState(hash).catch(() => null);
  if (!bytes) throw Object.assign(new Error('Falta el sonido guardado de este plugin: abre el archivo .novadaw de la canción.'), { lost: true });
  return bytes;
}
async function compute(job, hash, input, signal) {
  const saved = await stateOf(hash);
  signal?.throwIfAborted();
  return backend.render(job, saved, input, signal);
}

/** The audio of one turn. Its layers are kept apart too: touching one note does not compute the others again. */
export async function computeTurn(x, signal) {
  if (!x.layers) return compute(x.job, x.state, null, signal);
  const claim = {};
  signal.addEventListener('abort', () => release(claim), { once: true });
  const parts = await Promise.all(x.layers.map((l) => obtain(l.key, claim, (stop) => compute(l.job, l.state, null, stop))));
  signal.throwIfAborted();
  return blend(parts.map((b, i) => ({ channels: [b.getChannelData(0), b.getChannelData(1)], marks: x.layers[i].marks })), RATE);
}

const listsOf = (p) => { if (!lists.has(p)) lists.set(p, new Map()); return lists.get(p); };
export const nameOf = (t) => (t.synth?.engine === 'vst' ? t.synth.vst?.name : effectsOf(t)[0]?.name) ?? 'el plugin';

function instrumentTurns(p, t, mode) {
  return turnsOf(p, t, mode).map((turn) => ({ start: turn.start, steps: turn.steps, ...instrumentWork(p, t, turn) }));
}
function use(p, t, mode, turns) {
  listsOf(p).set(`${mode}|${t.id}`, turns);
  for (const x of turns) if (x.buffer) heard.set(`${mode}|${t.id}|${x.start}`, x);
}
const before = (t, mode, start) => heard.get(`${mode}|${t.id}|${start}`)?.buffer ?? null;

/** What is already computed, at once: while the rest arrives, each place keeps its previous audio. */
export function refreshTurns(p, mode) {
  for (const t of p.tracks) {
    if (t.synth?.engine === 'vst') use(p, t, mode, t.synth.vst ? instrumentTurns(p, t, mode).map((x) => ({ ...x, buffer: ready(x.key), old: before(t, mode, x.start) })) : []);
    if (effectsOf(t).length) {
      const key = fingerprint(trackSignature(p, t, mode));
      listsOf(p).set(`${mode}|${t.id}|fx`, [{ start: 0, steps: Infinity, key, buffer: ready(key), old: before(t, `${mode}|fx`, 0) }]);
    }
  }
}

async function prepareInstrument(p, t, mode, claim, step) {
  if (!t.synth.vst) return use(p, t, mode, []);
  const turns = instrumentTurns(p, t, mode);
  const keys = new Map(turns.map((x) => [x.key, x]));
  let done = 0;
  const work = Promise.all([...keys].map(async ([key, x]) => { await obtain(key, claim, (signal) => computeTurn(x, signal)); step(++done, keys.size); }));
  if (claim.old) release(claim.old);
  await work;
  if (claim.current()) use(p, t, mode, turns.map((x) => ({ ...x, buffer: ready(x.key) })));
}

/** Bring the finished audio of a track with effects from this browser, if it is there. Its instrument is not needed then. */
async function finished(p, t, mode) {
  if (!effectsOf(t).length) return false;
  const key = fingerprint(trackSignature(p, t, mode));
  if (ready(key)) return true;
  const kept = await backend.getAudio(key).catch(() => null);
  return Boolean(kept && remember(key, toBuffer(kept)));
}

/** What a track sounds like after its plugin effects. */
export async function effectsAudio(p, t, mode, takes, signal) {
  const dry = await renderDry(p, t.id, { buffers: takes, tail: TAIL, mode });
  let audio = { channels: dry, sampleRate: RATE };
  for (const fx of effectsOf(t)) {
    audio = await compute({ plugin: fx.id, tempo: p.bpm, rate: RATE, frames: audio.channels[0].length, tail: TAIL }, fx.state, interleave(audio.channels), signal);
  }
  return audio;
}

async function prepareEffects(p, t, mode, takes, claim) {
  if (mode === 'song' && !p.clips.some((c) => c.track === t.id)) return;
  const key = fingerprint(trackSignature(p, t, mode));
  const work = obtain(key, claim, (signal) => effectsAudio(p, t, mode, takes, signal));
  if (claim.old) release(claim.old);
  const buffer = await work;
  if (!claim.current()) return;
  const turn = { start: 0, steps: Infinity, key, buffer };
  listsOf(p).set(`${mode}|${t.id}|fx`, [turn]);
  heard.set(`${mode}|fx|${t.id}|0`, turn);
}

const sentence = (t, err, sounds) => {
  const what = err.status === 404 ? `Falta ${nameOf(t)} en este PC.` : `${nameOf(t)}: ${err.message}`;
  return `${what} ${sounds ? 'Suena el último audio guardado.' : ''}`.trim();
};

/** Why a track is left without its plugin, for the notice of that track. */
export const explain = (t, err, sounds = false) => ({ kind: err.status === 404 || err.lost ? 'missing' : 'error', text: sentence(t, err, sounds) });

/**
 * Compute everything the plugins play in this song. Resolves when it is all in memory.
 * With `strict`, a track that should sound and has no audio at all is an error, so an export never loses it in silence.
 */
export async function preparePlugins(p, { mode = 'song', buffers: takes = null, strict = false, only = null } = {}) {
  const tracks = p.tracks.filter((t) => usesPlugin(t) && (!only || only.has(t.id)));
  if (!tracks.length) return;
  refreshTurns(p, mode);
  await Promise.all(tracks.map(async (t) => {
    const claim = claimFor(p, t, mode);
    // Quick answers from memory do not need a word.
    const say = setTimeout(() => { if (claim.current()) mark(t.id, { kind: 'working', text: `Preparando ${nameOf(t)}…` }); }, 150);
    const step = (done, total) => { if (total > 1 && claim.current() && state.get(t.id)?.kind === 'working') mark(t.id, { kind: 'working', text: `Preparando ${nameOf(t)}… ${done} de ${total}` }); };
    try {
      if (t.synth?.engine === 'vst' && !await finished(p, t, mode)) await prepareInstrument(p, t, mode, claim, step);
      if (effectsOf(t).length) await prepareEffects(p, t, mode, takes, claim);
      clearTimeout(say);
      if (claim.current()) mark(t.id, null);
    } catch (err) {
      clearTimeout(say);
      if (!claim.current() && !strict) return; // something newer is on its way
      const list = pluginTurns(p, t, mode) ?? [];
      const sounds = list.length > 0 && list.every((x) => x.buffer ?? x.old);
      mark(t.id, explain(t, err, sounds));
      if (strict && !sounds && audible(p, t)) throw new Error(`La pista «${t.name}» no puede sonar. ${sentence(t, err, false)} Silencia esa pista o cambia su sonido para seguir.`);
    }
  }));
}

/** Audio that stands for the notes of a track, or null when the track plays by itself. A performance (`p.cells`) decides it step by step. */
export function pluginTurns(p, t, mode, step = 0) {
  if (t.synth?.engine !== 'vst' && !effectsOf(t).length) return null;
  if (p.cells) return p.cells.turns(p, t, step);
  if (!lists.get(p)?.has(`${mode}|${t.id}`) && !lists.get(p)?.has(`${mode}|${t.id}|fx`)) refreshTurns(p, mode); // a draft or an undone version
  const own = lists.get(p);
  if (effectsOf(t).length) {
    const fx = own?.get(`${mode}|${t.id}|fx`);
    if (fx?.[0].buffer ?? fx?.[0].old) return fx;
  }
  return t.synth?.engine === 'vst' ? own?.get(`${mode}|${t.id}`) ?? [] : null;
}

/** Start the audio of the plugins that begins at this step (or is already under way, when playback starts here). */
export function playPlugins(ctx, graph, { project: p, mode, step, time, sps, chase, only, skip, onRegion }) {
  for (const t of p.tracks) {
    if (!usesPlugin(t) || (mode === 'song' && isFrozen(p, t)) || t.id === skip || (only && !only.has(t.id))) continue;
    for (const x of pluginTurns(p, t, mode, step) ?? []) {
      const into = step - x.start;
      if (into !== 0 && !(chase && into > 0 && into < x.steps)) continue;
      const buffer = x.buffer ?? x.old;
      const offset = into * sps;
      if (!buffer || offset >= buffer.duration) continue;
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buffer;
      src.connect(gain).connect(graph.input(t.id));
      if (into > 0) { gain.gain.setValueAtTime(0, time); gain.gain.linearRampToValueAtTime(1, time + 0.005); }
      src.start(Math.max(0, time), offset);
      const end = time + (Math.min(x.steps, 1e6) - into) * sps;
      onRegion?.({ end, kill(at) {
        if (at >= end - 0.001) return; // its bar is over: the echo rings on
        gain.gain.setValueAtTime(1, at);
        gain.gain.linearRampToValueAtTime(0, at + 0.008);
        src.stop(at + 0.01);
      } });
    }
  }
}

/** Names of the audio a song plays in its arrangement, to carry it inside the file. */
export function audioKeys(p) {
  return [...new Set(p.tracks.flatMap((t) => (effectsOf(t).length ? [fingerprint(trackSignature(p, t, 'song'))] : t.synth?.engine === 'vst' && t.synth.vst ? instrumentTurns(p, t, 'song').map((x) => x.key) : [])))];
}
