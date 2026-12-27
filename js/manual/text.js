// Small text format of the manual: **bold**, `keys`, [[id]] and [[id|words]] links. Everything else is plain text,
// so the same sentence can be drawn in the app and written to docs/MANUAL.md.
const MARK = /\*\*(.+?)\*\*|`([^`]+)`|\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;

/** @returns {{ t: 'text'|'b'|'k'|'a', v: string, id?: string }[]} pieces in reading order; `v` of a link is null when it has no words of its own */
export function parse(text) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(MARK)) {
    if (m.index > at) out.push({ t: 'text', v: text.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ t: 'b', v: m[1] });
    else if (m[2] !== undefined) out.push({ t: 'k', v: m[2] });
    else out.push({ t: 'a', id: m[3], v: m[4] ?? null });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ t: 'text', v: text.slice(at) });
  return out;
}

/** The sentence without marks, for the search and for text alternatives. */
export const plain = (text, nameOf = (id) => id) => parse(text).map((x) => x.v ?? nameOf(x.id)).join('');

/** Lower case without accents. */
export const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Links the first time each glossary word appears. `seen` is shared by a whole page, so a word is
 * linked once and the text stays calm to read.
 * @param {[string, string][]} words pairs [word, term id], the longest first
 */
export function autoLink(text, words, seen, skip = null) {
  return parse(text).map((piece) => {
    if (piece.t === 'a') seen.add(piece.id);
    return piece;
  }).flatMap((piece) => (piece.t === 'text' ? linkPiece(piece.v, words, seen, skip) : [piece]));
}

function linkPiece(text, words, seen, skip) {
  let best = null;
  for (const [word, id] of words) {
    if (id === skip || seen.has(id)) continue;
    const m = matcher(word).exec(text);
    if (m && (!best || m.index < best.index || (m.index === best.index && m[0].length > best.length))) best = { index: m.index, length: m[0].length, id };
  }
  if (!best) return text ? [{ t: 'text', v: text }] : [];
  seen.add(best.id);
  const end = best.index + best.length;
  return [
    ...(best.index ? [{ t: 'text', v: text.slice(0, best.index) }] : []),
    { t: 'a', id: best.id, v: text.slice(best.index, end) },
    ...linkPiece(text.slice(end), words, seen, skip),
  ];
}

const made = new Map();
/** Whole words only, and never inside «the name of a button». */
function matcher(word) {
  if (!made.has(word)) made.set(word, new RegExp(`(?<![\\p{L}\\d])${escaped(word)}(?![\\p{L}\\d])(?![^«]*»)`, 'iu'));
  return made.get(word);
}
