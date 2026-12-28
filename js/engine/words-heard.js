// How much of a lyric can be made out in a take: the words somebody else wrote down against the ones that were asked for.

const FINALS = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
/** Words as they are compared: no accents, no vowel points, no capitals. */
export const plainWords = (text) => (String(text).normalize('NFD').replace(/[\p{M}'’׳"״]/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
  .map((w) => w.replace(/[ךםןףץ]$/, (c) => FINALS[c]));

/** 1 the same word, 0 nothing in common: what is left after the fewest letters to change. */
export function likeness(a, b) {
  if (a === b) return 1;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

/**
 * @param {string} lyrics with its [Section] marks
 * @param {{ text: string, start: number, end: number }[]} heard words with their seconds
 * @returns {{ share: number, words: number, lines: { text: string, share: number, start: number|null, end: number|null }[] } | null}
 *   `share` counts whole words; the share of each line also gives credit for the letters that were right.
 */
export function wordsHeard(lyrics, heard) {
  const lines = String(lyrics).split('\n').map((l) => l.trim()).filter((l) => l && !/^\[.*\]$/.test(l));
  const want = lines.flatMap((l, line) => plainWords(l).map((word) => ({ word, line })));
  if (!want.length) return null;
  const got = heard.flatMap((h) => plainWords(h.text).map((word) => ({ word, start: h.start, end: h.end })));
  // The alignment with the most in common, in order. Unlike words may only pair up when they sound alike.
  const w = got.length + 1;
  const best = new Float32Array((want.length + 1) * w);
  const pair = (i, j) => { const s = likeness(want[i].word, got[j].word); return s >= 0.5 ? s * s : 0; };
  for (let i = 1; i <= want.length; i++) for (let j = 1; j < w; j++) best[i * w + j] = Math.max(best[(i - 1) * w + j], best[i * w + j - 1], best[(i - 1) * w + j - 1] + pair(i - 1, j - 1));
  const matched = Array(want.length).fill(null);
  for (let i = want.length, j = got.length; i && j;) {
    const here = best[i * w + j];
    if (here === best[(i - 1) * w + j]) i--;
    else if (here === best[i * w + j - 1]) j--;
    else { i--; j--; matched[i] = { like: likeness(want[i].word, got[j].word), ...got[j] }; }
  }
  const rows = lines.map((text, line) => {
    const mine = want.map((x, i) => (x.line === line ? i : -1)).filter((i) => i >= 0);
    const found = mine.map((i) => matched[i]).filter(Boolean);
    const letters = mine.reduce((s, i) => s + want[i].word.length, 0);
    return { text, share: letters ? mine.reduce((s, i) => s + (matched[i]?.like ?? 0) * want[i].word.length, 0) / letters : 1, start: found[0]?.start ?? null, end: found.at(-1)?.end ?? null };
  });
  // A line nobody heard lies between its neighbours.
  rows.forEach((r, i) => {
    if (r.start !== null) return;
    r.start = rows.slice(0, i).findLast((x) => x.end !== null)?.end ?? 0;
    r.end = rows.slice(i + 1).find((x) => x.start !== null)?.start ?? null;
  });
  return { share: matched.filter((m) => m?.like === 1).length / want.length, words: want.length, lines: rows };
}

/** The measure of a take with its lyric counted in: a sung take whose words are lost is not a good take. */
export function withWords(measure, heard) {
  if (!heard) return measure;
  return { ...measure, heard, parts: { ...measure.parts, words: heard.share }, score: Math.round(0.65 * measure.score + 35 * heard.share) };
}

/** Below this, a line needs another try. */
export const UNCLEAR = 0.6;
/** The stretch to sing again so that the least clear line comes out right: with some air, and within what can be redone. */
export function worstStretch(heard, total) {
  const bad = (heard?.lines ?? []).filter((l) => l.share < UNCLEAR && l.end !== null).sort((a, b) => a.share - b.share)[0];
  if (!bad) return null;
  const from = Math.max(0, bad.start - 1), to = Math.min(total, Math.max(bad.end + 1, from + 6));
  return { line: bad.text, from: Math.max(0, Math.min(from, to - 6)), to: Math.min(to, from + 90) };
}
