// Plugins that stay loaded: the keys play them at once, and their window opens and closes on request.
import { sendOrders, startSession } from './client.js';
import { fingerprint } from './model.js';
import { getState } from './store.js';

const IDLE = 3 * 60_000;
const MAX_HIDDEN = 2;
const BLOCK = 256; // frames the helper computes at a time
const sessions = new Set();
const failed = new Set(); // effects that did not work for the keys: they are not tried with every note
const loaded = new WeakMap(); // audio context → its player module
let listener = null;
export const onLiveChange = (fn) => { listener = fn; };
const notify = (s, event) => listener?.(s, event);

const player = (ctx) => {
  if (!loaded.has(ctx)) loaded.set(ctx, ctx.audioWorklet.addModule(new URL('./live-worklet.js', import.meta.url)));
  return loaded.get(ctx);
};

/** The effects behind a plugin, as text: another list needs another session. */
const chainName = (chain) => chain.map((x) => `${x.id}:${x.state ?? ''}`).join('|');

/**
 * One loaded plugin. `ref` is what the song keeps about it; `owner` says where: { track, uid }.
 * `chain` are the effects of the track that follow it, so that the keys are heard through them.
 */
class Live {
  constructor(ref, owner, chain = []) {
    Object.assign(this, { ref: { ...ref }, owner, chain, chainName: chainName(chain), panel: false, range: null, params: null, delay: null, status: 'opening', window: false, dirty: false, latest: null, base: null, tag: 0, waits: new Map(), used: Date.now(), queue: [], dest: null });
  }

  /** With `stream` the plugin is an effect and `this.entry` is where the page plays into it. */
  async start(ctx, { window = false, tempo = 120, input = null, stream = false } = {}) {
    this.ctx = ctx;
    this.input = Boolean(input);
    const [saved, ...effects] = await Promise.all([this.ref, ...this.chain].map((x) => (x.state ? getState(x.state) : null)));
    if (this.ref.state && !saved) throw new Error('Falta el sonido guardado de este plugin.');
    await player(ctx);
    this.id = await startSession({ plugin: this.ref.id, rate: Math.round(ctx.sampleRate), tempo, window, ...(stream ? { stream } : {}) }, saved, input, this.chain.map((x, i) => ({ plugin: x.id, state: effects[i] })));
    this.node = new AudioWorkletNode(ctx, 'nova-vst-player', { numberOfInputs: 0, outputChannelCount: [2] });
    if (this.dest) this.node.connect(this.dest);
    const { port1, port2 } = new MessageChannel();
    this.node.port.postMessage({ port: port1 }, [port1]);
    this.worker = new Worker(new URL('./live-worker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }) => (data.state ? this.onState(data.state) : this.onNews(data.news));
    this.worker.postMessage({ url: new URL(`/__vst/stream?session=${this.id}`, location.href).href, port: port2 }, [port2]);
  }

  /** From here on what plays into `entry` travels to the plugin. Nothing is sent before it is ready: it would pile up. */
  feed() {
    this.capture = new AudioWorkletNode(this.ctx, 'nova-vst-capture', { numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
    this.entry.connect(this.capture);
    const line = new MessageChannel();
    this.capture.port.postMessage({ port: line.port1 }, [line.port1]);
    this.worker.postMessage({ feed: new URL(`/__vst/feed?session=${this.id}`, location.href).href, port: line.port2 }, [line.port2]);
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
      this.behind = news.latency;
      setTimeout(() => this.measure().then((x) => { if (x) { this.delay = Math.round(x.delay); notify(this, 'measured'); } }), 1500);
      if (this.entry) this.feed();
      this.dry?.gain.setTargetAtTime(0, this.ctx.currentTime + 0.03, 0.01); // from now on through the effects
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
    } else if (news.type === 'bend') this.range = { up: news.up, down: news.down };
    else if (news.type === 'params') {
      if (!news.from) this.incoming = [];
      this.incoming.push(...news.list.map(([id, title, units, group, steps, initial, value, text]) => ({ id, title, units, group, steps, initial, value, text })));
      if (this.incoming.length < news.total) return;
      this.params = new Map(this.incoming.map((x) => [x.id, x]));
      notify(this, 'params');
    } else if (news.type === 'values') {
      for (const [id, value, text] of news.list) Object.assign(this.params?.get(id) ?? {}, { value, text });
      notify(this, 'values');
    } else if (news.type === 'names') {
      const own = this.params?.get(news.id);
      if (own) own.names = news.list;
      notify(this, 'values');
    } else if (news.type === 'error') this.end('error', news.error);
    else if (news.type === 'ended') { this.noWindow = news.noWindow === true; this.end(news.clean ? 'over' : 'crashed'); }
    else if (news.type === 'gone') this.end('over');
  }

  onState(bytes) { this.arrived = bytes; this.latest = bytes; } // it travels right before its news

  settle(tag, value) { this.waits.get(String(tag))?.(value); this.waits.delete(String(tag)); }

  /** Move one of its controls from our own window. */
  turn(id, value) {
    this.dirty = this.touched = true;
    this.moves ??= new Map();
    this.moves.set(id, value);
    this.moving ??= setTimeout(() => {
      this.moving = null;
      this.order(...[...this.moves].slice(0, 200).map(([key, v]) => ['set', key, v]));
      this.moves.clear();
    }, 25);
    clearTimeout(this.copying);
    this.copying = setTimeout(() => this.save(), 1500); // a copy at hand in case the plugin closes by itself
  }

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
    if (this.entry && how !== 'over') failed.add(`${this.ref.id}|${this.chainName}`);
    this.window = false;
    for (const tag of [...this.waits.keys()]) this.settle(tag, this.latest);
    this.worker?.terminate();
    this.node?.disconnect();
    this.node?.port.close();
    this.entry?.disconnect();
    this.capture?.port.close();
    sessions.delete(this);
    notify(this, how, text);
  }

  /** Milliseconds between playing and hearing, the audio waiting to be played, and how many times it ran out. */
  async measure() {
    const ask = (node) => new Promise((done) => {
      if (!node) return done(null);
      node.port.onmessage = ({ data }) => done(data);
      node.port.postMessage({ ask: true });
      setTimeout(() => done(null), 1000);
    });
    const [heard, sent] = await Promise.all([ask(this.node), ask(this.capture)]);
    if (!heard) return null;
    const ms = (frames) => (frames / this.ctx.sampleRate) * 1000;
    // Frame number n that goes in is frame number n that comes out: the trip is the distance between the two counters.
    const trip = this.capture ? (sent ? (heard.at - heard.read) - sent.from : NaN) : heard.frames + BLOCK;
    return { ms: ms(heard.frames), gaps: heard.gaps, target: heard.target, delay: ms(trip + (this.behind ?? 0)) };
  }
}

export const liveSessions = () => [...sessions];
/** The session of this place of the song. With its window open it is followed even while its sound is being changed. */
export const sessionFor = (ref, owner, chain = null) => [...sessions].find((s) => s.ref.id === ref.id && s.owner.track === owner.track && s.owner.uid === owner.uid && (s.window || s.panel || (s.ref.state === ref.state && (!chain || s.chainName === chainName(chain))))) ?? null;

export function openLive(ctx, ref, owner, options = {}) {
  if (owner.track) for (const s of [...sessions]) if (!s.window && !s.panel && s.owner.track === owner.track && s.owner.uid === owner.uid) s.close(); // an older version of the same place
  const hidden = [...sessions].filter((s) => !s.window && !s.panel && s.status === 'ready').sort((a, b) => a.used - b.used);
  while (hidden.length >= MAX_HIDDEN) hidden.shift().close();
  const s = new Live(ref, owner, options.chain);
  if (options.stream) s.entry = ctx.createGain();
  if (options.panel) s.panel = true;
  sessions.add(s);
  notify(s, 'opening');
  s.start(ctx, options).catch((err) => s.end('error', err.message));
  return s;
}
export const closeAll = () => { for (const s of [...sessions]) s.close(); };

if (globalThis.document) setInterval(() => { for (const s of [...sessions]) if (!s.window && !s.panel && s.status === 'ready' && Date.now() - s.used > IDLE) s.close(); }, 30_000);

/** Position of the wheel for these cents, with the range measured in this sound (two semitones until it is known). */
export function wheelAt(cents, range) {
  const most = (cents > 0 ? range?.up : range?.down) || 200;
  return Math.min(1, Math.max(0, 0.5 + cents / most / 2));
}

/**
 * Where the live voices of a track that is not a plugin play, so that they go through its VST effects.
 * While the effects load they are heard without them.
 */
export function throughEffects(ctx, track, chain, dest, tempo) {
  if (!ctx.audioWorklet || typeof ctx.resume !== 'function') return dest;
  const [first, ...rest] = chain;
  const owner = { track, uid: 'keys' };
  if (failed.has(`${first.id}|${chainName(rest)}`)) return dest;
  let live = sessionFor(first, owner, rest);
  if (!live) {
    live = openLive(ctx, first, owner, { stream: true, chain: rest, tempo });
    live.dry = ctx.createGain();
    live.entry.connect(live.dry);
  }
  live.used = Date.now();
  if (live.straight !== dest) { live.dry.disconnect(); live.dry.connect(dest); live.straight = dest; }
  live.to(dest);
  return live.entry;
}

const SILENT = { release() {}, bend() {}, kill() {} };
let guide = { place: () => null, tempo: () => 120, effects: () => [] };
/** The studio says which track plays these settings. */
export const setGuide = (g) => { guide = g; };

/** A key on a plugin track: the same handle as any other voice of the app. */
export function startPlugin(ctx, s, midi, time, velocity, dest) {
  const pitch = midi + 12 * (s.octave ?? 0);
  if (!s.vst || !ctx.audioWorklet || typeof ctx.resume !== 'function' || ctx instanceof (globalThis.OfflineAudioContext ?? Function) || pitch < 0 || pitch > 127) return SILENT;
  const place = guide.place(s, dest); // the track that plays, and the entry of its channel
  if (!place) return SILENT;
  const owner = { track: place.track, uid: null };
  const chain = guide.effects(place.track);
  const live = sessionFor(s.vst, owner, chain) ?? openLive(ctx, s.vst, owner, { tempo: guide.tempo(), chain });
  live.to(place.input);
  const wait = Math.max(0, (time - ctx.currentTime) * 1000 - 5);
  const opening = live.status === 'opening';
  if (opening) live.queue = live.queue.filter(([word]) => word !== 'on' && word !== 'off'); // while it loads, only the last key counts
  const on = () => live.order(['on', pitch, Math.min(1, Math.max(0.01, velocity))]);
  wait > 1 && !opening ? setTimeout(on, wait) : on();
  const off = () => live.order(['off', pitch]);
  let seat = 0; // cents of the tuning of the track
  return {
    release: (at = ctx.currentTime) => {
      if (live.status === 'opening') { setTimeout(function later() { if (live.status === 'opening') setTimeout(later, 200); else setTimeout(off, 600); }, 200); return; }
      setTimeout(off, Math.max(0, (at - ctx.currentTime) * 1000));
    },
    bend: (cents) => live.order(['cc', 129, wheelAt(seat + cents, live.range)]),
    tune: (cents) => { seat = cents; live.order(['cc', 129, wheelAt(cents, live.range)]); },
    kill: off,
  };
}
