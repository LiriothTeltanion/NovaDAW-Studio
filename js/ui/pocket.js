// Pocket window: where each track falls against the grid, drawn over one bar and moved by hand.
import { applyFeel, EARLY, FEELS, LATE, setPocket, swingOf } from '../pocket.js';
import { notesOf, patternSteps, stepsOf, trackOf } from '../project.js';
import { trackLook } from '../tracks.js';
import { stepSeconds } from '../util.js';
import { button, dialog, el, fmt, iconButton, slider } from './controls.js';
import { trackArt } from './icons.js';

const ms = (v) => { const n = Math.round(v * 1000); return n ? `${n > 0 ? '+' : '−'}${Math.abs(n)} ms` : 'a tiempo'; };

export function pocketDialog(app) {
  let frame = null;
  let rows = [];
  let bar = 0;
  const d = dialog('Pulso de cada pista', [], { className: 'wide pocket', onClose: () => cancelAnimationFrame(frame) });

  /** Sixteen places of the bar on show, with the strength of what the track plays there. */
  function hitsOf(t) {
    const p = app.project;
    const pattern = p.patterns[p.currentPattern];
    const from = (bar * 16) % patternSteps(pattern);
    if (t.type === 'drum') return stepsOf(pattern, t.id).slice(from, from + 16);
    const out = new Array(16).fill(0);
    for (const n of notesOf(pattern, t.id)) { const i = Math.floor(n.step) - from; if (i >= 0 && i < 16) out[i] = Math.max(out[i], n.velocity); }
    return out;
  }
  function place(row) {
    const p = app.project;
    const t = trackOf(p, row.id);
    if (!t) return;
    const late = (t.pocket?.late ?? 0) / stepSeconds(p.bpm);
    row.dots.forEach((dot, i) => { dot.style.left = `${(((i + 0.5 + (i % 2 ? swingOf(p, t) : 0) + late) / 16.5) * 100).toFixed(2)}%`; });
    row.node.classList.toggle('own', Boolean(t.pocket));
    row.reset.disabled = !t.pocket;
    row.swing.classList.toggle('follows', t.pocket?.swing == null);
  }
  function rowOf(t) {
    const look = trackLook(t);
    const hits = hitsOf(t);
    const lane = el('div', 'pocket-lane');
    lane.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 16; i++) { const line = el('i', i % 4 ? 'line' : 'line beat'); line.style.left = `${((i + 0.5) / 16.5) * 100}%`; lane.append(line); }
    const dots = hits.map((v) => { const dot = el('b', v > 0 ? 'hit' : 'hit off'); dot.style.setProperty('--h', `${Math.round(30 + v * 60)}%`); lane.append(dot); return dot; });
    const run = el('i', 'pocket-run');
    lane.append(run);
    const live = (patch) => { app.live((p) => setPocket(trackOf(p, t.id), patch)); place(row); };
    const swing = slider({ label: 'Swing', key: `pocket-swing:${t.id}`, min: 0, max: 0.5, step: 0.01, value: swingOf(app.project, t), format: fmt.pct, onInput: (v) => live({ swing: v }), title: `Cuánto se retrasan las semicorcheas pares de «${t.name}»` });
    const late = slider({ label: 'Atraso', key: `pocket-late:${t.id}`, min: -EARLY, max: LATE, step: 0.001, value: t.pocket?.late ?? 0, format: ms, onInput: (v) => live({ late: v }), title: 'Mueve la pista entera: hacia la izquierda se adelanta al pulso, hacia la derecha se atrasa' });
    swing.querySelector('input').setAttribute('aria-label', `Swing de «${t.name}»`);
    late.querySelector('input').setAttribute('aria-label', `Atraso de «${t.name}»`);
    const reset = iconButton('undo', `«${t.name}» vuelve a ir con la canción`, () => { app.commit('Quitar pulso de la pista', (p) => { delete trackOf(p, t.id).pocket; }); draw(); }, { key: `pocket-reset:${t.id}` });
    const node = el('div', 'pocket-row', el('span', 'pocket-who', trackArt(look.icon, 28), el('span', '', t.name)), lane, swing, late, reset);
    node.style.setProperty('--c', look.color);
    const row = { id: t.id, node, dots, run, swing, reset };
    place(row);
    return row;
  }
  function draw() {
    const p = app.project;
    const own = p.tracks.filter((t) => t.pocket).length;
    rows = p.tracks.filter((t) => t.type !== 'audio' || t.pocket || p.clips.some((c) => c.track === t.id)).map(rowOf);
    const all = slider({ label: 'Swing de la canción', key: 'pocket-song', min: 0, max: 0.5, step: 0.01, value: p.swing, format: fmt.pct, onInput: (v) => { app.live((x) => { x.swing = v; }); refresh(); }, title: 'Lo siguen todas las pistas que no tengan el suyo' });
    d.fill([el('div', 'pocket-all',
      el('div', 'pocket-top',
        button(app.playing ? 'Parar' : 'Oírlo', () => { if (app.playing) app.stop(); else app.play(); draw(); }, { className: 'btn accent', icon: app.playing ? 'stop' : 'play', key: 'pocket-play' }), all,
        button('Todas con la canción', () => { app.commit('Quitar pulso de las pistas', (x) => { for (const t of x.tracks) delete t.pocket; }); draw(); }, { className: 'btn', icon: 'undo', key: 'pocket-clear', disabled: !own })),
      el('div', 'pocket-feels', ...FEELS.map(([id, name, desc]) => button('', () => {
        const n = app.commit(`Pulso: ${name}`, (x) => applyFeel(x, id));
        draw();
        app.status(n ? `«${name}» en ${n} ${n === 1 ? 'pista' : 'pistas'}.` : 'Esta canción no tiene pistas de ese tipo.', n ? 'good' : 'warn');
      }, { className: 'feel', key: `feel:${id}`, label: `${name}. ${desc}` })).map((b, i) => { b.append(el('b', '', FEELS[i][1]), el('span', '', FEELS[i][2])); return b; })),
      el('div', 'pocket-rows', ...rows.map((r) => r.node)),
      el('p', 'hint', 'Las rayas son el tiempo exacto; las barras de color, dónde cae la pista. Vale para notas, golpes y audio, y también al exportar.'))]);
  }
  /** Song swing on the move: the rows that follow it go along, controls included. */
  function refresh() {
    for (const row of rows) {
      place(row);
      if (row.swing.classList.contains('follows')) {
        const input = row.swing.querySelector('input');
        input.value = app.project.swing;
        const out = row.swing.querySelector('output, .value');
        if (out) out.textContent = fmt.pct(app.project.swing);
      }
    }
  }
  function tick() {
    const step = app.playing ? app.position() : null;
    for (const r of rows) {
      r.run.hidden = step === null;
      if (step === null) continue;
      const at = ((step % 16) + 16) % 16;
      r.run.style.left = `${((at + 0.5) / 16.5) * 100}%`;
    }
    frame = requestAnimationFrame(tick);
  }
  draw();
  tick();
  return d;
}
