// Channel rack: every track of the current pattern, step grid for drums, note preview for instruments,
// and a lane to shape force and repeats of the chosen drum.
import { editSteps, hasContent, notesOf, patternSteps, ROLLS, stepsOf, trackOf } from '../project.js';
import { trackLook } from '../tracks.js';
import { button, el, fmt, iconButton, menu, redraw } from './controls.js';
import { dropDetail, hasDetail, pruneDetail, turnSteps } from '../stepdetail.js';
import { mixerKnob } from './params.js';
import { stepLane } from './steplane.js';

/** Even spread of `hits` over `length` steps (Bjorklund's rhythm, by accumulation). */
export function euclid(hits, length, rotate = 0) {
  return Array.from({ length }, (_, i) => (((i + rotate) * hits) % length) < hits);
}

export function channelsPanel(app) {
  let root = null;
  let focus = 0;
  const drumOf = () => {
    const t = trackOf(app.project, app.sel.track);
    return t?.type === 'drum' ? t : app.project.tracks.find((x) => x.type === 'drum');
  };

  const lane = stepLane(app, (pattern, id, i, v) => { editSteps(pattern, id)[i] = v; });

  const write = (label, id, fn) => app.commit(label, (p) => {
    const pattern = p.patterns[p.currentPattern];
    const total = patternSteps(pattern);
    const steps = editSteps(pattern, id);
    const next = fn(steps.slice(0, total), pattern.rolls[id] ?? {}, total);
    next.forEach((v, i) => { steps[i] = v; });
    pruneDetail(pattern, id);
  });

  function rowMenu(anchor, t) {
    const every = (n, off = 0) => write(`Rellenar ${t.name}`, t.id, (s) => s.map((_, i) => (i % n === off ? 0.8 : 0)));
    const turn = (d) => write(`Girar ${t.name}`, t.id, (s, _r, total) => (turnSteps(app.pattern(), t.id, d, total), s).map((_, i) => s[(i - d + total) % total]));
    menu(anchor, [
      { title: t.name },
      { text: 'Cada negra', run: () => every(4) }, { text: 'Cada corchea', run: () => every(2) }, { text: 'Cada semicorchea', run: () => every(1) }, { text: 'A contratiempo', run: () => every(4, 2) },
      { title: 'Reparto parejo por compás' },
      el('div', 'row-wrap', ...[3, 5, 7, 9, 11].map((n) => button(String(n), () => write(`Repartir ${n} golpes`, t.id, (s) => { const e = euclid(n, 16); return s.map((_, i) => (e[i % 16] ? (i % 16 ? 0.75 : 0.95) : 0)); }), { className: 'btn small', label: `${n} golpes por compás` }))),
      '-',
      { text: 'Mover a la izquierda', icon: 'left', run: () => turn(-1) }, { text: 'Mover a la derecha', icon: 'right', run: () => turn(1) },
      { text: 'Variar la fuerza', icon: 'dice', run: () => write('Variar la fuerza', t.id, (s) => s.map((v) => (v ? Math.max(0.2, Math.min(1, v + (Math.random() - 0.5) * 0.3)) : 0))) },
      hasDetail(app.pattern(), t.id) && { text: 'Quitar azar, tiempo, tono y pan', icon: 'undo', run: () => app.commit(`Quitar el detalle de ${t.name}`, (p) => dropDetail(p.patterns[p.currentPattern], t.id)) },
      { text: 'Vaciar', icon: 'trash', danger: true, run: () => app.commit(`Vaciar ${t.name}`, (p) => { const x = p.patterns[p.currentPattern]; delete x.drums[t.id]; delete x.rolls[t.id]; dropDetail(x, t.id); }) },
    ]);
  }

  function setStep(id, i, on, velocity = 0.8) {
    app.live((p) => {
      const pattern = p.patterns[p.currentPattern];
      editSteps(pattern, id)[i] = on ? velocity : 0;
      if (!on && pattern.rolls[id]) delete pattern.rolls[id][i];
      if (!on) dropDetail(pattern, id, i);
    });
  }

  function paintCell(node, v, roll) {
    node.classList.toggle('on', v > 0);
    node.style.setProperty('--v', v.toFixed(2));
    node.dataset.roll = roll > 1 ? roll : '';
  }

  function stepRow(t, pattern, total) {
    const steps = stepsOf(pattern, t.id);
    const row = el('div', 'steps');
    row.dataset.track = t.id;
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `Pasos de ${t.name}`);
    for (let i = 0; i < total; i++) {
      const b = el('button', `step${i % 16 === 0 ? ' bar' : i % 4 === 0 ? ' beat' : ''}`);
      b.type = 'button';
      b.tabIndex = i === Math.min(focus, total - 1) ? 0 : -1;
      b.dataset.i = i;
      b.dataset.key = `step:${t.id}:${i}`;
      b.setAttribute('aria-label', `${t.name}, compás ${Math.floor(i / 16) + 1}, paso ${(i % 16) + 1}`);
      b.setAttribute('aria-pressed', String(steps[i] > 0));
      paintCell(b, steps[i], pattern.rolls[t.id]?.[i]);
      if (pattern.detail?.[t.id]?.[i]) b.dataset.detail = '';
      row.append(b);
    }
    row.addEventListener('pointerdown', (e) => {
      const cell = e.target.closest('.step');
      if (!cell || e.button > 1) return;
      e.preventDefault();
      cell.focus({ preventScroll: true });
      const on = !(stepsOf(app.pattern(), t.id)[cell.dataset.i] > 0);
      let any = false;
      const apply = (node) => {
        const i = Number(node.dataset.i);
        if ((stepsOf(app.pattern(), t.id)[i] > 0) === on) return;
        if (!any) app.commit(`${on ? 'Poner' : 'Quitar'} golpes de ${t.name}`, () => {}, { render: false });
        any = true;
        setStep(t.id, i, on, e.shiftKey ? 0.5 : i % 4 === 0 ? 0.9 : 0.75);
        paintCell(node, on ? stepsOf(app.pattern(), t.id)[i] : 0, 1);
        delete node.dataset.detail;
        if (on && !app.playing) app.audition(t.id, 60, 0.75);
      };
      apply(cell);
      const move = (m) => {
        const node = document.elementFromPoint(m.clientX, m.clientY)?.closest?.('.step');
        if (node?.parentElement === row) apply(node);
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', () => { removeEventListener('pointermove', move); app.sel.track = t.id; app.refresh(); }, { once: true });
    });
    row.addEventListener('contextmenu', (e) => {
      const cell = e.target.closest('.step');
      if (!cell) return;
      e.preventDefault();
      const i = Number(cell.dataset.i);
      if (!(stepsOf(app.pattern(), t.id)[i] > 0)) return;
      menu({ x: e.clientX, y: e.clientY }, [{ title: 'Repeticiones en este paso' }, ...ROLLS.map((n) => ({ text: n === 1 ? 'Un golpe' : `${n} golpes`, checked: (app.pattern().rolls[t.id]?.[i] ?? 1) === n, run: () => setRoll(t.id, i, n) }))]);
    });
    row.addEventListener('keydown', (e) => {
      const cell = e.target.closest('.step');
      if (!cell) return;
      const i = Number(cell.dataset.i);
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) {
        e.preventDefault();
        focus = (i + d + total) % total;
        root.querySelector(`[data-key="step:${t.id}:${focus}"]`).focus();
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const rows = [...root.querySelectorAll('.steps')];
        const next = rows[rows.indexOf(row) + (e.key === 'ArrowUp' ? -1 : 1)];
        if (!next) return;
        e.preventDefault();
        focus = i;
        next.children[i].focus();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        const on = !(steps[i] > 0);
        app.commit(on ? 'Poner golpe' : 'Quitar golpe', () => setStep(t.id, i, on));
      } else return;
      e.stopPropagation();
    });
    return row;
  }

  const setRoll = (id, i, n) => app.commit('Repetir golpe', (p) => {
    const pattern = p.patterns[p.currentPattern];
    const rolls = (pattern.rolls[id] ??= {});
    if (n > 1) rolls[i] = n;
    else delete rolls[i];
  });

  function noteRow(t, pattern, total) {
    const notes = notesOf(pattern, t.id).filter((n) => n.step < total);
    const b = button('', () => { app.sel.track = t.id; app.setUi({ dockTab: 'roll' }); }, { className: 'note-preview', key: `open:${t.id}`, label: notes.length ? `${t.name}: ${notes.length} notas. Abrir en el piano roll` : `Escribir notas de ${t.name}` });
    if (!notes.length) b.append(el('span', '', 'Escribir notas'));
    else {
      const low = Math.min(...notes.map((n) => n.pitch));
      const span = Math.max(7, Math.max(...notes.map((n) => n.pitch)) - low);
      const NS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', `0 0 ${total} 20`);
      svg.setAttribute('preserveAspectRatio', 'none');
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('d', notes.map((n) => `M${n.step} ${(17 - ((n.pitch - low) / span) * 15).toFixed(1)}h${Math.min(n.length, total - n.step) - 0.12}v2h-${Math.min(n.length, total - n.step) - 0.12}z`).join(''));
      svg.append(path);
      b.append(svg);
    }
    return b;
  }

  return {
    render(node) {
      root = node;
      const p = app.project;
      const pattern = app.pattern();
      const total = patternSteps(pattern);
      const drum = drumOf();
      const rows = p.tracks.filter((t) => t.type !== 'audio').map((t) => {
        const look = trackLook(t);
        const row = el('div', `channel${t.id === app.sel.track ? ' selected' : ''}${hasContent(pattern, t.id) ? '' : ' silent-row'}`,
          el('div', 'channel-head',
            button(t.name, () => { app.selectTrack(t.id); app.audition(t.id, t.kind === 'bass' ? 40 : 64, 0.8); }, { className: 'channel-name', art: look.icon, key: `ch:${t.id}`, pressed: t.id === app.sel.track }),
            mixerKnob(app, t.id, 'volume', 'Volumen', fmt.gain, { scope: 'c' }),
            t.type === 'drum' ? iconButton('dots', `Rellenos de ${t.name}`, (e) => rowMenu(e.currentTarget, t), { className: 'ms', key: `fill:${t.id}` }) : iconButton('keys', `Piano roll de ${t.name}`, () => { app.sel.track = t.id; app.setUi({ dockTab: 'roll' }); }, { className: 'ms', key: `roll:${t.id}` })),
          t.type === 'drum' ? stepRow(t, pattern, total) : noteRow(t, pattern, total));
        row.style.setProperty('--c', look.color);
        return row;
      });
      const grid = el('div', 'channels', ...rows, drum && lane.row(drum, pattern, total), el('i', 'step-cursor'));
      grid.lastChild.hidden = true;
      grid.style.setProperty('--steps', total);
      const box = el('div', 'channels-scroll', grid);
      box.dataset.scroll = 'channels';
      redraw(root, box);
    },
    setPlayhead(step, mode) {
      const cursor = root?.querySelector('.step-cursor');
      if (!cursor) return;
      const on = step !== null && mode === 'pattern';
      cursor.hidden = !on;
      if (on) cursor.style.setProperty('--at', Math.floor(step) % patternSteps(app.pattern()));
    },
  };
}
