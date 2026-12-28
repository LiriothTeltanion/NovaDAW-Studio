// Floating instrument windows: they stay open beside the arrangement, can be moved and resized, follow their track
// and feed each face with what the track is really playing.
import { trackOf } from '../../project.js';
import { trackLook } from '../../tracks.js';
import { applySound, soundName, soundOptions, soundsOf } from '../../soundlab.js';
import { button, el, iconButton, redraw, select } from '../controls.js';
import { trackArt } from '../icons.js';
import { looseName } from '../vst.js';
import { CRAFTED } from '../../craft.js';
import { coverOf, soundBrowser, soundNow } from '../sound-browser.js';
import { markPlain } from './cabinet.js';

const WAVE = 1024;
/** How each kind of instrument draws its window: id → { title, width, height, color, build(ctx) → { render?, frame? } }. */
const FACES = new Map();
export const registerPlugin = (id, face) => FACES.set(id, face);
export const pluginFace = (id) => FACES.get(id) ?? null;

export function pluginWindows(app, faceOf) {
  const open = new Map(); // track id → window
  let loop = null;
  let top = 60;
  const box = el('div', 'plugin-layer');
  document.body.append(box);
  const saved = () => (app.ui.windows ??= {});
  const still = () => document.documentElement.dataset.motion === 'off' || app.ui.faces === false;

  /** Live level (0–1), wave and hit of a track. `hit` jumps to 1 when a note starts and falls by itself. */
  function listen(w, now) {
    const s = w.state;
    const analyser = app.audio?.graph.meter(w.track);
    s.t = now / 1000;
    let peak = 0;
    if (analyser) {
      const size = Math.min(WAVE, analyser.fftSize);
      if (s.data.length !== size) s.data = new Float32Array(size);
      analyser.getFloatTimeDomainData(s.data);
      for (const v of s.data) if (Math.abs(v) > peak) peak = Math.abs(v);
    }
    const level = Math.min(1, Math.sqrt(peak) * 1.15);
    if (level > s.level + 0.16) s.hit = 1;
    s.level = Math.max(level, s.level * 0.9);
    s.hit *= 0.9;
    s.wave = peak > 0.0006 ? s.data : null;
  }
  function tick(now) {
    loop = null;
    if (!open.size) return;
    if (!document.hidden) for (const w of open.values()) { listen(w, now); if (!w.folded && !w.browser?.isOpen) w.face.frame?.(w.state, still()); }
    if (!still()) loop = requestAnimationFrame(tick);
  }
  const wake = () => { loop ??= requestAnimationFrame(tick); };

  function close(id) {
    const w = open.get(id);
    if (!w) return;
    open.delete(id);
    w.face.close?.();
    w.node.remove();
    markPlain();
  }

  function place(w, x, y) {
    const r = w.node.getBoundingClientRect();
    w.x = Math.min(innerWidth - 90, Math.max(90 - r.width, x));
    w.y = Math.min(innerHeight - 50, Math.max(4, y));
    Object.assign(w.node.style, { left: `${Math.round(w.x)}px`, top: `${Math.round(w.y)}px` });
  }
  // The style keeps the size someone chose; what is painted may be less in a small browser.
  const size = (node) => ({ w: parseFloat(node.style.width) || node.offsetWidth, h: parseFloat(node.style.height) || node.offsetHeight });
  const remember = (w) => {
    w.home = null;
    const { w: wide, h: high } = size(w.node);
    saved()[w.kind] = { x: w.x, y: w.y, w: wide, h: w.folded ? w.height : high };
    app.saveUi();
  };
  /** A smaller browser must not leave an instrument half outside; when there is room again it goes back to its place. */
  addEventListener('resize', () => {
    for (const w of open.values()) {
      w.home ??= { x: w.x, y: w.y };
      place(w, Math.max(4, Math.min(w.home.x, innerWidth - w.node.offsetWidth - 4)), Math.max(4, Math.min(w.home.y, innerHeight - w.node.offsetHeight - 8)));
    }
  });

  function header(w) {
    const t = trackOf(app.project, w.track);
    const look = trackLook(t);
    const list = t.type !== 'synth' || t.synth.engine === 'sampler' ? null : t.synth.engine === 'vocal' ? [['', looseName(t)], ...soundsOf('garganta').map(([group, x]) => ({ group, options: x.map(([id, p]) => [id, p.name]) }))] : soundOptions(app.ui, looseName(t));
    const pick = (preset) => { app.commit('Cambiar sonido', (p) => applySound(trackOf(p, t.id), preset, app.ui)); app.audition(t.id, t.kind === 'bass' ? 40 : 64, 0.85, 0.8); };
    const art = trackArt(look.icon, 24);
    return [el('span', 'plugin-id', art, el('b', '', t.name), el('small', 'muted', w.face.title ?? w.def.title)),
      w.browser && browse(w, t),
      list && select({ label: 'Sonido', hideLabel: true, className: 'plugin-sound', key: `plug-sound:${t.id}`, options: list, value: soundName(app.ui, t.preset) ? t.preset : '', onChange: (v) => v && pick(v) }),
      el('span', 'spacer'),
      iconButton(w.folded ? 'down' : 'up', w.folded ? 'Desplegar' : 'Plegar', () => { w.folded = !w.folded; if (w.folded) w.height = w.node.offsetHeight; w.node.classList.toggle('folded', w.folded); w.node.style.height = w.folded ? 'auto' : `${w.height}px`; render(); }, { key: `plug-fold:${t.id}` }),
      iconButton('close', 'Cerrar la ventana', () => close(w.track), { key: `plug-close:${t.id}` })].filter(Boolean);
  }

  /** Cover of the sound that plays: opens the browser. */
  function browse(w, t) {
    const b = button('Sonidos', () => w.browser.toggle(), { className: 'btn browse-btn', key: `plug-browse:${t.id}`, pressed: w.browser.isOpen, title: 'Ver, buscar, inventar y mezclar sonidos' });
    b.prepend(coverOf(t.preset ?? `now:${t.id}`, soundNow(app, t), 30));
    return b;
  }

  function show(id = app.sel.track) {
    const t = trackOf(app.project, id);
    const kind = t && faceOf(t);
    const def = FACES.get(kind);
    if (!def) return app.status('Esa pista guarda audio: su ventana es la toma. Elige una pista con instrumento.', 'warn');
    if (open.has(id)) { if (open.get(id).kind === kind) return raise(open.get(id)); close(id); }
    const node = el('section', 'plugin glass');
    node.setAttribute('role', 'dialog');
    node.setAttribute('aria-label', `Instrumento de ${t.name}`);
    node.dataset.plugin = kind;
    node.tabIndex = -1;
    const bar = el('header', 'plugin-bar');
    const body = el('div', 'plugin-body');
    node.append(bar, body);
    const w = { track: id, kind, def, node, bar, body, folded: false, height: 0, x: 0, y: 0, face: {}, state: { t: 0, level: 0, hit: 0, wave: null, data: new Float32Array(WAVE) } };
    const was = saved()[kind];
    node.style.width = `${Math.min(innerWidth - 16, was?.w ?? def.width)}px`;
    node.style.height = `${Math.min(innerHeight - 16, was?.h ?? def.height)}px`;
    node.style.setProperty('--c', def.color ?? trackLook(t).color);
    box.append(node);
    open.set(id, w);
    const n = open.size - 1;
    // A place remembered on a larger screen must not leave the window half outside.
    place(w, Math.min(was?.x ?? innerWidth, (was ? innerWidth - node.offsetWidth - 4 : (innerWidth - node.offsetWidth) / 2)) + 26 * n, Math.min(was?.y ?? Math.max(50, (innerHeight - def.height) / 2.4), innerHeight - node.offsetHeight - 8) + 26 * n);
    const get = () => trackOf(app.project, id);
    const ctx = {
      app, body, node, state: w.state, track: get,
      live: (fn) => app.live((p) => fn(trackOf(p, id), p)),
      commit: (label, fn) => app.commit(label, (p) => fn(trackOf(p, id), p)),
      hear: (pitch = get().kind === 'bass' ? 40 : 64, seconds = 0.8, velocity = 0.85) => { app.audition(id, pitch, velocity, seconds); wake(); },
      redraw: () => render(),
    };
    w.face = def.build(ctx) ?? {};
    if (t.type === 'synth' && CRAFTED.includes(t.synth.engine ?? 'subtractive')) node.append((w.browser = soundBrowser(app, ctx)).node);
    bar.addEventListener('pointerdown', (e) => {
      if (e.button || e.target.closest('button, select, input')) return;
      bar.setPointerCapture(e.pointerId);
      const [dx, dy] = [w.x - e.clientX, w.y - e.clientY];
      const move = (m) => place(w, m.clientX + dx, m.clientY + dy);
      bar.addEventListener('pointermove', move);
      bar.addEventListener('lostpointercapture', () => { bar.removeEventListener('pointermove', move); remember(w); }, { once: true });
    });
    node.addEventListener('pointerdown', () => raise(w), true);
    node.addEventListener('pointerup', () => { const now = size(node); if (!w.folded && (now.w !== saved()[kind]?.w || now.h !== saved()[kind]?.h)) remember(w); });
    node.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(id); document.querySelector('[data-key="open-plugin"]')?.focus(); }
      if (e.altKey && e.key.startsWith('Arrow') && e.target === node) { e.preventDefault(); e.stopPropagation(); place(w, w.x + ({ ArrowLeft: -20, ArrowRight: 20 }[e.key] ?? 0), w.y + ({ ArrowUp: -20, ArrowDown: 20 }[e.key] ?? 0)); remember(w); }
    });
    raise(w);
    render();
    node.focus({ preventScroll: true });
    wake();
  }
  function raise(w) { w.node.style.zIndex = ++top; }

  /** Called with every redraw of the app: titles, knobs and the picture follow the song. */
  function render() {
    for (const w of [...open.values()]) {
      const t = trackOf(app.project, w.track);
      if (!t) { close(w.track); continue; }
      if (faceOf(t) !== w.kind) { close(w.track); show(w.track); continue; } // the sound now belongs to another instrument
      redraw(w.bar, header(w));
      w.face.render?.();
      w.browser?.render();
      if (still() && !w.folded) w.face.frame?.(w.state, true);
    }
    if (open.size) wake();
  }
  return { show, close, render, closeAll: () => { for (const id of [...open.keys()]) close(id); }, isOpen: (id) => open.has(id), get count() { return open.size; } };
}

/** Canvas that keeps its resolution when the window changes size. draw(g, w, h, state) uses CSS pixels. */
export function stage(className, draw, label) {
  const canvas = el('canvas', className);
  canvas.setAttribute('role', 'img');
  if (label) canvas.setAttribute('aria-label', label);
  const g = canvas.getContext('2d');
  return { canvas, frame(state) {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const k = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    draw(g, w, h, state);
  } };
}
