// Automation: draw how a knob moves along the current pattern.
import { heardWhen } from '../macros.js';
import { automationTargets, autoName, baseValue, denorm, MAX_STEPS, norm, parseTarget, patternSteps, STEPS_PER_BAR, trackOf } from '../project.js';
import { trackLook } from '../tracks.js';
import { clamp } from '../util.js';
import { button, el, fmt, redraw, select } from './controls.js';
import { curveOf } from '../curves.js';
import { showCurve } from './curvelane.js';
import { cssVar } from './theme.js';

const FORMAT = { volume: fmt.gain, pan: fmt.pan, cutoff: fmt.hz, fxFreq: fmt.hz, resonance: fmt.num, formant: fmt.times, vibDepth: fmt.cents };
/** A normalised value as the control shows it: «−6.0 dB», «Izq. 20». */
export const autoText = (target, v) => { const { param } = parseTarget(target); return (FORMAT[param] ?? fmt.pct)(denorm(param, v)); };
/** Shapes over the whole pattern; x goes from 0 to 1. */
const SHAPES = {
  up: ['Subida', (x) => x], down: ['Bajada', (x) => 1 - x], hill: ['Colina', (x) => Math.sin(x * Math.PI)],
  pulse: ['Pulso por negra', (x, step) => 1 - 0.85 * (1 - (step % 4) / 3.99) ** 2], wave: ['Onda por compás', (x, step) => 0.5 + 0.5 * Math.sin((step / 16) * 2 * Math.PI)],
};

export function autoPanel(app) {
  let canvas = null;
  let cursor = null;
  let focus = 0;
  const H = () => canvas.clientHeight || 160;

  const targets = () => automationTargets(app.project);
  function target() {
    const list = targets();
    const { ui } = app;
    if (!list.some((t) => t.id === ui.autoTarget)) ui.autoTarget = app.pattern().automation[0]?.target ?? list.find((t) => t.id.startsWith(`${app.sel.track}.`))?.id ?? list[0].id;
    return ui.autoTarget;
  }
  const lane = () => app.pattern().automation.find((l) => l.target === target());
  const text = (v) => autoText(target(), v);
  function ensure(p) {
    const pattern = p.patterns[p.currentPattern];
    let l = pattern.automation.find((x) => x.target === target());
    if (!l) pattern.automation.push((l = { target: target(), values: new Array(MAX_STEPS).fill(norm(parseTarget(target()).param, baseValue(p, target()))) }));
    return l;
  }
  /** The master has its own row in the timeline: give it clips where this pattern already plays. */
  function showMaster(p) {
    if (!target().startsWith('master.')) return;
    const seen = new Set();
    for (const c of [...p.clips]) {
      if (c.pattern !== p.currentPattern || c.track === 'master' || seen.has(c.start) || p.clips.some((x) => x.track === 'master' && x.start < c.start + c.length && c.start < x.start + x.length)) continue;
      seen.add(c.start);
      p.clips.push({ ...c, id: `${c.id}-m`.slice(-60), track: 'master' });
    }
  }

  function draw() {
    if (!canvas?.isConnected) return;
    const total = patternSteps(app.pattern());
    const w = canvas.clientWidth;
    const h = H();
    const ratio = devicePixelRatio || 1;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    const g = canvas.getContext('2d');
    g.scale(ratio, ratio);
    const x = (s) => (s / total) * w;
    g.fillStyle = cssVar('--grid');
    g.fillRect(0, 0, w, h);
    for (let s = 0; s <= total; s += 4) {
      g.fillStyle = s % STEPS_PER_BAR ? cssVar('--line') : cssVar('--line-strong');
      g.fillRect(x(s), 0, 1, h);
    }
    g.fillStyle = cssVar('--line');
    g.fillRect(0, h / 2, w, 1);
    const l = lane();
    const base = norm(parseTarget(target()).param, baseValue(app.project, target()));
    const color = target().startsWith('master.') ? cssVar('--accent') : trackLook(trackOf(app.project, parseTarget(target()).owner)).color;
    g.strokeStyle = cssVar('--muted');
    g.setLineDash([5, 5]);
    g.beginPath();
    g.moveTo(0, (1 - base) * (h - 6) + 3);
    g.lineTo(w, (1 - base) * (h - 6) + 3);
    g.stroke();
    g.setLineDash([]);
    if (l) {
      g.beginPath();
      for (let s = 0; s < total; s++) {
        const y = (1 - l.values[s]) * (h - 6) + 3;
        g.lineTo(x(s), y);
        g.lineTo(x(s + 1), y);
      }
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.stroke();
      g.lineTo(w, h);
      g.lineTo(0, h);
      g.globalAlpha = 0.2;
      g.fillStyle = color;
      g.fill();
      g.globalAlpha = 1;
    }
    if (document.activeElement === canvas) {
      g.strokeStyle = cssVar('--select');
      g.strokeRect(x(focus) + 1, 2, Math.max(4, x(1) - 2), h - 4);
    }
    const v = l?.values[focus] ?? base;
    canvas.setAttribute('aria-valuetext', `Paso ${focus + 1}: ${text(v)}`);
    canvas.setAttribute('aria-valuenow', String(Math.round(v * 100)));
  }

  function down(e) {
    if (e.button !== 0) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    app.commit('Dibujar automatización', (p) => { ensure(p); showMaster(p); }, { render: false });
    let last = null;
    const paint = (m) => {
      const r = canvas.getBoundingClientRect();
      const total = patternSteps(app.pattern());
      const step = clamp(Math.floor(((m.clientX - r.left) / r.width) * total), 0, total - 1);
      const v = clamp(1 - (m.clientY - r.top - 3) / (r.height - 6), 0, 1);
      app.live((p) => {
        const { values } = ensure(p);
        const from = last ?? { step, v };
        const n = Math.max(1, Math.abs(step - from.step));
        for (let i = 0; i <= n; i++) values[Math.round(from.step + ((step - from.step) * i) / n)] = from.v + ((v - from.v) * i) / n;
      });
      last = { step, v };
      focus = step;
      canvas.title = text(v);
      draw();
    };
    paint(e);
    canvas.addEventListener('pointermove', paint);
    canvas.addEventListener('lostpointercapture', () => { canvas.removeEventListener('pointermove', paint); app.refresh(); }, { once: true });
  }

  function keydown(e) {
    const total = patternSteps(app.pattern());
    const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const dy = { ArrowUp: 0.05, ArrowDown: -0.05 }[e.key];
    if (!dx && !dy) return;
    e.preventDefault();
    e.stopPropagation();
    if (dx) focus = clamp(focus + dx, 0, total - 1);
    else app.commit('Ajustar automatización', (p) => { const { values } = ensure(p); showMaster(p); values[focus] = clamp(values[focus] + dy, 0, 1); });
    draw();
  }

  function shape([name, fn]) {
    app.commit(`Automatización: ${name.toLowerCase()}`, (p) => {
      const { values } = ensure(p);
      showMaster(p);
      const total = patternSteps(p.patterns[p.currentPattern]);
      // Shapes move between «almost closed» and the value the mixer has, so they start and end musically.
      const top = Math.max(0.35, norm(parseTarget(target()).param, baseValue(p, target())));
      for (let s = 0; s < total; s++) values[s] = clamp(top * (0.08 + 0.92 * fn(s / (total - 1), s)), 0, 1);
    });
  }

  return {
    render(root) {
      const id = target();
      const groups = new Map();
      for (const t of targets()) {
        const [owner, name] = t.label.split(' · ');
        if (!groups.has(owner)) groups.set(owner, []);
        groups.get(owner).push([t.id, `${owner}: ${name.toLowerCase()}`]);
      }
      const used = app.pattern().automation;
      canvas = el('canvas', 'auto-canvas');
      canvas.tabIndex = 0;
      canvas.dataset.key = 'auto';
      canvas.setAttribute('role', 'slider');
      canvas.setAttribute('aria-label', `Automatización de ${targets().find((t) => t.id === id).label}`);
      canvas.setAttribute('aria-valuemin', '0');
      canvas.setAttribute('aria-valuemax', '100');
      canvas.addEventListener('pointerdown', down);
      canvas.addEventListener('keydown', keydown);
      canvas.addEventListener('focus', draw);
      canvas.addEventListener('blur', draw);
      cursor = el('i', 'auto-cursor');
      cursor.hidden = true;
      const { owner, param } = parseTarget(id);
      const when = heardWhen(trackOf(app.project, owner), param);
      redraw(root,
        el('div', 'panel-bar',
          select({ label: 'Qué se mueve', className: 'inline', key: 'auto-target', options: [...groups].map(([g, options]) => ({ group: g, options })), value: id, onChange: (v) => app.setUi({ autoTarget: v }) }),
          ...Object.values(SHAPES).map((s) => button(s[0], () => shape(s), { className: 'btn small', key: `shape:${s[0]}` })),
          lane() && button('Quitar', () => app.commit('Quitar automatización', (q) => { const x = q.patterns[q.currentPattern]; x.automation = x.automation.filter((l) => l.target !== id); }), { className: 'btn small danger', icon: 'trash', key: 'auto-del' }),
          button(curveOf(app.project, id) ? 'Ver su curva' : 'Curva en la canción', () => showCurve(app, id), { className: 'btn small', icon: 'curve', key: 'auto-curve', title: 'Una línea con puntos a lo largo de toda la canción. Donde suene este patrón, manda lo dibujado aquí.' }),
          el('span', 'spacer'), el('span', 'hint', [lane() ? `Arrastra para dibujar. La línea discontinua es el valor ${when ? 'del sonido' : 'del mezclador'}.` : `Dibuja encima para mover «${autoName(app.project, id)}» durante el patrón.`, when].filter(Boolean).join(' '))),
        used.length > 0 && el('div', 'row-wrap lanes', el('span', 'muted', 'En este patrón:'), ...used.map((l) => button(targets().find((t) => t.id === l.target)?.label ?? l.target, () => app.setUi({ autoTarget: l.target }), { className: 'chip', pressed: l.target === id, key: `lane:${l.target}` }))),
        el('div', 'auto-box', canvas, cursor));
      draw();
    },
    setPlayhead(step, mode) {
      if (!cursor) return;
      const total = patternSteps(app.pattern());
      let local = null;
      if (step !== null && mode === 'pattern') local = step % total;
      if (step !== null && mode === 'song') {
        const c = app.project.clips.find((x) => x.pattern === app.project.currentPattern && step >= x.start && step < x.start + x.length);
        if (c) local = (step - c.start + c.offset) % total;
      }
      cursor.hidden = local === null;
      if (local !== null) cursor.style.left = `${(local / total) * 100}%`;
    },
  };
}
