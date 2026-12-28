// Scenes: parts of a song that are launched by hand, in any order, while it plays.
// A performance is an arrangement that writes itself: launching a cell starts an ordinary clip and
// ends the one before, so the sequencer plays it like any song and it can be kept afterwards.
import { hasContent, MAX_SONG_STEPS, patternSteps, STEPS_PER_BAR } from './project.js';
import { uid } from './util.js';

export const MAX_SCENES = 32;
/** When a launch enters: next step, next beat, or every so many bars. */
export const QUANTS = [[1, 'Ya'], [4, 'Al tiempo'], [16, 'Al compás'], [32, 'Cada 2'], [64, 'Cada 4']];
export const AFTER = [['stay', 'Seguir dando vueltas'], ['next', 'Pasar a la siguiente'], ['any', 'Saltar a otra al azar'], ['first', 'Volver a la primera'], ['stop', 'Callar todo']];

const whole = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : d);

/** Stored scenes, or null when the song has none. `clipOf` checks one clip against the song. */
export function normalizeSession(raw, p, clipOf) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.scenes)) return null;
  const seen = new Set();
  const scenes = raw.scenes.filter((s) => s && typeof s === 'object').slice(0, MAX_SCENES).map((s) => {
    const id = typeof s.id === 'string' && /^[\w-]{1,40}$/.test(s.id) && !seen.has(s.id) ? s.id : uid('e');
    seen.add(id);
    const cells = {};
    for (const [track, cell] of Object.entries(s.cells && typeof s.cells === 'object' ? s.cells : {})) {
      if (cell?.keep === true && (track === 'master' || p.tracks.some((t) => t.id === track))) { cells[track] = { keep: true }; continue; }
      const clip = cell && clipOf({ length: MAX_SONG_STEPS, ...cell, track, start: 0 });
      if (clip) cells[track] = cellOf(clip);
    }
    const name = typeof s.name === 'string' && s.name.trim() ? s.name.trim().slice(0, 24) : 'Escena';
    return { id, name, bars: whole(s.bars, 1, 64, 4), after: AFTER.some(([x]) => x === s.after) ? s.after : 'stay', cells };
  });
  return scenes.length ? { quant: QUANTS.some(([q]) => q === raw.quant) ? raw.quant : 16, scenes } : null;
}

/** What a cell keeps of a clip: its pattern, or its audio with the bars it lasts. */
export function cellOf(clip) {
  if (clip.takes) {
    const { id, track, start, mute, ...region } = clip;
    return structuredClone(region);
  }
  return { pattern: clip.pattern, offset: clip.offset ?? 0 };
}
export const sameCell = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const makeScene = (name, cells = {}, bars = 4) => ({ id: uid('e'), name, bars, after: 'stay', cells });

/** Does the cell play something in the song as it is now? */
export const cellWorks = (p, cell) => Boolean(cell && (cell.takes || p.patterns[cell.pattern]));

/** One scene for each different section of the song, or for each pattern when nothing is arranged. */
export function scenesFromSong(p) {
  const out = [];
  const tracks = [...p.tracks.map((t) => t.id), 'master'];
  const add = (name, cells, bars) => {
    if (!Object.keys(cells).length || out.length >= MAX_SCENES || out.some((s) => sameCell(s.cells, cells))) return;
    const same = out.filter((s) => s.name.replace(/ \d+$/, '') === name).length;
    out.push(makeScene(same ? `${name} ${same + 1}` : name, cells, bars));
  };
  for (const s of p.sections) {
    const cells = {};
    for (const id of tracks) {
      // The clip that fills most of the section speaks for the track.
      let best = null;
      let most = 0;
      for (const c of p.clips) {
        if (c.track !== id || c.mute) continue;
        const from = Math.max(s.start, c.start);
        const size = Math.min(s.start + s.length, c.start + c.length) - from;
        if (size <= most || (c.takes && c.start < s.start)) continue;
        if (!c.takes && id !== 'master' && !hasContent(p.patterns[c.pattern], id)) continue;
        most = size;
        best = c.takes ? { ...cellOf(c), length: Math.ceil(size / STEPS_PER_BAR) * STEPS_PER_BAR } : { pattern: c.pattern, offset: (c.offset + from - c.start) % patternSteps(p.patterns[c.pattern]) };
      }
      if (best) cells[id] = best;
    }
    add(s.label, cells, Math.max(1, Math.round(s.length / STEPS_PER_BAR)));
  }
  if (!out.length) {
    for (const [id, pattern] of Object.entries(p.patterns)) {
      const cells = Object.fromEntries(p.tracks.filter((t) => hasContent(pattern, t.id)).map((t) => [t.id, { pattern: id, offset: 0 }]));
      add(pattern.label || `Patrón ${id}`, cells, pattern.bars);
    }
  }
  return out;
}

/** What plays now, what waits, and the arrangement written so far. No audio and no clock of its own. */
export class Performance {
  /** @param {{ scenes, project: () => object, random: () => number }} o */
  constructor({ scenes, project, random = Math.random }) {
    Object.assign(this, { scenes, project, random });
    this.clips = [];
    this.live = new Map(); // track → { clip, cell }
    this.queued = new Map(); // track → { cell, at } (cell null: the track goes quiet)
    this.next = null; // { id, at } scene waiting
    this.scene = null; // { id, at } scene playing
    this.marks = []; // scenes entered, to name the sections later
    this.cuts = []; // { track, at } tracks whose sound changes there
    this.step = -1; // last step handed to the sequencer
  }

  /** First step where something launched now can enter. */
  entry(quant) {
    if (this.step < 0) return 0;
    const soon = this.step + 2; // the hits just before the next step may be on their way already
    return quant <= 1 ? soon : Math.ceil(soon / quant) * quant;
  }

  launch(track, cell, quant) {
    this.queued.set(track, { cell, at: this.entry(quant) });
  }
  /** Take back a launch that has not entered yet. */
  cancel(track) { return this.queued.delete(track); }

  launchScene(id, quant, at = this.entry(quant)) {
    const scene = this.scenes().find((s) => s.id === id);
    if (!scene) return null;
    if (this.next) for (const [track, q] of this.queued) if (q.scene) this.queued.delete(track);
    const p = this.project();
    for (const track of [...p.tracks.map((t) => t.id), 'master']) {
      const cell = scene.cells[track];
      if (cell?.keep) continue;
      if (cellWorks(p, cell)) this.queued.set(track, { cell, at, scene: id });
      else if (this.live.has(track)) this.queued.set(track, { cell: null, at, scene: id });
      else this.queued.delete(track);
    }
    this.next = { id, at };
    return at;
  }
  stopAll(quant) {
    const at = this.entry(quant);
    this.next = null;
    this.queued.clear();
    for (const track of this.live.keys()) this.queued.set(track, { cell: null, at });
    this.scene = null;
  }

  /** Called before each step is scheduled. Returns the tracks whose old sound ends exactly there. */
  before(step) {
    this.step = step;
    this.follow(step);
    // One step early, so that a hit placed a little before the bar is seen in time.
    for (const [track, q] of [...this.queued]) if (q.at <= step + 1) this.enter(track, q);
    if (this.next && this.next.at <= step + 1) {
      this.scene = this.next;
      this.next = null;
      const { name } = this.scenes().find((s) => s.id === this.scene.id) ?? { name: 'Escena' };
      this.marks.push({ start: this.scene.at, label: name, scene: this.scene.id });
    }
    for (const [track, x] of this.live) {
      const end = x.clip.start + x.clip.length;
      if (!x.cell.takes || end !== step + 1 || end + 1 >= MAX_SONG_STEPS) continue;
      this.start(track, x.cell, end);
    }
    const cuts = this.cuts.filter((c) => c.at <= step).map((c) => c.track);
    this.cuts = this.cuts.filter((c) => c.at > step);
    return cuts;
  }

  /** The scene decides what comes after its bars, unless a hand decided first. */
  follow(step) {
    const now = this.scene && !this.next && this.scenes().find((s) => s.id === this.scene.id);
    if (!now || now.after === 'stay') return;
    const at = this.scene.at + now.bars * STEPS_PER_BAR;
    if (step + 1 < at) return;
    if (now.after === 'stop') {
      this.scene = null;
      for (const track of this.live.keys()) this.queued.set(track, { cell: null, at });
      return;
    }
    const all = this.scenes();
    const i = all.indexOf(now);
    const others = all.filter((s) => s !== now);
    const to = now.after === 'first' ? all[0] : now.after === 'any' ? others[Math.floor(this.random() * others.length)] ?? now : all[(i + 1) % all.length];
    this.launchScene(to.id, 1, at);
  }

  enter(track, { cell, at }) {
    this.queued.delete(track);
    const old = this.live.get(track);
    if (old && cell && !cell.takes && sameCell(old.cell, cell)) {
      // The same loop at the start of its turn: let it run instead of starting it again.
      const pattern = this.project().patterns[cell.pattern];
      if (pattern && (at - old.clip.start) % patternSteps(pattern) === 0) return;
    }
    if (old) {
      old.clip.length = at - old.clip.start;
      if (old.clip.length <= 0) this.clips = this.clips.filter((c) => c !== old.clip);
      this.live.delete(track);
      this.cuts.push({ track, at });
    }
    if (cell) this.start(track, cell, at);
  }
  start(track, cell, at) {
    const rest = MAX_SONG_STEPS - at;
    if (rest <= 0) return;
    const clip = { ...structuredClone(cell), id: uid('c'), track, start: at, mute: false, length: cell.takes ? Math.min(cell.length, rest) : rest };
    this.clips.push(clip);
    this.live.set(track, { clip, cell });
  }

  /** Close the performance at the end of the bar where it stopped. Null when nothing played. */
  finish(step) {
    const length = Math.min(MAX_SONG_STEPS, Math.max(1, Math.ceil((step + 0.001) / STEPS_PER_BAR)) * STEPS_PER_BAR);
    const clips = this.clips.filter((c) => c.start < length).map((c) => ({ ...c, length: Math.min(c.length, length - c.start) }));
    if (!clips.length) return null;
    const marks = this.marks.filter((m, i, all) => m.start < length && m.scene !== all[i - 1]?.scene);
    if (!marks.length || marks[0].start > 0) marks.unshift({ start: 0, label: marks.length ? 'Entrada' : 'Improvisada' });
    const sections = marks.map((m, i) => ({ id: uid('s'), start: m.start, length: (marks[i + 1]?.start ?? length) - m.start, label: m.label })).filter((s) => s.length > 0);
    return { clips, sections, length };
  }
}

/** Scene with whatever is playing at this moment. */
export const sceneFromLive = (performance, name) => makeScene(name, Object.fromEntries([...performance.live].map(([track, { cell }]) => [track, structuredClone(cell)])));

/** Put a performance in the song: after what there is, or in its place. Returns the step where it starts. */
export function placeTake(p, take, { replace = false } = {}) {
  const end = Math.max(0, ...p.clips.map((c) => c.start + c.length), ...p.sections.map((s) => s.start + s.length));
  const at = replace ? 0 : Math.ceil(end / STEPS_PER_BAR) * STEPS_PER_BAR;
  if (replace) Object.assign(p, { clips: [], sections: [], curves: [] });
  for (const t of p.tracks) {
    if (!t.frozen) continue;
    // Its notes play again in the new part; the old part keeps its audio version.
    if (replace) delete t.frozen;
    else if (t.frozen.start === null) t.frozen = { to: t.frozen.to, start: 0, end: at };
  }
  const usable = (c) => (c.track === 'master' || p.tracks.some((t) => t.id === c.track)) && cellWorks(p, c) && at + c.start < MAX_SONG_STEPS;
  for (const c of take.clips.filter(usable)) p.clips.push({ ...structuredClone(c), id: uid('c'), start: at + c.start, length: Math.min(c.length, MAX_SONG_STEPS - at - c.start) });
  for (const s of take.sections) if (at + s.start < MAX_SONG_STEPS) p.sections.push({ ...s, id: uid('s'), start: at + s.start });
  p.sections.sort((a, b) => a.start - b.start);
  p.loop.on = false;
  return at;
}
