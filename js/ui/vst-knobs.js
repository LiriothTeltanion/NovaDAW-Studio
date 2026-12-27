// Every control of an installed plugin in a window of ours: its real names and values, as big knobs with a search.
// It works for any plugin, and it is the way in for the ones whose own window closes by itself.
import { button, el, iconButton, knob, redraw, select } from './controls.js';
import { wideKeys } from './plugins/parts.js';
import { trackOf } from '../project.js';
import { filterParams, unassigned, valueWords } from '../vst/words.js';
import { makerColor, pluginArt } from './vst.js';

const PAGE = 48;
const LISTED = 64; // with more steps than this, a knob is easier than a list
export function knobsWindow(app, s, { onClose }) {
  const view = { text: '', group: '', most: PAGE };
  const node = el('section', 'plugin glass vst-knobs');
  node.dataset.plugin = 'mandos';
  node.tabIndex = -1;
  node.setAttribute('role', 'dialog');
  node.setAttribute('aria-label', `Mandos de ${s.ref.name}`);
  node.style.setProperty('--c', makerColor(s.ref.vendor ?? ''));
  const bar = el('header', 'plugin-bar');
  const tools = el('div', 'vst-knobs-tools');
  const panel = el('div', 'plugin-lower vst-knobs-panel');
  const foot = el('div', 'vst-knobs-foot');
  node.append(bar, el('div', 'plugin-body', tools, panel, foot));
  document.querySelector('.plugin-layer').append(node);
  const place = (x, y) => Object.assign(node.style, { left: `${Math.min(innerWidth - 90, Math.max(90 - node.offsetWidth, x))}px`, top: `${Math.min(innerHeight - 50, Math.max(4, y))}px` });
  place((innerWidth - node.offsetWidth) / 2, Math.max(40, (innerHeight - node.offsetHeight) / 2.6));
  node.style.zIndex = 900;

  // ---------- moving a control ----------

  let held = null; // the control under the hand: what the plugin says about it waits
  function move(x, v) {
    x.value = v;
    held = x.id;
    s.turn(x.id, v);
    top();
  }
  addEventListener('pointerup', release);
  addEventListener('keyup', release);
  function release() { held = null; }

  // ---------- drawing ----------

  const cells = new Map(); // id → { node, shown }
  function control(x) {
    const label = x.title;
    if (x.steps === 1) {
      const on = x.value >= 0.5;
      return el('div', 'knob vst-switch', button(valueWords(x) || (on ? 'Sí' : 'No'), () => { move(x, on ? 0 : 1); held = null; }, { className: 'btn', pressed: on, key: `p:${x.id}`, label: `${label}: ${valueWords(x)}` }), el('span', 'knob-label', label));
    }
    if (x.steps > 1 && x.steps <= LISTED) {
      if (!x.names && !x.asked) { x.asked = true; s.order(['names', x.id]); }
      const now = Math.round(x.value * x.steps);
      const options = x.names ? x.names.map((name, i) => [i, name || String(i)]) : [[now, x.text]];
      return el('div', 'knob vst-pick', select({ label, hideLabel: true, key: `p:${x.id}`, options, value: now, onChange: (v) => { move(x, Number(v) / x.steps); held = null; } }), el('span', 'knob-label', label));
    }
    const k = knob({ label, min: 0, max: 1, value: x.value, def: x.initial, key: `p:${x.id}`, format: () => valueWords(x), onInput: (v) => move(x, v), title: `${x.group ? `${x.group} · ` : ''}${label}: arrastra arriba o abajo. Doble clic: valor inicial.` });
    return k;
  }
  const same = (x) => `${x.value.toFixed(5)}|${x.text}|${x.names ? 1 : 0}`;
  /** New values from the plugin: only the controls that changed are drawn again. */
  function values() {
    for (const [id, cell] of cells) {
      const x = s.params?.get(id);
      if (!x || cell.shown === same(x)) continue;
      cell.shown = same(x);
      if (held === id) { const out = cell.node.querySelector('.knob-out'); if (out) out.textContent = valueWords(x); cell.node.querySelector('.knob-dial')?.setAttribute('aria-valuetext', valueWords(x)); continue; }
      const focused = cell.node.contains(document.activeElement);
      const next = control(x);
      cell.node.replaceWith(next);
      cell.node = next;
      if (focused) next.querySelector('[data-key]')?.focus({ preventScroll: true });
    }
  }

  const search = document.createElement('input');
  Object.assign(search, { type: 'search', className: 'text', placeholder: 'Buscar un mando: cutoff, reverb, volumen…', maxLength: 60 });
  search.setAttribute('aria-label', 'Buscar un mando');
  search.addEventListener('input', () => { view.text = search.value; view.most = PAGE; draw(); });

  let head = '';
  let groups = [];
  /** The bar and the search. They only change with the state of the plugin, never under the hand. */
  function top() {
    const live = app.vst.has(s);
    const mark = [live, s.status, s.dirty, s.playing, s.input, groups.length].join();
    if (mark !== head) {
      head = mark;
      redraw(bar, pluginArt(app.vst.find(s.ref.id) ?? s.ref, 'chip'), el('span', 'plugin-id', el('b', '', s.ref.name), el('small', 'muted', 'Todos sus mandos')), el('span', 'spacer'),
        s.input && button(s.playing ? 'Parar la pista' : 'Oír la pista por él', () => { s.playing = !s.playing; app.vst.listen(s, s.playing); app.refresh(); top(); }, { className: 'btn small', icon: s.playing ? 'stop' : 'play', key: 'knobs-hear' }),
        s.dirty && live && button('Actualizar sonido', () => app.vst.apply(s), { className: 'btn small', icon: 'save', key: 'knobs-save' }),
        iconButton('close', 'Cerrar y guardar el sonido', () => close(), { key: 'knobs-close' }));
      redraw(tools, search, groups.length > 1 && select({ label: 'Sección', hideLabel: true, key: 'knobs-group', options: [['', 'Todas las secciones'], ...groups.map((g) => [g, g])], value: view.group, onChange: (v) => { view.group = v; view.most = PAGE; draw(); } }));
    }
  }
  function draw() {
    const every = s.params ? [...s.params.values()] : [];
    const all = every.filter((x) => !unassigned(x));
    const empty = every.length - all.length;
    groups = [...new Set(all.map((x) => x.group).filter(Boolean))];
    top();
    const shown = filterParams(all, view);
    cells.clear();
    const parts = [];
    let last = null;
    for (const x of shown.slice(0, view.most)) {
      if (x.group !== last && groups.length > 1) parts.push(el('h3', 'vst-knobs-group', x.group || 'General'));
      last = x.group;
      const cell = control(x);
      cells.set(x.id, { node: cell, shown: same(x) });
      parts.push(cell);
    }
    const note = !s.params ? 'Cargando el plugin y leyendo sus mandos… La primera vez puede tardar medio minuto.' : !all.length ? 'Este plugin no ofrece mandos.' : !shown.length ? 'Ningún mando coincide con la búsqueda.' : `${shown.length} ${shown.length === 1 ? 'mando' : 'mandos'}${empty ? `. Otros ${empty} están sin asignar en el plugin y no se muestran` : ''}`;
    redraw(panel, el('div', 'plugin-controls', ...parts), shown.length > view.most && button(`Ver ${Math.min(PAGE, shown.length - view.most)} más`, () => { view.most += PAGE; draw(); }, { className: 'btn small', key: 'knobs-more' }));
    panel.dataset.scroll = 'knobs';
    const t = trackOf(app.project, s.owner.track);
    redraw(foot, el('p', 'hint', `${note}. ${t ? 'Al cerrar, el sonido se guarda en la canción.' : 'Es una prueba: ponlo en una pista para oírlo y guardarlo.'}`.replace('….', '…')), t && !s.owner.uid && keys);
  }

  const track = () => trackOf(app.project, s.owner.track);
  const keys = track() && !s.owner.uid ? el('div', 'plugin-keys', wideKeys({ app, track, hear: (pitch, seconds) => app.audition(s.owner.track, pitch, 0.85, seconds) }, { low: track().kind === 'bass' ? 24 : 36 })) : null;

  function close() {
    if (!node.isConnected) return;
    removeEventListener('pointerup', release);
    removeEventListener('keyup', release);
    node.remove();
    onClose();
  }

  bar.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button, select, input')) return;
    bar.setPointerCapture(e.pointerId);
    const r = node.getBoundingClientRect();
    const [dx, dy] = [r.left - e.clientX, r.top - e.clientY];
    const drag = (m) => place(m.clientX + dx, m.clientY + dy);
    bar.addEventListener('pointermove', drag);
    bar.addEventListener('lostpointercapture', () => bar.removeEventListener('pointermove', drag), { once: true });
  });
  node.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });

  draw();
  node.focus({ preventScroll: true });
  return { draw, top, values, close, node, ids: () => [...cells.keys()].slice(0, 190) };
}
