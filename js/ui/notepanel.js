// Side panel of the piano roll: quantize, arpeggiate, chop, strum and force. While it is open the
// roll shows (and the transport plays) a draft; the song itself only changes with «Aplicar».
import { ARP_ORDERS, arpeggiate, chop, MAX_NOTES, quantize, randomForce, strum, STRUM_WAYS } from '../notetools.js';
import { editNotes } from '../project.js';
import { stepSeconds } from '../util.js';
import { button, el, fmt, iconButton, segmented, select } from './controls.js';

export const GRIDS = [[4, 'Negra'], [2, 'Corchea'], [4 / 3, 'Tresillo de corchea'], [1, 'Semicorchea'], [2 / 3, 'Tresillo de semicorchea'], [0.5, 'Fusa']];
const TOOLS = {
  quantize: { name: 'Ajustar', done: 'Ajustar a la rejilla', icon: 'magnet' },
  arp: { name: 'Arpegiar', done: 'Arpegiar', icon: 'arp' },
  chop: { name: 'Trocear', done: 'Trocear', icon: 'scissors' },
  strum: { name: 'Rasguear', done: 'Rasguear', icon: 'acoustic' },
  force: { name: 'Fuerza', done: 'Variar la fuerza', icon: 'dice' },
};
/** Tools in the order the menu shows them. */
export const NOTE_TOOLS = Object.entries(TOOLS).map(([id, t]) => ({ id, ...t }));

const START = {
  quantize: { grid: null, strength: 1, swing: 0, ends: 'keep', margin: 0, time: 0, force: 0 },
  arp: { rate: 1, order: 'up', octaves: 1, gate: 0.8 },
  chop: { rate: 1, accent: 0, gate: 1 },
  strum: { way: 'down', time: 30, curve: 0, fade: 0.15 },
  force: { from: 0.55, to: 0.95 },
};

/**
 * @param {object} host list() → notes of the song, track(), picks() → chosen indexes (empty = all),
 *   total(), redraw(), settle(picks) after applying, focus() when it closes
 */
export function notePanel(app, host) {
  const values = structuredClone(START);
  let tool = null;
  let seed = 1;
  let draft = null; // { notes, picks, full, from }
  const node = el('aside', 'note-panel');
  node.setAttribute('aria-label', 'Retocar notas');
  const scope = el('p', 'note-scope');
  scope.setAttribute('role', 'status');
  const warn = el('p', 'note-warn');
  const again = button('Otra versión', () => { seed += 1; compute(); }, { className: 'btn small', icon: 'dice', key: 'np-again', title: 'Cambia el azar' });
  const listen = button('Escuchar', () => {
    if (app.playing) app.stop();
    else { if (app.project.playMode !== 'pattern') app.setMode('pattern'); app.play(); }
    sync();
  }, { className: 'btn small', key: 'np-listen', title: 'Repite el patrón con los cambios, sin aplicarlos' });
  const apply = button('Aplicar', () => accept(), { className: 'btn small accent', key: 'np-apply' });

  /** Range without the undo hooks of the shared slider: a draft is not a change to the song. */
  function range({ label, min, max, step, format, title }, own, name) {
    const out = el('output', '', format(own[name]));
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step });
    input.value = String(own[name]);
    input.dataset.key = `np:${name}`;
    input.setAttribute('aria-valuetext', format(own[name]));
    input.addEventListener('input', () => {
      own[name] = Number(input.value);
      out.textContent = format(own[name]);
      input.setAttribute('aria-valuetext', format(own[name]));
      compute();
    });
    const wrap = el('label', 'control', el('span', 'row', el('span', '', label), out), input);
    if (title) wrap.title = title;
    return wrap;
  }
  const choice = (label, options, own, name, number = false) => select({ label, options, value: own[name], key: `np:${name}`, onChange: (v) => { own[name] = number ? Number(v) : v; compute(); } });
  const share = { min: 0, max: 1, step: 0.01, format: fmt.pct };

  function controls() {
    const own = values[tool];
    if (tool === 'quantize') {
      return [
        choice('Rejilla', GRIDS, own, 'grid', true),
        choice('Final de las notas', [['keep', 'Dejarlo como está'], ['fit', 'Ajustarlo también']], own, 'ends'),
        range({ ...share, label: 'Cuánto se ajustan', title: '100 %: justo en la línea. Con menos queda parte de tu toque.' }, own, 'strength'),
        range({ ...share, max: 0.5, label: 'Swing', title: 'Retrasa una de cada dos líneas de la rejilla' }, own, 'swing'),
        range({ min: 0, max: 60, step: 1, format: (v) => (v ? `hasta ${v} ms` : 'Ninguna'), label: 'Respetar las casi justas', title: 'Las notas que ya están así de cerca de la línea no se mueven' }, own, 'margin'),
        range({ min: 0, max: 30, step: 1, format: (v) => `± ${v} ms`, label: 'Soltura de tiempo', title: 'Pequeños desvíos, como al tocar a mano' }, own, 'time'),
        range({ ...share, max: 0.4, format: (v) => `± ${Math.round(v * 100)} %`, label: 'Soltura de fuerza' }, own, 'force'),
      ];
    }
    if (tool === 'arp') {
      return [
        choice('Una nota cada', GRIDS, own, 'rate', true),
        choice('Orden', Object.entries(ARP_ORDERS), own, 'order'),
        choice('Octavas', [[1, '1 octava'], [2, '2 octavas'], [3, '3 octavas']], own, 'octaves', true),
        range({ ...share, min: 0.1, label: 'Duración de cada nota' }, own, 'gate'),
      ];
    }
    if (tool === 'chop') {
      return [
        choice('Un trozo cada', GRIDS, own, 'rate', true),
        choice('Acento', [[0, 'Todos iguales'], [2, 'Cada 2 golpes'], [3, 'Cada 3 golpes'], [4, 'Cada 4 golpes']], own, 'accent', true),
        range({ ...share, min: 0.1, label: 'Duración de cada trozo' }, own, 'gate'),
      ];
    }
    if (tool === 'strum') {
      return [
        choice('Mano', Object.entries(STRUM_WAYS), own, 'way'),
        range({ min: 0, max: 120, step: 1, format: fmt.ms, label: 'De la primera a la última' }, own, 'time'),
        range({ min: -1, max: 1, step: 0.05, format: (v) => (Math.abs(v) < 0.03 ? 'Pareja' : v < 0 ? 'Acelera' : 'Frena'), label: 'Velocidad de la mano' }, own, 'curve'),
        range({ ...share, max: 0.8, label: 'Pérdida de fuerza', title: 'Cuánto más floja suena la última cuerda' }, own, 'fade'),
      ];
    }
    return [range({ ...share, min: 0.05, label: 'Desde' }, own, 'from'), range({ ...share, min: 0.05, label: 'Hasta' }, own, 'to')];
  }

  function run(notes, picks) {
    const own = values[tool];
    const total = host.total();
    const steps = (ms) => ms / 1000 / stepSeconds(app.project.bpm);
    const base = { seed, total };
    if (tool === 'quantize') return quantize(notes, picks, { ...base, ...own, ends: own.ends === 'fit', margin: steps(own.margin), time: steps(own.time) });
    if (tool === 'arp') return arpeggiate(notes, picks, { ...base, ...own });
    if (tool === 'chop') return chop(notes, picks, { ...base, ...own });
    if (tool === 'strum') return strum(notes, picks, { ...base, ...own, span: steps(own.time) });
    return randomForce(notes, picks, { ...base, ...own });
  }

  const chancy = () => tool === 'force' || (tool === 'arp' && values.arp.order === 'random') || (tool === 'quantize' && (values.quantize.time > 0 || values.quantize.force > 0));

  function compute() {
    if (!tool) return;
    const notes = host.list();
    const picked = host.picks();
    const from = (picked.length ? picked : notes.map((_, i) => i)).filter((i) => notes[i].step < host.total());
    draft = from.length ? { ...run(notes, from), from } : null;
    const before = from.length;
    const after = draft?.picks.length ?? 0;
    const chords = tool !== 'strum' || (draft?.chords ?? 0) > 0;
    scope.textContent = !before ? 'No hay notas que retocar. Escribe algunas en el piano roll.'
      : `${picked.length ? `${before} ${before === 1 ? 'nota elegida' : 'notas elegidas'}` : `Todas las notas (${before})`}${after !== before ? `: quedarán ${after.toLocaleString('es')}` : ''}`;
    warn.textContent = draft?.full ? `Son demasiadas: caben ${MAX_NOTES.toLocaleString('es')} por patrón. Elige menos notas o un valor más largo.`
      : before && !chords ? 'No hay acordes: hacen falta dos notas que empiecen a la vez.'
        : tool === 'quantize' && app.project.swing > 0 && values.quantize.swing > 0 ? `La canción ya tiene un swing del ${Math.round(app.project.swing * 100)} %: se suman los dos.` : '';
    warn.hidden = !warn.textContent;
    apply.disabled = !draft || draft.full || !chords;
    again.hidden = !chancy();
    sync();
    host.redraw();
  }

  function sync() {
    listen.querySelector('span').textContent = app.playing ? 'Parar' : 'Escuchar';
    listen.disabled = !draft || draft.full;
  }

  /** The song as it would be: the transport plays this while the panel is on screen. */
  function heard() {
    if (!tool || !draft || draft.full || !node.isConnected) return null;
    const p = app.project;
    const pattern = p.patterns[p.currentPattern];
    return { ...p, patterns: { ...p.patterns, [p.currentPattern]: { ...pattern, notes: { ...pattern.notes, [host.track().id]: draft.notes } } } };
  }

  function fill() {
    const tabs = segmented(NOTE_TOOLS.map((t) => [t.id, t.name]), tool, (id) => { tool = id; fill(); node.querySelector('[aria-pressed="true"]').focus(); }, 'Qué hacer con las notas');
    node.replaceChildren(
      el('div', 'note-head', tabs, iconButton('close', 'Cerrar sin aplicar', () => close(), { className: 'btn icon-btn small', key: 'np-close' })),
      el('div', 'note-body', scope, el('div', 'note-controls', ...controls()), warn),
      el('div', 'note-foot', again, listen, el('span', 'spacer'), button('Cancelar', () => close(), { className: 'btn small', key: 'np-cancel' }), apply));
    compute();
  }

  function accept() {
    if (apply.disabled || !draft) return;
    const { done } = TOOLS[tool];
    const { notes, picks, from } = draft;
    const chosen = host.picks().length > 0;
    const id = host.track().id;
    tool = null;
    draft = null;
    app.commit(done, (p) => { const own = editNotes(p.patterns[p.currentPattern], id); own.splice(0, own.length, ...notes); }, { render: false });
    host.settle(chosen ? picks : []);
    app.heard = null;
    app.refresh();
    app.status(`${done}: ${from.length === picks.length ? `${picks.length} ${picks.length === 1 ? 'nota' : 'notas'}` : `de ${from.length} a ${picks.length} notas`}. Ctrl + Z lo deshace.`, 'good');
    host.focus();
  }

  function close() {
    if (!tool) return;
    tool = null;
    draft = null;
    app.heard = null;
    app.refresh();
    host.focus();
  }

  node.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    close();
  });

  return {
    node,
    get on() { return tool !== null; },
    get draft() { return draft; },
    open(id, { grid }) {
      tool = id;
      seed = 1 + Math.floor(Math.random() * 1e6);
      values.quantize.grid ??= GRIDS.some(([g]) => g === grid) ? grid : 1;
      app.heard = heard;
      fill();
      app.refresh();
      requestAnimationFrame(() => requestAnimationFrame(() => node.querySelector('.note-controls select, .note-controls input')?.focus({ preventScroll: true })));
    },
    compute, sync, accept, close,
  };
}
