// The engine's own pictures: takes drawn as discs of light from their real sound, and the core that shows what it is doing.
const NS = 'http://www.w3.org/2000/svg';
const make = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
export const HUES = ['#5fe6ff', '#c99bff', '#ffb86b', '#7dffb0', '#ff8fb8', '#ffe27a'];
let serial = 0;
const at = (r, turn) => { const a = turn * 2 * Math.PI - Math.PI / 2; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
const arc = (r, from, to) => {
  const [x1, y1] = at(r, from), [x2, y2] = at(r, Math.min(to, from + 0.9999));
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${to - from > 0.5 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};
const RING = 88;
export const ROUND = 2 * Math.PI * RING;

/**
 * One take as a disc: the song goes once around, its level reaches outwards, sections mark the rim.
 * @returns {SVGElement} with .setProgress(0…1)
 */
export function takeDisc({ shape = [], sections = [], seconds = 0, score = null, hue = HUES[0], cut = false, holes = [], size = 180 }) {
  const id = `disc${++serial}`;
  const n = shape.length || 1;
  const inner = 40;
  // Soft petals instead of bars: each point leans on its neighbours.
  const level = shape.map((v, i) => 0.25 * (shape[(i || n) - 1] ?? v) + 0.5 * v + 0.25 * (shape[(i + 1) % n] ?? v));
  const outer = level.map((v, i) => at(inner + 4 + 38 * v, i / n));
  const petals = shape.length ? `M${outer.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z` : '';
  const spokes = level.map((v, i) => { const [x1, y1] = at(inner, i / n), [x2, y2] = at(inner + 3 + 34 * v * (i % 2 ? 0.82 : 1), i / n); return `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`; }).join('');
  const svg = make('svg', { viewBox: '0 0 200 200', width: size, height: size, class: 'mt-disc', 'aria-hidden': 'true' });
  const glow = make('radialGradient', { id, cx: '50%', cy: '50%', r: '50%' },
    make('stop', { offset: '.36', 'stop-color': hue, 'stop-opacity': '.08' }), make('stop', { offset: '.7', 'stop-color': hue, 'stop-opacity': '.5' }), make('stop', { offset: '1', 'stop-color': '#fff', 'stop-opacity': '.85' }));
  svg.append(make('defs', {}, glow), make('circle', { cx: 100, cy: 100, r: 97, class: 'mt-plate' }));
  if (petals) svg.append(make('path', { d: petals, fill: `url(#${id})`, class: 'mt-petals' }), make('path', { d: spokes, stroke: hue, class: 'mt-spokes' }));
  svg.append(make('circle', { cx: 100, cy: 100, r: RING, class: 'mt-rim' }));
  const total = seconds || sections.reduce((s, x) => s + x.seconds, 0) || 1;
  for (const s of sections) { const from = s.start / total + 0.004, to = (s.start + s.seconds) / total - 0.004; if (to > from && from < 1) svg.append(make('path', { d: arc(94.5, from, Math.min(1, to)), class: `mt-arc${/coro|drop/i.test(s.label) ? ' high' : ''}`, stroke: hue })); }
  for (const h of holes) svg.append(make('path', { d: arc(RING, h.at / total, (h.at + h.seconds) / total), class: 'mt-hole' }));
  if (cut) { const [x1, y1] = at(inner, 0.999), [x2, y2] = at(97, 0.999); svg.append(make('path', { d: `M${x1} ${y1}L${x2} ${y2}`, class: 'mt-hole' })); }
  const run = make('circle', { cx: 100, cy: 100, r: RING, class: 'mt-run', stroke: hue, 'stroke-dasharray': ROUND, 'stroke-dashoffset': ROUND, transform: 'rotate(-90 100 100)' });
  svg.append(run, make('circle', { cx: 100, cy: 100, r: inner - 4, class: 'mt-hub' }));
  if (score !== null) { const t = make('text', { x: 100, y: 109, class: 'mt-score', 'text-anchor': 'middle' }); t.textContent = String(score); svg.append(t); }
  svg.setProgress = (x) => run.setAttribute('stroke-dashoffset', String(ROUND * (1 - Math.max(0, Math.min(1, x)))));
  return svg;
}

/** The engine's core: three rings that turn when it works and rest when it waits. */
export function core({ state = 'idle', progress = null, size = 74 }) {
  const svg = make('svg', { viewBox: '0 0 200 200', width: size, height: size, class: 'mt-core', 'data-state': state, 'aria-hidden': 'true' });
  const id = `core${++serial}`;
  svg.append(make('defs', {}, make('radialGradient', { id }, make('stop', { offset: '0', 'stop-color': '#fff' }), make('stop', { offset: '.4', 'stop-color': 'var(--mt)' }), make('stop', { offset: '1', 'stop-color': 'var(--mt)', 'stop-opacity': '0' }))));
  svg.append(make('circle', { cx: 100, cy: 100, r: 60, fill: `url(#${id})`, class: 'mt-heart' }));
  [[88, '150 60 40 27'], [74, '90 30 200 40'], [60, '40 22 80 22']].forEach(([r, dash], i) => svg.append(make('circle', { cx: 100, cy: 100, r, class: `mt-orbit o${i}`, 'stroke-dasharray': dash })));
  if (progress !== null) svg.append(make('circle', { cx: 100, cy: 100, r: 97, class: 'mt-run', stroke: 'var(--mt)', 'stroke-dasharray': 2 * Math.PI * 97, 'stroke-dashoffset': 2 * Math.PI * 97 * (1 - progress), transform: 'rotate(-90 100 100)' }));
  return svg;
}

/** An empty page: verses as beats of a voice, with their rhymes tied by threads of light. */
export function verseArt() {
  const svg = make('svg', { viewBox: '0 0 340 190', class: 'mt-verseart', 'aria-hidden': 'true' });
  const lines = ['1001010', '01001010', '1001010', '01001011'];
  const ends = [];
  lines.forEach((l, i) => {
    const y = 34 + i * 40;
    [...l].forEach((c, k) => svg.append(make('circle', { cx: 34 + k * 27, cy: y, r: c === '1' ? 8 : 3.6, class: c === '1' ? 'beat' : 'soft', style: `--i:${i * 8 + k}` })));
    ends.push([34 + (l.length - 1) * 27 + 16, y]);
  });
  for (const [a, b, hue] of [[0, 2, HUES[0]], [1, 3, HUES[2]]]) {
    const [x1, y1] = ends[a], [x2, y2] = ends[b];
    svg.append(make('path', { d: `M${x1} ${y1}C${x1 + 74} ${y1},${x2 + 74} ${y2},${x2} ${y2}`, stroke: hue, class: 'tie' }));
  }
  return svg;
}
/** Three discs still to be recorded. */
export function ghostTakes() {
  const box = document.createElement('div');
  box.className = 'mt-ghosts';
  for (let k = 0; k < 3; k++) box.append(takeDisc({ shape: Array.from({ length: 72 }, (_, i) => 0.45 + 0.3 * Math.sin(i / (4 + k) + k) + 0.2 * Math.sin(i / 1.7 + 2 * k)), hue: HUES[k], size: k === 1 ? 150 : 112 }));
  return box;
}

/** Five figures as short bars with their name and value: readable without colour. */
export function bars(parts, names) {
  const box = document.createElement('dl');
  box.className = 'mt-bars';
  for (const [k, name] of Object.entries(names)) {
    if (!Number.isFinite(parts[k])) continue;
    const v = Math.round(100 * Math.max(0, Math.min(1, parts[k])));
    const row = document.createElement('div');
    const dt = document.createElement('dt'), dd = document.createElement('dd'), i = document.createElement('i');
    dt.textContent = name;
    dd.textContent = String(v);
    i.style.setProperty('--v', `${v}%`);
    i.dataset.level = v < 45 ? 'low' : v < 75 ? 'mid' : 'high';
    row.append(dt, i, dd);
    box.append(row);
  }
  return box;
}
