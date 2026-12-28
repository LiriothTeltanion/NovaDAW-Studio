// From the engine to the arrangement: separated tracks with their name, colour and, where the ear is sure, their notes.
import { addPattern, freePatternId, placeClip, placeTake } from '../arrange.js';
import { editNotes, editSteps, makeTrack, MAX_BARS, MAX_TRACKS, patternSteps, STEPS_PER_BAR } from '../project.js';
import { uid } from '../util.js';
import { TRUST } from './stem-notes.js';

export const STEM_LOOKS = {
  vocals: { name: 'Voz', kind: 'mic', color: '#7dffa8', notes: { name: 'Melodía de la voz', kind: 'lead' } },
  drums: { name: 'Batería', kind: 'audio', color: '#ff5d7a' },
  bass: { name: 'Bajo', kind: 'audio', color: '#7b8cff', notes: { name: 'Bajo en notas', kind: 'bass' } },
  other: { name: 'Armonía y resto', kind: 'audio', color: '#48e5c2' },
};
const DRUMS = { kick: ['Bombo en notas', '#ff7b8f'], snare: ['Caja en notas', '#ffa36b'], hat: ['Platos en notas', '#ffd36b'] };

/** Which stems came with notes that can be trusted. */
export const trusted = (s) => (s.sure ?? 0) >= TRUST && ((s.notes?.length ?? 0) > 3 || (s.hits?.length ?? 0) > 7);

/** Cut a long line into patterns that fit: [{ start, bars, items }], only where there is something. */
export function slices(items, size = MAX_BARS) {
  const step = size * STEPS_PER_BAR;
  const out = new Map();
  for (const n of items) {
    const at = Math.floor(n.step / step);
    if (!out.has(at)) out.set(at, { start: at * step, bars: size, items: [] });
    const rest = step - (n.step - at * step);
    out.get(at).items.push({ ...n, step: n.step - at * step, ...(n.length && { length: Math.min(n.length, rest) }) });
  }
  return [...out.values()].sort((a, b) => a.start - b.start);
}

/**
 * @param {object} p project, inside a commit
 * @param {{ stem: string, take: object, info?: object }[]} parts take: stored audio
 * @param {{ start: number, shift?: number, notes?: boolean }} o start in steps; shift: see beatShift
 * @returns {{ tracks: string[], notes: string[] }}
 */
export function placeStems(p, parts, { start, notes = true, label = '', shift = 0 }) {
  const out = { tracks: [], notes: [] };
  const shared = new Map(); // patterns used by every note track of these stems, by start
  const patternAt = (at, bars) => {
    if (shared.has(at)) return shared.get(at);
    const id = freePatternId(p);
    if (!id) return null;
    addPattern(p, { bars, label: label || 'Pistas' });
    shared.set(at, id);
    return id;
  };
  const keep = p.currentPattern;
  for (const { stem, take, info } of parts) {
    const look = STEM_LOOKS[stem];
    if (p.tracks.length >= MAX_TRACKS) break;
    const t = makeTrack({ kind: look.kind, name: look.name });
    t.color = look.color;
    p.tracks.push(t);
    onTheBeat(placeTake(p, t.id, take, start, take.seconds), shift);
    out.tracks.push(t.id);
    if (!notes || !info || !trusted(info)) continue;
    const lines = info.notes?.length ? [{ look: look.notes, color: look.color, items: info.notes }] : Object.entries(DRUMS).map(([kind, [name, color]]) => ({ look: { name, kind }, color, items: info.hits.filter((h) => h.kind === kind) })).filter((l) => l.items.length > 3);
    for (const l of lines) {
      if (p.tracks.length >= MAX_TRACKS) break;
      const n = makeTrack({ kind: l.look.kind, name: l.look.name });
      n.color = l.color;
      n.mixer.mute = true; // the recording already sounds: these are there to be read and edited
      let used = 0;
      const clips = [];
      for (const s of slices(l.items)) {
        const id = patternAt(s.start, s.bars);
        if (!id) break;
        const pattern = p.patterns[id];
        const room = patternSteps(pattern);
        if (n.type === 'drum') for (const h of s.items) { if (h.step < room) { editSteps(pattern, n.id)[h.step] = h.velocity; used++; } }
        else for (const x of s.items) if (x.step < room) { editNotes(pattern, n.id).push({ id: uid('n'), pitch: x.pitch, step: x.step, length: Math.max(1, Math.min(x.length, room - x.step)), velocity: x.velocity }); used++; }
        clips.push({ pattern: id, start: start + s.start, length: room });
      }
      if (!used) continue;
      p.tracks.push(n);
      for (const c of clips) placeClip(p, { track: n.id, offset: 0, ...c });
      out.notes.push(n.id);
    }
  }
  p.currentPattern = keep;
  return out;
}

/** Seconds the audio has to move so that its beats fall on the grid: less than half a beat, forwards or back. */
export function beatShift({ firstBeat = 0, steady = 0 } = {}, bpm) {
  const beat = 60 / bpm;
  if (steady < 0.25) return 0; // no clear pulse: leave it alone
  return firstBeat <= beat / 2 ? firstBeat : firstBeat - beat;
}
/** Move a placed region by that much: cut the start, or let it begin a moment later. */
export function onTheBeat(clip, shift) {
  if (shift > 0.004) clip.trimMs = Math.round(shift * 1000);
  if (shift < -0.004) clip.nudgeMs = Math.min(300, Math.round(-shift * 1000));
  return clip;
}

/** Step where a take has to start so that its first beat falls on the bar: audio cannot start before the song does. */
export const barAt = (step) => Math.floor(step / STEPS_PER_BAR) * STEPS_PER_BAR;
