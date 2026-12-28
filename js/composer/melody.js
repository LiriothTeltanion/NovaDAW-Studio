// Motifs and what can be done with them. A motif is a list of { at, length, degree, accent } inside one bar of the song;
// degrees count scale steps from the tonic of the middle octave.
import { pick } from './plan.js';

/** Weight of every step of a bar: where the rhythm itself leans. */
export function weightsOf(plan) {
  const { bar, seat, rhythm } = plan;
  const w = new Array(bar).fill(0);
  if (!rhythm) { for (let s = 0; s < bar; s++) w[s] = s === 0 ? 1 : s % 8 === 0 ? 0.8 : s % 4 === 0 ? 0.6 : s % 2 === 0 ? 0.35 : 0.08; return w; }
  const total = {};
  for (const [lane, hits] of Object.entries(rhythm.lanes)) hits.forEach((v, i) => { total[i] = (total[i] ?? 0) + v * (lane === 'bell' || lane === 'D' || lane === 'low' ? 1 : 0.4); });
  const top = Math.max(...Object.values(total), 0.1);
  for (let s = 0; s < bar; s++) {
    const pulse = s / seat.grain;
    if (Number.isInteger(pulse)) w[s] = 0.15 + 0.6 * (total[pulse % rhythm.pulses] / top) + (pulse % rhythm.beat === 0 ? 0.25 : 0);
  }
  w[0] = Math.max(w[0], 0.95);
  return w;
}

/** A new motif: few notes, one leap at most and a clear shape. */
export function newMotif(random, plan, { notes = 4, from = 2, leap = 0.35 } = {}) {
  const w = weightsOf(plan);
  const { bar } = plan;
  const grid = plan.felt * (plan.rhythm?.beat ?? 4) / 4 > 130 || plan.energy < 0.3 ? 2 : 1;
  const spots = w.map((v, i) => ({ i, v: v + random() * 0.45 })).filter((x) => x.v > 0.3 && x.i % grid === 0).sort((a, b) => b.v - a.v);
  const chosen = [];
  const gap = Math.max(1, Math.floor(bar / (notes * 2.2)));
  for (const s of spots) if (chosen.length < notes && chosen.every((c) => Math.abs(c - s.i) >= gap)) chosen.push(s.i);
  // Sometimes the idea starts after the first beat, which makes it easier to tell apart.
  if (!chosen.includes(0) && random() < 0.6) chosen[chosen.length - 1] = 0;
  chosen.sort((a, b) => a - b);
  let degree = from;
  let dir = random() < 0.5 ? 1 : -1;
  let jumped = false;
  return chosen.map((at, i) => {
    if (i) {
      if (!jumped && random() < leap) { degree += dir * (2 + Math.floor(random() * 2)); dir = -dir; jumped = true; } else degree += random() < 0.18 ? 0 : dir;
      if (random() < 0.25) dir = -dir;
    }
    const next = chosen[i + 1] ?? bar;
    const hold = next - at;
    return { at, length: Math.max(1, i === chosen.length - 1 ? Math.min(hold, Math.ceil(bar * 0.4)) : hold > 5 ? hold - 1 : hold), degree, accent: w[at] };
  });
}

const move = (m, by) => m.map((n) => ({ ...n, degree: n.degree + by }));
const centre = (m) => Math.round(m.reduce((s, n) => s + n.degree, 0) / m.length);

/** Named changes, worded to follow «una idea que vuelve…». Each keeps something of the motif, so it can still be recognised. */
export const CHANGES = {
  igual: { name: 'igual', do: (m) => m },
  arriba: { name: 'un poco más aguda', do: (m) => move(m, 1) },
  abajo: { name: 'un poco más grave', do: (m) => move(m, -1) },
  tercera: { name: 'más aguda', do: (m) => move(m, 2) },
  espejo: { name: 'cambiando subidas por bajadas', do: (m) => { const c = m[0].degree; return m.map((n) => ({ ...n, degree: 2 * c - n.degree })); } },
  reves: { name: 'contada de atrás hacia delante', do: (m) => { const d = m.map((n) => n.degree).reverse(); return m.map((n, i) => ({ ...n, degree: d[i] })); } },
  cola: { name: 'con otro final', do: (m, r) => m.map((n, i) => (i < m.length - 1 ? n : { ...n, degree: n.degree + pick(r, [-2, -1, 1, 2]) })) },
  trozo: { name: 'en trozos más cortos', do: (m, r, bar) => { const half = Math.floor(bar / 2); const head = m.filter((n) => n.at < half); const use = head.length ? head : m.slice(0, 1); return [...use.map((n) => ({ ...n, length: Math.min(n.length, half - n.at) })), ...move(use, r() < 0.5 ? 1 : -1).map((n) => ({ ...n, at: n.at + half, length: Math.min(n.length, half - n.at) }))].filter((n) => n.at < bar); } },
  adorno: { name: 'con adornos', do: (m, r) => m.flatMap((n) => (n.length >= 4 && r() < 0.7 ? [{ ...n, length: Math.floor(n.length / 2) }, { ...n, at: n.at + Math.floor(n.length / 2), length: Math.ceil(n.length / 2), degree: n.degree + (r() < 0.5 ? 1 : -1), accent: 0.2 }] : [n])) },
  aire: { name: 'con menos notas', do: (m, r, bar) => { const keep = m.filter((n, i) => i === 0 || n.accent > 0.6); return keep.map((n, i) => ({ ...n, length: Math.min((keep[i + 1]?.at ?? bar) - n.at, Math.ceil(bar * 0.6)) })); } },
};

/** A second idea that contrasts with the first: other end of the shape, longer notes and more height. */
export function contrastOf(motif, random, plan) {
  const slow = CHANGES.aire.do(motif, random, plan.bar);
  const turned = CHANGES.espejo.do(slow.length > 1 ? slow : motif, random, plan.bar);
  return move(turned, 5 - centre(turned) + Math.floor(random() * 2));
}

/**
 * Plan of a stretch of `bars` bars: question, then answer. The last bar of each half rests on a stable degree.
 * @returns {{ notes: object[], change: string }[]} one entry per bar
 */
export function phrase(motif, bars, random, plan, { hook = null, close = true } = {}) {
  const { bar } = plan;
  const out = [];
  const usual = [['igual', 'cola', 'igual'], ['igual', 'arriba', 'tercera'], ['igual', 'abajo', 'igual'], ['igual', 'trozo', 'igual'], ['igual', 'espejo', 'cola'], ['igual', 'adorno', 'arriba']];
  const forced = { secuencia: ['igual', 'arriba', 'tercera'], pregunta: ['igual', 'cola', 'igual'], gancho: ['igual', 'igual', 'cola'], motivo: ['igual', 'espejo', 'reves'], variaciones: ['adorno', 'cola', 'aire'], azar: null }[hook];
  const line = forced ?? pick(random, usual);
  const again = pick(random, usual);
  for (let i = 0; i < bars; i++) {
    const at = i % 4;
    if (at === 3 || i === bars - 1) {
      const last = i === bars - 1;
      const settle = last && close ? 0 : pick(random, [1, 4]);
      const lead = motif.filter((n) => n.at < bar / 3).slice(0, 2).map((n) => ({ ...n, length: Math.min(n.length, Math.max(1, Math.floor(bar / 4))) }));
      const from = lead.length ? Math.max(...lead.map((n) => n.at + n.length)) : 0;
      const land = weightsOf(plan).findIndex((v, s) => s >= from && v > 0.45);
      const start = land < 0 ? from : land;
      // The landing keeps the register of the motif: the nearest octave of the resting degree.
      const c = centre(motif);
      const size = plan.steps.length;
      const degree = settle + size * Math.round((c - settle) / size);
      out.push({ notes: [...lead, { at: start, length: Math.max(2, bar - start - (last ? 0 : Math.floor(bar / 8))), degree, accent: 0.9 }], change: last && close ? 'cierra' : 'pregunta' });
      continue;
    }
    const change = hook === 'azar' ? pick(random, Object.keys(CHANGES)) : (i < 4 ? line : again)[at];
    out.push({ notes: CHANGES[change].do(motif, random, bar), change });
  }
  return out;
}
