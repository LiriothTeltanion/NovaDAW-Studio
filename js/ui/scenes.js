// Scenes panel: a table of lit pads. Each column is a part of the song, each row a track.
import { AFTER, cellWorks, QUANTS } from '../session.js';
import { hasContent, patternSteps, STEPS_PER_BAR } from '../project.js';
import { trackLook } from '../tracks.js';
import { usesPlugin } from '../vst/model.js';
import { pluginState } from '../vst/playback.js';
import { button, closeMenu, el, iconButton, menu, redraw, segmented, select, textField } from './controls.js';
import { icon, trackArt } from './icons.js';
import { minimap } from './minimap.js';
import { notesPath, svgPath } from './timeline.js';
import { wavePath } from './wave.js';

const bars = (n) => `${n} ${n === 1 ? 'compás' : 'compases'}`;

export function scenesPanel(app) {
  let root = null;
  let at = { row: 0, col: 0 }; // cell that the keyboard is on
  app.stageListening = () => app.stage.onChange(() => { if (root?.isConnected && root.dataset.tab === 'scenes') render(root); });

  const nameOf = (cell) => {
    const p = app.project;
    if (!cell) return '';
    if (cell.keep) return 'Sigue';
    if (cell.takes) return p.pool.find((x) => x.id === cell.active)?.name ?? 'Audio';
    return p.patterns[cell.pattern]?.label || `Patrón ${cell.pattern}`;
  };

  function art(track, cell) {
    const p = app.project;
    if (cell.takes) return app.buffers.get(cell.active) ? svgPath(wavePath(p, { ...cell, track, start: 0 }, app.buffers), cell.length, 24, 'pad-art') : null;
    if (track === 'master') return null;
    const length = patternSteps(p.patterns[cell.pattern]);
    return svgPath(notesPath(p, { ...cell, track, length }), length, 24, 'pad-art');
  }

  function put(scene, track, cell) {
    app.stage.edit('Cambiar celda', scene.id, (s) => { if (cell) s.cells[track] = cell; else delete s.cells[track]; });
  }

  function cellMenu(anchor, scene, track) {
    const p = app.project;
    const t = p.tracks.find((x) => x.id === track);
    const now = scene.cells[track];
    const patterns = Object.entries(p.patterns).filter(([, x]) => (t ? hasContent(x, track) : x.automation.some((l) => l.target.startsWith('master.'))));
    const audio = t?.type === 'audio' ? app.stage.audioOf(track) : [];
    menu(anchor, [
      { title: `${t?.name ?? 'Máster'} en «${scene.name}»` },
      ...audio.map((x) => ({ text: x.name, icon: 'wave', checked: now?.active === x.cell.active, run: () => put(scene, track, x.cell) })),
      ...(t?.type === 'audio' ? [] : patterns.map(([id, x]) => ({ text: x.label ? `${id}: ${x.label}` : `Patrón ${id}`, icon: 'grid', checked: now?.pattern === id, run: () => put(scene, track, { pattern: id, offset: 0 }) }))),
      !audio.length && !patterns.length && { text: t?.type === 'audio' ? 'Esta pista no tiene audio en la canción' : 'Esta pista no tiene notas en ningún patrón', icon: 'warn', disabled: true, run() {} },
      '-',
      { text: 'Seguir con lo que suene', icon: 'loop', checked: Boolean(now?.keep), run: () => put(scene, track, { keep: true }) },
      { text: 'Vacía: la pista calla', icon: 'stop', checked: !now, run: () => put(scene, track, null) },
      now?.pattern && t && '-',
      now?.pattern && t && { text: 'Editar este patrón', icon: 'pencil', run: () => { app.live((q) => { q.currentPattern = now.pattern; }); app.selectTrack(track); app.setUi({ dockTab: t.type === 'drum' ? 'channels' : 'roll' }); } },
    ]);
  }

  function sceneMenu(anchor, scene) {
    const list = app.project.session.scenes;
    const i = list.indexOf(scene);
    const move = (d) => app.stage.edit('Mover escena', scene.id, (s, k, all) => { all.splice(k, 1); all.splice(k + d, 0, s); });
    menu(anchor, [
      textField({ label: 'Nombre de la escena', value: scene.name, maxLength: 24, onChange: (v) => { closeMenu(); app.stage.edit('Nombrar escena', scene.id, (s) => { s.name = v.trim() || s.name; }); } }),
      select({ label: 'Dura', options: [1, 2, 4, 8, 12, 16, 24, 32].concat([scene.bars]).filter((n, k, all) => all.indexOf(n) === k).sort((a, b) => a - b).map((n) => [n, bars(n)]), value: scene.bars, onChange: (v) => app.stage.edit('Duración de la escena', scene.id, (s) => { s.bars = Number(v); }) }),
      select({ label: 'Y después', options: AFTER, value: scene.after, onChange: (v) => app.stage.edit('Qué viene después', scene.id, (s) => { s.after = v; }) }),
      '-',
      { text: 'Duplicar', icon: 'copy', run: () => app.stage.edit('Duplicar escena', scene.id, (s, k, all) => { all.splice(k + 1, 0, { ...structuredClone(s), id: `e${Date.now().toString(36)}`, name: `${s.name.slice(0, 18)} bis` }); }) },
      { text: 'Mover a la izquierda', icon: 'left', disabled: i === 0, run: () => move(-1) },
      { text: 'Mover a la derecha', icon: 'right', disabled: i === list.length - 1, run: () => move(1) },
      { text: 'Borrar escena', icon: 'trash', danger: true, run: () => app.stage.edit('Borrar escena', scene.id, (s, k, all) => { all.splice(k, 1); }) },
    ], { className: 'menu-form' });
  }

  function pad(scene, track, look, row, col) {
    const p = app.project;
    const cell = scene.cells[track];
    const works = cell?.keep || cellWorks(p, cell);
    const live = app.stage.performing;
    const playing = works && live?.live.get(track)?.cell === cell;
    const wait = live?.queued.get(track);
    const queued = Boolean(wait) && (works && !cell.keep ? wait.cell === cell : false);
    const leaving = playing && Boolean(wait) && wait.cell !== cell;
    const state = queued ? 'queued' : leaving ? 'leaving' : playing ? 'playing' : works ? (cell.keep ? 'keep' : 'ready') : 'empty';
    const words = { queued: 'espera su turno', leaving: 'se va', playing: 'sonando', keep: 'sigue lo que suene', ready: 'lista', empty: 'vacía' }[state];
    const b = button('', (e) => {
      at = { row, col };
      if (!works && !live) return cellMenu(e.currentTarget, scene, track);
      app.stage.press(track, works && !cell.keep ? cell : null);
    }, { className: `pad ${state}`, key: `pad:${scene.id}:${track}`, label: `${look.name}, ${scene.name}: ${nameOf(cell) || 'nada'}, ${words}`, title: works && !cell.keep ? 'Pulsa para lanzarla o callarla. Clic derecho: elegir qué suena' : 'Pulsa para elegir qué suena' });
    b.style.setProperty('--c', look.color);
    b.tabIndex = row === at.row && col === at.col ? 0 : -1;
    Object.assign(b.dataset, { row, col });
    if (playing) b.dataset.live = track;
    if (queued || leaving) b.dataset.wait = track;
    if (works) b.append(...[!cell.keep && art(track, cell), el('span', 'pad-name', cell.keep && icon('loop', 13), nameOf(cell)), el('i', 'pad-run')].filter(Boolean));
    else b.append(el('i', 'pad-dot'));
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); at = { row, col }; cellMenu(e.clientX ? { x: e.clientX, y: e.clientY } : b, scene, track); });
    return b;
  }

  function head(scene, col) {
    const live = app.stage.performing;
    const state = live?.next?.id === scene.id ? 'queued' : live?.scene?.id === scene.id ? 'playing' : 'ready';
    const go = button('', () => { at = { row: -1, col }; app.stage.launchScene(scene.id); }, { className: `scene-go ${state}`, key: `scene:${scene.id}`, label: `Lanzar «${scene.name}»${state === 'playing' ? ', sonando' : state === 'queued' ? ', espera su turno' : ''}`, title: col < 9 ? `Lanzar la escena (tecla ${col + 1} aquí dentro)` : 'Lanzar la escena' });
    go.append(el('span', 'scene-lamp', icon('play', 14)), el('span', 'scene-text', el('strong', '', scene.name), el('small', '', `${scene.bars} c.`, scene.after === 'stay' ? null : icon({ next: 'right', any: 'spark', first: 'start', stop: 'stop' }[scene.after], 11))), el('i', 'scene-run'));
    go.tabIndex = at.row === -1 && col === at.col ? 0 : -1;
    Object.assign(go.dataset, { row: -1, col });
    if (state === 'playing') go.dataset.scene = scene.id;
    go.addEventListener('contextmenu', (e) => { e.preventDefault(); sceneMenu(e.clientX ? { x: e.clientX, y: e.clientY } : go, scene); });
    return el('div', 'scene-head', go, iconButton('gear', `Opciones de «${scene.name}»`, (e) => sceneMenu(e.currentTarget, scene), { key: `scene-more:${scene.id}`, className: 'btn icon-btn scene-more' }));
  }

  function takeCard() {
    const { take, on } = app.stage;
    if (!take || app.stage.performing) return null;
    const p = app.project;
    const n = take.length / STEPS_PER_BAR;
    return el('div', 'take-card glass',
      minimap({ ...p, clips: take.clips, sections: take.sections }, { width: 230, height: 58, className: 'minimap' }),
      el('div', 'take-text', el('strong', '', `Tu interpretación: ${bars(n)}`), el('small', '', take.sections.map((s) => s.label).join(' · '))),
      el('div', 'take-actions',
        button(on ? 'Parar' : 'Oírla', () => (on ? app.stop() : app.stage.listen()), { className: 'btn small', icon: on ? 'stop' : 'play', key: 'take-listen' }),
        button('Añadir al final del arreglo', () => app.stage.keep(), { className: 'btn small accent', icon: 'plus', key: 'take-add' }),
        button('Que sea el arreglo', () => app.stage.keep({ replace: true }), { className: 'btn small', icon: 'route', key: 'take-replace', title: 'Guarda antes una versión del arreglo actual' }),
        iconButton('trash', 'Descartar la interpretación', () => app.stage.discard(), { key: 'take-drop' })));
  }

  function welcome() {
    const lights = el('div', 'scenes-lights', ...Array.from({ length: 28 }, (_, i) => { const n = el('i'); n.style.setProperty('--i', (i * 5) % 28); n.style.setProperty('--h', `${(i % 7) * 34 + 170}`); return n; }));
    lights.setAttribute('aria-hidden', 'true');
    return el('div', 'scenes-welcome', lights, el('div', 'scenes-hello',
      el('h3', '', 'Toca tu canción por partes'),
      el('p', '', 'Cada columna es una escena: un verso, un coro, un momento. Púlsalas en el orden que quieras y todo entra a tiempo. Lo que toques queda apuntado y puede convertirse en el arreglo.'),
      el('div', 'row-wrap', button('Montar escenas con mi canción', () => app.stage.build(), { className: 'btn accent', icon: 'spark', key: 'scenes-build' }), button('Empezar en blanco', () => app.stage.add(), { className: 'btn', icon: 'plus', key: 'scenes-blank' }))));
  }

  function render(node) {
    root = node;
    if (app.stageListening) { app.stageListening(); app.stageListening = null; }
    const p = app.project;
    const list = p.session?.scenes ?? [];
    if (!list.length) return redraw(node, el('div', 'scenes', takeCard(), welcome()));
    const live = app.stage.performing;
    const rows = p.tracks.filter((t) => !t.folder).map((t) => ({ id: t.id, name: t.name, look: trackLook(t), plugin: usesPlugin(t) && pluginState(t.id) }));
    app.stage.prepare();
    if (list.some((s) => s.cells.master)) rows.push({ id: 'master', name: 'Máster', look: { icon: null, color: '#a8c4d9' } });
    at = { row: Math.min(at.row, rows.length - 1), col: Math.min(at.col, list.length - 1) };
    const grid = el('div', 'scene-grid');
    grid.dataset.scroll = 'scenes';
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Escenas. Flechas para moverte, Intro para lanzar, del 1 al 9 para lanzar una escena entera');
    grid.style.setProperty('--cols', list.length);
    grid.append(el('div', 'scene-corner', button(live ? 'Parar' : 'Tocar', () => (live ? app.stop() : app.stage.launchScene(list[Math.max(0, at.col)].id)), { className: `btn small ${live ? '' : 'accent'}`, icon: live ? 'stop' : 'play', key: 'scenes-play', title: live ? 'Para y guarda lo que has tocado' : 'Empieza con la escena elegida' })),
      ...list.map(head));
    rows.forEach((r, row) => {
      const name = el('div', 'scene-track', r.look.icon ? el('span', 'track-icon', trackArt(r.look.icon, 22)) : icon('faders', 16), el('span', 'scene-track-name', r.name));
      name.style.setProperty('--c', r.look.color);
      // Working or missing, in the words of its plugin. Ready plugins need no mark.
      if (r.plugin) { name.append(icon(r.plugin.kind === 'working' ? 'gear' : 'warn', 13)); name.title = r.plugin.text; name.classList.add('late'); }
      if (live?.live.has(r.id)) name.classList.add('on');
      grid.append(name, ...list.map((s, col) => pad(s, r.id, { ...r.look, name: r.name }, row, col)));
    });
    grid.addEventListener('keydown', keys);
    const flow = list.every((s) => s.after === 'next');
    const say = el('span', 'scenes-say');
    say.setAttribute('role', 'status');
    say.textContent = live ? saying(live) : app.stage.listening ? 'Suena tu interpretación.' : 'Pulsa una escena o una celda para empezar.';
    redraw(node, el('div', 'scenes', takeCard(),
      el('div', 'scenes-bar',
        el('span', 'scenes-label', 'Entra'), segmented(QUANTS, p.session.quant, (v) => app.stage.setQuant(v), 'Cuándo entra lo que lanzas'),
        button('Avance solo', () => app.commit('Avance de las escenas', (q) => { for (const s of q.session.scenes) s.after = flow ? 'stay' : 'next'; }), { className: 'btn small', icon: 'right', pressed: flow, key: 'scenes-flow', title: 'Al acabar sus compases, cada escena pasa a la siguiente' }),
        live && button('Guardar lo que suena', () => app.stage.capture(), { className: 'btn small', icon: 'plus', key: 'scenes-capture', title: 'Hace una escena con lo que está sonando ahora' }),
        live && button('Callar todo', () => app.stage.silence(), { className: 'btn small', icon: 'stop', key: 'scenes-hush' }),
        button('Escena', () => app.stage.add(), { className: 'btn small', icon: 'plus', key: 'scenes-add' }),
        !live && button('Montar con mi canción', () => app.stage.build(), { className: 'btn small', icon: 'spark', key: 'scenes-build', title: 'Añade una escena por cada parte distinta del arreglo' }),
        say),
      grid));
    lit = null;
  }

  const saying = (live) => {
    const all = app.project.session?.scenes ?? [];
    const name = (x) => all.find((s) => s.id === x?.id)?.name;
    return live.next ? `Suena ${name(live.scene) ? `«${name(live.scene)}»` : 'tu mezcla'}. Después entra «${name(live.next)}».` : name(live.scene) ? `Suena «${name(live.scene)}». Se apunta todo lo que tocas.` : 'Se apunta todo lo que tocas.';
  };

  function keys(e) {
    const grid = e.currentTarget;
    if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) {
      const s = app.project.session.scenes[Number(e.key) - 1];
      if (!s) return;
      e.preventDefault();
      e.stopPropagation();
      return app.stage.launchScene(s.id);
    }
    const from = e.target.closest('[data-row]');
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (!from || !d) return;
    e.preventDefault();
    e.stopPropagation();
    const to = grid.querySelector(`[data-row="${Number(from.dataset.row) + d[0]}"][data-col="${Number(from.dataset.col) + d[1]}"]`);
    if (!to) return;
    from.tabIndex = -1;
    to.tabIndex = 0;
    at = { row: Number(to.dataset.row), col: Number(to.dataset.col) };
    to.focus();
    to.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /** What moves every frame: how far each loop is and how long the others wait. */
  let lit = null;
  let seen = '';
  function setPlayhead(step) {
    const live = app.stage.performing;
    if (!root?.isConnected || !live || step === null) return;
    const now = `${[...live.live].map(([t, x]) => t + x.clip.start)}|${[...live.queued.keys()]}|${live.next?.id}`;
    if (now !== seen) { seen = now; return render(root); }
    lit ??= { pads: [...root.querySelectorAll('[data-live]')], wait: [...root.querySelectorAll('[data-wait]')], scene: root.querySelector('[data-scene]') };
    const p = app.project;
    for (const n of lit.pads) {
      const x = live.live.get(n.dataset.live);
      if (!x) continue;
      const total = x.cell.takes ? x.cell.length : patternSteps(p.patterns[x.cell.pattern] ?? { bars: 1 });
      n.style.setProperty('--p', Math.max(0, ((step - x.clip.start) % total) / total).toFixed(3));
    }
    if (lit.scene && live.scene) {
      const s = p.session?.scenes.find((x) => x.id === live.scene.id);
      const total = (s?.bars ?? 4) * STEPS_PER_BAR;
      lit.scene.style.setProperty('--p', Math.max(0, ((step - live.scene.at) % total) / total).toFixed(3));
    }
  }

  return { render, setPlayhead };
}
