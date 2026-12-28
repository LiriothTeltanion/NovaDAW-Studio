// Automation by points along the song: evaluation, editing, thinning and typed values.
// A curve is { target, points: [{ step, value 0..1, shape }] }; the shape is the way to the next point.
// Two points may share a step: the value jumps there.
import { AUTO_DEFS, denorm, norm, parseTarget } from './project.js';
import { clamp } from './util.js';

export const SHAPES = { line: 'Recta', smooth: 'Suave', hold: 'Mantener' };
const TICKS = 24;
const MAX_STEP = 6400;
const MAX_POINTS = 4000;
const tick = (v) => Math.round(v * TICKS) / TICKS;

/** Index of the last point at or before a step (−1 before the first). */
function indexAt(points, step) {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].step <= step) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

const between = (a, b, step) => {
  if (a.shape === 'hold') return a.value;
  const t = (step - a.step) / (b.step - a.step);
  return a.value + (b.value - a.value) * (a.shape === 'smooth' ? t * t * (3 - 2 * t) : t);
};

/** Normalised value of a curve at a step: flat before the first point and after the last. */
export function curveValue(points, step) {
  const i = indexAt(points, step);
  if (i < 0) return points[0].value;
  return i === points.length - 1 ? points[i].value : between(points[i], points[i + 1], step);
}

/** The moments inside a step where a curve is written: four when it moves, one when it is flat. */
export function curveWrites(points, step) {
  const values = [0, 0.25, 0.5, 0.75].map((x) => [x, curveValue(points, step + x)]);
  return values.filter(([, v], i) => i === 0 || Math.abs(v - values[i - 1][1]) > 1e-6);
}

/** Sorted, clean list: at most two points on the same step and none repeated. */
export function tidy(points) {
  const sorted = points.map((q, i) => [q, i]).sort((a, b) => a[0].step - b[0].step || a[1] - b[1]).map(([q]) => q);
  const out = [];
  for (const q of sorted) {
    if (out.at(-1)?.step === q.step && out.at(-1).value === q.value) out.pop();
    else if (out.length > 1 && out.at(-1).step === q.step && out.at(-2).step === q.step) out.pop();
    out.push(q);
  }
  return out;
}

/** Validate the curves of a stored song. */
export function normalizeCurves(raw, valid) {
  const out = [];
  const seen = new Set();
  for (const c of Array.isArray(raw) ? raw : []) {
    if (!c || !Array.isArray(c.points) || seen.has(c.target) || !valid(c.target)) continue;
    const points = tidy(c.points.filter((q) => q && Number.isFinite(q.step) && Number.isFinite(q.value)).slice(0, MAX_POINTS)
      .map((q) => ({ step: tick(clamp(q.step, 0, MAX_STEP)), value: clamp(q.value, 0, 1), shape: Object.hasOwn(SHAPES, String(q.shape)) ? q.shape : 'line' })));
    if (!points.length) continue;
    seen.add(c.target);
    out.push({ target: c.target, points });
  }
  return out;
}

export const curveOf = (p, target) => p.curves.find((c) => c.target === target) ?? null;

/** Add a point (replacing one on the same step) and return its index. */
export function addPoint(curve, step, value) {
  const at = tick(clamp(step, 0, MAX_STEP));
  const i = indexAt(curve.points, at);
  const shape = curve.points[Math.max(0, i)]?.shape ?? 'line';
  const point = { step: at, value: clamp(value, 0, 1), shape };
  if (i >= 0 && curve.points[i].step === at) curve.points[i] = point;
  else curve.points.splice(i + 1, 0, point);
  return curve.points.indexOf(point);
}

/** Move a point without letting it jump over its neighbours. */
export function movePoint(curve, i, step, value) {
  const q = curve.points[i];
  q.step = tick(clamp(step, curve.points[i - 1]?.step ?? 0, curve.points[i + 1]?.step ?? MAX_STEP));
  q.value = clamp(value, 0, 1);
}

/** Remove a point; a curve with no points left goes away. */
export function removePoint(p, target, i) {
  const curve = curveOf(p, target);
  curve.points.splice(i, 1);
  if (!curve.points.length) p.curves = p.curves.filter((c) => c !== curve);
}

/** Make sure there is a point at `at` without changing how the curve sounds. */
export function cutCurve(points, at) {
  if (points.some((q) => q.step === at)) return points;
  const i = indexAt(points, at);
  const value = curveValue(points, at);
  if (i < 0) return [{ step: at, value, shape: 'hold' }, ...points];
  const a = points[i];
  const b = points[i + 1];
  if (!b || a.shape !== 'smooth' || a.value === b.value) return [...points.slice(0, i + 1), { step: at, value, shape: b ? a.shape : 'hold' }, ...points.slice(i + 1)];
  // Half of a smooth step is not a smooth step: follow its shape with short lines.
  const steps = new Set([at]);
  for (let k = 1; k < 12; k++) steps.add(tick(a.step + ((b.step - a.step) * k) / 12));
  const inner = [...steps].filter((s) => s > a.step && s < b.step).sort((x, y) => x - y).map((s) => ({ step: s, value: between(a, b, s), shape: 'line' }));
  return [...points.slice(0, i), { ...a, shape: 'line' }, ...inner, ...points.slice(i + 1)];
}

/** Replace a stretch of a curve with new points; what was before and after stays as it sounded. */
export function replaceStretch(points, inside, start, end) {
  if (!points.length) return tidy(inside);
  const cut = cutCurve(cutCurve(points, start), end);
  const first = cut.findIndex((q) => q.step === start);
  const last = cut.findLastIndex((q) => q.step === end);
  return tidy([...cut.slice(0, first + 1), ...inside, ...cut.slice(last)]);
}

/** Fewer points for the same line (Ramer–Douglas–Peucker, measured in value). */
export function thin(points, tolerance = 0.012) {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]);
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = 0;
    let at = -1;
    const [p, q] = [points[a], points[b]];
    for (let i = a + 1; i < b; i++) {
      const line = q.step === p.step ? p.value : p.value + ((q.value - p.value) * (points[i].step - p.step)) / (q.step - p.step);
      const d = Math.abs(points[i].value - line);
      if (d > worst) { worst = d; at = i; }
    }
    if (worst > tolerance) { keep.add(at); stack.push([a, at], [at, b]); }
  }
  return points.filter((_, i) => keep.has(i));
}

/** Points for a recorded movement. Pauses stay flat instead of turning into slow ramps. */
export function fromSamples(samples, tolerance) {
  const full = [];
  for (const s of samples) {
    const last = full.at(-1);
    const step = tick(s.step);
    if (last && step - last.step > 0.75 && last.value !== s.value) full.push({ step: tick(step - 0.25), value: last.value, shape: 'line' });
    full.push({ step, value: s.value, shape: 'line' });
  }
  // Several readings on one tick: the first and the last tell the whole story.
  return thin(tidy(full), tolerance);
}

// ---------- when time is inserted or removed ----------

export const extractCurves = (curves, start, length) => curves.map((c) => {
  const cut = cutCurve(cutCurve(c.points, start), start + length);
  const from = cut.findLastIndex((q) => q.step === start);
  const to = cut.findIndex((q) => q.step === start + length);
  return { target: c.target, points: cut.slice(from, to + 1).map((q) => ({ ...q, step: q.step - start })) };
});

export const openCurves = (curves, at, length) => curves.map((c) => {
  const inside = c.points[0].step < at && c.points.at(-1).step > at;
  const points = inside ? cutCurve(c.points, at) : c.points;
  if (!inside) return { ...c, points: points.map((q) => (q.step >= at ? { ...q, step: q.step + length } : { ...q })) };
  const first = points.findIndex((q) => q.step === at);
  const last = points.findLastIndex((q) => q.step === at);
  return { ...c, points: tidy([...points.slice(0, first), { ...points[first], shape: 'hold' }, ...points.slice(last).map((q) => ({ ...q, step: q.step + length }))]) };
});

export const closeCurves = (curves, start, length) => curves.map((c) => {
  const end = start + length;
  if (c.points.at(-1).step <= start) return c;
  if (c.points[0].step >= end) return { ...c, points: c.points.map((q) => ({ ...q, step: q.step - length })) };
  const cut = cutCurve(cutCurve(c.points, start), end);
  const first = cut.findIndex((q) => q.step === start);
  const last = cut.findLastIndex((q) => q.step === end);
  return { ...c, points: tidy([...cut.slice(0, first + 1), ...cut.slice(last).map((q) => ({ ...q, step: q.step - length }))]) };
});

/** Put copied stretches back at `at`, over the space that was opened for them. */
export function pasteCurves(curves, copied, at, length) {
  return curves.map((c) => {
    const src = copied.find((x) => x.target === c.target);
    const flat = src?.points.every((q) => q.value === c.points[0].value) && c.points.every((q) => q.value === c.points[0].value);
    return src && !flat ? { ...c, points: replaceStretch(c.points, src.points.map((q) => ({ ...q, step: q.step + at })), at, at + length) } : c;
  });
}

// ---------- typed values ----------

/**
 * The same curve, higher, wilder or later, without drawing it again.
 * lift: decibels on a volume, share of the range elsewhere. spread: 1 as it is, 0 flat, 2 twice as wide.
 * shift: steps. span: [start, end] to touch only a stretch; what is outside stays as it sounded.
 */
export function retouch(target, points, { lift = 0, spread = 1, shift = 0, span = null } = {}) {
  if (!points.length || (!lift && spread === 1 && !shift)) return points;
  const { param } = parseTarget(target);
  const inside = span ? cutCurve(cutCurve(points, span[0]), span[1]).filter((q) => q.step >= span[0] && q.step <= span[1]) : points;
  const middle = inside.reduce((sum, q) => sum + q.value, 0) / inside.length;
  const move = (v) => {
    const wide = clamp(middle + (v - middle) * spread, 0, 1);
    return clamp(param === 'volume' ? norm(param, denorm(param, wide) * 10 ** (lift / 20)) : wide + lift, 0, 1);
  };
  const next = inside.map((q) => ({ ...q, step: Math.max(0, tick(q.step + shift)), value: move(q.value) }));
  if (!span) return tidy(next);
  const edge = (step) => ({ step, value: curveValue(next, step), shape: 'line' });
  return replaceStretch(points, [edge(span[0]), ...next.filter((q) => q.step > span[0] && q.step < span[1]), edge(span[1])], ...span);
}

/** Read what someone types for a parameter («-6 dB», «der 20», «1,2 kHz», «40 %»). Normalised value, or null. */
export function parseValue(target, text) {
  const { param } = parseTarget(target);
  const d = AUTO_DEFS[param];
  const s = String(text).trim().toLowerCase().replace(/−/g, '-').replace(',', '.');
  const n = Number.parseFloat(s.match(/-?\d*\.?\d+/)?.[0]);
  if (param === 'volume') {
    if (/^-?\s*(∞|inf)/.test(s)) return 0;
    if (!Number.isFinite(n)) return null;
    return norm(param, s.includes('%') ? n / 100 : 10 ** (n / 20));
  }
  if (param === 'pan' && /^c/.test(s)) return 0.5;
  if (!Number.isFinite(n)) return null;
  if (param === 'pan') return norm(param, (/^i/.test(s) ? -Math.abs(n) : n) / 100);
  if (d.log) return norm(param, /\dk|\d\s*k/.test(s) ? n * 1000 : n);
  const percent = !['resonance', 'formant', 'vibDepth'].includes(param);
  return norm(param, percent ? n / 100 : n);
}
export const curveReal = (target, value) => denorm(parseTarget(target).param, value);
