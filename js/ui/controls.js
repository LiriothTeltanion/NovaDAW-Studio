// Reusable, accessible controls: buttons, sliders, knobs, menus and dialogs (Spanish labels).
import { clamp } from '../util.js';
import { icon, trackArt } from './icons.js';

let beforeEdit = () => {};
let afterEdit = () => {};
let armed = true;
let idle = null;

/** Hooks around each gesture: one undo snapshot before the first change, one redraw at the end. */
export function setEditHooks(before, after) {
  beforeEdit = before;
  afterEdit = after;
}
function begin(label) {
  if (armed) beforeEdit(label);
  armed = false;
}
function finish() {
  if (armed) return;
  armed = true;
  afterEdit();
}
/** Keyboard and wheel have no «release»: the gesture ends after a short pause. */
function finishSoon() {
  clearTimeout(idle);
  idle = setTimeout(finish, 500);
}
/** The same gestures for whatever is dragged on a picture: begin before the first change, finish on release. */
export const edit = { begin, finish, finishSoon };

/**
 * Drag on a graph with the same undo rules as a knob: one step per gesture.
 * `onMove` receives the pointer event, also for the press itself.
 */
export function draggable(node, label, onMove) {
  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    node.focus({ preventScroll: true });
    node.setPointerCapture(e.pointerId);
    let moved = false;
    const move = (m) => {
      if (!moved && Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 3) return;
      moved = true;
      begin(label);
      onMove(m, e);
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('lostpointercapture', () => {
      node.removeEventListener('pointermove', move);
      node.dataset.moved = moved ? '1' : '';
      finish();
    }, { once: true });
  });
}
/** One change made with the keyboard; quick repeats join into a single undo step. */
export function nudge(label, change) {
  begin(label);
  change();
  finishSoon();
}

export function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children.filter((c) => c !== undefined && c !== null && c !== false));
  return node;
}

export function button(text, onClick, { className = 'btn', title, pressed, label, icon: name, art, artSize, key, disabled } = {}) {
  const b = el('button', className);
  b.type = 'button';
  if (art) b.append(trackArt(art, artSize));
  else if (name) b.append(icon(name));
  if (text) b.append(el('span', '', text));
  if (title) b.title = title;
  if (label ?? (!text && title)) b.setAttribute('aria-label', label ?? title);
  if (pressed !== undefined) b.setAttribute('aria-pressed', String(pressed));
  if (key) b.dataset.key = key;
  if (disabled) b.disabled = true;
  b.addEventListener('click', onClick);
  return b;
}
export const iconButton = (name, title, onClick, options = {}) => button('', onClick, { className: 'btn icon-btn', ...options, icon: name, title });

export const fmt = {
  pct: (v) => `${Math.round(v * 100)} %`,
  db: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`,
  gain: (v) => (v < 0.001 ? '−∞ dB' : `${(20 * Math.log10(v)).toFixed(1).replace('-', '−')} dB`),
  hz: (v) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} kHz` : `${Math.round(v)} Hz`),
  sec: (v) => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`),
  ms: (v) => `${Math.round(v)} ms`,
  semi: (v) => `${v > 0 ? '+' : ''}${Math.round(v)} st`,
  cents: (v) => `${v > 0 ? '+' : ''}${Math.round(v)} ct`,
  pan: (v) => (Math.abs(v) < 0.02 ? 'Centro' : v < 0 ? `Izq. ${Math.round(-v * 100)}` : `Der. ${Math.round(v * 100)}`),
  num: (v) => v.toFixed(1),
  int: (v) => `${Math.round(v)}`,
  rate: (v) => `${v < 1 ? v.toFixed(2) : v.toFixed(1)} Hz`,
  times: (v) => `× ${v.toFixed(2)}`,
};

function scale({ min, max, log }) {
  return {
    to: (v) => clamp(log ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min), 0, 1, 0),
    from: (x) => (log ? min * (max / min) ** x : min + x * (max - min)),
  };
}

/** Labelled range input. `log` maps the slider exponentially (Hz, seconds). */
export function slider({ label, min, max, step = 0.01, value, log = false, format = fmt.num, onInput, title, key }) {
  const out = el('output', '', format(value));
  const input = document.createElement('input');
  input.type = 'range';
  // The label also holds the <output>, which browsers take as the labelled control: name the slider itself.
  input.setAttribute('aria-label', label);
  if (key) input.dataset.key = key;
  const map = scale({ min, max, log });
  Object.assign(input, log ? { min: 0, max: 1000, step: 1 } : { min, max, step });
  input.value = String(log ? Math.round(1000 * map.to(value)) : value);
  input.addEventListener('input', () => {
    begin(label);
    const v = log ? map.from(Number(input.value) / 1000) : Number(input.value);
    out.textContent = format(v);
    onInput(v);
  });
  input.addEventListener('change', finish);
  const wrap = el('label', 'control', el('span', 'row', el('span', '', label), out), input);
  if (title) wrap.title = title;
  return wrap;
}

const ARC = 270;
function arcPath(from, to, r = 15) {
  const point = (x) => {
    const a = ((x * ARC - 225) * Math.PI) / 180;
    return `${(20 + r * Math.cos(a)).toFixed(2)} ${(20 + r * Math.sin(a)).toFixed(2)}`;
  };
  const [a, b] = from < to ? [from, to] : [to, from];
  return `M ${point(a)} A ${r} ${r} 0 ${(b - a) * ARC > 180 ? 1 : 0} 1 ${point(b)}`;
}

/** Rotary control: drag up or down (Shift = fine), arrow keys, double click for the default value. */
export function knob({ label, min, max, value, def = min, log = false, round = false, format = fmt.num, onInput, key, title }) {
  const map = scale({ min, max, log });
  const zero = min < 0 && max > 0 ? map.to(0) : 0;
  const dial = el('div', 'knob-dial');
  dial.tabIndex = 0;
  dial.setAttribute('role', 'slider');
  dial.setAttribute('aria-label', label);
  dial.setAttribute('aria-valuemin', String(min));
  dial.setAttribute('aria-valuemax', String(max));
  dial.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><path class="knob-track" d="${arcPath(0, 1)}"/><path class="knob-value"/><path class="knob-hand"/></svg>`;
  if (key) dial.dataset.key = key;
  const out = el('output', 'knob-out');
  let pos = map.to(value);
  const draw = () => {
    const v = map.from(pos);
    dial.querySelector('.knob-value').setAttribute('d', Math.abs(pos - zero) < 0.004 ? '' : arcPath(zero, pos));
    const a = ((pos * ARC - 225) * Math.PI) / 180;
    dial.querySelector('.knob-hand').setAttribute('d', `M ${20 + 5 * Math.cos(a)} ${20 + 5 * Math.sin(a)} L ${20 + 10.5 * Math.cos(a)} ${20 + 10.5 * Math.sin(a)}`);
    out.textContent = format(v);
    dial.setAttribute('aria-valuenow', String(+v.toFixed(3)));
    dial.setAttribute('aria-valuetext', format(v));
  };
  const set = (x) => {
    begin(label);
    pos = clamp(x, 0, 1, 0);
    if (round) pos = map.to(Math.round(map.from(pos)));
    draw();
    onInput(round ? Math.round(map.from(pos)) : map.from(pos));
  };
  dial.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dial.focus({ preventScroll: true });
    dial.setPointerCapture(e.pointerId);
    let y = e.clientY;
    let raw = pos;
    const move = (m) => {
      raw = clamp(raw + (y - m.clientY) / (m.shiftKey ? 900 : 160), 0, 1, 0);
      y = m.clientY;
      set(raw);
    };
    dial.addEventListener('pointermove', move);
    dial.addEventListener('lostpointercapture', () => {
      dial.removeEventListener('pointermove', move);
      finish();
    }, { once: true });
  });
  dial.addEventListener('dblclick', () => { set(map.to(def)); finish(); });
  dial.addEventListener('keydown', (e) => {
    const step = round ? 1 / (max - min) : e.shiftKey ? 0.002 : 0.02;
    const to = { ArrowUp: pos + step, ArrowRight: pos + step, ArrowDown: pos - step, ArrowLeft: pos - step, PageUp: pos + 0.1, PageDown: pos - 0.1, Home: 0, End: 1, Delete: map.to(def) }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    set(to);
    finishSoon();
  });
  draw();
  const wrap = el('div', 'knob', dial, el('span', 'knob-label', label), out);
  wrap.title = title ?? `${label}: arrastra arriba o abajo. Doble clic: valor inicial.`;
  return wrap;
}

/** Labelled select. options: [[value, text], ...] or { group, options } entries. */
export function select({ label, options, value, onChange, className = 'control', key, hideLabel = false }) {
  const s = document.createElement('select');
  if (key) s.dataset.key = key;
  const option = ([v, text]) => {
    const o = el('option', '', text);
    o.value = String(v);
    o.selected = String(v) === String(value);
    return o;
  };
  for (const x of options) {
    if (Array.isArray(x)) s.append(option(x));
    else {
      const g = el('optgroup', '', ...x.options.map(option));
      g.label = x.group;
      s.append(g);
    }
  }
  s.addEventListener('change', () => onChange(s.value));
  if (hideLabel) s.setAttribute('aria-label', label);
  return el('label', className, label && !hideLabel && el('span', 'row', label), s);
}

export function checkbox({ label, checked, onChange, title, key }) {
  const c = document.createElement('input');
  c.type = 'checkbox';
  c.checked = checked;
  if (key) c.dataset.key = key;
  c.addEventListener('change', () => onChange(c.checked));
  const wrap = el('label', 'check', c, el('span', '', label));
  if (title) wrap.title = title;
  return wrap;
}

export function textField({ label, value, onChange, maxLength = 80, placeholder = '', className = 'control', key, hideLabel = false, dir = 'auto' }) {
  const input = document.createElement('input');
  Object.assign(input, { type: 'text', value, maxLength, placeholder, dir, spellcheck: false, className: 'text' });
  if (key) input.dataset.key = key;
  if (hideLabel) input.setAttribute('aria-label', label);
  input.addEventListener('change', () => onChange(input.value));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
  return el('label', className, !hideLabel && el('span', 'row', label), input);
}

/** A titled group of controls laid out in a grid. */
export function group(title, children, className = '') {
  const controls = el('div', 'controls', ...children);
  controls.dataset.n = controls.childElementCount; // styles read it: asking the page itself (:has) costs on every change while the song plays
  return el('fieldset', `group ${className}`, el('legend', '', title), controls);
}

/** Segmented button row with one choice pressed. */
export function segmented(items, current, onPick, label) {
  const row = el('div', 'segmented');
  row.setAttribute('role', 'group');
  if (label) row.setAttribute('aria-label', label);
  for (const [value, text, name, title] of items) row.append(button(text, () => onPick(value), { className: 'seg', pressed: value === current, icon: name, key: `seg:${label}:${value}`, title }));
  return row;
}

// ---------- menus and dialogs ----------

let openMenu = null;
export function closeMenu(refocus = true) {
  if (!openMenu) return;
  const { node, from } = openMenu;
  openMenu = null;
  node.remove();
  if (refocus && from?.isConnected) from.focus({ preventScroll: true });
}

/** Popup menu next to an element or a point. items: { text, icon, hint, run, checked, disabled, danger } | '-' | { title } | Node */
export function menu(anchor, items, { className = '' } = {}) {
  closeMenu(false);
  const node = el('div', `menu glass ${className}`);
  node.setAttribute('role', 'menu');
  for (const it of items) {
    if (!it) continue;
    if (it === '-') node.append(el('hr'));
    else if (it instanceof Node) node.append(it);
    else if (it.title) node.append(el('div', 'menu-title', it.title));
    else {
      const b = button(it.text, () => { closeMenu(); it.run(); }, { className: `menu-item${it.danger ? ' danger' : ''}`, icon: it.icon ?? (it.checked ? 'check' : undefined), art: it.art, disabled: it.disabled });
      if (!b.querySelector('.icon, .art')) b.prepend(el('span', 'icon-gap'));
      if (it.hint) b.append(el('kbd', '', it.hint));
      b.setAttribute('role', it.checked === undefined ? 'menuitem' : 'menuitemradio');
      if (it.checked !== undefined) b.setAttribute('aria-checked', String(it.checked));
      node.append(b);
    }
  }
  // An open dialog makes the rest of the page deaf: its menus have to live inside, lifted over it.
  const host = anchor instanceof Element && anchor.closest('dialog[open]');
  (host || document.body).append(node);
  if (host && node.showPopover) { node.popover = 'manual'; node.showPopover(); }
  const rect = anchor instanceof Element ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
  const { width, height } = node.getBoundingClientRect();
  node.style.left = `${Math.max(8, Math.min(rect.left, innerWidth - width - 8))}px`;
  node.style.top = `${rect.bottom + height + 8 > innerHeight ? Math.max(8, rect.top - height - 4) : rect.bottom + 4}px`;
  openMenu = { node, from: anchor instanceof Element ? anchor : document.activeElement };
  const focusables = () => [...node.querySelectorAll('button:not(:disabled), input, select')];
  focusables()[0]?.focus({ preventScroll: true });
  node.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      closeMenu();
    }
    if (e.target.tagName === 'INPUT') return;
    const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const list = focusables();
    list[(list.indexOf(document.activeElement) + d + list.length) % list.length]?.focus();
  });
  return node;
}
document.addEventListener('pointerdown', (e) => {
  if (openMenu && !openMenu.node.contains(e.target)) closeMenu(false);
}, true);

/** Modal dialog on the native element (focus trap and Escape included). */
export function dialog(title, content, { className = '', onClose } = {}) {
  closeMenu(false);
  const d = el('dialog', `dialog glass ${className}`);
  const h = el('h2', '', title);
  h.id = `dialog-${Date.now()}`;
  d.setAttribute('aria-labelledby', h.id);
  const body = el('div', 'dialog-body');
  const fill = (next) => body.replaceChildren(...[next].flat().filter(Boolean));
  d.append(el('header', 'dialog-head', h, iconButton('close', 'Cerrar', () => d.close())), body);
  fill(content);
  d.addEventListener('close', () => { d.remove(); onClose?.(); });
  d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('keydown', (e) => e.stopPropagation());
  document.body.append(d);
  d.showModal();
  return { close: () => d.close(), fill, node: d };
}

/** Redraw a region without losing keyboard focus: elements are matched by their data-key. */
export function redraw(root, ...children) {
  const active = root.contains(document.activeElement) ? document.activeElement : null;
  const key = active?.dataset.key;
  const range = active && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
  const scrolls = [...root.querySelectorAll('[data-scroll]')].map((n) => [n.dataset.scroll, n.scrollLeft, n.scrollTop]);
  root.replaceChildren(...children.flat().filter(Boolean));
  for (const [id, x, y] of scrolls) root.querySelector(`[data-scroll="${id}"]`)?.scrollTo(x, y);
  if (!key) return;
  const next = root.querySelector(`[data-key="${CSS.escape(key)}"]`);
  next?.focus({ preventScroll: true });
  if (range && next && 'selectionStart' in next) try { next.setSelectionRange(...range); } catch { /* not a text field */ }
}
