// Pour a generated style into the pattern being edited: only the parts asked for, in the song's own key and tempo.
import { KINDS } from './tracks.js';
import { drumTracks, editNotes, editSteps, emptyPattern, makeTrack, patternSteps, STEPS_PER_BAR, synthTracks } from './project.js';
import { dropDetail } from './stepdetail.js';
import { buildStyle } from './styles.js';

export const PARTS = [
  { id: 'drums', name: 'Batería', icon: 'snare' }, { id: 'bass', name: 'Bajo', icon: 'bass' }, { id: 'chords', name: 'Acordes', icon: 'keys' }, { id: 'melody', name: 'Melodía', icon: 'lead' },
];
export const MOMENTS = [['Verso', 'Verso'], ['Coro', 'Coro'], ['Puente', 'Puente'], ['Intro', 'Intro']];

const CHORDS = ['pad', 'keys', 'guitar', 'acoustic', 'strings'];
const MELODY = ['lead', 'arp', 'bells', 'voice'];
/** Kinds that can stand in for one another when the song has no exact match. */
const FAMILY = [CHORDS, MELODY, ['snare', 'clap', 'rim'], ['hat', 'perc'], ['openhat', 'ride', 'crash'], ['tom', 'cowbell', 'perc']];

/** Which part of the band a source track belongs to. A sung line only counts as melody when nothing else plays one. */
function partOf(track, p) {
  if (track.type === 'drum') return 'drums';
  if (track.kind === 'bass') return 'bass';
  if (CHORDS.includes(track.kind)) return 'chords';
  if (track.kind === 'voice' && p.tracks.some((t) => ['lead', 'bells'].includes(t.kind))) return null;
  return MELODY.includes(track.kind) ? 'melody' : null;
}

function target(p, source, used, { create }) {
  const pool = (source.type === 'drum' ? drumTracks(p) : synthTracks(p)).filter((t) => !used.has(t.id) && (source.kind === 'voice' || t.kind !== 'voice'));
  const near = FAMILY.find((f) => f.includes(source.kind)) ?? [];
  let t = pool.find((x) => x.kind === source.kind) ?? (create ? null : pool.find((x) => near.includes(x.kind)));
  if (!t && create && p.tracks.length < 48) {
    t = makeTrack({ kind: source.kind, name: source.name ?? KINDS[source.kind].name, preset: source.preset, mixer: source.mixer, fx: source.fx, drumParams: source.drumParams, synth: source.synth });
    // New instruments join their own family, before the audio tracks.
    const last = p.tracks.findLastIndex((x) => x.type === t.type);
    p.tracks.splice(last + 1, 0, t);
  }
  if (t) used.add(t.id);
  return t;
}

/**
 * Write the style's rhythm, bass, chords or melody over the current pattern of `p` (mutates it).
 * @returns {{ tracks: string[], bars: number }} names of the tracks that changed
 */
export function pourStyle(p, { style, seed = 1, parts = PARTS.map((x) => x.id), moment = 'Verso', create = true, patternId = p.currentPattern }) {
  const src = buildStyle(style, { key: p.key, mode: p.mode, bpm: p.bpm, seed });
  const list = Object.values(src.patterns);
  const from = list.find((x) => x.label === moment) ?? list.find((x) => x.label.startsWith(moment)) ?? list[0];
  const pattern = p.patterns[patternId] ??= emptyPattern(4);
  const total = patternSteps(pattern);
  const loop = from.bars * STEPS_PER_BAR;
  const used = new Set();
  const changed = [];
  for (const id of parts) {
    // Clear the part first, so that a second try replaces the first one instead of piling up.
    for (const t of p.tracks) if (partOf(t, p) === id && t.kind !== 'voice') { delete pattern.drums[t.id]; delete pattern.rolls[t.id]; delete pattern.notes[t.id]; dropDetail(pattern, t.id); }
    for (const s of src.tracks) {
      if (partOf(s, src) !== id) continue;
      const steps = from.drums[s.id];
      const notes = from.notes[s.id];
      if (!steps?.some(Boolean) && !notes?.length) continue;
      const t = target(p, s, used, { create });
      if (!t) continue;
      if (steps) {
        const out = editSteps(pattern, t.id).fill(0);
        for (let i = 0; i < total; i++) out[i] = steps[i % loop];
        const rolls = {};
        for (const [k, v] of Object.entries(from.rolls[s.id] ?? {})) for (let i = Number(k); i < total; i += loop) rolls[i] = v;
        if (Object.keys(rolls).length) pattern.rolls[t.id] = rolls;
        else delete pattern.rolls[t.id];
        dropDetail(pattern, t.id);
        for (const [k, v] of Object.entries(from.detail?.[s.id] ?? {})) for (let i = Number(k); i < total; i += loop) ((pattern.detail ??= {})[t.id] ??= {})[i] = { ...v };
      } else {
        const out = editNotes(pattern, t.id);
        out.length = 0;
        for (let at = 0; at < total; at += loop) for (const n of notes) if (at + n.step < total) out.push({ ...n, step: at + n.step, length: Math.min(n.length, total - at - n.step) });
      }
      changed.push(t.name);
    }
  }
  return { tracks: changed, bars: pattern.bars };
}
