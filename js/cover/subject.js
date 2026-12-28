// Where the subject of a photograph is, so that the title keeps off it, and the paper that some generated pictures bring
// around them. Pure arithmetic over RGBA pixels: the same picture always gives the same answer.

const at = (d, i) => [d[i], d[i + 1], d[i + 2]];
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * 0.8);
const median = (list) => { const s = [...list].sort((a, b) => a - b); return s[s.length >> 1] ?? 0; };

/**
 * The sheet of paper with rounded corners that a picture was painted on. Returns the part worth keeping as
 * { x, y, w, h } from 0 to 1, or null when the picture reaches its own edges.
 */
export function paperEdge(d, w, h) {
  const corners = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].map(([cx, cy]) => cornerOf(d, w, h, cx, cy, 26, 1.52) ?? cornerOf(d, w, h, cx, cy, 13, 1.7)).filter(Boolean);
  if (corners.length < 3) return null;
  // The smallest inset without any of it, and a little more for the torn or shaded rim of the sheet.
  let inset = 0;
  for (const mine of corners) for (const i of mine) { const [x, y] = [i % w, (i / w) | 0]; inset = Math.max(inset, Math.min(Math.min(x, w - 1 - x) / w, Math.min(y, h - 1 - y) / h) + 1 / w); }
  inset = Math.min(0.09, Math.max(0.03, inset + 0.018));
  const [left, right, top, bottom] = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => Math.max(inset, rimOf(d, w, h, dx, dy)));
  return { x: left, y: top, w: 1 - left - right, h: 1 - top - bottom };
}
/** How deep the rim of a sheet goes on one side: torn fibres and their shade, line by line, against the paper further in. */
function rimOf(d, w, h, dx, dy) {
  const [deep, long] = dx ? [w, h] : [h, w];
  const line = (k) => {
    const sum = [0, 0, 0];
    let rough = 0;
    let last = null;
    const from = Math.round(long * 0.08);
    for (let i = from; i < long - from; i++) {
      const x = dx ? (dx > 0 ? k : w - 1 - k) : i;
      const y = dx ? i : dy > 0 ? k : h - 1 - k;
      const c = at(d, (y * w + x) * 4);
      for (let j = 0; j < 3; j++) sum[j] += c[j];
      if (last) rough += apart(c, last);
      last = c;
    }
    const n = long - from * 2;
    return { colour: sum.map((v) => v / n), rough: rough / n };
  };
  const inner = [0.1, 0.11, 0.12, 0.13].map((v) => line(Math.round(deep * v)));
  const calm = [0, 1, 2].map((j) => median(inner.map((x) => x.colour[j])));
  const usual = median(inner.map((x) => x.rough));
  for (let k = Math.round(deep * 0.07); k >= 0; k--) { const x = line(k); if (apart(x.colour, calm) > 16 || x.rough > usual * 1.9 + 1.5) return (k + 1) / deep + 0.008; }
  return 0;
}
/** The pixels beyond a rounded corner: one plain colour that does not get far and ends in a step, not in a slow change of light. */
function cornerOf(d, w, h, cx, cy, slack, steep) {
  const limit = w * h * 0.008;
  let inside = 0; // what lies along the very edge may run all the way round
  const start = cy * w + cx;
  const first = at(d, start * 4);
  const own = new Uint8Array(w * h);
  own[start] = 1;
  const [mine, wall, queue] = [[], [], [start]];
  while (queue.length) {
    const i = queue.pop();
    mine.push(i);
    const [x, y] = [i % w, (i / w) | 0];
    if (Math.min(x, w - 1 - x) > w * 0.02 && Math.min(y, h - 1 - y) > h * 0.02 && ++inside > limit) return null;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const j = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h || own[j]) continue;
      own[j] = 1;
      const far = apart(at(d, j * 4), first);
      if (far <= slack) { queue.push(j); continue; }
      // One pixel more towards the middle: a slow change of light barely moves there, the rim of a sheet does.
      const k = Math.min(h - 1, Math.max(0, ny + (cy ? -1 : 1))) * w + Math.min(w - 1, Math.max(0, nx + (cx ? -1 : 1)));
      wall.push(Math.max(far, apart(at(d, k * 4), first)));
    }
  }
  return median(wall) > slack * steep ? mine : null;
}

export const GRID = 48;
/**
 * The colour that a row would have with nothing on it: a gentle curve from side to side (light falls off towards the
 * edges), drawn from the sides and then from whatever agrees with it.
 */
function groundOf(row, n) {
  const u = (c) => (c / (n - 1)) * 2 - 1;
  let weight = row.map((_, c) => (Math.abs(u(c)) > 0.62 ? 1 : 0.02));
  let curve = null;
  for (let pass = 0; pass < 4; pass++) {
    curve = [0, 1, 2].map((k) => parabola(row.map((x, c) => [u(c), x[k], weight[c]])));
    const said = (c) => curve.map((f) => f(u(c)));
    weight = row.map((x, c) => 1 / (1 + (apart(x, said(c)) / 14) ** 2) * (Math.abs(u(c)) > 0.62 ? 1.4 : 0.7));
  }
  return (c) => curve.map((f) => f(u(c)));
}
/** Least squares of y = a + b·x + c·x², with a little weight against bending. */
function parabola(points) {
  const m = [[1e-3, 0, 0, 0], [0, 0.4, 0, 0], [0, 0, 0.8, 0]];
  for (const [x, y, w] of points) { const v = [1, x, x * x]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) m[i][j] += w * v[i] * v[j]; m[i][3] += w * v[i] * y; } }
  for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) if (j !== i) { const f = m[j][i] / m[i][i]; for (let k = i; k < 4; k++) m[j][k] -= f * m[i][k]; } }
  const [a, b, c] = m.map((r, i) => r[3] / r[i]);
  return (x) => a + b * x + c * x * x;
}
/**
 * How much every part of a picture draws the eye, from 0 to 1, on a grid of GRID × GRID: what departs from the colour of
 * its own height (sky, ground and water change upwards, not sideways) and the detail it has.
 */
export function subjectMap(d, w, h, n = GRID) {
  const cell = [];
  const detail = new Float32Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const [x0, x1, y0, y1] = [Math.floor((c * w) / n), Math.max(Math.floor((c * w) / n) + 1, Math.floor(((c + 1) * w) / n)), Math.floor((r * h) / n), Math.max(Math.floor((r * h) / n) + 1, Math.floor(((r + 1) * h) / n))];
    const sum = [0, 0, 0];
    let [k, e] = [0, 0];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; k++;
      if (x + 1 < w && y + 1 < h) e += Math.abs(d[i + 1] - d[i + 5]) + Math.abs(d[i + 1] - d[i + w * 4 + 1]);
    }
    cell.push(sum.map((v) => v / k));
    detail[r * n + c] = e / k;
  }
  const out = new Float32Array(n * n);
  const grain = median(detail);
  for (let r = 0; r < n; r++) {
    const ground = groundOf(cell.slice(r * n, r * n + n), n);
    for (let c = 0; c < n; c++) {
      const i = r * n + c;
      const odd = Math.min(apart(cell[i], ground(c)), 150) / 150;
      const fine = Math.min(1, Math.max(0, detail[i] - grain * 1.8) / 34);
      // A glow without edges is light, not a thing.
      let step = 0;
      for (const [a, b] of [[r - 2, c], [r + 2, c], [r, c - 2], [r, c + 2]]) if (a >= 0 && b >= 0 && a < n && b < n) step = Math.max(step, apart(cell[i], cell[a * n + b]));
      out[i] = Math.min(1, Math.max(0, odd - 0.07) * 1.7 * (step > 34 || odd > 0.5 ? 1 : step / 34) + fine * 0.8);
    }
  }
  // Smoothed once, so that a subject is a whole and dust is nothing.
  const soft = new Float32Array(n * n);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    let [s, k] = [0, 0];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const [y, x] = [r + a, c + b]; if (y >= 0 && x >= 0 && y < n && x < n) { const g = a || b ? 1 : 2; s += out[y * n + x] * g; k += g; } }
    const v = s / k;
    soft[r * n + c] = v < 0.12 ? 0 : v;
  }
  // What has no clear edge anywhere is a glow in the sky or a shade on the water, not a thing.
  const seen = new Uint8Array(n * n);
  const faint = [];
  let things = 0;
  for (let i = 0; i < soft.length; i++) {
    if (!soft[i] || seen[i]) continue;
    const mine = [];
    const queue = [i];
    seen[i] = 1;
    let sharp = 0;
    while (queue.length) {
      const j = queue.pop();
      mine.push(j);
      const [r, c] = [(j / n) | 0, j % n];
      for (const [a, b] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const k = a * n + b;
        sharp = Math.max(sharp, apart(cell[j], cell[k]));
        if (soft[k] && !seen[k]) { seen[k] = 1; queue.push(k); }
      }
    }
    if (sharp < 26) faint.push(mine); else things++;
  }
  if (things) for (const mine of faint) for (const j of mine) soft[j] = 0;
  return soft;
}

/** The box that holds the subject: nine tenths of what the map has, from 0 to 1. */
export function subjectBox(map, n = GRID, share = 0.92) {
  let all = 0;
  const [rows, cols] = [new Float32Array(n), new Float32Array(n)];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const v = map[r * n + c]; rows[r] += v; cols[c] += v; all += v; }
  if (all < 1e-6) return null;
  const span = (list) => { let [a, b, left] = [0, n - 1, all * (1 - share)]; while (a < b) { const [x, y] = [list[a], list[b]]; const low = Math.min(x, y); if (low > left) break; left -= low; if (x <= y) a++; else b--; }
    // Thin ends, as the tip of a flame or the last leaves, still belong to it.
    const least = Math.max(...list) * 0.04;
    while (a > 0 && list[a - 1] > least) a--;
    while (b < n - 1 && list[b + 1] > least) b++;
    return [a / n, (b + 1) / n];
  };
  const [x0, x1] = span(cols);
  const [y0, y1] = span(rows);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
