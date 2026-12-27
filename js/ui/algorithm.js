// Drawings of how the operators are connected: a tree for the classic algorithms, a ring for free matrices.
import { ALGORITHMS, algorithmOf, OPS } from '../operador.js';

const CELL = 26;
const BOX = 17;

/** Column and row of each operator: heard ones at the bottom, modulators above them. */
export function treeLayout({ links, carriers }) {
  const targets = (i) => links.filter(([a]) => a === i).map(([, b]) => b);
  const row = (i) => (carriers.includes(i) ? 0 : 1 + Math.max(...targets(i).map(row)));
  const at = Array(OPS).fill(null);
  let next = 0;
  const place = (i) => {
    const own = links.filter(([a, b]) => b === i && targets(a).length === 1).map(([a]) => a);
    own.forEach(place);
    at[i] = { x: own.length ? own.reduce((sum, a) => sum + at[a].x, 0) / own.length : next++, y: row(i) };
  };
  carriers.forEach(place);
  // Operators that push several others sit over the middle of them, clear of their neighbours.
  for (let i = 0; i < OPS; i++) {
    if (at[i]) continue;
    const to = targets(i);
    at[i] = { x: to.reduce((sum, b) => sum + at[b].x, 0) / to.length, y: row(i) };
  }
  return at;
}

const square = (i, x, y, heard, attrs = '') => `<g class="alg-op${heard ? ' heard' : ''}" ${attrs}><rect x="${x - BOX / 2}" y="${y - BOX / 2}" width="${BOX}" height="${BOX}" rx="4"/><text x="${x}" y="${y + 4}">${i + 1}</text></g>`;

/** SVG of a classic algorithm (1…32). */
export function algorithmDrawing(n) {
  const chart = ALGORITHMS[n - 1];
  const at = treeLayout(chart);
  const columns = Math.max(...at.map((p) => p.x)) + 1;
  const rows = Math.max(...at.map((p) => p.y)) + 1;
  const w = columns * CELL + 12;
  const h = rows * CELL + 8;
  const X = (i) => 4 + (at[i].x + 0.5) * CELL;
  const Y = (i) => h - 8 - (at[i].y + 0.5) * CELL + 4;
  const lines = chart.links.map(([a, b]) => `M ${X(a)} ${Y(a)} V ${(Y(a) + Y(b)) / 2} H ${X(b)} V ${Y(b)}`);
  const base = `M ${Math.min(...chart.carriers.map(X))} ${h - 3} H ${Math.max(...chart.carriers.map(X))} ${chart.carriers.map((i) => `M ${X(i)} ${Y(i)} V ${h - 3}`).join(' ')}`;
  const [from, to] = chart.feedback;
  const side = X(from) + BOX / 2 + 5;
  const loop = `M ${X(from)} ${Y(from) + (from === to ? BOX / 2 + 3 : 0)} H ${side} V ${Y(to) - BOX / 2 - 4} H ${X(to)} V ${Y(to)}`;
  return `<svg class="alg" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="alg-line" d="${lines.join(' ')} ${base}"/><path class="alg-loop" d="${loop}"/>${at.map((p, i) => square(i, X(i), Y(i), chart.carriers.includes(i))).join('')}</svg>`;
}

/** SVG of any matrix: operators in a ring, one arrow per connection, thicker when it is stronger. */
export function ringDrawing(fm) {
  const point = (i) => { const a = (Math.PI * 2 * i) / OPS - Math.PI / 2; return [66 + 46 * Math.cos(a), 58 + 42 * Math.sin(a)]; };
  const arrows = [];
  fm.mat.forEach((line, a) => line.forEach((v, b) => {
    if (v <= 0) return;
    const [x1, y1] = point(a);
    if (a === b) {
      const [dx, dy] = [(x1 - 66) / 46, (y1 - 58) / 42];
      arrows.push(`<circle class="alg-loop" cx="${x1 + dx * 9}" cy="${y1 + dy * 9}" r="6"/>`);
      return;
    }
    const [x2, y2] = point(b);
    const d = Math.hypot(x2 - x1, y2 - y1);
    const [ux, uy] = [(x2 - x1) / d, (y2 - y1) / d];
    const [sx, sy] = [-uy * 3, ux * 3];
    const [ex, ey] = [x2 - ux * 13 + sx, y2 - uy * 13 + sy];
    arrows.push(`<path class="alg-line" style="stroke-width:${(0.8 + v * 2).toFixed(1)}" d="M ${x1 + sx} ${y1 + sy} L ${ex} ${ey} M ${ex - ux * 5 - uy * 3.5} ${ey - uy * 5 + ux * 3.5} L ${ex} ${ey} L ${ex - ux * 5 + uy * 3.5} ${ey - uy * 5 - ux * 3.5}"/>`);
  }));
  return `<svg class="alg ring" viewBox="0 0 132 116" aria-hidden="true">${arrows.join('')}${fm.ops.map((op, i) => square(i, ...point(i), op.out > 0)).join('')}</svg>`;
}

export function routingDrawing(fm) {
  const n = algorithmOf(fm);
  return n ? algorithmDrawing(n) : ringDrawing(fm);
}

/** The routing in words, for screen readers. */
export function routingText(fm) {
  const n = algorithmOf(fm);
  const heard = fm.ops.map((op, i) => (op.out > 0 ? i + 1 : 0)).filter(Boolean);
  const pushes = fm.mat.flatMap((line, a) => line.map((v, b) => (v > 0 && a !== b ? `${a + 1} empuja a ${b + 1}` : ''))).filter(Boolean);
  return `${n ? `Algoritmo ${n}` : 'Conexiones libres'}. Suenan: ${heard.join(', ') || 'ninguno'}. ${pushes.join(', ')}.`;
}
