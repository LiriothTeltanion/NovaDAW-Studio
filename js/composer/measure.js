// Measures any project of the studio, whoever wrote it: variety, useful repetition, harmonic rubs, register and shape.
// Nothing here knows how a song was made, so two generators can be compared with the same ruler.
import { scaleById } from '../atlas/scales.js';
import { MODES } from '../theory.js';
import { STEPS_PER_BAR } from '../project.js';
import { seatScale } from '../tuning.js';

const pc = (n) => ((n % 12) + 12) % 12;
const mean = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : 0);
const band = (x, lo, hi, slack) => (x < lo ? Math.max(0, 1 - (lo - x) / slack) : x > hi ? Math.max(0, 1 - (x - hi) / slack) : 1);

/** Every sounding note and hit of the arrangement in absolute steps. */
export function flatten(p) {
  const notes = [];
  const hits = [];
  const tracks = new Map(p.tracks.map((t) => [t.id, t]));
  for (const c of p.clips) {
    const pattern = p.patterns[c.pattern];
    const t = tracks.get(c.track);
    if (!pattern || !t || c.mute || t.mixer.mute) continue;
    const size = pattern.bars * STEPS_PER_BAR;
    for (let turn = c.start - (c.offset ?? 0); turn < c.start + c.length; turn += size) {
      for (const n of pattern.notes[t.id] ?? []) { const at = turn + n.step; if (n.step < size && at >= c.start && at < c.start + c.length) notes.push({ at, end: Math.min(at + n.length, c.start + c.length), pitch: n.pitch, v: n.velocity, track: t.id }); }
      (pattern.drums[t.id] ?? []).forEach((v, s) => { const at = turn + s; if (v && s < size && at >= c.start && at < c.start + c.length) hits.push({ at, v, track: t.id }); });
    }
  }
  notes.sort((a, b) => a.at - b.at || a.pitch - b.pitch);
  return { notes, hits };
}

/** The track that carries the tune: mostly one note at a time, moving, and high. */
export function tuneOf(p, notes) {
  const by = Map.groupBy ? Map.groupBy(notes, (n) => n.track) : notes.reduce((m, n) => m.set(n.track, [...(m.get(n.track) ?? []), n]), new Map());
  let best = null;
  for (const [id, list] of by) {
    const starts = new Set(list.map((n) => n.at)).size;
    const single = starts / list.length;
    const kinds = new Set(list.map((n) => n.pitch)).size;
    const t = p.tracks.find((x) => x.id === id);
    const score = single * 40 + mean(list.map((n) => n.pitch)) * 0.5 + Math.min(12, kinds) + (['lead', 'voice'].includes(t.kind) ? 18 : 0) - (t.kind === 'bass' ? 60 : 0) + Math.min(10, starts / 10);
    if (!best || score > best.score) best = { id, list, score };
  }
  return best;
}

const rhythmKey = (bar) => bar.map((n) => Math.round(n.at)).join(',');
const shapeKey = (bar) => bar.slice(1).map((n, i) => Math.sign(n.pitch - bar[i].pitch)).join('');
/** 0 nothing in common, 1 the same bar. */
function alike(a, b) {
  if (!a.length || !b.length) return a.length === b.length ? 1 : 0;
  const at = new Set(a.map((n) => Math.round(n.at)));
  const same = b.filter((n) => at.has(Math.round(n.at))).length / Math.max(a.length, b.length);
  const pitches = b.filter((n) => a.some((m) => Math.round(m.at) === Math.round(n.at) && m.pitch === n.pitch)).length / Math.max(a.length, b.length);
  const shape = shapeKey(a) === shapeKey(b) ? 1 : 0;
  return same * 0.5 + pitches * 0.35 + shape * 0.15;
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
/** The scale a project says it is in: the one of the atlas when it has one, otherwise the mode of the studio. */
function stepsOf(p) {
  const own = scaleById(p.atlas?.scale);
  return own ? seatScale(own.cents).steps : MODES[p.mode]?.steps ?? MAJOR;
}
/** Share of the pairs of a scale that stand a semitone apart. */
function tightness(steps) {
  let close = 0; let pairs = 0;
  steps.forEach((a, i) => steps.slice(i + 1).forEach((b) => { pairs++; if ([1, 11].includes(pc(b - a))) close++; }));
  return pairs ? close / pairs : 0;
}

/**
 * @param {object} p project
 * @returns {{ total:number, variety:number, repetition:number, clean:number, register:number, arc:number, facts:object }} everything 0-100
 */
export function measure(p) {
  const { notes, hits } = flatten(p);
  if (!notes.length) return { total: 0, variety: 0, repetition: 0, clean: 0, register: 0, arc: 0, facts: {} };
  const end = Math.max(...notes.map((n) => n.end), ...hits.map((h) => h.at + 1));
  // The length of a bar comes from the chords or the sections when they are regular; otherwise the studio's own.
  const bar = p.atlas?.bar ?? STEPS_PER_BAR;
  const tune = tuneOf(p, notes);
  const bars = Array.from({ length: Math.ceil(end / bar) }, () => []);
  for (const n of tune.list) bars[Math.floor(n.at / bar)]?.push({ ...n, at: n.at % bar });
  const full = bars.map((b, i) => ({ b, i })).filter((x) => x.b.length);

  // Repetition that helps: a bar that reminds of an earlier one without being its photocopy.
  let exact = 0; let cousins = 0; let strange = 0;
  full.forEach(({ b }, k) => {
    if (!k) return;
    const best = Math.max(...full.slice(0, k).map((x) => alike(x.b, b)));
    if (best > 0.985) exact++; else if (best >= 0.45) cousins++; else strange++;
  });
  const n = Math.max(1, full.length - 1);
  const share = { exact: exact / n, cousins: cousins / n, strange: strange / n };
  const repetition = 100 * (0.6 * band(share.cousins, 0.3, 0.75, 0.3) + 0.4 * band(share.exact, 0.1, 0.6, 0.35));

  const rhythms = new Set(full.map((x) => rhythmKey(x.b))).size;
  const pitches = new Set(tune.list.map((x) => pc(x.pitch))).size;
  const lengths = new Set(tune.list.map((x) => Math.round(x.end - x.at))).size;
  const jumps = tune.list.slice(1).map((x, i) => Math.abs(x.pitch - tune.list[i].pitch));
  const leaps = jumps.filter((j) => j > 4).length / Math.max(1, jumps.length);
  const variety = 100 * (0.35 * band(rhythms / Math.max(1, Math.min(full.length, 16)), 0.25, 1, 0.25) + 0.25 * band(pitches, 5, 9, 3) + 0.2 * band(lengths, 3, 12, 3) + 0.2 * band(leaps, 0.08, 0.4, 0.2));

  // Rubs: semitones held against each other, weighted by how long they last. Muddy low thirds count half.
  let rub = 0; let shared = 0;
  const live = [];
  for (const a of notes) {
    for (let k = live.length - 1; k >= 0; k--) if (live[k].end <= a.at) live.splice(k, 1);
    for (const b of live) {
      const time = Math.min(a.end, b.end) - a.at;
      if (time <= 0.5) continue;
      shared += time;
      const d = Math.abs(a.pitch - b.pitch);
      if (d % 12 === 1 || d % 12 === 11) rub += time * (d === 1 || d === 13 ? 1 : 0.6);
      else if (d < 5 && d > 0 && Math.max(a.pitch, b.pitch) < 48) rub += time * 0.5;
    }
    live.push(a);
  }
  const rubs = shared ? rub / shared : 0;
  const scale = new Set((MODES[p.mode]?.steps ?? []).map((s) => pc(p.key + s)));
  const outside = scale.size ? mean(notes.map((x) => (scale.has(pc(x.pitch)) ? 0 : 1))) : 0;
  // Some scales are made of semitones: what is a slip in a major key is the sound itself in gagaku or in a twelve-tone row.
  const own = stepsOf(p);
  const clean = 100 * Math.max(0, 1 - rubs / (0.12 * Math.max(1, tightness(own) / tightness(MAJOR))));

  // Register: a tune that can be sung, above its harmony, and a bass that stays below.
  const list = tune.list.map((x) => x.pitch).sort((a, b) => a - b);
  const span = list[Math.floor(list.length * 0.97)] - list[Math.floor(list.length * 0.03)];
  const others = notes.filter((x) => x.track !== tune.id);
  const over = mean(tune.list.map((x) => { const top = Math.max(0, ...others.filter((o) => o.at < x.end && o.end > x.at && o.at <= x.at).slice(-8).map((o) => o.pitch)); return top > x.pitch + 2 ? 1 : 0; }));
  const register = 100 * (0.4 * band(span, 9, 22, 9) + 0.35 * (1 - over) + 0.25 * band(mean(list), 57, 80, 14));

  // Shape: the busiest stretch comes late and the ends are quieter.
  const parts = 12;
  const mass = new Array(parts).fill(0);
  for (const x of notes) mass[Math.min(parts - 1, Math.floor((x.at / end) * parts))] += x.v;
  for (const x of hits) mass[Math.min(parts - 1, Math.floor((x.at / end) * parts))] += x.v * 0.4;
  const top = Math.max(...mass);
  const peak = mass.indexOf(top) / (parts - 1);
  const depth = 1 - Math.min(...mass) / top;
  const arc = 100 * (0.45 * band(depth, 0.35, 0.95, 0.3) + 0.35 * band(peak, 0.4, 0.92, 0.35) + 0.2 * (mass[0] < top * 0.75 ? 1 : 0.2));

  const total = 0.24 * variety + 0.22 * repetition + 0.24 * clean + 0.16 * register + 0.14 * arc;
  const r = (x) => Math.round(x * 10) / 10;
  return { total: r(total), variety: r(variety), repetition: r(repetition), clean: r(clean), register: r(register), arc: r(arc), facts: { bars: bars.length, notes: notes.length, rubs: r(rubs * 100), outside: r(outside * 100), span, exact: r(share.exact * 100), cousins: r(share.cousins * 100), strange: r(share.strange * 100), over: r(over * 100), steps: r(100 * jumps.filter((j) => j <= 2).length / Math.max(1, jumps.length)), pace: r((notes.length + hits.length) / (end * 15 / p.bpm)), depth: r(depth * 100) } };
}
