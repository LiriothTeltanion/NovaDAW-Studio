// Joins the plugins with the open song: the list of what is installed, their windows, and the audio they owe.
import { interleave, fetchPlugins, rescan, sendOrders } from './client.js';
import { liveSessions, onLiveChange, openLive, sessionFor, setGuide, throughEffects } from './live.js';
import { effectsOf, fingerprint, MAX_EFFECTS, usesPlugin } from './model.js';
import { dryTrack, onPluginState, pluginState, preparePlugins, refreshTurns } from './playback.js';
import { putState } from './store.js';
import { LOCAL_SERVER } from '../runtime.js';
import { trackOf } from '../project.js';
import { uid } from '../util.js';

const HEARD = 60; // seconds of the track an effect hears in its window

/** Leave the keyboard free after choosing: the space bar plays, and Tab goes on from the same place. */
const freeKeys = () => setTimeout(() => { if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); });

export function createPlugins(app, { knobs }) {
  const watchers = new Set();
  const list = { asked: false, supported: LOCAL_SERVER, available: false, plugins: [], broken: [], folders: [], scanning: null, error: null };
  const tell = () => { for (const fn of watchers) fn(); };
  const redraw = () => { app.refresh(); tell(); };

  // ---------- what is installed ----------

  let polling = null;
  /** Ask the server once, and keep asking while it looks for plugins. */
  async function load() {
    list.asked = true;
    clearTimeout(polling);
    try { Object.assign(list, { error: null }, await fetchPlugins()); } catch (err) { list.error = err.message; }
    if (list.scanning) polling = setTimeout(load, 700);
    redraw();
  }
  const take = (answer) => { Object.assign(list, answer); if (list.scanning) polling = setTimeout(load, 700); redraw(); return answer; };
  const search = () => rescan().then(take, (err) => app.status(err.message, 'bad'));
  const find = (id) => list.plugins.find((x) => x.id === id) ?? null;

  // ---------- the audio they owe ----------

  let signature = '';
  let timer = null;
  let work = Promise.resolve();
  const modeOf = () => (app.project.playMode === 'song' ? 'song' : 'pattern');
  /** After any change: look at once for what is ready, and compute the rest when the hand rests. */
  function sync() {
    const p = app.project;
    for (const s of liveSessions()) placeOutput(s);
    if (!p.tracks.some(usesPlugin)) return;
    clearTimeout(timer);
    timer = setTimeout(prepare, 350);
  }
  function prepare() {
    clearTimeout(timer);
    const p = app.project;
    if (!p.tracks.some(usesPlugin)) return Promise.resolve();
    const mode = modeOf();
    const sign = JSON.stringify([p.id, mode, p.bpm, p.swing, p.tracks, p.patterns, p.clips, p.curves, p.currentPattern]);
    if (sign === signature) return work;
    signature = sign;
    refreshTurns(p, mode);
    work = preparePlugins(p, { mode, buffers: app.buffers }).catch(() => {});
    return work;
  }
  let waiting = false;
  /** Before playing: wait for the audio that is on its way. Asking again starts without it. */
  async function ready() {
    if (waiting) { waiting = false; return; }
    const job = prepare();
    waiting = true;
    const say = setTimeout(() => app.status('Preparando los VST de esta canción… Pulsa Espacio otra vez para empezar sin esperar.'), 400);
    await Promise.race([job, new Promise((go) => { const look = setInterval(() => { if (!waiting) { clearInterval(look); go(); } }, 60); job.then(() => clearInterval(look)); })]);
    clearTimeout(say);
    waiting = false;
  }
  const retry = () => { signature = ''; return prepare(); };
  onPluginState(redraw);

  // ---------- windows ----------

  const refOf = (owner) => {
    const t = trackOf(app.project, owner.track);
    return owner.uid ? t?.vstfx?.find((x) => x.uid === owner.uid) ?? null : t?.synth?.engine === 'vst' ? t.synth.vst : null;
  };
  /** The effects that the keys of a track go through. */
  const chainOf = (id) => { const t = trackOf(app.project, id); return t ? effectsOf(t) : []; };
  const session = (owner) => { const ref = refOf(owner); return ref && sessionFor(ref, owner); };
  function placeOutput(s) {
    const { graph, monitor } = app.audio ?? {};
    if (graph) s.to(trackOf(app.project, s.owner.track) ? graph.input(s.owner.track) : monitor.input);
  }
  setGuide({
    place(synth) {
      const t = app.project.tracks.find((x) => x.synth === synth) ?? app.project.tracks.find((x) => x.synth?.vst && x.synth.vst.id === synth.vst.id && x.synth.vst.state === synth.vst.state);
      return t ? { track: t.id, input: app.audio.graph.input(t.id) } : null;
    },
    tempo: () => app.project.bpm,
    effects: chainOf,
  });
  /** Where the keys of a track play. Only a track with VST effects makes a detour. */
  function entry(id, dest) {
    const t = trackOf(app.project, id);
    const chain = LOCAL_SERVER && t && t.synth?.engine !== 'vst' ? effectsOf(t) : [];
    return chain.length ? throughEffects(app.audio.ctx, id, chain, dest, app.project.bpm) : dest;
  }

  /** Open the plugin's own window. An effect also receives the sound of its track, to hear what it does. */
  async function openWindow(owner, ref = refOf(owner)) {
    if (!ref) return null;
    if (find(ref.id)?.noWindow) return openControls(owner, ref);
    const have = sessionFor(ref, owner);
    if (have) { have.order(['show']); return have; }
    app.status(`Abriendo ${ref.name}… La primera vez puede tardar medio minuto.`);
    return begin(owner, ref, { window: true });
  }
  async function begin(owner, ref, options) {
    const { ctx } = app.ensureAudio();
    let input = null;
    if (owner.uid) {
      const dry = await dryTrack(app.project, owner.track, modeOf(), app.buffers).catch(() => null);
      if (dry) input = interleave(dry.map((c) => c.subarray(0, HEARD * 48000)));
    }
    const s = openLive(ctx, ref, owner, { ...options, tempo: app.project.bpm, input, chain: owner.uid ? [] : chainOf(owner.track) });
    placeOutput(s);
    return s;
  }

  // ---------- controls ----------

  const panels = new Map(); // session → its window of knobs
  /** Every control of the plugin in a window of ours. */
  async function openControls(owner, ref = refOf(owner)) {
    if (!ref) return null;
    const s = sessionFor(ref, owner) ?? await begin(owner, ref, { panel: true });
    if (panels.has(s)) { panels.get(s).node.focus(); return s; }
    s.panel = true;
    s.order(['params']);
    panels.set(s, knobs(app, s, { onClose: () => closeControls(s) }));
    redraw();
    return s;
  }
  async function closeControls(s) {
    panels.delete(s);
    s.playing = false;
    if (s.input) sendOrders(s.id, [['pause']]).catch(() => {});
    if (s.status === 'ready' && s.touched && refOf(s.owner)) await apply(s);
    s.panel = false;
    if (!s.window && (s.owner.uid || !s.owner.track)) s.close(); // an instrument stays at hand for the keys
    redraw();
  }

  /** Keep the sound chosen in the window as the sound of the song. */
  async function apply(s, bytes = null) {
    const data = bytes ?? await s.save();
    if (!data) return app.status(`${s.ref.name} no entregó su sonido. Vuelve a probar.`, 'warn');
    s.dirty = false;
    const hash = fingerprint(data);
    const ref = refOf(s.owner);
    if (!ref || ref.id !== s.ref.id || ref.state === hash) return redraw();
    await putState(hash, data);
    s.ref.state = hash;
    app.commit(`Sonido de ${ref.name}`, () => { refOf(s.owner).state = hash; });
    retry();
    app.status(`Sonido de ${ref.name} guardado en la canción.`, 'good');
    return undefined;
  }

  onLiveChange((s, event, text) => {
    const { name } = s.ref;
    const panel = panels.get(s);
    if (event === 'values') return panel?.values();
    if (panel && event === 'changed') s.order(['read', ...panel.ids()]);
    if (panel && ['over', 'crashed', 'error'].includes(event)) { panels.delete(s); panel.close(); }
    else if (event === 'params') panel?.draw();
    else panel?.top();
    if (s.owner.uid === 'keys') return keysNews(s, event);
    if (event === 'window') app.status(refOf(s.owner) && s.owner.uid ? `${name} está abierto en su ventana. Pulsa «Oír la pista por él» para escuchar los cambios y ciérrala cuando te guste.` : refOf(s.owner) ? `${name} está abierto en su ventana. Toca con A W S E D F… y ciérrala cuando te guste.` : `${name} está abierto para probarlo. Lo que elijas se guarda cuando lo uses en una pista.`);
    if (event === 'nowindow') app.status(`${name} no pudo abrir su ventana. Suena con su sonido actual.`, 'warn');
    if (event === 'saved') {
      // Closing without touching anything is not a change, even when the plugin writes its sound differently.
      const same = s.base && fingerprint(s.latest) === s.base;
      if (refOf(s.owner)) { if (!same) apply(s, s.latest); } else s.close();
    }
    if (event === 'crashed' && s.noWindow) {
      const known = find(s.ref.id);
      if (known) known.noWindow = true;
      app.status(`La ventana de ${name} se cierra sola. Te abro sus mandos.`, 'warn');
      openControls(s.owner, refOf(s.owner) ?? s.ref);
    } else if (event === 'crashed') {
      const rescued = refOf(s.owner) && s.touched && s.latest;
      if (rescued) apply(s, s.latest).then(() => app.status(`${name} se cerró solo. Guardé el último sonido que tenía.`, 'warn'));
      else app.status(`${name} se cerró solo. La canción sigue con su último sonido.`, 'warn');
    }
    if (event === 'error') app.status(`${name}: ${text}`, 'bad');
    redraw();
    return undefined;
  });
  /** The effects that the keys go through. */
  function keysNews(s, event) {
    if (event === 'opening') app.status(`Preparando ${s.ref.name} para tocar a través de él… Mientras, las teclas suenan sin el efecto.`);
    if (event === 'measured') { app.status(`Tus teclas ya suenan a través de ${[s.ref, ...s.chain].map((x) => x.name).join(' y ')}, con unos ${s.delay} ms de retraso.`, 'good'); redraw(); }
    if (event === 'crashed' || event === 'error') app.status(`Las teclas suenan sin ${s.ref.name}: no pudo funcionar en directo. En la canción sí se aplica.`, 'warn');
  }
  /** Milliseconds that the keys of this track take, once measured. */
  const delayOf = (id) => liveSessions().find((s) => s.owner.track === id && s.status === 'ready' && (s.owner.uid === 'keys' || !s.owner.uid))?.delay ?? null;

  // ---------- changes in the song ----------

  const refFrom = (plugin) => ({ id: plugin.id, name: plugin.name, vendor: plugin.vendor, state: null });
  /** A window opened just to try the plugin becomes the window of this track. */
  async function adopt(plugin, owner) {
    const s = liveSessions().find((x) => x.ref.id === plugin.id && !x.owner.track && x.window);
    if (!s) return;
    s.owner = owner;
    placeOutput(s);
    await apply(s);
  }
  function setInstrument(track, plugin) {
    for (const s of liveSessions()) if (s.owner.track === track && !s.owner.uid) s.close();
    app.commit(`Usar ${plugin.name}`, (p) => { const t = trackOf(p, track); Object.assign(t.synth, { engine: 'vst', vst: refFrom(plugin) }); t.preset = null; });
    sync();
    freeKeys();
    adopt(plugin, { track, uid: null });
  }
  function addEffect(track, plugin) {
    const t = trackOf(app.project, track);
    if ((t.vstfx?.length ?? 0) >= MAX_EFFECTS) { app.status(`Una pista admite ${MAX_EFFECTS} efectos VST.`, 'warn'); return null; }
    const id = uid('fx');
    app.commit(`Añadir ${plugin.name}`, (p) => { const x = trackOf(p, track); x.vstfx = [...x.vstfx ?? [], { uid: id, ...refFrom(plugin), on: true }]; });
    sync();
    freeKeys();
    adopt(plugin, { track, uid: id });
    return id;
  }
  function editEffect(track, id, label, change) {
    app.commit(label, (p) => {
      const t = trackOf(p, track);
      const at = t.vstfx.findIndex((x) => x.uid === id);
      change(t.vstfx, at);
      if (!t.vstfx.length) delete t.vstfx;
    });
    sync();
  }
  function removeEffect(track, id) {
    for (const s of liveSessions()) if (s.owner.uid === id) s.close();
    editEffect(track, id, 'Quitar un efecto VST', (l, at) => l.splice(at, 1));
  }

  return {
    list, load, take, search, find, sync, prepare, retry, openWindow, openControls, entry, delayOf, apply, session, setInstrument, addEffect, editEffect, removeEffect, ready,
    refOf,
    has: (s) => Boolean(refOf(s.owner)),
    state: pluginState,
    /** Shown only on a computer that can run them, or in a song that already has them. */
    get visible() { return LOCAL_SERVER && (!list.asked || list.supported); },
    watch(fn) { watchers.add(fn); return () => watchers.delete(fn); },
    listen: (s, on) => sendOrders(s.id, [[on ? 'play' : 'pause']]),
  };
}
