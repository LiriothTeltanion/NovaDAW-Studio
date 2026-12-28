// How words sound when they are sung: syllables, stresses and endings in Spanish, English and Hebrew.
// Spanish follows its spelling rules. English uses a pronouncing dictionary (loaded once, on demand).
// Hebrew without vowel points hides its vowels, so what it returns is an estimate and says so.
import { countSyllables, rhymeKey, syllabify } from '../lyrics.js';

export const wordsOf = (line) => String(line).normalize('NFC').toLowerCase().replace(/[’`]/g, "'").match(/[\p{L}\p{M}][\p{L}\p{M}'"״׳]*/gu) ?? [];

let english = null; // word → { tail, stress }
/** Read the English table. `text` lets tests and the server hand it over; the page fetches it. */
export async function loadEnglish(text = null) {
  if (english) return true;
  const url = new URL('./data/english-sounds.txt', import.meta.url);
  let raw = text;
  if (!raw) try {
    raw = url.protocol === 'file:' ? await (await import('node:fs/promises')).readFile(url, 'utf8') : await fetch(url).then((r) => (r.ok ? r.text() : null));
  } catch { raw = null; }
  if (!raw) return false;
  const table = new Map();
  for (const line of raw.split('\n')) {
    const [tail, stress, words] = line.split('|');
    for (const w of words?.split(' ') ?? []) table.set(w, { tail, stress });
  }
  english = table;
  return true;
}
export const englishReady = () => Boolean(english);

/** Dictionary entry, also for the forms a singer writes: «singin'», «lover's», «walks». */
function englishWord(w) {
  const at = (x) => english?.get(x);
  return at(w) ?? at(w.replace(/'s$/, 's')) ?? at(w.replace(/'s$/, '')) ?? (w.endsWith("in'") ? at(`${w.slice(0, -1)}g`) : undefined) ?? at(w.replace(/'/g, '')) ?? null;
}
// Little words nobody stresses in a melody.
const WEAK = {
  es: new Set('el la los las un una unos unas de del a al en con por para sin y e o u que se me te le lo nos os les mi tu su mis tus sus si ni como pero mas porque cuando'.split(' ')),
  en: new Set("a an the of to in on at for from with and or but as is are was were be been am it its i'm you're my your his her our their me him them us that than if so i you he she we they do does".split(' ')),
  he: new Set('את של על עם אל כי לא גם או אם זה מה'.split(' ')),
};

/** Stress pattern of one word: an array of 0 and 1, one per syllable. */
export function stressOf(word, lang = 'es') {
  const w = wordsOf(word)[0];
  if (!w) return [];
  const weak = WEAK[lang]?.has(w.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) || WEAK[lang]?.has(w);
  if (lang === 'en') {
    const e = englishWord(w);
    const marks = e ? [...e.stress].map(Number) : Array(Math.max(1, countSyllables(w, 'en'))).fill(0).map((_, i, a) => Number(i === Math.max(0, a.length - 2)));
    return weak && marks.length === 1 ? [0] : marks;
  }
  if (lang === 'he') {
    const n = Math.max(1, countSyllables(w, 'he'));
    return Array.from({ length: n }, (_, i) => Number(!weak && i === n - 1)); // most Hebrew words lean on the last one
  }
  const syl = syllabify(w);
  if (weak) return syl.map(() => 0);
  let at = syl.findIndex((s) => /[áéíóú]/.test(s));
  if (at < 0) at = syl.length === 1 || /[^aeiouns]$/.test(w) ? syl.length - 1 : syl.length - 2;
  return syl.map((_, i) => Number(i === at));
}

const OPEN = /^[aeiouáéíóúü]/;
/**
 * Everything the tools need to know about a line.
 * @returns {{ text, words, syllables, stress: number[], end: { full, soft, last } | null, sure: boolean }}
 */
export function hear(text, lang = 'es') {
  const words = wordsOf(text);
  const last = words.at(-1);
  if (!last) return { text, words, syllables: 0, stress: [], end: null, sure: true };
  let stress = [];
  let sure = lang === 'es';
  if (lang === 'es') {
    words.forEach((w, i) => {
      const s = stressOf(w, 'es');
      const before = words[i - 1];
      // «la arena» sings as one: joined vowels share a syllable, and the stress wins.
      if (before && /([aeiouáéíóúü]|[^aeiou]y|^y)$/.test(before) && OPEN.test(w.replace(/^h/, '')) && !/^h?[iu][eao]/.test(w) && stress.length) stress[stress.length - 1] = Math.max(stress.at(-1), s.shift());
      stress.push(...s);
    });
  } else {
    stress = words.flatMap((w) => stressOf(w, lang));
    if (lang === 'en') sure = words.every((w) => englishWord(w));
  }
  return { text, words, syllables: stress.length, stress, end: endingOf(last, lang), sure };
}

/** The end of a word as it rhymes: { full: exact sound, soft: only the vowels, last: the word }. */
export function endingOf(word, lang = 'es') {
  const last = wordsOf(word).at(-1);
  if (!last) return null;
  if (lang === 'en') {
    const e = englishWord(last);
    if (e) {
      const vowels = e.tail.split('-').filter((s) => /^[AEIOU]/.test(s));
      return { full: e.tail, soft: vowels.join('-'), last };
    }
    return { full: `~${rhymeKey(last, 'en').full}`, soft: null, last };
  }
  const k = rhymeKey(last, lang);
  if (!k) return null;
  if (lang === 'he') {
    const bare = [...last.replace(/[^\u05d0-\u05ea]/g, '')];
    return { full: k.full, soft: bare.at(-1) === 'ה' || bare.at(-1) === 'א' ? 'a' : `${'וי'.includes(bare.at(-2)) ? bare.at(-2) : ''}${k.full.at(-1)}`, last };
  }
  return { full: k.full, soft: k.vowels, last };
}

/** How well two endings rhyme: 1 the whole sound, .7 only the vowels, .25 the very same word, 0 nothing. */
export function rhymes(a, b) {
  if (!a || !b) return 0;
  if (a.last === b.last) return 0.25;
  if (a.full === b.full) return 1;
  return a.soft && a.soft === b.soft ? 0.7 : 0;
}
