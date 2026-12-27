// Search of the manual: without accents, with one wrong letter, and with the names other programs use.
import { PAGES, textsOf, titleOf } from './index.js';
import { ALIASES } from './synonyms.js';
import { fold, plain } from './text.js';

const split = (s) => fold(s).split(/[^a-z0-9ñ#♯♭]+/).filter(Boolean);
const EMPTY = new Set(['de', 'la', 'el', 'los', 'las', 'un', 'una', 'y', 'o', 'a', 'en', 'mi', 'con', 'para', 'que', 'como', 'the', 'to', 'of', 'how', 'se', 'lo', 'del', 'al', 'por']);

/** True when the words differ in one letter: changed, missing, added or swapped with its neighbour. */
export function near(a, b) {
  if (a === b) return true;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  if (l.length - s.length > 1) return false;
  let i = 0;
  while (i < s.length && s[i] === l[i]) i++;
  if (s.length === l.length) return s.slice(i + 1) === l.slice(i + 1) || (s[i] === l[i + 1] && s[i + 1] === l[i] && s.slice(i + 2) === l.slice(i + 2));
  return s.slice(i) === l.slice(i + 1);
}

let index = null;
function build() {
  const alias = Map.groupBy(ALIASES, (x) => x[1]);
  return [...PAGES.values()].map((p) => {
    const texts = textsOf(p).map((t) => plain(t, titleOf));
    return { page: p, title: split(p.title), other: split([p.item?.words ?? '', ...(alias.get(p.id) ?? []).map((x) => x[0])].join(' ')), names: (alias.get(p.id) ?? []).map((x) => fold(x[0])), body: new Set(split(texts.join(' '))), texts };
  });
}

/** How well one word matches a list: 1 whole, .8 beginning, .45 with one wrong letter, 0 nothing. */
function match(word, list) {
  let best = 0;
  for (const w of list) {
    if (w === word) return 1;
    if (word.length > 2 && w.startsWith(word)) best = Math.max(best, 0.8);
    else if (word.length > 3 && near(word, w)) best = Math.max(best, 0.45);
    else if (word.length > 4 && w.length > word.length && near(word, w.slice(0, word.length))) best = Math.max(best, 0.35);
  }
  return best;
}
const KIND = { chapter: 4, term: 2, recipe: 1, recipes: 1, glossary: 1 };

/** @returns {{ page: object, score: number, text: string }[]} best first; `text` is the sentence that explains the match */
export function searchManual(query, limit = 30) {
  index ??= build();
  const whole = fold(query).trim();
  const words = split(query);
  const useful = words.filter((w) => !EMPTY.has(w));
  const list = useful.length ? useful : words;
  if (!list.length) return [];
  const out = [];
  for (const x of index) {
    let score = 0;
    let all = true;
    for (const w of list) {
      const s = Math.max(match(w, x.title) * 30, match(w, x.other) * 18, match(w, x.body) * 6);
      if (!s) { all = false; break; }
      score += s;
    }
    const named = x.names.includes(whole);
    if (!all && !named) continue;
    if (named) score += 60;
    if (fold(x.page.title) === whole) score += 40;
    const hit = x.texts.find((t) => { const f = fold(t); return list.some((w) => f.includes(w)); });
    out.push({ page: x.page, score: score + KIND[x.page.type], text: hit ?? x.texts[0] ?? '' });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
