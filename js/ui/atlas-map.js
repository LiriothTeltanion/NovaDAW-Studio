// The map and the timeline of the atlas: where and when each music lives, and who learnt from whom.
import { LAND, project } from '../atlas/land.js';
import { PLACES, REGIONS } from '../atlas/places.js';
import { STYLES, styleById } from '../atlas/styles.js';
import { button, el, iconButton } from './controls.js';
import { icon } from './icons.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...children) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); n.append(...children); return n; };
const spot = (place) => project(PLACES[place][1], PLACES[place][2]);
const colorOf = (place) => REGIONS[PLACES[place][3]].color;
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'off';
const WHOLE = { x: 0, y: 14, w: 1000, h: 432 };

/** Centre of each region, for the wash of colour under its lands. */
const CENTRES = Object.entries(REGIONS).map(([id, r]) => {
  const spots = Object.keys(PLACES).filter((p) => PLACES[p][3] === id).map(spot);
  const x = spots.reduce((s, p) => s + p[0], 0) / spots.length;
  const y = spots.reduce((s, p) => s + p[1], 0) / spots.length;
  return { id, x, y, r: Math.min(120, 46 + Math.max(...spots.map((p) => Math.hypot(p[0] - x, p[1] - y)))), color: r.color };
});

/**
 * @param {{ onPlace: (place: string) => void }} hooks
 * @returns a map with show(spots), focus(place, links), year(value) and node
 */
export function atlasMap({ onPlace }) {
  const washes = CENTRES.map((c) => svg('radialGradient', { id: `atm-${c.id}`, gradientUnits: 'userSpaceOnUse', cx: c.x, cy: c.y, r: c.r }, svg('stop', { offset: 0, 'stop-color': c.color, 'stop-opacity': 0.95 }), svg('stop', { offset: 0.6, 'stop-color': c.color, 'stop-opacity': 0.5 }), svg('stop', { offset: 1, 'stop-color': c.color, 'stop-opacity': 0 })));
  const lines = [];
  for (let lat = -40; lat <= 80; lat += 20) lines.push(`M${Array.from({ length: 37 }, (_, i) => project(lat, -169 + i * 9.99).map((v) => v.toFixed(1)).join(' ')).join('L')}`);
  for (let lon = -160; lon <= 180; lon += 20) lines.push(`M${Array.from({ length: 29 }, (_, i) => project(-58 + i * 5, lon).map((v) => v.toFixed(1)).join(' ')).join('L')}`);
  const links = svg('g', { class: 'atm-links' });
  const dots = svg('g', { class: 'atm-dots' });
  const label = svg('g', { class: 'atm-label' });
  const root = svg('svg', { viewBox: `${WHOLE.x} ${WHOLE.y} ${WHOLE.w} ${WHOLE.h}`, class: 'atm', role: 'img', 'aria-label': 'Mapa del mundo. Las mismas fichas están en la lista.' },
    svg('defs', {}, ...washes,
      svg('clipPath', { id: 'atm-land' }, svg('path', { d: LAND })),
      svg('pattern', { id: 'atm-weave', width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(38)' }, svg('path', { d: 'M0 0H5', class: 'atm-thread' }))),
    svg('path', { d: lines.join(''), class: 'atm-grid' }),
    svg('path', { d: LAND, class: 'atm-shore far' }), svg('path', { d: LAND, class: 'atm-shore' }),
    svg('path', { d: LAND, class: 'atm-land' }),
    svg('g', { 'clip-path': 'url(#atm-land)', class: 'atm-wash' }, ...CENTRES.map((c) => svg('circle', { cx: c.x, cy: c.y, r: c.r, fill: `url(#atm-${c.id})` })), svg('rect', { width: 1000, height: 500, fill: 'url(#atm-weave)' })),
    svg('path', { d: LAND, class: 'atm-coast' }),
    links, dots, label);
  let view = { ...WHOLE };
  let motion = 0;
  let marks = new Map();

  const apply = () => { root.setAttribute('viewBox', [view.x, view.y, view.w, view.h].map((v) => v.toFixed(2)).join(' ')); root.style.setProperty('--k', (view.w / WHOLE.w).toFixed(3)); };
  let tall = WHOLE.h / WHOLE.w; // the picture takes the shape of its box
  const inside = (at, size, from, room) => (size >= room ? from + (room - size) / 2 : Math.min(from + room - size, Math.max(from, at)));
  const clampView = (v) => { v.w = Math.min(WHOLE.w, Math.max(150, v.w)); v.h = v.w * tall; v.x = inside(v.x, v.w, WHOLE.x, WHOLE.w); v.y = inside(v.y, v.h, WHOLE.y, WHOLE.h); return v; };
  function go(to) {
    cancelAnimationFrame(motion);
    const from = { ...view };
    const target = clampView({ ...to });
    names(target);
    if (still()) { view = target; return apply(); }
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 700); const e = 1 - (1 - k) ** 3; for (const p of ['x', 'y', 'w', 'h']) view[p] = from[p] + (target[p] - from[p]) * e; apply(); if (k < 1 && root.isConnected) motion = requestAnimationFrame(step); };
    motion = requestAnimationFrame(step);
  }
  const zoom = (k, at = [view.x + view.w / 2, view.y + view.h / 2], smooth = true) => { const w = Math.min(WHOLE.w, Math.max(150, view.w * k)); const r = w / view.w; const to = clampView({ x: at[0] - (at[0] - view.x) * r, y: at[1] - (at[1] - view.y) * r, w, h: 0 }); if (smooth) go(to); else { cancelAnimationFrame(motion); view = to; apply(); names(view); } };
  const point = (e) => { const m = root.getScreenCTM().inverse(); return [e.clientX * m.a + m.e, e.clientY * m.d + m.f]; };
  root.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.18 : 0.85, point(e), false); }, { passive: false });
  let drag = null;
  root.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, view: { ...view }, moved: false }; });
  root.addEventListener('pointermove', (e) => {
    if (!drag || !e.buttons) { drag = null; return; }
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    if (!drag.moved) root.setPointerCapture(e.pointerId);
    drag.moved = true;
    const k = view.w / root.clientWidth;
    view = clampView({ ...drag.view, x: drag.view.x - (e.clientX - drag.x) * k, y: drag.view.y - (e.clientY - drag.y) * k });
    apply();
  });
  root.addEventListener('pointerup', () => { drag = null; });
  let aim = null;
  let named = null; // what the names on the map are about
  const ruler = document.createElement('canvas').getContext('2d');
  /**
   * Write the names for a view. They stay inside its sides. Each one is measured and goes over its dot, under it or nowhere:
   * a name on top of another cannot be read, and the lit dot already marks the place.
   */
  function names(v) {
    if (!named) return;
    const k = v.w / WHOLE.w;
    const s = Number(root.style.getPropertyValue('--s') || 1);
    const family = getComputedStyle(root).fontFamily || 'sans-serif';
    const taken = [];
    const write = (p, main) => {
      const [dot, b] = spot(p);
      const words = (main && named.text) || PLACES[p][0];
      const size = (main ? 23 : 15) * k * s;
      ruler.font = `${main ? 740 : 560} 100px ${family}`;
      const half = (ruler.measureText(words).width / 100) * size * 0.5 + 5 * k;
      const a = Math.max(v.x + half, Math.min(v.x + v.w - half, dot));
      const over = b - (main ? 14 : 9) * k;
      const under = b + 9 * k + size * 0.8;
      for (const base of main ? [over] : [over, under]) {
        const box = [a - half, base - size * 0.86, a + half, base + size * 0.3];
        if (taken.some((q) => box[0] < q[2] && box[2] > q[0] && box[1] < q[3] && box[3] > q[1])) continue;
        taken.push(box);
        const t = svg('text', { x: a.toFixed(1), y: b.toFixed(1), class: main ? 'main' : base === under ? 'under' : '' });
        t.textContent = words;
        return t;
      }
      return null;
    };
    const main = write(named.place, true);
    label.replaceChildren(...named.others.map((p) => write(p, false)).filter(Boolean).slice(0, 7), named.ping, main);
  }
  new ResizeObserver(() => {
    if (!root.clientWidth || !root.clientHeight) return;
    root.style.setProperty('--s', Math.min(1.7, Math.max(1, 720 / root.clientWidth)).toFixed(2)); // names stay readable in a small map
    const next = root.clientHeight / root.clientWidth;
    if (Math.abs(next - tall) < 0.004) return names(view);
    tall = next;
    cancelAnimationFrame(motion);
    view = clampView(aim ? frame(aim) : { ...view });
    apply();
    names(view);
  }).observe(root);
  /** The view that holds some spots with air around them. */
  function frame(spots) {
    const xs = spots.map((p) => p[0]); const ys = spots.map((p) => p[1]);
    const w = Math.max(330, (Math.max(...xs) - Math.min(...xs)) * 1.42, ((Math.max(...ys) - Math.min(...ys)) * 1.42) / tall);
    return { x: (Math.max(...xs) + Math.min(...xs)) / 2 - w / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 - (w * tall) / 2, w, h: w * tall };
  }
  apply();

  /** What to put on the map: Map of place → how many cards live there. */
  function show(places) {
    const top = Math.max(1, ...places.values());
    marks = new Map();
    dots.replaceChildren(...[...places].sort((a, b) => b[1] - a[1]).map(([place, n], i) => {
      const [x, y] = spot(place);
      const g = svg('g', { transform: `matrix(1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)})`, class: 'atm-dot', style: `--c:${colorOf(place)};--i:${i % 9}` },
        svg('circle', { r: 13, class: 'hit' }), svg('circle', { r: (5 + 7 * Math.sqrt(n / top)).toFixed(1), class: 'halo' }), svg('circle', { r: (2.6 + 2.8 * Math.sqrt(n / top)).toFixed(1), class: 'core' }),
        svg('title', {}, `${PLACES[place][0]} · ${n}`));
      g.addEventListener('click', () => onPlace(place));
      marks.set(place, g);
      return g;
    }));
  }
  /** Light only some places; null lights all. */
  function lit(set) { for (const [place, g] of marks) g.classList.toggle('dim', Boolean(set) && !set.has(place)); }

  /** Look at a place. `from` and `to` draw where its music came from and what grew out of it. */
  function focus(place, { from = [], to = [], text = '', move = true } = {}) {
    links.replaceChildren();
    label.replaceChildren();
    for (const [p, g] of marks) g.classList.toggle('on', p === place);
    if (!place) { aim = null; named = null; return move && go(WHOLE); }
    const [x, y] = spot(place);
    const arc = (a, b, kind, i) => {
      const [x0, y0] = a; const [x1, y1] = b;
      const d = Math.hypot(x1 - x0, y1 - y0);
      if (d < 3) return;
      const line = `M${x0.toFixed(1)} ${y0.toFixed(1)}Q${((x0 + x1) / 2).toFixed(1)} ${((y0 + y1) / 2 - 12 - d * 0.24).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
      links.append(svg('path', { d: line, class: `atm-arc ${kind}`, style: `--i:${i}` }), svg('path', { d: line, class: `atm-flow ${kind}`, style: `--i:${i}`, pathLength: 100 }));
    };
    from.forEach((p, i) => arc(spot(p), [x, y], 'from', i));
    to.forEach((p, i) => arc([x, y], spot(p), 'to', i));
    const spots = [[x, y], ...from.map(spot), ...to.map(spot)];
    const others = [...new Set([...from, ...to])].filter((p) => p !== place);
    named = { others, place, text, ping: svg('circle', { cx: x, cy: y, r: 7, class: 'ping' }) };
    names(view);
    if (!move) return;
    aim = spots;
    go(frame(spots));
  }
  const node = el('div', 'atm-box', root, el('div', 'atm-tools', iconButton('plus', 'Acercar', () => zoom(0.66)), iconButton('minus', 'Alejar', () => zoom(1.5)), button('Todo', () => { aim = null; go(WHOLE); }, { className: 'btn', title: 'Ver el mundo entero' })));
  return { node, show, lit, focus, go };
}

// ---------- timeline ----------

/** Years are not shared evenly: the recorded century gets half of the line. */
const STOPS = [[-1500, 0], [800, 0.13], [1600, 0.28], [1900, 0.46], [2026, 1]];
export const yearToX = (y) => { const i = Math.min(STOPS.length - 2, Math.max(0, STOPS.findIndex(([s]) => s > y) - 1)); const k = y >= 2026 ? STOPS.length - 2 : i; const [a, b] = [STOPS[k], STOPS[k + 1]]; return a[1] + ((y - a[0]) / (b[0] - a[0])) * (b[1] - a[1]); };
export const xToYear = (x) => { let k = STOPS.length - 2; while (k > 0 && STOPS[k][1] > x) k--; const [a, b] = [STOPS[k], STOPS[k + 1]]; return Math.round(a[0] + ((x - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); };
export const yearText = (y) => (y < 0 ? `${-y} a. C.` : `${y}`);
const TICKS = [-1400, 500, 1000, 1400, 1700, 1900, 1920, 1940, 1960, 1980, 2000, 2020];
const HEIGHT = 96;

/** @param {{ onStyle: (id: string) => void, onYear: (year: number | null) => void }} hooks */
export function timeline({ onStyle, onYear }) {
  // Lanes: a new life starts on the lane that has been free the longest near its birth.
  const lanes = new Array(8).fill(-1);
  const order = [...STYLES].sort((a, b) => a.from - b.from);
  const root = svg('svg', { viewBox: `0 0 1000 ${HEIGHT}`, preserveAspectRatio: 'none', class: 'att-svg', 'aria-hidden': 'true' });
  const pins = new Map();
  const over = el('div', 'att-pins');
  for (const t of TICKS) root.append(svg('line', { x1: yearToX(t) * 1000, x2: yearToX(t) * 1000, y1: 0, y2: HEIGHT, class: 'att-tick' }));
  for (const s of order) {
    const x = yearToX(s.from);
    let lane = lanes.findIndex((end) => end < x - 0.022);
    if (lane < 0) lane = lanes.indexOf(Math.min(...lanes));
    lanes[lane] = x;
    const y = 10 + lane * 10.6;
    const tail = Math.min(1, Math.max(x + 0.004, yearToX(s.to)));
    root.append(svg('path', { d: `M${x * 1000} ${y}L${Math.min(tail, x + 0.09) * 1000} ${y}`, class: 'att-life', style: `--c:${colorOf(s.place)}` }));
    const pin = el('button', 'att-pin');
    pin.type = 'button';
    pin.tabIndex = -1;
    pin.title = `${s.name} · ${yearText(s.from)}`;
    pin.setAttribute('aria-label', pin.title);
    pin.style.cssText = `left:${(x * 100).toFixed(2)}%;top:${((y / HEIGHT) * 100).toFixed(1)}%;--c:${colorOf(s.place)}`;
    pin.addEventListener('click', () => onStyle(s.id));
    pins.set(s.id, pin);
    over.append(pin);
  }
  const head = el('div', 'att-head', el('b', '', ''));
  const input = el('input', 'att-range');
  Object.assign(input, { type: 'range', min: 0, max: 1000, step: 1, value: 1000 });
  input.setAttribute('aria-label', 'Año');
  let year = null;
  let running = 0;
  const paint = () => {
    const y = year ?? 2026;
    head.style.left = `${yearToX(y) * 100}%`;
    head.firstChild.textContent = year === null ? 'Todas las épocas' : yearText(y);
    head.dataset.end = yearToX(y) > 0.86 ? 'right' : yearToX(y) < 0.08 ? 'left' : '';
    input.value = Math.round(yearToX(y) * 1000);
    input.setAttribute('aria-valuetext', head.firstChild.textContent);
    for (const s of STYLES) pins.get(s.id).classList.toggle('off', year !== null && !(s.from <= y && s.to >= y));
  };
  const setYear = (y, tell = true) => { year = y; paint(); if (tell) onYear(y); };
  input.addEventListener('input', () => { stop(); const x = Number(input.value) / 1000; setYear(x >= 0.998 ? null : xToYear(x)); });
  const play = iconButton('play', 'Recorrer la historia', () => (running ? stop() : start()));
  function stop() { cancelAnimationFrame(running); running = 0; play.replaceChildren(icon('play')); play.setAttribute('aria-pressed', 'false'); node.classList.remove('running'); }
  function start() {
    const from = year === null ? 0 : yearToX(year);
    const t0 = performance.now();
    play.replaceChildren(icon('stop'));
    play.setAttribute('aria-pressed', 'true');
    node.classList.add('running');
    let shown = 0;
    const step = (t) => {
      if (!node.isConnected) return stop();
      const x = from + (t - t0) / 26000;
      if (x >= 1) { stop(); return setYear(null); }
      if (t - shown > 90) { shown = t; setYear(xToYear(x)); }
      running = requestAnimationFrame(step);
    };
    running = requestAnimationFrame(step);
  }
  const node = el('div', 'att', play, el('div', 'att-track', root, over, head, input, el('div', 'att-years', ...TICKS.map((t) => { const s = el('span', '', yearText(t)); s.style.left = `${yearToX(t) * 100}%`; if (![-1400, 1000, 1700, 1900, 1940, 1980, 2020].includes(t)) s.className = 'minor'; return s; }))));
  paint();
  return { node, setYear, stop, get year() { return year; }, mark(id) { for (const [k, p] of pins) p.classList.toggle('on', k === id); } };
}
/** Styles alive in a year. */
export const aliveIn = (year) => STYLES.filter((s) => s.from <= year && s.to >= year);
export const childrenOf = (id) => STYLES.filter((s) => s.roots.includes(id));
export const rootsOf = (style) => style.roots.map(styleById).filter(Boolean);
