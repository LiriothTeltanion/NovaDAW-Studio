// Takes of the selected clip, one row each: listen to them alone and paint with the best stretches.
import { clipById } from '../arrange.js';
import { STEPS_PER_BAR, trackOf } from '../project.js';
import { chooseStretch, chooseTake, piecesOf } from '../takes.js';
import { trackLook } from '../tracks.js';
import { audition, auditioned, stopAudition } from './audition.js';
import { button, el, iconButton } from './controls.js';
import { wavePath } from './wave.js';

const NS = 'http://www.w3.org/2000/svg';
const BEAT = 4;

function wave(p, c, buffers) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${c.length} 24`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', wavePath(p, c, buffers));
  svg.append(path);
  return svg;
}

const where = (step) => `${Math.floor(step / STEPS_PER_BAR) + 1}.${Math.floor((step % STEPS_PER_BAR) / BEAT) + 1}`;

export function compPanel(app, c) {
  const p = app.project;
  const pieces = piecesOf(c);
  const pct = (steps) => `${(steps / c.length) * 100}%`;
  const nameOf = (id) => p.pool.find((x) => x.id === id)?.name ?? 'Toma';
  const place = (node, from, to) => { node.style.left = pct(from); node.style.width = pct(to - from); };

  function row(take, i) {
    const name = `Toma ${i + 1}`;
    const mine = pieces.filter((x) => x.take === take);
    const buffer = app.buffers.get(take);
    const listening = auditioned() === take;
    const lane = el('div', 'take-lane');
    lane.tabIndex = 0;
    lane.dataset.key = `take-lane:${take}`;
    lane.setAttribute('role', 'group');
    lane.setAttribute('aria-roledescription', 'forma de onda');
    lane.setAttribute('aria-label', `${name}, ${mine.length ? `suena en ${mine.map((x) => `${where(x.from)} a ${where(x.to)}`).join(', ')}` : 'no suena'}. Flechas para marcar un tramo, Mayús + flechas para alargarlo, Intro para usarlo.`);
    lane.style.setProperty('--beats', String(c.length / BEAT));
    lane.style.setProperty('--bars', String(c.length / STEPS_PER_BAR));
    for (const x of mine) {
      const on = el('i', 'take-on');
      place(on, x.from, x.to);
      lane.append(on);
    }
    if (buffer) lane.append(wave(p, { ...c, comp: undefined, active: take }, app.buffers));
    else lane.append(el('span', 'clip-missing', 'Audio no disponible'));
    const mark = el('i', 'take-mark');
    mark.hidden = true;
    lane.append(mark);

    let span = null;
    const show = (from, to) => {
      span = [Math.max(0, Math.min(from, to)), Math.min(c.length, Math.max(from, to))];
      mark.hidden = false;
      place(mark, ...span);
    };
    const pick = () => {
      if (!span || span[1] <= span[0]) return;
      const [from, to] = span;
      app.commit('Elegir tramo de una toma', (q) => chooseStretch(clipById(q, c.id), from, to, take));
      app.status(`${name} suena de ${where(c.start + from)} a ${where(c.start + to)}. Las demás tomas siguen guardadas.`, 'good');
    };
    lane.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      lane.focus({ preventScroll: true });
      const box = lane.getBoundingClientRect();
      const at = (m) => Math.max(0, Math.min(c.length, ((m.clientX - box.left) / box.width) * c.length));
      const grid = (m, v) => (m.altKey ? Math.round(v * 8) / 8 : Math.round(v));
      const first = at(e);
      let dragged = false;
      lane.setPointerCapture(e.pointerId);
      const move = (m) => {
        if (Math.abs(m.clientX - e.clientX) > 4) dragged = true;
        if (dragged) show(grid(m, first), grid(m, at(m)));
      };
      const up = () => {
        lane.removeEventListener('pointermove', move);
        lane.removeEventListener('pointerup', up);
        if (dragged) pick();
        else if (listening) stopAudition();
        else audition(app, c, take, { from: Math.floor(first) });
      };
      lane.addEventListener('pointermove', move);
      lane.addEventListener('pointerup', up);
    });
    lane.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (d) {
        const [a, b] = span ?? [0, Math.min(STEPS_PER_BAR, c.length)];
        const step = d * (e.altKey ? 1 : BEAT);
        if (!span) show(a, b);
        else if (e.shiftKey) show(a, Math.max(a + 1, b + step));
        else {
          const move = Math.max(-a, Math.min(c.length - b, step));
          show(a + move, b + move);
        }
      } else if (e.key === 'Enter' && span) pick();
      else return;
      e.preventDefault();
      e.stopPropagation();
    });

    const whole = mine.length === 1 && pieces.length === 1;
    return el('div', `take-row${mine.length ? ' used' : ''}`,
      iconButton(listening ? 'stop' : 'play', listening ? 'Parar' : `Oír solo la toma ${i + 1}`, () => (listening ? stopAudition() : audition(app, c, take)), { className: 'btn icon-btn small', key: `take-play:${take}`, pressed: listening, disabled: !buffer }),
      el('span', 'take-name', el('b', '', name), el('small', '', nameOf(take))),
      lane,
      button('Entera', () => app.commit('Elegir toma', (q) => chooseTake(clipById(q, c.id), take)), { className: 'btn small', key: `take-whole:${take}`, pressed: whole, label: `Usar entera la toma ${i + 1}` }));
  }

  const t = trackOf(p, c.track);
  const box = el('section', 'takes',
    el('header', 'takes-head', el('h3', '', `Tomas de ${t.name}, compás ${Math.floor(c.start / STEPS_PER_BAR) + 1}`),
      el('p', 'hint', 'Arrastra sobre una toma para usar ese tramo. Un clic la escucha sola desde ahí.')),
    ...c.takes.map(row));
  box.style.setProperty('--c', trackLook(t).color);
  box.setAttribute('aria-label', 'Tomas del clip');
  return box;
}
