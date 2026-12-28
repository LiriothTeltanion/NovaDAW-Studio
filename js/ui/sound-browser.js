// The sounds of an instrument, over its window: covers, words, favourites and a listen before choosing. Its second
// page makes new ones: invent, push the sound in a direction and mix it with another.
import { SYNTHS, synthOfEngine } from '../engines.js';
import { TAGS } from '../banks/kit.js';
import { blend, canBlend, DIRECTIONS, dress, steer } from '../evolve.js';
import { presetOf } from '../genres.js';
import { trackOf } from '../project.js';
import { applySound, balance, demoOf, invent, ownPreset, ownSound, ownSounds, saveOwn, soundName, soundsOf } from '../soundlab.js';
import { CAT_OF_KIND, CATS } from '../sounds.js';
import { matches, tagsOf } from '../soundtags.js';
import { button, el, fmt, iconButton, redraw, segmented, select, slider } from './controls.js';
import { soundCover } from './sound-cover.js';

const covers = new Map();
/** Covers are drawn once; a card gets a copy when the same sound is on screen twice. */
export function coverOf(id, sound, size = 72) {
  const key = `${id}:${sound.name}:${size}`;
  let c = covers.get(key);
  if (!c) covers.set(key, (c = soundCover(id, sound, size)));
  if (!c.isConnected) return c;
  const twin = c.cloneNode();
  twin.getContext('2d').drawImage(c, 0, 0);
  return twin;
}
const favourites = (app) => (Array.isArray(app.ui.favSounds) ? app.ui.favSounds : []);
export function toggleFavourite(app, id) {
  const list = favourites(app);
  app.ui.favSounds = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
  app.saveUi();
}
/** What the browser and the header need of the sound a track plays, tuned by hand or not. */
export function soundNow(app, t) {
  const own = ownSound(app.ui, t.preset);
  const known = own ?? presetOf(t.preset);
  return { name: known?.name ?? 'Ajustado a mano', cat: known?.cat ?? (t.kind === 'voice' ? 'voz' : CAT_OF_KIND[t.kind] ?? 'lead'), tags: known?.tags, desc: known?.desc, synth: t.synth };
}

/** `ctx` is the one of the window. Returns { node, open, close, isOpen, render }. */
export function soundBrowser(app, ctx) {
  const view = { open: false, page: 'sonidos', text: '', tags: [], cat: '', fav: false, from: null, other: '', x: 0.5, base: null, steps: [], busy: false, hearing: null };
  const node = el('div', 'browser');
  node.hidden = true;
  node.setAttribute('role', 'region');
  node.setAttribute('aria-label', 'Sonidos del instrumento');
  const instrument = () => synthOfEngine(ctx.track().synth.engine);
  const engine = () => SYNTHS[instrument()].engine;

  /** Every sound of the instrument, own ones first: [id, sound]. */
  const all = () => [...ownSounds(app.ui).filter((x) => (x.synth.engine ?? 'subtractive') === engine()).map((x) => [ownPreset(x), x]), ...soundsOf(instrument()).flatMap(([, list]) => list)];

  async function hear(id, sound) {
    if (view.hearing === id) { view.hearing = null; app.preview(null); return render(); }
    view.hearing = id;
    render();
    const over = () => { if (view.hearing === id) { view.hearing = null; render(); } };
    try { if (!(await app.preview(demoOf(sound), over, { range: { start: 0, end: demoOf(sound).steps }, loops: 1 }))) over(); } catch (err) { over(); app.status(`No se pudo escuchar: ${err.message}`, 'bad'); }
  }
  function choose(id) {
    ctx.commit('Cambiar sonido', (t) => applySound(t, id, app.ui));
    ctx.hear(undefined, 0.9);
  }

  // ---------- page one: the sounds ----------

  function card([id, sound]) {
    const on = ctx.track().preset === id;
    const fav = favourites(app).includes(id);
    const main = button('', () => choose(id), { className: 'card-main', pressed: on, key: `card:${id}`, label: `${sound.name}. ${sound.desc ?? tagsOf(sound).join(', ')}`, title: sound.desc });
    main.append(coverOf(id, sound), el('span', 'card-text', el('b', '', sound.name), el('small', '', sound.desc ?? CATS[sound.cat] ?? ''), el('span', 'card-tags', ...tagsOf(sound).slice(0, 3).map((x) => el('i', '', x)))));
    return el('article', `card${on ? ' on' : ''}${view.hearing === id ? ' hearing' : ''}`, main,
      iconButton(view.hearing === id ? 'stop' : 'play', view.hearing === id ? 'Parar' : `Escuchar «${sound.name}» sin ponerlo`, () => hear(id, sound), { className: 'btn icon-btn card-play', key: `hear:${id}` }),
      iconButton('heart', fav ? `Quitar «${sound.name}» de favoritos` : `«${sound.name}» a favoritos`, () => { toggleFavourite(app, id); render(); }, { className: 'btn icon-btn card-fav', pressed: fav, key: `fav:${id}` }));
  }
  function sounds() {
    const list = all();
    const cats = Object.entries(CATS).filter(([cat]) => list.some(([, s]) => s.cat === cat));
    const used = new Set(list.flatMap(([, s]) => tagsOf(s)));
    const shown = list.filter(([id, s]) => (!view.cat || s.cat === view.cat) && (!view.fav || favourites(app).includes(id)) && matches(s, view));
    const search = el('input', 'search');
    Object.assign(search, { type: 'search', placeholder: 'Busca por nombre o carácter', value: view.text });
    search.setAttribute('aria-label', 'Buscar un sonido');
    search.dataset.key = 'browser-search';
    search.addEventListener('input', () => { view.text = search.value; render(); });
    search.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    const chip = (text, on, run, key) => button(text, () => { run(); render(); }, { className: 'chip', pressed: on, key: `chip:${key}` });
    const tag = (x) => chip(x, view.tags.includes(x), () => { view.tags = view.tags.includes(x) ? view.tags.filter((y) => y !== x) : [...view.tags, x]; }, x);
    const side = el('div', 'browser-side', search,
      el('div', 'chips', chip('Favoritos', view.fav, () => { view.fav = !view.fav; }, 'fav'), ...(cats.length > 1 ? cats.map(([cat, name]) => chip(name, view.cat === cat, () => { view.cat = view.cat === cat ? '' : cat; }, cat)) : [])),
      ...Object.entries(TAGS).map(([name, tags]) => { const own = tags.filter((x) => used.has(x)); return own.length > 0 && el('div', 'chip-box', el('h4', '', name), el('div', 'chips', ...own.map(tag))); }),
      (view.tags.length > 0 || view.cat || view.fav || view.text) && button('Quitar filtros', () => { Object.assign(view, { tags: [], cat: '', fav: false, text: '' }); render(); }, { className: 'btn small', key: 'chip-none' }));
    side.dataset.scroll = 'browser-side';
    const grid = el('div', 'cards', ...shown.map(card), !shown.length && el('p', 'hint', view.fav && !favourites(app).length ? 'Aún no tienes favoritos. Pulsa el corazón de un sonido.' : 'Ningún sonido cumple todo eso. Quita algún filtro.'));
    grid.dataset.scroll = 'cards';
    // Arrows walk the cards; Enter puts the sound.
    grid.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      const cards = [...grid.querySelectorAll('.card-main')];
      const i = cards.indexOf(document.activeElement);
      if (i < 0) return;
      e.preventDefault();
      e.stopPropagation();
      cards[Math.min(cards.length - 1, Math.max(0, i + d))].focus();
    });
    return el('div', 'browser-page', side, el('div', 'browser-main', el('p', 'muted count', `${shown.length} de ${list.length} sonidos`), grid));
  }

  // ---------- page two: making new ones ----------

  /** Put a new sound on the track at the loudness of its family, and keep the step to come back to. */
  async function put(label, name, synth, cat) {
    if (view.busy || !synth) return;
    view.busy = true;
    render();
    const id = ctx.track().id;
    const was = { name: view.name ?? soundNow(app, ctx.track()).name, synth: structuredClone(ctx.track().synth), preset: ctx.track().preset, amp: ctx.track().fx.amp };
    try {
      if ((synth.engine ?? 'subtractive') !== 'guitar') synth.level = await balance(synth, cat);
      if (!trackOf(app.project, id)) return;
      view.steps = [was, ...view.steps].slice(0, 8);
      view.name = name;
      ctx.commit(label, (t) => { t.synth = { ...synth, octave: t.synth.octave ?? 0 }; t.preset = null; });
      ctx.hear(undefined, 0.9);
    } catch (err) { app.status(`No salió: ${err.message}`, 'bad'); } finally { view.busy = false; render(); }
  }
  const catNow = () => engine() === 'vocal' ? 'voz' : view.make ?? soundNow(app, ctx.track()).cat;
  function inventHere() {
    const cat = catNow();
    const { name, synth } = invent(cat, Math.random, engine());
    return put('Inventar un sonido', name, dress(synth, cat), cat);
  }
  function maker() {
    const t = ctx.track();
    const cat = catNow();
    const now = soundNow(app, t);
    const fits = engine() === 'vocal' ? { voz: 'Voces' } : CATS;
    const others = all().filter(([id, s]) => id !== t.preset && canBlend(t.synth, s.synth));
    const more = ['neon', 'pliegue', 'prisma', 'madera', 'niebla', 'operador'].includes(engine()) ? Object.entries(SYNTHS).filter(([id, s]) => id !== instrument() && ['neon', 'pliegue', 'prisma', 'madera', 'niebla', 'operador'].includes(s.engine)).map(([id, s]) => ({ group: `${s.name} (en dos capas de Horizonte)`, options: soundsOf(id).flatMap(([, x]) => x).map(([k, p]) => [k, p.name]) })) : [];
    const find = (id) => ownSound(app.ui, id) ?? presetOf(id);
    if (!find(view.other)) view.other = others[0]?.[0] ?? '';
    const other = find(view.other);
    const push = ([way, name, sign]) => button(name, () => put(`${name}`, view.name ?? now.name, steer(ctx.track().synth, way, sign), cat), { className: 'btn way', key: `way:${name}`, disabled: view.busy });
    const pairs = []; for (let i = 0; i < DIRECTIONS.length; i += 2) pairs.push(el('div', 'way-pair', push(DIRECTIONS[i + 1]), el('i', 'way-line'), push(DIRECTIONS[i])));
    const mix = slider({ label: 'Parte del segundo sonido', min: 0, max: 1, value: view.x, format: fmt.pct, key: 'mix-x', onInput: (x) => { view.x = x; } });
    const steps = view.steps.map((x, i) => button(x.name, () => { view.steps = view.steps.slice(i + 1); view.name = x.name; ctx.commit('Volver a un sonido anterior', (y) => { y.synth = structuredClone(x.synth); y.preset = x.preset; y.fx.amp = x.amp; }); ctx.hear(undefined, 0.9); }, { className: 'chip', key: `step:${i}` }));
    const page = el('div', 'browser-page maker',
      el('section', 'make-box', el('h4', '', 'Ahora suena'), el('div', 'make-now', coverOf(`now:${JSON.stringify(t.synth).length}`, { ...now, name: t.preset ? now.name : view.name ?? now.name }, 96), el('div', '', el('b', '', t.preset ? now.name : view.name ?? now.name), el('div', 'chips flat', ...tagsOf({ ...now, tags: t.preset ? now.tags : undefined }).map((x) => el('i', '', x))),
        el('div', 'row', button('Escuchar', () => hear('now', { ...now, synth: t.synth, fx: { amp: t.fx.amp } }), { className: 'btn small', icon: view.hearing === 'now' ? 'stop' : 'play', key: 'now-hear' }), !t.preset && button('Guardar como mío', () => { const s = saveOwn(app.ui, ctx.track(), view.name ?? 'Sonido nuevo', cat); ctx.commit('Guardar un sonido', (y) => { y.preset = ownPreset(s); }); app.saveUi(); app.status(`«${s.name}» está en tus sonidos.`, 'good'); }, { className: 'btn small', icon: 'heart', key: 'now-save' })))),
      steps.length > 0 && el('div', 'make-steps', el('span', 'muted', 'Volver a:'), ...steps)),
      el('section', 'make-box', el('h4', '', `Inventar con ${SYNTHS[instrument()].name}`), el('p', 'hint', 'Sale otro sonido de la familia que elijas, con vida propia y sus efectos.'), el('div', 'row', select({ label: 'Familia', key: 'make-cat', options: Object.entries(fits), value: cat, onChange: (v) => { view.make = v; render(); } }), button(view.busy ? 'Preparando…' : 'Inventar', inventHere, { className: 'btn accent', icon: 'dice', key: 'make-invent', disabled: view.busy }))),
      el('section', 'make-box', el('h4', '', 'Llévalo hacia…'), el('p', 'hint', 'Cada pulsación da un paso. El volumen se iguala solo.'), ...pairs),
      other && el('section', 'make-box', el('h4', '', 'Mezclar dos sonidos'), el('div', 'mix-pair', coverOf('mix-a', { ...now }, 72), el('div', 'mix-mid', select({ label: 'Con', key: 'mix-with', options: [{ group: SYNTHS[instrument()].name, options: others.map(([id, s]) => [id, s.name]) }, ...more], value: view.other, onChange: (v) => { view.other = v; render(); } }), mix), coverOf(view.other, other, 72)),
        button(view.busy ? 'Preparando…' : 'Mezclar', () => put('Mezclar dos sonidos', `${now.name.split(' ')[0]} + ${other.name}`.slice(0, 40), blend(ctx.track().synth, presetOf(view.other) ? sound(view.other) : other.synth, view.x), cat), { className: 'btn accent', icon: 'synth', key: 'mix-go', disabled: view.busy })));
    page.dataset.scroll = 'maker';
    return page;
  }
  /** A factory sound with every setting in place, as a track would hold it. */
  const sound = (id) => { const t = structuredClone({ ...ctx.track(), octave: 0 }); return applySound(t, id, app.ui).synth; };

  function render() {
    if (!view.open) return;
    if (!ctx.track()) return;
    redraw(node, el('header', 'browser-head', segmented([['sonidos', 'Sonidos', 'folder'], ['crear', 'Crear', 'dice']], view.page, (v) => { view.page = v; render(); }, 'Qué hacer con los sonidos'), el('span', 'spacer'), iconButton('close', 'Volver al instrumento', close, { key: 'browser-close' })), view.page === 'crear' ? maker() : sounds());
  }
  function open(page = view.page) { Object.assign(view, { open: true, page }); node.hidden = false; render(); node.querySelector('.card.on .card-main, .search, .btn')?.focus({ preventScroll: true }); }
  function close() { view.open = false; node.hidden = true; if (view.hearing) app.preview(null); view.hearing = null; ctx.node.querySelector('[data-key^="plug-browse"]')?.focus(); }
  node.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  return { node, open, close, render, toggle: () => (view.open ? close() : open()), get isOpen() { return view.open; } };
}
