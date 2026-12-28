// Runs a performance with scenes: feeds the transport, remembers the last take and keeps the scenes of
// the song. The picture is in ui/scenes.js.
import { createCells } from './vst/cells.js';
import { usesPlugin } from './vst/model.js';
import { preparePlugins } from './vst/playback.js';
import { cellOf, makeScene, MAX_SCENES, Performance, placeTake, sceneFromLive, sameCell, scenesFromSong } from './session.js';
import { songSteps } from './project.js';

export function createStage(app, { ready }) {
  let performance = null;
  let take = null; // last performance that has not been thrown away
  let listening = false;
  let starting = false;
  const listeners = new Set();
  const changed = () => listeners.forEach((fn) => fn());
  const scenes = () => app.project.session?.scenes ?? [];
  const quant = () => app.project.session?.quant ?? 16;
  const cells = createCells({ takes: () => app.buffers });
  const withPlugins = () => app.project.tracks.some(usesPlugin);
  let asked = '';
  let waiting = null; // promise of the plugin audio on its way
  /** Have the plugins of the scenes computed before a hand asks for them. `first`: the scenes that cannot wait. */
  function prepare(first) {
    if (!withPlugins() || !scenes().length) return null;
    const p = app.project;
    const sign = JSON.stringify([p.id, p.bpm, p.swing, p.tracks, p.patterns, p.session]);
    if (sign === asked && !first) return waiting;
    asked = sign;
    waiting = cells.prepare(p, scenes(), first);
    return waiting;
  }
  let timer = null;

  // One object for the whole performance, so that what others remember about it stays valid.
  let draft = null;
  function song() {
    const p = app.project;
    const known = (c) => (c.takes || p.patterns[c.pattern]) && (c.track === 'master' || p.tracks.some((t) => t.id === c.track));
    const clips = listening ? take.clips : performance.clips;
    const tracks = p.tracks.some((t) => t.frozen) ? p.tracks.map((t) => (t.frozen ? { ...t, frozen: undefined } : t)) : p.tracks;
    return Object.assign(draft, p, { clips: clips.filter(known), curves: [], sections: listening ? take.sections : [], tracks, cells: listening ? null : cells, playMode: 'song', loop: { ...p.loop, on: false } });
  }

  async function begin(first, needs) {
    if (starting || stage.on) return;
    starting = true;
    if (app.playing) app.stop();
    await ready();
    await patiently(prepare(needs));
    starting = false;
    cells.reset();
    performance = new Performance({ scenes, project: () => app.project });
    first();
    draft = {};
    app.heard = song;
    const { transport, graph } = app.audio;
    transport.before = (step, time) => {
      const p = app.project;
      const before = performance.scene;
      for (const id of performance.before(step)) {
        const t = p.tracks.find((x) => x.id === id);
        if (t && usesPlugin(t)) graph.cutTrack(id, time, 0.05); // its audio carries its own tail: let it go gently
        else if (t?.type !== 'drum') graph.cutTrack(id, time);
      }
      if (performance.scene !== before) changed();
    };
    app.play({ stage: true });
    changed();
  }

  /** Wait for the plugins, but never for long: what is late enters on its next turn. */
  async function patiently(job) {
    if (!job) return;
    let stop;
    const say = setTimeout(() => app.status('Preparando los VST de esta escena… Entrarán en cuanto estén.'), 400);
    await Promise.race([job, new Promise((go) => { stop = setTimeout(go, 20_000); })]);
    clearTimeout(say);
    clearTimeout(stop);
  }

  /** Launch now, or start the performance with it. */
  function go(run, needs) {
    if (performance) { run(); changed(); } else begin(run, needs);
  }

  const stage = {
    get on() { return Boolean(performance || listening); },
    get performing() { return performance; },
    get listening() { return listening; },
    get take() { return take; },
    onChange: (fn) => { listeners.add(fn); },
    now: () => (listening ? 'La interpretación' : scenes().find((s) => s.id === performance?.scene?.id)?.name ?? 'Escenas'),

    launchScene: (id) => go(() => performance.launchScene(id, quant()), scenes().filter((s) => s.id === id)),
    /** The scenes are in sight or changed: get their plugins ready when the hand rests. */
    prepare() { clearTimeout(timer); if (withPlugins()) timer = setTimeout(prepare, 400); },
    /** A cell that plays is stopped, one that waits is taken back, any other one is launched. */
    press(track, cell) {
      if (!performance) return cell ? begin(() => performance.launch(track, cell, quant()), [{ cells: { [track]: cell } }]) : undefined;
      if (performance.queued.has(track) && performance.queued.get(track).cell === cell) performance.cancel(track);
      else if (cell && performance.live.get(track)?.cell === cell && !performance.queued.has(track)) performance.launch(track, null, quant());
      else if (cell || performance.live.has(track)) performance.launch(track, cell ?? null, quant());
      changed();
    },
    silence() { performance?.stopAll(quant()); changed(); },

    /** The transport is about to stop, by any road. */
    stopped(step) {
      if (app.audio) app.audio.transport.before = null;
      if (!stage.on) return;
      const made = performance?.finish(step ?? 0);
      if (made) take = made;
      performance = null;
      listening = false;
      app.heard = null;
      queueMicrotask(changed);
    },
    async listen() {
      if (app.playing) app.stop();
      await ready();
      if (!take) return;
      listening = true;
      draft = {};
      if (withPlugins()) await patiently(preparePlugins(song(), { mode: 'song', buffers: app.buffers }));
      if (!listening || app.playing) return;
      app.heard = song;
      app.play({ stage: true });
      changed();
    },
    discard() { take = null; changed(); },
    async keep({ replace = false } = {}) {
      if (!take) return;
      if (app.playing) app.stop();
      if (replace) await app.version('Antes de cambiar el arreglo por una interpretación', { auto: false });
      const mine = take;
      const at = app.commit(replace ? 'Arreglo desde las escenas' : 'Añadir la interpretación', (p) => placeTake(p, mine, { replace }));
      take = null;
      app.setMode?.('song');
      app.setPlayheadStart(at);
      app.status(replace ? 'La interpretación es ahora tu arreglo. El anterior está en Versiones y a un Ctrl + Z.' : `La interpretación está en el arreglo desde el compás ${at / 16 + 1}. Dale a Espacio para oírla.`, 'good');
      changed();
    },

    // ---------- scenes of the song ----------
    build() {
      const all = scenesFromSong(app.project);
      if (!all.length) return app.status('Todavía no hay nada que lanzar: escribe un patrón en Canales o empieza con una plantilla.', 'warn');
      const made = all.filter((x) => !scenes().some((s) => sameCell(s.cells, x.cells)));
      if (!made.length) return app.status('Todas las partes de tu canción ya tienen su escena.', 'good');
      app.commit('Montar escenas', (p) => { p.session = { quant: p.session?.quant ?? 16, scenes: [...(p.session?.scenes ?? []), ...made].slice(0, MAX_SCENES) }; });
      app.status(`${made.length} ${made.length === 1 ? 'escena montada' : 'escenas montadas'}. Pulsa una para que suene.`, 'good');
    },
    capture() {
      if (!performance?.live.size) return app.status('No suena nada que guardar. Lanza alguna celda primero.', 'warn');
      if (scenes().length >= MAX_SCENES) return app.status(`Caben ${MAX_SCENES} escenas. Borra alguna.`, 'warn');
      const made = sceneFromLive(performance, `Momento ${scenes().length + 1}`);
      app.commit('Guardar lo que suena', (p) => { (p.session ??= { quant: 16, scenes: [] }).scenes.push(made); });
      app.status(`«${made.name}» guarda lo que está sonando.`, 'good');
    },
    add() {
      if (scenes().length >= MAX_SCENES) return app.status(`Caben ${MAX_SCENES} escenas. Borra alguna.`, 'warn');
      app.commit('Escena nueva', (p) => { (p.session ??= { quant: 16, scenes: [] }).scenes.push(makeScene(`Escena ${p.session.scenes.length + 1}`)); });
    },
    /** Change one scene of the song. */
    edit(label, id, change) {
      app.commit(label, (p) => { const list = p.session.scenes; const i = list.findIndex((s) => s.id === id); if (i >= 0) change(list[i], i, list); if (!list.length) delete p.session; });
    },
    setQuant(value) { app.live((p) => { if (p.session) p.session.quant = value; }); changed(); },
    /** Audio of a track that can go in a cell. */
    audioOf: (track) => {
      const seen = new Set();
      return app.project.clips.filter((c) => c.track === track && c.takes && !seen.has(c.active + c.trim) && seen.add(c.active + c.trim)).map((c) => ({ name: app.project.pool.find((x) => x.id === c.active)?.name ?? 'Toma', cell: { ...cellOf(c), length: Math.max(16, Math.ceil(c.length / 16) * 16) } }));
    },
    get empty() { return !songSteps(app.project) && !Object.keys(app.project.patterns).length; },
  };
  return stage;
}
