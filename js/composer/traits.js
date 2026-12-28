// What makes one song different from the next, in words. These are traits, not marks: a small petal is not a fault.
// Every value is placed among the songs this composer usually writes, so the whole width of each trait gets used.
import { clamp } from '../util.js';

/** key, name of the petal, words for its ends to follow «la…», and the value read from `measure`. */
export const TRAITS = [
  { id: 'variedad', name: 'Variedad', high: 'más variada', low: 'más insistente', says: 'cuántos compases traen algo nuevo', of: (f) => 100 - f.exact },
  { id: 'memoria', name: 'Se recuerda', high: 'más fácil de recordar', says: 'cuántos compases recuerdan a otro anterior', of: (f) => 100 - f.strange },
  { id: 'voz', name: 'Cantable', high: 'más cantable', low: 'de más saltos', says: 'si la melodía va por pasos cortos y cabe en una voz', of: (f) => f.steps - Math.max(0, f.span - 14) * 2 },
  { id: 'pulso', name: 'Movimiento', high: 'más movida', low: 'más suave', says: 'cuántas notas y golpes suenan por segundo', of: (f) => f.pace },
  { id: 'tension', name: 'Tensión', high: 'de más tensión', low: 'más dulce', says: 'cuánto rato suenan juntas notas que rozan', of: (f) => f.rubs },
  { id: 'contraste', name: 'Contraste', high: 'de más contraste', low: 'más pareja', says: 'cuánto cambia entre el momento más vacío y el más lleno', of: (f) => f.depth },
];

// Values that leave 0, 10, 20 … 100 % of the usual songs below. Measured over the hundred styles, four songs each.
const USUAL = {
  variedad: [31.4, 42.2, 46.3, 48.6, 51.4, 53.8, 56.8, 58.8, 61.3, 66.7, 100],
  memoria: [48.1, 84.8, 88.6, 90.2, 91.9, 93.5, 94.3, 95.7, 97.1, 97.9, 100],
  voz: [15.3, 44, 51.4, 56.4, 60.2, 64.5, 68, 70.3, 73.1, 77.1, 93.4],
  pulso: [0.8, 3.3, 4.9, 7.3, 9.2, 10.2, 12.1, 13.4, 15.4, 17.9, 48.4],
  tension: [0, 0, 0.1, 0.2, 0.4, 0.6, 0.9, 1.6, 2.9, 6.1, 22.8],
  contraste: [8.4, 47.6, 58.5, 68.4, 74.2, 76.1, 78.2, 80, 83.1, 87.2, 92.4],
};

/** Share of the usual songs that have less of a trait, 0 to 1. */
export function placeOf(id, value) {
  const q = USUAL[id];
  if (value <= q[0]) return 0;
  for (let i = 1; i < q.length; i++) if (value < q[i]) return (i - 1 + (value - q[i - 1]) / (q[i] - q[i - 1] || 1)) / (q.length - 1);
  return 1;
}

/** Every trait of a song, 0 to 1. */
export const traitsOf = (score) => Object.fromEntries(TRAITS.map((t) => [t.id, clamp(placeOf(t.id, t.of(score.facts)), 0, 1, 0)]));

/**
 * What to say of each song next to the others: up to two things each, always true and never the same for two songs.
 * @param {{ score: object }[]} songs
 * @returns {string[][]}
 */
export function compareSongs(songs, { gap = 0.08, each = 2 } = {}) {
  const all = songs.map((s) => traitsOf(s.score));
  const claims = [];
  if (songs.length > 1) for (const t of TRAITS) for (const [end, sign] of [['high', 1], ['low', -1]]) {
    if (!t[end]) continue;
    const order = all.map((x, i) => ({ i, v: x[t.id] * sign })).sort((a, b) => b.v - a.v);
    const lead = order[0].v - order[1].v;
    if (lead >= gap) claims.push({ song: order[0].i, trait: t.id, text: t[end], lead });
  }
  claims.sort((a, b) => b.lead - a.lead);
  const out = songs.map(() => []);
  // One round per song first, so nobody is left without words while another collects them.
  for (let round = 1; round <= each; round++) for (const c of claims) {
    if (out[c.song].length < round && !out[c.song].some((x) => x.trait === c.trait)) out[c.song].push(c);
  }
  // Whoever leads in nothing stands between the others, and that is worth saying too.
  const empty = out.filter((l) => !l.length).length;
  return out.map((l) => (l.length ? l.map((c) => c.text) : songs.length > 2 && empty === 1 ? ['más equilibrada'] : []));
}
