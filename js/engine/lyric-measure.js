// Judges a lyric with numbers taken from the words themselves. The language model that wrote it is never asked for its opinion.
import { hear, rhymes, wordsOf } from './sounds-of-words.js';
import { notesOf, STEPS_PER_BAR } from '../project.js';
import { sectionKey } from '../lyrics.js';

const plain = (s) => String(s).normalize('NFC').toLowerCase().normalize('NFD').replace(/[\u0300\u0301\u0302\u0308]/g, '').normalize('NFC');

// Worn-out phrases and the pictures that machine-written lyrics fall into. Own list, compared without accents.
const WORN = {
  es: ['corazon roto', 'corazon partido', 'luz de la luna', 'bajo la luna', 'luces de neon', 'neon', 'fuego en la piel', 'fuego en mi', 'mar de lagrimas', 'rios de lagrimas', 'hasta el infinito', 'para siempre jamas', 'eres mi todo', 'mi razon de vivir', 'sin ti no soy', 'sin ti no puedo', 'volar alto', 'tocar el cielo', 'tocar las estrellas', 'alcanzar las estrellas', 'susurros del viento', 'el viento susurra', 'eco', 'ecos', 'susurro', 'susurros', 'sombras', 'sombra', 'destellos', 'vacio en', 'un nuevo amanecer', 'hoja en blanco', 'laberinto', 'danza de', 'baile de sombras', 'entre sombras', 'en la oscuridad', 'luz en la oscuridad', 'el destino', 'almas gemelas', 'alma en pena', 'tormenta interior', 'cicatrices', 'cenizas', 'nada es para siempre', 'contra viento y marea', 'el tiempo vuela', 'cada latido', 'latidos del corazon', 'melodia del alma', 'versos rotos', 'suenos rotos', 'alas rotas', 'tejiendo', 'tapiz'],
  en: ['broken heart', 'heart of gold', 'neon', 'city lights', 'shattered', 'echoes', 'echo', 'shadows', 'whispers', 'whisper in the', 'in the dark', 'through the night', 'dancing in the', 'chasing dreams', 'chasing shadows', 'set me free', 'touch the sky', 'reach for the stars', 'like a fire', 'burning desire', 'hold me tight', 'by my side', 'forever and ever', 'end of time', 'you complete me', 'meant to be', 'lost without you', 'tears fall', 'like rain', 'against all odds', 'fading light', 'tapestry', 'symphony of', 'electric', 'midnight sky', 'endless night', 'broken wings', 'scars', 'ashes', 'rise again', 'embers', 'labyrinth'],
  he: ['לב שבור', 'לנצח נצחים', 'עד הסוף', 'אור בקצה המנהרה', 'כוכבים בשמיים', 'אש בלב', 'אש בוערת', 'לילה אפל', 'ים של דמעות', 'את כל עולמי', 'אתה כל עולמי', 'בלעדייך אני לא', 'בלעדיך אני לא', 'לגעת בשמיים', 'לחישות', 'הדים', 'צללים', 'צלקות', 'אורות העיר', 'ניאון', 'חלומות שבורים', 'הזמן עובר', 'גורל', 'כנפיים שבורות'],
};
// Big words that say little by themselves.
const VAGUE = {
  es: 'amor alma corazon vida dolor tiempo destino sueno suenos libertad felicidad tristeza esperanza soledad pasion eternidad infinito mundo universo sentimiento sentimientos emocion emociones verdad oscuridad silencio olvido ilusion memoria recuerdo recuerdos paz magia deseo miedo fe esencia existencia',
  en: 'love heart soul life pain time destiny dream dreams freedom happiness sadness hope loneliness passion eternity infinite world universe feeling feelings emotion emotions truth darkness silence memory memories peace magic desire fear faith forever essence',
  he: 'אהבה לב נשמה חיים כאב זמן גורל חלום חלומות חופש אושר עצב תקווה בדידות תשוקה נצח עולם יקום רגש רגשות אמת חושך שקט זיכרון זכרונות שלום קסם רצון פחד אמונה',
};
const VAGUE_SETS = Object.fromEntries(Object.entries(VAGUE).map(([k, v]) => [k, new Set(v.split(' '))]));
const FILLERS = {
  es: new Set('el la los las un una unos unas de del a al en con por para sin y e o u que se me te le lo nos les mi tu su mis tus sus si no ni como pero mas ya es son fue era estoy estas esta soy eres yo ella nosotros cuando donde porque todo toda muy hay he has ha este esto ese eso'.split(' ')),
  en: new Set("a an the of to in on at for from with and or but as is are was were be been am it its i'm my your his her our their me him them us that this than if so i you he she we they do does don't not no all when where there here just what".split(' ')),
  he: new Set('את של על עם אל כי לא גם או אם זה מה אני אתה היא הוא אנחנו הם לי לך יש אין כל רק עוד כבר'.split(' ')),
};
const contentOf = (line, lang) => wordsOf(line).map(plain).filter((w) => w.length > 1 && !FILLERS[lang]?.has(w));

/** Worn phrases found in a line. */
export function wornIn(line, lang) {
  const text = ` ${wordsOf(line).map(plain).join(' ')} `;
  return (WORN[lang] ?? []).filter((x) => text.includes(` ${plain(x)}`));
}

const near = (value, wanted, slack) => Math.max(0, 1 - Math.max(0, Math.abs(value - wanted) - slack * 0.5) / Math.max(2, wanted * 0.4));

/**
 * Phrases of the sung melody of a section: [{ notes, strong: [0|1…] }]. A rest of a quarter note ends a phrase.
 * `strong` marks the notes that fall on a beat or are held.
 */
export function melodyPhrases(p, label, voice = null) {
  const track = voice ?? p.tracks.find((t) => t.kind === 'voice')?.id ?? p.tracks.find((t) => t.type === 'synth' && /voz|melod/i.test(t.name))?.id;
  const pattern = Object.values(p.patterns).find((x) => sectionKey(x.label) === sectionKey(label) && notesOf(x, track).length);
  if (!track || !pattern) return [];
  const notes = [...notesOf(pattern, track)].sort((a, b) => a.step - b.step || b.pitch - a.pitch).filter((n, i, all) => !i || n.step - all[i - 1].step >= 0.5);
  const phrases = [];
  let end = -Infinity;
  for (const n of notes) {
    if (n.step - end >= 4 || !phrases.length) phrases.push({ from: n.step, notes: 0, strong: [] });
    const f = phrases.at(-1);
    f.notes++;
    f.strong.push(Number(n.step % 4 < 0.5 || n.length >= 4));
    end = Math.max(end, n.step + n.length);
  }
  return phrases.filter((f) => f.notes > 1).slice(0, 16).map(({ from, ...f }) => ({ ...f, bar: Math.floor(from / STEPS_PER_BAR) }));
}

/** Share of a line's stresses that fall on strong notes, counting only the syllables that have a note. */
export function stressFit(stress, strong) {
  const n = Math.min(stress.length, strong.length);
  let hits = 0;
  let all = 0;
  for (let i = 0; i < n; i++) if (stress[i]) { all++; hits += strong[i]; }
  return all ? hits / all : 0.5;
}

/** Four words in a row that already appear in something written before. */
export function copiedFrom(line, written, lang, size = 4) {
  const w = wordsOf(line).map(plain);
  if (w.length < size) return false;
  const old = written.map((t) => ` ${wordsOf(t).map(plain).join(' ')} `);
  for (let i = 0; i + size <= w.length; i++) {
    const run = ` ${w.slice(i, i + size).join(' ')} `;
    if (old.some((t) => t.includes(run))) return true;
  }
  return false;
}

/** Is the line in the language that was asked for? Cheap check by letters and common words. */
export function inLanguage(text, lang) {
  const letters = String(text).match(/\p{L}/gu) ?? [];
  if (!letters.length) return false;
  const hebrew = letters.filter((c) => /[\u05d0-\u05ea]/.test(c)).length / letters.length;
  if (lang === 'he') return hebrew > 0.9;
  if (hebrew > 0.02 || letters.some((c) => /[^\p{Script=Latin}]/u.test(c))) return false;
  const words = wordsOf(text).map(plain);
  const mine = words.filter((w) => FILLERS[lang].has(w)).length;
  const other = words.filter((w) => FILLERS[lang === 'es' ? 'en' : 'es'].has(w) && !FILLERS[lang].has(w)).length;
  return other <= Math.max(1, mine);
}

const WEIGHTS = { syllables: 0.26, rhyme: 0.22, stress: 0.1, hook: 0.12, fresh: 0.12, own: 0.08, concrete: 0.1 };
export const MEASURES = { syllables: 'Sílabas', rhyme: 'Rima', stress: 'Acentos', hook: 'Gancho', fresh: 'Sin tópicos', own: 'Originalidad', concrete: 'Imágenes concretas' };

/**
 * Measure one section.
 * @param {string[]} lines
 * @param {{ lang?: string, targets?: number[]|number, phrases?: object[], chorus?: boolean, written?: string[] }} o
 *   targets: syllables wanted per line. phrases: from melodyPhrases. written: other lyrics it must not repeat.
 * @returns {{ score: number, parts: Record<string, number>, lines: object[], sure: boolean }}
 */
export function measureLyric(lines, { lang = 'es', targets = null, phrases = [], chorus = false, written = [] } = {}) {
  const heard = lines.map((l) => hear(l, lang));
  const wanted = heard.map((_, i) => phrases[i % (phrases.length || 1)]?.notes ?? (Array.isArray(targets) ? targets[i % targets.length] : targets));
  const plainLines = lines.map((l) => wordsOf(l).map(plain).join(' '));
  const seen = new Set();
  const rows = heard.map((h, i) => {
    const faults = [];
    const again = seen.has(plainLines[i]); // a line that comes back on purpose is not a poor rhyme
    seen.add(plainLines[i]);
    let best = 0;
    let mate = -1;
    for (const d of [1, 2, 3, -1, -2, -3]) {
      const other = heard[i + d];
      if (!other) continue;
      let r = rhymes(h.end, other.end);
      if (r === 0.25 && plainLines[i] === plainLines[i + d]) r = 0.8;
      if (Math.abs(d) === 3) r *= 0.8;
      if (r > best) { best = r; mate = i + d; }
    }
    const count = wanted[i] ? near(h.syllables, wanted[i], 1) : null;
    if (wanted[i] && Math.abs(h.syllables - wanted[i]) > 1) faults.push({ id: 'syllables', text: `${h.syllables} sílabas, mejor ${wanted[i]}` });
    const worn = wornIn(h.text, lang);
    if (worn.length) faults.push({ id: 'fresh', text: `Frase muy usada: «${worn[0]}»` });
    const copied = copiedFrom(h.text, written, lang);
    if (copied) faults.push({ id: 'own', text: 'Repite algo que ya tienes escrito' });
    if (!inLanguage(h.text, lang)) faults.push({ id: 'language', text: 'No está en el idioma pedido' });
    const content = contentOf(h.text, lang);
    const vague = content.filter((w) => VAGUE_SETS[lang]?.has(w)).length;
    const fit = phrases.length ? stressFit(h.stress, phrases[i % phrases.length].strong) : null;
    if (fit !== null && fit < 0.4) faults.push({ id: 'stress', text: 'Los acentos caen fuera de los golpes de la melodía' });
    return { text: h.text, syllables: h.syllables, wanted: wanted[i] ?? null, stress: h.stress, end: h.end?.last ?? '', count, rhyme: again ? 0.8 : best, mate, worn: worn.length, copied, vague: content.length ? vague / content.length : 0, fit, sure: h.sure, faults };
  });
  // Every other line may stay loose (ABCB), but nothing rhyming at all is a fault.
  const rhymed = rows.map((r) => r.rhyme).sort((a, b) => b - a);
  const half = rhymed.slice(0, Math.max(2, Math.ceil(rows.length / 2)));
  const rhyme = rows.length > 1 ? 0.8 * avg(half) + 0.2 * avg(rhymed) : 0.5;
  for (const [i, r] of rows.entries()) if (rows.length > 1 && r.rhyme < 0.2 && rows[r.mate]?.rhyme !== 1 && i % 2) r.faults.push({ id: 'rhyme', text: 'No rima con ningún verso cercano' });
  const parts = {
    syllables: rows.some((r) => r.count !== null) ? avg(rows.map((r) => r.count ?? 1)) : evenness(rows.map((r) => r.syllables)),
    rhyme,
    stress: rows.some((r) => r.fit !== null) ? avg(rows.map((r) => r.fit ?? 0.5)) : swing(rows),
    hook: hook(plainLines, chorus),
    fresh: Math.max(0, 1 - (rows.reduce((s, r) => s + r.worn, 0) / rows.length) * 2),
    own: Math.max(0, 1 - (rows.filter((r) => r.copied).length / rows.length) * 2),
    concrete: Math.max(0, Math.min(1, 1.15 - avg(rows.map((r) => r.vague)) * 2.6)),
  };
  let score = Object.entries(WEIGHTS).reduce((s, [k, w]) => s + w * parts[k], 0);
  // One thing done badly pulls the whole down: a perfect rhyme does not make up for a borrowed phrase.
  score *= 0.7 + 0.3 * Math.min(...Object.values(parts).map((v) => Math.min(1, v * 1.4)));
  const foreign = rows.filter((r) => r.faults.some((f) => f.id === 'language')).length / rows.length;
  score *= 1 - 0.8 * foreign;
  return { score: Math.round(score * 100), parts, lines: rows, sure: rows.every((r) => r.sure) };
}

const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
/** Lines of similar length, two by two, when nobody said how long they should be. */
function evenness(counts) {
  if (counts.length < 2) return 0.6;
  const steps = counts.slice(0, -1).map((c, i) => Math.min(Math.abs(c - counts[i + 1]), Math.abs(c - (counts[i + 2] ?? c + 9))));
  return Math.max(0, 1 - avg(steps) / 5);
}
/** Without a melody: neighbouring lines that carry their stresses in the same places sing to the same tune. */
function swing(rows) {
  const pairs = rows.slice(0, -1).map((r, i) => {
    const o = [rows[i + 1], rows[i + 2]].filter(Boolean).map((x) => {
      const n = Math.min(r.stress.length, x.stress.length);
      let same = 0;
      for (let k = 0; k < n; k++) same += Number(r.stress[k] === x.stress[k]);
      return n ? same / Math.max(r.stress.length, x.stress.length) : 0;
    });
    return Math.max(...o);
  });
  return pairs.length ? Math.min(1, avg(pairs) * 1.15) : 0.5;
}
/** A chorus needs something that comes back; a verse should not say the same twice. */
function hook(lines, chorus) {
  const repeated = lines.filter((l, i) => l && lines.some((o, j) => j !== i && o === l)).length / lines.length;
  const words = lines.map((l) => l.split(' '));
  const starts = words.filter((w, i) => w.length > 2 && words.some((o, j) => j !== i && o.slice(0, 3).join(' ') === w.slice(0, 3).join(' '))).length / lines.length;
  if (!chorus) return Math.max(0, 1 - repeated * 1.5);
  const amount = Math.max(repeated, starts * 0.85);
  return amount < 0.2 ? 0.35 + amount : amount > 0.75 ? 0.7 : 1;
}

/** One figure for the whole lyric. The chorus counts double: it is what people remember. */
export function measureSong(sections) {
  const all = sections.map((s) => ({ w: s.chorus ? 2 : 1, score: s.measure.score }));
  return Math.round(all.reduce((s, x) => s + x.w * x.score, 0) / Math.max(1, all.reduce((s, x) => s + x.w, 0)));
}
