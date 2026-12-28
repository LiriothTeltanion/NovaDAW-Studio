// The atlas composer: from a wish to whole songs, scored and explained. Runs in the page, without models or graphics card.
import { instrumentById } from './atlas/instruments.js';
import { originNotes, tieOf } from './atlas/kinship.js';
import { methodById } from './atlas/methods.js';
import { PLACES } from './atlas/places.js';
import { rhythmById, RHYTHMS } from './atlas/rhythms.js';
import { scaleById, SCALES } from './atlas/scales.js';
import { MOODS, STYLES, styleById } from './atlas/styles.js';
import { CHANGES } from './composer/melody.js';
import { flatten, measure, tuneOf } from './composer/measure.js';
import { ERAS, HOOKS, lock, pick, planOf, stylesFor, usableMethods } from './composer/plan.js';
import { compareSongs, TRAITS, traitsOf } from './composer/traits.js';
import { writeSong } from './composer/write.js';
import { rngFrom } from './rand.js';
import { KEY_LETTERS, KEY_SOLFEGE } from './theory.js';

export { compareSongs, ERAS, measure, stylesFor, TRAITS, traitsOf, usableMethods };

/** One song from a wish. */
export function compose(want = {}) {
  const plan = planOf(want);
  const { project, story } = writeSong(plan);
  const score = measure(project);
  return { project, plan, story, score, why: explain(plan, story), origins: originNotes(plan) };
}

const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const listed = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] ?? '');

/** A scale after its key, as it is said aloud: «en Re menor», «en Sol dórico», «en La, con el maqam Rast». */
export function sayScale(scale, key) {
  const note = KEY_SOLFEGE[key];
  const name = scale.name.replace(/ \(.*\)$/, '');
  if (scale.id === 'menor') return `en ${note} menor`;
  if (scale.id === 'armonica' || scale.id === 'melodica') return `en ${note} menor, con la escala ${scale.id === 'armonica' ? 'armónica' : 'melódica'}`;
  if (scale.id === 'mayor' || scale.family === 'modal') return `en ${note} ${lower(name)}`;
  if (/^(Maqam|Makam|Dastgah|Raga|Qenet|Modo) /.test(name)) return `en ${note}, con el ${lower(name)}`;
  if (/^(Pentatónica|Escala|Octatónica|Hexatónica|Frigia|Doble) /.test(name)) return `en ${note}, con la ${lower(name)}`;
  return `en ${note}, con la escala «${name}»`;
}

/** Why this proposal: where it comes from, what its tune does and where it goes. Short sentences, to be read aloud. */
export function explain(plan, story) {
  const { style, scale, rhythm, lead, key, method } = plan;
  // Two ways of coming back, and never two about the same thing: «un poco más aguda y más aguda» says nothing.
  const about = (c) => (['arriba', 'abajo', 'tercera'].includes(c) ? 'altura' : c);
  const done = story.changes.filter((c, i, l) => CHANGES[c] && c !== 'igual' && c !== 'aire' && l.findIndex((o) => about(o) === about(c)) === i).slice(0, 2).map((c) => CHANGES[c].name);
  const top = story.parts.reduce((a, b) => (b.power > a.power ? b : a));
  const place = PLACES[style.place][0].replace(/ \(.*\)$/, '');
  const clock = plan.bpm && Math.abs(plan.felt - plan.bpm) > 1 ? ` (el reloj de la app marca ${Math.round(plan.bpm)})` : '';
  const idea = story.row ? 'una serie de doce notas que reaparece transformada' : `una idea de ${story.motif.length} notas que vuelve ${done.length ? listed(done) : 'una y otra vez'}`;
  return [
    `${style.name}${style.name.includes(place) ? '' : ` (${place})`} ${sayScale(scale, key)}, a ${Math.round(plan.felt)} pulsos por minuto${clock}${rhythm ? `, con el ritmo «${rhythm.name}»` : ''}.`,
    `Melodía para ${lower(lead.name)}: ${idea}.`,
    method && HOOKS.has(method.hook) ? `Usa el método «${method.name}».` : '',
    `El momento más intenso es ${/^[A-Z]$/.test(top.label) ? `la parte ${top.label}` : `«${top.label}»`}.`,
  ].filter(Boolean).join(' ');
}

/**
 * Several different answers to one wish, best first. Each one is the best of a handful of attempts.
 * @returns {ReturnType<typeof compose>[]}
 */
export function propose(want = {}, { count = 3, tries = 6 } = {}) {
  const seed = want.seed ?? 1;
  const styles = want.style ? [want.style] : stylesFor(want).slice(0, Math.max(count + 1, 4)).map((x) => x.style.id);
  const random = rngFrom(seed * 31 + 5);
  const out = [];
  const taken = new Set();
  for (let slot = 0; slot < count; slot++) {
    const style = want.style ?? styles[(slot + (seed % 2)) % styles.length];
    let best = null;
    for (let t = 0; t < tries; t++) {
      const song = compose({ ...want, style, seed: Math.floor(random() * 1e6) + 1 });
      // Same style: ask for another scale, lead or chords so the proposals can be told apart.
      const sign = [style, song.plan.lead.id, song.plan.scale.id, song.plan.chords.a.join(' ')].join('|');
      const near = [...taken].filter((x) => x.split('|').filter((y, i) => y === sign.split('|')[i]).length >= 3).length;
      const value = song.score.total - near * 9;
      if (!best || value > best.value) best = { ...song, value, sign };
    }
    taken.add(best.sign);
    out.push(best);
  }
  return out.sort((a, b) => b.value - a.value).map(({ value: _, sign: __, ...song }) => song);
}

/** What can change in a proposal while everything else stays. */
export const VARIATIONS = {
  melodia: { name: 'Otra melodía', text: 'Mismos acordes y misma banda, otra idea.' },
  armonia: { name: 'Otros acordes', text: 'La misma idea sobre otra cadena de acordes del estilo.' },
  banda: { name: 'Otra banda', text: 'Cambia quién canta y quién acompaña.' },
  ritmo: { name: 'Otro ritmo', text: 'Otro ritmo de la misma tradición. Si no hay más, uno pariente, y te lo dice.' },
  menos: { name: 'Más íntima', text: 'Menos energía y más despacio.' },
  mas: { name: 'Más grande', text: 'Más energía y un poco más rápida.' },
};

/** Other rhythms a song can take: the ones of its tradition or, when there is none, relatives that the song will declare. */
function otherRhythms({ style, rhythm: now }) {
  if (!now) return [];
  const fits = (r) => r.id !== now.id && (r.family === now.family || r.place === style.place);
  const own = RHYTHMS.filter((r) => r.id !== now.id && (style.rhythms.includes(r.id) || (fits(r) && ['propio', 'comun'].includes(tieOf(style, 'rhythm', r.id).tie))));
  return (own.length ? own : RHYTHMS.filter(fits)).map((r) => r.id);
}

/** Whether a variation has anything to offer this song. */
export const canVary = (song, what) => what !== 'ritmo' || otherRhythms(song.plan).length > 0;

/** A proposal with one thing changed. `turn` gives another answer each time. */
export function vary(song, what, turn = 1) {
  const base = lock(song.plan);
  const random = rngFrom(song.plan.seed * 17 + turn * 101 + what.length);
  const { style } = song.plan;
  if (what === 'melodia') base.ideas = song.plan.ideas + turn * 977;
  if (what === 'armonia') {
    const { fix, ...rest } = base;
    for (let k = 0; k < 24; k++) {
      const other = planOf({ ...rest, seed: song.plan.seed + turn * 13 + k, ideas: base.ideas });
      if (other.chords.a.join() !== song.plan.chords.a.join() || k === 23) { base.fix = { ...fix, chords: other.chords }; break; }
    }
    // A style with a single chain keeps it and turns it round instead.
    if (base.fix.chords.a.join() === song.plan.chords.a.join()) base.fix.chords = { a: song.plan.chords.b, b: song.plan.chords.a };
  }
  if (what === 'banda') {
    const pool = [...new Set([...style.lead, ...style.comp, ...STYLES.filter((s) => s.place === style.place).flatMap((s) => s.lead)])].filter((id) => { const x = instrumentById(id); return x.hi >= 64 && !x.sound.startsWith('d:'); });
    const others = pool.filter((id) => id !== song.plan.lead.id);
    const lead = others.length ? pick(random, others) : song.plan.lead.id;
    base.fix = { ...base.fix, lead, second: song.plan.lead.id };
    base.instruments = undefined;
  }
  if (what === 'ritmo') {
    const pool = otherRhythms(song.plan);
    if (pool.length) { base.rhythm = pick(random, pool); base.bpm = undefined; }
  }
  if (what === 'menos') { base.energy = Math.max(0.05, song.plan.energy - 0.25); base.bpm = Math.max(40, Math.round(song.plan.felt * 0.86)); }
  if (what === 'mas') { base.energy = Math.min(1, song.plan.energy + 0.25); base.bpm = Math.min(300, Math.round(song.plan.felt * 1.12)); }
  return compose(base);
}

/** A wish nobody would have asked for: mood, corner of the world, method and sometimes a guest from elsewhere. */
export function surprise(seed = Date.now() % 1e6) {
  const random = rngFrom(seed);
  const style = pick(random, STYLES);
  const want = { style: style.id, mood: pick(random, style.moods), seed: 1 + Math.floor(random() * 1e6) };
  if (random() < 0.7) want.method = pick(random, usableMethods()).id;
  if (random() < 0.35) {
    // The guest comes from a style that shares the mood, so the mix has a reason.
    const host = pick(random, STYLES.filter((s) => s !== style && s.moods.includes(want.mood)));
    const guest = host.lead.map(instrumentById).filter((x) => x.hi >= 64 && !x.sound.startsWith('d:') && !x.note.includes('⟦'));
    if (guest.length) want.instruments = [pick(random, guest).id];
  }
  return want;
}

// ---------- context for other tools ----------

/**
 * Musical context of a project or of a wish, for whoever writes or generates next to it. Ids of the atlas, readable names
 * and one plain English line. It carries nothing private: no names of songs, takes or people.
 */
export function musicContext(source) {
  const fromProject = Boolean(source?.tracks);
  const origin = fromProject ? source.atlas : null;
  const plan = fromProject ? null : planOf(source ?? {});
  const style = styleById(origin?.style ?? plan?.style.id) ?? null;
  const rhythm = rhythmById(origin?.rhythm ?? plan?.rhythm?.id) ?? null;
  const method = methodById(origin?.method ?? plan?.method?.id) ?? null;
  const scale = scaleById(origin?.scale ?? plan?.scale.id) ?? SCALES.find((s) => s.mode === source?.mode) ?? null;
  const mood = origin?.mood ?? plan?.want.mood ?? style?.moods[0] ?? null;
  const instruments = (origin?.instruments ?? [plan?.lead, plan?.second, plan?.comp, plan?.bass].filter(Boolean).map((x) => x.id)).map(instrumentById).filter(Boolean);
  const key = fromProject ? source.key : plan.key;
  const bpm = Math.round(fromProject ? source.bpm : plan.seat.bpm);
  const used = instruments.length ? instruments.map((x) => x.english) : fromProject ? [...new Set(source.tracks.map((t) => t.kind))] : [];
  const modeName = (scale?.mode ?? source?.mode ?? 'ionian').replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);
  const era = style && ERAS.find((e) => style.from >= e.from && style.from < e.to);
  return {
    key, keyName: KEY_LETTERS[key], bpm, mood, moodName: MOODS[mood] ?? null,
    style: style && { id: style.id, name: style.name, article: style.article, texture: style.texture },
    era: style && { id: era?.id ?? null, from: style.from, to: style.to },
    place: style && { id: style.place, name: PLACES[style.place][0], region: PLACES[style.place][3] },
    scale: scale && { id: scale.id, name: scale.name, cents: scale.cents, microtonal: scale.micro },
    rhythm: rhythm && { id: rhythm.id, name: rhythm.name, pulses: rhythm.pulses, groups: rhythm.groups, lanes: rhythm.lanes },
    method: method && { id: method.id, name: method.name, what: method.what },
    instruments: instruments.map((x) => ({ id: x.id, name: x.name, english: x.english })),
    text: [style?.article || null, `${KEY_LETTERS[key]} ${modeName}${scale?.micro ? ' with its own tuning' : ''}`, `${bpm} bpm`, rhythm && `${rhythm.id} rhythm (${rhythm.groups})`, used.length && `instruments: ${used.join(', ')}`].filter(Boolean).join('; '),
  };
}

/** Notes of the main tune of a project, for the pictures of the proposals. */
export function tuneLine(project) {
  const { notes, hits } = flatten(project);
  if (!notes.length) return { tune: [], others: [], hits: [], end: 1 };
  const tune = tuneOf(project, notes);
  return { tune: tune.list, others: notes.filter((n) => n.track !== tune.id), hits, end: Math.max(...notes.map((n) => n.end), ...hits.map((h) => h.at + 1)) };
}
