// Automation curves on the arrangement: one row per curve under its track, edited point by point.
import { addPoint, curveOf, curveValue, movePoint, parseValue, removePoint, replaceStretch, retouch, SHAPES, thin } from '../curves.js';
import { heardWhen } from '../macros.js';
import { automationTargets, autoName, baseValue, norm, parseTarget, STEPS_PER_BAR, trackOf } from '../project.js';
import { trackLook } from '../tracks.js';
import { clamp } from '../util.js';
import { autoText } from './automation.js';
import { button, checkbox, closeMenu, el, fmt, iconButton, menu, segmented, slider, textField } from './controls.js';
import { icon } from './icons.js';

const NS = 'http://www.w3.org/2000/svg';
const H = 58; // height of a row
const PAD = 8;
const yOf = (v) => PAD + (1 - v) * (H - 2 * PAD);
const spot = (step) => `${Math.floor(step / STEPS_PER_BAR) + 1}.${Math.floor((step % STEPS_PER_BAR) / 4) + 1}.${Math.floor(step % 4) + 1}`;

/** Bring the curve of a target to the arrangement, with one point at the value the mixer has. */
export function showCurve(app, target) {
  const { owner, param } = parseTarget(target);
  const nameOf = () => autoName(app.project, target);
  const when = heardWhen(trackOf(app.project, owner), param);
  if (!curveOf(app.project, target)) {
    app.commit(`Curva de ${nameOf(target).toLowerCase()}`, (p) => p.curves.push({ target, points: [{ step: 0, value: norm(param, baseValue(p, target)), shape: 'line' }] }));
    const off = param === 'fxFreq' && trackOf(app.project, owner).fx.filterType === 'off';
    app.status(off ? 'Curva lista, pero el filtro de inserto de esa pista está apagado: enciéndelo en «Sonido» para oírla.' : `Curva de ${nameOf(target).toLowerCase()} lista en el arreglo. Haz clic en ella para poner puntos.${when ? ` ${when}` : ''}`, off ? 'warn' : 'good');
  }
  app.setUi({ curveLanes: true });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const row = document.querySelector(`[data-curve="${target}"]`);
    row?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    row?.querySelector('.curve-name')?.focus({ preventScroll: true });
  }));
}

export function curveLanes(app, tl) {
  let live = []; // [target, output] of the rows on screen
  const redraws = new Map(); // target → draws its line again
  const nameOf = (target) => autoName(app.project, target);

  // ---------- menus ----------

  function items(owner) {
    return automationTargets(app.project).filter((t) => t.id.startsWith(`${owner}.`)).map((t) => {
      const has = Boolean(curveOf(app.project, t.id));
      return { text: t.label.split(' · ').at(-1), icon: has ? 'check' : undefined, run: () => showCurve(app, t.id) };
    });
  }
  function addMenu(anchor, owner) {
    menu(anchor, [{ title: `Curva de ${owner === 'master' ? 'el máster' : `«${trackOf(app.project, owner).name}»`}` }, ...items(owner)]);
  }
  function mainMenu(anchor) {
    const t = trackOf(app.project, app.sel.track);
    menu(anchor, [
      { text: 'Mostrar las curvas', checked: app.ui.curveLanes, run: () => app.setUi({ curveLanes: !app.ui.curveLanes }) },
      { title: t.name }, ...items(t.id), { title: 'Máster' }, ...items('master'),
    ]);
  }

  const reshape = (target, i, shape) => app.commit(i === null ? 'Forma de la curva' : 'Forma de un tramo', (p) => {
    const { points } = curveOf(p, target);
    for (const [k, q] of points.entries()) if (i === null || k === i) q.shape = shape;
  });

  /** Up, wilder or later, all at once; every slider starts again from the curve as it was when this opened. */
  function retouchMenu(anchor, target) {
    const before = structuredClone(curveOf(app.project, target).points);
    const { loop } = app.project;
    const loud = parseTarget(target).param === 'volume';
    const now = { lift: 0, spread: 1, shift: 0, span: null };
    const put = () => app.live((p) => { curveOf(p, target).points = structuredClone(retouch(target, before, now)); });
    const slide = () => { put(); redraws.get(target)?.(); };
    const sign = (v, text) => (Math.abs(v) < 1e-6 ? 'Igual' : `${v > 0 ? '+' : '−'}${text(Math.abs(v))}`);
    menu(anchor, [
      { title: `Retocar ${nameOf(target).toLowerCase()}` },
      slider({ label: 'Subir o bajar', key: 'curve-lift', min: loud ? -12 : -0.5, max: loud ? 12 : 0.5, step: loud ? 0.1 : 0.01, value: 0, format: (v) => sign(v, (x) => (loud ? `${x.toFixed(1).replace('.', ',')} dB` : fmt.pct(x))), onInput: (v) => { now.lift = v; slide(); } }),
      slider({ label: 'Recorrido', key: 'curve-spread', min: 0, max: 2, step: 0.01, value: 1, format: (v) => (v === 0 ? 'Plana' : fmt.pct(v)), onInput: (v) => { now.spread = v; slide(); }, title: 'Por debajo del 100 % la curva se calma; por encima, exagera' }),
      slider({ label: 'Adelantar o atrasar', key: 'curve-shift', min: -16, max: 16, step: 0.5, value: 0, format: (v) => sign(v, (x) => `${String(x / 4).replace('.', ',')} t.`), onInput: (v) => { now.shift = v; slide(); }, title: 'En tiempos: cuatro son un compás' }),
      loop.end > loop.start && checkbox({ label: `Solo del compás ${Math.floor(loop.start / STEPS_PER_BAR) + 1} al ${Math.ceil(loop.end / STEPS_PER_BAR)}`, checked: false, key: 'curve-span', onChange: (v) => { now.span = v ? [loop.start, loop.end] : null; app.commit('Retocar una curva', (p) => { curveOf(p, target).points = structuredClone(retouch(target, before, now)); }); }, title: 'Los compases marcados en la regla' }),
    ], { className: 'menu-form curve-retouch' });
  }

  function curveMenu(anchor, target) {
    menu(anchor, [
      { text: 'Retocar entera: subir, calmar, mover', icon: 'faders', run: () => retouchMenu(document.querySelector(`[data-curve="${target}"] .curve-name`) ?? anchor, target) },
      { title: `Toda la curva` },
      ...Object.entries(SHAPES).map(([id, text]) => ({ text, checked: curveOf(app.project, target).points.every((q) => q.shape === id), run: () => reshape(target, null, id) })),
      '-',
      { text: 'Dibujar solo en un patrón', icon: 'pencil', run: () => app.setUi({ autoTarget: target, dockTab: 'auto', dockOpen: true }) },
      { text: 'Quitar la curva', icon: 'trash', danger: true, run: () => app.commit('Quitar una curva', (p) => { p.curves = p.curves.filter((c) => c.target !== target); }) },
    ]);
  }

  function pointMenu(anchor, target, i) {
    const q = curveOf(app.project, target).points[i];
    const last = i === curveOf(app.project, target).points.length - 1;
    const node = menu(anchor, [
      { title: `Punto en ${spot(q.step)}` },
      textField({
        label: 'Valor', value: autoText(target, q.value), maxLength: 16, key: 'point-value',
        onChange: (text) => {
          const v = parseValue(target, text);
          if (v === null) return app.status(`No entiendo «${text}». Escribe un valor como ${autoText(target, q.value)}.`, 'warn');
          closeMenu(false);
          app.commit('Escribir el valor de un punto', (p) => { curveOf(p, target).points[i].value = v; });
        },
      }),
      !last && el('div', 'control', el('span', 'row', 'Hasta el punto siguiente'), segmented(Object.entries(SHAPES), q.shape, (shape) => { closeMenu(); reshape(target, i, shape); }, 'Forma del tramo')),
      '-',
      { text: 'Borrar el punto', icon: 'trash', danger: true, run: () => app.commit('Borrar un punto', (p) => removePoint(p, target, i)) },
    ], { className: 'menu-form' });
    node.querySelector('input').select();
  }

  // ---------- one row ----------

  function row(p, curve, look, width) {
    const { target } = curve;
    const path = document.createElementNS(NS, 'svg');
    const steps = Math.round(width / app.ui.zoom);
    path.setAttribute('viewBox', `0 0 ${steps} ${H}`);
    path.setAttribute('preserveAspectRatio', 'none');
    path.setAttribute('aria-hidden', 'true');
    const area = document.createElementNS(NS, 'path');
    const line = document.createElementNS(NS, 'path');
    area.classList.add('curve-area');
    line.classList.add('curve-line');
    path.append(area, line);
    const dots = el('div', 'curve-dots');
    const tip = el('output', 'curve-tip');
    tip.hidden = true;
    const lane = el('div', 'curve-lane', ...overrides(p, target), path, dots, tip);
    lane.style.width = `${width}px`;

    const points = () => curveOf(app.project, target)?.points ?? [];
    function draw() {
      const list = points();
      if (!list.length) return;
      let d = `M0 ${yOf(list[0].value).toFixed(2)}`;
      list.forEach((q, i) => {
        const y = yOf(q.value).toFixed(2);
        const from = list[i - 1];
        if (from?.shape === 'smooth') {
          const third = (q.step - from.step) / 3;
          d += `C${from.step + third} ${yOf(from.value).toFixed(2)} ${q.step - third} ${y} ${q.step} ${y}`;
        } else d += from?.shape === 'hold' ? `H${q.step}V${y}` : `L${q.step} ${y}`;
      });
      d += `H${steps}`;
      line.setAttribute('d', d);
      area.setAttribute('d', `${d}V${H}H0Z`);
      const same = dots.children.length === list.length;
      if (!same) dots.replaceChildren(...list.map((_, i) => dot(i)));
      list.forEach((q, i) => {
        const node = dots.children[i];
        node.style.left = `${tl.px(q.step)}px`;
        node.style.top = `${yOf(q.value)}px`;
        node.setAttribute('aria-valuenow', String(Math.round(q.value * 100)));
        node.setAttribute('aria-valuetext', `${autoText(target, q.value)} en ${spot(q.step)}`);
        node.title = `${autoText(target, q.value)} en ${spot(q.step)}. Doble clic: escribir el valor.`;
      });
    }
    redraws.set(target, draw);
    function show(q) {
      tip.hidden = !q;
      if (!q) return;
      tip.textContent = `${autoText(target, q.value)} · ${spot(q.step)}`;
      tip.style.left = `${tl.px(q.step)}px`;
      tip.classList.toggle('below', q.value > 0.55);
    }

    const valueAt = (e) => clamp(1 - (e.clientY - lane.getBoundingClientRect().top - PAD) / (H - 2 * PAD), 0, 1);
    /** Points follow the grid up to a beat; Alt lets them go free. */
    const stepAt = (e) => {
      const size = e.altKey ? 0.25 : Math.min(4, tl.snapSize());
      return Math.max(0, Math.round(tl.stepAt(e) / size) * size);
    };

    /** Drag a point that already exists in the project; the caller has taken the undo step (or `first` takes it). */
    function dragPoint(node, e, i, first) {
      let begun = !first;
      tl.track(node, e, (m) => {
        if (!begun) { begun = true; first(); }
        app.live((q) => movePoint(curveOf(q, target), i, stepAt(m), valueAt(m)));
        draw();
        show(points()[i]);
      }, () => { show(null); app.refresh(); });
    }

    function dot(i) {
      const node = el('div', 'curve-dot');
      node.tabIndex = 0;
      node.setAttribute('role', 'slider');
      node.setAttribute('aria-label', `${nameOf(target)}, punto ${i + 1}`);
      node.setAttribute('aria-valuemin', '0');
      node.setAttribute('aria-valuemax', '100');
      node.dataset.key = `point:${target}:${i}`;
      node.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        closeMenu(false);
        node.focus({ preventScroll: true });
        dragPoint(node, e, i, () => app.commit('Mover un punto', () => {}, { render: false }));
      });
      const open = () => pointMenu(document.querySelector(`[data-key="point:${target}:${i}"]`) ?? node, target, i);
      node.addEventListener('dblclick', (e) => { e.stopPropagation(); open(); });
      node.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (app.ui.tool === 'paint') app.commit('Borrar un punto', (q) => removePoint(q, target, i));
        else open();
      });
      node.addEventListener('keydown', (e) => {
        const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
        const dy = { ArrowUp: 1, ArrowDown: -1 }[e.key];
        const q = points()[i];
        if (e.key === 'Enter' || e.key === 'ContextMenu') open();
        else if (['Delete', 'Backspace'].includes(e.key)) app.commit('Borrar un punto', (x) => removePoint(x, target, i));
        else if (dx || dy) app.commit('Mover un punto', (x) => movePoint(curveOf(x, target), i, q.step + (dx ?? 0) * (e.shiftKey ? 0.25 : Math.min(4, tl.snapSize())), q.value + (dy ?? 0) * (e.shiftKey ? 0.005 : 0.03)));
        else return;
        e.preventDefault();
        e.stopPropagation();
      });
      return node;
    }

    /** Pencil: draw the line by hand; on release only the points it needs remain. */
    function sketch(e) {
      const before = structuredClone(points());
      const drawn = new Map();
      let last = null;
      app.commit('Dibujar una curva', () => {}, { render: false });
      const paint = (m) => {
        const step = Math.max(0, Math.round(tl.stepAt(m) * 4) / 4);
        const value = valueAt(m);
        const from = last ?? { step, value };
        for (const s of drawn.keys()) if (s > Math.min(from.step, step) && s < Math.max(from.step, step)) drawn.delete(s);
        drawn.set(step, value);
        last = { step, value };
        const list = [...drawn].sort((a, b) => a[0] - b[0]).map(([s, v]) => ({ step: s, value: v, shape: 'line' }));
        app.live((q) => { curveOf(q, target).points = replaceStretch(structuredClone(before), thin(list), list[0].step, list.at(-1).step); });
        draw();
        show(last);
      };
      paint(e);
      tl.track(lane, e, paint, () => { show(null); app.refresh(); });
    }

    lane.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      closeMenu(false);
      if (app.ui.tool === 'paint') return sketch(e);
      const i = app.commit('Poner un punto', (q) => addPoint(curveOf(q, target), stepAt(e), valueAt(e)), { render: false });
      draw();
      show(points()[i]);
      dragPoint(lane, e, i);
    });

    const out = el('output', 'curve-now');
    live.push([target, out]);
    const head = el('div', 'track-head lane-head curve-head',
      el('span', 'track-icon', icon('curve', 18)),
      el('span', 'curve-title', button(nameOf(target), () => { const { owner } = parseTarget(target); if (owner !== 'master') app.selectTrack(owner); }, { className: 'track-name curve-name', key: `curve:${target}`, title: `${nameOf(target)} de ${target.startsWith('master.') ? 'el máster' : trackOf(p, parseTarget(target).owner).name}. ${heardWhen(trackOf(p, parseTarget(target).owner), parseTarget(target).param)}`.trim() }), out),
      el('div', 'track-buttons', iconButton('dots', `Opciones de la curva de ${nameOf(target).toLowerCase()}`, (e) => curveMenu(e.currentTarget, target), { className: 'ms', key: `curve-more:${target}` })));
    const node = el('div', 'tl-row curve-row', head, lane);
    node.dataset.curve = target;
    node.style.setProperty('--c', look.color);
    draw();
    return node;
  }

  /** Where a pattern has its own lane for this control, that lane rules: say so on the curve. */
  function overrides(p, target) {
    const { owner } = parseTarget(target);
    return p.clips.filter((c) => c.track === owner && !c.mute && p.patterns[c.pattern]?.automation.some((l) => l.target === target)).map((c) => {
      const node = el('span', 'curve-over', el('span', '', `Patrón ${c.pattern}`));
      node.title = `Aquí manda la automatización dibujada en el patrón ${c.pattern}.`;
      node.style.cssText = `left:${tl.px(c.start)}px;width:${tl.px(c.length)}px`;
      return node;
    });
  }

  return {
    addMenu, mainMenu,
    begin() { live = []; },
    /** Rows of a track (or the master), in the order they were made. */
    rows(p, owner, width) {
      if (!app.ui.curveLanes) return [];
      const look = owner === 'master' ? { color: 'var(--accent)' } : trackLook(trackOf(p, owner));
      return p.curves.filter((c) => c.target.startsWith(`${owner}.`)).map((c) => row(p, c, look, width));
    },
    /** The number next to the name follows the playhead. */
    setPlayhead(step) {
      for (const [target, out] of live) {
        const curve = curveOf(app.project, target);
        const text = curve ? autoText(target, curveValue(curve.points, step)) : '';
        if (out.textContent !== text) out.textContent = text;
      }
    },
  };
}
