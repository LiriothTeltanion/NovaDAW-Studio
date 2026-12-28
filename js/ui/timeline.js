// Arrangement: track headers, section ruler with the energy skyline, clips, loop and playhead.
import { isSoundFile } from '../audio/decode.js';
import { applySound } from '../soundlab.js';
import { trackWith } from './explorer.js';
import { sampleById, useSample } from './samples.js';
import * as arrange from '../arrange.js';
import { audible, groupById, membersOf } from '../groups.js';
import { mixEditor } from './mix-editor.js';
import { isFrozen, isQuick } from '../frozen.js';
import { piecesOf } from '../takes.js';
import { addPattern } from '../arrange.js';
import { hasContent, patternSteps, SECTION_LABELS, songSteps, STEPS_PER_BAR, trackOf } from '../project.js';
import { copyDetail } from '../stepdetail.js';
import { KIND_IDS, KINDS, trackLook } from '../tracks.js';
import { clamp, clock, uid } from '../util.js';
import { button, closeMenu, el, iconButton, menu, redraw, segmented, select, textField } from './controls.js';
import { bounceDialog, freezeTrack, restoreNotes } from './bounce.js';
import { tunerDialog } from './tuner.js';
import { humDialog } from './hum.js';
import { icon, trackArt } from './icons.js';
import { isMidiFile, midiDialog } from './midi-import.js';
import { chordLane, followTrack, writeMenu } from './chordlane.js';
import { curveLanes } from './curvelane.js';
import { addTrack, duplicateTrack, moveTrack, removeTrack } from './tools.js';
import { wavePath } from './wave.js';

const SNAPS = [['bar', 'Compás', 16], ['beat', 'Negra', 4], ['step', 'Semicorchea', 1]];
const NS = 'http://www.w3.org/2000/svg';
const HEAD = 208;

export function svgPath(d, w, h, className) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add(className);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', d);
  svg.append(path);
  return svg;
}

/** Notes or hits of a clip as one path in a length×24 box. */
export function notesPath(p, c) {
  const pattern = p.patterns[c.pattern];
  const total = patternSteps(pattern);
  const notes = pattern.notes[c.track];
  const steps = pattern.drums[c.track];
  let d = '';
  const rect = (x, w, y, h) => {
    const a = Math.max(0, x);
    const b = Math.min(c.length, x + w);
    if (b > a) d += `M${a.toFixed(2)} ${y.toFixed(1)}h${(b - a).toFixed(2)}v${h.toFixed(1)}h${(a - b).toFixed(2)}z`;
  };
  const pitches = notes?.map((n) => n.pitch) ?? [];
  const low = Math.min(...pitches);
  const span = Math.max(7, Math.max(...pitches) - low);
  for (let o = -c.offset; o < c.length; o += total) {
    notes?.forEach((n) => { if (n.step < total) rect(o + n.step, Math.max(0.5, Math.min(n.length, total - n.step) - 0.15), 21 - ((n.pitch - low) / span) * 19, 2.4); });
    steps?.forEach((v, i) => { if (v > 0 && i < total) rect(o + i, 0.55, 23 - v * 19, v * 19); });
  }
  return d;
}

export function timeline(app, root) {
  let scroller = null;
  let head = null;
  let dragging = false;
  const px = (steps) => steps * app.ui.zoom;
  const snapSize = () => SNAPS.find(([id]) => id === app.ui.snap)[2];
  const stepAt = (e) => (e.clientX - scroller.getBoundingClientRect().left - HEAD + scroller.scrollLeft) / app.ui.zoom;
  const snap = (v, mode = Math.round) => mode(v / snapSize()) * snapSize();
  const lanes = { px, stepAt, snap, snapSize, track: (...a) => track(...a) };
  const chords = chordLane(app, lanes);
  const curves = curveLanes(app, lanes);
  const totalBars = () => Math.max(24, Math.ceil(songSteps(app.project) / STEPS_PER_BAR) + 12);

  // ---------- menus ----------

  function addTrackMenu(anchor = root.querySelector('[data-key="add-track"]')) {
    const types = [['synth', 'Instrumentos'], ['drum', 'Batería y percusión'], ['audio', 'Audio grabado o importado']];
    menu(anchor, types.flatMap(([type, title]) => [{ title }, ...KIND_IDS.filter((k) => KINDS[k].type === type).map((k) => ({ text: KINDS[k].name, art: KINDS[k].icon, run: () => addTrack(app, k) }))]), { className: 'menu-columns' });
  }

  /** An instrument dropped on a track changes its sound; anywhere else it brings its own track. */
  function dropSound([preset, name], t) {
    if (t?.type !== 'synth' || t.kind === 'voice') return trackWith(app, preset, name);
    app.commit('Cambiar sonido', (p) => applySound(trackOf(p, t.id), preset, app.ui));
    app.selectTrack(t.id);
    app.status(`${t.name} suena ahora con «${name}».`, 'good');
  }

  function trackMenu(anchor, t) {
    const i = app.project.tracks.indexOf(t);
    menu(anchor, [
      { title: t.name },
      t.type !== 'audio' && { text: 'Abrir su instrumento', icon: 'keys', hint: 'Intro', run: () => app.panels.windows.show(t.id) },
      { text: 'Mezcla, EQ y grupos', icon: 'faders', run: () => mixEditor(app, t.id) },
      { text: 'Editar sonido', icon: 'gear', run: () => { app.sel.track = t.id; app.setUi({ dockTab: 'sound', dockOpen: true }); } },
      ...(t.frozen && trackOf(app.project, t.frozen.to) ? [{ text: isQuick(t) ? 'Descongelar pista' : 'Volver a las notas', icon: isQuick(t) ? 'snow' : 'undo', run: () => restoreNotes(app, t.id) }] : [
        t.type !== 'audio' && { text: 'Congelar pista', icon: 'snow', run: () => freezeTrack(app, t.id) },
        { text: 'Pasar a audio', icon: 'wave', run: () => bounceDialog(app, t.id) },
      ]),
      { text: 'Duplicar pista', icon: 'copy', run: () => duplicateTrack(app, t.id) },
      { text: 'Subir', icon: 'up', hint: 'Alt + ↑', disabled: i === 0, run: () => moveTrack(app, t.id, i - 1) },
      { text: 'Bajar', icon: 'down', hint: 'Alt + ↓', disabled: i === app.project.tracks.length - 1, run: () => moveTrack(app, t.id, i + 1) },
      t.type === 'synth' && { text: 'Seguir los acordes', icon: 'keys', run: () => followTrack(app, t.id) },
      t.type === 'synth' && t.kind !== 'voice' && { text: 'Escribir los acordes aquí', icon: 'pencil', run: () => writeMenu(app, anchor, t.id) },
      { text: 'Movimiento', icon: 'route', run: () => { app.selectTrack(t.id); app.run.movement(); } },
      { text: 'Curvas de automatización', icon: 'curve', run: () => curves.addMenu(anchor, t.id) },
      { text: 'Seleccionar sus clips', icon: 'cursor', run: () => { app.sel.clips = new Set(app.project.clips.filter((c) => c.track === t.id).map((c) => c.id)); app.refresh(); } },
      '-',
      { text: 'Quitar pista', icon: 'trash', danger: true, run: () => removeTrack(app, t.id) },
    ]);
  }

  function openClip(c) {
    app.sel.track = c.track;
    if (c.takes) return app.setUi({ dockTab: 'record', dockOpen: true });
    app.live((p) => { p.currentPattern = c.pattern; });
    app.setUi({ dockTab: c.track === 'master' ? 'auto' : trackOf(app.project, c.track).type === 'drum' ? 'channels' : 'roll', dockOpen: true });
  }

  function clipMenu(at, c) {
    if (!app.sel.clips.has(c.id)) app.sel.clips = new Set([c.id]);
    const step = snap(at.step);
    const each = (fn) => (p) => p.clips.filter((x) => app.sel.clips.has(x.id)).forEach(fn);
    const others = Object.keys(app.project.patterns).filter((id) => id !== c.pattern && hasContent(app.project.patterns[id], c.track));
    menu(at, [
      { text: c.takes ? 'Ajustar la toma' : 'Editar el patrón', icon: 'pencil', hint: 'Intro', run: () => openClip(c) },
      c.takes && { text: 'Afinar y encajar la voz', icon: 'mic', run: () => tunerDialog(app, c.id) },
      c.takes && { text: 'Pasar a notas (tarareo → instrumento)', icon: 'pencil', run: () => humDialog(app, c.id) },
      { text: 'Duplicar', icon: 'copy', run: app.run.duplicate },
      { text: c.mute ? 'Activar' : 'Silenciar', icon: 'wave', run: () => app.commit(c.mute ? 'Activar clips' : 'Silenciar clips', each((x) => { x.mute = !c.mute; })) },
      { text: 'Cortar aquí', icon: 'scissors', disabled: step <= c.start || step >= arrange.clipEnd(c), run: () => app.commit('Cortar clip', (p) => arrange.splitClip(p, c.id, step)) },
      !c.takes && c.track !== 'master' && { text: 'Hacer único (no cambia los demás)', icon: 'spark', run: () => makeUnique(c) },
      others.length > 0 && { title: 'Usar otro patrón' },
      ...others.slice(0, 8).map((id) => ({ text: `${id} · ${app.project.patterns[id].label || 'sin nombre'}`, run: () => app.commit('Cambiar patrón del clip', (p) => { const x = arrange.clipById(p, c.id); x.pattern = id; x.offset = 0; }) })),
      '-',
      { text: app.sel.clips.size > 1 ? `Borrar ${app.sel.clips.size} clips` : 'Borrar', icon: 'trash', hint: 'Supr', danger: true, run: app.run.remove },
    ]);
  }

  function makeUnique(c) {
    const id = app.commit('Hacer único un clip', (p) => arrange.makeUnique(p, c.id));
    if (!id) return app.status('Ya usas los 26 patrones. Borra alguno que no suene.', 'warn');
    openClip(arrange.clipById(app.project, c.id));
    app.status(`Ese clip usa ahora el patrón ${id}: edítalo sin tocar los demás.`, 'good');
  }

  function sectionMenu(anchor, s) {
    const i = app.project.sections.indexOf(s);
    menu(anchor, [
      textField({ label: 'Nombre de la sección', value: s.label, maxLength: 24, onChange: (v) => { closeMenu(); app.commit('Nombrar sección', (p) => { p.sections.find((x) => x.id === s.id).label = v.trim() || 'Sección'; }); } }),
      { text: 'Repetir en bucle', icon: 'loop', run: () => app.commit('Bucle de sección', (p) => { p.loop = { on: true, start: s.start, end: s.start + s.length }; p.playMode = 'song'; }) },
      { text: 'Grabar aquí', icon: 'mic', run: () => app.panels.dock.record.section(s) },
      { text: 'Grabar en vueltas', icon: 'loop', run: () => app.panels.dock.record.section(s, { laps: true }) },
      { text: 'Duplicar', icon: 'copy', run: () => app.commit('Duplicar sección', (p) => arrange.duplicateSection(p, s.id)) },
      { text: 'Mover antes', icon: 'left', disabled: i === 0, run: () => app.commit('Mover sección', (p) => arrange.shiftSection(p, s.id, -1)) },
      { text: 'Mover después', icon: 'right', disabled: i === app.project.sections.length - 1, run: () => app.commit('Mover sección', (p) => arrange.shiftSection(p, s.id, 1)) },
      { text: 'Anotar algo', icon: 'note', run: () => editNote(anchor, null, s.start) },
      '-',
      { text: 'Quitar sección y su música', icon: 'trash', danger: true, run: () => app.commit('Quitar sección', (p) => arrange.removeSection(p, s.id)) },
    ], { className: 'menu-form' });
  }

  function addSectionMenu(anchor) {
    const p = app.project;
    const at = songSteps(p);
    menu(anchor, [
      { title: 'Añadir al final' },
      ...Object.entries(p.patterns).map(([id, x]) => ({ text: `${x.label || 'Sin nombre'} (patrón ${id}, ${x.bars} compases)`, icon: 'plus', run: () => app.commit('Añadir sección', (q) => arrange.insertSection(q, at, id)) })),
      { title: 'Sección nueva y vacía' },
      ...SECTION_LABELS.map((label) => ({ text: label, run: () => newSection(label, at) })),
    ], { className: 'menu-columns' });
  }

  function newSection(label, at) {
    const id = app.commit(`Añadir ${label.toLowerCase()}`, (p) => {
      const pid = addPattern(p, { label });
      if (pid) p.sections.push({ id: uid('s'), start: at, length: 64, label });
      return pid;
    });
    app.status(id ? `Patrón ${id} listo para «${label}». Píntalo en las pistas o usa «Colocar» en el panel de abajo.` : 'Ya usas los 26 patrones.', id ? 'good' : 'warn');
  }

  function editNote(anchor, note, step) {
    const area = el('textarea', 'text');
    area.rows = 3;
    area.maxLength = 300;
    area.dir = 'auto';
    area.value = note?.text ?? '';
    area.placeholder = 'Aquí entra la segunda voz…';
    area.setAttribute('aria-label', 'Nota');
    const keep = () => {
      const text = area.value.trim();
      closeMenu();
      if (!text) return;
      app.commit('Anotar', (p) => {
        const n = note && p.notes.find((x) => x.id === note.id);
        if (n) n.text = text;
        else p.notes.push({ id: uid('n'), step, text, done: false });
      });
    };
    menu(anchor, [
      { title: `Nota en el compás ${Math.floor((note?.step ?? step) / STEPS_PER_BAR) + 1}` },
      area,
      button('Guardar nota', keep, { className: 'btn accent' }),
      note && { text: note.done ? 'Marcar como pendiente' : 'Marcar como hecha', icon: 'check', run: () => app.commit('Marcar nota', (p) => { const n = p.notes.find((x) => x.id === note.id); n.done = !n.done; }) },
      note && { text: 'Quitar nota', icon: 'trash', danger: true, run: () => app.commit('Quitar nota', (p) => { p.notes = p.notes.filter((x) => x.id !== note.id); }) },
    ], { className: 'menu-form' });
    area.focus();
  }

  // ---------- pointer work ----------

  /** Follow the pointer until release. Escape or a lost capture cancels. */
  function track(node, e, onMove, onEnd) {
    dragging = true;
    node.setPointerCapture(e.pointerId);
    let moved = false;
    const from = [e.clientX, e.clientY];
    const move = (m) => {
      if (!moved && Math.hypot(m.clientX - from[0], m.clientY - from[1]) < 4) return;
      moved = true;
      const r = scroller.getBoundingClientRect();
      if (m.clientX > r.right - 30) scroller.scrollLeft += 14;
      else if (m.clientX < r.left + HEAD + 20) scroller.scrollLeft -= 14;
      onMove(m);
    };
    const end = (u) => {
      node.removeEventListener('pointermove', move);
      node.removeEventListener('pointerup', end);
      node.removeEventListener('pointercancel', end);
      dragging = false;
      onEnd(u, moved && u.type === 'pointerup');
    };
    node.addEventListener('pointermove', move);
    node.addEventListener('pointerup', end);
    node.addEventListener('pointercancel', end);
  }

  function clipDown(e, node, c) {
    if (e.button !== 0) return;
    e.stopPropagation();
    closeMenu(false);
    if (app.ui.tool === 'cut') return app.commit('Cortar clip', (p) => arrange.splitClip(p, c.id, clamp(snap(stepAt(e)), c.start + 1, arrange.clipEnd(c) - 1)));
    const edge = e.target.dataset.edge;
    const start = stepAt(e);
    const { sel } = app;
    if (e.shiftKey || e.ctrlKey) sel.clips.has(c.id) && !e.ctrlKey ? sel.clips.delete(c.id) : sel.clips.add(c.id);
    else if (!sel.clips.has(c.id)) sel.clips = new Set([c.id]);
    sel.section = null;
    sel.track = c.track === 'master' ? sel.track : c.track;
    for (const n of root.querySelectorAll('.clip')) n.classList.toggle('selected', sel.clips.has(n.dataset.clip));
    const nodes = [...root.querySelectorAll('.clip.selected')].map((n) => [n, arrange.clipById(app.project, n.dataset.clip)]);
    let delta = 0;
    let target = null;
    track(node, e, (m) => {
      delta = snap(stepAt(m) - start);
      if (edge) {
        const s = edge === 'l' ? clamp(c.start + delta, 0, arrange.clipEnd(c) - 1) : c.start;
        const end = edge === 'r' ? Math.max(c.start + 1, arrange.clipEnd(c) + delta) : arrange.clipEnd(c);
        node.style.left = `${px(s)}px`;
        node.style.width = `${px(end - s)}px`;
        return;
      }
      delta = Math.max(delta, -Math.min(...nodes.map(([, x]) => x.start)));
      for (const [n, x] of nodes) n.style.left = `${px(x.start + delta)}px`;
      node.classList.toggle('copying', m.ctrlKey || m.altKey);
      const lane = document.elementsFromPoint(m.clientX, m.clientY).find((x) => x.classList?.contains('lane'));
      target = lane && lane.dataset.track !== c.track && canMoveTo(c, lane.dataset.track) ? lane.dataset.track : null;
      for (const l of root.querySelectorAll('.lane')) l.classList.toggle('drop', l.dataset.track === target);
    }, (u, moved) => {
      if (!moved || (!delta && !target)) return app.refresh();
      if (edge) return app.commit('Cambiar duración', (p) => arrange.resizeClip(p, c.id, edge === 'l' ? c.start + delta : c.start, c.length + (edge === 'l' ? -Math.min(delta, c.length - 1) : delta)));
      if (u.ctrlKey || u.altKey) {
        return app.commit('Copiar clips', (p) => {
          const list = structuredClone(p.clips.filter((x) => app.sel.clips.has(x.id)));
          app.sel.clips = arrange.pasteClips(p, list, Math.min(...list.map((x) => x.start)) + delta);
        });
      }
      app.commit('Mover clips', (p) => {
        if (target && c.pattern) for (const part of ['drums', 'rolls', 'notes']) if (p.patterns[c.pattern][part][c.track]) p.patterns[c.pattern][part][target] = structuredClone(p.patterns[c.pattern][part][c.track]);
        if (target && c.pattern) copyDetail(p.patterns[c.pattern], c.track, p.patterns[c.pattern], target);
        arrange.moveClips(p, app.sel.clips, delta, target && app.sel.clips.size === 1 ? () => target : null);
      });
    });
  }

  /** A clip fits another track of the same type if that track has nothing of its own in the pattern. */
  function canMoveTo(c, trackId) {
    const a = trackOf(app.project, c.track);
    const b = trackOf(app.project, trackId);
    return Boolean(a && b && a.type === b.type && app.sel.clips.size === 1 && (c.takes || !hasContent(app.project.patterns[c.pattern], trackId)));
  }

  function laneDown(e, lane) {
    if (e.button !== 0 || e.target !== lane) return;
    closeMenu(false);
    const id = lane.dataset.track;
    const t = trackOf(app.project, id);
    if (app.ui.tool === 'paint') return paint(id, t, stepAt(e));
    const from = [stepAt(e), e.clientY];
    const box = el('div', 'marquee');
    track(lane, e, (m) => {
      if (!box.isConnected) scroller.append(box);
      const r = scroller.getBoundingClientRect();
      const [a, b] = [from[0], stepAt(m)].sort((x, y) => x - y);
      const [y1, y2] = [from[1], m.clientY].sort((x, y) => x - y);
      Object.assign(box.style, { left: `${HEAD + px(a)}px`, width: `${px(b - a)}px`, top: `${y1 - r.top + scroller.scrollTop}px`, height: `${y2 - y1}px` });
      const rows = [...root.querySelectorAll('.lane')].filter((l) => { const q = l.getBoundingClientRect(); return q.bottom > y1 && q.top < y2; }).map((l) => l.dataset.track);
      app.sel.clips = new Set(app.project.clips.filter((c) => rows.includes(c.track) && c.start < b && arrange.clipEnd(c) > a).map((c) => c.id));
      for (const n of root.querySelectorAll('.clip')) n.classList.toggle('selected', app.sel.clips.has(n.dataset.clip));
    }, (u, moved) => {
      box.remove();
      app.sel.section = null;
      if (!moved) {
        app.sel.clips.clear();
        app.sel.track = id === 'master' ? app.sel.track : id;
        app.setPlayheadStart(snap(from[0], Math.floor));
      }
      app.refresh();
    });
  }

  function paint(id, t, at) {
    if (t?.type === 'audio') return app.status('En las pistas de audio se graba o se importa. Usa el panel «Grabar».', 'warn');
    const p = app.project;
    const pattern = app.pattern();
    const start = snap(at, Math.floor);
    app.commit('Pintar clip', (q) => { app.sel.clips = new Set([arrange.placeClip(q, { track: id, pattern: q.currentPattern, start, length: patternSteps(pattern) }).id]); });
    app.sel.track = id;
    if (!hasContent(pattern, id)) app.status(`El patrón ${p.currentPattern} aún no tiene nada de ${t.name}. Doble clic en el clip para escribirlo.`);
  }

  function rulerDown(e, ruler) {
    if (e.button !== 0) return;
    const a = snap(stepAt(e), Math.floor);
    const bar = root.querySelector('.loop-bar');
    let range = null;
    track(ruler, e, (m) => {
      const b = snap(stepAt(m));
      range = [Math.min(a, b), Math.max(a, b)];
      bar.hidden = false;
      bar.style.left = `${px(range[0])}px`;
      bar.style.width = `${px(range[1] - range[0])}px`;
    }, (_, moved) => {
      if (moved && range && range[1] > range[0]) return app.commit('Marcar bucle', (p) => { p.loop = { on: true, start: Math.max(0, range[0]), end: range[1] }; });
      const was = app.playing;
      if (was) app.stop();
      app.setPlayheadStart(Math.max(0, a));
      if (was) app.play();
      app.refresh();
    });
  }

  function clipKeys(e, c) {
    const by = e.ctrlKey ? 1 : snapSize();
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === 'Enter') openClip(c);
    else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
      const r = e.currentTarget.getBoundingClientRect();
      clipMenu({ x: r.left, y: r.bottom, step: c.start }, c);
    } else if (dir && e.shiftKey) app.commit('Cambiar duración', (p) => arrange.resizeClip(p, c.id, c.start, c.length + dir * by));
    else if (dir) app.commit('Mover clips', (p) => arrange.moveClips(p, app.sel.clips.has(c.id) ? app.sel.clips : new Set([c.id]), dir * by));
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // ---------- drawing ----------

  function clipNode(p, c, look) {
    const label = c.takes ? p.pool.find((x) => x.id === c.active)?.name ?? 'Toma' : p.patterns[c.pattern].label || `Patrón ${c.pattern}`;
    const node = el('div', `clip${app.sel.clips.has(c.id) ? ' selected' : ''}${c.mute ? ' muted' : ''}${c.takes ? ' audio' : ''}`);
    node.tabIndex = 0;
    node.setAttribute('role', 'button');
    node.dataset.clip = c.id;
    node.dataset.key = `clip:${c.id}`;
    node.setAttribute('aria-label', `${label}, ${trackOf(p, c.track)?.name ?? 'Máster'}, compás ${Math.floor(c.start / 16) + 1}, dura ${(c.length / 16).toFixed(c.length % 16 ? 2 : 0)} compases${c.mute ? ', silenciado' : ''}`);
    node.style.cssText = `left:${px(c.start)}px;width:${px(c.length)}px;--c:${look.color}`;
    const buffer = c.takes && app.buffers.get(c.active);
    if (c.takes) node.append(buffer ? svgPath(wavePath(p, c, app.buffers), c.length, 24, 'clip-art') : el('span', 'clip-missing', 'Audio no disponible'));
    else if (c.track !== 'master') node.append(svgPath(notesPath(p, c), c.length, 24, 'clip-art'));
    node.append(el('span', 'clip-label', c.comp ? `Combinada de ${c.takes.length} tomas` : c.takes?.length > 1 ? `${label} · ${c.takes.indexOf(c.active) + 1}/${c.takes.length}` : label));
    for (const x of c.comp ? piecesOf(c).slice(1) : []) {
      const cut = el('i', 'clip-cut');
      cut.style.left = `${(x.from / c.length) * 100}%`;
      node.append(cut);
    }
    for (const side of ['l', 'r']) {
      const h = el('i', `clip-edge ${side}`);
      h.dataset.edge = side;
      node.append(h);
    }
    node.addEventListener('pointerdown', (e) => clipDown(e, node, c));
    node.addEventListener('dblclick', () => openClip(c));
    node.addEventListener('keydown', (e) => clipKeys(e, c));
    node.addEventListener('focus', () => { if (!app.sel.clips.has(c.id) && !dragging) { app.sel.clips = new Set([c.id]); node.classList.add('selected'); } });
    node.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (app.ui.tool === 'paint') return app.commit('Borrar clip', (q) => { q.clips = q.clips.filter((x) => x.id !== c.id); });
      clipMenu({ x: e.clientX, y: e.clientY, step: stepAt(e) }, c);
    });
    return node;
  }

  function header(t, look, i) {
    const m = t.mixer;
    const set = (key, label) => (e) => { e.stopPropagation(); app.commit(label, (p) => { const x = trackOf(p, t.id).mixer; x[key] = !x[key]; }); };
    const meter = el('i', 'meter');
    meter.dataset.meter = t.id;
    const node = el('div', `track-head${app.sel.track === t.id ? ' selected' : ''}`,
      el('span', 'track-icon', trackArt(look.icon, 28)),
      button(t.name, () => app.selectTrack(t.id), { className: 'track-name', key: `track:${t.id}`, pressed: app.sel.track === t.id }),
      el('div', 'track-buttons',
        ...(isFrozen(app.project, t) ? [button(isQuick(t) ? 'Descongelar' : 'Notas', () => restoreNotes(app, t.id), { className: 'ms thaw', title: isQuick(t) ? 'Congelada: suena como audio para no gastar. Pulsa para descongelarla.' : 'Suena como audio en otra pista. Pulsa para volver a las notas.', label: isQuick(t) ? `Descongelar ${t.name}` : `Volver a las notas de ${t.name}`, key: `thaw:${t.id}` })] : [button('M', set('mute', 'Silenciar pista'), { className: 'ms mute', pressed: m.mute, label: `Silenciar ${t.name}`, key: `mute:${t.id}` }),
        button('S', set('solo', 'Solo de pista'), { className: 'ms solo', pressed: m.solo, label: `Solo de ${t.name}`, key: `solo:${t.id}` })]),
        iconButton('dots', `Más opciones de ${t.name}`, (e) => trackMenu(e.currentTarget, t), { className: 'ms', key: `more:${t.id}` })),
      meter);
    node.style.setProperty('--c', look.color);
    node.draggable = true;
    node.addEventListener('click', (e) => { if (e.target === node || e.target.closest('.track-icon')) app.selectTrack(t.id); });
    node.addEventListener('dblclick', (e) => { app.sel.track = t.id; if (t.type !== 'audio' && !e.target.closest('button, input')) app.panels.windows.show(t.id); else app.setUi({ dockTab: 'sound', dockOpen: true }); });
    node.addEventListener('contextmenu', (e) => { e.preventDefault(); trackMenu({ x: e.clientX, y: e.clientY }, t); });
    node.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-track', t.id); e.dataTransfer.effectAllowed = 'move'; });
    node.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-track')) { e.preventDefault(); node.classList.add('drop'); } });
    node.addEventListener('dragleave', () => node.classList.remove('drop'));
    node.addEventListener('drop', (e) => { e.preventDefault(); const id = e.dataTransfer.getData('text/x-track'); if (id && id !== t.id) moveTrack(app, id, i); });
    node.addEventListener('keydown', (e) => {
      const d = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      if (!d) return;
      e.preventDefault();
      if (e.altKey) return moveTrack(app, t.id, i + d);
      const next = app.project.tracks[i + d];
      if (next) { root.querySelector(`[data-key="track:${next.id}"]`)?.focus(); app.selectTrack(next.id); }
    });
    return node;
  }

  function ruler(p, bars) {
    const width = px(bars * STEPS_PER_BAR);
    const energy = arrange.energyMap(p, bars);
    let d = 'M0 30';
    energy.forEach((v, b) => { d += `L${b + 0.02} ${(30 - v * 27).toFixed(1)}L${b + 0.98} ${(30 - v * 27).toFixed(1)}`; });
    const sections = el('div', 'sections', svgPath(`${d}L${bars} 30Z`, bars, 30, 'energy'));
    for (const s of p.sections) {
      const b = button(s.label, () => {
        app.sel.section = s.id;
        app.sel.clips.clear();
        app.setPlayheadStart(s.start);
        app.refresh();
      }, { className: `section${app.sel.section === s.id ? ' selected' : ''}`, key: `section:${s.id}`, title: `${s.label}: ${s.length / 16} compases, ${clock((s.length * 15) / p.bpm)}. Clic derecho o doble clic: opciones.` });
      b.style.cssText = `left:${px(s.start)}px;width:${px(s.length)}px`;
      b.addEventListener('contextmenu', (e) => { e.preventDefault(); sectionMenu(b, s); });
      b.addEventListener('dblclick', () => sectionMenu(root.querySelector(`[data-key="section:${s.id}"]`) ?? b, s));
      sections.append(b);
    }
    const add = iconButton('plus', 'Añadir una sección al final', (e) => addSectionMenu(e.currentTarget), { className: 'add-section', key: 'add-section' });
    add.style.left = `${px(songSteps(p)) + 6}px`;
    sections.append(add);

    const line = el('div', 'bars');
    const every = [1, 2, 4, 8, 16].find((n) => px(n * 16) >= 38) ?? 32;
    for (let b = 0; b < bars; b += every) {
      const n = el('span', '', String(b + 1));
      n.style.left = `${px(b * 16)}px`;
      line.append(n);
    }
    const loop = el('div', `loop-bar${p.loop.on ? ' on' : ''}`);
    loop.hidden = !p.loop.on;
    loop.style.cssText = `left:${px(p.loop.start)}px;width:${px(p.loop.end - p.loop.start)}px`;
    line.append(loop);
    for (const n of p.notes) {
      const b = iconButton('note', `${n.done ? 'Hecha' : 'Nota'}: ${n.text}`, (e) => { e.stopPropagation(); editNote(b, n); }, { className: `song-note${n.done ? ' done' : ''}`, key: `note:${n.id}` });
      b.style.left = `${px(n.step)}px`;
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      line.append(b);
    }
    line.title = 'Clic: mover el cursor. Arrastrar: marcar un bucle. Clic derecho: anotar.';
    line.addEventListener('pointerdown', (e) => rulerDown(e, line));
    line.addEventListener('contextmenu', (e) => { e.preventDefault(); editNote({ x: e.clientX, y: e.clientY }, null, snap(Math.max(0, stepAt(e)), Math.floor)); });
    const node = el('div', 'ruler', sections, line);
    node.style.width = `${width}px`;
    return node;
  }

  function toolbar(p) {
    const { ui } = app;
    const patterns = Object.entries(p.patterns).map(([id, x]) => [id, `${id} · ${x.label || 'sin nombre'}`]);
    return el('div', 'tl-bar',
      segmented([['select', '', 'cursor', 'Seleccionar y mover'], ['paint', '', 'pencil', 'Pincel: clic coloca el patrón actual, clic derecho borra'], ['cut', '', 'scissors', 'Cortar clips']], ui.tool, (tool) => app.setUi({ tool }), 'Herramienta'),
      el('span', 'tl-tool', { select: 'Seleccionar', paint: 'Pincel', cut: 'Cortar' }[ui.tool]),
      ui.tool === 'paint' && select({ label: 'Patrón del pincel', className: 'inline', key: 'paint-pattern', options: patterns, value: p.currentPattern, onChange: (v) => { app.live((q) => { q.currentPattern = v; }); app.refresh(); } }),
      select({ label: 'Rejilla', className: 'inline', key: 'snap', options: SNAPS, value: ui.snap, onChange: (snapId) => app.setUi({ snap: snapId }) }),
      button('Acordes', app.run.chordLane, { className: 'btn small', icon: 'keys', key: 'chord-lane', pressed: ui.chordLane, title: 'Mostrar u ocultar el carril de acordes' }),
      button('Curvas', (e) => curves.mainMenu(e.currentTarget), { className: 'btn small', icon: 'curve', key: 'curves', title: 'Automatización con puntos a lo largo de la canción' }),
      el('span', 'spacer'),
      app.sel.clips.size > 0 && el('span', 'muted', `${app.sel.clips.size} ${app.sel.clips.size === 1 ? 'clip elegido' : 'clips elegidos'}`),
      iconButton('minus', 'Alejar', app.run.zoomOut, { key: 'zoom-out' }),
      button('Ver todo', app.run.zoomFit, { className: 'btn small', key: 'zoom-fit' }),
      iconButton('plus', 'Acercar', app.run.zoomIn, { key: 'zoom-in' }),
    );
  }

  function render() {
    if (dragging) return;
    const p = app.project;
    const bars = totalBars();
    const grid = el('div', `tl-grid tool-${app.ui.tool}`);
    grid.style.cssText = `--bar:${px(16)}px;--beat:${px(app.ui.zoom > 3 ? 4 : 16)}px;width:${HEAD + px(bars * 16)}px`;
    const corner = el('div', 'tl-corner', el('small', '', 'Energía y secciones'), button('Añadir pista', (e) => addTrackMenu(e.currentTarget), { className: 'btn small', icon: 'plus', key: 'add-track' }));
    grid.append(el('div', 'tl-row tl-top', corner, ruler(p, bars)));
    if (app.ui.chordLane) grid.append(chords.render(p, px(bars * 16)));
    curves.begin();
    const rows = p.tracks.map((t, i) => [t, trackLook(t), i]);
    if (p.clips.some((c) => c.track === 'master')) rows.push([null, { icon: 'curve', color: '#a8c4d9' }]);
    const shownGroups = new Set();
    for (const [t, look, i] of rows) {
      const bus = groupById(p, t?.group);
      if (bus && !shownGroups.has(bus.id)) {
        shownGroups.add(bus.id);
        const count = membersOf(p, bus.id).length;
        const label = (bus.folded ? 'Desplegar ' : 'Plegar ') + bus.name;
        const toggle = button(bus.name + ' · ' + count, () => app.commit(label, () => { bus.folded = !bus.folded; }),
          { className: 'btn small', icon: bus.folded ? 'right' : 'down', key: 'fold-' + bus.id, label });
        toggle.setAttribute('aria-expanded', String(!bus.folded));
        const row = el('div', 'tl-row bus-row', el('div', 'track-head', toggle,
          iconButton('faders', 'Mezcla de ' + bus.name, () => mixEditor(app, bus.id))));
        row.style.setProperty('--c', bus.color);
        grid.append(row);
      }
      if (bus?.folded) continue;
      const lane = el('div', `lane${t && (!audible(p, t) || isFrozen(p, t)) ? ' silent' : ''}`);
      lane.dataset.track = t?.id ?? 'master';
      lane.style.width = `${px(bars * 16)}px`;
      lane.append(...p.clips.filter((c) => c.track === lane.dataset.track).map((c) => clipNode(p, c, look)));
      lane.addEventListener('pointerdown', (e) => laneDown(e, lane));
      lane.addEventListener('dblclick', (e) => { if (e.target === lane && t && t.type !== 'audio' && app.ui.tool === 'select') paint(t.id, t, stepAt(e)); });
      lane.addEventListener('dragover', (e) => { if (e.dataTransfer.types.some((x) => x === 'Files' || x.startsWith('text/x-nova-'))) { e.preventDefault(); lane.classList.add('drop'); } });
      lane.addEventListener('dragleave', () => lane.classList.remove('drop'));
      lane.addEventListener('drop', (e) => {
        const midi = [...e.dataTransfer.files].find(isMidiFile);
        const files = [...e.dataTransfer.files].filter((f) => isSoundFile(f) && !isMidiFile(f));
        e.preventDefault();
        lane.classList.remove('drop');
        const sample = sampleById(e.dataTransfer.getData('text/x-nova-sample'));
        if (sample) return useSample(app, sample, t?.type === 'drum' ? 'golpe' : t?.type === 'synth' ? 'nota' : 'audio', { track: t?.id, step: Math.max(0, snap(stepAt(e), Math.floor)) });
        const sound = e.dataTransfer.getData('text/x-nova-sound');
        if (sound) return dropSound(JSON.parse(sound), t);
        if (midi) midiDialog(app, midi, { at: Math.max(0, Math.floor(stepAt(e) / STEPS_PER_BAR) * STEPS_PER_BAR) });
        if (files.length) app.panels.dock.record.importFiles(files, t?.id, Math.max(0, snap(stepAt(e), Math.floor)));
      });
      const h = t ? header(t, look, i) : el('div', 'track-head', el('span', 'track-icon', icon('curve', 20)), el('span', 'track-name', 'Automatización del máster'));
      if (bus) h.style.boxShadow = 'inset 3px 0 ' + bus.color;
      grid.append(el('div', 'tl-row', h, lane));
      if (t) grid.append(...curves.rows(p, t.id, px(bars * 16)));
    }
    grid.append(...curves.rows(p, 'master', px(bars * 16)));
    head = el('div', 'playhead');
    grid.append(head);
    scroller = el('div', 'tl-scroll', grid);
    scroller.dataset.scroll = 'timeline';
    scroller.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, stepAt(e));
    }, { passive: false });
    redraw(root, toolbar(p), scroller);
    if (shown !== null && shown !== app.sel.track) reveal(app.sel.track);
    shown = app.sel.track;
    setPlayhead(app.playing && p.playMode === 'song' ? app.position() : null);
  }

  /** Bring a newly chosen track into view, without moving sideways. */
  let shown = null;
  function reveal(id) {
    const lane = root.querySelector(`.lane[data-track="${id}"]`);
    if (!lane) return;
    const top = lane.parentElement.offsetTop;
    const head = root.querySelector('.tl-top').offsetHeight + (root.querySelector('.chord-row')?.offsetHeight ?? 0);
    if (top - head < scroller.scrollTop) scroller.scrollTop = top - head;
    else if (top + lane.offsetHeight > scroller.scrollTop + scroller.clientHeight) scroller.scrollTop = top + lane.offsetHeight - scroller.clientHeight + 12;
  }

  let follow = 0;
  function setPlayhead(step) {
    if (!head) return;
    curves.setPlayhead(step ?? app.playhead);
    const x = px(step ?? app.playhead);
    head.style.transform = `translateX(${HEAD + x}px)`;
    head.classList.toggle('live', step !== null);
    if (step === null || !app.ui.follow || dragging || performance.now() < follow) return;
    const view = scroller.clientWidth - HEAD;
    if (x > scroller.scrollLeft + view * 0.9 || x < scroller.scrollLeft) {
      scroller.scrollLeft = Math.max(0, x - view * 0.1);
      follow = performance.now() + 300;
    }
  }

  function zoom(factor, anchor = app.position() ?? app.playhead) {
    const before = px(anchor) - scroller.scrollLeft;
    app.ui.zoom = clamp(app.ui.zoom * factor, 0.4, 14);
    app.saveUi();
    render();
    scroller.scrollLeft = px(anchor) - before;
  }

  function fit() {
    const steps = Math.max(64, songSteps(app.project));
    app.ui.zoom = clamp((scroller.clientWidth - HEAD - 50) / steps, 0.4, 14);
    app.saveUi();
    render();
    scroller.scrollLeft = 0;
  }

  return { render, setPlayhead, zoom, fit, addTrackMenu: () => addTrackMenu() };
}
