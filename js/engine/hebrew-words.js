// Is this a Hebrew word people write? The small text models make some up, and nothing in their sound gives them away.
let known = null;

/** Read the list once. It only travels when somebody writes in Hebrew. */
export async function loadHebrew(text = null) {
  if (known) return true;
  const url = new URL('./hebrew-words.txt', import.meta.url);
  let raw = text;
  if (!raw) try {
    raw = url.protocol === 'file:' ? await (await import('node:fs/promises')).readFile(url, 'utf8') : await fetch(url).then((r) => (r.ok ? r.text() : null));
  } catch { raw = null; }
  if (!raw) return false;
  const set = new Set();
  let last = '';
  for (const [, shared, rest] of raw.matchAll(/(\d)(\D*)/g)) { last = last.slice(0, Number(shared)) + rest; set.add(last); }
  known = set;
  return true;
}

const PREFIXES = /^[והבלכמש]$/;
const isWord = (w) => {
  if (known.has(w)) return true;
  for (let n = 1; n <= 3 && w.length - n >= 2 && PREFIXES.test(w[n - 1]); n++) if (known.has(w.slice(n))) return true;
  return false;
};

/** The words of a line that nobody writes, or null while the list is not here. Initials, foreign sounds (ג'ירפה), numbers and other
 * scripts are not judged. */
export function madeUp(text) {
  if (!known) return null;
  const words = String(text).normalize('NFC').replace(/[\u0591-\u05c7]/g, '').replace(/׳/g, "'").match(/[א-ת]+(?:'[א-ת]*)*(?:["״][א-ת]+)?/g) ?? [];
  return [...new Set(words.filter((w) => w.length > 1 && !/["״']/.test(w) && !isWord(w)))];
}
