// «Manual y glosario»: the illustrated book inside the app. The content lives in js/manual/ as data; this file only
// draws it, searches it and takes the reader to the real control.
import { asset } from '../assets.js';
import { SYNTHS } from '../engines.js';
import { diagram, diagramInfo } from '../manual/diagrams.js';
import { LINK_WORDS, ORDER, PAGES, RECIPE_GROUPS, TERM_GROUPS, TERMS, textsOf, titleOf } from '../manual/index.js';
import { CHAPTERS, PARTS_OF_MANUAL } from '../manual/chapters.js';
import { MARKS } from '../manual/marks.js';
import { PICTURES } from '../manual/pictures.js';
import { MANUAL_PLACES } from '../manual/places.js';
import { RECIPES } from '../manual/recipes.js';
import { searchManual } from '../manual/search.js';
import { autoLink, parse } from '../manual/text.js';
import { button, dialog, el, iconButton } from './controls.js';
import { suggestDialog } from './chordlane.js';
import { goTo } from './finder.js';
import { melodyDialog } from './harmonize.js';
import { icon } from './icons.js';
import { mixEditor } from './mix-editor.js';
import { pluginFace } from './plugins/window.js';

const COVERS = { primeros: 'covers/altpop', escribir: 'covers/pop', sonidos: 'synths/neon', grabar: 'synths/garganta', crear: 'covers/cinehibrido', traer: 'synths/misvst', terminar: 'synths/estudio2' };
const PICK = {
  synth: (t) => t.type === 'synth' && t.kind !== 'voice', drum: (t) => t.type === 'drum', audio: (t) => t.type === 'audio',
};

// ---------- going to the real place ----------

/** Can this version of the app do it? Chapters may describe parts that are not installed. */
export function canGo(app, id) {
  const x = MANUAL_PLACES[id];
  return !!x && (!x.run || typeof app.run[x.run[0]] === 'function') && (!x.synth || !!SYNTHS[x.synth]) && (!x.face || !!pluginFace(x.face));
}

/** A chapter written before its part arrived: is the part here now? */
const arrived = (app, c) => c.sections.some((s) => MANUAL_PLACES[s.go]?.later) ? c.sections.some((s) => MANUAL_PLACES[s.go]?.later && canGo(app, s.go)) : true;

function travel(app, id) {
  const x = MANUAL_PLACES[id];
  if (x.pick) {
    const p = app.project;
    const now = p.tracks.find((t) => t.id === app.sel.track);
    const track = now && PICK[x.pick](now) ? now : p.tracks.find(PICK[x.pick]);
    if (!track) return app.status('Esta canción no tiene una pista de ese tipo. Añade una y vuelve a probar.', 'warn');
    if (track !== now) app.selectTrack(track.id);
  }
  const open = {
    window: () => app.run.instrument(), melody: () => melodyDialog(app), suggest: () => suggestDialog(app),
    eq: () => (app.sel.track ? mixEditor(app, app.sel.track) : app.run.dock3()),
  }[x.open];
  goTo(app, [, , , () => { if (x.ui) app.setUi({ ...x.ui }); open?.(); if (x.run) app.run[x.run[0]](...x.run.slice(1)); }, x.light]);
}

let card = null;
/** The steps stay on screen while the reader does them, above whatever window has just opened. */
function stepsCard(app, page, section) {
  card?.remove();
  const steps = section.steps ?? page.item.steps ?? [];
  card = el('section', 'manual-card glass',
    el('header', '', icon('route', 18), el('b', '', section.t ?? page.title), iconButton('close', 'Cerrar los pasos', () => { card.remove(); card = null; }, { key: 'manual-card-close' })),
    steps.length ? el('ol', '', ...steps.map((s) => el('li', '', ...inline(parse(s), (id) => app.run.manual(id))))) : el('p', 'muted', 'Este es el sitio.'),
    button('Volver al manual', () => { const mine = card; card = null; mine.remove(); app.run.manual(page.id); }, { className: 'btn small accent', icon: 'left', key: 'manual-back' }));
  card.setAttribute('aria-label', 'Pasos del manual');
  card.setAttribute('popover', 'manual');
  const mine = card;
  const host = () => {
    const top = [...document.querySelectorAll('dialog[open]')].at(-1);
    (top ?? document.body).append(mine);
    mine.showPopover?.();
    top?.addEventListener('close', () => { if (card === mine) host(); }, { once: true });
  };
  host();
}

// ---------- text ----------

let read = null; // reader of the open window: where a link takes you
const inline = (pieces, follow = (id) => read?.(id)) => pieces.map((x) => {
  if (x.t === 'b') return el('b', '', x.v);
  if (x.t === 'k') return el('kbd', '', x.v);
  if (x.t === 'a') return button(x.v ?? titleOf(x.id), () => follow(x.id), { className: 'man-link' });
  return document.createTextNode(x.v);
});

function writer(page) {
  const seen = new Set([page.id]);
  const write = (text) => inline(autoLink(text, LINK_WORDS, seen, page.id));
  return { write, line: (tag, className, text) => el(tag, className, ...write(text)) };
}

function picture(id) {
  const marks = MARKS[id];
  if (!marks || !PICTURES[id]) return null;
  const [alt, names] = PICTURES[id];
  const img = Object.assign(document.createElement('img'), { src: asset(`art/manual/${id}.webp`), alt, width: marks.w, height: marks.h, loading: 'lazy', decoding: 'async', draggable: false });
  const items = names.map((name) => el('li', '', name));
  const dots = marks.at.map(([x, y], i) => {
    const d = el('span', 'man-dot', String(i + 1));
    d.setAttribute('aria-hidden', 'true');
    d.style.insetInlineStart = `${x}%`;
    d.style.insetBlockStart = `${y}%`;
    const over = (on) => () => { d.classList.toggle('on', on); items[i].classList.toggle('on', on); };
    for (const n of [d, items[i]]) { n.addEventListener('pointerenter', over(true)); n.addEventListener('pointerleave', over(false)); }
    return d;
  });
  const frame = el('div', 'man-shot', el('div', 'man-shot-in', img, ...dots));
  frame.style.setProperty('--wide', `${Math.round(marks.w / 1.125)}px`); // never larger than on the screen it was taken from
  const figure = el('figure', 'man-figure', frame, el('figcaption', '', names.length ? el('ol', 'man-names', ...items) : el('p', '', alt)));
  if (marks.w > 760 && marks.h > 220) {
    const zoom = iconButton('search', 'Ampliar la imagen', () => { const on = figure.classList.toggle('big'); zoom.setAttribute('aria-pressed', String(on)); }, { className: 'icon man-zoom' });
    zoom.setAttribute('aria-pressed', 'false');
    frame.append(zoom);
  }
  return figure;
}

function drawing(id) {
  if (!id) return null;
  const box = el('div', 'man-drawing');
  box.innerHTML = diagram(id); // our own drawing, never text from a song
  return el('figure', 'man-figure small', box, el('figcaption', '', el('p', '', diagramInfo(id).desc)));
}

const table = (w, t) => el('div', 'man-table', el('table', '', el('thead', '', el('tr', '', ...t.head.map((h) => el('th', '', h)))), el('tbody', '', ...t.rows.map((r) => el('tr', '', ...r.map((c, i) => { const cell = w.line(i ? 'td' : 'th', '', c); if (!i) cell.scope = 'row'; return cell; }))))));
const note = (w, kind, title, name, text) => text && el('aside', `man-note ${kind}`, icon(name, 20), el('p', '', el('b', '', `${title}. `), ...w.write(text)));

export function manualDialog(app, topic) {
  const saved = app.ui.manualPage;
  let page = PAGES.has(topic) ? topic : PAGES.has(saved) ? saved : 'inicio';
  let group = 'todos';
  const past = [];
  const nav = el('nav', 'man-nav');
  nav.setAttribute('aria-label', 'Índice del manual');
  const main = el('article', 'man-page');
  main.tabIndex = -1;
  const search = Object.assign(document.createElement('input'), { type: 'search', className: 'text man-search', placeholder: 'Buscar: sidechain, tresillo, quantize…', autocomplete: 'off', spellcheck: false });
  search.dataset.key = 'manual-search';
  search.setAttribute('aria-label', 'Buscar en el manual');
  const back = iconButton('left', 'Volver a la página anterior', () => { if (past.length) show(past.pop(), false); }, { key: 'manual-past' });
  const menu = button('Índice', () => { const on = shell.classList.toggle('index'); menu.setAttribute('aria-expanded', String(on)); }, { className: 'btn small man-menu', icon: 'dots', key: 'manual-index' });
  menu.setAttribute('aria-expanded', 'false');
  const shell = el('div', 'man', el('div', 'man-bar', back, menu, search), nav, main);
  const d = dialog('Manual y glosario', shell, { className: 'manual-dialog', onClose: () => { if (read === show) read = null; } });
  read = show;
  const here = (c) => arrived(app, c);

  const go = (id, section) => id && canGo(app, id) && button(`Llévame allí: ${MANUAL_PLACES[id].name}`, () => {
    const from = PAGES.get(page);
    d.close();
    travel(app, id);
    stepsCard(app, from, section);
  }, { className: 'btn accent man-go', icon: 'route', key: `go:${id}` });

  function drawNav() {
    const item = (id, text, n) => {
      const b = button('', () => show(id), { className: 'man-item', key: `man:${id}` });
      b.append(n ? el('span', 'man-n', String(n)) : '', el('span', '', text));
      if (id === page) b.setAttribute('aria-current', 'page');
      return b;
    };
    const now = PAGES.get(page);
    const fold = (title, open, items) => { const x = el('details', '', el('summary', '', title), ...items); x.open = open; return x; };
    nav.replaceChildren(item('inicio', 'Portada'),
      ...PARTS_OF_MANUAL.map((p) => fold(p.title, now?.item?.part === p.id || (page === 'inicio' && p.id === 'primeros'), CHAPTERS.filter((c) => c.part === p.id).map((c) => item(c.id, c.title, PAGES.get(c.id).number)))),
      fold('Recetas', ['recipe', 'recipes'].includes(now?.type), [item('recetas', 'Todas las recetas'), ...RECIPES.map((r) => item(r.id, r.title))]),
      item('glosario', `Glosario · ${TERMS.length} palabras`));
    nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }

  function show(id, remember = true) {
    if (id !== 'inicio' && !PAGES.has(id)) return;
    if (remember && id !== page) past.push(page);
    page = id;
    app.ui.manualPage = id;
    app.saveUi();
    search.value = '';
    shell.classList.remove('index');
    menu.setAttribute('aria-expanded', 'false');
    draw();
    main.scrollTop = 0;
    main.focus({ preventScroll: true });
  }

  const crumbs = (p) => {
    const parts = [button('Manual', () => show('inicio'), { className: 'man-link' }), ...p.crumbs.map((c, i) => (i === 0 && PAGES.get(c.toLowerCase()) ? button(c, () => show(c.toLowerCase()), { className: 'man-link' }) : el('span', '', c)))];
    const box = el('nav', 'man-crumbs', ...parts.flatMap((x, i) => (i ? [el('span', 'sep', '›'), x] : [x])));
    box.setAttribute('aria-label', 'Dónde estás');
    return box;
  };
  const turn = () => {
    const i = ORDER.indexOf(page);
    const link = (id, word, name) => { const b = button('', () => show(id), { className: 'man-turn', key: `turn:${name}` }); b.append(icon(name, 18), el('span', '', el('small', '', word), el('b', '', id === 'inicio' ? 'Portada' : titleOf(id)))); return b; };
    return el('footer', 'man-foot', i > 0 ? link(ORDER[i - 1], 'Anterior', 'left') : el('span'), i < ORDER.length - 1 ? link(ORDER[i + 1], 'Siguiente', 'right') : el('span'));
  };

  function home() {
    const parts = PARTS_OF_MANUAL.map((p) => {
      const first = CHAPTERS.filter((c) => c.part === p.id);
      const b = button('', () => show(first[0].id), { className: 'man-part', key: `part:${p.id}` });
      b.style.setProperty('--art', `url("${asset(`art/${COVERS[p.id]}.webp`)}")`);
      b.append(el('span', 'man-part-text', el('b', '', p.title), el('span', '', p.desc), el('small', '', `${first.length} capítulos`)));
      return b;
    });
    return [el('header', 'man-hero', el('p', 'man-over', 'Nova DAW'), el('h2', '', 'Todo lo que puedes hacer aquí, explicado despacio'),
      el('p', 'man-lead', 'Para quien toca, canta o tararea y nunca ha usado un estudio en el ordenador. Lee el primer capítulo con la app abierta; el resto, cuando lo necesites.'),
      el('div', 'row-wrap', button('Empezar por el principio', () => show('primera-cancion'), { className: 'btn accent', icon: 'play', key: 'manual-start' }), button('Dónde están las Opciones', () => show('donde-opciones'), { icon: 'gear' }), button('Guía de diez minutos', () => { d.close(); app.run.guide(); }, { icon: 'route', key: 'manual-guide' }))),
    el('div', 'man-parts', ...parts),
    el('div', 'man-duo',
      el('section', '', el('h3', '', 'Recetas para probar hoy'), el('ul', 'man-list', ...['r-coro', 'r-tarareo', 'r-bajo-synthwave', 'r-voz', 'r-terminar'].map((id) => el('li', '', button(titleOf(id), () => show(id), { className: 'man-link' })))), button('Ver las recetas', () => show('recetas'), { className: 'btn small' })),
      el('section', '', el('h3', '', 'Palabras que no hace falta saber'), el('p', 'muted', `Cuando aparezca una palabra rara, púlsala. El glosario explica ${TERMS.length}, con dibujos.`), el('div', 'chips', ...['swing', 'cuantizar', 'hueco-g', 'envolvente', 'inversion', 'lufs'].map((id) => button(titleOf(id), () => show(id), { className: 'chip' }))), button('Abrir el glosario', () => show('glosario'), { className: 'btn small' })))];
  }

  function chapter(p) {
    const c = p.item;
    const w = writer(p);
    return [crumbs(p), el('header', 'man-head', el('span', 'man-big', String(p.number)), el('div', '', el('h2', '', c.title), w.line('p', 'man-lead', c.what))),
      c.check && !here(c) && note(w, 'oops', 'Todavía no', 'clock', 'La versión que tienes abierta aún no trae esta parte. La explicación ya está lista para cuando llegue.'),
      el('p', 'man-when', el('b', '', 'Cuándo usarlo. '), ...w.write(c.when)),
      ...c.sections.map((s) => el('section', 'man-section', el('h3', '', s.t), s.p && w.line('p', '', s.p), picture(s.pic),
        s.steps && el('ol', 'man-steps', ...s.steps.map((x) => w.line('li', '', x))), s.table && table(w, s.table), s.list && el('ul', 'man-list', ...s.list.map((x) => w.line('li', '', x))),
        note(w, 'tip', 'Un truco', 'star', s.tip), note(w, 'oops', 'Error típico', 'warn', s.oops), go(s.go, s)))];
  }

  function recipe(p) {
    const r = p.item;
    const w = writer(p);
    const grid = r.grid && el('div', 'man-grid', ...r.grid.flatMap(([name, bar]) => {
      const cells = el('div', 'man-cells', ...[...bar].map((c, i) => el('i', `${c === 'x' ? 'hit' : c === 'o' ? 'soft' : ''}${i % 4 ? '' : ' beat'}`)));
      cells.setAttribute('role', 'img');
      cells.setAttribute('aria-label', `${name}: pasos ${[...bar].flatMap((c, i) => (c === '.' ? [] : [c === 'o' ? `${i + 1} suave` : String(i + 1)])).join(', ')}`);
      return [el('span', '', name), cells];
    }));
    return [crumbs(p), el('header', 'man-head', el('span', 'man-big art', icon(r.icon, 44)), el('div', '', el('h2', '', r.title), w.line('p', 'man-lead', r.result))),
      el('p', 'man-facts', el('span', '', icon('clock', 16), `${r.minutes} minutos`), el('span', '', icon('check', 16), r.needs)),
      grid, el('ol', 'man-steps', ...r.steps.map((x) => w.line('li', '', x))), note(w, 'tip', 'Escucha', 'wave', r.listen), note(w, 'vary', 'Y ahora prueba', 'dice', r.vary), go(r.go, { t: r.title, steps: r.steps })];
  }

  const recipes = () => [el('header', 'man-head', el('div', '', el('h2', '', 'Recetas'), el('p', 'man-lead', 'Pasos cortos con algo que se oye al final. Haz una con la canción abierta y cámbiala después.'))),
    ...RECIPE_GROUPS.map((g) => el('section', 'man-section', el('h3', '', g), el('div', 'man-cards', ...RECIPES.filter((r) => r.group === g).map((r) => { const b = button('', () => show(r.id), { className: 'man-cardlet', key: `card:${r.id}` }); b.append(icon(r.icon, 26), el('span', '', el('b', '', r.title), el('small', '', `${r.minutes} min. ${r.result}`))); return b; }))))];

  function glossary() {
    const list = TERMS.filter((t) => group === 'todos' || t.group === group);
    const letters = Map.groupBy(list, (t) => t.name[0].normalize('NFD')[0].toUpperCase());
    return [el('header', 'man-head', el('div', '', el('h2', '', 'Glosario'), el('p', 'man-lead', `${TERMS.length} palabras de música y de estudio, con un ejemplo dentro de esta app. Escribe arriba también el nombre en inglés.`))),
      el('div', 'chips man-groups', ...[['todos', 'Todas'], ...TERM_GROUPS].map(([id, name]) => button(name, () => { group = id; draw(); }, { className: 'chip', pressed: group === id, key: `group:${id}` }))),
      ...[...letters].map(([letter, terms]) => el('section', 'man-letter', el('h3', '', letter), el('dl', '', ...terms.flatMap((t) => [el('dt', '', button(t.name, () => show(t.id), { className: 'man-link' }), t.drawing && icon('pencil', 14)), el('dd', '', ...inline(parse(t.text)))]))))];
  }

  function term(p) {
    const t = p.item;
    const w = writer(p);
    const inPages = [...PAGES.values()].filter((x) => x.type !== 'term' && x.item && textsOf(x).some((s) => s.includes(`[[${t.id}]]`) || s.includes(`[[${t.id}|`))).slice(0, 6);
    return [crumbs(p), el('header', 'man-head', el('div', '', el('h2', '', t.name), w.line('p', 'man-lead', t.text))), drawing(t.drawing), note(w, 'here', 'Aquí', 'right', t.here),
      t.links.length > 0 && el('section', 'man-section', el('h3', '', 'Va con'), el('div', 'chips', ...t.links.map((id) => button(titleOf(id), () => show(id), { className: 'chip' })))),
      inPages.length > 0 && el('section', 'man-section', el('h3', '', 'Sale en'), el('ul', 'man-list', ...inPages.map((x) => el('li', '', button(x.title, () => show(x.id), { className: 'man-link' })))))];
  }

  function results(q) {
    const hits = searchManual(q);
    const label = { chapter: 'Capítulo', term: 'Glosario', recipe: 'Receta', recipes: 'Recetas', glossary: 'Glosario' };
    const list = hits.map(({ page: p, text }) => { const b = button('', () => show(p.id), { className: 'man-hit', key: `hit:${p.id}` }); b.append(el('small', '', label[p.type]), el('b', '', p.title), el('span', '', text)); return b; });
    const said = el('p', 'muted', hits.length ? `${hits.length} ${hits.length === 1 ? 'página' : 'páginas'} para «${q}»` : `Nada para «${q}». Prueba con otra palabra: «grabar», «bajo», «volumen».`);
    said.setAttribute('role', 'status');
    return [said, el('div', 'man-hits', ...list)];
  }

  function draw() {
    const q = search.value.trim();
    const p = PAGES.get(page);
    const make = { chapter, recipe, recipes, glossary, term }[p?.type];
    main.replaceChildren(...(q ? results(q) : [...(make ? make(p) : home()), turn()]).filter(Boolean));
    back.disabled = !past.length;
    drawNav();
  }
  search.addEventListener('input', () => { draw(); main.scrollTop = 0; });
  shell.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && e.target === search && search.value) { e.preventDefault(); search.value = ''; return draw(); }
    if (e.target === search && e.key === 'Enter') { e.preventDefault(); main.querySelector('.man-hit')?.click(); }
    if (e.target === search && e.key === 'ArrowDown') { e.preventDefault(); main.querySelector('.man-hit')?.focus(); }
    if (e.target.classList?.contains('man-hit') && ['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); (e.key === 'ArrowDown' ? e.target.nextElementSibling : e.target.previousElementSibling ?? search)?.focus(); }
    if (e.altKey && e.key === 'ArrowLeft' && past.length) { e.preventDefault(); show(past.pop(), false); }
  });
  draw();
  if (matchMedia('(min-width: 861px)').matches) search.focus(); else main.focus({ preventScroll: true });
}
