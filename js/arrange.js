// Timeline editing: pure operations on project.clips and project.sections (positions in steps).
import { defaultRegion, emptyPattern, hasContent, MAX_SONG_STEPS, PATTERN_IDS, patternSteps, STEPS_PER_BAR } from './project.js';
import { copyDetail } from './stepdetail.js';
import { closeLanes, extractLanes, openLanes, pasteLanes } from './lanes.js';
import { isFrozen } from './frozen.js';
import { shiftComp } from './takes.js';
import { clamp, uid } from './util.js';
import { ratioOf } from './warp.js';

export const clipEnd = (c) => c.start + c.length;
export const clipById = (p, id) => p.clips.find((c) => c.id === id);

/** Milliseconds of source audio heard during `steps` (a pitched take plays faster or slower). */
const sourceMs = (p, c, steps) => ((steps * 15000) / p.bpm) * 2 ** ((c.pitch + (c.fine ?? 0) / 100) / 12) / ratioOf(p, c);

/** Advance what a clip shows when its left edge moves right by `delta` steps. */
function skipInto(p, c, delta) {
  if (c.takes) {
    c.trimMs = clamp(c.trimMs + sourceMs(p, c, delta), 0, 3600000);
    c.fadeInMs = Math.min(c.fadeInMs, 5);
    shiftComp(c, delta);
  } else c.offset = (c.offset + delta) % patternSteps(p.patterns[c.pattern]);
}

/** Free a stretch of one track: clips inside are removed, clips across are trimmed or split. */
export function carve(p, track, start, length, keep = new Set()) {
  const end = start + length;
  const next = [];
  for (const c of p.clips) {
    if (c.track !== track || keep.has(c.id) || clipEnd(c) <= start || c.start >= end) {
      next.push(c);
      continue;
    }
    if (clipEnd(c) > end) {
      const tail = { ...structuredClone(c), id: uid('c'), start: end, length: clipEnd(c) - end };
      skipInto(p, tail, end - c.start);
      next.push(tail);
    }
    if (c.start < start) next.push({ ...c, length: start - c.start });
  }
  p.clips = next;
}

/** Put a clip on the timeline, replacing whatever was under it on that track. */
export function placeClip(p, clip) {
  const c = { id: uid('c'), mute: false, offset: 0, ...clip };
  if (c.takes) delete c.offset;
  c.start = Math.round(clamp(c.start, 0, MAX_SONG_STEPS - 1));
  c.length = Math.round(clamp(c.length, 1, MAX_SONG_STEPS - c.start));
  carve(p, c.track, c.start, c.length);
  p.clips.push(c);
  return c;
}

/** Place a recorded or imported take as an audio region. */
export function placeTake(p, track, take, start, seconds) {
  const length = Math.max(1, Math.ceil((seconds * p.bpm * 4) / 60));
  if (!p.pool.some((x) => x.id === take.id)) p.pool.push({ id: take.id, name: take.name ?? 'Toma', seconds, ...(take.bpm && { bpm: take.bpm }) });
  return placeClip(p, { ...defaultRegion(), track, start, length, takes: [take.id], active: take.id });
}

/** Move clips together; keeps their relative position and never crosses bar zero. */
export function moveClips(p, ids, delta, trackOfClip = null) {
  const moving = p.clips.filter((c) => ids.has(c.id));
  if (!moving.length) return;
  const d = Math.max(delta, -Math.min(...moving.map((c) => c.start)));
  for (const c of moving) {
    c.start = Math.min(MAX_SONG_STEPS - c.length, c.start + d);
    const target = trackOfClip?.(c);
    if (target) c.track = target;
  }
  for (const c of moving) carve(p, c.track, c.start, c.length, ids);
}

/** Change a clip's edges. Dragging the left edge keeps the music in place. */
export function resizeClip(p, id, start, length) {
  const c = clipById(p, id);
  if (!c) return;
  const s = Math.round(clamp(start, 0, clipEnd(c) - 1));
  const delta = s - c.start;
  if (delta > 0) skipInto(p, c, delta);
  else if (delta < 0) {
    if (c.takes) {
      c.trimMs = Math.max(0, c.trimMs + sourceMs(p, c, delta));
      shiftComp(c, delta);
    }
    else {
      const total = patternSteps(p.patterns[c.pattern]);
      c.offset = (((c.offset + delta) % total) + total) % total;
    }
  }
  c.start = s;
  c.length = Math.round(clamp(length, 1, MAX_SONG_STEPS - s));
  carve(p, c.track, c.start, c.length, new Set([id]));
}

export function splitClip(p, id, at) {
  const c = clipById(p, id);
  if (!c || at <= c.start || at >= clipEnd(c)) return null;
  const tail = { ...structuredClone(c), id: uid('c'), start: at, length: clipEnd(c) - at };
  skipInto(p, tail, at - c.start);
  c.length = at - c.start;
  p.clips.push(tail);
  return tail;
}

/** Copy clips right after the selection. Returns the new ids. */
export function duplicateClips(p, ids) {
  const src = p.clips.filter((c) => ids.has(c.id));
  if (!src.length) return new Set();
  const from = Math.min(...src.map((c) => c.start));
  const span = Math.max(...src.map(clipEnd)) - from;
  return pasteClips(p, src, from + span);
}

/** Paste copied clips so that the earliest one starts at `at`. */
export function pasteClips(p, copied, at) {
  if (!copied.length) return new Set();
  const from = Math.min(...copied.map((c) => c.start));
  const out = new Set();
  for (const c of copied) {
    if (c.track !== 'master' && !p.tracks.some((t) => t.id === c.track)) continue;
    if (c.pattern && !p.patterns[c.pattern]) continue;
    out.add(placeClip(p, { ...structuredClone(c), id: uid('c'), start: at + c.start - from }).id);
  }
  return out;
}

export const freePatternId = (p) => PATTERN_IDS.find((id) => !p.patterns[id]) ?? null;

/** New pattern (optionally a copy of another). Returns its id, or null when A–Z are taken. */
export function addPattern(p, { from = null, label = '', bars = 4 } = {}) {
  const id = freePatternId(p);
  if (!id) return null;
  p.patterns[id] = from ? structuredClone(p.patterns[from]) : emptyPattern(bars, label);
  if (from) p.patterns[id].label = label || `${p.patterns[from].label || from} 2`.slice(0, 24);
  p.currentPattern = id;
  return id;
}

export function removePattern(p, id) {
  if (Object.keys(p.patterns).length < 2) return false;
  delete p.patterns[id];
  p.clips = p.clips.filter((c) => c.pattern !== id);
  if (p.currentPattern === id) p.currentPattern = Object.keys(p.patterns)[0];
  return true;
}

/** Give a clip its own copy of the pattern so that editing it changes nothing else. */
export function makeUnique(p, clipId) {
  const c = clipById(p, clipId);
  const id = freePatternId(p);
  if (!c?.pattern || !id) return null;
  const src = p.patterns[c.pattern];
  const copy = emptyPattern(src.bars, `${src.label || c.pattern} ·`.slice(0, 24));
  for (const part of ['drums', 'rolls', 'notes']) if (src[part][c.track]) copy[part][c.track] = structuredClone(src[part][c.track]);
  copyDetail(src, c.track, copy);
  copy.automation = structuredClone(src.automation.filter((l) => l.target.split('.')[0] === c.track));
  p.patterns[id] = copy;
  c.pattern = id;
  return id;
}

// ---------- sections ----------

/** Copy everything that sounds inside a stretch, with positions relative to its start. */
export function extractRange(p, start, length) {
  const end = start + length;
  const clips = [];
  for (const c of p.clips) {
    if (clipEnd(c) <= start || c.start >= end) continue;
    const copy = structuredClone(c);
    if (copy.start < start) {
      skipInto(p, copy, start - copy.start);
      copy.length -= start - copy.start;
      copy.start = start;
    }
    copy.length = Math.min(copy.length, end - copy.start);
    copy.start -= start;
    clips.push(copy);
  }
  const notes = p.notes.filter((n) => n.step >= start && n.step < end).map((n) => ({ ...n, step: n.step - start }));
  return { length, clips, notes, lanes: extractLanes(p, start, length) };
}

/** Open an empty gap: later clips, sections and notes move right; clips across the point are split. */
export function insertSpace(p, at, length) {
  for (const c of [...p.clips]) if (c.start < at && clipEnd(c) > at) splitClip(p, c.id, at);
  for (const c of p.clips) if (c.start >= at) c.start += length;
  for (const s of p.sections) if (s.start >= at) s.start += length;
  for (const n of p.notes) if (n.step >= at) n.step += length;
  openLanes(p, at, length);
}

/** Remove a stretch of time from every track and close the gap. */
export function removeRange(p, start, length) {
  const end = start + length;
  for (const track of new Set(p.clips.map((c) => c.track))) carve(p, track, start, length);
  for (const c of p.clips) if (c.start >= end) c.start -= length;
  p.sections = p.sections.filter((s) => s.start < start || s.start >= end);
  for (const s of p.sections) {
    if (s.start >= end) s.start -= length;
    else if (s.start + s.length > start) s.length = start - s.start;
  }
  p.notes = p.notes.filter((n) => n.step < start || n.step >= end);
  for (const n of p.notes) if (n.step >= end) n.step -= length;
  closeLanes(p, start, length);
}

function pasteRange(p, range, at) {
  for (const c of range.clips) p.clips.push({ ...structuredClone(c), id: uid('c'), start: c.start + at });
  for (const n of range.notes) p.notes.push({ ...n, id: uid('n'), step: n.step + at });
  pasteLanes(p, range.lanes, at, range.length);
}

const sortSections = (p) => p.sections.sort((a, b) => a.start - b.start);

/** Insert a section that plays every track of a pattern; later music moves right. */
export function insertSection(p, at, patternId, { label, repeats = 1 } = {}) {
  const pattern = p.patterns[patternId];
  const length = patternSteps(pattern) * repeats;
  insertSpace(p, at, length);
  for (const t of p.tracks) {
    if (t.type !== 'audio' && hasContent(pattern, t.id)) p.clips.push({ id: uid('c'), track: t.id, start: at, length, mute: false, pattern: patternId, offset: 0 });
  }
  if (pattern.automation.some((l) => l.target.startsWith('master.'))) p.clips.push({ id: uid('c'), track: 'master', start: at, length, mute: false, pattern: patternId, offset: 0 });
  const section = { id: uid('s'), start: at, length, label: (label ?? pattern.label) || patternId };
  p.sections.push(section);
  sortSections(p);
  return section;
}

export function duplicateSection(p, id) {
  const s = p.sections.find((x) => x.id === id);
  if (!s) return null;
  const range = extractRange(p, s.start, s.length);
  const at = s.start + s.length;
  insertSpace(p, at, s.length);
  pasteRange(p, range, at);
  const copy = { ...s, id: uid('s'), start: at };
  p.sections.push(copy);
  sortSections(p);
  return copy;
}

export function removeSection(p, id) {
  const s = p.sections.find((x) => x.id === id);
  if (s) removeRange(p, s.start, s.length);
}

/** Swap a section with its neighbour (dir −1 or +1), music included. */
export function shiftSection(p, id, dir) {
  sortSections(p);
  const i = p.sections.findIndex((x) => x.id === id);
  const other = p.sections[i + dir];
  if (i < 0 || !other) return false;
  const s = p.sections[i];
  const range = extractRange(p, s.start, s.length);
  const label = s.label;
  const target = dir > 0 ? other.start + other.length - s.length : other.start;
  removeRange(p, s.start, s.length);
  insertSpace(p, target, s.length);
  pasteRange(p, range, target);
  p.sections.push({ id, start: target, length: range.length, label });
  sortSections(p);
  return true;
}

/** Section under a step, or null. */
export const sectionAt = (p, step) => p.sections.find((s) => step >= s.start && step < s.start + s.length) ?? null;

/**
 * Energy of each bar (0..1): how many tracks play and how dense they are.
 * It draws the skyline above the timeline and feeds the song path.
 */
export function energyMap(p, bars) {
  const out = new Array(bars).fill(0);
  const density = new Map();
  const densityOf = (c) => {
    const key = `${c.track}|${c.pattern}`;
    if (!density.has(key)) {
      const pat = p.patterns[c.pattern];
      const hits = pat.drums[c.track]?.slice(0, patternSteps(pat)).reduce((s, v) => s + v, 0) ?? 0;
      const notes = pat.notes[c.track]?.reduce((s, n) => s + n.velocity * Math.min(4, 0.6 + n.length / 8), 0) ?? 0;
      density.set(key, Math.min(1, 0.35 + (hits + notes) / pat.bars / 16));
    }
    return density.get(key);
  };
  for (const c of p.clips) {
    if (c.mute || c.track === 'master') continue;
    const t = p.tracks.find((x) => x.id === c.track);
    const weight = (c.takes ? 1 : densityOf(c)) * (t.mixer.mute || isFrozen(p, t) ? 0 : 0.4 + t.mixer.volume);
    for (let b = Math.floor(c.start / STEPS_PER_BAR); b < Math.min(bars, clipEnd(c) / STEPS_PER_BAR); b++) out[b] += weight;
  }
  const max = Math.max(1, ...out);
  return out.map((v) => v / max);
}
