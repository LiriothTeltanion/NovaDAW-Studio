// Envelope graph with four draggable points: time to the sides, level up and down. Every point is
// also a control for the keyboard and for screen readers.
import { STAGE_MAX } from '../operador.js';
import { clamp } from '../util.js';
import { draggable, el, fmt, nudge } from './controls.js';

const W = 208;
const H = 76;
const PAD = 7;
const HOLD = 14; // drawn length of the held part
const SPAN = (W - 2 * PAD - HOLD) / 4;
// Cube root: room for the first milliseconds and for tails of half a minute.
const toX = (t) => Math.cbrt(clamp(t, 0, STAGE_MAX) / STAGE_MAX) * SPAN;
const toTime = (x) => clamp(x / SPAN, 0, 1) ** 3 * STAGE_MAX;
const NAMES = ['Ataque', 'Primera caída', 'Sostenido', 'Final'];

/**
 * @param {{ get: () => {t: number[], l: number[]}, set: (change: (env) => void) => void, label: string, key: string,
 *   range?: [number, number], format?: (v: number) => string }} o `set` applies a change to the project
 */
export function envelopeGraph({ get, set, label, key, range = [0, 1], format = fmt.pct }) {
  const [lo, hi] = range;
  const y = (v) => PAD + (1 - (v - lo) / (hi - lo)) * (H - 2 * PAD);
  const box = el('div', 'env');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', label);
  const ns = 'http://www.w3.org/2000/svg';
  const make = (tag, attrs) => { const n = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const svg = make('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', preserveAspectRatio: 'none' });
  const base = make('path', { class: 'env-base', d: `M ${PAD} ${y(Math.max(0, lo)).toFixed(1)} H ${W - PAD}` });
  const area = make('path', { class: 'env-area' });
  const line = make('path', { class: 'env-line' });
  svg.append(base, area, line);
  const out = el('output', 'env-out', '');
  const text = (i, env) => `${NAMES[i]}: ${fmt.sec(env.t[i])}, ${format(env.l[i])}`;

  const points = (env) => {
    let x = PAD;
    return env.t.map((t, i) => {
      if (i === 3) x += HOLD;
      x += toX(t);
      return [x, y(env.l[i])];
    });
  };
  function draw() {
    const env = get();
    const p = points(env);
    const from = [PAD, y(lo < 0 ? env.l[3] : Math.max(0, env.l[3]))];
    const rise = (a, b) => (b[1] < a[1] ? `C ${a[0] + (b[0] - a[0]) * 0.33} ${b[1] + (a[1] - b[1]) * 0.3}, ${a[0] + (b[0] - a[0]) * 0.66} ${b[1]}, ${b[0]} ${b[1]}` : `L ${b[0]} ${b[1]}`);
    const held = [p[2][0] + HOLD, p[2][1]];
    const d = `M ${from[0]} ${from[1]} ${rise(from, p[0])} ${rise(p[0], p[1])} ${rise(p[1], p[2])} L ${held[0]} ${held[1]} ${rise(held, p[3])}`;
    line.setAttribute('d', d);
    area.setAttribute('d', `${d} L ${p[3][0]} ${y(Math.max(0, lo))} L ${PAD} ${y(Math.max(0, lo))} Z`);
    handles.forEach((h, i) => {
      h.style.left = `${(p[i][0] / W) * 100}%`;
      h.style.top = `calc(var(--graph) * ${(p[i][1] / H).toFixed(4)})`;
      h.setAttribute('aria-valuenow', String(+env.l[i].toFixed(2)));
      h.setAttribute('aria-valuetext', text(i, env).split(': ')[1]);
    });
  }
  const change = (i, time, level) => {
    set((env) => { env.t[i] = clamp(time, 0, STAGE_MAX); env.l[i] = clamp(level, lo, hi); });
    draw();
    out.textContent = text(i, get());
  };
  const handles = NAMES.map((name, i) => {
    const h = el('span', 'env-dot');
    h.tabIndex = 0;
    h.dataset.key = `${key}:${i}`;
    h.setAttribute('role', 'slider');
    h.setAttribute('aria-label', `${name} · ${label}`);
    h.setAttribute('aria-valuemin', String(lo));
    h.setAttribute('aria-valuemax', String(hi));
    h.title = `${name}: arrastra a los lados para el tiempo, arriba o abajo para el nivel.`;
    draggable(h, label, (m) => {
      const r = svg.getBoundingClientRect();
      const env = get();
      const before = i ? points(env)[i - 1][0] + (i === 3 ? HOLD : 0) : PAD;
      const px = ((m.clientX - r.left) / r.width) * W - before;
      const v = hi - (((m.clientY - r.top) / r.height) * H - PAD) / (H - 2 * PAD) * (hi - lo);
      change(i, toTime(Math.max(0, px)), v);
    });
    h.addEventListener('keydown', (e) => {
      const env = get();
      const fine = e.shiftKey ? 0.2 : 1;
      const [dt, dl] = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key] ?? [0, 0];
      if (!dt && !dl) return;
      e.preventDefault();
      e.stopPropagation();
      nudge(label, () => change(i, dt ? toTime(toX(env.t[i]) + dt * fine) : env.t[i], env.l[i] + dl * fine * (hi - lo) * 0.02));
    });
    const say = () => { out.textContent = text(i, get()); };
    h.addEventListener('focus', say);
    h.addEventListener('pointerenter', say);
    h.addEventListener('pointerleave', () => { if (document.activeElement !== h) out.textContent = ''; });
    h.addEventListener('blur', () => { out.textContent = ''; });
    return h;
  });
  box.append(svg, ...handles, out);
  draw();
  return box;
}
