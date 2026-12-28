// Writes a plan down as a normal project: sections, melody, chords, bass, percussion, answers and joins. All of it editable.
import { FORMS } from '../atlas/methods.js';
import { KITS } from '../atlas/rhythms.js';
import { chordClasses, nearestTone, placeChord, voiceChord } from '../chords.js';
import { setTrackPreset, SYNTH_PRESETS } from '../genres.js';
import { drumTrack } from '../humsong/build.js';
import { libraryEntry } from '../library/bank.js';
import { createEmptyProject, editNotes, editSteps, emptyPattern, hasContent, makeTrack, MAX_STEPS, normalizeProject, PATTERN_IDS, STEPS_PER_BAR as APP_BAR } from '../project.js';
import { rngFrom } from '../rand.js';
import { tuningFor } from '../tuning.js';
import { clamp, uid } from '../util.js';
import { iconFor } from '../atlas/icons.js';
import { GAINS } from './gains.js';
import { DRUM_NAMES, LANE_NAMES, NO_DRUMS, soundFor } from './sounds.js';
import { CHANGES, contrastOf, newMotif, phrase, weightsOf } from './melody.js';
import { chordOf, lookOf, pc, pick } from './plan.js';

const NO_CHORDS = new Set(['drone', 'hetero', 'colo']);
const FADERS = { lead: 0.62, second: 0.4, comp: 0.34, bass: 0.5, pad: 0.16, drum: 0.56 };
const mean = (list) => list.reduce((s, x) => s + x, 0) / Math.max(1, list.length);

/** Keys an instrument can use: what the real one plays and the sound of the studio covers. */
export function reachOf(inst, sound = inst.sound) {
  const lib = libraryEntry(SYNTH_PRESETS[sound]?.synth?.lib);
  const lo = Math.max(inst.lo, lib?.lo ?? 24);
  const hi = Math.min(inst.hi, lib?.hi ?? 96);
  if (hi - lo >= 12) return [lo, hi];
  return lib ? [Math.max(lib.lo, Math.min(inst.lo, lib.hi - 14)), lib.hi] : [Math.min(inst.lo, inst.hi - 12), Math.max(inst.hi, inst.lo + 12)];
}

/** Hits of one lane of the rhythm inside a bar of the song, which may be shorter or longer than the cycle. */
function hitsOf(plan, lanes, bar) {
  const r = plan.rhythm;
  if (!r) return [];
  const out = new Map();
  for (const lane of lanes) if (r.lanes[lane]) for (let s = 0; s < plan.bar; s++) {
    const pulse = (bar * plan.bar + s) / plan.seat.grain;
    if (!Number.isInteger(pulse)) continue;
    const v = r.lanes[lane][pulse % r.pulses];
    if (v) out.set(s, Math.max(out.get(s) ?? 0, v));
  }
  return [...out].map(([at, v]) => ({ at, v })).sort((a, b) => a.at - b.at);
}

// ---------- pitch ----------

function pitchMap(plan, reach, share = 0.55) {
  const { steps, key } = plan;
  const middle = Math.round(reach[0] + (reach[1] - reach[0]) * share);
  const tonic = nearestTone(middle - 5, [key]);
  const size = steps.length;
  const pitch = (degree) => tonic + 12 * Math.floor(degree / size) + steps[((degree % size) + size) % size];
  const fold = (n) => { let p = n; while (p < reach[0]) p += 12; while (p > reach[1]) p -= 12; return p < reach[0] ? p + 12 : p; };
  return { pitch, fold, tonic };
}
const classesOf = (plan) => plan.steps.map((s) => pc(plan.key + s));

/** Notes of a chord a held melody note can rest on: with a major seventh the root is left to the bass. */
const restsOf = (chord) => { const t = chordClasses(chord); return chord.quality === 'maj7' ? [...t.slice(1), pc(chord.root + 2)] : t; };
const rubsWith = (c, tones) => tones.some((t) => [1, 11].includes(pc(c - t)));

/** Bring a melody note to the chord when it is heard, and out of the way of it when it only passes. */
function settle(pitch, note, chord, plan) {
  if (!chord) return pitch;
  const tones = chordClasses(chord);
  const heard = note.accent > 0.88 || note.length >= plan.bar / 3;
  const rests = restsOf(chord);
  if (rests.includes(pc(pitch))) return pitch;
  if (heard) return nearestTone(pitch, rests);
  // A passing note may be any note of the scale that does not rub against the chord.
  if (note.length > 1 && rubsWith(pc(pitch), tones)) return nearestTone(pitch, [...rests, ...classesOf(plan).filter((c) => !rubsWith(c, tones))]);
  return pitch;
}

/** Join small leaps with the scale notes in between, taken from the end of the note before: tunes walk more than they jump. */
function walk(line, chord, plan, random, share = 0.8) {
  const quick = (60 / plan.felt) * (4 / (plan.rhythm?.beat ?? 4) / plan.seat.grain) < 0.13; // a single step would be a blur
  const pool = classesOf(plan);
  const tones = chord ? chordClasses(chord) : [];
  return line.flatMap((n, i) => {
    const to = line[i + 1];
    const d = to ? to.pitch - n.pitch : 0;
    if (Math.abs(d) < 3 || Math.abs(d) > 7 || n.step + n.length < to.step || random() > share) return [n];
    const size = n.length >= 4 ? 2 : 1;
    if (n.length < size * 2 || (size === 1 && quick)) return [n];
    const between = [];
    for (let q = n.pitch + Math.sign(d); q !== to.pitch; q += Math.sign(d)) if (pool.includes(pc(q)) && (size === 1 || !rubsWith(pc(q), tones))) between.push(q);
    if (!between.length) return [n];
    // Two notes when the leap is wide and there is room, otherwise the one closest to where it lands.
    const steps = between.length > 1 && n.length >= size * 4 ? between.slice(-2) : between.slice(-1);
    const from = n.length - size * steps.length;
    return [{ ...n, length: from }, ...steps.map((pitch, k) => ({ step: n.step + from + k * size, pitch, length: size, velocity: n.velocity * 0.82, accent: 0.1 }))];
  });
}

/** Move the notes of a second voice that rub against the tune while both sound; drop them when nothing fits. */
function agree(voice, line, chord, plan) {
  const pool = chord ? restsOf(chord) : classesOf(plan);
  return voice.flatMap((n) => {
    const with_ = line.filter((x) => x.step < n.step + n.length && x.step + x.length > n.step).map((x) => pc(x.pitch));
    if (!rubsWith(pc(n.pitch), with_)) return [n];
    const free = pool.filter((c) => !rubsWith(c, with_));
    return free.length ? [{ ...n, pitch: nearestTone(n.pitch, free) }] : [];
  });
}

// ---------- parts ----------

const ladderOf = (voicing) => { let l = [...voicing]; while (l.length < 6) l = [...l, l[l.length - voicing.length] + 12]; return l; };

function bassLine(plan, ctx, b, power) {
  const { bar, reach, chord, next } = ctx;
  const out = [];
  const root = nearestTone(Math.max(reach[0], Math.min(reach[1] - 7, 38)), [chord.bass ?? chord.root], 1);
  const low = root - 12 >= reach[0] && root > 43 ? root - 12 : root;
  const fifth = chordClasses(chord).includes(pc(chord.root + 7)) ? 7 : 6;
  const goal = nearestTone(low, [next.bass ?? next.root]);
  const put = (at, pitch, length, v) => out.push({ step: at, pitch: clamp(pitch, reach[0], reach[1]), length: Math.max(1, length), velocity: v });
  if (power < 0.42) { put(0, low, bar, 0.7); return out; }
  if (plan.rhythm?.id === 'swing') {
    const beat = plan.rhythm.beat * plan.seat.grain;
    const tones = chordClasses(chord);
    const count = Math.round(bar / beat);
    for (let i = 0; i < count; i++) {
      const p = i === 0 ? low : i === count - 1 ? goal + (goal > low ? -1 : 1) : nearestTone(low + (goal >= low ? 4 : 5) * i, tones, 1);
      put(i * beat, p, beat, i % 2 ? 0.76 : 0.84);
    }
    return out;
  }
  let hits = hitsOf(plan, ['low', 'D'], b);
  if (!hits.length) hits = [{ at: 0, v: 1 }, { at: bar / 2, v: 0.7 }];
  if (hits.length > 6) hits = [...hits].sort((x, y) => y.v - x.v).slice(0, 5).sort((x, y) => x.at - y.at);
  const late = hits[0].at !== 0;
  if (late && b % 2 === 0) hits = [{ at: 0, v: 0.9 }, ...hits];
  hits.forEach((h, i) => {
    const end = hits[i + 1]?.at ?? bar;
    const last = i === hits.length - 1 && i > 0;
    // Without a first beat the bass leans on the chord that is coming.
    const p = i === 0 && h.at === 0 ? low : last && late ? goal : last && goal !== low ? goal + (goal > low ? -2 : 2) : i % 2 ? low + fifth : low + (power > 0.85 && i % 4 === 2 ? 12 : 0);
    const inKey = last && !late && goal !== low ? nearestTone(p, [...chordClasses(chord), ...classesOf(plan)]) : p;
    put(h.at, inKey, Math.max(1, end - h.at - (power > 0.7 ? 1 : 0)), 0.72 + 0.2 * h.v);
  });
  return out;
}

function chordsPart(plan, ctx, b, power, figure) {
  const { bar, chord, voicing } = ctx;
  const out = [];
  const put = (at, pitches, length, v) => { for (const pitch of pitches) out.push({ step: at, pitch, length: Math.max(1, length), velocity: v }); };
  const ladder = ladderOf(voicing);
  const heavy = chord.quality === 'five' && plan.energy > 0.6;
  if (heavy) {
    const low = nearestTone(Math.max(ctx.reach[0] + 2, 41), [chord.root], 1);
    const hits = power < 0.6 ? [{ at: 0, v: 0.8 }, { at: bar / 2, v: 0.7 }] : hitsOf(plan, ['low', 'high'], b);
    hits.forEach((h, i) => put(h.at, [low, low + 7, low + 12], Math.min(power > 0.85 ? 8 : 2, (hits[i + 1]?.at ?? bar) - h.at), 0.62 + 0.3 * h.v));
    return out;
  }
  if (power < 0.35) { put(0, voicing, bar, 0.5); return out; }
  if (power < 0.72 || figure.always) {
    // A figure of chord notes: the same order over every chord, so it can be followed.
    figure.at.forEach((at, i) => {
      if (at < bar) put(at, [ladder[figure.order[i % figure.order.length] % ladder.length]], Math.max(2, (figure.at[i + 1] ?? bar) - at), i === 0 ? 0.72 : 0.56 + 0.08 * (i % 2));
    });
    return out;
  }
  const off = ['ska', 'reggae'].includes(plan.style.id);
  let hits = off ? [] : hitsOf(plan, ['high', 'bell', 'T'], b);
  if (off) { const beat = plan.rhythm.beat * plan.seat.grain; for (let s = beat / 2; s < bar; s += beat) hits.push({ at: Math.round(s), v: 0.8 }); }
  if (hits.length < 2) hits = [{ at: 0, v: 0.9 }, { at: Math.round(bar * 0.375 / plan.seat.grain) * plan.seat.grain, v: 0.6 }, { at: bar / 2, v: 0.75 }];
  if (hits.length > 6) hits = [...hits].sort((x, y) => y.v - x.v).slice(0, 5).sort((x, y) => x.at - y.at);
  if (!off && hits[0].at > 0 && b % 2 === 0) hits = [{ at: 0, v: 0.8 }, ...hits];
  hits.forEach((h, i) => put(h.at, voicing, off ? 2 : Math.min(6, (hits[i + 1]?.at ?? bar) - h.at), 0.5 + 0.22 * h.v));
  return out;
}

/** Steps a broken chord uses in one bar, leaning on the bell or the groups of the rhythm. */
function figureOf(plan, random) {
  const { bar } = plan;
  const bell = hitsOf(plan, ['bell'], 0).map((h) => h.at);
  const grid = Math.max(plan.seat.grain, plan.felt > 125 && plan.seat.grain === 1 ? 2 : 1);
  let at = [];
  if (plan.texture === 'ostin' && bell.length >= 3) at = bell;
  else if (plan.texture === 'motorik') for (let s = 0; s < bar; s += Math.max(2, grid)) at.push(s);
  else { const w = weightsOf(plan); for (let s = 0; s < bar; s += Math.max(2, grid)) if (s === 0 || w[s] > 0.3 || random() < 0.45) at.push(s); }
  if (plan.hook === 'polirritmia') { at = []; for (let s = 0; s < bar; s += 3) at.push(s); }
  if (plan.hook === 'euclides') { const n = pick(random, [3, 5, 7]); at = Array.from({ length: n }, (_, i) => Math.floor((i * bar) / n)); }
  const order = pick(random, [[0, 2, 1, 3], [0, 1, 2, 1], [0, 2, 3, 2, 1], [2, 0, 3, 1], [0, 3, 1, 2], [0, 1, 3, 2, 4]]);
  return { at: [...new Set(at)], order, always: ['ostin', 'motorik'].includes(plan.texture) };
}

/** Twelve different notes with no scale hiding inside two neighbours. */
function rowOf(random) {
  const row = [];
  while (row.length < 12) {
    const left = [...Array(12).keys()].filter((n) => !row.includes(n));
    const good = left.filter((n) => !row.length || ![0, 4, 7].includes(pc(n - row.at(-1))));
    row.push(pick(random, good.length ? good : left));
  }
  return row;
}

// ---------- song ----------

const MOOD_NAMES = { calma: 'Calma', esperanza: 'Esperanza', alegria: 'Alegría', euforia: 'Euforia', pasion: 'Pasión', nostalgia: 'Nostalgia', tristeza: 'Tristeza', misterio: 'Misterio', tension: 'Tensión', rabia: 'Rabia', orgullo: 'Orgullo', solemne: 'Solemne', elegancia: 'Elegancia' };
const titleOf = (plan) => `${MOOD_NAMES[plan.want.mood ?? plan.style.moods[0]]} · ${plan.style.name}`.slice(0, 80);

/** What a composed project remembers about where it comes from. Kept inside the song, never sent anywhere. */
export const originOf = (plan) => ({
  style: plan.style.id, scale: plan.scale.id, rhythm: plan.rhythm?.id ?? null, method: plan.method?.id ?? null, mood: plan.want.mood ?? plan.style.moods[0], place: plan.style.place,
  instruments: [...new Set([plan.lead, plan.second, plan.comp, plan.bass, ...plan.percussion].filter(Boolean).map((x) => x.id))], bar: plan.bar,
});

const soundName = (inst) => (inst.match === '=' ? inst.name : `${inst.name} (aprox.)`).slice(0, 40);

/**
 * @param {object} plan from planOf
 * @returns {{ project: object, story: object }} the song and what was decided on the way
 */
export function writeSong(plan) {
  const random = rngFrom(plan.ideas * 104729 + 7);
  const { bar, style, hook } = plan;
  const p = createEmptyProject();
  const swing = plan.rhythm && plan.seat.grain === 1 && plan.rhythm.beat === 4 ? plan.rhythm.swing / 100 : 0;
  Object.assign(p, { bpm: clamp(Math.round(plan.seat.bpm), 40, 220), key: plan.key, mode: plan.scale.mode, swing, tracks: [], patterns: {}, chords: [], playMode: 'song', name: plan.want.name ?? titleOf(plan), atlas: originOf(plan) });

  // ----- shape -----
  const seconds = (bars) => (bars * bar * 15) / p.bpm;
  let parts = FORMS[plan.form].parts.map((x) => ({ ...x }));
  const total = () => parts.reduce((s, x) => s + x.bars, 0);
  while (seconds(total()) > 230 && parts.some((x) => x.bars > 4)) parts = parts.map((x) => ({ ...x, bars: x.bars > 4 ? Math.max(4, x.bars / 2) : x.bars }));
  if (seconds(total()) < 45) parts = parts.map((x) => ({ ...x, bars: Math.min(16, x.bars * 2) }));
  const chunk = [8, 4, 2, 1].find((n) => n * bar <= MAX_STEPS);
  while (parts.reduce((s, x) => s + Math.ceil(x.bars / chunk), 0) > PATTERN_IDS.length) parts = parts.map((x) => ({ ...x, bars: Math.max(2, Math.ceil(x.bars / 2)) }));

  // ----- chords -----
  const look = lookOf(plan);
  const serial = hook === 'serie' || style.id === 'serial';
  const bare = NO_CHORDS.has(plan.texture) || serial;
  const cycles = { a: plan.chords.a.map((n) => chordOf(n, look)), b: plan.chords.b.map((n) => chordOf(n, look)) };
  if (hook === 'prestamo' && !look.minor) for (const c of Object.values(cycles)) { const i = c.findIndex((x) => pc(x.root - plan.key) === 5); if (i >= 0) c[i] = { ...c[i], quality: 'min' }; }
  if (hook === 'modal') for (const k of ['a', 'b']) cycles[k] = cycles[k].slice(0, 2);
  const drone = { root: plan.key, quality: 'five', bass: null };
  const chordFor = (part, i, turn) => {
    if (bare) return drone;
    const c = cycles[part.chords];
    const x = c[i % c.length];
    // The last time round one chord is swapped for a cousin that shares two notes with it.
    if (hook === 'rearmonizar' && turn > 0 && i % 4 === 2 && ['maj', 'min'].includes(x.quality)) return x.quality === 'maj' ? { root: pc(x.root + 9), quality: 'min', bass: null } : { root: pc(x.root + 3), quality: 'maj', bass: null };
    return x;
  };

  // ----- players -----
  const tune = tuningFor(plan.scale, plan.key);
  const blues = plan.scale.family === 'afroamericana';
  const add = (role, kind, inst, { pan = 0, reverb = 0.2, name } = {}) => {
    const t = makeTrack({ kind, name: name ?? soundName(inst) });
    const sound = name ? inst.sound : soundFor(inst, role, style);
    setTrackPreset(t, sound);
    t.name = name ?? soundName(inst);
    if (!name && !['bajoelectrico', 'sinte'].includes(inst.id)) t.icon = iconFor(inst) ?? t.icon;
    Object.assign(t.mixer, { volume: clamp(FADERS[role] * (GAINS[role]?.[sound] ?? 1), 0.03, 1.2), pan, reverb });
    if (tune && (!blues || role === 'lead' || role === 'second')) t.tuning = tune;
    p.tracks.push(t);
    return t;
  };
  const tracks = {};
  const few = hook === 'limite' || hook === 'restar';
  tracks.lead = add('lead', 'lead', plan.lead, { pan: 0.05, reverb: style.energy < 0.4 ? 0.34 : 0.2 });
  const wantsSecond = !few && plan.second && plan.second !== plan.lead;
  if (wantsSecond) tracks.second = add('second', 'lead', plan.second, { pan: 0.34, reverb: 0.28 });
  if (plan.comp) tracks.comp = add('comp', 'keys', plan.comp, { pan: -0.28, reverb: 0.2 });
  if (plan.bass) tracks.bass = add('bass', 'bass', plan.bass, { reverb: 0.06 });
  const modern = style.from >= 1950 && ['func', 'ostin', 'motorik'].includes(plan.texture) && !few && (style.energy > 0.55 || style.id === 'ambiental');
  const padSound = ['cine', 'pop', 'soul', 'disco', 'postrock'].includes(style.id) ? 'nieblaCuerdas' : 'padWarm';
  if (modern) tracks.pad = add('pad', 'pad', { sound: padSound, name: 'Colchón', match: '=' }, { reverb: 0.4, name: 'Colchón' });

  const span = (role) => reachOf(plan[role], soundFor(plan[role], role, style));
  const reach = { lead: span('lead') };
  if (tracks.second) reach.second = span('second');
  if (tracks.comp) reach.comp = span('comp');
  if (tracks.bass) reach.bass = span('bass');
  const map = { lead: pitchMap(plan, reach.lead) };
  if (tracks.second) map.second = pitchMap(plan, reach.second, 0.45);

  // Percussion: one track per lane of the rhythm.
  const drums = {};
  const kit = plan.rhythm ? { ...KITS[plan.rhythm.kit] } : {};
  const own = plan.percussion.flatMap((x) => x.sound.slice(2).split(','));
  if (plan.rhythm && own.length) for (const [i, lane] of ['low', 'high', 'bell'].entries()) if (own[i]) kit[lane] = own[i];
  if (own.length > 1) Object.assign(kit, { D: own[0], T: own[1] });
  const played = plan.rhythm && (!NO_DRUMS.has(style.id) || own.length > 0);
  if (played) for (const lane of Object.keys(plan.rhythm.lanes).slice(0, few ? 2 : 5)) {
    const piece = kit[lane];
    const palms = /palma|chasquido/.test(piece);
    const studio = libraryEntry('bateria-estudio').pieces[piece] && plan.rhythm.kit === 'bateria';
    const electronic = ['fourfloor', 'trap', 'amapiano', 'reggaeton', 'twostep', 'boombap'].includes(plan.rhythm.id);
    const set = palms ? { kit: 'palmadas' } : studio && !electronic ? { kit: 'bateria-estudio' } : electronic ? { model: { trap: 'trap', reggaeton: 'urbano', boombap: 'lofi' }[plan.rhythm.id] ?? 'club' } : { kit: 'percusion-latina' };
    drums[lane] = drumTrack(studio || plan.rhythm.kit === 'bateria' ? piece : `perc:${piece}`, set, FADERS.drum * (lane === 'shaker' ? 0.7 : 1));
    const family = DRUM_NAMES[plan.rhythm.kit];
    if (family && !own.length) drums[lane].name = `${family} · ${LANE_NAMES[lane]} (aprox.)`.slice(0, 40);
    p.tracks.push(drums[lane]);
  }

  // ----- ideas -----
  const count = clamp(Math.round(2.5 + plan.energy * 3 + (bar - 14) / 8 + random()), 3, 7);
  const motif = newMotif(random, plan, { notes: count, from: pick(random, [0, 2, 4]) });
  const other = contrastOf(motif, random, plan);
  const themes = { a: phrase(motif, 8, random, plan, { hook }), b: phrase(other, 8, random, plan, { hook: hook === 'variaciones' ? null : hook }) };
  const figure = figureOf(plan, random);
  if (hook === 'ostinato' || hook === 'entrelazado') figure.always = true;
  const row = serial ? rowOf(random) : null;
  const colour = hook === 'isorritmo' ? Array.from({ length: 7 }, (_, i) => motif[i % motif.length].degree + (i % 3)) : null;
  const counters = { row: 0, colour: 0 };
  const turns = { a: 0, b: 0 };
  const joins = [];
  const changes = new Set();
  let hand = null;
  let bed = null;
  let songBar = 0;
  let at = 0;

  for (const [index, part] of parts.entries()) {
    const nextPower = parts[index + 1]?.power ?? 0;
    const turn = turns[part.chords]++;
    const quiet = part.power < 0.3;
    p.sections.push({ id: uid('s'), start: at, length: part.bars * bar, label: part.label.slice(0, 24) });
    const theme = themes[part.chords];
    for (let from = 0; from < part.bars; from += chunk) {
      const size = Math.min(chunk, part.bars - from);
      const id = PATTERN_IDS[Object.keys(p.patterns).length];
      const pattern = emptyPattern(Math.ceil((size * bar) / APP_BAR), part.label.slice(0, 24));
      p.patterns[id] = pattern;
      const put = (role, notes, local) => { const t = tracks[role]; if (t) for (const n of notes) { const step = local * bar + n.step; if (n.pitch >= 12 && n.pitch <= 115) editNotes(pattern, t.id).push({ step, pitch: Math.round(n.pitch), length: Math.max(0.5, Math.min(n.length, size * bar - step)), velocity: clamp(n.velocity, 0.08, 1) }); } };
      for (let local = 0; local < size; local++, songBar++) {
        const i = from + local;
        const last = i === part.bars - 1;
        const chord = chordFor(part, i, turn);
        const next = last ? (parts[index + 1] ? chordFor(parts[index + 1], 0, 0) : chord) : chordFor(part, i + 1, turn);
        if (!bare) placeChord(p, { ...chord, start: at + i * bar, length: bar });
        const jump = nextPower - part.power;
        const hush = last && nextPower >= 0.9 && jump >= 0.25 && (hook === 'ruptura' || (index * 7 + plan.seed) % 3 === 0);
        if (hush) joins.push('silencio');

        // Melody. Returns of a theme keep most bars and change one or two.
        let line = [];
        const answering = hook === 'llamada' && i % 2 === 1;
        const sings = quiet ? (i % 4 < 2 || part.bars <= 4 ? i % 2 === 0 : false) : true;
        const source = theme[i % theme.length];
        let bars = source.notes;
        let change = source.change;
        if (quiet) { bars = CHANGES.aire.do(bars, random, bar); change = 'aire'; } else if (turn > 0 && (i % 4 === 1 || (turn > 1 && i % 4 === 2))) {
          const how = pick(random, ['adorno', 'cola', 'arriba', 'trozo']);
          bars = CHANGES[how].do(bars, random, bar); change = how;
        }
        if (hook === 'aditivo' && part.power < 0.9) bars = bars.slice(0, 1 + (i % 4) + Math.floor(i / 4));
        changes.add(change);
        const lift = part.power >= 0.98 && plan.form !== 'libre' && turn > 0 && !few ? plan.steps.length >= 7 ? 1 : 0 : 0;
        for (const n of bars) {
          let degree = n.degree + (lift && n.accent > 0.7 ? 0 : 0);
          if (colour) degree = colour[counters.colour++ % colour.length];
          let pitch = map.lead.pitch(degree);
          if (row) { const cls = row[counters.row++ % 12]; pitch = nearestTone(pitch, [cls]); } else pitch = settle(pitch, n, bare ? null : chord, plan);
          line.push({ step: n.at, pitch: map.lead.fold(pitch), length: n.length, velocity: 0.56 + 0.18 * n.accent + 0.2 * part.power, accent: n.accent });
        }
        line = tidy(line, bar);
        if (!row && !quiet && change !== 'aire' && hook !== 'aditivo') line = walk(line, bare ? null : chord, plan, random);
        if (sings && !answering && !(hush && hook === 'ruptura')) put('lead', line, local);

        // Second voice: answers, imitates or doubles, depending on how this music is woven.
        if (tracks.second) {
          const voice = [];
          const say = (n, pitch, v) => voice.push({ step: n.at ?? n.step, pitch: map.second.fold(pitch), length: n.length, velocity: v });
          if (answering || (hook === 'llamada' && part.power < 0.6 && i % 2 === 1)) for (const n of CHANGES.cola.do(theme[(i - 1) % theme.length].notes, random, bar)) say(n, settle(map.second.pitch(n.degree), n, bare ? null : chord, plan), 0.7);
          else if (plan.texture === 'hetero' && part.power >= 0.3) for (const n of line) { if (n.accent > 0.45 || random() < 0.4) { const late = random() < 0.3 ? 1 : 0; say({ step: Math.min(bar - 1, n.step + late), length: Math.max(1, n.length - late) }, n.pitch - 12 * Math.round((mean(line.map((x) => x.pitch)) - map.second.tonic - 3) / 12), 0.6); if (n.length >= 6 && random() < 0.6) say({ step: n.step + n.length - 2, length: 2 }, nearestTone(n.pitch + 2, classesOf(plan), 1), 0.48); } }
          else if (plan.texture === 'poly' && part.power >= 0.3) {
            // Imitation: the bar the first voice sang before, moved until it agrees with what sounds now.
            const before = theme[(i + theme.length - 1) % theme.length].notes;
            const inverted = hook === 'contrapunto' || (i >> 2) % 2 ? CHANGES.espejo.do(before, random, bar) : before;
            for (const n of hook === 'canon' ? before : inverted) {
              let pitch = map.second.pitch(n.degree);
              if (row) pitch = nearestTone(pitch, [pc(2 * row[0] - row[(counters.row + voice.length) % 12])]);
              else {
                pitch = settle(pitch, n, chord, plan);
                const with_ = line.find((x) => x.step <= n.at && x.step + x.length > n.at);
                if (with_ && [1, 2, 10, 11, 6].includes(pc(with_.pitch - pitch))) pitch = nearestTone(pitch, classesOf(plan).filter((c) => [0, 3, 4, 7, 8, 9].includes(pc(with_.pitch - c)) && !chordClasses(chord).some((t) => [1, 11].includes(pc(c - t)))));
              }
              say(n, pitch, 0.62);
            }
          } else if (!bare && part.power >= 0.72 && hook !== 'llamada') {
            // Fill the longest hole of the tune with a piece of the motif; without a hole, hold a sixth below.
            const ends = line.map((n, k) => ({ from: n.step + Math.min(n.length, 3), to: line[k + 1]?.step ?? bar }));
            const hole = ends.sort((x, y) => y.to - y.from - (x.to - x.from))[0] ?? { from: 0, to: bar };
            const room = hole.to - hole.from;
            const grid = Math.max(2, plan.seat.grain);
            if (room >= grid * 3) {
              const start = Math.ceil(hole.from / grid) * grid;
              const n = Math.min(4, Math.floor((hole.to - start) / grid));
              const shape = motif.slice(0, n).map((x) => x.degree - motif[0].degree);
              for (let k = 0; k < n; k++) { const pitch = settle(map.second.pitch(4 - (shape[k] ?? 0)), { accent: k === 0 || k === n - 1 ? 0.8 : 0.3, length: grid }, chord, plan); say({ step: start + k * grid, length: grid }, pitch, 0.55 + 0.04 * k); }
            } else if (line[0]) say({ step: line[0].step, length: bar - line[0].step }, nearestTone(line[0].pitch - 9, chordClasses(chord)), 0.5);
          } else if (plan.texture === 'colo' && part.power >= 0.4) {
            // Faster layer: pairs that arrive at each skeleton note before the others.
            const beats = 4; const grid = bar / 8;
            for (let k = 0; k < 8; k++) { const target = skeleton(theme, songBar, Math.floor((k + 1) / 2) % beats); say({ step: Math.round(k * grid), length: Math.max(1, Math.round(grid)) }, map.second.pitch(target + (k % 2 ? 1 : 0)), 0.5 + (k % 2 ? 0 : 0.08)); }
          }
          put('second', row || plan.style.id === 'voces' ? tidy(voice, bar) : agree(tidy(voice, bar), sings && !answering ? line : [], bare ? null : chord, plan), local);
        }

        // Harmony or bed.
        if (tracks.comp && !(quiet && index === 0 && plan.texture === 'poly')) {
          const middle = clamp(clamp(map.lead.tonic - 3, 55, 62), reach.comp[0] + 7, reach.comp[1] - 7);
          let comp = [];
          if (bare && !row) {
            if (plan.texture === 'colo') for (let k = 0; k < 4; k++) comp.push({ step: Math.round((k * bar) / 4), pitch: foldTo(pitchMap(plan, reach.comp).pitch(skeleton(theme, songBar, k)), reach.comp), length: Math.round(bar / 4), velocity: 0.62 });
            else {
              const low = nearestTone(middle - 7, [plan.key]);
              const fifth = nearestTone(low + 7, classesOf(plan).includes(pc(plan.key + 7)) ? [pc(plan.key + 7)] : [pc(plan.key + 5)]);
              const spots = plan.texture === 'drone' ? [[0, low], [0.25, fifth], [0.5, low + 12], [0.75, low + 12]] : [[0, low], [0.5, fifth]];
              for (const [share, pitch] of spots) comp.push({ step: Math.round(share * bar), pitch: foldTo(pitch, reach.comp), length: Math.round(bar * (plan.texture === 'drone' ? 0.5 : 0.45)), velocity: 0.42 + 0.12 * part.power });
            }
          } else if (row) { for (let k = 0; k < 3; k++) comp.push({ step: Math.round((bar * (songBar % 2 ? 0.25 : 0.5)) / plan.seat.grain) * plan.seat.grain, pitch: foldTo(nearestTone(middle + k * 5, [row[(songBar * 3 + k + 5) % 12]]), reach.comp), length: Math.ceil(bar / 3), velocity: 0.46 }); } else {
            hand = voiceChord(chord, { voices: chordClasses(chord).length > 3 ? 4 : 3, from: hand, center: middle });
            const ctx = { bar, chord, next, voicing: hand, reach: reach.comp };
            const shape = plan.texture === 'motorik' ? { ...figure, order: figure.order.map((o, k) => (k === Math.floor(i / 2) % figure.order.length ? (o + 1) % 5 : o)) } : figure;
            comp = plan.texture === 'poly' ? hand.slice(0, 2).map((pitch) => ({ step: 0, pitch, length: bar, velocity: 0.4 })) : chordsPart(plan, ctx, songBar, part.power, shape);
            if (hook === 'fase') { const slip = Math.floor(songBar / 4) * plan.seat.grain; comp.push(...comp.map((n) => ({ ...n, step: (n.step + slip) % bar, velocity: n.velocity * 0.8 }))); comp = dedupe(comp); }
            if (hook === 'entrelazado' && tracks.second && !sings) comp = comp.filter((_, k) => k % 2 === 0);
          }
          if (!(hush && hook === 'ruptura')) put('comp', comp, local);
        }
        if (tracks.bass && !hush && !(quiet && index === 0 && !bare)) {
          const ctx = { bar, chord, next, reach: reach.bass };
          let bass = [];
          if (plan.texture === 'colo') { if (songBar % 2 === 0) bass = [{ step: 0, pitch: foldTo(nearestTone(reach.bass[0] + 6, [plan.key]), reach.bass), length: bar * 2, velocity: songBar % 4 === 0 ? 0.9 : 0.6 }]; }
          else if (row) bass = [{ step: 0, pitch: foldTo(nearestTone(reach.bass[0] + 9, [row[(songBar * 5) % 12]]), reach.bass), length: bar, velocity: 0.6 }];
          else if (bare) bass = songBar % 2 ? [] : [{ step: 0, pitch: foldTo(nearestTone(reach.bass[0] + 7, [plan.key]), reach.bass), length: bar * 2, velocity: 0.6 }];
          else if (plan.texture === 'motorik' && part.power > 0.4) { const root = foldTo(nearestTone(38, [chord.root]), reach.bass); for (let s = 0; s < bar; s += 2 * plan.seat.grain) bass.push({ step: s, pitch: root, length: 2 * plan.seat.grain, velocity: s % 8 ? 0.62 : 0.78 }); }
          else if (plan.texture === 'poly') bass = [0, 0.5].map((x, k) => ({ step: Math.round(x * bar), pitch: foldTo(k ? nearestTone(40, chordClasses(chord).slice(1, 3)) : nearestTone(40, [chord.root]), reach.bass), length: Math.round(bar / 2), velocity: 0.62 }));
          else bass = bassLine(plan, ctx, songBar, part.power);
          put('bass', bass, local);
        }
        if (tracks.pad && !bare && (part.power >= 0.55 || style.id === 'ambiental')) {
          bed = voiceChord(chord, { voices: 3, from: bed, center: 62 });
          put('pad', bed.map((pitch) => ({ step: 0, pitch, length: bar, velocity: 0.6 })), local);
        }

        // Percussion and the joins between sections.
        for (const [lane, t] of Object.entries(drums)) {
          const need = { shaker: 0.3, ride: 0.3, low: 0.4, D: 0.3, high: 0.45, T: 0.3, k: 0.6, bell: 0.5 }[lane] ?? 0.5;
          if (part.power < need || hush) continue;
          const steps = editSteps(pattern, t.id);
          for (const h of hitsOf(plan, [lane], songBar)) steps[local * bar + h.at] = clamp(h.v * (0.62 + 0.38 * part.power) * (0.92 + random() * 0.1), 0.1, 1);
          if (last && !hush && jump >= 0.12 && (lane === 'high' || lane === 'T')) {
            const grid = Math.max(1, plan.seat.grain);
            const len = Math.max(grid * 3, Math.round(bar / 4));
            for (let s = bar - len, k = 0; s < bar; s += grid, k++) steps[local * bar + s] = Math.max(steps[local * bar + s], clamp(0.4 + 0.1 * k, 0, 0.92));
            joins.push('redoble');
          }
        }
        // Without drums the tune itself walks into the next section.
        if (last && !Object.keys(drums).length && jump > 0.1 && !quiet && tracks.second && !few) {
          const grid = Math.max(2, plan.seat.grain);
          put('second', [2, 1].map((k) => ({ step: bar - k * grid, pitch: map.second.fold(settle(map.second.pitch(4 - k), { accent: 0, length: grid }, bare ? null : chord, plan)), length: grid, velocity: 0.5 })), local);
          joins.push('anacrusa');
        }
      }
      for (const t of p.tracks) if (hasContent(pattern, t.id)) p.clips.push({ id: uid('c'), track: t.id, start: at + from * bar, length: size * bar, mute: false, pattern: id });
    }
    at += part.bars * bar;
  }
  // A hit opens the big sections of the kits that have cymbals.
  if (played && plan.rhythm.kit === 'bateria' && plan.energy > 0.45 && !few) {
    const crash = drumTrack('crash', { kit: 'bateria-estudio' }, FADERS.drum * 0.8);
    p.tracks.push(crash);
    for (const s of p.sections) {
      const part = parts[p.sections.indexOf(s)];
      const clip = p.clips.find((c) => c.start === s.start);
      if (part.power < 0.88 || !clip) continue;
      editSteps(p.patterns[clip.pattern], crash.id)[0] = 0.7;
      p.clips.push({ id: uid('c'), track: crash.id, start: s.start, length: clip.length, mute: false, pattern: clip.pattern });
    }
  }
  p.tracks = p.tracks.filter((t) => p.clips.some((c) => c.track === t.id));
  p.currentPattern = Object.keys(p.patterns)[0];
  p.loop = { on: false, start: 0, end: at };
  const roles = Object.fromEntries(Object.entries(tracks).filter(([, t]) => p.tracks.includes(t)).map(([role, t]) => [role, t.id]));
  return { project: normalizeProject(p), story: { motif, changes: [...changes], joins: [...new Set(joins)], parts, roles, seconds: seconds(total()), row } };
}

const foldTo = (n, [lo, hi]) => { let p = n; while (p < lo) p += 12; while (p > hi) p -= 12; return p; };
/** Skeleton of a layered piece: the four main notes of a bar of the theme. */
const skeleton = (theme, bar, k) => { const notes = theme[bar % theme.length].notes; return notes[Math.floor((k / 4) * notes.length)].degree; };
const dedupe = (notes) => { const seen = new Set(); return notes.filter((n) => { const k = `${n.step}|${n.pitch}`; if (seen.has(k)) return false; seen.add(k); return true; }); };

/** One voice at a time: a note ends where the next begins. */
function tidy(line, bar) {
  const sorted = [...line].filter((n) => n.step < bar).sort((a, b) => a.step - b.step);
  return sorted.filter((n, i) => i === 0 || n.step !== sorted[i - 1].step).map((n, i, all) => ({ ...n, length: Math.max(1, Math.min(n.length, (all[i + 1]?.step ?? bar) - n.step, bar - n.step)) }));
}
