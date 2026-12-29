// «Atlas de la música»: a map and a timeline of styles, instruments, scales, rhythms and methods, a composer that uses them and cards for getting unstuck.
import { INSTRUMENTS } from '../atlas/instruments.js';
import { PLACES, REGIONS } from '../atlas/places.js';
import { LEVELS, levelOf } from '../atlas/sources.js';
import { STYLES } from '../atlas/styles.js';
import { atlasCard, hueOf, itemOf, KINDS, pictureOf, subtitle } from './atlas-card.js';
import { composePanel } from './atlas-compose.js';
import { deckPanel } from './atlas-deck.js';
import { aliveIn, atlasMap, childrenOf, rootsOf, timeline, yearText } from './atlas-map.js';
import { button, dialog, el, iconButton, segmented } from './controls.js';
import { icon } from './icons.js';

const TABS = [['explorar', 'Explorar', 'route'], ['componer', 'Componer', 'spark'], ['cartas', 'Cartas', 'dice']];
const fold = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const searchable = new WeakMap();
const textOf = (kind, x) => { if (!searchable.has(x)) searchable.set(x, fold([x.name, x.english, subtitle(kind, x), x.place && REGIONS[PLACES[x.place][3]].name, x.role, x.mood, x.what].filter(Boolean).join(' '))); return searchable.get(x); };

export function atlasDialog(app, { tab = 'explorar', open = null } = {}) {
  if (open && !(KINDS[open.kind] && itemOf(open.kind, open.id))) open = null;
  const s = { tab, kind: 'style', query: '', region: '', place: '', year: null, favs: false, shown: open ?? { kind: 'style', id: STYLES[Math.floor(Math.random() * STYLES.length)].id }, hearing: null, sheet: false };
  let asked = 0;
  let gone = false;
  const d = dialog('Atlas de la música', '', { className: 'atlas', onClose: () => { gone = true; clock.stop(); stop(); } });

  // ---------- favourites and sound ----------

  const favs = () => app.ui.atlas?.fav ?? [];
  const c = {
    app,
    isFav: (key) => favs().includes(key),
    toggleFav(key) { app.ui.atlas = { ...app.ui.atlas, fav: c.isFav(key) ? favs().filter((x) => x !== key) : [key, ...favs()].slice(0, 400) }; app.saveUi(); if (s.favs) drawList(); },
    open(kind, id) { s.shown = { kind, id }; s.sheet = true; if (s.tab !== 'explorar') setTab('explorar'); if (s.kind !== kind) { s.kind = kind; s.place = ''; drawList(); } drawCard(true); },
    compose(want) { setTab('componer'); panels.componer().set(want); },
    close: () => d.close(),
    stop,
    done(text) { note(text); app.status(text, 'good'); },
    async hear(key, make, onStart, onEnd) {
      if (s.hearing?.key === key) return stop();
      stop();
      const turn = ++asked;
      s.hearing = { key, state: 'wait', onEnd };
      paintHearing();
      await new Promise((r) => { setTimeout(r, 30); }); // the button says «Preparando» before the work starts
      try {
        const e = make();
        const on = await app.preview(e.project, () => { if (turn === asked) finish(); }, { range: e.range, loops: 1 });
        if (turn !== asked || gone) { if (gone) app.preview(null); return; }
        if (!on) return finish();
        s.hearing.state = 'on';
        s.hearing.seconds = ((e.range.end - e.range.start) * 15) / e.project.bpm;
        paintHearing();
        onStart?.(e);
      } catch (e) { if (turn === asked) { finish(); note(`No se ha podido preparar el sonido: ${e.message}`); } }
    },
  };
  function finish() { const was = s.hearing; s.hearing = null; was?.onEnd?.(); if (!gone) paintHearing(); }
  function stop() { if (!s.hearing) return; asked++; app.preview(null); finish(); }
  function paintHearing() {
    for (const b of d.node.querySelectorAll('[data-hear]')) {
      const mine = b.dataset.hear === s.hearing?.key ? s.hearing : null;
      b.dataset.state = mine?.state ?? '';
      b.style.setProperty('--len', `${mine?.seconds ?? 0}s`);
      b.replaceChildren(icon(mine ? 'stop' : 'play', 18), el('span', '', mine?.state === 'wait' ? 'Preparando…' : mine ? 'Parar' : 'Escuchar'));
    }
  }
  const toast = el('div', 'at-toast');
  toast.setAttribute('role', 'status');
  let hide = 0;
  function note(text) { toast.textContent = text; toast.classList.add('in'); clearTimeout(hide); hide = setTimeout(() => toast.classList.remove('in'), 6500); }

  // ---------- explore ----------

  const map = atlasMap({ onPlace(place) { s.place = s.place === place ? '' : place; s.region = ''; const first = results()[0]; drawList(); if (s.place && first) { s.shown = { kind: s.kind, id: first.id }; drawCard(false); } } });
  const clock = timeline({ onStyle: (id) => c.open('style', id), onYear(year) {
    // Time runs over the whole world, not over the place of the open card.
    if (s.year === null && year !== null) map.focus(null, { move: true });
    s.year = year;
    light();
    const now = s.kind === 'style' ? `${year === null}${results().map((x) => x.id)}` : '';
    if (now !== s.listed) { s.listed = now; drawList(false); }
    const chip = filters.querySelector('.at-year');
    if (chip) chip.firstChild.textContent = yearText(year);
  } });
  const list = el('div', 'at-list');
  const side = el('aside', 'at-side');
  const cardBox = el('aside', 'at-card');
  const kinds = el('div', 'at-kinds');
  const filters = el('div', 'at-filters');
  const search = el('input', 'control at-search');
  Object.assign(search, { type: 'search', placeholder: 'Busca: kora, vals, cuarto de tono…', autocomplete: 'off', spellcheck: false });
  search.setAttribute('aria-label', 'Buscar en el atlas');
  search.addEventListener('input', () => {
    s.query = search.value;
    s.place = '';
    // Looking for something of another kind brings its kind to the front.
    if (s.query.trim().length > 2 && !results().length) { const k = Object.keys(KINDS).find((kind) => results(kind).length); if (k) s.kind = k; }
    drawList();
  });
  side.append(el('div', 'at-find', icon('search', 17), search), kinds, filters, list);
  const see = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) { see.unobserve(e.target); const { kind, id } = e.target.dataset; e.target.querySelector('.at-thumb').replaceChildren(pictureOf(kind, itemOf(kind, id), true)); } }, { root: list, rootMargin: '260px' });

  function results(kind = s.kind) {
    const words = fold(s.query).split(/\s+/).filter(Boolean);
    return KINDS[kind].list.filter((x) => {
      if (s.favs && !c.isFav(`${kind}:${x.id}`)) return false;
      if (s.place && x.place !== s.place) return false;
      if (s.region && (!x.place || PLACES[x.place][3] !== s.region)) return false;
      if (kind === 'style' && s.year !== null && !(x.from <= s.year && x.to >= s.year)) return false;
      return words.every((w) => textOf(kind, x).includes(w));
    });
  }
  function light() { map.lit(s.year === null || s.kind !== 'style' ? null : new Set(aliveIn(s.year).map((x) => x.place))); }

  function drawList(reset = true) {
    const found = results();
    kinds.replaceChildren(...Object.entries(KINDS).map(([id, k]) => {
      const b = button(k.many, () => { s.kind = id; s.place = ''; drawList(); }, { className: 'at-kind', pressed: s.kind === id, icon: k.icon, key: `kind:${id}` });
      b.append(el('small', '', String(s.query || s.region || s.favs || s.place ? results(id).length : k.list.length)));
      return b;
    }));
    const regions = el('select', 'control');
    regions.setAttribute('aria-label', 'Parte del mundo');
    regions.append(...[['', 'Todo el mundo'], ...Object.entries(REGIONS).map(([id, r]) => [id, r.name])].map(([v, t]) => { const o = el('option', '', t); o.value = v; o.selected = v === s.region; return o; }));
    regions.addEventListener('change', () => { s.region = regions.value; s.place = ''; drawList(); });
    const era = s.year !== null && s.kind === 'style' && button(yearText(s.year), () => { clock.stop(); clock.setYear(null); }, { className: 'atc-chip at-year', title: 'Volver a todas las épocas' });
    era && era.append(icon('close', 13));
    filters.replaceChildren(...[era, s.place ? button(PLACES[s.place][0], () => { s.place = ''; drawList(); map.focus(null); }, { className: 'atc-chip', icon: 'close', title: 'Volver a todo el mundo' }) : regions, iconButton('heart', s.favs ? 'Ver todas las fichas' : 'Ver solo tus favoritos', () => { s.favs = !s.favs; drawList(); }, { pressed: s.favs })].filter(Boolean));
    see.disconnect();
    list.replaceChildren(...(found.length ? found.map((x) => {
      const b = el('button', 'at-row', el('span', 'at-thumb'), el('span', 'at-row-text', el('b', '', x.name), el('small', '', subtitle(s.kind, x))), el('i', `atc-level ${levelOf(s.kind, x)}`));
      // Rows outside the view are not laid out, so their text does not reach a screen reader by itself.
      b.setAttribute('aria-label', `${x.name}. ${subtitle(s.kind, x)}`);
      b.type = 'button';
      b.lastChild.title = LEVELS[levelOf(s.kind, x)].name;
      Object.assign(b.dataset, { kind: s.kind, id: x.id });
      b.style.setProperty('--hue', hueOf(s.kind, x));
      b.setAttribute('aria-current', s.shown.kind === s.kind && s.shown.id === x.id);
      b.addEventListener('click', () => { s.shown = { kind: s.kind, id: x.id }; s.sheet = true; drawCard(true); });
      see.observe(b);
      return b;
    }) : [el('p', 'at-none', s.favs ? 'Aún no has guardado ninguna ficha de este tipo. Pulsa el corazón de una y la tendrás aquí.' : 'No hay fichas que cumplan todo eso. Prueba con otra palabra o con todo el mundo.')]));
    if (reset) list.scrollTop = 0;
    const places = new Map();
    for (const x of s.year !== null && s.kind === 'style' ? STYLES : found) if (x.place) places.set(x.place, (places.get(x.place) ?? 0) + 1);
    if (reset) map.show(places);
    light();
  }
  function drawCard(move) {
    const { kind, id } = s.shown;
    const x = itemOf(kind, id);
    stop();
    const card = atlasCard(c, kind, x);
    cardBox.replaceChildren(iconButton('close', 'Cerrar la ficha', () => { s.sheet = false; view.dataset.sheet = ''; list.querySelector('[aria-current="true"]')?.focus(); }, { className: 'btn icon-btn at-back' }), card);
    cardBox.scrollTop = 0;
    view.dataset.sheet = s.sheet ? 'on' : '';
    for (const b of list.querySelectorAll('.at-row')) { const on = b.dataset.kind === kind && b.dataset.id === id; b.setAttribute('aria-current', on); if (on) b.scrollIntoView({ block: 'nearest' }); }
    clock.mark(kind === 'style' ? id : null);
    if (x.place) map.focus(x.place, { move, text: x.name, ...(kind === 'style' && { from: rootsOf(x).map((r) => r.place), to: childrenOf(id).map((r) => r.place) }) });
    else map.focus(null, { move });
  }
  const explore = el('section', 'at-explore', side, el('div', 'at-world', map.node, clock.node), cardBox);

  // ---------- shell ----------

  const made = {};
  const panels = {
    explorar: () => ({ node: explore }),
    componer: () => (made.componer ??= composePanel(c)),
    cartas: () => (made.cartas ??= deckPanel(c)),
  };
  const tabs = el('nav', 'at-tabs');
  const stage = el('div', 'at-stage');
  const view = el('div', 'at', stage, toast);
  d.node.querySelector('.dialog-head h2').after(tabs);
  function setTab(id) {
    if (s.tab !== id) stop();
    s.tab = id;
    clock.stop();
    tabs.replaceChildren(segmented(TABS, id, setTab, 'Partes del atlas'));
    const p = panels[id]();
    p.refresh?.();
    stage.replaceChildren(p.node);
    view.dataset.tab = id;
    d.node.dataset.tab = id;
  }
  d.fill(view);
  setTab(s.tab);
  if (open) s.kind = open.kind;
  drawList();
  drawCard(true);
  tabs.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  return d;
}
/** How much the atlas holds, for the texts of the studio. */
export const atlasSize = () => ({ instruments: INSTRUMENTS.length, styles: STYLES.length });
