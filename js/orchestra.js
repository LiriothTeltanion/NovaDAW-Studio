// Orchestrator: reads the chords that a pattern already has and writes parts for recorded orchestra instruments
// around them. It never touches the tracks of the song: its own tracks have ids that start with «orq-».
import { setTrackPreset } from './genres.js';
import { libraryEntry } from './library/bank.js';
import { editNotes, editSteps, makeTrack, MAX_TRACKS, patternSteps, STEPS_PER_BAR } from './project.js';
import { chordClasses, degreeChord, nearestTone, voiceChord } from './chords.js';
import { inScale, snapToScale } from './theory.js';
import { rngFrom } from './rand.js';
import { uid } from './util.js';

const pc = (n) => ((n % 12) + 12) % 12;
const PREFIX = 'orq-';
export const isOrchestra = (track) => track.id.startsWith(PREFIX);

/** Seats: name, kind, instrument, articulation, pan, reverb, volume and extra settings. */
const SEATS = {
  vln1: ['Violines I', 'strings', 'violines', 'largo', -0.45, 0.32, 0.42, { double: 0.8, attack: 0.05, release: 0.6 }],
  vln2: ['Violines II', 'strings', 'violines', 'corto', -0.25, 0.28, 0.24, { double: 0.4 }],
  vla: ['Violas', 'strings', 'violas', 'largo', 0.15, 0.32, 0.3, { double: 0.5, release: 0.5 }],
  vc: ['Chelos', 'strings', 'chelos', 'largo', 0.35, 0.3, 0.34, { double: 0.5, release: 0.4 }],
  cb: ['Contrabajos', 'bass', 'contrabajo', 'largo', 0.45, 0.25, 0.3, {}],
  pizz: ['Pizzicato', 'strings', 'violas', 'pizz', 0.1, 0.25, 0.34, { double: 0.3, air: 3 }],
  trem: ['Trémolo', 'strings', 'violines', 'tremolo', -0.3, 0.4, 0.26, { double: 0.6, attack: 0.25, cutoff: 5200, release: 0.9 }],
  hn: ['Trompas', 'lead', 'trompa', 'largo', -0.15, 0.4, 0.28, { double: 0.8, attack: 0.03 }],
  tpt: ['Trompetas', 'lead', 'trompeta', 'largo', 0.2, 0.34, 0.2, { double: 0.5 }],
  tbn: ['Trombones', 'lead', 'trombon', 'largo', 0.3, 0.34, 0.18, { double: 0.5 }],
  fl: ['Flauta', 'lead', 'flauta', 'expresivo', -0.1, 0.36, 0.26, {}],
  ob: ['Oboe', 'lead', 'oboe', 'expresivo', 0.1, 0.34, 0.24, {}],
  bsn: ['Fagot', 'lead', 'fagot', 'corto', 0.2, 0.3, 0.3, {}],
  harp: ['Arpa', 'keys', 'arpa', 'normal', -0.55, 0.36, 0.26, {}],
  glock: ['Glockenspiel', 'bells', 'glockenspiel', 'normal', 0.4, 0.34, 0.18, {}],
  vibes: ['Vibráfono con arco', 'bells', 'vibrafono', 'arco', 0.3, 0.45, 0.3, {}],
  timp: ['Timbales', 'lead', 'timbales', 'golpe', 0.05, 0.34, 0.34, {}],
  drum: ['Tambores', 'tom', 'bateria-marcha', 'tom-suelo', 0, 0.34, 0.45, { sala: 1.3, tune: -4 }],
};

// Rhythms, one character per 16th: X accent, x normal, o soft, - keeps the note ringing.
const LONG = 'x---------------';
const HALVES = 'x-------x-------';
/**
 * Styles: [seat, energy it needs (0–1), rhythm(s), what it plays].
 * What: root, fifth, chord, high (top voice), third, run (broken chord), pair (two voices), theme.
 */
export const ORCHESTRA_STYLES = {
  amplia: { name: 'Amplia y emotiva', desc: 'Cuerdas largas, arpa y trompas que abren el coro.', parts: [
    ['vln1', 0.6, [LONG], 'high'], ['vla', 0.3, [LONG], 'pair'], ['vc', 0, [HALVES, LONG], 'root'], ['cb', 0.6, [LONG], 'root'], ['harp', 0, ['x-x-x-x-x-x-x-x-'], 'run'], ['hn', 0.9, ['x-------x---x---'], 'theme'], ['ob', 0.4, ['........x---x---'], 'third'], ['timp', 0.95, ['x.............x.'], 'root']] },
  epica: { name: 'Épica', desc: 'Galope de chelos, trompas con el tema y tambores.', parts: [
    ['vc', 0.3, ['X.xxX.x.X.xxX.x.'], 'root', 'corto'], ['vla', 0.45, ['o.x.o.x.o.x.o.x.'], 'fifth', 'corto'], ['vln2', 0.8, ['XoxoXoxoXoxoXoxo'], 'run'], ['vln1', 0.85, ['X-----x-X---x---'], 'theme'], ['cb', 0.3, [HALVES], 'root'], ['hn', 0.45, ['x-----x-x---x---'], 'theme'], ['tpt', 0.95, ['X-------X-------'], 'chord'], ['tbn', 0.7, [LONG], 'pair'], ['timp', 0.45, ['X.............x.', 'X.......x...x.x.'], 'root'], ['drum', 0.45, ['X..x..x.X..x..x.', 'X..x..x.x.x.xxxx'], 'hit'], ['harp', 0, [LONG], 'chord']] },
  pop: { name: 'Pop con cuerdas', desc: 'Pizzicato en la estrofa y cuerdas que contestan en el coro.', parts: [
    ['pizz', 0.2, ['x...x..x..x.x...'], 'run'], ['vln1', 0.7, ['x---x-x-x-----x-', 'x---x-x-x---x-x-'], 'theme'], ['vla', 0.6, [HALVES], 'pair'], ['vc', 0.6, ['X-.x-..x-.x-X-..'], 'root'], ['glock', 0.85, ['x...x...x...x...'], 'high'], ['fl', 0.4, ['............x-x-'], 'third']] },
  misterio: { name: 'Misterio', desc: 'Trémolos, pizzicato suelto y un fagot que acecha.', parts: [
    ['trem', 0.3, [LONG], 'pair'], ['pizz', 0, ['x.....x...x.....', '....x.....x..x..'], 'run'], ['bsn', 0.4, ['....x-x-x---....'], 'root'], ['vibes', 0, [HALVES], 'high'], ['cb', 0.5, [LONG], 'root'], ['timp', 0.9, ['x..x............'], 'root']] },
};

const ENERGY = [[/intro|outro|final/i, 0.25], [/puente|breakdown|respiro/i, 0.35], [/pre/i, 0.75], [/coro|drop|luz|groove|himno/i, 1], [/verso|rap|estrofa/i, 0.5]];
export const energyOf = (pattern) => ENERGY.find(([re]) => re.test(pattern.label))?.[1] ?? 0.7;

/** The chord of each bar, from the notes that the song's own tracks play there. */
export function patternChords(p, pattern) {
  const bars = Math.ceil(patternSteps(pattern) / STEPS_PER_BAR);
  const out = [];
  for (let bar = 0; bar < bars; bar++) {
    const from = bar * STEPS_PER_BAR;
    const weight = new Array(12).fill(0);
    const low = new Array(12).fill(0);
    let floor = Infinity;
    const heard = [];
    for (const t of p.tracks) {
      if (t.type !== 'synth' || t.kind === 'voice' || isOrchestra(t)) continue;
      for (const n of pattern.notes[t.id] ?? []) {
        const time = Math.min(n.step + n.length, from + STEPS_PER_BAR) - Math.max(n.step, from);
        if (time <= 0) continue;
        const pitch = n.pitch + 12 * (t.synth.octave ?? 0);
        weight[pc(pitch)] += time * n.velocity * (t.kind === 'lead' ? 0.4 : 1);
        if (t.kind === 'bass') low[pc(pitch)] += time * n.velocity * (n.step - from < 1 ? 2 : 1);
        heard.push([pitch, time]);
        floor = Math.min(floor, pitch);
      }
    }
    if (!heard.length) { out.push(out.at(-1) ?? degreeChord(p.key, p.mode, 0)); continue; }
    // Every plain chord competes: its own notes count for it, the rest against it, and the bottom of the harmony decides ties.
    const total = weight.reduce((a, x) => a + x, 0) || 1;
    const bass = low.some(Boolean) ? low.indexOf(Math.max(...low)) : null;
    const bottom = pc(floor);
    let best = null;
    for (let root = 0; root < 12; root++) for (const [quality, tones] of [['maj', [0, 4, 7]], ['min', [0, 3, 7]], ['dim', [0, 3, 6]]]) {
      const own = tones.map((x) => pc(root + x));
      let score = weight.reduce((a, x, n) => a + (own.includes(n) ? x : -0.6 * x), 0) / total;
      score += (weight[root] - weight[own[2]]) / total * 0.1;
      if (root === bass) score += 0.45;
      if (root === bottom) score += 0.3;
      if (own.every((n) => inScale(n, p.key, p.mode))) score += 0.2;
      if (quality === 'dim') score -= 0.1;
      if (!best || score > best.score) best = { score, root, quality };
    }
    out.push({ root: best.root, quality: best.quality, bass: null });
  }
  return out;
}

function hits(r) {
  const out = [];
  [...r].forEach((c, i) => {
    if (c === '-') { if (out.length) out.at(-1).length++; } else if (c !== '.') out.push({ step: i, length: 1, velocity: { X: 0.95, x: 0.78, o: 0.55 }[c] });
  });
  return out;
}

/** Notes of one seat over the chords of a pattern. */
function writeSeat(seat, rhythms, what, chords, { key, mode, total, random, power }) {
  const [, , lib] = SEATS[seat];
  const { lo, hi } = libraryEntry(lib);
  const inside = (n) => { while (n < lo) n += 12; while (n > hi) n -= 12; return n; };
  const middle = { cb: 33, vc: 43, tbn: 48, timp: 48, bsn: 45, vla: 58, hn: 56, pizz: 60, trem: 66, tpt: 67, ob: 71, vln1: 74, vln2: 69, fl: 79, harp: 64, glock: 86, vibes: 72 }[seat];
  const notes = [];
  let voicing = null;
  let top = middle;
  // The theme is one contour for the whole pattern: chord notes on the long beats, steps in between.
  const contour = Array.from({ length: 8 }, () => Math.floor(random() * 3) - 1);
  chords.forEach((chord, bar) => {
    const classes = chordClasses(chord);
    voicing = voiceChord(chord, { voices: what === 'pair' ? 2 : 3, from: voicing, center: middle });
    hits(rhythms[bar % rhythms.length]).forEach((h, i) => {
      const step = bar * STEPS_PER_BAR + h.step;
      if (step >= total) return;
      const add = (pitch) => notes.push({ step, pitch: inside(pitch), length: Math.min(h.length, total - step), velocity: Math.min(1, h.velocity * (0.72 + 0.28 * power)) });
      if (what === 'root') add(nearestTone(middle, [classes[0]]));
      else if (what === 'fifth') add(nearestTone(middle, [classes[i % 2 ? 0 : 2] ?? classes[0]]));
      else if (what === 'chord') voicing.forEach(add);
      else if (what === 'pair') voicing.forEach(add);
      else if (what === 'high') { top = nearestTone(top > middle + 7 ? top - 5 : top, classes); add(top); }
      else if (what === 'third') { top = i % 2 ? snapToScale(top - 2, key, mode) : nearestTone(middle, [classes[1]]); add(top); }
      else if (what === 'run') {
        const ladder = [];
        for (let n = middle - 7; n < middle + 15; n++) if (classes.includes(pc(n))) ladder.push(n);
        const up = i % (2 * (ladder.length - 1));
        add(ladder[up < ladder.length ? up : 2 * (ladder.length - 1) - up]);
      } else {
        const strong = h.step % 8 === 0;
        const wish = Math.min(middle + 8, Math.max(middle - 6, top + contour[(bar * 3 + i) % 8] * (strong ? 4 : 2)));
        top = strong ? nearestTone(wish, classes) : snapToScale(wish, key, mode);
        add(top);
      }
    });
  });
  return notes;
}

function seatTrack(p, seat, art) {
  const id = `${PREFIX}${seat}`;
  const found = p.tracks.find((t) => t.id === id);
  if (found) return found;
  if (p.tracks.length >= MAX_TRACKS) return null;
  const [name, kind, lib, usual, pan, reverb, volume, set] = SEATS[seat];
  const t = makeTrack({ id, kind, name });
  if (t.type === 'drum') Object.assign(t.drumParams, { kit: lib, piece: usual, cerca: 1, aire: 0.75, humanTime: 4, humanVel: 0.1, ...set });
  else { setTrackPreset(t, `lib:${lib}`); Object.assign(t.synth, { art: art ?? usual }, set); }
  Object.assign(t.mixer, { pan, reverb, volume });
  const audio = p.tracks.findIndex((x) => x.type === 'audio');
  p.tracks.splice(audio < 0 ? p.tracks.length : audio, 0, t);
  return t;
}

/** Give the new tracks a clip wherever the song already plays one of these patterns. */
function placeClips(p, patterns, tracks) {
  const places = new Map();
  for (const c of p.clips) if (c.pattern && patterns.includes(c.pattern) && !c.track.startsWith(PREFIX)) places.set(`${c.start}|${c.pattern}`, c);
  p.clips = p.clips.filter((c) => !(tracks.includes(c.track) && patterns.includes(c.pattern)));
  for (const c of places.values()) for (const track of tracks) {
    if (!p.patterns[c.pattern].notes[track]?.length && !p.patterns[c.pattern].drums[track]?.some(Boolean)) continue;
    p.clips.push({ id: uid('c'), track, start: c.start, length: c.length, mute: false, pattern: c.pattern, offset: c.offset ?? 0 });
  }
}

/**
 * Write an orchestra around one pattern or the whole song (mutates `p`).
 * @returns {{ tracks: string[], patterns: string[] }}
 */
export function orchestrate(p, { style = 'amplia', patterns = [p.currentPattern], seed = 1 } = {}) {
  const parts = ORCHESTRA_STYLES[style].parts;
  const written = new Set();
  for (const id of patterns) {
    const pattern = p.patterns[id];
    for (const t of p.tracks) if (isOrchestra(t)) { delete pattern.notes[t.id]; delete pattern.drums[t.id]; }
    const chords = patternChords(p, pattern);
    const total = patternSteps(pattern);
    const power = energyOf(pattern);
    parts.forEach(([seat, need, rhythms, what, art], i) => {
      if (power < need) return;
      const t = seatTrack(p, seat, art);
      if (!t) return;
      written.add(t.id);
      if (what === 'hit') {
        const steps = editSteps(pattern, t.id).fill(0);
        for (let bar = 0; bar * STEPS_PER_BAR < total; bar++) for (const h of hits(rhythms[bar % rhythms.length])) steps[bar * STEPS_PER_BAR + h.step] = h.velocity;
        return;
      }
      const random = rngFrom(seed * 31 + i * 7);
      const notes = editNotes(pattern, t.id);
      notes.length = 0;
      notes.push(...writeSeat(seat, rhythms, what, chords, { key: p.key, mode: p.mode, total, random, power }));
    });
  }
  placeClips(p, patterns, [...written]);
  // Seats left without music by another style would only be empty rows.
  p.tracks = p.tracks.filter((t) => !isOrchestra(t) || Object.values(p.patterns).some((x) => x.notes[t.id]?.length || x.drums[t.id]?.some(Boolean)));
  p.clips = p.clips.filter((c) => p.tracks.some((t) => t.id === c.track));
  return { tracks: p.tracks.filter((t) => written.has(t.id)).map((t) => t.name), patterns };
}

/** Take the orchestra out of the song. */
export function removeOrchestra(p) {
  const ids = p.tracks.filter(isOrchestra).map((t) => t.id);
  p.tracks = p.tracks.filter((t) => !isOrchestra(t));
  p.clips = p.clips.filter((c) => !ids.includes(c.track));
  for (const x of Object.values(p.patterns)) for (const id of ids) { delete x.notes[id]; delete x.drums[id]; delete x.rolls[id]; }
  return ids.length;
}
