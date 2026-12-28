// Something to hear for every card of the atlas, and how each card enters an open song. Everything is written here, nothing is a recording.
import { iconFor } from './icons.js';
import { compose } from '../composer.js';
import { reachOf } from '../composer/write.js';
import { setTrackPreset } from '../genres.js';
import { addToSong, drumTrack } from '../humsong/build.js';
import { createEmptyProject, emptyPattern, makeTrack, MAX_STEPS, normalizeProject, STEPS_PER_BAR } from '../project.js';
import { MODES } from '../theory.js';
import { seatScale, tuningFor } from '../tuning.js';
import { clamp, uid } from '../util.js';
import { instrumentById } from './instruments.js';
import { PLACES } from './places.js';
import { KITS, RHYTHMS, seatRhythm } from './rhythms.js';
import { STYLES } from './styles.js';

const seconds = (steps, bpm) => (steps * 15) / bpm;
const regionOf = (x) => PLACES[x.place][3];
/** The card of the same place, or of the same corner of the world. */
const near = (list, x) => list.find((s) => s.place === x.place) ?? list.find((s) => regionOf(s) === regionOf(x));

/** The stretch of a composed song worth hearing first: where it is fullest. */
export function bestPart(song, longest = 18) {
  const { sections, bpm } = song.project;
  const parts = song.story.parts;
  const top = parts.reduce((best, x, i) => (x.power > parts[best].power ? i : best), 0);
  const s = sections[top] ?? sections[0];
  const bar = song.plan.bar;
  const bars = Math.max(2, Math.min(s.length / bar, Math.floor(longest / seconds(bar, bpm))));
  return { start: s.start, end: s.start + bars * bar };
}

const styleExample = (style) => { const song = compose({ style: style.id, seed: 3 }); return { project: song.project, range: bestPart(song) }; };

const isDrum = (inst) => inst.sound.startsWith('d:');
const piecesOf = (inst) => inst.sound.slice(2).split(',');

function instrumentExample(inst) {
  if (isDrum(inst) || !inst.hi) {
    const style = STYLES.find((s) => s.rhythms.length && s.place === inst.place);
    const rhythm = RHYTHMS.find((r) => r.place === inst.place && (r.lanes.low || r.lanes.D)) ?? RHYTHMS.find((r) => r.id === style?.rhythms[0]) ?? near(RHYTHMS, inst) ?? RHYTHMS[2];
    return isDrum(inst) ? rhythmExample(rhythm, piecesOf(inst)) : speakingDrum(inst, rhythm);
  }
  const plays = (s) => s.lead.includes(inst.id) || s.comp.includes(inst.id) || s.bass.includes(inst.id);
  const style = STYLES.find((s) => s.lead.includes(inst.id)) ?? STYLES.find(plays) ?? near(STYLES, inst) ?? STYLES[0];
  const song = compose({ style: style.id, instruments: [inst.id], seed: 4 });
  const role = ['lead', 'second', 'comp', 'bass'].find((r) => song.plan[r]?.id === inst.id && song.story.roles[r]);
  // The rest of the band stays at the back, so the ear knows whom to follow.
  for (const t of song.project.tracks) t.mixer.volume *= t.id === song.story.roles[role] ? 1 : 0.4;
  return { project: song.project, range: bestPart(song, 14) };
}

const HEIGHT = { low: 45, D: 45, high: 52, T: 52, k: 57, bell: 57, shaker: 57, ride: 57 };
/** A sound without a scale of its own: it says the rhythm with two or three heights. */
function speakingDrum(inst, rhythm) {
  const { project: p, length } = rhythmSong(rhythm);
  const t = makeTrack({ kind: 'keys', name: inst.name.slice(0, 40) });
  setTrackPreset(t, inst.sound);
  t.name = inst.name.slice(0, 40);
  const lane = new Map(p.tracks.map((x, i) => [x.id, Object.keys(rhythm.lanes)[i]]));
  const notes = new Map();
  for (const [id, row] of Object.entries(p.patterns.A.drums)) if (['low', 'D', 'high', 'T'].includes(lane.get(id))) row.forEach((v, step) => { if (v) notes.set(step, { step, pitch: HEIGHT[lane.get(id)], length: 2, velocity: v }); });
  Object.assign(p, { tracks: [t], clips: [{ id: uid('c'), track: t.id, pattern: 'A', start: 0, length }] });
  Object.assign(p.patterns.A, { drums: {}, notes: { [t.id]: [...notes.values()].sort((a, b) => a.step - b.step) } });
  return { project: normalizeProject(p), range: { start: 0, end: length } };
}

/** A sound that suits the family of a scale. */
const VOICE_OF = { maqam: 'qanun', makam: 'qanun', dastgah: 'santur', raga: 'sitar', gamelan: 'saron', sudeste: 'ranat', japonesa: 'koto', china: 'guzheng', coreana: 'gayageum', africana: 'kalimba', etiope: 'krar', flamenco: 'flamenca', judia: 'clarinete', romani: 'violin', afroamericana: 'electrica' };

function scaleExample(scale) {
  const inst = instrumentById(VOICE_OF[scale.family]) ?? instrumentById('piano');
  const [lo, hi] = reachOf(inst);
  const key = 2;
  const p = createEmptyProject();
  const { steps } = seatScale(scale.cents);
  const total = steps.length;
  const tune = tuningFor(scale, key);
  let tonic = clamp(62, lo, Math.max(lo, hi - 12));
  tonic += (((key - tonic) % 12) + 12) % 12;
  if (tonic + 12 > hi) tonic -= 12;
  const pitchOf = (d) => { const o = Math.floor(d / total); const i = ((d % total) + total) % total; return tonic + 12 * o + steps[i]; };
  const t = makeTrack({ kind: 'keys', name: scale.name.slice(0, 40) });
  setTrackPreset(t, inst.sound);
  t.name = scale.name.slice(0, 40);
  if (tune) t.tuning = tune;
  const low = makeTrack({ kind: 'pad', name: 'Nota de reposo' });
  setTrackPreset(low, 'padWarm');
  low.name = 'Nota de reposo';
  low.mixer.volume *= 0.45;
  // Up, down, and a small turn that rests where it began.
  const line = [...Array.from({ length: total + 1 }, (_, i) => i), ...Array.from({ length: total }, (_, i) => total - 1 - i)];
  const notes = line.slice(0, 48).map((d, i) => ({ step: i * 2, pitch: pitchOf(d), length: 2, velocity: i === 0 || d === 0 || d === total ? 0.86 : 0.66 }));
  let at = notes.length * 2;
  for (const [d, len] of [[2, 3], [1, 1], [0, 4], [2, 2], [4 % total, 2], [3 % total, 2], [1, 2], [0, 8]]) { notes.push({ step: at, pitch: pitchOf(d), length: len, velocity: 0.74 }); at += len; }
  const bars = Math.min(8, Math.ceil(at / STEPS_PER_BAR));
  const pattern = emptyPattern(bars, 'Escala');
  pattern.notes = { [t.id]: notes.filter((x) => x.step < bars * STEPS_PER_BAR), [low.id]: [{ step: 0, pitch: 50, length: bars * STEPS_PER_BAR, velocity: 0.5 }] };
  Object.assign(p, { name: scale.name, bpm: 96, key, mode: scale.mode, playMode: 'song', tracks: [t, low], patterns: { A: pattern }, chords: [], clips: [t, low].map((x) => ({ id: uid('c'), track: x.id, pattern: 'A', start: 0, length: bars * STEPS_PER_BAR })), sections: [{ id: uid('s'), start: 0, length: bars * STEPS_PER_BAR, label: 'Escala' }] });
  return { project: normalizeProject(p), range: { start: 0, end: bars * STEPS_PER_BAR } };
}

const LANE_VOLUME = { low: 1, D: 1, high: 0.86, T: 0.86, k: 0.6, bell: 0.62, shaker: 0.4, ride: 0.5 };

/** A rhythm alone, played by its drums, in a pattern of whole cycles. */
export function rhythmSong(rhythm, { pieces = null, cycles = 0 } = {}) {
  const felt = Math.round((rhythm.bpm[0] + rhythm.bpm[1]) / 2);
  const seat = seatRhythm(rhythm, felt);
  const cycle = rhythm.pulses * seat.grain;
  const fit = Math.max(1, Math.floor(MAX_STEPS / cycle));
  const wanted = cycles || Math.max(2, Math.round(7 / seconds(cycle, seat.bpm)));
  const inside = Math.min(fit, wanted);
  const kit = { ...KITS[rhythm.kit] };
  if (pieces) for (const [i, lane] of [['low', 'D'], ['high', 'T'], ['bell', 'k']].entries()) for (const l of lane) kit[l] = pieces[i] ?? pieces[i % pieces.length];
  const p = createEmptyProject();
  const pattern = emptyPattern(Math.ceil((inside * cycle) / STEPS_PER_BAR), rhythm.name.slice(0, 24));
  const lanes = Object.entries(rhythm.lanes).filter(([lane]) => !pieces || pieces.length > 1 || ['low', 'high', 'D', 'T'].includes(lane));
  const tracks = [];
  const drums = {};
  for (const [lane, hits] of lanes) {
    const track = drumTrack(kit[lane], { kit: rhythm.kit === 'bateria' && !pieces ? 'bateria-estudio' : 'percusion-latina', model: 'acoustic' }, LANE_VOLUME[lane] ?? 0.7);
    const row = new Array(pattern.bars * STEPS_PER_BAR).fill(0);
    for (let c = 0; c < inside; c++) hits.forEach((v, i) => { if (v) row[c * cycle + i * seat.grain] = clamp(v * (c % 2 && i ? 0.94 : 1), 0, 1); });
    tracks.push(track);
    drums[track.id] = row;
  }
  pattern.drums = drums;
  const length = inside * cycle;
  Object.assign(p, { name: rhythm.name, bpm: clamp(Math.round(seat.bpm), 40, 220), swing: seat.grain === 1 && rhythm.beat === 4 ? rhythm.swing / 100 : 0, playMode: 'song', tracks, patterns: { A: pattern }, chords: [], sections: [{ id: uid('s'), start: 0, length, label: rhythm.name.slice(0, 24) }], clips: tracks.map((t) => ({ id: uid('c'), track: t.id, pattern: 'A', start: 0, length })) });
  return { project: normalizeProject(p), length, cycle, inside, bpm: p.bpm };
}
function rhythmExample(rhythm, pieces = null) { const s = rhythmSong(rhythm, { pieces }); return { project: s.project, range: { start: 0, end: s.length }, cycle: s.cycle }; }

const methodExample = (method) => { const song = compose({ method: method.id, seed: 5, ...(method.family === 'armonia' ? { style: 'pop' } : {}) }); return { project: song.project, range: bestPart(song) }; };

/**
 * Something to hear for a card.
 * @returns {{ project: object, range: { start: number, end: number }, cycle?: number } | null} null when a card is only to read
 */
export function exampleOf(kind, item) {
  if (kind === 'style') return styleExample(item);
  if (kind === 'instrument') return instrumentExample(item);
  if (kind === 'scale') return scaleExample(item);
  if (kind === 'rhythm') return rhythmExample(item);
  if (kind === 'method') return item.hook ? methodExample(item) : null;
  return null;
}

// ---------- into the open song ----------

/** New track with an instrument of the atlas. Returns the id to select. */
export function useInstrument(p, inst) {
  if (isDrum(inst)) {
    const added = piecesOf(inst).map((piece) => { const t = drumTrack(piece, { kit: 'percusion-latina', model: 'acoustic' }, 0.9); t.name = `${inst.name} · ${t.name}`.slice(0, 40); return t; });
    p.tracks.push(...added);
    return added[0].id;
  }
  const t = makeTrack({ kind: inst.hi && inst.hi < 60 ? 'bass' : inst.id === 'voz' ? 'lead' : 'keys', name: inst.name.slice(0, 40) });
  setTrackPreset(t, inst.sound);
  t.name = `${inst.name}${inst.match === '=' ? '' : ' (aprox.)'}`.slice(0, 40);
  t.icon = iconFor(inst) ?? t.icon;
  p.tracks.push(t);
  return t.id;
}

/** The scale of the song and, when it has its own tuning, the tuning of the tracks. */
export function useScale(p, scale, trackId = null) {
  p.mode = MODES[scale.mode] ? scale.mode : p.mode;
  const tune = scale.micro ? tuningFor(scale, p.key) : null;
  const tracks = p.tracks.filter((t) => t.type === 'synth' && t.synth.engine !== 'vst' && (!trackId || t.id === trackId));
  for (const t of tracks) if (tune) t.tuning = tune; else delete t.tuning;
  return { tuned: Boolean(tune), tracks: tracks.length };
}

/** The drums of a rhythm from a place of the song on, for about `length` steps. */
export function useRhythm(p, rhythm, at = 0, length = 4 * STEPS_PER_BAR) {
  const song = rhythmSong(rhythm);
  const turns = Math.max(1, Math.round(length / song.length));
  const project = song.project;
  project.clips = Array.from({ length: turns }, (_, k) => project.clips.map((c) => ({ ...c, id: uid('c'), start: k * song.length }))).flat();
  const kept = [...p.sections]; // a rhythm brings no section of its own
  const added = addToSong(p, project, { at });
  p.sections = kept;
  return { ...added, length: turns * song.length, bpm: song.bpm, cycle: song.cycle };
}

export const canUse = (kind, item) => kind !== 'method' || Boolean(item.hook);
