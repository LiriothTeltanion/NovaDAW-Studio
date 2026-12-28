// Bring tracks from another song into this one: their notes, sound, clips, curves and movements, without touching what is here.
import { groupById, MAX_GROUPS } from './groups.js';
import { emptyPattern, MAX_TRACKS, notesOf, PATTERN_IDS, stepsOf, trackOf } from './project.js';
import { uid } from './util.js';

const copy = (x) => structuredClone(x);
/** Semitones between two keys by the short way: −5…6. */
export const keyGap = (from, to) => { const up = (((to - from) % 12) + 12) % 12; return up > 6 ? up - 12 : up; };

const plays = (pattern, t) => (t.type === 'drum' ? stepsOf(pattern, t.id).some((v) => v > 0) : notesOf(pattern, t.id).length > 0) || pattern.automation.some((l) => l.target.startsWith(`${t.id}.`));

/** Tracks of a song worth bringing: the ones that play something, with their clips counted. */
export const offered = (q) => q.tracks.map((t) => ({ track: t, clips: q.clips.filter((c) => c.track === t.id && !c.mute).length, notes: Object.values(q.patterns).some((x) => plays(x, t)) })).filter((x) => x.clips || x.notes);

/**
 * Where each pattern of the other song will live here. New tracks have new names inside a pattern, so they can
 * share one of ours if it lasts the same: the same letter first, then the same title, then a free letter.
 */
function homesFor(p, q, wanted) {
  const homes = new Map();
  const taken = new Set();
  const fits = (id, from) => p.patterns[id] && p.patterns[id].bars === from.bars && !taken.has(id);
  const settle = (id, home) => { homes.set(id, home); taken.add(home); };
  for (const id of wanted) if (fits(id, q.patterns[id]) && p.patterns[id].label === q.patterns[id].label) settle(id, id);
  for (const id of wanted) {
    if (homes.has(id)) continue;
    const from = q.patterns[id];
    const same = from.label && Object.keys(p.patterns).find((x) => fits(x, from) && p.patterns[x].label === from.label);
    const free = !same && PATTERN_IDS.find((x) => !p.patterns[x]);
    const home = same || free || Object.keys(p.patterns).find((x) => fits(x, from));
    if (!home) continue;
    p.patterns[home] ??= emptyPattern(from.bars, from.label);
    settle(id, home);
  }
  return homes;
}

/**
 * @param p this song (changed in place) @param q the other one @param ids its tracks to bring
 * @returns {{ tracks: string[], clips: number, left: number, lost: number }} new ids, clips placed, tracks and patterns that did not fit
 */
export function bringTracks(p, q, ids, { transpose = false } = {}) {
  const chosen = q.tracks.filter((t) => ids.includes(t.id));
  const room = Math.max(0, MAX_TRACKS - p.tracks.length);
  const mine = new Map(); // id there → id here
  const groups = new Map();
  const gap = transpose ? keyGap(q.key, p.key) : 0;
  const names = new Set(p.tracks.map((t) => t.name));
  for (const src of chosen.slice(0, room)) {
    const t = copy(src);
    t.id = uid('t');
    mine.set(src.id, t.id);
    for (let n = 2; names.has(t.name); n++) t.name = `${src.name.slice(0, 36)} ${n}`;
    names.add(t.name);
    delete t.frozen;
    const group = groupById(q, src.group);
    t.group = null;
    if (group) {
      const known = groups.get(group.id) ?? p.groups.find((g) => g.name === group.name)?.id;
      if (known) { t.group = known; groups.set(group.id, known); } else if (p.groups.length < MAX_GROUPS) {
        const made = { ...copy(group), id: uid('g') };
        made.mixer.duckFrom = null;
        p.groups.push(made);
        groups.set(group.id, made.id);
        t.group = made.id;
      }
    }
    p.tracks.push(t);
  }
  const brought = chosen.filter((t) => mine.has(t.id));
  /** Who a track listened to there: the same one if it came, or ours of the same kind. */
  const twin = (id) => mine.get(id) ?? p.tracks.find((t) => t.kind === trackOf(q, id)?.kind && ![...mine.values()].includes(t.id))?.id ?? null;
  for (const src of brought) {
    const t = trackOf(p, mine.get(src.id));
    t.mixer.duckFrom = src.mixer.duckFrom ? twin(src.mixer.duckFrom) : null;
    if (t.mods) {
      for (const m of t.mods) if (m.source) m.source = twin(m.source);
      t.mods = t.mods.filter((m) => m.kind !== 'follow' || m.source);
      if (!t.mods.length) delete t.mods;
    }
  }

  const wanted = Object.keys(q.patterns).filter((id) => brought.some((t) => plays(q.patterns[id], t) || q.clips.some((c) => c.track === t.id && c.pattern === id)));
  const homes = homesFor(p, q, wanted);
  for (const [id, home] of homes) {
    const from = q.patterns[id];
    const to = p.patterns[home];
    for (const src of brought) {
      const t = mine.get(src.id);
      if (from.drums[src.id]) to.drums[t] = copy(from.drums[src.id]);
      if (from.rolls[src.id]) to.rolls[t] = copy(from.rolls[src.id]);
      if (from.detail?.[src.id]) (to.detail ??= {})[t] = copy(from.detail[src.id]);
      if (from.notes[src.id]) to.notes[t] = from.notes[src.id].map((n) => ({ ...copy(n), pitch: Math.min(108, Math.max(21, n.pitch + gap)) }));
      for (const lane of from.automation) if (lane.target.startsWith(`${src.id}.`)) to.automation.push({ ...copy(lane), target: `${t}${lane.target.slice(src.id.length)}` });
    }
  }
  let clips = 0;
  for (const c of q.clips) {
    const track = mine.get(c.track);
    if (!track || (c.pattern && !homes.has(c.pattern))) continue;
    const made = { ...copy(c), id: uid('c'), track };
    if (c.pattern) made.pattern = homes.get(c.pattern);
    else if (gap || q.bpm !== p.bpm || c.warp?.follow) {
      // A recording keeps its place in the bars: it follows the tempo of this song.
      const w = { bpm: null, follow: false, semis: 0, cents: 0, ...c.warp };
      if (!w.follow && q.bpm !== p.bpm) { w.bpm = q.bpm; w.follow = true; }
      w.semis = Math.max(-12, Math.min(12, w.semis + gap));
      made.warp = w;
    }
    p.clips.push(made);
    clips++;
  }
  for (const curve of q.curves) {
    const owner = brought.find((t) => curve.target.startsWith(`${t.id}.`));
    if (owner) p.curves.push({ target: `${mine.get(owner.id)}${curve.target.slice(owner.id.length)}`, points: copy(curve.points) });
  }
  const have = new Set(p.pool.map((x) => x.id));
  const used = new Set(q.clips.filter((c) => c.takes && mine.has(c.track)).flatMap((c) => c.takes));
  for (const x of q.pool) if (used.has(x.id) && !have.has(x.id)) p.pool.push(copy(x));
  return { tracks: [...mine.values()], clips, left: chosen.length - mine.size, lost: wanted.length - homes.size };
}
