// Builds a song around a sung line: sections, band and mix. The result is a normal project with editable notes.
import { freePatternId } from '../arrange.js';
import { bassClass, chordClasses, nearestTone, placeChord, voiceChord } from '../chords.js';
import { setTrackPreset, SYNTH_PRESETS } from '../genres.js';
import { libraryEntry } from '../library/bank.js';
import { orchestrate } from '../orchestra.js';
import { createEmptyProject, editNotes, editSteps, emptyPattern, hasContent, makeTrack, MAX_BARS, MAX_TRACKS, normalizeProject, PATTERN_IDS, STEPS_PER_BAR as BAR } from '../project.js';
import { KINDS } from '../tracks.js';
import { rngFrom } from '../rand.js';
import { clamp, uid } from '../util.js';
import { counterLine } from './harmony.js';
import { companions, kindOf, perform, playerEntry, PLAYER, soundOf } from './play.js';
import { FORMS, LAYER_IDS, styleOf } from './styles.js';

const pc = (n) => ((n % 12) + 12) % 12;
const LOUD = { X: 0.95, x: 0.78, o: 0.52 };
/** Fader of each part before its intensity; the recorded sounds are already equally loud. */
const FADERS = { melodia: 0.6, bajo: 0.5, armonia: 0.33, contra: 0.4, colchon: 0.17, bateria: 0.62, cuerdas: 0.95 };
/** Metals and small percussion need more fader than the drums to sit at the same distance. */
const LANE = { kick: 0.76, snare: 0.82, hat: 2, openhat: 1.7, ride: 1.7, crash: 1.4, perc: 1.7, rim: 1.3 };
/** An intensity of 0.7 is the normal level; the rest of the travel is worth about 24 dB. */
const amountGain = (x) => 10 ** (((x - 0.7) * 17) / 20);

/** Bars a melody needs, an even number. */
export function barsOf(notes, beats = null) {
  const end = Math.max(0, ...notes.map((n) => n.step + n.length), beats ? beats.bars * BAR : 0);
  const bars = Math.max(2, Math.ceil((end - 0.5) / BAR));
  return bars + (bars % 2);
}

/** Layers of a style with their usual intensity, and which of them start switched on. */
export function layersOf(styleId) {
  const style = styleOf(styleId);
  return Object.fromEntries(LAYER_IDS.map((id) => [id, { on: !style.off?.includes(id), amount: style.on[id] }]));
}

/** What the page keeps while somebody decides. `player`, `layers` and `chords` may come half filled. */
export function sketchOf({ notes, bpm, key, mode, style = 'balada', form = 'corta', player = {}, layers = null, chords, harmony = null, beats = null, name = 'Canción tarareada', take = 0 }) {
  const s = styleOf(style);
  return { notes, bpm: Math.round(clamp(bpm, 40, 220, 100)), key, mode, style: s.id, form, player: { ...PLAYER, lib: s.lead, grit: s.grit ?? 0, ...player }, layers: layers ?? layersOf(s.id), chords, harmony: harmony ?? s.harmony, beats, name, take };
}

// ---------- parts ----------

function hits(rhythm) {
  const out = [];
  [...rhythm].forEach((c, i) => {
    if (c === '-') { if (out.length) out.at(-1).length++; } else if (c !== '.') out.push({ at: i, mark: c, length: 1 });
  });
  return out;
}

/**
 * Another reading of a rhythm for «otra versión»: single notes change order, a chord moves off its place, a bass note
 * answers with the octave or the fifth. The first beat is never touched, so the bar keeps its feet on the ground.
 */
export function vary(rhythm, take, salt = 0) {
  if (!take || rhythm === 'walk' || rhythm === 'first' || typeof rhythm !== 'string') return rhythm;
  const random = rngFrom(take * 97 + salt * 13 + rhythm.length);
  const out = [...rhythm];
  const places = out.flatMap((c, i) => (i && c !== '-' && c !== '.' ? [i] : []));
  if (!places.length) return rhythm;
  if (/\d/.test(rhythm)) {
    const turn = 1 + Math.floor(random() * 4);
    for (const i of places) out[i] = String((Number(out[i]) + turn) % 5);
    return out.join('');
  }
  for (let n = 0; n < 1 + (take % 2); n++) {
    const at = places[Math.floor(random() * places.length)];
    if (/[R58]/.test(rhythm)) { if (/[R58]/.test(out[at])) out[at] = ['8', '5', 'R'][Math.floor(random() * 3)]; continue; }
    const to = at + (random() < 0.5 ? -1 : 1) * (random() < 0.6 ? 2 : 1);
    if (to > 0 && to < out.length && (out[to] === '.' || out[to] === '-')) { const mark = out[at]; out[at] = out[at - 1] === '.' ? '.' : '-'; out[to] = mark; }
  }
  return out.join('');
}

/** Bass of one bar. */
function bassBar(out, bar, rhythm, chord, next, centre, floor) {
  const root = nearestTone(centre, [bassClass(chord)]);
  const tones = chordClasses(chord);
  const low = root < floor ? root + 12 : root;
  const goal = nearestTone(low, [bassClass(next)]);
  if (rhythm === 'walk') {
    // Four quarters: the root, two notes of the chord on the way and a step into the next root.
    const ladder = [];
    for (let n = low - 7; n <= low + 12; n++) if (n >= floor && tones.includes(pc(n))) ladder.push(n);
    const up = goal >= low;
    const near = ladder.filter((n) => (up ? n > low : n < low));
    const second = (up ? near[0] : near.at(-1)) ?? low;
    const third = (up ? near[1] : near.at(-2)) ?? nearestTone(low + 7, tones);
    const last = goal + (third > goal ? 1 : -1);
    [low, second, third, Math.max(floor, last)].forEach((pitch, i) => out.push({ step: bar * BAR + i * 4, pitch, length: 4, velocity: i ? 0.74 : 0.86 }));
    return;
  }
  for (const h of hits(rhythm)) {
    const step = h.mark === 'a' ? goal + (goal > low ? -2 : 2) : null;
    const pitch = h.mark === 'R' ? low : h.mark === '8' ? low + 12 : h.mark === '5' ? low + (tones.includes(pc(chord.root + 6)) && !tones.includes(pc(chord.root + 7)) ? 6 : 7) : h.mark === '3' ? nearestTone(low + 4, [tones[1] ?? tones[0]]) : step;
    out.push({ step: bar * BAR + h.at, pitch: Math.max(floor, pitch), length: h.length, velocity: h.at === 0 ? 0.88 : h.at % 4 === 0 ? 0.8 : 0.72 });
  }
}

/** Chords of one bar with a rhythm: whole chords, single notes of them, or fifths for loud guitars. */
function chordBar(out, bar, rhythm, voicing, chord, { power = false, soft = 1 } = {}) {
  let ladder = voicing;
  while (ladder.length < 5) ladder = [...ladder, ladder[ladder.length - voicing.length] + 12];
  const low = nearestTone(43, [chord.root]);
  for (const h of hits(rhythm)) {
    const at = bar * BAR + h.at;
    if (/\d/.test(h.mark)) out.push({ step: at, pitch: ladder[Number(h.mark) % ladder.length], length: Math.max(h.length, 2), velocity: (h.at % 8 === 0 ? 0.78 : 0.64) * soft });
    else for (const pitch of power ? [low, low + 7, low + 12] : voicing) out.push({ step: at, pitch, length: h.length, velocity: LOUD[h.mark] * 0.9 * soft });
  }
}

const cut = (notes, from, to) => notes.filter((n) => n.step >= from && n.step < to && n.step + n.length > from).map((n) => ({ ...n, step: n.step - from, length: Math.min(n.length, to - n.step) }));

// ---------- song ----------

/** How each section plays, from the share of the band it asks for. */
function plan(power) {
  if (power <= 0.2) return { melody: 0.88, held: true, colchon: true };
  if (power < 0.45) return { melody: 0.92, armonia: 'verse', bajo: 'held', cuerdas: true, colchon: true };
  if (power < 0.7) return { melody: 0.94, armonia: 'verse', bajo: 'verse', bateria: 'verse', cuerdas: true, colchon: true };
  return { melody: 1, armonia: 'chorus', bajo: 'chorus', bateria: 'chorus', cuerdas: true, contra: true, colchon: true };
}

/** Drum lane of a style → a track: recorded piece when the kit has it, synthetic otherwise. */
export function drumTrack(lane, drums, volume) {
  const [first, second] = lane.split(':');
  const piece = second ?? first;
  for (const kit of [drums.kit, 'percusion-latina']) {
    const found = kit && libraryEntry(kit)?.pieces?.[piece];
    if (!found || (kit !== drums.kit && KINDS[first]?.type === 'drum' && !second)) continue;
    const t = makeTrack({ kind: found.kind, name: piece === found.kind ? KINDS[found.kind].name : found.name });
    Object.assign(t.drumParams, { kit, piece, humanTime: 5, humanVel: 0.12 });
    t.mixer.volume = KINDS[found.kind].volume * volume * (LANE[found.kind] ?? 1) * (drums.trim?.[lane] ?? 1);
    return t;
  }
  const t = makeTrack({ kind: KINDS[first]?.type === 'drum' ? first : 'perc' });
  t.drumParams.model = drums.model ?? 'acoustic';
  t.mixer.volume = KINDS[t.kind].volume * volume * (LANE[t.kind] ?? 1) * (drums.trim?.[lane] ?? 1);
  return t;
}

/**
 * The whole song of a sketch, ready to play. Layers that are off leave no track behind.
 * @returns {object} project
 */
export function buildSong(sketch) {
  const style = styleOf(sketch.style);
  const { chords, layers } = sketch;
  const bars = chords.length;
  const p = createEmptyProject();
  Object.assign(p, { name: sketch.name, bpm: sketch.bpm, key: sketch.key, mode: sketch.mode, swing: style.swing, tracks: [], patterns: {}, chords: [], playMode: 'song' });
  p.master.push = style.push ?? 0;
  const on = (id) => (layers[id]?.on ? layers[id].amount : 0);
  const add = (t, set = {}) => { Object.assign(t.mixer, set.mixer); Object.assign(t.fx, set.fx); Object.assign(t.synth ?? {}, set.synth); p.tracks.push(t); return t; };
  const voice = (kind, name, preset, set = {}) => { const t = makeTrack({ kind, name }); setTrackPreset(t, preset); return add(t, set); };

  // ----- players -----
  const player = sketch.player;
  const lead = playerEntry(player.lib);
  const line = sketch.notes.length ? perform(sketch.notes, player, { bpm: sketch.bpm }) : [];
  const full = [...line, ...companions(line, player, sketch)].sort((a, b) => a.step - b.step);
  const sound = soundOf(player);
  const tracks = {};
  if (line.length) tracks.melodia = voice(kindOf(lead), `Melodía · ${lead.name}`.slice(0, 40), sound.preset, { synth: sound.synth, fx: sound.fx, mixer: { volume: Math.min(1.2, FADERS.melodia * player.volume * (sound.fx.amp ? 1.4 : 1)), reverb: 0.26, delay: 0.08, pan: 0 } });
  const second = on('contra') && line.length ? counterLine(line, chords, sketch) : [];
  if (second.length) {
    const lib = libraryEntry(SYNTH_PRESETS[style.counter]?.synth.lib);
    const lo = lib?.lo ?? 36;
    const hi = lib?.hi ?? 96;
    const mid = second.reduce((s, n) => s + n.pitch, 0) / second.length;
    const move = mid < lo + 5 ? 12 * Math.ceil((lo + 5 - mid) / 12) : mid > hi - 5 ? -12 * Math.ceil((mid - hi + 5) / 12) : 0;
    for (const n of second) { n.pitch += move; while (n.pitch < lo) n.pitch += 12; while (n.pitch > hi) n.pitch -= 12; if (n.x) { const { art: _, ...x } = n.x; if (Object.keys(x).length) n.x = x; else delete n.x; } }
    tracks.contra = voice(lib ? kindOf(lib) : 'lead', `Segunda voz · ${SYNTH_PRESETS[style.counter].name}`.slice(0, 40), style.counter, { mixer: { volume: FADERS.contra * amountGain(on('contra')), pan: 0.32, reverb: 0.34 } });
  }
  const comp = style[sketch.harmony] ?? style[style.harmony];
  if (on('armonia')) {
    const gain = FADERS.armonia * amountGain(on('armonia')) * (comp.gain ?? 1);
    const kind = sketch.harmony === 'piano' ? 'keys' : /gtr|nylon|solida|hueca/.test(comp.preset) ? 'guitar' : 'keys';
    const name = style.names?.[sketch.harmony] ?? (sketch.harmony === 'piano' ? 'Piano' : 'Guitarra');
    tracks.armonia = voice(kind, name, comp.preset, { mixer: { volume: gain, pan: comp.chorusPreset ? -0.35 : -0.18, reverb: 0.22 } });
    // A loud chorus gets its own two walls of guitar beside the clean one.
    if (comp.chorusPreset) for (const [side, pan] of [['izquierdo', -0.9], ['derecho', 0.9]]) tracks[`muro${pan}`] = voice('guitar', `Muro ${side}`, comp.chorusPreset, { synth: { double: 0, body: pan > 0 ? -2 : -4 }, mixer: { volume: gain * 0.95, pan, reverb: 0.08 } });
  }
  if (on('bajo')) tracks.bajo = voice('bass', `Bajo · ${SYNTH_PRESETS[style.bass.preset].name}`.slice(0, 40), style.bass.preset, { mixer: { volume: FADERS.bajo * amountGain(on('bajo')), reverb: 0.03, duck: style.drums.model ? 0.25 : 0 } });
  if (on('colchon')) tracks.colchon = voice('pad', `Colchón · ${SYNTH_PRESETS[style.pad].name}`.slice(0, 40), style.pad, { mixer: { volume: FADERS.colchon * amountGain(on('colchon') + 0.3), reverb: 0.45, pan: 0.08 } });

  // ----- drums -----
  const own = sketch.beats?.lanes ?? null;
  const drums = {};
  const lanesFor = (which) => (own ? { ...own, ...(which === 'chorus' && { crash: 'first' }) } : style.drums[which]);
  if (on('bateria')) {
    const used = { ...lanesFor('verse'), ...lanesFor('chorus') };
    for (const lane of Object.keys(used)) drums[lane] = add(drumTrack(lane, style.drums, FADERS.bateria * amountGain(on('bateria'))));
  }

  // ----- sections -----
  const form = FORMS[sketch.form] ?? FORMS.corta;
  const seen = new Map();
  const written = [];
  let at = 0;
  const room = { ids: [...PATTERN_IDS] };
  for (const [index, [label, power]] of form.parts.entries()) {
    const quiet = power <= 0.2;
    const from = label === 'Outro' ? Math.max(0, bars - 4) : 0;
    const to = quiet && label !== 'Outro' ? Math.min(bars, MAX_BARS) : bars;
    const key = `${label}|${power}`;
    if (!seen.has(key)) {
      const pieces = [];
      for (let a = from; a < to; a += MAX_BARS) {
        const id = room.ids.shift();
        if (!id) throw new Error('Ese tarareo es demasiado largo para esta forma de canción. Elige «Solo mi melodía» o recórtalo.');
        const b = Math.min(to, a + MAX_BARS);
        p.patterns[id] = emptyPattern(b - a, label);
        pieces.push({ id, a, b, first: a === from, last: b === to });
        written.push({ pattern: p.patterns[id], a, b, how: plan(power), first: a === from, last: b === to, next: form.parts[index + 1]?.[1] ?? 0 });
      }
      seen.set(key, pieces);
    }
    const pieces = seen.get(key);
    const length = (to - from) * BAR;
    p.sections.push({ id: uid('s'), start: at, length, label });
    for (const x of pieces) written.find((w) => w.pattern === p.patterns[x.id]).starts = [...(written.find((w) => w.pattern === p.patterns[x.id]).starts ?? []), at + (x.a - from) * BAR];
    for (const c of joined(chords.slice(from, to), from)) placeChord(p, { ...c, start: at + c.start - from * BAR });
    at += length;
  }

  for (const w of written) writeSection(w, { p, style, comp, chords, tracks, drums, full, second, lanesFor, own, take: sketch.take ?? 0 });
  if (on('cuerdas')) addOrchestra(p, written, chords, style, on('cuerdas'), sketch.take ?? 0);
  for (const w of written) for (const start of w.starts) for (const t of p.tracks) if (hasContent(w.pattern, t.id)) p.clips.push({ id: uid('c'), track: t.id, start, length: (w.b - w.a) * BAR, mute: false, pattern: idOf(p, w.pattern), offset: 0 });
  p.tracks = p.tracks.filter((t) => p.clips.some((c) => c.track === t.id));
  p.currentPattern = Object.keys(p.patterns).find((id) => p.patterns[id].label === 'Coro') ?? Object.keys(p.patterns)[0];
  p.loop = { on: false, start: 0, end: at };
  return normalizeProject(p);
}
const idOf = (p, pattern) => Object.keys(p.patterns).find((id) => p.patterns[id] === pattern);

/** Equal neighbours become one long chord. */
function joined(chords) {
  const out = [];
  for (const c of chords) {
    const last = out.at(-1);
    if (last && last.root === c.root && last.quality === c.quality && last.bass === c.bass) last.length += c.length;
    else out.push({ root: c.root, quality: c.quality, bass: c.bass ?? null, start: c.start, length: c.length });
  }
  return out;
}

function writeSection(w, { style, comp, chords, tracks, drums, full, second, lanesFor, own, take }) {
  const { pattern, a, b, how } = w;
  const put = (track, notes) => { if (track && notes.length) editNotes(pattern, track.id).push(...notes); };
  const soft = (notes, by) => notes.map((n) => ({ ...n, velocity: clamp(n.velocity * by, 0.05, 1) }));
  put(tracks.melodia, soft(cut(full, a * BAR, b * BAR), how.melody));
  if (how.contra) put(tracks.contra, soft(cut(second, a * BAR, b * BAR), 0.92));

  let hand = null;
  let bed = null;
  const bass = [];
  const comping = [];
  const walls = [];
  const pad = [];
  const centre = libraryEntry(SYNTH_PRESETS[style.bass.preset]?.synth.lib)?.id === 'chelos' ? 43 : 35;
  const floor = Math.max(26, libraryEntry(SYNTH_PRESETS[style.bass.preset]?.synth.lib)?.lo ?? 26);
  const reach = libraryEntry(SYNTH_PRESETS[comp.preset]?.synth.lib);
  for (let bar = a; bar < b; bar++) {
    const chord = chords[bar];
    const local = bar - a;
    const next = chords[bar + 1] ?? chords[0];
    const middle = clamp(59 + [0, 5, -4, 3][take % 4], (reach?.lo ?? 0) + 8, (reach?.hi ?? 127) - 8);
    hand = voiceChord(chord, { voices: chordClasses(chord).length > 3 ? 4 : 3, from: hand, center: middle });
    bed = voiceChord(chord, { voices: 3, from: bed, center: 62 });
    if (how.held) chordBar(comping, local, 'o---------------', hand, chord, { soft: 0.9 });
    else if (how.armonia) {
      const rhythms = comp[how.armonia];
      const loud = how.armonia === 'chorus' && comp.chorusPreset;
      if (loud) { chordBar(walls, local, vary(rhythms[local % rhythms.length], take, local % 2), hand, chord, { power: true }); chordBar(comping, local, vary(comp.verse[local % comp.verse.length], take, 3), hand, chord, { soft: 0.8 }); } else chordBar(comping, local, vary(rhythms[local % rhythms.length], take, local % 2), hand, chord, { power: comp.power && !comp.chorusPreset, soft: how.armonia === 'verse' ? 0.88 : 1 });
    }
    if (how.bajo) { const list = how.bajo === 'held' ? ['R---------------'] : style.bass[how.bajo]; bassBar(bass, local, vary(list[local % list.length], take, local % 2), chord, next, centre, floor); }
    const last = pad.at(-1);
    if (how.colchon) for (const pitch of bed) {
      const same = pad.find((n) => n.pitch === pitch && n.step + n.length === local * BAR);
      if (same && last) same.length += BAR;
      else pad.push({ step: local * BAR, pitch, length: BAR, velocity: 0.7 });
    }
  }
  put(tracks.armonia, comping);
  for (const side of ['muro-0.9', 'muro0.9']) put(tracks[side], walls);
  put(tracks.bajo, bass);
  put(tracks.colchon, pad);

  if (!how.bateria) return;
  const lanes = lanesFor(how.bateria);
  for (const [lane, written] of Object.entries(lanes)) {
    const rhythm = lane === 'kick' ? vary(written, take, 5) : written;
    const t = drums[lane];
    if (!t) continue;
    const steps = editSteps(pattern, t.id);
    if (rhythm === 'first') { if (w.first) steps[0] = 0.8; continue; }
    for (let s = 0; s < (b - a) * BAR; s++) {
      const global = a * BAR + s;
      const v = Array.isArray(rhythm) ? rhythm[global % rhythm.length] : LOUD[rhythm[global % rhythm.length]] ?? 0;
      if (v) steps[s] = Math.max(steps[s], v);
    }
  }
  // The bar before something bigger announces it.
  const snare = Object.entries(drums).find(([lane]) => lane === 'snare')?.[1];
  if (snare && !own && w.last && b - a >= 4 && w.next >= 0.5) {
    const steps = editSteps(pattern, snare.id);
    const end = (b - a) * BAR;
    [0.55, 0.4, 0.65, 0.5, 0.75, 0.6, 0.85, 0.95].forEach((v, i) => { if (i >= 4 || how.bateria === 'chorus') steps[end - 8 + i] = Math.max(steps[end - 8 + i], v); });
  }
}

/** Orchestra seats, written against the chosen chords on a separate sheet and copied over. */
function addOrchestra(p, written, chords, style, amount, take) {
  const sheet = createEmptyProject();
  const guide = makeTrack({ id: 'guide', kind: 'keys' });
  Object.assign(sheet, { key: p.key, mode: p.mode, tracks: [guide], patterns: {}, clips: [] });
  const parts = written.filter((w) => w.how.cuerdas);
  parts.forEach((w, i) => {
    const pattern = emptyPattern(w.b - w.a, w.pattern.label);
    for (let bar = w.a; bar < w.b; bar++) {
      const chord = chords[bar];
      const root = nearestTone(40, [bassClass(chord)]);
      for (const pitch of [root, ...voiceChord({ ...chord, bass: null }, { voices: 3, center: 58 })]) editNotes(pattern, guide.id).push({ step: (bar - w.a) * BAR, pitch, length: BAR, velocity: 0.8 });
    }
    sheet.patterns[PATTERN_IDS[i]] = pattern;
  });
  if (!parts.length) return;
  orchestrate(sheet, { style: style.strings, patterns: Object.keys(sheet.patterns), seed: 1 + chords.length + take * 17 });
  const gain = FADERS.cuerdas * amountGain(amount) * (style.stringsGain ?? 1);
  for (const t of sheet.tracks) {
    if (t.id === guide.id) continue;
    const id = uid('t');
    p.tracks.push({ ...t, id, mixer: { ...t.mixer, volume: t.mixer.volume * gain } });
    parts.forEach((w, i) => {
      const from = sheet.patterns[PATTERN_IDS[i]];
      if (from.notes[t.id]?.length) w.pattern.notes[id] = from.notes[t.id];
      if (from.drums[t.id]?.some(Boolean)) w.pattern.drums[id] = from.drums[t.id];
    });
  }
}

/**
 * Put a finished song inside another one from a bar on (mutates `p`). Only adds: tracks, patterns, clips, sections and
 * chords that were there stay as they were.
 * @returns {{ tracks: string[], clips: string[], length: number }}
 */
export function addToSong(p, song, { at = 0 } = {}) {
  const tracks = song.tracks.filter((t) => song.clips.some((c) => c.track === t.id));
  const free = PATTERN_IDS.filter((id) => !p.patterns[id]).length;
  const used = [...new Set(song.clips.map((c) => c.pattern))];
  if (p.tracks.length + tracks.length > MAX_TRACKS) throw new Error(`No caben ${tracks.length} pistas más: la canción ya tiene ${p.tracks.length} de ${MAX_TRACKS}. Apaga alguna capa.`);
  if (used.length > free) throw new Error(`Hacen falta ${used.length} patrones y solo quedan ${free} libres. Elige «Solo mi melodía» o crea una canción nueva.`);
  const names = new Map(tracks.map((t) => [t.id, uid('t')]));
  const sheets = new Map();
  for (const id of used) {
    const target = freePatternId(p);
    sheets.set(id, target);
    const pattern = structuredClone(song.patterns[id]);
    const rename = (lane) => Object.fromEntries(Object.entries(lane ?? {}).filter(([k]) => names.has(k)).map(([k, v]) => [names.get(k), v]));
    p.patterns[target] = { ...pattern, notes: rename(pattern.notes), drums: rename(pattern.drums), rolls: rename(pattern.rolls), automation: [] };
  }
  for (const t of tracks) p.tracks.push({ ...structuredClone(t), id: names.get(t.id), group: null });
  const clips = song.clips.map((c) => ({ ...structuredClone(c), id: uid('c'), track: names.get(c.track), pattern: sheets.get(c.pattern), start: c.start + at }));
  p.clips.push(...clips);
  const length = Math.max(...song.sections.map((s) => s.start + s.length));
  const taken = (list, start, size) => list.some((x) => x.start < start + size && x.start + x.length > start);
  for (const s of song.sections) if (!taken(p.sections, s.start + at, s.length)) p.sections.push({ ...s, id: uid('s'), start: s.start + at });
  p.sections.sort((a, b) => a.start - b.start);
  const before = [...p.chords];
  for (const c of song.chords) if (!taken(before, c.start + at, c.length)) placeChord(p, { root: c.root, quality: c.quality, bass: c.bass, start: c.start + at, length: c.length });
  return { tracks: [...names.values()], clips: clips.map((c) => c.id), length };
}
