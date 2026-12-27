// Lane under the step grid: how hard each hit is and, in its other tabs, how likely it is to sound,
// when, how high and where. Drag to draw, right click for the normal value, arrow keys to fine-tune.
import { stepsOf } from '../project.js';
import { DETAIL_SPEC, detailValue, readDetail, setDetail } from '../stepdetail.js';
import { trackLook } from '../tracks.js';
import { clamp } from '../util.js';
import { button, el, fmt } from './controls.js';
import { trackArt } from './icons.js';

const LANES = {
  force: { name: 'Fuerza', title: 'Cuánto pega cada golpe', min: 0.05, max: 1, def: 0.8, step: 0.05, format: fmt.pct },
  chance: { ...DETAIL_SPEC.chance, name: 'Azar', title: 'Con qué probabilidad suena cada golpe', format: (v) => (v >= 1 ? 'Suena siempre' : v <= 0 ? 'No suena' : `Suena el ${Math.round(v * 100)} %`) },
  shift: { ...DETAIL_SPEC.shift, name: 'Tiempo', title: 'Adelanta o retrasa cada golpe', format: (v) => (v ? `${Math.abs(Math.round(v * 100))} % ${v < 0 ? 'antes' : 'después'}` : 'En su sitio') },
  tune: { ...DETAIL_SPEC.tune, name: 'Tono', title: 'Sube o baja cada golpe, en semitonos', format: (v) => (v ? `${fmt.semi(v).replace('-', '−')}` : 'Su tono') },
  pan: { ...DETAIL_SPEC.pan, name: 'Pan', title: 'Coloca cada golpe a la izquierda o a la derecha', format: fmt.pan },
};

/** @param setForce (pattern, id, step, value) writes the force of a step */
export function stepLane(app, setForce) {
  let which = 'force';

  const read = (pattern, id, i, lane = which) => (lane === 'force' ? stepsOf(pattern, id)[i] : readDetail(pattern, id, i, lane));
  const write = (pattern, id, i, v) => (which === 'force' ? setForce(pattern, id, i, v) : setDetail(pattern, id, i, which, v));
  const place = (step) => `compás ${Math.floor(step / 16) + 1}, paso ${(step % 16) + 1}`;

  function row(t, pattern, total) {
    const lane = LANES[which];
    const out = el('output', 'lane-read');
    const steps = stepsOf(pattern, t.id);
    const hits = steps.map((v, i) => (v > 0 && i < total ? i : -1)).filter((i) => i >= 0);
    const show = (i) => { out.textContent = i === null ? '' : `${Math.floor(i / 16) + 1}.${(i % 16) + 1} · ${lane.format(read(app.pattern(), t.id, i))}`; };
    const both = lane.min < 0;
    const node = el('div', `force lane-${which}${both ? ' both' : ''}`);
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', `${lane.name} de los golpes de ${t.name}`);

    const paint = (bar, i) => {
      const v = read(app.pattern(), t.id, i);
      const x = clamp(which === 'force' ? v : (v - lane.min) / (lane.max - lane.min), 0, 1);
      bar.style.setProperty('--v', x.toFixed(3));
      bar.style.setProperty('--lo', Math.min(x, 0.5).toFixed(3));
      bar.style.setProperty('--hi', Math.max(x, 0.5).toFixed(3));
      bar.classList.toggle('set', which !== 'force' && v !== lane.def);
      bar.setAttribute('aria-valuenow', String(v));
      bar.setAttribute('aria-valuetext', lane.format(v));
    };
    for (let i = 0; i < total; i++) {
      const bar = el('i', steps[i] > 0 ? 'on' : '');
      if (steps[i] > 0) {
        bar.tabIndex = i === hits[0] ? 0 : -1;
        bar.dataset.key = `lane:${i}`;
        bar.setAttribute('role', 'slider');
        bar.setAttribute('aria-orientation', 'vertical');
        bar.setAttribute('aria-label', `${lane.name}, ${place(i)}`);
        bar.setAttribute('aria-valuemin', String(lane.min));
        bar.setAttribute('aria-valuemax', String(lane.max));
        paint(bar, i);
        bar.addEventListener('focus', () => show(i));
      }
      node.append(bar);
    }

    const stepAt = (e) => { const r = node.getBoundingClientRect(); return clamp(Math.floor(((e.clientX - r.left) / r.width) * total), 0, total - 1); };
    const isHit = (i) => stepsOf(app.pattern(), t.id)[i] > 0;
    const change = (i, v) => {
      app.live((p) => write(p.patterns[p.currentPattern], t.id, i, v));
      paint(node.children[i], i);
      show(i);
    };
    node.addEventListener('pointermove', (e) => { if (!e.buttons) show(isHit(stepAt(e)) ? stepAt(e) : null); });
    node.addEventListener('pointerleave', (e) => { if (!e.buttons && !node.contains(document.activeElement)) show(null); });
    node.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      let any = false;
      const apply = (m) => {
        const i = stepAt(m);
        if (!isHit(i)) return;
        const r = node.getBoundingClientRect();
        const x = clamp(1 - (m.clientY - r.top) / r.height, 0, 1);
        const raw = which === 'force' ? Math.max(0.05, x) : lane.min + x * (lane.max - lane.min);
        // Both ways lanes catch the middle, so that the normal value is easy to hit.
        const v = which === 'force' ? raw : detailValue(which, both && Math.abs(x - 0.5) < 0.05 ? lane.def : Math.round(raw / lane.step) * lane.step);
        if (!any) app.commit(`${lane.name} de ${t.name}`, () => {}, { render: false });
        any = true;
        change(i, v);
      };
      if (isHit(stepAt(e))) node.children[stepAt(e)].focus({ preventScroll: true });
      apply(e);
      addEventListener('pointermove', apply);
      const end = () => { removeEventListener('pointermove', apply); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); if (any) app.refresh(); };
      addEventListener('pointerup', end);
      addEventListener('pointercancel', end);
    });
    node.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const i = stepAt(e);
      if (!isHit(i) || read(app.pattern(), t.id, i) === lane.def) return;
      app.commit(`${lane.name} normal`, (p) => write(p.patterns[p.currentPattern], t.id, i, lane.def));
    });
    node.addEventListener('keydown', (e) => {
      const i = [...node.children].indexOf(e.target);
      if (i < 0) return;
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      const v = { ArrowUp: 1, ArrowDown: -1, PageUp: 4, PageDown: -4 }[e.key];
      if (d) {
        const next = hits[(hits.indexOf(i) + d + hits.length) % hits.length];
        e.target.tabIndex = -1;
        node.children[next].tabIndex = 0;
        node.children[next].focus({ preventScroll: true });
      } else if (v || e.key === 'Delete' || e.key === 'Backspace') {
        app.gesture(`${lane.name} de ${t.name}`);
        const to = v ? clamp(read(app.pattern(), t.id, i) + v * lane.step, lane.min, lane.max) : lane.def;
        change(i, which === 'force' ? to : detailValue(which, to));
      } else return;
      e.preventDefault();
      e.stopPropagation();
    });

    const tabs = el('div', 'lane-tabs', ...Object.entries(LANES).map(([id, l]) => {
      const used = id !== 'force' && hits.some((i) => read(pattern, t.id, i, id) !== l.def);
      const b = button(l.name, () => { which = id; app.refresh(); }, { className: `lane-tab${used ? ' used' : ''}`, pressed: id === which, key: `lane-tab:${id}`, title: `${l.title}${used ? '. Hay golpes cambiados.' : ''}` });
      return b;
    }));
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', 'Qué dibujas en cada golpe');
    const look = trackLook(t);
    const box = el('div', 'channel force-row', el('div', 'channel-head lane-head', trackArt(look.icon), el('span', 'lane-name', t.name), out, tabs),
      hits.length ? node : el('p', 'force lane-empty', `Marca golpes de ${t.name} arriba para darles forma aquí.`));
    box.style.setProperty('--c', look.color);
    return box;
  }

  return { row };
}
