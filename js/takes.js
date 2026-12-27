// Takes of an audio region: laps of a loop recording and the best take for each stretch.
// A region may carry `comp`: [{ from, take }], in steps from its start. Each entry lasts until the
// next one. Entries outside the region are kept, so trimming an edge and pulling it back loses
// nothing. Without `comp` the whole region plays `active`.

export const MAX_TAKES = 50;
/** Crossfade between two takes, in seconds, centred on the cut. */
export const CROSSFADE = 0.008;
const GRID = 8; // cuts live on eighths of a step
const LIMIT = 8192;

const snap = (v) => Math.round(v * GRID) / GRID;

/** Merge neighbours that play the same take. */
function tidy(comp) {
  const out = [];
  for (const x of comp) if (x.take !== out.at(-1)?.take) out.push(x);
  return out;
}

/** What plays inside the region: [{ from, to, take }], without gaps. */
export function piecesOf(c) {
  if (!c.comp?.length) return [{ from: 0, to: c.length, take: c.active }];
  const out = [];
  c.comp.forEach((x, i) => {
    const from = i ? Math.max(0, x.from) : 0;
    const to = Math.min(c.length, c.comp[i + 1]?.from ?? c.length);
    if (to > from) out.push({ from, to, take: x.take });
  });
  return tidy(out).map((x, i, all) => ({ ...x, to: all[i + 1]?.from ?? c.length }));
}

/** Use one take between two points of the region. */
export function chooseStretch(c, from, to, take) {
  const a = Math.max(0, snap(Math.min(from, to)));
  const b = Math.min(c.length, snap(Math.max(from, to)));
  if (!(b > a) || !c.takes.includes(take)) return false;
  const old = c.comp?.length ? c.comp : [{ from: 0, take: c.active }];
  const after = old.filter((x) => x.from <= b).at(-1) ?? old[0];
  const comp = old.filter((x) => x.from < a);
  // The first entry reaches back to the start of the region wherever it is written.
  if (!comp.length && a > 0) comp.push({ from: 0, take: old[0].take });
  comp.push({ from: a, take });
  if (b < c.length || old.some((x) => x.from > b)) comp.push({ from: b, take: after.take });
  comp.push(...old.filter((x) => x.from > b));
  setComp(c, comp);
  return true;
}

/** Use one take for the whole region. */
export function chooseTake(c, take) {
  if (!c.takes.includes(take)) return;
  delete c.comp;
  c.active = take;
}

function setComp(c, comp) {
  const next = tidy(comp);
  if (next.length > 1) c.comp = next;
  else {
    delete c.comp;
    c.active = next[0].take;
  }
}

/** The left edge of the region moved right by `delta` steps (negative: left). */
export function shiftComp(c, delta) {
  if (c.comp) c.comp = c.comp.map((x) => ({ ...x, from: x.from - delta }));
}

/** Valid cuts of a stored region, or null when it plays a single take. */
export function normalizeComp(list, takes) {
  if (!Array.isArray(list)) return null;
  const byStart = new Map();
  for (const x of list.slice(0, 1000)) {
    if (x && Number.isFinite(x.from) && Math.abs(x.from) <= LIMIT && takes.includes(x.take)) byStart.set(snap(x.from), { from: snap(x.from), take: x.take });
  }
  const comp = tidy([...byStart.values()].sort((a, b) => a.from - b.from));
  return comp.length > 1 ? comp : null;
}

/**
 * Split a loop recording into laps.
 * @param {number[]} marks clock time of the start of every lap, as the transport played it
 * @param {number} end clock time when recording stopped
 * @returns {{ start: number, seconds: number, whole: boolean }[]}
 */
export function lapsOf(marks, end, lapSeconds) {
  const out = [];
  marks.forEach((start, i) => {
    const stop = Math.min(end, marks[i + 1] ?? Infinity);
    const seconds = stop - start;
    // Pressing Stop just after a new lap began is not another try.
    if (seconds < 0.25) return;
    out.push({ start, seconds, whole: marks[i + 1] !== undefined && marks[i + 1] <= end || seconds >= lapSeconds - 0.02 });
  });
  return out;
}

/** The lap a new region should play: the last one, unless it was cut before its middle. */
export function bestLap(laps, lapSeconds) {
  const last = laps.length - 1;
  return last > 0 && !laps[last].whole && laps[last].seconds < lapSeconds / 2 ? last - 1 : last;
}
