// Scheduling: pattern loop, timeline, automation lanes, audio regions, metronome and count-in.
// The same scheduleStep serves the live transport and the offline renderer, and every event seeds
// its own randomness, so what plays live is what gets exported.
import { pocketShift } from '../pocket.js';
import { baseValue, denorm, isSynthAutoParam, parseTarget, patternSteps, songSteps, STEPS_PER_BAR } from '../project.js';
import { curveWrites } from '../curves.js';
import { macroOf, macroValue, movesInside, onTrack, valueOf, withMacros } from '../macros.js';
import { cablesOf, listener, moveWrites, restingAt } from '../modulators.js';
import { rand, seedAudio } from '../rand.js';
import { spansAt } from '../spans.js';
import { voiceCost } from '../strain.js';
import { detailOf, stepSounds } from '../stepdetail.js';
import { stepSeconds } from '../util.js';
import { frozenAt, heardAs, isFrozen } from '../frozen.js';
import { buildGraph, buildMaster } from './engine.js';
import { playClick, playDrum, playSynthNote, soundOfTrack } from './instruments.js';
import { prepareOperador } from './operador.js';
import { usesOperators } from '../horizonte.js';
import { duckedByHit, duckHeld } from '../duck.js';
import { audible, groupsOf, isGroup, renderUnits, stemUnits } from '../groups.js';
import { playRegion } from './region.js';
import { prepareWarps } from './stretcher.js';
import { prepareLibrary } from '../library/bank.js';
import { bounceSong, rangeSeconds, trimRender } from '../bounce.js';
import { playPlugins, pluginTurns, preparePlugins, setDryRenderer } from '../vst/playback.js';

export { spansAt };
const LOOKAHEAD = 0.12;
const TICK_MS = 25;

export function swingOffset(step, swing, sps) {
  return step % 2 === 1 ? swing * sps : 0;
}

// Notes in the air on tracks whose big controls move, to take them along: graph → track → voices.
const held = new WeakMap();
const GLIDE = 0.012;
/** Synth settings of a track at a step: its own, then the big controls, then each single parameter. */
function synthAt(t, { macros, ...params } = {}) {
  const synth = { ...(macros ? withMacros(t, macros) : t.synth), ...params };
  if (macros) synth.moving = Object.keys(macros).flatMap((m) => (movesInside(t, macroOf(t, m)) ? macroOf(t, m).slice(1).map(([key]) => key) : []));
  return synth;
}
/** Move what is already sounding on a track. `writes` holds [time, { m1: position… }] in order. */
function moveHeld(graph, t, writes, params, time) {
  const tracks = held.get(graph);
  const voices = (tracks?.get(t.id) ?? []).filter((v) => v.end > time);
  tracks?.set(t.id, voices);
  if (!voices.length) return;
  for (const [at, macros] of writes) {
    const synth = synthAt(t, { macros });
    for (const key of synth.moving) {
      if (key in params) continue;
      for (const v of voices) {
        const value = valueOf(synth, key);
        if (v.from > at || v.now[key] === value) continue;
        v.now[key] = value;
        v.moves[key]?.(value, at, GLIDE);
      }
    }
  }
}
/** The same for one control pushed by its own modulators: a held pad opens and closes while it sounds. */
export function pushHeld(voices, pushed, grid, sps, time) {
  for (const v of voices) {
    if (v.end <= time) continue;
    for (const [param, writes] of Object.entries(pushed)) {
      for (const [x, position] of writes) {
        const at = grid + x * sps, value = denorm(param, position);
        if (v.from > at || v.now[param] === value) continue;
        v.now[param] = value;
        v.moves[param]?.(value, at, GLIDE);
      }
    }
  }
}
function hold(graph, id, voice, synth, from, keys) {
  if (!voice.moves || !(voice.end > from)) return;
  if (!held.has(graph)) held.set(graph, new Map());
  const tracks = held.get(graph);
  if (!tracks.has(id)) tracks.set(id, []);
  tracks.get(id).push({ end: voice.end, from, moves: voice.moves, now: Object.fromEntries(keys.map((key) => [key, valueOf(synth, key)])) });
}

const seedFor = (trackIndex, step, n) => (trackIndex + 1) * 73856093 ^ (step + 1) * 19349663 ^ (n + 1) * 83492791;

/** The hits of one drum step, with its repeats and its detail, and the ducking they cause. */
function playStep(ctx, graph, p, { t, index, plays, pattern, local, step, time, sps, only, buffers, mode }) {
  const v = pattern.drums[t.id]?.[local] ?? 0;
  if (!(v > 0)) return;
  const detail = detailOf(pattern, t.id, local);
  if (!stepSounds(detail, index, step)) return;
  const dp = detail?.tune ? { ...t.drumParams, tune: (t.drumParams.tune ?? 0) + detail.tune } : t.drumParams;
  const out = plays && (detail?.pan ? panned(ctx, graph.input(t.id), detail.pan) : graph.input(t.id));
  const source = mode === 'song' ? heardAs(p, t, step) : t;
  if (source !== t) plays = false;
  const duckers = duckedByHit(p, t, source);
  const hits = pattern.rolls[t.id]?.[local] ?? 1;
  for (let i = 0; i < hits; i++) {
    seedAudio(seedFor(index, step, i));
    const jitter = dp.humanTime ? ((rand() * 2 - 1) * dp.humanTime) / 1000 : 0;
    const vel = v * (1 - rand() * dp.humanVel) * (hits > 1 ? 0.72 + (0.28 * (i + 1)) / hits : 1);
    const at = time + (i * sps) / hits;
    if (plays) playDrum(ctx, t.kind, Math.max(ctx.currentTime, at + jitter), vel, out, dp, buffers);
    for (const x of duckers) if (!only || only.has(x.id) || isGroup(x)) graph.duck(x.id, x.mixer.duck * Math.min(1, vel + 0.2), at);
  }
}

/** Place a hit in the stereo image, as loud as it is in the centre. */
function panned(ctx, dest, pan) {
  const mono = ctx.createGain();
  mono.channelCount = 1;
  mono.channelCountMode = 'explicit';
  mono.gain.value = Math.SQRT2;
  const node = ctx.createStereoPanner();
  node.pan.value = pan;
  mono.connect(node).connect(dest);
  mono.novaHome = dest.novaHome ?? dest; // the drummer and the room are the ones of the track
  return mono;
}

/**
 * Schedule every event of one step.
 * @param {object} o project, mode ('song'|'pattern'), step, time, buffers (take id → AudioBuffer),
 *   automated (Set kept between steps), chase (also start what was already sounding),
 *   touched (targets moved by hand right now: their curves wait),
 *   only (Set of track ids to render), skip (audio track being recorded), onRegion (receives audio-region voices),
 *   next (step that follows, or null at the end), fresh (nothing was scheduled before this step)
 */
export function scheduleStep(ctx, graph, { project: p, mode, step, time, buffers, automated = new Set(), chase = false, touched = null, only = null, skip = null, onRegion, next = null, fresh = true }) {
  const sps = stepSeconds(p.bpm);
  const spans = spansAt(p, mode, step);
  const overrides = {};
  const sweeps = {}; // track → [target parameter, [moment inside the step, position]…] of its big controls
  // Editing a pattern always plays its notes, also on a track whose audio plays in the song.
  const frozen = (t, at) => mode === 'song' && frozenAt(p, t, at);
  const active = new Set();
  /** A big control that plays notes waits for them here. Returns false for everything else. */
  const macro = (t, param, writes) => {
    const m = t && macroOf(t, param);
    if (!m || onTrack(m)) return false;
    ((overrides[t.id] ??= {}).macros ??= {})[param] = writes[0][1];
    (sweeps[t.id] ??= []).push([param, writes]);
    return true;
  };
  // Modulators push from wherever a lane, a curve or the resting control leaves each target.
  const grid = time - swingOffset(step, p.swing, sps);
  const cables = cablesOf(p);
  const hear = cables && listener(p, mode);
  const pushed = {}; // synth controls with their own modulators: track → param → writes
  const drive = (target, writes) => {
    const own = cables?.get(target);
    if (own) cables.delete(target);
    if (!own || touched?.has(target)) return writes;
    const { owner, param } = parseTarget(target);
    const moved = moveWrites(own, writes, step, hear, param);
    if (owner !== 'master' && isSynthAutoParam(param)) (pushed[owner] ??= {})[param] = moved;
    return moved;
  };
  for (const { track, pattern, local } of spans) {
    for (const lane of pattern.automation) {
      const { owner, param } = parseTarget(lane.target);
      if (owner !== (track?.id ?? 'master') || active.has(lane.target)) continue;
      active.add(lane.target);
      const writes = drive(lane.target, [[0, lane.values[local]]]);
      const value = denorm(param, writes[0][1]);
      if (track && isSynthAutoParam(param)) (overrides[owner] ??= {})[param] = value;
      else if (!macro(track, param, writes)) {
        graph.automate(lane.target, value, time);
        for (const [x, moved] of writes.slice(1)) graph.automate(lane.target, denorm(param, moved), time + x * sps);
        graph.driven.add(lane.target);
        automated.add(lane.target);
      }
    }
  }
  // Curves of the song: a pattern lane wins while its clip plays. They follow the grid, not the swing.
  for (const { target, points } of mode === 'song' ? p.curves : []) {
    if (active.has(target)) continue;
    const { owner, param } = parseTarget(target);
    const owned = owner !== 'master' && p.tracks.find((t) => t.id === owner);
    if (touched?.has(target)) continue;
    active.add(target);
    const writes = drive(target, curveWrites(points, step));
    if (macro(owned, param, writes)) continue;
    if (owner !== 'master' && isSynthAutoParam(param)) {
      (overrides[owner] ??= {})[param] = denorm(param, writes[0][1]);
      continue;
    }
    const first = !automated.has(target);
    for (const [x, value] of writes) graph.automate(target, denorm(param, value), grid + x * sps, first && x === 0);
    graph.driven.add(target);
    automated.add(target);
  }
  // Controls that only their modulators move.
  for (const target of [...(cables?.keys() ?? [])]) {
    if (touched?.has(target)) continue;
    const { owner, param } = parseTarget(target);
    if (only && !only.has(owner)) continue;
    const t = p.tracks.find((x) => x.id === owner);
    const writes = drive(target, [[0, restingAt(p, target)]]);
    active.add(target);
    if (macro(t, param, writes)) continue;
    if (isSynthAutoParam(param)) { (overrides[owner] ??= {})[param] = denorm(param, writes[0][1]); continue; }
    const first = !automated.has(target);
    for (const [x, value] of writes) graph.automate(target, denorm(param, value), grid + x * sps, first && x === 0);
    graph.driven.add(target);
    automated.add(target);
  }
  // While a hand records one of them, what sounds follows the hand.
  for (const target of touched ?? []) {
    const { owner, param } = parseTarget(target);
    const t = p.tracks.find((x) => x.id === owner);
    if (t && macroOf(t, param)) macro(t, param, [[0, macroValue(t, macroOf(t, param))]]);
  }
  // A lane stops with its clip: put the fader back where the mixer has it.
  for (const target of automated) {
    if (active.has(target)) continue;
    const { owner } = parseTarget(target);
    if (owner === 'master' || p.tracks.some((t) => t.id === owner)) graph.automate(target, baseValue(p, target), time);
    automated.delete(target);
    graph.driven.delete(target);
  }

  duckHeld(graph, { project: p, mode, step, time, sps, spans, buffers, only, skip });
  for (const { track: t, pattern, local, left } of spans) {
    if (!t) continue;
    const index = p.tracks.indexOf(t);
    const prepared = pluginTurns(p, t, mode, step); // its audio comes from a plugin
    const plays = !prepared && (!only || only.has(t.id));
    if (t.type === 'drum') {
      const shift = detailOf(pattern, t.id, local)?.shift ?? 0;
      // An early hit was already scheduled together with the step before it.
      if (shift >= 0 || fresh) playStep(ctx, graph, p, { t, index, plays, pattern, local, step, time: time + pocketShift(p, t, step, sps) + Math.max(0, shift) * sps, sps, only, buffers, mode });
      continue;
    }
    const notes = plays && pattern.notes[t.id];
    if (!notes) continue;
    const synth = soundOfTrack(t, p.bpm, overrides[t.id] ? synthAt(t, overrides[t.id]) : t.synth);
    const gate = synth.engine === 'vocal' ? 1 : 0.95;
    notes.forEach((n, i) => {
      const into = n.step - local;
      const starts = into >= 0 && into < 1;
      if (!starts && !(chase && into < 0 && n.step + n.length > local + 0.25)) return;
      if (frozen(t, step + Math.floor(into))) return;
      seedAudio(seedFor(index, step, i));
      const length = Math.min(starts ? n.length : n.step + n.length - local, left - Math.max(0, into));
      const at = time + pocketShift(p, t, step, sps) + Math.max(0, into) * sps;
      const voice = playSynthNote(ctx, synth, n.pitch, at, Math.max(0.05, length * gate) * sps, n.velocity, graph.input(t.id), n.syl, buffers, n.x);
      const keys = [...(synth.moving ?? []), ...Object.keys(pushed[t.id] ?? {})];
      if (keys.length) hold(graph, t.id, voice, synth, at, keys);
    });
  }
  for (const [id, moved] of Object.entries(pushed)) if (!only || only.has(id)) pushHeld(held.get(graph)?.get(id) ?? [], moved, grid, sps, time);
  for (const [id, lanes] of Object.entries(sweeps)) {
    if (only && !only.has(id)) continue;
    const { macros, ...params } = overrides[id];
    const moments = [...new Set(lanes.flatMap(([, writes]) => writes.map(([x]) => x)))].sort((a, b) => a - b);
    const at = (writes, x) => writes.findLast(([y]) => y <= x)[1];
    moveHeld(graph, p.tracks.find((t) => t.id === id), moments.map((x) => [grid + x * sps, Object.fromEntries(lanes.map(([param, writes]) => [param, at(writes, x)]))]), params, time);
  }

  if (next !== null && Object.values(p.patterns).some((x) => x.detail)) {
    const at = time + sps + swingOffset(next, p.swing, sps) - swingOffset(step, p.swing, sps);
    for (const { track: t, pattern, local } of spansAt(p, mode, next)) {
      const shift = t?.type === 'drum' ? detailOf(pattern, t.id, local)?.shift ?? 0 : 0;
      if (shift < 0) playStep(ctx, graph, p, { t, index: p.tracks.indexOf(t), plays: !only || only.has(t.id), pattern, local, step: next, time: at + pocketShift(p, t, next, sps) + shift * sps, sps, only, buffers, mode });
    }
  }

  playPlugins(ctx, graph, { project: p, mode, step, time: grid, sps, chase, only, skip, onRegion });
  if (mode !== 'song' || !buffers) return;
  for (const c of p.clips) {
    if (!c.takes || c.mute || c.track === skip || (only && !only.has(c.track))) continue;
    if (!(c.start === step || (chase && step > c.start && step < c.start + c.length))) continue;
    const owner = p.tracks.find((t) => t.id === c.track);
    if (frozen(owner, c.start) || (owner && pluginTurns(p, owner, mode, step))) continue;
    // Regions follow the grid, not the swing: a voice take must not be pushed late.
    const voice = playRegion(ctx, p, c, buffers, time - swingOffset(step, p.swing, sps) + (owner?.pocket?.late ?? 0), sps, graph.input(c.track), (step - c.start) * sps);
    if (voice) onRegion?.(voice);
  }
}

/** Live transport with a lookahead clock; plays the timeline or loops the current pattern. */
export class Transport {
  constructor({ ctx, graph, getProject, getBuffers, onStep, onEnd }) {
    Object.assign(this, { ctx, graph, getProject, getBuffers, onStep, onEnd });
    this.playing = false;
    this.recording = null; // id of the audio track being recorded
    this.before = null; // told each step just before it is scheduled, with its time (scenes)
    this.touched = new Set(); // targets whose curve waits because a hand is on the control
    this.cycle = null; // { start, end, onLap(time) } while recording lap after lap
    this.position = null;
    this.reset();
  }

  reset() {
    this.queue = [];
    this.regions = [];
    this.automated = new Set();
    this.ahead = null; // step whose early hits are already scheduled
  }

  /** Start playback at a step; returns the audio-clock time of the first step (after any count-in). */
  start({ countInBars = 0, from = 0 } = {}) {
    if (this.playing) this.stop();
    const p = this.getProject();
    const sps = stepSeconds(p.bpm);
    this.mode = p.playMode;
    this.step = from;
    this.chase = true;
    let t = this.ctx.currentTime + 0.08;
    for (let beat = 0; beat < countInBars * 4; beat++) playClick(this.ctx, t + beat * 4 * sps, beat % 4 === 0, this.graph.click);
    t += countInBars * STEPS_PER_BAR * sps;
    this.graph.clock?.(t - LEAD, from * sps);
    this.nextTime = t;
    this.playing = true;
    this.reset();
    this.tick();
    this.timer = setInterval(() => this.tick(), TICK_MS);
    const loop = () => {
      this.drain();
      if (this.playing) this.frame = requestAnimationFrame(loop);
    };
    this.frame = requestAnimationFrame(loop);
    return t;
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.recording = null;
    this.cycle = null;
    clearInterval(this.timer);
    cancelAnimationFrame(this.frame);
    // A long take that is only silenced keeps running, with its audio in memory, until its last second.
    this.regions.forEach((v) => v?.kill(this.ctx.currentTime));
    this.graph.cut();
    this.graph.release();
    this.graph.apply(this.getProject());
    this.reset();
    this.position = null;
    this.onStep(null);
  }

  /** Playhead in fractional steps, as heard through the output. */
  now() {
    if (!this.position) return null;
    const sps = stepSeconds(this.getProject().bpm);
    const heard = this.ctx.currentTime - (this.ctx.outputLatency || 0);
    return this.position.step + Math.min(1.5, Math.max(0, (heard - this.position.time) / sps));
  }

  tick() {
    while (this.playing && this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      this.before?.(this.step, this.nextTime);
      const p = this.getProject();
      const sps = stepSeconds(p.bpm);
      if (this.mode === 'pattern') {
        if (this.step >= patternSteps(p.patterns[p.currentPattern])) this.step = 0;
      } else {
        // A recording runs straight on, unless it was started in laps over fixed bars.
        const loop = this.recording ? this.cycle : p.loop.on ? p.loop : null;
        if (loop && this.step === loop.end) {
          this.regions.forEach((v) => v?.kill(this.nextTime));
          this.regions = [];
          this.step = loop.start;
          this.chase = true;
          this.cycle?.onLap(this.nextTime);
        } else if (!this.recording && this.step >= songSteps(p) && !(loop && this.step < loop.end)) {
          if (this.ctx.currentTime >= this.nextTime) this.onEnd?.();
          return;
        }
      }
      const time = this.nextTime + swingOffset(this.step, p.swing, sps);
      scheduleStep(this.ctx, this.graph, { project: p, mode: this.mode, step: this.step, time, buffers: this.getBuffers(), automated: this.automated, chase: this.chase, touched: this.touched, skip: this.recording, onRegion: (v) => this.regions.push(v), next: this.following(p), fresh: this.ahead !== this.step });
      this.ahead = this.following(p);
      this.chase = false;
      if ((p.master.metronome || this.recording) && this.step % 4 === 0) playClick(this.ctx, time, this.step % STEPS_PER_BAR === 0, this.graph.click);
      this.queue.push({ time, step: this.step });
      this.nextTime += sps;
      this.step += 1;
    }
  }

  /** Step that comes after the current one, or null when playback ends there. */
  following(p) {
    const next = this.step + 1;
    if (this.mode === 'pattern') return next % patternSteps(p.patterns[p.currentPattern]);
    const loop = this.recording ? this.cycle : p.loop.on ? p.loop : null;
    if (loop && next === loop.end) return loop.start;
    return this.recording || next < songSteps(p) || (loop && next < loop.end) ? next : null;
  }

  drain() {
    let changed = false;
    while (this.queue.length && this.queue[0].time <= this.ctx.currentTime) {
      this.position = this.queue.shift();
      changed = true;
    }
    if (changed) this.onStep(this.position);
  }
}

/** Render a set of tracks without the master section. */
async function renderPart(p, { mode, from, to, buffers, sampleRate, frames, only, onBar, chase = from > 0 }) {
  const sps = stepSeconds(p.bpm);
  const ctx = new OfflineAudioContext(2, frames, sampleRate);
  if (p.tracks.some((t) => (!only || only.has(t.id)) && usesOperators(t.synth))) await prepareOperador(ctx);
  const graph = buildGraph(ctx, p, { raw: true });
  if (from > 0) graph.clock(0, from * sps); // a part of the song exports as it sounds in the whole
  const automated = new Set();
  const bar = (start) => {
    for (let step = start; step < Math.min(to, start + STEPS_PER_BAR); step++) {
      const time = LEAD + (step - from) * sps + swingOffset(step, p.swing, sps);
      scheduleStep(ctx, graph, { project: p, mode, step, time, buffers, automated, chase: step === from && chase, only, next: step + 1 < to ? step + 1 : null, fresh: step === from });
    }
    onBar?.();
  };
  // Schedule bar by bar while rendering (suspend → schedule → resume). Creating every node up
  // front makes Chromium process thousands of idle nodes per block: cost grew with the square
  // of the song length.
  const quantum = 128 / sampleRate;
  bar(from);
  for (let start = from + STEPS_PER_BAR; start < to; start += STEPS_PER_BAR) {
    const at = Math.floor((LEAD + (start - from) * sps - 0.25) / quantum) * quantum;
    if (at <= 0) bar(start);
    else ctx.suspend(at).then(() => { bar(start); ctx.resume(); });
  }
  return ctx.startRendering();
}
const LEAD = 0.02;

/** Tracks that make a sound, split into sets of similar cost for parallel rendering. The tracks of one mixer group stay together. */
function renderGroups(p, count, mode) {
  const heard = renderUnits(p, p.tracks.filter((t) => audible(p, t) && (mode !== 'song' || !isFrozen(p, t)))).map((u) => ({ ids: u.tracks.map((t) => t.id), cost: u.tracks.reduce((sum, t) => sum + voiceCost(t), 0) })).sort((a, b) => b.cost - a.cost);
  const groups = Array.from({ length: Math.max(1, Math.min(count, heard.length)) }, () => ({ ids: new Set(), cost: 0 }));
  for (const unit of heard) {
    const g = groups.reduce((a, b) => (b.cost < a.cost ? b : a));
    for (const id of unit.ids) g.ids.add(id);
    g.cost += unit.cost;
  }
  return groups.map((g) => g.ids);
}

/** Parallel threads for a mix, leaving room for the browser and the rest of the computer. */
const GROUPS = Math.min(10, Math.max(2, (globalThis.navigator?.hardwareConcurrency ?? 4) - 4));

function renderRange(p, { mode = 'song', range = null, sampleRate = 48000, tail = 2.5 } = {}) {
  const from = mode === 'song' ? range?.start ?? 0 : 0;
  const to = mode === 'song' ? range?.end ?? songSteps(p) : patternSteps(p.patterns[p.currentPattern]);
  if (to <= from) throw new Error('La canción está vacía: coloca algún patrón en el arreglo antes de exportar.');
  return { mode, from, to, sampleRate, frames: Math.ceil((LEAD + (to - from) * stepSeconds(p.bpm) + tail) * sampleRate) };
}

/**
 * Render the finished mix faster than real time: groups of tracks render in parallel threads,
 * then their sum goes through the master section.
 * @param {{ mode?: 'song'|'pattern', range?: {start:number,end:number}, buffers?: Map, sampleRate?: number, tail?: number, onProgress?: (x:number)=>void }} options
 */
export async function renderProject(p, { buffers = null, onProgress, ...options } = {}) {
  const r = renderRange(p, options);
  await Promise.all([prepareWarps(p, buffers), prepareLibrary(p), preparePlugins(p, { mode: r.mode, buffers, strict: true })]);
  const groups = renderGroups(p, GROUPS, r.mode);
  const total = groups.length * Math.ceil((r.to - r.from) / STEPS_PER_BAR);
  let done = 0;
  const onBar = () => onProgress?.((++done / total) * 0.95);
  const parts = await Promise.all(groups.map((only) => renderPart(p, { ...r, buffers, only, onBar })));
  const ctx = new OfflineAudioContext(2, r.frames, r.sampleRate);
  const sum = ctx.createBuffer(2, r.frames, r.sampleRate);
  for (let c = 0; c < 2; c++) {
    const out = sum.getChannelData(c);
    for (const part of parts) {
      const data = part.getChannelData(c);
      for (let i = 0; i < out.length; i++) out[i] += data[i];
    }
  }
  const src = ctx.createBufferSource();
  src.buffer = sum;
  const master = buildMaster(ctx, p, src);
  automateMaster(p, r, master.volume.gain);
  src.start();
  const mix = await ctx.startRendering();
  onProgress?.(1);
  return mix;
}

/** Master volume lanes act after the sum, so they are written straight onto the master pass. */
function automateMaster(p, { mode, from, to }, gain) {
  const sps = stepSeconds(p.bpm);
  const curve = mode === 'song' ? p.curves.find((c) => c.target === 'master.volume') : null;
  let on = false;
  for (let step = from; step < to; step++) {
    const span = spansAt(p, mode, step).find((s) => !s.track);
    const lane = span?.pattern.automation.find((l) => l.target === 'master.volume');
    const time = LEAD + (step - from) * sps;
    if (lane) gain.setTargetAtTime(denorm('volume', lane.values[span.local]), time, 0.01);
    else if (curve) {
      for (const [x, value] of curveWrites(curve.points, step)) {
        if (step === from && x === 0) gain.setValueAtTime(denorm('volume', value), time);
        else gain.setTargetAtTime(denorm('volume', value), time + x * sps, 0.01);
      }
    } else if (on) gain.setTargetAtTime(p.master.volume, time, 0.01);
    on = Boolean(lane);
  }
}

/**
 * One file per track, all with the same length, before the master section: ready for another DAW.
 * Their sum is the mix: a group whose effects react to the sum leaves as a single file.
 */
export async function renderStems(p, { buffers = null, onProgress, ...options } = {}) {
  const r = renderRange(p, options);
  await Promise.all([prepareWarps(p, buffers), prepareLibrary(p)]);
  const open = structuredClone(p);
  for (const t of [...open.tracks, ...groupsOf(open)]) Object.assign(t.mixer, { mute: false, solo: false });
  await preparePlugins(open, { mode: r.mode, buffers, strict: true });
  const stems = stemUnits(open, open.tracks.filter((t) => !isFrozen(open, t) && open.clips.some((c) => c.track === t.id && !c.mute) || r.mode === 'pattern'));
  const out = new Array(stems.length);
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < stems.length) {
      const i = next++;
      out[i] = { track: stems[i].track, buffer: await renderPart(open, { ...r, buffers, only: new Set(stems[i].ids) }) };
      onProgress?.(++done / stems.length);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return out;
}

/** One track before the master section, only what starts inside the range, with room for its tail. */
export async function renderTrack(p, id, { buffers = null, range = null, tail = 8, mode = 'song', onProgress } = {}) {
  const r = renderRange(p, { mode, range, tail });
  await Promise.all([prepareWarps(p, buffers), prepareLibrary(p), preparePlugins(p, { mode, buffers, strict: true, only: new Set([id]) })]);
  const bars = Math.ceil((r.to - r.from) / STEPS_PER_BAR);
  let done = 0;
  return renderPart(p, { ...r, buffers, only: new Set([id]), chase: false, onBar: () => onProgress?.(++done / bars) });
}

/** What a track sends to its plugin effects: its sound before its own channel, from the first step. */
setDryRenderer(async (p, id, { buffers, tail, mode }) => {
  const q = bounceSong(p, id, { effects: false, dry: true });
  const t = q.tracks.find((x) => x.id === id);
  const { frozen } = p.tracks.find((x) => x.id === id);
  if (frozen) t.frozen = { ...frozen };
  const audio = await renderTrack(q, id, { buffers, tail, mode });
  const seconds = mode === 'song' ? rangeSeconds(p) : patternSteps(p.patterns[p.currentPattern]) * stepSeconds(p.bpm);
  return trimRender([audio.getChannelData(0), audio.getChannelData(1)], audio.sampleRate, seconds);
});
