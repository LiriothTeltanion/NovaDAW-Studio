// Title and picture side by side: moves, shrinks or grows a photograph so that its subject stays clear of the letters,
// and finds the place, the side and the size of the title that need it least. Units: the design units of the cover.
import { GRID, paperEdge, subjectBox, subjectMap } from './subject.js';
import { canvasOf } from './paint.js';

/** What a picture has, read once: { map, box, crop, sum }. `box` and `map` are measured inside `crop`. */
export function study(img) {
  const [iw, ih] = [img.naturalWidth ?? img.width, img.naturalHeight ?? img.height];
  const look = (crop) => {
    // Every browser shrinks a picture in its own way: here the last step is a plain average, the same in all of them.
    const c = canvasOf(1024, 1024);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, crop.x * iw, crop.y * ih, crop.w * iw, crop.h * ih, 0, 0, 1024, 1024);
    return quarter(g.getImageData(0, 0, 1024, 1024).data, 1024);
  };
  const whole = { x: 0, y: 0, w: 1, h: 1 };
  let data = look(whole);
  const crop = paperEdge(data, 256, 256) ?? whole;
  if (crop !== whole) data = look(crop);
  return { crop, ...measure(subjectMap(data, 256, 256)) };
}
/** RGBA pixels of a square of `n`, four times smaller. */
export function quarter(d, n) {
  const m = n / 4;
  const out = new Uint8ClampedArray(m * m * 4);
  for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) for (let k = 0; k < 4; k++) {
    let s = 0;
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) s += d[((y * 4 + b) * n + x * 4 + a) * 4 + k];
    out[(y * m + x) * 4 + k] = s / 16;
  }
  return out;
}
export function measure(map, n = GRID) {
  const sum = new Float64Array((n + 1) ** 2);
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) sum[(r + 1) * (n + 1) + c + 1] = map[r * n + c] + sum[r * (n + 1) + c + 1] + sum[(r + 1) * (n + 1) + c] - sum[r * (n + 1) + c];
  return { map, box: subjectBox(map, n) ?? { x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, sum };
}
/** Share of the subject inside a rectangle of the picture (0 to 1). */
function inside({ sum }, x0, y0, x1, y1, n = GRID) {
  const f = (v) => Math.max(0, Math.min(n, v * n));
  const [a, b, c, d] = [Math.floor(f(x0)), Math.floor(f(y0)), Math.ceil(f(x1)), Math.ceil(f(y1))];
  if (c <= a || d <= b) return 0;
  const s = (r, k) => sum[r * (n + 1) + k];
  return (s(d, c) - s(b, c) - s(d, a) + s(b, a)) / (sum.at(-1) || 1);
}

/**
 * One axis of the picture on the page. The span of the subject keeps its proportion; what is left at each side is cut, or
 * stretched little by little when it does not reach the edge. `to(u)` goes from the picture (0 to 1) to the page.
 */
function axis(size, long, scale, shift, a, b) {
  // A subject keeps a margin of the page, unless the picture itself already cuts it.
  const [m0, m1] = [a > 0.03 ? size * 0.028 : 0, b < 0.97 ? size * 0.028 : 0];
  const px = long * scale; // length of the whole picture on the page at this scale
  const mid = (a + b) / 2;
  const at = size / 2 + (mid - 0.5) * px + shift; // where the middle of the subject falls
  const [p0, p1] = [at - (mid - a) * px, at + (b - mid) * px];
  // Room before the subject on the page against what the picture has for it.
  const side = (room, has) => ({ room, has, bend: room > has * 1.001 && has > 0 ? (room - has) / has ** 2 : 0, ratio: has > 1 ? room / has : room > 1 ? 99 : 1 });
  const [low, high] = [side(p0, a * px), side(size - p1, (1 - b) * px)];
  const out = (d, s) => d + s.bend * d * d; // distance from the subject on the page, given the one on the picture
  const back = (d, s) => (s.bend ? (2 * Math.max(0, d)) / (1 + Math.sqrt(1 + 4 * s.bend * Math.max(0, d))) : d);
  return {
    p0, p1, stretch: Math.max(1, low.ratio, high.ratio),
    to: (u) => (u < a ? p0 - out((a - u) * px, low) : u > b ? p1 + out((u - b) * px, high) : p0 + (u - a) * px),
    from: (p) => (p < p0 ? a - back(p0 - p, low) / px : p > p1 ? b + back(p - p1, high) / px : a + (p - p0) / px),
    cut: (Math.max(0, m0 - p0) + Math.max(0, p1 - size + m1)) / Math.max(1, p1 - p0),
  };
}

const PAD = 36;
// An empty band can be stretched to twice its size without a trace; further, only when nothing else frees the subject.
const MOST = 3.8;
const pull = (r) => 0.16 * (r - 1) + 0.24 * Math.max(0, r - 2.1);
const SCALES = [1, 0.93, 0.86, 1.1, 0.79, 0.72, 0.66];
/** How much of the subject the letters would cover, from 0 to 1. */
const covered = (s, X, Y, boxes, pad = PAD) => boxes.reduce((all, [x, y, w, h]) => all + inside(s, X.from(x - pad), Y.from(y - pad), X.from(x + w + pad), Y.from(y + h + pad)), 0);

/**
 * The best place for a picture of `ratio` (width / height) under these letters.
 * @returns {{ X, Y, cost, hidden, scale }} the two axes, and the share of the subject still under the letters
 */
export function seatPicture(s, boxes, W, H, ratio) {
  const cover = Math.max(W / ratio, H);
  const [pw, ph] = [cover * ratio, cover];
  const { x, y, w, h } = s.box;
  let best = null;
  for (const scale of SCALES) for (let i = -9; i <= 9; i++) for (let j = -3; j <= 3; j++) {
    const Y = axis(H, ph, scale, i * H * 0.035, y, y + h);
    if (Y.stretch > MOST) continue;
    const X = axis(W, pw, scale, j * W * 0.07, x, x + w);
    if (X.stretch > MOST) continue;
    const still = 0.55 * Math.abs(1 - scale) + 0.012 * Math.abs(i) + 0.02 * Math.abs(j) + pull(X.stretch) + pull(Y.stretch) + 7 * (X.cut + Y.cut);
    if (best && still >= best.cost) continue;
    const hidden = covered(s, X, Y, boxes);
    // The tip of a mast weighs little, but letters on it are seen: touching at all has a price.
    const cost = still + 13 * hidden + 0.3 * Math.min(1, hidden / 0.004);
    if (!best || cost < best.cost) best = { X, Y, cost, hidden, scale };
  }
  return best;
}

/**
 * The lettering that leaves the subject alone. `boxesOf(lettering)` measures the lines of a try.
 * @returns {{ lettering, seat }}
 */
export function clearLettering(s, lettering, boxesOf, W, H, ratio) {
  let best = null;
  const own = lettering.place;
  for (const [place, p] of [[own, 0], ['arriba', 0.1], ['abajo', 0.1]].filter(([x], i, l) => !['sin', 'gigante', 'esquinas'].includes(x) && l.findIndex((y) => y[0] === x) === i)) {
    for (const [align, q] of [[lettering.align, 0], ['inicio', 0.06], ['centro', 0.08], ['fin', 0.1]].filter(([x], i, l) => l.findIndex((y) => y[0] === x) === i)) {
      for (const [k, z] of [[1, 0], [0.86, 0.1], [0.74, 0.24]]) {
        const cost = p + q + z;
        if (best && cost >= best.cost) continue;
        const next = { ...lettering, place, align, size: Math.max(0.4, Math.round(lettering.size * k * 100) / 100) };
        const seat = seatPicture(s, boxesOf(next), W, H, ratio);
        if (seat && (!best || seat.cost + cost < best.cost)) best = { lettering: next, seat, cost: seat.cost + cost };
      }
    }
  }
  return best ?? { lettering, seat: null };
}

/** Draws the picture on `g` as a seat says. `k` are the pixels of a unit. Strips follow the page, so that nothing is left bare. */
export function drawSeated(g, img, { crop }, { X, Y }, W, H, k) {
  const [iw, ih] = [img.naturalWidth ?? img.width, img.naturalHeight ?? img.height];
  const [w, h] = [Math.round(W * k), Math.round(H * k)];
  const straight = (a, long) => { const [p, q] = [a.from(0), a.from(long)]; return p >= -1e-3 && q <= 1 + 1e-3 && a.stretch <= 1.001 ? [p, q] : null; };
  const [sx, sy] = [straight(X, W), straight(Y, H)];
  if (sx && sy) { g.drawImage(img, (crop.x + sx[0] * crop.w) * iw, (crop.y + sy[0] * crop.h) * ih, (sx[1] - sx[0]) * crop.w * iw, (sy[1] - sy[0]) * crop.h * ih, 0, 0, W, H); return; }
  // First the columns, then the rows of what they gave.
  const mid = canvasOf(w, ih * crop.h);
  const m = mid.getContext('2d');
  m.imageSmoothingQuality = 'high';
  const clampU = (u) => Math.min(1, Math.max(0, u));
  const step = 2;
  for (let x = 0; x < w; x += step) { const [a, b] = [clampU(X.from(x / k)), clampU(X.from((x + step) / k))]; m.drawImage(img, (crop.x + a * crop.w) * iw, crop.y * ih, Math.max(0.5, (b - a) * crop.w * iw), crop.h * ih, x, 0, step, mid.height); }
  for (let y = 0; y < h; y += step) { const [a, b] = [clampU(Y.from(y / k)), clampU(Y.from((y + step) / k))]; g.drawImage(mid, 0, a * mid.height, w, Math.max(0.5, (b - a) * mid.height), 0, y / k, W, step / k); }
  mid.width = mid.height = 1;
}
