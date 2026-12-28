// From a wish to a plan: which style, scale, rhythm, form, band and method a song will use. No sound here.
import { INSTRUMENTS, instrumentById } from '../atlas/instruments.js';
import { tieOf } from '../atlas/kinship.js';
import { FORMS, methodById, METHODS } from '../atlas/methods.js';
import { PLACES } from '../atlas/places.js';
import { rhythmById, RHYTHMS, seatRhythm } from '../atlas/rhythms.js';
import { scaleById, SCALES } from '../atlas/scales.js';
import { STYLES, styleById } from '../atlas/styles.js';
import { rngFrom } from '../rand.js';
import { seatScale } from '../tuning.js';
import { clamp } from '../util.js';

export const pc = (n) => ((n % 12) + 12) % 12;
export const pick = (random, list) => list[Math.floor(random() * list.length)];

/** Stretches of history a song can look at. */
export const ERAS = [
  { id: 'antigua', name: 'Antigüedad', from: -1500, to: 800 },
  { id: 'medieval', name: 'Edad Media y Renacimiento', from: 800, to: 1600 },
  { id: 'moderna', name: 'De 1600 a 1900', from: 1600, to: 1900 },
  { id: 'xx1', name: 'De 1900 a 1960', from: 1900, to: 1960 },
  { id: 'xx2', name: 'De 1960 a 2000', from: 1960, to: 2000 },
  { id: 'hoy', name: 'Del 2000 a hoy', from: 2000, to: 2026 },
];

/** Methods the composer really applies. The others are read and tried by hand. */
export const HOOKS = new Set('motivo secuencia pregunta arco pentatonica gancho contraste aaba sonata variaciones rondo crescendo ruptura canon llamada heterofonia entrelazado ostinato polirritmia euclides impar isorritmo fase aditivo prestamo modal bordon rearmonizar serie azar limite contrario restar contrapunto'.split(' '));
export const usableMethods = () => METHODS.filter((m) => HOOKS.has(m.hook));

const ENERGY = { calma: 0.2, solemne: 0.3, tristeza: 0.3, misterio: 0.35, nostalgia: 0.4, elegancia: 0.45, pasion: 0.6, esperanza: 0.6, tension: 0.7, orgullo: 0.7, alegria: 0.8, rabia: 0.95, euforia: 0.95 };

/** How well a style answers a wish, higher is better. */
export function fits(style, want) {
  let s = 0;
  if (want.mood) s += style.moods[0] === want.mood ? 3 : style.moods.includes(want.mood) ? 2.4 : -1.5;
  if (want.region) s += PLACES[style.place][3] === want.region ? 5 : -6;
  if (want.place) s += style.place === want.place ? 6 : -5;
  const era = ERAS.find((e) => e.id === want.era);
  // A tradition that is still alive counts most for the time it was born in.
  if (era) s += style.from >= era.from && style.from < era.to ? 4 : style.from < era.to && style.to > era.from ? 0.6 : -6;
  const energy = want.energy ?? (want.mood ? ENERGY[want.mood] : null);
  if (energy !== null && energy !== undefined) s += 1.5 - 4 * Math.abs(style.energy - energy);
  for (const id of want.instruments ?? []) s += [...style.lead, ...style.comp, ...style.bass].includes(id) ? 2.5 : 0;
  return s;
}

/** Styles in the order they answer a wish. */
export const stylesFor = (want) => STYLES.map((style) => ({ style, score: fits(style, want) })).sort((a, b) => b.score - a.score);

const pitched = (id) => { const x = instrumentById(id); return x && x.hi > 0 && !x.sound.startsWith('d:'); };
const MINOR = new Set(['aeolian', 'dorian', 'phrygian', 'harmonicMinor', 'minorPentatonic', 'blues', 'locrian']);

/** Five notes that never rub: the tonic, the third, the fifth and the two that sit farthest from them. */
function fiveOf(steps) {
  if (steps.length <= 5) return steps;
  const third = steps.find((s) => s === 3 || s === 4) ?? steps[2];
  const wish = third === 3 ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9];
  const five = wish.filter((s) => steps.includes(s));
  return five.length >= 4 ? five : steps.filter((_, i) => i % 7 !== 1 && i % 7 !== 5);
}

/** Third of a scale: minor, major or, between keys, whatever its nearest mode says. */
export function isMinor(scale) {
  const { steps } = seatScale(scale.cents);
  if (steps.includes(3) !== steps.includes(4)) return steps.includes(3);
  return MINOR.has(scale.mode);
}
const tonicOf = (prog) => prog.find((r) => /^i(?![iv])/i.test(r));
const minorProg = (prog) => { const t = tonicOf(prog); return t ? t[0] === 'i' : null; };

/**
 * Decide everything a song needs before writing a note.
 * @param {{ mood?:string, style?:string, era?:string, region?:string, place?:string, energy?:number, instruments?:string[], method?:string, scale?:string, rhythm?:string, key?:number, bpm?:number, seed?:number }} want
 */
export function planOf(want = {}) {
  const seed = want.seed ?? 1;
  const random = rngFrom(seed * 7919 + 13);
  const ranked = stylesFor(want);
  const best = ranked[0].score;
  // Close answers take turns, so the same wish does not always give the same song.
  const near = ranked.filter((x) => x.score > best - 1.6).slice(0, 7);
  const style = styleById(want.style) ?? near[Math.floor(random() * near.length)].style;
  const method = methodById(want.method) ?? null;
  const hook = method && HOOKS.has(method.hook) ? method.hook : null;
  const energy = clamp((want.energy ?? (want.mood ? (ENERGY[want.mood] + style.energy) / 2 : style.energy)) , 0, 1, 0.5);

  // Scale and chords have to agree on the third.
  let scale = scaleById(want.scale) ?? scaleById(pick(random, style.scales));
  const minor = isMinor(scale);
  const suits = (list) => (list ?? []).filter((p) => { const m = minorProg(p); return m === null || m === minor || scale.family === 'afroamericana'; });
  // Music without chord changes has no third to agree on: its one chord follows the scale, never the other way round.
  const still = [...style.chords.a, ...(style.chords.b ?? [])].every((p) => p.length === 1 && /^i$/i.test(p[0]));
  let options = still ? [[minor ? 'i' : 'I']] : suits(style.chords.a);
  if (!options.length && !want.scale) {
    const other = style.scales.map(scaleById).filter((s) => style.chords.a.some((p) => minorProg(p) === isMinor(s)));
    if (other.length) { scale = pick(random, other); options = style.chords.a.filter((p) => minorProg(p) === isMinor(scale)); }
    else { options = style.chords.a; scale = SCALES.find((s) => s.id === (minorProg(options[0]) ? 'menor' : 'mayor')); }
  }
  if (!options.length) options = [isMinor(scale) ? ['i', 'VI', 'III', 'VII'] : ['I', 'vi', 'IV', 'V']];
  const a = pick(random, options);
  const second = (still ? [] : style.chords.b ?? []).filter((p) => { const m = minorProg(p); return m === null || m === isMinor(scale) || scale.family === 'afroamericana'; });
  const b = second.length ? pick(random, second) : a.length > 1 ? [...a.slice(Math.ceil(a.length / 2)), ...a.slice(0, Math.ceil(a.length / 2))] : a;

  let rhythm = rhythmById(want.rhythm) ?? rhythmById(style.rhythms.length ? pick(random, style.rhythms) : null) ?? null;
  if (hook === 'impar') {
    // An uneven rhythm of the tradition when it has one; otherwise one from elsewhere, which the song declares.
    const uneven = RHYTHMS.filter((r) => [5, 7, 9, 11, 13].includes(r.pulses) && r.bpm[1] > 90);
    const own = uneven.filter((r) => ['propio', 'comun', 'herencia'].includes(tieOf(style, 'rhythm', r.id).tie));
    rhythm = pick(random, own.length ? own : uneven);
  }
  const span = rhythm && !want.bpm ? [Math.max(style.bpm[0], 40), style.bpm[1]] : style.bpm;
  const lean = clamp(0.5 + (energy - style.energy) * 0.8 + (random() - 0.5) * 0.4, 0, 1);
  let felt = want.bpm ?? Math.round(span[0] + (span[1] - span[0]) * lean);
  if (hook === 'contrario' && !want.bpm) felt = Math.round(felt * (style.energy > 0.5 ? 0.6 : 1.5));
  // Fast uneven steps are counted by the pulse; the tempo of the rhythm itself wins there.
  if (rhythm && !want.bpm && (rhythm.bpm[0] > felt * 1.25 || rhythm.bpm[1] < felt * 0.8)) felt = Math.round(rhythm.bpm[0] + (rhythm.bpm[1] - rhythm.bpm[0]) * lean);
  const seat = rhythm ? seatRhythm(rhythm, felt) : { grain: 1, bpm: clamp(felt, 45, 200), steps: 16 };
  let bar = seat.steps;
  while (bar < 12) bar *= 2;
  while (bar > 24 && bar % 2 === 0) bar /= 2;

  // The band: asked instruments first, then the ones of the style.
  const asked = (want.instruments ?? []).map(instrumentById).filter(Boolean);
  const askedPitched = asked.filter((x) => pitched(x.id));
  const usual = (list) => list.filter(pitched).map(instrumentById);
  const leads = usual(style.lead);
  const comps = usual(style.comp);
  const shuffled = [...leads].sort(() => random() - 0.5);
  const lead = askedPitched.find((x) => x.hi >= 64) ?? shuffled[0] ?? instrumentById('piano');
  const comp = askedPitched.find((x) => x !== lead) ?? comps.find((x) => x !== lead) ?? comps[0] ?? null;
  // The second voice is somebody else whenever the style has one to spare.
  const other = (x) => x !== lead && x !== comp;
  const second2 = askedPitched.find((x) => other(x) && x.hi >= 64) ?? shuffled.find(other) ?? comps.find(other) ?? shuffled.find((x) => x !== lead) ?? comp ?? lead;
  const bass = askedPitched.find((x) => x.lo < 40 && x !== lead && x !== comp) ?? usual(style.bass)[0] ?? null;

  const shapes = { aaba: 'aaba', sonata: 'sonata', variaciones: 'variaciones', rondo: 'rondo', crescendo: 'crescendo', aditivo: 'proceso', fase: 'proceso', llamada: 'llamada' };
  const { steps } = seatScale(scale.cents);
  const form = FORMS[shapes[hook]] ? shapes[hook] : style.form;
  const key = want.key ?? pick(random, [0, 2, 4, 5, 7, 9, 10]);
  const fix = want.fix ?? {};
  const keep = (id, other) => (id === undefined ? other : instrumentById(id) ?? null);
  return { want, seed, ideas: want.ideas ?? seed, style, method, hook, energy, scale, steps: hook === 'limite' || hook === 'pentatonica' ? fiveOf(steps) : steps, chords: fix.chords ?? { a, b }, rhythm, felt, seat, bar, lead: keep(fix.lead, lead), second: keep(fix.second, second2), comp: keep(fix.comp, comp), bass: keep(fix.bass, bass), percussion: asked.filter((x) => x.sound.startsWith('d:')), form: FORMS[fix.form] ? fix.form : form, key, texture: hook === 'bordon' ? 'drone' : hook === 'heterofonia' ? 'hetero' : ['contrapunto', 'canon', 'serie'].includes(hook) ? 'poly' : style.texture };
}

/** A wish that gives this plan back, so one thing can change while the rest stays. */
export const lock = (plan) => ({
  ...plan.want, style: plan.style.id, method: plan.method?.id, scale: plan.scale.id, rhythm: plan.rhythm?.id, key: plan.key, bpm: plan.felt, energy: plan.energy, seed: plan.seed, ideas: plan.ideas,
  fix: { chords: plan.chords, lead: plan.lead.id, second: plan.second?.id ?? null, comp: plan.comp?.id ?? null, bass: plan.bass?.id ?? null, form: plan.form },
});

// ---------- chords ----------

const NUMERAL = /^([b#]?)(iii|ii|iv|i|vii|vi|v|III|II|IV|I|VII|VI|V)(.*)$/;
const DEGREE = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };
const SUFFIX = { '': null, 7: null, maj7: 'maj7', 5: 'five', 6: null, o: 'dim', h: 'halfdim', add9: null, 9: null, 'maj9': 'maj7', sus4: 'sus4', sus2: 'sus2', '+': 'aug' };

/** One written numeral as a chord on a key. `dark` lowers the second degree, as flamenco and freygish do. */
export function chordOf(numeral, { key, minor, dark }) {
  const m = NUMERAL.exec(numeral);
  if (!m) throw new Error(`Unknown chord ${numeral}`);
  const [, accidental, roman, tail] = m;
  const degree = DEGREE[roman.toLowerCase()];
  const major = [0, 2, 4, 5, 7, 9, 11];
  const low = [0, 2, 3, 5, 7, 8, 10];
  const upper = roman === roman.toUpperCase();
  let step = minor || dark ? low[degree] : major[degree];
  if (dark && degree === 1) step = 1;
  if (accidental === 'b') step = major[degree] - 1;
  if (accidental === '#') step = major[degree] + 1;
  let quality = SUFFIX[tail];
  if (!quality) quality = tail === '7' ? (upper ? 'seven' : 'min7') : tail === '9' ? (upper ? 'seven' : 'min7') : tail === 'add9' ? (upper ? 'add9' : 'madd9') : tail === '6' ? (upper ? 'maj' : 'min') : upper ? 'maj' : 'min';
  return { root: pc(key + step), quality, bass: null };
}

export const lookOf = (plan) => {
  const tonic = tonicOf([...plan.chords.a, ...plan.chords.b]);
  const minor = tonic ? tonic[0] === 'i' : isMinor(plan.scale);
  const { steps } = seatScale(plan.scale.cents);
  return { key: plan.key, minor, dark: steps.includes(1) && !steps.includes(2) };
};
