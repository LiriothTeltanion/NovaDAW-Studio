// Tracks and the chord lane: refit what a track plays to the chords, or write the chords into it.
// Patterns are shared by many clips, so every change that depends on the place gets its own pattern.
import { addPattern, carve, clipEnd, freePatternId } from './arrange.js';
import { bassClass, chordAt, chordClasses, chordEnd, melodyClasses, nearestTone, QUALITIES, voiceChord } from './chords.js';
import { cloneProject, hasContent, patternSteps, STEPS_PER_BAR, TICKS, trackOf } from './project.js';
import { uid } from './util.js';

const pc = (n) => ((n % 12) + 12) % 12;
const tick = (v) => Math.round(v * TICKS) / TICKS;
const CHORD_KINDS = ['pad', 'keys', 'guitar', 'acoustic', 'strings'];

export const ROLES = { bass: 'bajo', chords: 'acordes', arp: 'arpegio', melody: 'melodía' };
/** What a track does in the band, from its kind of instrument. */
export function roleOf(track) {
  if (track.kind === 'bass') return 'bass';
  if (track.kind === 'arp') return 'arp';
  return CHORD_KINDS.includes(track.kind) ? 'chords' : 'melody';
}

const signature = (c) => (c ? `${c.root}.${c.quality}.${bassClass(c)}` : '');

// ---------- refitting notes ----------

/** Two notes a fifth apart (with octaves): a power chord keeps its shape. */
function powerRoot(pitches) {
  const classes = [...new Set(pitches.map(pc))];
  if (classes.length !== 2) return null;
  const root = classes.find((r) => classes.includes(pc(r + 7)));
  return root ?? null;
}

function fitStack(pitches, chord, state) {
  const sorted = [...pitches].sort((a, b) => a - b);
  const center = sorted.reduce((s, v) => s + v, 0) / sorted.length;
  let out;
  const power = powerRoot(sorted);
  if (sorted.length === 1) out = [nearestTone(sorted[0], chordClasses(chord))];
  else if (power !== null) {
    const fifth = QUALITIES[chord.quality].steps.find((s) => s >= 6 && s <= 8) ?? 7;
    const base = sorted.find((v) => pc(v) === power);
    const root = nearestTone(base, [chord.root]);
    out = sorted.map((v) => (pc(v) === power ? v + root - base : v + root - base + fifth - 7));
  } else out = voiceChord(chord, { voices: sorted.length, from: state.last?.length === Math.min(6, sorted.length) ? state.last : sorted, center });
  if (out.length > 1) state.last = out;
  return new Map(sorted.map((v, i) => [v, out[Math.min(i, out.length - 1)]]));
}

/**
 * Notes of a pattern moved to the chords. `chordOf(step)` gives the chord under a step (null: leave the note).
 * Long notes of basses and chords are struck again when the chord changes under them.
 */
export function refitNotes(notes, chordOf, role, { key, mode, total }) {
  const cut = [];
  for (const n of notes) {
    if (role === 'melody' || role === 'arp') { cut.push({ ...n }); continue; }
    const end = Math.min(total, n.step + n.length);
    let from = n.step;
    for (let s = Math.floor(n.step) + 1; s < end; s++) {
      if (signature(chordOf(s)) === signature(chordOf(s - 1)) || !chordOf(s)) continue;
      cut.push({ ...n, step: from, length: tick(s - from) });
      from = s;
    }
    const tail = { ...n, step: from, length: tick(n.step + n.length - from) };
    if (from !== n.step) delete tail.syl;
    cut.push(tail);
  }
  cut.sort((a, b) => a.step - b.step || a.pitch - b.pitch);
  const out = [];
  const state = { last: null };
  let before = null;
  for (let i = 0; i < cut.length;) {
    let j = i + 1;
    while (j < cut.length && cut[j].step - cut[i].step < 0.25) j++;
    const stack = cut.slice(i, j);
    i = j;
    const chord = chordOf(Math.floor(stack[0].step));
    if (!chord) { out.push(...stack); before = null; continue; }
    if (role === 'chords') {
      const map = fitStack([...new Set(stack.map((n) => n.pitch))], chord, state);
      out.push(...stack.map((n) => ({ ...n, pitch: map.get(n.pitch) })));
      continue;
    }
    for (const n of stack) {
      let pitch;
      if (role === 'bass') pitch = nearestTone(n.pitch, [bassClass(chord)]);
      else {
        const strong = role === 'arp' || n.step % 4 === 0 || n.length >= 3;
        const classes = strong ? chordClasses(chord) : melodyClasses(chord, key, mode);
        pitch = nearestTone(n.pitch, classes);
        // A run keeps moving: two different notes should not land on the same one.
        if (before && before.to === pitch && before.from !== n.pitch && n.step - before.step <= 4) {
          const dir = Math.sign(n.pitch - before.from);
          const next = nearestTone(pitch + dir, classes.filter((c) => c !== pc(pitch)), dir);
          if (Math.sign(next - pitch) === dir && Math.abs(next - n.pitch) <= 5) pitch = next;
        }
        before = { from: n.pitch, to: pitch, step: n.step };
      }
      out.push({ ...n, pitch });
    }
  }
  const seen = new Set();
  return out.map((n) => ({ ...n, pitch: Math.max(12, Math.min(108, n.pitch)) })).filter((n) => {
    const id = `${n.step}|${n.pitch}`;
    return !seen.has(id) && seen.add(id);
  });
}

// ---------- patterns ----------

const LABEL = / · acordes( \d+)?$/;
const baseLabel = (p, id) => (p.patterns[id].label || id).replace(LABEL, '').slice(0, 11);

/** A pattern for a track's own version: one made before for another track if it still has room, else a new one. */
function roomFor(p, trackId, { bars, label, starts }) {
  const used = (id) => p.clips.some((c) => c.pattern === id && c.track === trackId) || hasContent(p.patterns[id], trackId) || p.patterns[id].automation.some((l) => l.target.startsWith(`${trackId}.`));
  const name = `${label} · acordes`;
  const mates = Object.keys(p.patterns).filter((id) => LABEL.test(p.patterns[id].label) && p.patterns[id].label.startsWith(name) && p.patterns[id].bars === bars && !used(id));
  // Better with the pattern that other tracks already play at the same place.
  const same = mates.find((id) => p.clips.some((c) => c.pattern === id && starts.includes(c.start)));
  if (same ?? mates[0]) return same ?? mates[0];
  const n = Object.values(p.patterns).filter((x) => x.label.startsWith(name)).length;
  const was = p.currentPattern;
  const id = addPattern(p, { label: `${name}${n ? ` ${n + 1}` : ''}`.slice(0, 24), bars });
  p.currentPattern = was;
  return id;
}

/** Contiguous pieces of a clip in which the pattern plays without wrapping around. */
function loopsOf(p, c) {
  const total = patternSteps(p.patterns[c.pattern]);
  const out = [];
  for (let at = c.start, local = c.offset % total; at < clipEnd(c);) {
    const length = Math.min(total - local, clipEnd(c) - at);
    out.push({ clip: c, start: at, length, local });
    at += length;
    local = 0;
  }
  return out;
}

/**
 * Refit every clip of a track to the chord lane (mutates `p`).
 * @returns {{ error?: 'chords'|'notes'|'patterns', role?: string, moved?: number, added?: number }}
 */
function refitTrack(p, trackId, role) {
  const clips = p.clips.filter((c) => c.track === trackId && c.pattern && !c.takes).sort((a, b) => a.start - b.start);
  const pieces = clips.flatMap((c) => loopsOf(p, c));
  if (!pieces.some((x) => p.patterns[x.clip.pattern].notes[trackId]?.length)) return { error: 'notes' };
  if (!pieces.some((x) => p.chords.some((c) => c.start < x.start + x.length && chordEnd(c) > x.start))) return { error: 'chords' };

  // Pieces that hear the same chords at the same steps of the same pattern share one version of it.
  const versions = [];
  for (const piece of pieces) {
    const id = piece.clip.pattern;
    const under = Array.from({ length: piece.length }, (_, i) => chordAt(p.chords, piece.start + i));
    let v = versions.find((x) => x.source === id && under.every((c, i) => !x.known[piece.local + i] || signature(x.map[piece.local + i]) === signature(c)));
    if (!v) versions.push(v = { source: id, map: new Array(patternSteps(p.patterns[id])).fill(null), known: [], starts: [] });
    under.forEach((c, i) => { v.map[piece.local + i] = c; v.known[piece.local + i] = true; });
    v.starts.push(piece.start);
    piece.version = v;
  }

  let moved = 0;
  let added = 0;
  const originals = structuredClone(p.patterns);
  for (const source of new Set(versions.map((v) => v.source))) {
    const mine = versions.filter((v) => v.source === source);
    const before = originals[source].notes[trackId] ?? [];
    for (const v of mine) {
      v.notes = refitNotes(before, (s) => v.map[s] ?? null, role, { key: p.key, mode: p.mode, total: v.map.length });
      v.text = JSON.stringify(v.notes);
      moved += v.notes.filter((n) => !before.some((o) => o.step === n.step && o.pitch === n.pitch)).length;
    }
    const groups = [...Map.groupBy(mine, (v) => v.text)];
    // The original keeps a version that did not change; if all did, the most played one stays in its place.
    const home = groups.find(([text]) => text === JSON.stringify([...before].sort((a, b) => a.step - b.step || a.pitch - b.pitch))) ?? groups.reduce((a, b) => (b[1].flatMap((v) => v.starts).length > a[1].flatMap((v) => v.starts).length ? b : a));
    for (const group of groups) {
      const [, list] = group;
      let id = source;
      if (group !== home) {
        const free = freePatternId(p);
        id = roomFor(p, trackId, { bars: originals[source].bars, label: baseLabel(p, source), starts: list.flatMap((v) => v.starts) });
        if (!id) return { error: 'patterns' };
        if (id === free) added++;
        p.patterns[id].automation.push(...structuredClone(originals[source].automation.filter((l) => l.target.startsWith(`${trackId}.`))));
      }
      if (list[0].notes.length) p.patterns[id].notes[trackId] = structuredClone(list[0].notes);
      for (const v of list) v.id = id;
    }
  }

  for (const c of clips) {
    const runs = [];
    for (const x of pieces.filter((q) => q.clip === c)) {
      const last = runs.at(-1);
      if (last?.id === x.version.id) last.length += x.length;
      else runs.push({ id: x.version.id, start: x.start, length: x.length, local: x.local });
    }
    runs.forEach((r, i) => {
      const next = { ...c, id: i ? uid('c') : c.id, start: r.start, length: r.length, pattern: r.id, offset: r.local };
      if (i) p.clips.push(next);
      else Object.assign(c, next);
    });
  }
  return { role, moved, added };
}

/** All or nothing: work on a copy and hand over patterns and clips only if everything fitted. */
function attempt(p, work) {
  const q = cloneProject(p);
  const result = work(q);
  return result.error ? result : { ...result, apply(target) { target.patterns = q.patterns; target.clips = q.clips; } };
}

/** «Seguir los acordes»: `result.apply(project)` makes the change; `result.error` says why there is none. */
export const followChords = (p, trackId, role = roleOf(trackOf(p, trackId))) => attempt(p, (q) => refitTrack(q, trackId, role));

// ---------- writing the chords ----------

const CENTER = { bass: 40, guitar: 52, acoustic: 55, strings: 62, pad: 60 };

/** Notes of one stretch of the lane, with positions relative to its start. */
export function writeNotes(chords, start, length, style, center) {
  const out = [];
  let last = null;
  for (const c of chords) {
    const from = Math.max(start, c.start) - start;
    const to = Math.min(start + length, chordEnd(c)) - start;
    if (to <= from) continue;
    if (style === 'bass') {
      out.push({ step: from, pitch: nearestTone(Math.round(center), [bassClass(c)]), length: to - from, velocity: 0.85 });
      continue;
    }
    const steps = QUALITIES[c.quality].steps.length;
    last = voiceChord(c, { voices: Math.max(3, steps + (c.bass !== null && !chordClasses({ ...c, bass: null }).includes(c.bass) ? 1 : 0)), from: last, center });
    if (style === 'arp') {
      const way = [...last, ...last.slice(1, -1).reverse()];
      for (let s = from, i = 0; s < to; s += 2, i++) out.push({ step: s, pitch: way[i % way.length], length: Math.min(2, to - s), velocity: i % 4 ? 0.68 : 0.82 });
    } else for (const pitch of last) out.push({ step: from, pitch, length: to - from, velocity: 0.72 });
  }
  return out;
}
export const styleFor = (track) => ({ bass: 'bass', arp: 'arp' })[track.kind] ?? 'chords';

function writeTrack(p, trackId, style) {
  if (!p.chords.length) return { error: 'chords' };
  const track = trackOf(p, trackId);
  const center = style === 'bass' ? 40 : CENTER[track.kind] ?? 60;
  const first = Math.floor(p.chords[0].start / STEPS_PER_BAR) * STEPS_PER_BAR;
  const end = Math.max(...p.chords.map(chordEnd));
  // The window that repeats best needs the fewest patterns.
  let plan = null;
  for (const size of [64, 128, 32]) {
    const windows = [];
    for (let at = first; at < end; at += size) {
      const inside = p.chords.filter((c) => c.start < at + size && chordEnd(c) > at);
      if (!inside.length) continue;
      const stop = Math.min(at + size, Math.max(...inside.map(chordEnd)));
      const notes = writeNotes(inside, at, stop - at, style, center);
      windows.push({ start: at, length: stop - at, notes });
    }
    // A short last window plays the beginning of a longer one when they say the same.
    windows.sort((a, b) => b.length - a.length);
    const kinds = [];
    for (const w of windows) {
      const head = JSON.stringify(w.notes);
      w.kind = kinds.find((k) => JSON.stringify(k.notes.filter((n) => n.step < w.length).map((n) => ({ ...n, length: Math.min(n.length, w.length - n.step) }))) === head);
      if (!w.kind) kinds.push(w.kind = { notes: w.notes, starts: [] });
      w.kind.starts.push(w.start);
    }
    if (!plan || kinds.length < plan.kinds.length) plan = { size, windows, kinds };
  }
  let added = 0;
  for (const k of plan.kinds) {
    const free = freePatternId(p);
    k.id = roomFor(p, trackId, { bars: plan.size / STEPS_PER_BAR, label: 'Canción', starts: k.starts });
    if (!k.id) return { error: 'patterns' };
    if (k.id === free) added++;
    p.patterns[k.id].notes[trackId] = k.notes;
  }
  const replaced = p.clips.filter((c) => c.track === trackId && plan.windows.some((w) => c.start < w.start + w.length && clipEnd(c) > w.start)).length;
  for (const w of plan.windows.sort((a, b) => a.start - b.start)) {
    carve(p, trackId, w.start, w.length);
    p.clips.push({ id: uid('c'), track: trackId, start: w.start, length: w.length, mute: false, pattern: w.kind.id, offset: 0 });
  }
  return { style, added, replaced, clips: plan.windows.length };
}

/** «Escribir los acordes» into an instrument track, as chords, bass or arpeggio. */
export const writeChords = (p, trackId, style = styleFor(trackOf(p, trackId))) => attempt(p, (q) => writeTrack(q, trackId, style));

/** The instrument that lets a chord be heard: the chosen track if it plays chords, else the first that does. */
export function listeningTrack(p, preferred) {
  const synths = p.tracks.filter((t) => t.type === 'synth' && t.kind !== 'voice');
  const chosen = synths.find((t) => t.id === preferred);
  return (chosen && roleOf(chosen) !== 'bass' ? chosen : null) ?? synths.find((t) => roleOf(t) === 'chords') ?? synths[0] ?? null;
}
