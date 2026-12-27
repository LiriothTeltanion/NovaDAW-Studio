// Plugins that stay loaded: the keys play them at once, and their window opens and closes on request.
import { sendOrders, startSession } from './client.js';
import { fingerprint } from './model.js';
import { getState } from './store.js';

const IDLE = 3 * 60_000;
const MAX_HIDDEN = 2;
const sessions = new Set();
const loaded = new WeakMap(); // audio context → its player module
let listener = null;
export const onLiveChange = (fn) => { listener = fn; };
const notify = (s, event) => listener?.(s, event);

const player = (ctx) => {
  if (!loaded.has(ctx)) loaded.set(ctx, ctx.audioWorklet.addModule(new URL('./live-worklet.js', import.meta.url)));
  return loaded.get(ctx);
};

/** One loaded plugin. `ref` is what the song keeps about it; `owner` says where: { track, uid }. */
class Live {
  constructor(ref, owner) {
    Object.assign(this, { ref: { ...ref }, owner, status: 'opening', window: false, dirty: false, latest: null, base: null, tag: 0, waits: new Map(), used: Date.now(), queue: [], dest: null });
  }

  async start(ctx, { window = false, tempo = 120, input = null } = {}) {
    this.ctx = ctx;
    this.input = Boolean(input);
    const saved = this.ref.state ? await getState(this.ref.state) : null;
    if (this.ref.state && !saved) throw new Error('Falta el sonido guardado de este plugin.');
    await player(ctx);
    this.id = await startSession({ plugin: this.ref.id, rate: Math.round(ctx.sampleRate), tempo, window }, saved, input);
    this.node = new AudioWorkletNode(ctx, 'nova-vst-player', { numberOfInputs: 0, outputChannelCount: [2] });
    if (this.dest) this.node.connect(this.dest);
    const { port1, port2 } = new MessageChannel();
    this.node.port.postMessage({ port: port1 }, [port1]);
    this.worker = new Worker(new URL('./live-worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }) => (data.state ? this.onState(data.state) : this.onNews(data.news));
    this.worker.postMessage({ url: new URL(`/__vst/stream?session=${this.id}`, location.href).href, port: port2 }, [port2]);
  }

  /** Send its sound to a channel of the mixer. */
  to(dest) {
    if (this.dest === dest) return;
    this.dest = dest;
    this.node?.disconnect();
    if (dest) this.node?.connect(dest);
  }

  order(...orders) {
    this.used = Date.now();
    if (this.status === 'opening') { this.queue.push(...orders); return; }
    if (this.status !== 'ready') return;
    sendOrders(this.id, orders).catch(() => { /* its end is told apart */ });
  }

  onNews(news) {
    if (news.type === 'open') {
      this.status = 'ready';
      const queue = this.queue.splice(0);
      if (queue.length) this.order(...queue);
      notify(this, 'ready');
    } else if (news.type === 'window') {
      this.window = news.open;
      if (!news.open) this.dirty = false;
      if (news.open) this.save().then((x) => { this.base = x && fingerprint(x); });
      notify(this, news.error ? 'nowindow' : news.open ? 'window' : 'closed');
    } else if (news.type === 'changed') {
      this.dirty = this.touched = true;
      this.save(); // a copy at hand in case the plugin closes by itself
      notify(this, 'changed');
    } else if (news.type === 'state') {
      this.nextTag = news.ok ? news.tag : null;
      if (!news.ok) this.settle(news.tag, null);
      else this.settle(news.tag, this.arrived);
      if (news.ok && news.tag === 'close') notify(this, 'saved');
    } else if (news.type === 'error') this.end('error', news.error);
    else if (news.type === 'ended') this.end(news.clean ? 'over' : 'crashed');
    else if (news.type === 'gone') this.end('over');
  }

  onState(bytes) { this.arrived = bytes; this.latest = bytes; } // it travels right before its news

  settle(tag, value) { this.waits.get(String(tag))?.(value); this.waits.delete(String(tag)); }

  /** Ask for its present sound. Resolves to the bytes, or null. */
  save() {
    if (this.status !== 'ready') return Promise.resolve(this.latest);
    const tag = ++this.tag;
    return new Promise((done) => {
      this.waits.set(String(tag), done);
      setTimeout(() => this.settle(tag, null), 15_000);
      this.order(['save', tag]);
    });
  }

  close() { if (this.id && this.status !== 'over') sendOrders(this.id, [['quit']]).catch(() => {}); else this.end('over'); }

  end(how, text = null) {
    if (this.status === 'over') return;
    this.status = 'over';
    this.window = false;
    for (const tag of [...this.waits.keys()]) this.settle(tag, this.latest);
    this.worker?.terminate();
    this.node?.disconnect();
    this.node?.port.close();
    sessions.delete(this);
    notify(this, how, text);
  }

  /** Milliseconds of audio waiting to be played, and how many times it ran out. */
  measure() {
    return new Promise((done) => {
      if (!this.node) return done(null);
      this.node.port.onmessage = ({ data }) => done({ ms: (data.frames / this.ctx.sampleRate) * 1000, gaps: data.gaps, target: data.target });
      this.node.port.postMessage({ ask: true });
    });
  }
}

export const liveSessions = () => [...sessions];
/** The session of this place of the song. With its window open it is followed even while its sound is being changed. */
export const sessionFor = (ref, owner) => [...sessions].find((s) => s.ref.id === ref.id && s.owner.track === owner.track && s.owner.uid === owner.uid && (s.window || s.ref.state === ref.state)) ?? null;

export function openLive(ctx, ref, owner, options) {
  const hidden = [...sessions].filter((s) => !s.window && s.status === 'ready').sort((a, b) => a.used - b.used);
  while (hidden.length >= MAX_HIDDEN) hidden.shift().close();
  const s = new Live(ref, owner);
  sessions.add(s);
  notify(s, 'opening');
  s.start(ctx, options).catch((err) => s.end('error', err.message));
  return s;
}
export const closeAll = () => { for (const s of [...sessions]) s.close(); };

if (globalThis.document) setInterval(() => { for (const s of [...sessions]) if (!s.window && s.status === 'ready' && Date.now() - s.used > IDLE) s.close(); }, 30_000);

const SILENT = { release() {}, bend() {}, kill() {} };
let guide = { place: () => null, tempo: () => 120 };
/** The studio says which track plays these settings. */
export const setGuide = (g) => { guide = g; };

/** A key on a plugin track: the same handle as any other voice of the app. */
export function startPlugin(ctx, s, midi, time, velocity, dest) {
  const pitch = midi + 12 * (s.octave ?? 0);
  if (!s.vst || !ctx.audioWorklet || typeof ctx.resume !== 'function' || ctx instanceof (globalThis.OfflineAudioContext ?? Function) || pitch < 0 || pitch > 127) return SILENT;
  const place = guide.place(s, dest); // the track that plays, and the entry of its channel
  if (!place) return SILENT;
  const owner = { track: place.track, uid: null };
  const live = sessionFor(s.vst, owner) ?? openLive(ctx, s.vst, owner, { tempo: guide.tempo() });
  live.to(place.input);
  const wait = Math.max(0, (time - ctx.currentTime) * 1000 - 5);
  const opening = live.status === 'opening';
  if (opening) live.queue = live.queue.filter(([word]) => word !== 'on' && word !== 'off'); // while it loads, only the last key counts
  const on = () => live.order(['on', pitch, Math.min(1, Math.max(0.01, velocity))]);
  wait > 1 && !opening ? setTimeout(on, wait) : on();
  const off = () => live.order(['off', pitch]);
  return {
    release: (at = ctx.currentTime) => {
      if (live.status === 'opening') { setTimeout(function later() { if (live.status === 'opening') setTimeout(later, 200); else setTimeout(off, 600); }, 200); return; }
      setTimeout(off, Math.max(0, (at - ctx.currentTime) * 1000));
    },
    bend: (cents) => live.order(['cc', 129, Math.min(1, Math.max(0, 0.5 + cents / 400))]),
    kill: off,
  };
}
