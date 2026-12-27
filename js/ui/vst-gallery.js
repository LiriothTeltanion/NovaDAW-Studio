// Gallery of the VST3 plugins installed on this computer, each one with the picture of its real window.
import { statusOf, usable } from '../vst/words.js';
import { asset } from '../assets.js';
import { askFolder, forgetFolder, takePicture } from '../vst/client.js';
import { trackOf } from '../project.js';
import { button, dialog, el, iconButton, redraw, segmented, select } from './controls.js';
import { icon } from './icons.js';
import { addTrack } from './tools.js';
import { listNote, makerColor, pluginArt } from './vst.js';

const KIND = { instrument: 'Instrumento', effect: 'Efecto' };
const plain = (v) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Plugins that match what is written and the chosen filters. */
export function filterPlugins(plugins, { text = '', kind = 'all', maker = '', favourites = [] } = {}) {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return plugins.filter((x) => (kind === 'all' || (kind === 'favourite' ? favourites.includes(x.id) : x.kind === kind))
    && (!maker || x.vendor === maker)
    && words.every((w) => plain(`${x.name} ${x.vendor} ${KIND[x.kind]}`).includes(w)))
    .sort((a, b) => favourites.includes(b.id) - favourites.includes(a.id) || a.name.localeCompare(b.name, 'es', { numeric: true }));
}

/** Sentence at the top: how many there are and how many work. */
export function countPlugins(plugins, broken = []) {
  const total = plugins.length + broken.length;
  const works = plugins.filter((x) => x.status === 'ready').length;
  const choose = plugins.filter((x) => ['empty', 'silent'].includes(x.status)).length;
  const setup = plugins.filter((x) => x.status === 'setup').length;
  return `${total} ${total === 1 ? 'plugin encontrado' : 'plugins encontrados'} · ${works} ${works === 1 ? 'funciona' : 'funcionan'}${choose ? ` · ${choose} ${choose === 1 ? 'espera' : 'esperan'} que elijas un sonido` : ''}${setup ? ` · ${setup} por activar` : ''}${total - works - choose - setup ? ` · ${total - works - choose - setup} con problemas` : ''}`;
}

export function vstGallery(app) {
  const { vst } = app;
  const view = { text: '', kind: 'all', maker: '', folders: false };
  const favourites = () => (Array.isArray(app.ui.vstFavourites) ? app.ui.vstFavourites : []);
  const body = el('div', 'vst-gallery');
  const stop = new AbortController();
  const shooting = { id: null, tried: new Set(), timer: null, paused: false, job: null };
  const unwatch = vst.watch(() => draw());
  const d = dialog('Mis VST', body, { className: 'wide vst-dialog', onClose() { stop.abort(); clearTimeout(shooting.timer); unwatch(); } });

  // ---------- pictures, one by one and only in silence ----------

  async function shoot(plugin) {
    shooting.id = plugin.id;
    shooting.tried.add(plugin.id);
    shooting.job = new AbortController();
    draw();
    try {
      const answer = await takePicture(plugin.id, AbortSignal.any([stop.signal, shooting.job.signal]));
      Object.assign(vst.find(plugin.id) ?? {}, { picture: answer.picture, noPicture: !answer.picture, noWindow: Boolean(answer.noWindow), ...(answer.setup ? { status: 'setup' } : {}) });
    } catch (err) {
      if (shooting.job.signal.aborted) shooting.tried.delete(plugin.id); // music started: later
      else if (!stop.signal.aborted) Object.assign(vst.find(plugin.id) ?? {}, { noPicture: true, pictureError: err.message });
    }
    shooting.id = null;
    if (!stop.signal.aborted) { draw(); plan(); }
  }
  function plan() {
    clearTimeout(shooting.timer);
    if (stop.signal.aborted) return;
    shooting.timer = setTimeout(() => {
      if (app.playing) shooting.job?.abort();
      const next = !app.playing && !shooting.paused && !shooting.id && !vst.list.scanning && filterPlugins(vst.list.plugins, { ...view, favourites: favourites() }).find((x) => !x.picture && !x.noPicture && usable(x) && !shooting.tried.has(x.id));
      if (next) shoot(next);
      else plan();
    }, 600);
  }

  // ---------- actions ----------

  function favourite(id) {
    app.ui.vstFavourites = favourites().includes(id) ? favourites().filter((x) => x !== id) : [...favourites(), id];
    app.saveUi();
    draw();
  }
  function done(track) {
    d.close();
    app.sel.track = track;
    app.setUi({ dockTab: 'sound', dockOpen: true });
  }
  function onNewTrack(x) {
    const id = addTrack(app, x.kind === 'effect' ? 'audio' : 'keys');
    app.commit('Nombre de la pista', (p) => { trackOf(p, id).name = x.name.slice(0, 40); });
    use(x, id);
  }
  function use(x, id) {
    const t = trackOf(app.project, id);
    if (x.kind === 'effect') vst.addEffect(id, x);
    else vst.setInstrument(id, x);
    done(id);
    const where = t.name.startsWith(x.name) ? `${x.name} ya tiene su pista.` : `${x.name} está en ${t.name}.`;
    const [, , todo] = statusOf(x);
    app.status(todo ? `${where} ${todo}` : where, 'good');
  }

  // ---------- drawing ----------

  function card(x) {
    const loved = favourites().includes(x.id);
    const t = trackOf(app.project, app.sel.track);
    const fits = usable(x) && (x.kind === 'effect' || (t?.type === 'synth' && t.synth.engine !== 'vocal'));
    const [words, tone, todo] = statusOf(x);
    const chip = el('p', 'vst-status', words);
    chip.dataset.kind = tone;
    const art = pluginArt(x, 'card');
    if (shooting.id === x.id) art.append(el('span', 'vst-shooting', 'Fotografiando su ventana…'));
    const more = [
      todo && el('p', 'vst-detail', todo),
      ['bad', 'warn'].includes(tone) && x.detail && el('p', 'vst-detail', x.detail),
      x.noPicture && !x.noWindow && el('p', 'vst-detail', `No pude ver su ventana.`, ' ', button('Probar otra vez', () => { delete x.noPicture; if (!shooting.id) shoot(x); }, { className: 'vst-link', key: `shot:${x.id}`, disabled: Boolean(shooting.id) || app.playing })),
    ];
    const node = el('article', 'vst-card', art, el('div', 'vst-card-text',
      el('div', 'vst-card-head', el('h3', '', x.name), button('', () => favourite(x.id), { className: 'btn icon-btn vst-heart', icon: 'heart', pressed: loved, key: `fav:${x.id}`, label: `${loved ? 'Quitar de favoritos' : 'Añadir a favoritos'}: ${x.name}`, title: loved ? 'Quitar de favoritos' : 'Añadir a favoritos' })),
      el('p', 'vst-maker', `${x.vendor || 'Sin fabricante'} · ${KIND[x.kind]}${x.version ? ` · ${x.version}` : ''}`), chip, ...more,
      el('div', 'vst-actions',
        button('En una pista nueva', () => onNewTrack(x), { className: 'btn small accent', icon: 'plus', key: `new:${x.id}`, disabled: !usable(x) }),
        button(x.kind === 'effect' ? `Añadir a ${t.name}` : `Usar en ${t.name}`, () => use(x, t.id), { className: 'btn small', key: `use:${x.id}`, disabled: !fits, title: fits ? undefined : 'Elige antes una pista de instrumento.' }),
        !x.noWindow && button('Abrir su ventana', () => look(vst.openWindow, x), { className: 'btn small', icon: 'pencil', key: `open:${x.id}`, disabled: !usable(x) }),
        button(x.noWindow ? 'Abrir sus mandos' : 'Mandos', () => { d.close(); look(vst.openControls, x); }, { className: 'btn small', icon: 'sliders', key: `knobs:${x.id}`, disabled: !usable(x), title: 'Todos sus controles, en una ventana de Nova DAW.' }))));
    node.style.setProperty('--c', makerColor(x.vendor));
    node.setAttribute('aria-label', x.name);
    return node;
  }
  const look = (open, x) => open(mine(x)?.owner ?? { track: null, uid: null }, mine(x)?.ref ?? { id: x.id, name: x.name, vendor: x.vendor, state: null });
  /** Where the selected track already has this plugin. */
  function mine(x) {
    const t = trackOf(app.project, app.sel.track);
    if (t?.synth?.engine === 'vst' && t.synth.vst?.id === x.id) return { ref: t.synth.vst, owner: { track: t.id, uid: null } };
    const fx = t?.vstfx?.find((y) => y.id === x.id);
    return fx ? { ref: fx, owner: { track: t.id, uid: fx.uid } } : null;
  }
  const brokenCard = (x) => {
    const chip = el('p', 'vst-status', statusOf(x)[0]);
    chip.dataset.kind = 'bad';
    return el('article', 'vst-card broken', pluginArt({ name: x.name, vendor: '' }, 'card'), el('div', 'vst-card-text', el('h3', '', x.name), chip, x.detail && el('p', 'vst-detail', x.detail)));
  };

  const search = document.createElement('input');
  Object.assign(search, { type: 'search', className: 'text', placeholder: 'Buscar por nombre o fabricante', maxLength: 60 });
  search.setAttribute('aria-label', 'Buscar un plugin');
  search.dataset.key = 'vst-search';
  search.addEventListener('input', () => { view.text = search.value; draw(); });

  function folders() {
    const add = async () => {
      app.status('Elige la carpeta en la ventana de Windows que se acaba de abrir.');
      try {
        const answer = vst.take(await askFolder());
        app.status(answer.added ? `Busco plugins también en «${answer.added}».` : 'No se añadió ninguna carpeta.', answer.added ? 'good' : 'info');
      } catch (err) { app.status(err.message, 'bad'); }
    };
    return el('div', 'vst-folders', el('p', 'hint', 'Además de las carpetas normales de VST3 de Windows, busco en:'),
      ...vst.list.folders.map((f, i) => el('div', 'vst-folder', el('code', '', f), iconButton('trash', `Dejar de buscar en ${f}`, () => forgetFolder(i).then(vst.take, (err) => app.status(err.message, 'bad')), { key: `folder:${i}` }))),
      !vst.list.folders.length && el('p', 'hint', 'Ninguna más por ahora.'),
      button('Añadir una carpeta', add, { className: 'btn small', icon: 'folder', key: 'folder-add' }));
  }

  /** Without the helper there are still thirteen synthesizers, a drum kit and the recorded players. */
  function elsewhere() {
    const link = el('a', 'btn small', 'Descargar la edición de PC');
    Object.assign(link, { href: 'https://github.com/LiriothTeltanion/NovaDAW-Studio#readme', target: '_blank', rel: 'noopener' });
    const go = (name) => () => { d.close(); app.run[name](); };
    const box = el('section', 'vst-elsewhere', el('h3', '', 'Aquí ya tienes una banda entera'),
      el('p', '', 'Trece sintes con su ventana, la batería completa y 42 instrumentos grabados suenan en cualquier navegador, sin instalar nada.'),
      el('div', 'vst-actions', button('Abrir la batería', go('drums'), { className: 'btn small accent', icon: 'grid' }), button('Abrir el instrumento de la pista', go('instrument'), { className: 'btn small', icon: 'keys' }), link));
    box.style.setProperty('--img', `url("${asset('art/plugins/cuerdas.webp')}")`);
    return box;
  }

  function draw() {
    if (stop.signal.aborted) return;
    const { list } = vst;
    const note = listNote(app);
    const ready = list.plugins.length > 0;
    const makers = [...new Set(list.plugins.map((x) => x.vendor).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const shown = filterPlugins(list.plugins, { ...view, favourites: favourites() });
    const broken = view.kind === 'all' && !view.maker ? list.broken.filter((x) => plain(x.name).includes(plain(view.text))) : [];
    const left = list.plugins.filter((x) => !x.picture && !x.noPicture && usable(x)).length;
    const summary = el('p', 'vst-summary', ready ? countPlugins(list.plugins, list.broken) : note ?? '');
    summary.setAttribute('role', 'status');
    const kinds = [['all', 'Todos'], ['instrument', 'Instrumentos'], ['effect', 'Efectos'], ['favourite', 'Favoritos']];
    const filters = segmented(kinds, view.kind, (id) => { view.kind = id; draw(); }, 'Tipo de plugin');
    const cards = el('div', 'vst-cards', ...shown.map(card), ...broken.map(brokenCard));
    cards.dataset.scroll = 'vst-cards';
    redraw(body,
      el('div', 'vst-top', summary,
        list.available && button(list.scanning ? 'Buscando…' : 'Volver a buscar', () => vst.search(), { className: 'btn small', icon: 'loop', key: 'vst-rescan', disabled: Boolean(list.scanning) }),
        list.available && button('Carpetas', () => { view.folders = !view.folders; draw(); }, { className: 'btn small', icon: 'folder', pressed: view.folders, key: 'vst-folders' })),
      ready && list.scanning && el('p', 'hint', note),
      !ready && !list.available && list.asked && elsewhere(),
      view.folders && folders(),
      ready && el('div', 'vst-filters', search, filters, select({ label: 'Fabricante', hideLabel: true, key: 'vst-maker', options: [['', 'Todos los fabricantes'], ...makers.map((m) => [m, m])], value: view.maker, onChange: (v) => { view.maker = v; draw(); } })),
      ready && left > 0 && el('p', 'hint vst-pictures', icon('spark', 14), app.playing ? ` Faltan ${left} fotos. Sigo cuando pares la música.` : shooting.paused ? ` Faltan ${left} fotos.` : ` Haciendo la foto de cada ventana, de una en una y sin mostrarlas. Faltan ${left}.`,
        button(shooting.paused ? 'Seguir' : 'Pausar', () => { shooting.paused = !shooting.paused; if (shooting.paused) shooting.job?.abort(); draw(); }, { className: 'vst-link', key: 'vst-shoot' })),
      cards,
      ready && !shown.length && !broken.length && el('p', 'hint', view.kind === 'favourite' ? 'Aún no tienes favoritos. Toca el corazón de los que más uses.' : 'Ningún plugin coincide con la búsqueda.'));
  }

  if (vst.list.asked) vst.load(); // the pictures may have changed
  draw();
  plan();
}
