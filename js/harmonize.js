// Chords for a melody: scores every chord of the key against the notes that sound, bar by bar,
// and finds the best path. Three characters give three different answers. Pure data, no sound.
import { chordClasses, keyChords, QUALITIES } from './chords.js';

const pc = (n) => ((n % 12) + 12) % 12;

/**
 * near: stays around the home chord. moves: walks by fourths and fifths, rarely repeats.
 * colour: sevenths and ninths, away from the obvious choice.
 */
export const CHARACTERS = {
  near: { name: 'Cerca de casa', why: 'Vuelve a menudo al acorde de la tonalidad. Firme y fácil de cantar.', home: 0.3, stay: 0.05, fifth: 0.08 },
  moves: { name: 'En camino', why: 'Cambia casi siempre y salta por cuartas y quintas. Empuja hacia delante.', home: 0, stay: -0.5, fifth: 0.22 },
  colour: { name: 'Con color', why: 'Séptimas y novenas. Más suave y con más aire.', home: -0.05, stay: -0.2, fifth: 0.05, rich: true },
};

/** Sevenths and ninths of a triad that stay inside the key. */
function richer(chord, own) {
  const options = { maj: ['maj7', 'seven', 'add9'], min: ['min7', 'madd9'], dim: ['halfdim'] }[chord.quality] ?? [];
  return options.map((quality) => ({ ...chord, quality })).filter((c) => chordClasses(c).every((n) => own.has(n)));
}

/** How much of each pitch class sounds in every window; notes on the beat and long notes weigh more. */
export function melodyWindows(notes, { start, length, each }) {
  return Array.from({ length: Math.ceil(length / each) }, (_, i) => {
    const from = start + i * each;
    const to = Math.min(start + length, from + each);
    const weight = new Array(12).fill(0);
    for (const n of notes) {
      const heard = Math.min(to, n.step + n.length) - Math.max(from, n.step);
      if (heard <= 0) continue;
      const begins = n.step >= from - 0.01;
      const accent = !begins ? 0.8 : n.step - from < 0.5 ? 1.6 : Math.abs(n.step - Math.round(n.step / 4) * 4) < 0.5 ? 1.25 : 1;
      weight[pc(n.pitch)] += heard * accent * (0.5 + n.velocity / 2);
    }
    return { start: from, length: to - from, weight, total: weight.reduce((a, b) => a + b, 0) };
  });
}

/** From −1 (every note clashes) to 1 (every note belongs to the chord). */
export function fit(window, chord) {
  if (!window.total) return 0;
  const tones = chordClasses(chord);
  let score = 0;
  window.weight.forEach((w, n) => {
    if (!w) return;
    if (tones.includes(n)) score += w * (n === tones[1] ? 1 : n === tones[0] ? 0.95 : 0.85);
    else score -= w * (tones.includes(pc(n - 1)) ? 0.9 : 0.45); // a semitone above a chord note is what hurts
  });
  return score / window.total;
}

/** Best path of chords for one character. `avoid` holds earlier answers, so this one differs from them. */
function path(windows, { key, mode, character, avoid }) {
  const c = CHARACTERS[character];
  const triads = keyChords(key, mode);
  const own = new Set(triads.flatMap(chordClasses));
  const pool = triads.flatMap((x, degree) => {
    const plain = QUALITIES[x.quality].steps.includes(6) || x.quality === 'aug' ? 0.35 : 0;
    const rich = c.rich ? richer(x, own) : [];
    return (rich.length ? rich : [x]).map((chord) => ({ chord, degree, cost: plain }));
  });
  let best = null;
  windows.forEach((w, i) => {
    const edge = i === 0 || i === windows.length - 1;
    const here = pool.map((x) => {
      const taken = avoid.filter((list) => list[i].root === x.chord.root).length;
      return fit(w, x.chord) - x.cost - 0.22 * taken + (x.degree === 0 ? c.home * (edge ? 1.6 : 0.5) : 0);
    });
    const next = pool.map((x, j) => {
      if (!best) return { score: here[j], from: null, at: j };
      let top = null;
      for (const b of best) {
        const move = pc(pool[b.at].chord.root - x.chord.root);
        const step = move === 0 ? c.stay : move === 7 || move === 5 ? c.fifth : 0;
        if (!top || b.score + step > top.score) top = { score: b.score + step, from: b };
      }
      return { score: top.score + here[j], from: top.from, at: j };
    });
    best = next;
  });
  const out = [];
  for (let b = best.reduce((a, x) => (x.score > a.score ? x : a)); b; b = b.from) out.unshift(pool[b.at].chord);
  return out;
}

/**
 * Three proposals for the notes of a stretch: [{ id, name, why, match, chords: [{ root, quality, bass, start, length }] }].
 * `match` is the share of the melody that lands on chord notes, 0 to 1. Empty when nothing sounds.
 */
export function chordsForMelody(notes, { key, mode, start, length, each = 16 }) {
  const windows = melodyWindows(notes, { start, length, each });
  const total = windows.reduce((s, w) => s + w.total, 0);
  if (!total) return [];
  const avoid = [];
  return Object.entries(CHARACTERS).map(([id, { name, why }]) => {
    const chords = path(windows, { key, mode, character: id, avoid });
    avoid.push(chords);
    const inside = windows.reduce((s, w, i) => s + chordClasses(chords[i]).reduce((a, n) => a + w.weight[n], 0), 0);
    return { id, name, why, match: inside / total, chords: chords.map((c, i) => ({ ...c, start: windows[i].start, length: windows[i].length })) };
  });
}

/** Name of the chord held on a keyboard, or null. Fewest leftover notes wins, then the lowest note as root. */
export function chordFromPitches(pitches) {
  const sorted = [...new Set(pitches)].sort((a, b) => a - b);
  const classes = [...new Set(sorted.map(pc))];
  if (classes.length < 3) return null;
  const low = classes[0];
  let best = null;
  for (const root of classes) for (const quality of Object.keys(QUALITIES)) {
    const tones = QUALITIES[quality].steps.map((s) => pc(root + s));
    if (tones.length < 3 || !tones.every((n) => classes.includes(n))) continue;
    const spare = classes.filter((n) => !tones.includes(n) && n !== low).length;
    const score = tones.length * 2 - spare * 3 + (root === low ? 1 : 0);
    if (!spare && (!best || score > best.score)) best = { score, chord: { root, quality, bass: low === root ? null : low } };
  }
  return best?.chord ?? null;
}

