// Chord lane of the arrangement: place, move, stretch and edit chords, suggest progressions, and the
// two bridges to the tracks (follow the chords, write the chords).
import { bassClass, changeChord, chordAt, chordClasses, chordEnd, chordLabel, degreeChord, keyChords, layProgression, nearestTone, placeChord, progressionsFor, QUALITIES, voiceChord } from '../chords.js';
import { followChords, listeningTrack, roleOf, ROLES, styleFor, writeChords } from '../follow.js';
import { songSteps, STEPS_PER_BAR, trackOf } from '../project.js';
import { KEY_LETTERS, keyLabel, MODES } from '../theory.js';
import { clamp } from '../util.js';
import { button, checkbox, closeMenu, dialog, el, iconButton, menu, select } from './controls.js';
import { icon } from './icons.js';

const WHY = {
  chords: 'No hay acordes donde suena esa pista. Pon alguno en el carril de acordes.',
  notes: 'Esa pista no tiene notas en el arreglo. Usa «Escribir los acordes» para empezar.',
  patterns: 'Hacen falta más patrones de los 26 que hay. Quita alguno que no suene y vuelve a probar.',
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const instruments = (p) => p.tracks.filter((t) => t.type === 'synth' && t.kind !== 'voice');

/** Let a chord be heard on an instrument of the song. */
export function hearChord(app, chord, seconds = 0.9) {
  const t = listeningTrack(app.project, app.sel.track);
  if (!t) return app.status('Añade un instrumento para oír los acordes.', 'warn');
  const notes = new Set([nearestTone(43, [bassClass(chord)]), ...voiceChord(chord, { voices: Math.max(3, QUALITIES[chord.quality].steps.length), center: 60 })]);
  for (const pitch of notes) app.audition(t.id, pitch, 0.55, seconds);
  app.animate();
}

/** «Seguir los acordes» for one track. */
export function followTrack(app, id) {
  const { name } = trackOf(app.project, id);
  const result = followChords(app.project, id);
  if (result.error) return app.status(WHY[result.error], 'warn');
  if (!result.moved) return app.status(`«${name}» ya encaja con los acordes.`, 'good');
  app.commit(`Seguir los acordes: ${name}`, (p) => result.apply(p));
  app.status(`«${name}» sigue los acordes como ${ROLES[result.role]}: ${plural(result.moved, 'nota ajustada', 'notas ajustadas')}${result.added ? ` y ${plural(result.added, 'patrón nuevo', 'patrones nuevos')}` : ''}. Ctrl + Z lo deshace.`, 'good');
}

/** «Escribir los acordes»: choose the track and how it plays them. */
export function writeMenu(app, anchor, id = null) {
  const list = instruments(app.project);
  if (!list.length) return app.status('Añade un instrumento para escribir los acordes.', 'warn');
  let track = list.find((t) => t.id === id) ?? listeningTrack(app.project, app.sel.track);
  let style = styleFor(track);
  const form = el('div', 'lane-form');
  const fill = () => form.replaceChildren(
    select({ label: 'Pista', key: 'write-track', options: list.map((t) => [t.id, t.name]), value: track.id, onChange: (v) => { track = list.find((t) => t.id === v); style = styleFor(track); fill(); } }),
    select({ label: 'Cómo los toca', key: 'write-style', options: [['chords', 'Acordes largos'], ['bass', 'Solo el bajo'], ['arp', 'Arpegio de corcheas']], value: style, onChange: (v) => { style = v; } }),
    el('p', 'hint', app.project.chords.length ? 'Donde hay acordes, sustituye los clips de esa pista.' : 'Todavía no hay acordes que escribir.'),
    button('Escribir los acordes', () => {
      closeMenu();
      const result = writeChords(app.project, track.id, style);
      if (result.error) return app.status(result.error === 'chords' ? 'Todavía no hay acordes. Pon alguno en el carril.' : WHY[result.error], 'warn');
      app.commit(`Escribir los acordes en ${track.name}`, (p) => result.apply(p));
      app.selectTrack(track.id);
      app.status(`Acordes escritos en «${track.name}»: ${plural(result.clips, 'clip', 'clips')}${result.replaced ? `, en lugar de ${plural(result.replaced, 'que había', 'que había')}` : ''}. Ctrl + Z lo deshace.`, 'good');
    }, { className: 'btn accent', key: 'write-go', disabled: !app.project.chords.length }));
  fill();
  menu(anchor, [{ title: 'Escribir los acordes' }, form], { className: 'menu-form' });
}

/** Progressions of the song's key, with a place to put them. */
export function suggestDialog(app) {
  const { key, mode } = app.project;
  const list = progressionsFor(key, mode);
  const total = songSteps(app.project);
  const from = Math.floor(app.playhead / STEPS_PER_BAR) * STEPS_PER_BAR;
  const { loop, sections } = app.project;
  const places = [
    ...(total ? [['song', 'Toda la canción', 0, Math.ceil(total / STEPS_PER_BAR) * STEPS_PER_BAR]] : []),
    ['cursor', `Desde el cursor (compás ${from / STEPS_PER_BAR + 1}), 8 compases`, from, 128],
    ...(loop.on ? [['loop', 'El bucle marcado', loop.start, loop.end - loop.start]] : []),
    ...sections.map((s) => [s.id, `${s.label} (compás ${Math.floor(s.start / STEPS_PER_BAR) + 1})`, s.start, s.length]),
  ];
  let pick = 0;
  let where = places.some((x) => x[0] === app.sel.section) ? app.sel.section : places[0][0];
  let each = 16;
  let keep = false;
  const timers = [];
  const hush = () => { while (timers.length) clearTimeout(timers.pop()); };
  const listen = (chords) => {
    hush();
    chords.forEach((c, i) => timers.push(setTimeout(() => hearChord(app, c, 0.6), i * 700)));
  };
  const d = dialog(`Sugerir acordes en ${keyLabel(key)}, ${MODES[mode].name.toLowerCase()}`, [], { className: 'chord-dialog', onClose: hush });
  const fill = () => {
    const focus = d.node.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    d.fill([
      el('p', 'muted', 'Elige una y escúchala. Se oye con un instrumento de tu canción.'),
      el('div', 'chord-options', ...list.map((x, i) => {
        const b = button('', () => { pick = i; listen(x.chords); fill(); }, { className: 'chord-option', pressed: i === pick, key: `prog:${i}`, label: `${x.name}: ${x.chords.map(chordLabel).join(', ')}` });
        b.append(el('b', '', x.name), el('span', 'chord-row-names', ...x.chords.map((c) => el('span', 'chord-chip', chordLabel(c)))));
        return b;
      })),
      el('div', 'row-wrap',
        select({ label: 'Dónde', key: 'prog-where', options: places.map(([id, text]) => [id, text]), value: where, onChange: (v) => { where = v; } }),
        select({ label: 'Cada acorde dura', key: 'prog-each', options: [[8, 'Medio compás'], [16, 'Un compás'], [32, 'Dos compases'], [64, 'Cuatro compases']], value: each, onChange: (v) => { each = Number(v); } }),
        app.project.chords.length > 0 && checkbox({ label: 'Conservar los acordes que ya hay', key: 'prog-keep', checked: keep, onChange: (v) => { keep = v; } })),
      el('div', 'dialog-actions',
        button('Escuchar', () => listen(list[pick].chords), { icon: 'play', key: 'prog-hear' }),
        button('Poner en el carril', () => {
          const [, text, start, length] = places.find((x) => x[0] === where);
          app.commit('Sugerir acordes', (p) => layProgression(p, list[pick].chords, { start, length, each, keep }));
          app.setUi({ chordLane: true });
          d.close();
          app.status(`«${list[pick].name}» puesta: ${text.toLowerCase()}. Ahora haz que una pista siga los acordes desde su menú.`, 'good');
        }, { className: 'btn accent', key: 'prog-go' })),
    ]);
    if (focus) d.node.querySelector(`[data-key="${focus}"]`)?.focus();
  };
  fill();
}

export function chordLane(app, tl) {
  const at = (p, id) => p.chords.find((c) => c.id === id);
  let picked = null;

  /** A new chord goes to the bar under the pointer and stops where the next one starts. */
  function add(step) {
    const p = app.project;
    const start = Math.max(0, tl.snap(step, Math.floor));
    if (chordAt(p.chords, start)) return edit(chordAt(p.chords, start).id);
    const next = p.chords.find((c) => c.start > start);
    const previous = p.chords.findLast((c) => c.start < start);
    // After a chord, offer a different one: the first of the key or the fourth.
    const first = degreeChord(p.key, p.mode, 0);
    const chord = previous && previous.root === first.root ? degreeChord(p.key, p.mode, 3) : first;
    picked = app.commit('Poner un acorde', (q) => placeChord(q, { ...chord, start, length: Math.min(STEPS_PER_BAR, (next?.start ?? Infinity) - start) })).id;
    hearChord(app, chord);
    openSoon(picked);
  }
  /** The lane is drawn on the next frame: open the menu next to the new block. */
  const openSoon = (id) => requestAnimationFrame(() => requestAnimationFrame(() => edit(id)));
  const nodeOf = (id) => document.querySelector(`[data-key="chord:${id}"]`);

  function remove(id) {
    app.commit('Borrar un acorde', (p) => { p.chords = p.chords.filter((c) => c.id !== id); });
  }

  function edit(id, anchor = nodeOf(id)) {
    if (!at(app.project, id) || !anchor) return;
    picked = id;
    const form = el('div', 'lane-form');
    const change = (fn) => {
      app.commit('Cambiar un acorde', (p) => fn(at(p, id)));
      hearChord(app, at(app.project, id));
      fill();
    };
    const fill = () => {
      const { key, mode } = app.project;
      const c = at(app.project, id);
      const focus = form.contains(document.activeElement) ? document.activeElement.dataset.key : null;
      const tones = chordClasses({ ...c, bass: null });
      const note = (n) => keyLabel(n);
      form.replaceChildren(
        el('div', 'chord-chips', ...keyChords(key, mode).map((k, i) => button(chordLabel(k), () => change((x) => changeChord(x, { root: k.root, quality: k.quality })), { className: 'chip', pressed: k.root === c.root && k.quality === c.quality, key: `deg:${i}`, title: `Grado ${i + 1} de la tonalidad` }))),
        el('div', 'chord-fields',
          select({ label: 'Fundamental', key: 'chord-root', options: KEY_LETTERS.map((_, i) => [i, note(i)]), value: c.root, onChange: (v) => change((x) => changeChord(x, { root: Number(v) })) }),
          select({ label: 'Tipo', key: 'chord-quality', options: Object.entries(QUALITIES).map(([q, x]) => [q, x.suffix ? `${x.name} (${x.suffix})` : x.name]), value: c.quality, onChange: (v) => change((x) => changeChord(x, { quality: v })) }),
          select({ label: 'Nota del bajo', key: 'chord-bass', value: bassClass(c), options: [
            ...tones.map((n, i) => [n, i ? `${i}.ª inversión: ${note(n)}` : `Fundamental: ${note(n)}`]),
            { group: 'Otra nota', options: KEY_LETTERS.map((_, i) => [i, note(i)]).filter(([i]) => !tones.includes(i)) },
          ], onChange: (v) => change((x) => { x.bass = Number(v) === x.root ? null : Number(v); }) })),
        el('div', 'row-wrap',
          button('Escuchar', () => hearChord(app, at(app.project, id)), { className: 'btn small', icon: 'play', key: 'chord-hear' }),
          button('Borrar', () => { closeMenu(false); remove(id); }, { className: 'btn small danger', icon: 'trash', key: 'chord-del' })));
      if (focus) form.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
    };
    fill();
    menu(anchor, [{ title: `Acorde del compás ${Math.floor(at(app.project, id).start / STEPS_PER_BAR) + 1}` }, form], { className: 'menu-form chord-menu' });
  }

  function down(e, node, c) {
    if (e.button !== 0) return;
    e.stopPropagation();
    closeMenu(false);
    picked = c.id;
    for (const n of node.parentElement.children) n.classList?.toggle('selected', n === node);
    const edge = e.target.dataset.edge;
    const grab = tl.stepAt(e);
    let to = { start: c.start, length: c.length };
    if (!edge) hearChord(app, c);
    tl.track(node, e, (m) => {
      const d = tl.snap(tl.stepAt(m) - grab);
      if (edge === 'l') { const start = clamp(c.start + d, 0, chordEnd(c) - 1); to = { start, length: chordEnd(c) - start }; }
      else if (edge === 'r') to = { start: c.start, length: Math.max(1, c.length + d) };
      else to = { start: Math.max(0, c.start + d), length: c.length };
      node.style.left = `${tl.px(to.start)}px`;
      node.style.width = `${tl.px(to.length)}px`;
    }, (_, moved) => {
      if (moved && (to.start !== c.start || to.length !== c.length)) app.commit(edge ? 'Cambiar la duración de un acorde' : 'Mover un acorde', (p) => placeChord(p, { ...at(p, c.id), ...to }));
      else app.refresh();
    });
  }

  function keys(e, c) {
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const by = tl.snapSize();
    if (e.key === 'Enter' || e.key === 'ContextMenu') edit(c.id, e.currentTarget);
    else if (e.key === ' ') hearChord(app, c);
    else if (['Delete', 'Backspace'].includes(e.key)) remove(c.id);
    else if (dir && e.shiftKey) app.commit('Cambiar la duración de un acorde', (p) => placeChord(p, { ...at(p, c.id), length: Math.max(1, c.length + dir * by) }));
    else if (dir) app.commit('Mover un acorde', (p) => placeChord(p, { ...at(p, c.id), start: Math.max(0, c.start + dir * by) }));
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  function block(p, c, own) {
    const outside = chordClasses(c).some((n) => !own.has(n));
    const node = el('div', `chord${picked === c.id ? ' selected' : ''}${outside ? ' outside' : ''}`, el('span', '', chordLabel(c)));
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
    node.dataset.key = `chord:${c.id}`;
    node.style.cssText = `left:${tl.px(c.start)}px;width:${tl.px(c.length)}px`;
    node.setAttribute('aria-label', `Acorde ${chordLabel(c)}, compás ${Math.floor(c.start / STEPS_PER_BAR) + 1}, dura ${plural(+(c.length / 4).toFixed(2), 'tiempo', 'tiempos')}${outside ? ', con notas fuera de la tonalidad' : ''}`);
    node.title = `${chordLabel(c)}${outside ? ' · tiene notas fuera de la tonalidad' : ''}. Clic: oírlo. Doble clic: cambiarlo.`;
    for (const side of ['l', 'r']) {
      const h = el('i', `clip-edge ${side}`);
      h.dataset.edge = side;
      node.append(h);
    }
    node.addEventListener('pointerdown', (e) => down(e, node, c));
    // The first click redraws the lane: open next to the block that is there now.
    node.addEventListener('dblclick', (e) => { e.stopPropagation(); edit(c.id); });
    node.addEventListener('contextmenu', (e) => { e.preventDefault(); if (app.ui.tool === 'paint') remove(c.id); else edit(c.id, node); });
    node.addEventListener('keydown', (e) => keys(e, c));
    return node;
  }

  function laneMenu(anchor) {
    const p = app.project;
    const withNotes = instruments(p).filter((t) => p.clips.some((c) => c.track === t.id && p.patterns[c.pattern]?.notes[t.id]?.length));
    menu(anchor, [
      { text: 'Sugerir una progresión', icon: 'spark', run: () => suggestDialog(app) },
      { text: 'Escribir los acordes en una pista', icon: 'pencil', disabled: !p.chords.length, run: () => writeMenu(app, anchor) },
      p.chords.length > 0 && withNotes.length > 0 && { title: 'Seguir los acordes' },
      ...(p.chords.length ? withNotes : []).slice(0, 12).map((t) => ({ text: `${t.name}, como ${ROLES[roleOf(t)]}`, art: t.icon ?? t.kind, run: () => followTrack(app, t.id) })),
      '-',
      { text: 'Quitar todos los acordes', icon: 'trash', danger: true, disabled: !p.chords.length, run: () => app.commit('Quitar los acordes', (q) => { q.chords = []; }) },
    ]);
  }

  function render(p, width) {
    const own = new Set(keyChords(p.key, p.mode).flatMap(chordClasses));
    const lane = el('div', 'chord-lane', ...p.chords.map((c) => block(p, c, own)));
    lane.style.width = `${width}px`;
    if (!p.chords.length) {
      const tip = el('span', 'chord-empty', 'Doble clic para poner un acorde');
      lane.append(tip);
    }
    const here = (e) => e.target === lane || e.target.classList.contains('chord-empty');
    lane.addEventListener('dblclick', (e) => { if (here(e) && app.ui.tool !== 'paint') add(tl.stepAt(e)); });
    lane.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !here(e)) return;
      picked = null;
      if (app.ui.tool === 'paint') add(tl.stepAt(e));
    });
    const head = el('div', 'track-head lane-head',
      el('span', 'track-icon', icon('keys', 18)), el('span', 'track-name', 'Acordes'),
      el('div', 'track-buttons',
        iconButton('plus', 'Poner un acorde en el cursor', () => add(app.playhead), { className: 'ms', key: 'chord-add' }),
        iconButton('spark', 'Sugerir una progresión', () => suggestDialog(app), { className: 'ms', key: 'chord-suggest' }),
        iconButton('dots', 'Más opciones de los acordes', (e) => laneMenu(e.currentTarget), { className: 'ms', key: 'chord-more' })));
    return el('div', 'tl-row chord-row', head, lane);
  }
  return { render };
}
