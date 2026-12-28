// History window: every step of the session as a thread, what changed in each one, and the paths left behind.
import { describeChanges } from '../compare.js';
import { ago } from '../history.js';
import { button, dialog, el } from './controls.js';
import { icon } from './icons.js';
import { minimap } from './minimap.js';

/** Icon of a step by what its name talks about. The first match wins. */
const ICONS = [
  [/grab|toma|voz|tarare/i, 'mic'], [/borrar|quitar|vaciar/i, 'trash'], [/nota|cuantiz|acorde|tono|melod/i, 'keys'], [/patr[oó]n|golpe|paso|ritmo/i, 'grid'],
  [/volumen|paneo|mezcla|silenciar|solo|grupo|ecualiz|efecto|máster|limitador/i, 'faders'], [/curva|automat|movimiento/i, 'curve'], [/letra|sección|clip|colocar|cortar/i, 'route'], [/abrir|recuperar|camino/i, 'undo'], [/sonido|instrumento/i, 'gear'],
];
const iconFor = (label) => ICONS.find(([re]) => re.test(label))?.[1] ?? 'pencil';

export function historyDialog(app) {
  const { history } = app;
  const now = () => JSON.stringify(app.project);
  let chosen = 0; // steps away from the present
  let path = null;
  const d = dialog('Historial', [], { className: 'wide history' });

  function changes(json) {
    const other = JSON.parse(json);
    const list = describeChanges(app.project, other);
    return { other, list };
  }

  function detail() {
    const json = path ? path.json : history.at(chosen, now());
    if (!json) return el('p', 'muted', 'Todavía no has cambiado nada.');
    const { other, list } = changes(json);
    const here = !path && chosen === 0;
    const go = () => {
      if (path) app.takePath(path);
      else app.travel(chosen);
      chosen = 0;
      path = null;
      draw();
    };
    return el('div', 'history-detail',
      minimap(other, { width: 420, height: 130, className: 'minimap large' }),
      el('h3', '', here ? 'Estás aquí' : path ? `Camino que dejaste ${ago(path.at)}` : chosen < 0 ? `${-chosen} ${chosen === -1 ? 'paso' : 'pasos'} atrás` : `${chosen} ${chosen === 1 ? 'paso' : 'pasos'} adelante`),
      here ? el('p', 'muted', 'Elige un paso de la lista para ver cómo estaba la canción. Mirar no cambia nada.')
        : list.length ? el('ul', 'history-changes', ...list.slice(0, 9).map((c) => el('li', '', el('b', '', c.area), ` ${c.text}`)))
          : el('p', 'muted', 'La canción sonaba igual: ese paso solo cambió algo de la vista o de los datos.'),
      here ? null : el('div', 'row-wrap', button(path ? 'Tomar este camino' : 'Volver a este punto', go, { className: 'btn accent', icon: 'undo', key: 'history-go' }),
        el('span', 'hint', path ? 'Lo de ahora queda a un Ctrl + Z.' : 'Podrás regresar aquí con el mismo gesto.')));
  }

  function step({ label, at, offset, done }) {
    const b = button('', () => { chosen = offset; path = null; draw(); }, { className: `history-step${done ? '' : ' undone'}${!path && offset === chosen ? ' on' : ''}`, key: `step:${offset}`, label: `${label}, ${ago(at)}` });
    b.append(el('span', 'history-dot', icon(iconFor(label), 15)), el('span', 'history-name', label), el('time', '', ago(at)));
    if (!path && offset === chosen) b.setAttribute('aria-current', 'step');
    return b;
  }

  function draw() {
    const focus = d.node.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const steps = history.list();
    const first = history.first();
    const thread = el('div', 'history-thread', ...steps.map(step).reverse(),
      steps.length ? button('Como estaba al abrir el estudio', () => { chosen = first; path = null; draw(); }, { className: `history-step origin${!path && chosen === first && first < 0 ? ' on' : ''}`, key: 'step:first', icon: 'star', disabled: !first }) : el('p', 'muted', 'Cada cambio que hagas aparecerá aquí.'));
    thread.dataset.scroll = 'history';
    const from = thread.isConnected ? 0 : d.node.querySelector('.history-thread')?.scrollTop ?? 0;
    d.fill(el('div', 'history-body',
      el('section', 'history-list', el('h3', '', icon('clock', 17), 'Pasos'), thread),
      el('section', 'history-seen', detail()),
      el('section', 'history-others',
        history.paths.length ? el('h3', 'history-paths-title', icon('route', 17), 'Caminos que dejaste') : null,
        history.paths.length ? el('p', 'muted', 'Deshiciste algo y seguiste por otro lado. Lo de entonces sigue aquí mientras no cierres la app.') : null,
        el('div', 'history-paths', ...history.paths.map((x, i) => {
          const b = button('', () => { path = x; draw(); }, { className: `history-path${path === x ? ' on' : ''}`, key: `path:${i}`, label: `Camino de ${x.labels.length} pasos, ${ago(x.at)}: ${x.labels.at(-1)}` });
          b.append(minimap(JSON.parse(x.json), { width: 150, height: 52 }), el('strong', '', x.labels.at(-1)), el('span', 'muted', `${x.labels.length} ${x.labels.length === 1 ? 'paso' : 'pasos'} · ${ago(x.at)}`));
          return b;
        })))));
    d.node.querySelector('.history-thread').scrollTop = from;
    if (focus) d.node.querySelector(`[data-key="${focus}"]`)?.focus();
  }
  draw();
  return d;
}
