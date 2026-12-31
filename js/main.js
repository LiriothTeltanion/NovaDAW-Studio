// App core: state, undo, saving, audio, transport, keyboard and MIDI notes. Panels live in js/ui.
import { createPlugins } from './vst/studio.js';
import { backupText, restoreSounds } from './vst/songparts.js';
import { vstGallery } from './ui/vst-gallery.js';
import { knobsWindow } from './ui/vst-knobs.js';
import { createDemo, DEMO } from './demo.js';
import { SYNTH_PRESETS } from './genres.js';
import { fetchZones, prepareLibrary, setLibraryMemory, useStudioSounds, warmUp, zonesReady } from './library/bank.js';
import { SINGLE_FILE } from './assets.js';
import { LOCAL_SERVER } from './runtime.js';
import { legacySettings } from './profile.js';
import { cloneProject, editNotes, editSteps, MAX_BARS, normalizeProject, notesOf, patternOf, patternSteps, referencedTakes, songSteps, STEPS_PER_BAR, TICKS, trackOf } from './project.js';
import { createFromTemplate } from './templates.js';
import { actionFor, comboOf, NOTE_KEYS } from './actions.js';
import * as arrange from './arrange.js';
import { createMonitor } from './audio/monitor.js';
import { buildGraph } from './audio/engine.js';
import { followWarps } from './audio/stretcher.js';
import { startVoice, playDrum, playSynthNote, soundOfTrack } from './audio/instruments.js';
import { prepareOperador } from './audio/operador.js';
import { renderProject, renderStems, spansAt, Transport } from './audio/sequencer.js';
import { InputRecorder } from './audio/recorder.js';
import { createControl } from './control.js';
import { createMoves } from './moves.js';
import { chordLabel, spellChordsIn } from './chords.js';
import { createHistory } from './history.js';
import { chordFromPitches } from './harmonize.js';
import { lastPhrase, RECALL_SECONDS } from './recall.js';
import { audioBufferToWav } from './audio/wav.js';
import { getSong, getTake, listSongs, saveSong, saveVersion, takeToBuffer } from './store.js';
import { closeMenu, setEditHooks } from './ui/controls.js';
import { topbar } from './ui/topbar.js';
import { timeline } from './ui/timeline.js';
import { inspector } from './ui/inspector.js';
import { dock, DOCK_TABS } from './ui/dock.js';
import { paletteDialog } from './ui/finder.js';
import { humDialog } from './ui/hum.js';
import { humSongDialog } from './ui/humsong.js';
import { atlasDialog } from './ui/atlas.js';
import { explorer } from './ui/explorer.js';
import { historyDialog } from './ui/history.js';
import { chainsDialog } from './ui/chains.js';
import { growDialog } from './ui/grow.js';
import { loudnessDialog } from './ui/loudness.js';
import { mergeDialog } from './ui/merge.js';
import { movementDialog } from './ui/movement.js';
import { pocketDialog } from './ui/pocket.js';
import { tunerDialog } from './ui/tuner.js';
import { createStage } from './stage.js';
import { menubar } from './ui/menubar.js';
import { instrumentWindows } from './ui/plugins/index.js';
import { samplesDialog } from './ui/samples.js';
import { getExtra } from './samples.js';
import { optionsDialog } from './ui/options.js';
import { ownLibraryDialog } from './ui/own-library.js';
import { loadOwn } from './library/own.js';
import { coverDialog } from './ui/cover.js';
import { convertDialog } from './ui/convert.js';
import { exportDialog, saveSongFile, shortcutsDialog, versionsDialog } from './ui/dialogs.js';
import { startDialog } from './ui/start.js';
import { feedbackDialog, guideDialog } from './ui/help.js';
import { manualDialog } from './ui/manual.js';
import { emptyProfile, readProfile } from './you.js';
import { signAs } from './cover/output.js';
import { isMidiFile, midiDialog, pickMidi } from './ui/midi-import.js';
import { isSoundFile } from './audio/decode.js';
import { unpackSong } from './songfile.js';
import { isProjectFile, PROJECT_NAMES } from './import/open.js';
import { pickProject, projectDialog } from './ui/project-import.js';
import { newsDialog, VERSION } from './ui/news.js';
import { strainNotice } from './ui/strain.js';
import { applyScene, applyTheme, setOwnPicture, cssVar } from './ui/theme.js';
import { sceneOf } from './styles.js';
import { clamp, slug, stepSeconds } from './util.js';

const KEY = 'nova-daw.project.v3';
const OLD_KEYS = ['nova-daw.project.v2', 'nova-daw.project.v1'];
const UI_KEY = 'nova-daw.ui.v3';
const SESSION_KEY = 'nova-daw.session';
const VERSION_EVERY = 4 * 60000;
const $ = (id) => document.getElementById(id);

// ---------- state ----------

function readLocal(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? normalizeProject(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

const uiDefaults = () => ({
    theme: 'noche', density: 'normal', glass: true, tool: 'select', snap: 'bar', zoom: 2.4, dockTab: 'channels', dockOpen: true, dockHeight: 330, inspector: true, keys: {},
    rollSnap: 1, rollZoom: 22, rollLane: 'vel', noteStrip: true, scaleLock: true, ghost: true, chord: 'single', autoTarget: null, countIn: 1, latencyMs: null, inputChannel: 'L', kbdOctave: 0, follow: true,
    you: emptyProfile(), mouth: {}, humPlays: [], exportBits: 24, exportFormat: 'wav', exportRate: 48000, exportKbps: 320, exportStems: 'wav', seed: 7, idea: '', parts: { drums: true, bass: true, arp: true, pad: true, voice: true }, lyric: null, rhymeWord: '',
    chains: [], mixes: [], chordLane: true, curveLanes: true, keepLast: true, accent: '', scene: 'auto', sceneLevel: 0.55, richIcons: true, studioSounds: true, noteNames: 'letters', motion: 'full', faces: true, spectrum: true, scenePulse: true, latencyHint: 'interactive', libraryMemory: 900, explorer: true, explorerTab: 'instruments', explorerSide: 'right', explorerWidth: 270, colors: {}, round: 12, blur: 20, glassTint: 0.68, space: 8, rowSize: 0, textSize: 0, font: '', spaces: [], windows: {}, midi: { on: false, input: '', map: {} }, mySounds: [], seenVersion: '', atlas: { fav: [] },
});
function loadUi() {
  const defaults = uiDefaults();
  try {
    const current = localStorage.getItem(UI_KEY);
    if (current) return { ...defaults, ...JSON.parse(current) };
    return { ...defaults, ...legacySettings(JSON.parse(localStorage.getItem('nova-daw.ui') ?? '{}')) };
  } catch {
    return defaults;
  }
}

let project;
const ui = loadUi();
ui.you = readProfile(ui.you);
signAs(ui.you.artist);
const sel = { track: null, clips: new Set(), section: null };
const history = createHistory();
const { undo: undoStack, redo: redoStack } = history;
const buffers = new Map();
const shelved = new Set(); // takes that came from the store and can be read from it again
let clipboard = [];
let audio = null;
let recorder = null;
let recordingNotes = false;
let playhead = 0; // where playback starts, in steps

// ---------- saving ----------

const save = { state: 'saved', at: null, owner: true };
let localTimer = null;
let songTimer = null;
let lastVersion = 0;
let changedSinceVersion = false;

function setSaveState(state) {
  save.state = state;
  if (state === 'saved') save.at = new Date();
  panels.top.renderSave();
}

function writeLocal() {
  clearTimeout(localTimer);
  localTimer = null;
  if (!save.owner) return;
  localStorage.setItem(KEY, JSON.stringify(project));
  localStorage.setItem(`${SESSION_KEY}.at`, String(Date.now()));
}

function saveUi() {
  try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch { /* preferences are optional */ }
}

/** Every change: this browser at once, the song library a moment later, a version every few minutes. */
function autosave() {
  if (!save.owner) return;
  changedSinceVersion = true;
  setSaveState('saving');
  clearTimeout(localTimer);
  localTimer = setTimeout(() => {
    try { writeLocal(); } catch { setSaveState('error'); }
  }, 250);
  clearTimeout(songTimer);
  songTimer = setTimeout(async () => {
    try {
      await saveSong(project);
      if (Date.now() - lastVersion > VERSION_EVERY) await version('Automática');
      setSaveState('saved');
    } catch (err) {
      setSaveState('error');
      status(`No se pudo guardar en este navegador (${err.message}). Guarda la canción en un archivo con Ctrl + S.`, 'bad');
    }
  }, 1200);
}

async function version(reason, options) {
  if (!changedSinceVersion && options?.auto !== false) return;
  lastVersion = Date.now();
  changedSinceVersion = false;
  await saveVersion(project, reason, options);
  backupToDisk();
}

let backupTold = '';
/** Extra copy as a file when the app runs from its local server; silent if it does not. */
async function backupToDisk() {
  if (SINGLE_FILE || !LOCAL_SERVER) return;
  const { id, name } = project;
  const { text, left } = await backupText(project);
  // What the copy cannot carry is said once for each song and sound.
  const big = left.map((x) => x.name).join(', ');
  if (big && backupTold !== `${id}|${big}`) {
    backupTold = `${id}|${big}`;
    status(`La copia automática en disco no lleva el sonido elegido en ${big}: ${left.every((x) => x.size) ? 'ocupa demasiado' : 'no está en este navegador'}. Guarda la canción con Ctrl + S para llevarlo todo.`, 'warn');
  }
  fetch(`/__backup?name=${encodeURIComponent(slug(name))}&id=${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text }).catch(() => {});
}

let statusTimer = null;
const HINT = 'Pulsa Espacio para reproducir o Ctrl + K para buscar una orden.';
function status(message, kind = 'info') {
  const node = $('status');
  node.textContent = message;
  node.dataset.kind = kind;
  clearTimeout(statusTimer);
  // An old message reads as if it answered the last click. Problems stay until something else happens.
  if (kind !== 'info' && kind !== 'good') return void flash(node);
  const rest = () => { if (app.playing) statusTimer = setTimeout(rest, 3000); else { node.textContent = HINT; node.dataset.kind = 'info'; } };
  statusTimer = setTimeout(rest, 12000);
  if (kind !== 'info') flash(node);
}
function flash(node) {
  node.classList.remove('flash');
  requestAnimationFrame(() => node.classList.add('flash'));
}

// ---------- edits ----------

const pushUndo = (label) => history.push(label, JSON.stringify(project));
/** Join the steps from `first` on into one with a new name, unless `same` finds other edits among them. */
function mergeUndo(first, label, same) {
  const i = undoStack.indexOf(first);
  if (i < 0 || !undoStack.slice(i).every((s) => same(s.json, first.json))) return;
  first.label = label;
  undoStack.length = i + 1;
}
setEditHooks((label) => pushUndo(label), () => refresh());

/** Audio that follows the tempo or changes pitch is prepared apart; redraw when it is ready. */
const prepareAudio = () => followWarps(() => project, buffers, (err) => {
  if (err) status(`No se pudo ajustar el tempo o el tono de un audio: ${err.message}.`, 'bad');
  refresh();
});

let lastReference;
function syncReference(at, step) {
  const ref = project.reference;
  audio.monitor.sync(ref, buffers.get(ref?.take), at, step * stepSeconds(project.bpm));
}
function checkReference() {
  if (lastReference === project.reference) return;
  lastReference = project.reference;
  if (!audio) return;
  audio.monitor.stop();
  audio.monitor.match();
  if (app.playing && !audio.transport.recording) syncReference(audio.ctx.currentTime, position() ?? playhead);
}

function changed(render = true) {
  checkReference();
  audio?.graph.apply(project);
  prepareAudio();
  autosave();
  if (render) refresh();
}

/** Change the project as one undoable step. */
function commit(label, mutate, { render = true } = {}) {
  pushUndo(label);
  const result = mutate(project);
  moves.sync();
  changed(render);
  return result;
}

/** Continuous edits (sliders, knobs): the control already took the undo snapshot. */
function live(mutate) {
  mutate(project);
  moves.note();
  changed(false);
}

function fixSelection() {
  if (!trackOf(project, sel.track)) sel.track = (project.tracks.find((t) => t.type === 'synth') ?? project.tracks[0]).id;
  for (const id of sel.clips) if (!project.clips.some((c) => c.id === id)) sel.clips.delete(id);
  if (!project.sections.some((s) => s.id === sel.section)) sel.section = null;
}

/** Walk through the history: −1 undoes, 1 does again, and the history window jumps further. */
function travel(n) {
  const step = history.walk(n, JSON.stringify(project));
  if (!step) return status(n < 0 ? 'No hay nada que deshacer.' : 'No hay nada que rehacer.');
  project = normalizeProject(JSON.parse(step.json));
  moves.cancel();
  loadBuffers();
  changed();
  status(Math.abs(n) > 1 ? `Estás ${Math.abs(n)} pasos ${n < 0 ? 'atrás' : 'adelante'}. ${n < 0 ? 'Rehacer' : 'Deshacer'} te devuelve donde estabas.` : `${n < 0 ? 'Deshecho' : 'Rehecho'}: ${step.label.toLowerCase()}.`);
}
const undo = () => travel(-1);
const redo = () => travel(1);
/** Take a path that was left behind. The present stays one undo away. */
function takePath(path) {
  pushUndo('Volver a un camino');
  project = normalizeProject(JSON.parse(path.json));
  history.forget(path);
  moves.cancel();
  loadBuffers();
  changed();
  status(`De vuelta en ese camino: ${path.labels.at(-1).toLowerCase()}. Ctrl + Z regresa a lo de antes.`, 'good');
}

/** Swap in another song. The current one stays in the library; undo also returns to it. */
async function openProject(next, message, { label = 'Abrir otra canción' } = {}) {
  if (audio?.transport.playing) stop();
  try {
    await saveSong(project);
    await version(`Antes de: ${label.toLowerCase()}`);
  } catch { /* the undo step below still keeps it */ }
  pushUndo(label);
  strain.hide();
  project = next;
  moves.cancel();
  playhead = 0;
  sel.clips.clear();
  changedSinceVersion = true;
  releaseBuffers();
  showWords();
  await loadBuffers();
  changed();
  if (message) status(message, 'good');
}

/** A song made of recordings has nothing to show in «Canales»: its words follow the music there instead. */
let wordsShown = false;
function showWords() {
  const sounding = new Set(project.clips.filter((c) => !c.mute).map((c) => c.track));
  const heard = project.tracks.filter((t) => sounding.has(t.id) && !t.mixer.mute);
  const recorded = heard.length > 0 && heard.every((t) => t.type === 'audio') && project.lyricBook.some((l) => l.text.trim());
  if (recorded && ui.dockTab === 'channels') { Object.assign(ui, { dockTab: 'lyrics', reading: true }); wordsShown = true; }
  else if (!recorded && wordsShown && ui.dockTab === 'lyrics') { ui.dockTab = 'channels'; wordsShown = false; }
}

/** Let go of the audio of other songs: a sung song takes about 250 MB once open, and the store still has it. */
function releaseBuffers() {
  const needed = new Set([...referencedTakes(project), project.reference?.take]);
  for (const id of shelved) if (!needed.has(id)) { buffers.delete(id); shelved.delete(id); }
}

async function loadBuffers() {
  const missing = [...referencedTakes(project)].filter((id) => !buffers.has(id));
  if (project.reference && !buffers.has(project.reference.take)) missing.push(project.reference.take);
  let lost = 0;
  await Promise.all(missing.map(async (id) => {
    const take = await getTake(id).catch(() => null);
    if (take) { buffers.set(id, takeToBuffer(take)); shelved.add(id); }
    else if (id === project.reference?.take) status('Vuelve a cargar la referencia en Mezclador.', 'warn');
    else lost++;
  }));
  checkReference();
  if (lost) status(`Faltan ${lost} tomas de audio en este navegador: abre el archivo .novadaw de la canción para recuperarlas.`, 'warn');
  prepareAudio();
  if (missing.length) refresh();
}

// ---------- audio ----------

function ensureAudio() {
  if (!audio) {
    const ctx = new AudioContext({ latencyHint: ui.latencyHint });
    prepareOperador(ctx);
    const monitor = createMonitor(ctx);
    const graph = buildGraph(ctx, project, { meters: true, output: monitor.input, soloRest: () => (ui.softSolo ? 0.16 : 0) });
    audio = { ctx, graph, monitor, hint: ui.latencyHint, transport: new Transport({ ctx, graph, getProject: () => app.heard?.() ?? project, getBuffers: () => buffers, onStep, onEnd }) };
  }
  if (audio.ctx.state === 'suspended') audio.ctx.resume();
  return audio;
}

function getRecorder() {
  recorder ??= new InputRecorder(ensureAudio().ctx);
  return recorder;
}

function audition(trackId, pitch = 60, velocity = 0.85, duration = 0.35) {
  const { ctx, graph } = ensureAudio();
  const t = trackOf(project, trackId);
  const lib = t.synth?.engine === 'library' ? t.synth.lib : t.drumParams?.kit;
  if (lib && !zonesReady(lib, t.synth ? { art: t.synth.art, midi: pitch + 12 * t.synth.octave, vel: velocity } : { piece: t.drumParams.piece ?? t.kind, vel: velocity })) {
    // First time this note is heard: fetch it and play it when it lands.
    fetchZones(lib, t.synth ? { art: t.synth.art, midi: pitch + 12 * t.synth.octave, vel: velocity } : { piece: t.drumParams.piece ?? t.kind, vel: velocity }).then((ok) => { if (ok && trackOf(project, trackId) === t) audition(trackId, pitch, velocity, duration); });
    return;
  }
  const at = ctx.currentTime + 0.01;
  if (t.type === 'synth') startVoice(ctx, soundOfTrack(t, project.bpm), pitch, at, velocity, app.vst.entry(trackId, graph.input(trackId)), undefined, buffers).release(at + duration);
  if (t.type === 'drum') playDrum(ctx, t.kind, at, velocity, app.vst.entry(trackId, graph.input(trackId)), t.drumParams, buffers);
}

/** One written note exactly as it will sound, with its own character. */
async function auditionNote(trackId, n) {
  const { ctx, graph } = ensureAudio();
  const t = trackOf(project, trackId);
  const s = n.x?.art ? { ...t.synth, art: n.x.art } : t.synth;
  if (s.engine === 'library') await fetchZones(s.lib, { art: s.art, midi: n.pitch + 12 * s.octave, vel: n.velocity });
  playSynthNote(ctx, soundOfTrack(t, project.bpm), n.pitch, ctx.currentTime + 0.02, Math.max(0.35, n.length * (15 / project.bpm)), n.velocity, app.vst.entry(trackId, graph.input(trackId)), n.syl, buffers, n.x);
}

let previewing = null;
/** Play a short piece of a song that is not open yet (start screen). `null` stops it. Resolves true if it sounded. */
async function preview(next, onEnd, { range = null, loops = 2 } = {}) {
  previewing?.stop();
  previewing = null;
  if (!next) return false;
  if (audio?.transport.playing) stop();
  const job = { stop() { this.off = true; onEnd?.(); } };
  previewing = job;
  const best = range ? null : ['Coro', 'Drop', 'Luz'].map((l) => next.sections.find((s) => s.label === l)).find(Boolean) ?? next.sections[0];
  const buffer = await renderProject(next, { range: range ?? { start: best.start, end: best.start + Math.min(best.length, 32) }, tail: 0, buffers });
  if (job.off) return false;
  const { ctx } = ensureAudio();
  const node = new AudioBufferSourceNode(ctx, { buffer, loop: true }); // two bars, twice
  const gain = new GainNode(ctx, { gain: 0.7 });
  node.connect(gain).connect(ctx.destination);
  job.stop = () => { job.off = true; gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03); node.stop(ctx.currentTime + 0.15); };
  node.onended = () => { if (previewing === job) previewing = null; onEnd?.(); };
  node.start();
  node.stop(ctx.currentTime + buffer.duration * loops);
  return true;
}

function play(options = {}) {
  const { transport } = ensureAudio();
  if (options.stage) {
    const t0 = transport.start({ from: 0 });
    panels.top.render();
    animate();
    return t0;
  }
  const song = project.playMode === 'song';
  const end = songSteps(project);
  if (song && !end) return status('El arreglo está vacío: coloca un patrón con el pincel o elige una plantilla en «Empezar».', 'warn');
  if (playhead >= end) playhead = 0;
  const t0 = transport.start({ from: song ? playhead : 0, ...options });
  syncReference(t0, options.from ?? (song ? playhead : 0));
  listenedFrom = song ? playhead : null;
  panels.top.render();
  animate();
  return t0;
}

function stop() {
  moves.finish();
  app.stage.stopped(position());
  audio?.transport.stop();
  audio?.monitor.stop();
  refresh();
  panels.dock.record.onStop();
  panels.top.render();
}
async function togglePlay() {
  if (audio?.transport.playing) return stop();
  ensureAudio();
  // A song with recorded instruments waits for its notes instead of starting with holes.
  if (!recorded.ready) await syncLibrary();
  await app.vst.ready();
  if (!audio.transport.playing) play();
}

/** Recorded instruments: the notes the song plays first, then the whole keyboard of the selected track. */
const recorded = { sign: '', ready: true, job: null };
function syncLibrary() {
  const used = project.tracks.filter((t) => t.synth?.engine === 'library' || t.drumParams?.kit);
  const sign = JSON.stringify([project.id, sel.track, used.map((t) => (t.synth ? [t.id, t.synth.lib, t.synth.art, t.synth.octave, t.synth.double > 0] : [t.id, t.drumParams.kit, t.drumParams.piece, t.drumParams.simulada > 0 || t.drumParams.aplaste > 0, t.drumParams.vivo > 0]))]);
  if (sign === recorded.sign) return recorded.job;
  recorded.sign = sign;
  if (!used.length) return (recorded.job = null);
  recorded.ready = false;
  const current = project;
  let told = 0;
  const tell = (x) => { if (recorded.sign === sign && performance.now() - told > 250) { told = performance.now(); status(`Cargando instrumentos grabados… ${Math.round(x * 100)} %`); } };
  recorded.job = (async () => {
    const { missing } = await prepareLibrary(current, tell);
    if (recorded.sign !== sign) return recorded.job;
    recorded.ready = true;
    if (missing) status(`No se pudieron cargar ${missing} notas grabadas. Comprueba la conexión y vuelve a elegir el sonido.`, 'warn');
    else if (told) status('Instrumentos grabados listos.', 'good');
    const t = used.find((x) => x.id === sel.track);
    if (t) warmUp(t.synth?.lib ?? t.drumParams.kit, t.synth ? { art: t.synth.art } : { piece: t.drumParams.piece ?? t.kind });
    return null;
  })();
  return recorded.job;
}

let listenedFrom = null;
function onEnd() {
  const whole = listenedFrom === 0;
  stop();
  if (whole && !project.done.listen) {
    live((p) => { p.done.listen = true; });
    refresh();
    status('Escuchaste la canción entera de principio a fin. Apunta lo que cambiarías con notas en la regla del arreglo.', 'good');
  }
}

let lastBar = -1;
/** Bars heard in the last minute, to put a rescued take where it was sung. */
let heardBars = [];
let previousStep = -1;
function onStep(pos) {
  if (pos && pos.step < previousStep && !audio.transport.recording) syncReference(pos.time, pos.step);
  previousStep = pos?.step ?? -1;
  const bar = pos ? Math.floor(pos.step / STEPS_PER_BAR) : -1;
  if (bar !== lastBar) {
    panels.dock.onBar?.(pos);
    const now = audio.ctx.currentTime;
    heardBars = heardBars.filter((b) => now - b.time < RECALL_SECONDS + 10);
    heardBars.push(pos && audio.transport.mode === 'song' && !app.stage.on ? { time: pos.time, step: pos.step } : { time: now, step: null });
  }
  lastBar = bar;
}

/** Playhead in the units of what is playing; null when stopped. */
const position = () => (audio?.transport.playing ? audio.transport.now() : null);

const meterData = new Float32Array(512);
const levels = new Map();
function peakOf(analyser) {
  analyser.getFloatTimeDomainData(meterData);
  let peak = 0;
  for (const v of meterData) if (Math.abs(v) > peak) peak = Math.abs(v);
  return peak;
}
/** Bars of the whole mix in the menu bar, and the background that breathes with the low end. */
const bins = new Uint8Array(1024);
const tall = new Float32Array(32);
let pulse = 0;
let lag = 16;
let lastPaint = 0;
let tired = false;
/** Light over the scene that follows the kick. A layer of its own, so only its opacity changes. */
const glow = Object.assign(document.createElement('div'), { className: 'scene-pulse', hidden: true });
document.body.prepend(glow);
function paintSpectrum() {
  const still = document.documentElement.dataset.motion;
  // Computers without a graphics card cannot redraw the whole window sixty times a second: the light gives way first.
  const now = performance.now();
  if (now - lastPaint < 250) lag = lag * 0.98 + (now - lastPaint) * 0.02;
  lastPaint = now;
  if (lag > 24) tired = true;
  const beat = ui.scenePulse && still === 'full' && !tired;
  if (glow.hidden === beat) glow.hidden = !beat;
  spectrum.hidden = !ui.spectrum;
  if (still === 'off' || (!ui.spectrum && !beat)) return 0;
  const { analyser } = audio.graph;
  analyser.getByteFrequencyData(bins);
  const low = Math.max(bins[2], bins[3], bins[4]) / 255;
  if (beat) {
    pulse = Math.max(low > 0.72 ? (low - 0.72) * 3 : 0, pulse * 0.88);
    glow.style.opacity = (pulse * 0.5).toFixed(3);
  }
  if (!ui.spectrum) return 0;
  const g = spectrum.getContext('2d');
  const { width: w, height: h } = spectrum;
  g.clearRect(0, 0, w, h);
  const ink = g.createLinearGradient(0, h, 0, 0);
  ink.addColorStop(0, '#6f5bff');
  ink.addColorStop(0.6, accentInk());
  ink.addColorStop(1, '#ffffff');
  g.fillStyle = ink;
  let top = 0;
  for (let i = 0; i < 32; i++) {
    const from = Math.floor(1.5 * 1.21 ** i) + 1;
    const to = Math.min(bins.length - 1, Math.max(from, Math.floor(1.5 * 1.21 ** (i + 1))));
    let m = 0;
    for (let j = Math.min(from, bins.length - 1); j <= to; j++) m = Math.max(m, bins[j]);
    tall[i] = Math.max(m / 255, tall[i] * 0.86);
    top = Math.max(top, tall[i]);
    g.fillRect(i * (w / 32) + 1, h - tall[i] * h, w / 32 - 2, tall[i] * h);
  }
  return top > 0.02 ? 0.01 : 0;
}
let ink = ['', ''];
/** The accent colour, read once per theme change. */
function accentInk() {
  const key = `${ui.theme}${ui.accent}`;
  if (ink[0] !== key) ink = [key, cssVar('--accent') || '#3ef0ff'];
  return ink[1];
}

/** Draw loop for playheads and meters: only runs while something sounds. */
let frame = null;
let quiet = 0;
function animate() {
  quiet = 0;
  frame ??= requestAnimationFrame(draw);
}
function draw() {
  frame = null;
  const pos = position();
  moves.tick(app.stage.on ? null : pos);
  strain.tick();
  panels.timeline.setPlayhead(pos !== null && audio.transport.mode === 'song' && !app.stage.on ? pos : null);
  panels.dock.setPlayhead?.(pos, audio?.transport.mode);
  panels.top.tick(pos);
  let loudest = 0;
  if (audio) {
    for (const node of document.querySelectorAll('[data-meter]')) {
      const id = node.dataset.meter;
      const analyser = id === 'master' ? audio.graph.analyser : audio.graph.meter(id);
      if (!analyser) continue;
      const level = Math.max(peakOf(analyser), (levels.get(node) ?? 0) * 0.9);
      levels.set(node, level);
      loudest = Math.max(loudest, level);
      const db = 20 * Math.log10(Math.max(level, 1e-4));
      node.style.setProperty('--level', clamp((db + 54) / 54, 0, 1, 0).toFixed(3));
      if (level >= 0.999 && id !== 'master') node.classList.add('hot');
    }
  }
  if (audio) loudest = Math.max(loudest, paintSpectrum());
  quiet = loudest < 0.002 && pos === null ? quiet + 1 : 0;
  if (quiet < 30) frame = requestAnimationFrame(draw);
}

// ---------- notes from the keyboard and MIDI ----------

const held = new Map();
const heldRec = new Map();
/** Everything played in the last minute, recorded or not. */
let recent = [];

/** Track that receives played notes: the selected one if it is an instrument. */
const noteTrack = () => [trackOf(project, sel.track), project.tracks.find((t) => t.type === 'synth')].find((t) => t && t.type !== 'audio');

/** `track` plays another track than the selected one (pads); `key` tells apart two controls that send the same pitch. */
function noteOn(pitch, velocity = 0.85, { track, key = pitch } = {}) {
  const t = trackOf(project, track) ?? noteTrack();
  if (!t) return;
  const { ctx, graph, transport } = ensureAudio();
  animate();
  if (t.type === 'drum') playDrum(ctx, t.kind, ctx.currentTime + 0.005, velocity, app.vst.entry(t.id, graph.input(t.id)), t.drumParams, buffers);
  else {
    held.get(key)?.release(ctx.currentTime);
    pedal.delete(key);
    held.set(key, startVoice(ctx, soundOfTrack(t, project.bpm), pitch, ctx.currentTime + 0.005, velocity, app.vst.entry(t.id, graph.input(t.id)), undefined, buffers));
  }
  panels.dock.onNote?.(pitch, true);
  const at = transport.playing ? Math.max(0, transport.now()) : 0;
  const span = transport.playing ? spansAt(project, transport.mode, Math.floor(at)).find((s) => s.track?.id === t.id) : null;
  const patternId = span ? Object.keys(project.patterns).find((id) => project.patterns[id] === span.pattern) : null;
  const now = ctx.currentTime;
  recent = recent.filter((e) => now - e.on < RECALL_SECONDS);
  const together = t.type === 'synth' ? [...recent.filter((e) => e.off === null && e.track === t.id && e.key !== key).map((e) => e.pitch), pitch] : [];
  const chord = together.length > 2 ? chordFromPitches(together) : null;
  if (chord) status(`Estás tocando ${chordLabel(chord)}.`);
  recent.push({ key, track: t.id, pitch, velocity, on: now, off: null, pattern: patternId, local: span ? span.local + (at % 1) : 0 });
  if (!recordingNotes || !transport.playing) return;
  if (!span) return status(`Aquí no hay ningún patrón de ${t.name} en el arreglo. Coloca uno o graba en modo «Patrón».`, 'warn');
  const grid = ui.rollSnap || 1 / TICKS;
  const total = patternSteps(span.pattern);
  heldRec.set(key, { pitch, track: t.id, pattern: patternId, step: (Math.round((span.local + (at % 1)) / grid) * grid) % total, at: ctx.currentTime, velocity, total, grid });
}

/** Keys already lifted that keep ringing because the sustain pedal is down. */
const pedal = new Set();
let pedalDown = false;
function sustain(on) {
  pedalDown = on;
  if (on) return;
  for (const key of pedal) { held.get(key)?.release(audio.ctx.currentTime); held.delete(key); }
  pedal.clear();
}
/** Pitch wheel and vibrato on whatever is being held. */
function bendHeld(cents) {
  if (audio) for (const voice of held.values()) voice.bend?.(cents, audio.ctx.currentTime);
}

function noteOff(pitch, { key = pitch } = {}) {
  if (!audio) return;
  const now = audio.ctx.currentTime;
  if (pedalDown && held.has(key)) pedal.add(key);
  else {
    held.get(key)?.release(now);
    held.delete(key);
  }
  const heard = recent.findLast((e) => e.key === key && e.off === null);
  if (heard) heard.off = now;
  panels.dock.onNote?.(pitch, false);
  const r = heldRec.get(key);
  heldRec.delete(key);
  const pattern = r && project.patterns[r.pattern];
  const t = r && trackOf(project, r.track);
  if (!pattern || !t) return;
  const length = Math.max(r.grid, Math.min(r.total - r.step, Math.round((now - r.at) / stepSeconds(project.bpm) / r.grid) * r.grid));
  commit('Grabar notas', () => {
    if (t.type === 'drum') (pattern.drums[t.id] ??= new Array(128).fill(0))[Math.floor(r.step)] = clamp(r.velocity, 0.05, 1);
    else if (!notesOf(pattern, t.id).some((n) => n.step === r.step && n.pitch === pitch)) editNotes(pattern, t.id).push({ step: r.step, pitch, length, velocity: clamp(r.velocity, 0.05, 1) });
  });
}

/** Write the last played phrase: into its pattern if music was playing, into a new one if not. */
function recall() {
  const drum = (id) => trackOf(project, id)?.type === 'drum';
  const known = recent.filter((e) => trackOf(project, e.track) && (e.pattern === null || project.patterns[e.pattern]));
  const r = lastPhrase(known, { bpm: project.bpm, grid: drum(known.at(-1)?.track) ? 1 : ui.rollSnap || 1, now: audio?.ctx.currentTime, total: (id) => patternSteps(project.patterns[id]) });
  if (!r) return status('No has tocado nada en el último minuto. Toca con A W S E D F… o con tu teclado MIDI y vuelve a probar.');
  const target = commit('Recuperar lo tocado', (p) => {
    const id = r.pattern ?? arrange.addPattern(p, { label: 'Idea', bars: Math.min(r.bars, MAX_BARS) });
    if (!id) return null;
    const pattern = p.patterns[id];
    if (drum(r.track)) for (const n of r.notes) editSteps(pattern, r.track)[Math.floor(n.step)] = n.velocity;
    else {
      const notes = editNotes(pattern, r.track);
      for (const n of r.notes) if (!notes.some((x) => x.step === n.step && x.pitch === n.pitch)) notes.push(n);
    }
    p.currentPattern = id;
    if (r.pattern === null) p.playMode = 'pattern';
    return id;
  });
  if (!target) return status('Ya usas los 26 patrones. Quita uno y vuelve a probar.', 'warn');
  sel.track = r.track;
  recent = [];
  setUi({ dockTab: drum(r.track) ? 'channels' : 'roll', dockOpen: true });
  status(`Recuperadas ${r.notes.length} notas en el patrón ${target}. Pulsa Espacio para oírlas.`, 'good');
}

async function enableMidi() {
  if (!control.supported) throw new Error('este navegador no tiene Web MIDI');
  const inputs = await control.enable();
  ui.midi.on = true;
  saveUi();
  return inputs;
}

/** One undo step for a whole movement of a fader or knob of the keyboard. */
let gestureTimer = null;
function gesture(label) {
  if (!gestureTimer) pushUndo(label);
  clearTimeout(gestureTimer);
  gestureTimer = setTimeout(() => { gestureTimer = null; refresh(); }, 700);
}

// ---------- commands ----------

const selectedClips = () => project.clips.filter((c) => sel.clips.has(c.id));

const run = {
  play: togglePlay,
  toStart() {
    const was = audio?.transport.playing;
    if (was) stop();
    setPlayheadStart(0);
    if (was) play();
  },
  record: () => panels.dock.record.toggle(),
  recall,
  moves: () => moves.toggle(),
  chordLane: () => setUi({ chordLane: !ui.chordLane }),
  loop: () => commit('Bucle', (p) => { p.loop.on = !p.loop.on; }),
  metronome: () => commit('Metrónomo', (p) => { p.master.metronome = !p.master.metronome; }),
  mode: () => setMode(project.playMode === 'song' ? 'pattern' : 'song'),
  undo, redo, history: () => historyDialog(app),
  copy() {
    clipboard = structuredClone(selectedClips());
    status(clipboard.length ? `${clipboard.length} clips copiados. Pega con Ctrl + V en el cursor.` : 'Selecciona clips del arreglo para copiarlos.');
  },
  cut() { run.copy(); if (clipboard.length) run.remove(); },
  paste() {
    if (!clipboard.length) return status('No hay clips copiados.');
    commit('Pegar clips', (p) => { sel.clips = arrange.pasteClips(p, clipboard, playhead); });
  },
  duplicate() {
    if (sel.section) return commit('Duplicar sección', (p) => { sel.section = arrange.duplicateSection(p, sel.section).id; });
    if (!sel.clips.size) return status('Selecciona clips o una sección para duplicar.');
    commit('Duplicar clips', (p) => { sel.clips = arrange.duplicateClips(p, sel.clips); });
  },
  selectAll() { sel.clips = new Set(project.clips.map((c) => c.id)); refresh(); },
  remove() {
    if (sel.clips.size) commit('Borrar clips', (p) => { p.clips = p.clips.filter((c) => !sel.clips.has(c.id)); });
    else if (sel.section) commit('Borrar sección', (p) => arrange.removeSection(p, sel.section));
  },
  toolSelect: () => setUi({ tool: 'select' }), toolPaint: () => setUi({ tool: 'paint' }), toolCut: () => setUi({ tool: 'cut' }),
  zoomIn: () => panels.timeline.zoom(1.3), zoomOut: () => panels.timeline.zoom(1 / 1.3), zoomFit: () => panels.timeline.fit(),
  muteTrack: () => commit('Silenciar pista', (p) => { const m = trackOf(p, sel.track).mixer; m.mute = !m.mute; }),
  soloTrack: () => commit('Solo de pista', (p) => { const m = trackOf(p, sel.track).mixer; m.solo = !m.solo; }),
  addTrack: () => panels.timeline.addTrackMenu(),
  inspector: () => setUi({ inspector: !ui.inspector }),
  explorer: () => setUi({ explorer: !ui.explorer }), samples: () => samplesDialog(app), instrument: () => panels.windows.show(),
  octaveDown: () => shiftOctave(-1), octaveUp: () => shiftOctave(1),
  start: () => startDialog(app), songs: () => startDialog(app, { tab: 'songs' }), novaSongs: (id) => startDialog(app, { tab: 'nova', song: typeof id === 'string' ? id : null }), save: () => saveSongFile(app), export: () => exportDialog(app), convert: () => convertDialog(app), cover: () => coverDialog(app), versions: () => versionsDialog(app), loudness: () => loudnessDialog(app), grow: () => growDialog(app), movement: () => movementDialog(app), pocket: () => pocketDialog(app), chains: () => chainsDialog(app), mixes: () => chainsDialog(app, undefined, 'mixes'),
  palette: () => paletteDialog(app), settings: (page) => optionsDialog(app, typeof page === 'string' ? page : undefined), help: () => shortcutsDialog(app), news: () => newsDialog(app), guide: () => guideDialog(app), feedback: () => feedbackDialog(app), ideas: () => startDialog(app, { tab: 'idea' }),
  manual: (topic) => manualDialog(app, typeof topic === 'string' ? topic : undefined),
  // The song that was open stays in the library, like with any other start.
  demo: async () => { await app.openProject(createDemo(), `«${DEMO.name}»: pulsa Espacio. Las chinchetas te explican cada parte.`, { label: 'Abrir la canción de demostración' }); app.refresh(); requestAnimationFrame(() => requestAnimationFrame(() => panels.timeline.fit())); },
  tuner: () => { const c = project.clips.find((x) => x.takes && sel.clips.has(x.id)) ?? project.clips.find((x) => x.takes && x.track === sel.track) ?? project.clips.find((x) => x.takes); if (c) tunerDialog(app, c.id); else status('Graba o importa antes una voz.', 'warn'); },
  importMidi: () => pickMidi(app), merge: () => mergeDialog(app),
  vst: () => vstGallery(app),
  drums: () => {
    const t = [trackOf(project, sel.track), ...project.tracks].find((x) => x?.type === 'drum');
    if (t) panels.windows.show(t.id);
    else status('Esta canción no tiene batería. Añade una pista de bombo o caja y vuelve a abrirla.', 'warn');
  },
  importProject: () => pickProject(app), ownLibrary: () => ownLibraryDialog(app),
  sing: () => app.openSing?.(), humSong: () => humSongDialog(app), motor: () => app.openMotor?.(),
  atlas: (open) => atlasDialog(app, open?.kind ? { open } : {}), atlasCompose: () => atlasDialog(app, { tab: 'componer' }), atlasCards: () => atlasDialog(app, { tab: 'cartas' }),
  hum: () => {
    const clip = project.clips.find((c) => c.takes && sel.clips.has(c.id)) ?? project.clips.find((c) => c.takes && c.track === sel.track) ?? project.clips.find((c) => c.takes);
    if (clip) return humDialog(app, clip.id);
    ui.dockTab = 'record';
    ui.dockOpen = true;
    app.refresh();
    status('Graba primero tu tarareo en una pista de voz. Después vuelve aquí y lo paso a notas.', 'warn');
  },
};
DOCK_TABS.forEach((t, i) => { run[`dock${i + 1}`] = () => setUi({ dockTab: t.id, dockOpen: !(ui.dockOpen && ui.dockTab === t.id && document.activeElement === document.body) }); });

function shiftOctave(d) {
  ui.kbdOctave = clamp(ui.kbdOctave + d, -3, 3, 0);
  saveUi();
  status(`Teclado de notas: octava ${ui.kbdOctave > 0 ? '+' : ''}${ui.kbdOctave}.`);
}

function setMode(mode) {
  const was = audio?.transport.playing;
  if (was) stop();
  live((p) => { p.playMode = mode; });
  refresh();
  if (was) play();
}

function setPlayheadStart(step) {
  playhead = clamp(Math.round(step), 0, 400 * STEPS_PER_BAR, 0);
  panels.timeline.setPlayhead(null);
  panels.top.tick(null);
}

function setUi(patch) {
  Object.assign(ui, patch);
  ui.you = readProfile(ui.you);
  signAs(ui.you.artist);
  saveUi();
  applyTheme(ui);
  refresh();
}

/** Factory options. What the user made (sounds, workspaces, shortcuts, keyboard) stays. */
function resetUi() {
  const { mySounds, chains, mixes, spaces, keys, midi, seenVersion, atlas, you, mouth, humPlays } = ui;
  localStorage.setItem(`${UI_KEY}.antes`, JSON.stringify(ui));
  setUi({ ...uiDefaults(), mySounds, chains, mixes, spaces, keys, midi, seenVersion, atlas, you, mouth, humPlays });
}

// ---------- panels ----------

const app = {
  get project() { return project; },
  get audio() { return audio; },
  get midi() { return control; },
  get control() { return control; },
  get moves() { return moves; },
  get lastUndo() { return undoStack.at(-1) ?? null; },
  mergeUndo, history, travel, takePath,
  get heardBars() { return heardBars; },
  get playhead() { return playhead; },
  get playing() { return audio?.transport.playing ?? false; },
  get recordingNotes() { return recordingNotes; },
  get undoLabel() { return undoStack.at(-1)?.label ?? null; },
  get redoLabel() { return redoStack.at(-1)?.label ?? null; },
  ui, sel, save, buffers, run,
  heard: null, // while a tool shows a draft: () => the song as it would be, for the transport only
  commit, live, status, refresh, setUi, saveUi, resetUi, uiDefaults, setMode, setPlayheadStart, position,
  ensureAudio, getRecorder, audition, auditionNote, preview, noteOn, noteOff, bendHeld, sustain, gesture, play, stop, enableMidi, loadBuffers, openProject, version, animate,
  setRecordingNotes(on) {
    recordingNotes = on;
    refresh();
    status(on ? 'Lo que toques mientras suena se escribe en el patrón. Teclas A W S E D F… o tu teclado MIDI.' : 'Ya no se graban las notas que toques.');
  },
  selectTrack(id) { sel.track = id; refresh(); },
  pattern: () => patternOf(project),
  cloneProject: () => cloneProject(project),
};

app.vst = createPlugins(app, { knobs: knobsWindow });
app.stage = createStage(app, { ready: async () => { ensureAudio(); if (!recorded.ready) await syncLibrary(); } });
const moves = createMoves(app);
const control = createControl(app);
const { spectrum } = menubar(app, $('menubar'));
const panels = { top: topbar(app, $('topbar')), timeline: timeline(app, $('timeline')), inspector: inspector(app, $('inspector')), dock: dock(app, $('dock')), explorer: explorer(app, $('explorer')), windows: instrumentWindows(app) };
app.panels = panels;
const strain = strainNotice(app);

let pending = null;
/** Redraw everything once per frame, however many changes happened. */
function refresh() {
  pending ??= requestAnimationFrame(() => {
    pending = null;
    fixSelection();
    spellChordsIn(project.key, project.mode);
    syncLibrary();
    app.vst.sync();
    if (app.stage.on) app.stage.prepare(); // notes changed while they play
    document.body.dataset.inspector = ui.inspector ? 'on' : 'off';
    applyScene(ui, sceneOf(project));
    panels.top.render();
    panels.timeline.render();
    panels.inspector.render();
    panels.dock.render();
    panels.explorer.render();
    panels.windows.render();
  });
}

// ---------- keyboard ----------

const isTyping = (node) => /^(INPUT|SELECT|TEXTAREA)$/.test(node.tagName) && !['range', 'checkbox'].includes(node.type);

document.addEventListener('keydown', (e) => {
  const combo = comboOf(e);
  if (!combo) return;
  const typing = isTyping(e.target);
  const id = actionFor(ui, combo);
  // While writing, only the song-level Ctrl shortcuts work; the text field keeps its own undo and copy.
  if (typing && !['save', 'export', 'palette', 'start'].includes(id)) return;
  if (combo === 'Escape') {
    closeMenu();
    if (app.playing) stop();
    else if (sel.clips.size || sel.section) { sel.clips.clear(); sel.section = null; refresh(); }
    return;
  }
  if (id) {
    // Space, Enter and Tab keep their usual job on focused controls.
    if ((combo === 'Space' || combo === 'Enter') && e.target.closest('button, [role=button], input')) return;
    if (combo === 'Tab' && e.target !== document.body) return;
    e.preventDefault();
    if (!e.repeat || ['undo', 'redo', 'zoomIn', 'zoomOut'].includes(id)) run[id]();
    return;
  }
  const note = e.repeat ? -1 : NOTE_KEYS.indexOf(combo);
  if (note >= 0) noteOn(keyboardBase() + note);
});
document.addEventListener('keyup', (e) => {
  const note = NOTE_KEYS.indexOf(e.code.replace('Key', ''));
  if (note < 0) return;
  // The octave may have changed while the key was down: release whichever is sounding.
  for (let o = -3; o <= 3; o++) if (held.has(keyboardBase() + note + 12 * o)) noteOff(keyboardBase() + note + 12 * o);
});
addEventListener('blur', () => { sustain(false); for (const key of [...held.keys()]) noteOff(key, { key }); });
const keyboardBase = () => (noteTrack()?.kind === 'bass' ? 36 : 60) + 12 * ui.kbdOctave;

// A file dropped outside a track must not make the browser leave the page.
addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
// Whatever is dropped anywhere finds its door: projects, MIDI, songs of this app and sounds.
addEventListener('drop', async (e) => {
  const taken = e.defaultPrevented; // a track or a list already kept it
  const files = [...(e.dataTransfer?.files ?? [])];
  if (!files.length) return;
  e.preventDefault();
  const project = files.find(isProjectFile);
  if (project) return projectDialog(app, project);
  if (taken || document.querySelector('dialog[open]')) return;
  const midi = files.find(isMidiFile);
  if (midi) return midiDialog(app, midi);
  const song = files.find((f) => /\.novadaw$/i.test(f.name));
  if (song) {
    try {
      const { project: found } = await unpackSong(song);
      return await app.openProject(normalizeProject(found), `«${found.name}» abierta. La canción anterior sigue en «Mis canciones».`, { label: 'Abrir un archivo' });
    } catch (err) { return app.status(`No se pudo abrir «${song.name}»: ${err.message}`, 'bad'); }
  }
  const sounds = files.filter(isSoundFile);
  if (sounds.length) return app.panels.dock.record.importFiles(sounds);
  app.status(`No reconozco «${files[0].name}». Suelta audio, MIDI, partituras o proyectos de ${PROJECT_NAMES}.`, 'warn');
});

// ---------- start ----------

async function boot() {
  applyTheme(ui);
  useStudioSounds(ui.studioSounds !== false);
  setLibraryMemory(ui.libraryMemory);
  if (ui.scene === 'own') setOwnPicture(await getExtra('picture').catch(() => null));
  await Promise.race([loadOwn(SYNTH_PRESETS), new Promise((done) => setTimeout(done, 3000))]).catch(() => {});
  const crashed = localStorage.getItem(SESSION_KEY) === 'open';
  const stored = localStorage.getItem(KEY);
  project = readLocal(KEY);
  let message = null;
  let firstRun = false;
  if (!project && stored) {
    // The quick copy is damaged (a power cut can do that): the library has its own.
    const [last] = await listSongs().catch(() => []);
    const song = last && await getSong(last.id);
    if (song) {
      project = normalizeProject(song.project);
      message = [`La copia rápida estaba dañada. Recuperé «${project.name}» de tu biblioteca.`, 'warn'];
    }
  }
  if (!project) {
    project = OLD_KEYS.map(readLocal).find(Boolean) ?? null;
    if (project) message = [`«${project.name}» viene de la versión anterior y ya está en la línea de tiempo nueva. La copia antigua sigue guardada.`, 'good'];
  }
  if (!project) {
    project = createFromTemplate('synthwave');
    firstRun = true;
  }
  fixSelection();
  if (project.clips.length) ui.zoom = clamp(ui.zoom, 0.5, 14, 2.4);

  // One tab owns the autosave; a second one can look but must not overwrite.
  if (navigator.locks) {
    await new Promise((ready) => {
      navigator.locks.request('nova-daw', { ifAvailable: true }, (lock) => {
        save.owner = Boolean(lock);
        ready();
        return lock ? new Promise(() => {}) : undefined;
      });
    });
  }
  if (save.owner) localStorage.setItem(SESSION_KEY, 'open');
  addEventListener('pagehide', () => {
    if (!save.owner) return;
    try { if (localTimer) writeLocal(); } catch { /* the library copy remains */ }
    localStorage.setItem(SESSION_KEY, 'closed');
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && localTimer) try { writeLocal(); } catch { /* reported by the next save */ }
  });

  refresh();
  await loadBuffers();
  if (message) status(...message);
  else if ($('status').textContent === 'Preparando el estudio…') status('Estudio listo. Pulsa Espacio para reproducir o Ctrl + K para buscar una orden.');
  if (!save.owner) panels.top.banner('Nova DAW ya está abierta en otra pestaña. Aquí puedes mirar y exportar, pero los cambios no se guardan.', []);
  else if (crashed && stored && !firstRun) {
    const at = Number(localStorage.getItem(`${SESSION_KEY}.at`));
    panels.top.banner(`La última vez la app se cerró de golpe. «${project.name}» está tal como quedó${at ? ` a las ${new Date(at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}` : ''}.`, [['Ver versiones', () => run.versions()]]);
  }

  // ?open=exports/name.nova-daw.json loads a project saved by the local server (same origin, exports/ only).
  const params = new URLSearchParams(location.search);
  const open = params.get('open');
  if (LOCAL_SERVER && open && /^exports\/[\w.-]+\.json$/.test(open)) {
    try {
      const raw = await (await fetch(`/${open}`)).json();
      const next = normalizeProject(raw);
      await restoreSounds(raw).catch(() => {});
      await openProject(next, `«${next.name}» abierta. Pulsa reproducir para escucharla.`);
      history.replaceState(null, '', location.pathname);
    } catch (err) {
      status(`No se pudo abrir ${open}: ${err.message}`, 'bad');
    }
  } else if (firstRun) { ui.seenVersion = VERSION; saveUi(); startDialog(app, { first: true }); }
  else if (['start', 'record', 'genre'].includes(params.get('view'))) { // shortcuts of the installed app icon
    if (params.get('view') !== 'record') run.start();
    else setUi({ dockTab: 'record', dockOpen: true });
    history.replaceState(null, '', location.pathname);
  } else if (ui.seenVersion !== VERSION && save.owner) newsDialog(app);
  // A keyboard that was already allowed connects by itself.
  if (ui.midi.on && control.supported) control.enable().then((found) => { if (found.length) status(`Teclado listo: ${found.map((i) => i.name).join(', ')}.`, 'good'); refresh(); }).catch(() => { /* the panel explains how to turn it on */ });
  if ('serviceWorker' in navigator && !SINGLE_FILE) navigator.serviceWorker.register('./sw.js').catch(() => { /* the app works without its offline cache */ });
}

// Handle for automated checks in the browser.
window.__novaDaw = { app, renderProject, renderStems, audioBufferToWav, buffers, get project() { return project; }, get undoDepth() { return undoStack.length; } };
app.ready = boot();
