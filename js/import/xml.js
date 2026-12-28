// Small XML reader: enough for the projects of other programs, and the same in the browser and in the tests.
const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const plain = (s) => (s.includes('&') ? s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (all, e) => (e[0] === '#' ? String.fromCodePoint(Math.min(0x10ffff, e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) || 32) : ENTITIES[e] ?? all)) : s);

export class Node {
  constructor(name) { this.name = name; this.at = {}; this.kids = []; this.text = ''; }
  one(name) { return this.kids.find((k) => k.name === name) ?? null; }
  all(name) { return this.kids.filter((k) => k.name === name); }
  /** Descend by names: path('Mixer/Volume/Manual'). */
  path(way) { let n = this; for (const name of way.split('/')) { n = n?.one(name); if (!n) return null; } return n; }
  /** Text inside a child, or ''. */
  say(way) { return (way ? this.path(way) : this)?.text.trim() ?? ''; }
  /** Every descendant with a name, in order. */
  * deep(name) { for (const k of this.kids) { if (k.name === name) yield k; yield* k.deep(name); } }
}

/** Text of a file, whatever its encoding says at the start. */
export function textOf(bytes) {
  const kind = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8';
  return new TextDecoder(kind).decode(bytes);
}

/** @returns {Node} the root element */
export function parseXml(source) {
  const top = new Node('');
  const stack = [top];
  const attribute = /([^\s=/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  const whole = /<((?:[^>"']|"[^"]*"|'[^']*')*)>/y;
  let at = 0;
  while (at < source.length) {
    const open = source.indexOf('<', at);
    if (open < 0) break;
    const here = stack.at(-1);
    if (open > at) { const t = source.slice(at, open); if (here !== top && /\S/.test(t)) here.text += plain(t); }
    if (source.startsWith('<!--', open)) { at = source.indexOf('-->', open); if (at < 0) break; at += 3; continue; }
    if (source.startsWith('<![CDATA[', open)) { const end = source.indexOf(']]>', open); if (end < 0) break; here.text += source.slice(open + 9, end); at = end + 3; continue; }
    if (source[open + 1] === '!') {
      // A document type may carry its own rules between brackets.
      const bracket = source.indexOf('[', open);
      const end = source.indexOf('>', open);
      at = bracket > 0 && bracket < end ? source.indexOf(']>', bracket) + 2 : end + 1;
      if (at < 2) break;
      continue;
    }
    let close = source.indexOf('>', open);
    if (close < 0) throw new Error('XML');
    if (source[open + 1] === '?') { at = close + 1; continue; }
    if (source[open + 1] === '/') {
      const name = source.slice(open + 2, close).trim();
      if (stack.length < 2 || here.name !== name) throw new Error('XML');
      stack.pop();
      at = close + 1;
      continue;
    }
    // A «>» may live inside a quoted value.
    let head = source.slice(open + 1, close);
    if (head.includes('=')) {
      whole.lastIndex = open;
      const m = whole.exec(source);
      if (!m) throw new Error('XML');
      [, head] = m;
      close = whole.lastIndex - 1;
    }
    const empty = head.endsWith('/');
    const node = new Node(/^[^\s/]+/.exec(head)?.[0] ?? '');
    if (head.includes('=')) for (const m of head.matchAll(attribute)) node.at[m[1]] = plain(m[2] ?? m[3]);
    here.kids.push(node);
    if (!empty) { stack.push(node); if (stack.length > 400) throw new Error('XML'); }
    at = close + 1;
  }
  if (stack.length !== 1 || !top.kids.length) throw new Error('XML');
  return top.kids[0];
}
