// Three ways to put chords under a sung line, one chord per bar, and choices to change any of them.
import { chordClasses, chordMode, degreeChord, keyChords, nearestTone } from '../chords.js';
import { fit, melodyWindows } from '../harmonize.js';
import { scaleClasses } from '../theory.js';
import { isMinor } from './pulse.js';

const pc = (n) => ((n % 12) + 12) % 12;
const BAR = 16;

export const HARMONIES = {
  simple: { name: 'Sencilla', why: 'Los tres o cuatro acordes que cualquiera cantaría en una fogata. Firme y clara.' },
  emotiva: { name: 'Emotiva', why: 'Séptimas, novenas y un bajo que baja despacio. Para que se quede en el pecho.' },
  sorpresa: { name: 'Sorprendente', why: 'Un acorde prestado de otra tonalidad donde nadie lo espera.' },
};

/** A seventh or ninth over a chord of the key, if it stays inside it. */
function coloured(chord, own) {
  const options = { maj: ['maj7', 'add9'], min: ['min7', 'madd9'], dim: ['halfdim'] }[chord.quality] ?? [];
  return options.map((quality) => ({ ...chord, quality })).filter((c) => chordClasses(c).every((n) => own.has(n)));
}

/** Chords that do not belong to the key but are welcome in it: [semitones over the tonic, quality, cost]. */
const BORROWED = {
  major: [[8, 'maj', 0.05], [10, 'maj', 0], [5, 'min', 0], [3, 'maj', 0.1], [2, 'maj', 0.12], [4, 'maj', 0.1], [7, 'min7', 0.12]],
  minor: [[7, 'maj', 0], [5, 'maj', 0], [1, 'maj7', 0.08], [2, 'min7', 0.12], [9, 'halfdim', 0.15], [0, 'maj', 0.3]],
};

function poolFor(id, key, mode) {
  const triads = keyChords(key, mode);
  const own = scaleClasses(key, chordMode(mode));
  const minor = isMinor(mode);
  const list = [];
  triads.forEach((chord, degree) => {
    const odd = chord.quality === 'dim' || chord.quality === 'aug' ? 0.4 : 0;
    if (id === 'simple') {
      const usual = minor ? [0, 5, 2, 6, 3] : [0, 4, 3, 5];
      list.push({ chord, degree, cost: odd + (usual.includes(degree) ? 0.02 * usual.indexOf(degree) : 0.3) });
      return;
    }
    const cost = odd + (id === 'emotiva' ? { 0: 0.05, 4: 0.12 }[degree] ?? 0 : 0.05);
    if (id === 'emotiva') {
      for (const c of coloured(chord, own)) list.push({ chord: c, degree, cost });
      if (!odd) list.push({ chord: { ...chord, bass: chordClasses(chord)[1] }, degree, cost: cost + 0.1 });
      list.push({ chord, degree, cost: cost + 0.08 });
    } else list.push({ chord, degree, cost });
  });
  if (id === 'sorpresa') for (const [up, quality, cost] of BORROWED[minor ? 'minor' : 'major']) {
    const chord = { root: pc(key + up), quality, bass: null };
    if (list.some((x) => x.chord.root === chord.root && x.chord.quality === quality)) continue;
    list.push({ chord, degree: -1, cost: cost - 0.3 });
  }
  return list;
}

/** Best chain of chords for some windows of melody. */
function chain(windows, id, key, mode, avoid) {
  const pool = poolFor(id, key, mode);
  const bassOf = (x) => x.chord.bass ?? x.chord.root;
  let best = null;
  windows.forEach((w, i) => {
    const last = i === windows.length - 1;
    const here = pool.map((x) => {
      const taken = avoid.filter((list) => list[i].root === x.chord.root).length;
      let score = 1.1 * fit(w, x.chord) - x.cost - 0.16 * taken;
      if (x.degree === 0 && (i === 0 || last)) score += id === 'sorpresa' ? 0.3 : 0.45;
      if (x.degree === -1 && (i === 0 || last)) score -= 0.6;
      if ((i % 4 === 3) && !last && (x.degree === 4 || x.degree === 3)) score += 0.12;
      return score;
    });
    best = pool.map((x, j) => {
      if (!best) return { score: here[j], from: null, at: j };
      let top = null;
      for (const b of best) {
        const before = pool[b.at];
        const move = pc(before.chord.root - x.chord.root);
        let step = move === 0 ? -0.28 : move === 7 || move === 5 ? 0.1 : 0;
        const fall = pc(bassOf(before) - bassOf(x));
        if (id === 'emotiva' && (fall === 1 || fall === 2)) step += 0.2;
        if (before.degree === -1 && x.degree === -1) step -= 0.7;
        // The same surprise twice in a row of four stops being one.
        if (x.degree === -1 && b.from && pool[b.from.at].degree === -1) step -= 0.25;
        if (!top || b.score + step > top.score) top = { score: b.score + step, from: b };
      }
      return { score: top.score + here[j], from: top.from, at: j };
    });
  });
  const out = [];
  for (let b = best.reduce((a, x) => (x.score > a.score ? x : a)); b; b = b.from) out.unshift(pool[b.at].chord);
  return out;
}

/** Melody weight per bar; notes straight from a voice carry no velocity yet. */
const barsUnder = (notes, start, bars) => melodyWindows(notes.map((n) => ({ ...n, velocity: n.velocity ?? 0.8 })), { start: start * BAR, length: bars * BAR, each: BAR });
const lay = (chords) => chords.map((c, i) => ({ root: c.root, quality: c.quality, bass: c.bass ?? null, start: i * BAR, length: BAR }));
/** Share of the melody that lands on chord notes. */
export function agreement(notes, chords) {
  const windows = barsUnder(notes, 0, chords.length);
  const total = windows.reduce((s, w) => s + w.total, 0);
  if (!total) return 1;
  return windows.reduce((s, w, i) => s + chordClasses(chords[i]).reduce((a, n) => a + w.weight[n], 0), 0) / total;
}

/** [{ id, name, why, match, chords: [{ root, quality, bass, start, length }] }] with one chord per bar. */
export function harmonies(notes, { key, mode, bars }) {
  const windows = barsUnder(notes, 0, bars);
  const avoid = [];
  return Object.entries(HARMONIES).map(([id, { name, why }]) => {
    const chords = notes.length ? chain(windows, id, key, mode, avoid) : circle(id, key, mode, bars);
    avoid.push(chords);
    return { id, name, why, match: agreement(notes, chords), chords: lay(chords) };
  });
}

/** Chords for a rhythm without a tune. */
function circle(id, key, mode, bars) {
  const minor = isMinor(mode);
  const degrees = { simple: minor ? [0, 5, 2, 6] : [0, 4, 5, 3], emotiva: minor ? [5, 6, 0, 2] : [3, 4, 5, 0], sorpresa: minor ? [0, 5, 3, 6] : [0, 2, 3, 3] }[id];
  const own = scaleClasses(key, chordMode(mode));
  return Array.from({ length: bars }, (_, i) => {
    const c = degreeChord(key, mode, degrees[i % 4]);
    if (id === 'emotiva') return coloured(c, own)[0] ?? c;
    if (id === 'sorpresa' && i % 4 === 3) return minor ? { root: pc(key + 7), quality: 'maj', bass: null } : { root: pc(key + 5), quality: 'min', bass: null };
    return c;
  });
}

/** Chords worth trying in one bar, the ones that hold its melody best first. */
export function choicesFor(notes, bar, { key, mode }) {
  const [w] = barsUnder(notes, bar, 1);
  const seen = new Set();
  return ['simple', 'emotiva', 'sorpresa'].flatMap((id) => poolFor(id, key, mode))
    .filter(({ chord: c }) => { const k = `${c.root}.${c.quality}.${c.bass}`; return !seen.has(k) && seen.add(k); })
    .map((x) => ({ chord: { root: x.chord.root, quality: x.chord.quality, bass: x.chord.bass ?? null }, fit: fit(w, x.chord), own: x.degree >= 0 }))
    .sort((a, b) => b.fit - a.fit || Number(b.own) - Number(a.own));
}

/** A second voice under the tune, in thirds and sixths that respect the chord. */
export function counterLine(notes, chords, { key, mode }) {
  const own = [...scaleClasses(key, mode)];
  let before = null;
  return notes.map((n) => {
    const chord = chords[Math.min(chords.length - 1, Math.floor(n.step / BAR))];
    const tones = chordClasses(chord);
    const strong = n.step % 4 === 0 || n.length >= 4;
    let best = null;
    for (let down = 3; down <= 9; down++) {
      const pitch = n.pitch - down;
      const inside = tones.includes(pc(pitch));
      if (!inside && !own.includes(pc(pitch))) continue;
      let cost = { 3: 0, 4: 0, 8: 0.35, 9: 0.35, 5: 0.9, 7: 1, 6: 1.6 }[down] ?? 2;
      if (strong && !inside) cost += 1.1;
      if (before) cost += Math.max(0, Math.abs(pitch - before) - 2) * 0.12;
      if (!best || cost < best.cost) best = { pitch, cost };
    }
    const pitch = best?.pitch ?? nearestTone(n.pitch - 4, tones);
    before = pitch;
    return { ...n, pitch };
  });
}
