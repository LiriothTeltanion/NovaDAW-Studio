// Start: a gallery of styles, a deck of song ideas, the library and an empty song.
import { asset } from '../assets.js';
import { createBlankProject, findGenre, generateFromGenre } from '../genres.js';
import { DEMO } from '../demo.js';
import { IDEAS } from '../ideas.js';
import { askIdea } from '../ollama.js';
import { createEmptyProject, lyricText, normalizeProject, referencedTakes } from '../project.js';
import { parseIdea } from '../prompt.js';
import { unpackSong } from '../songfile.js';
import { LOCAL_SERVER } from '../runtime.js';
import { getSong, listSongs, takeIds } from '../store.js';
import { buildIdea, buildStyle, FAMILIES, styleById, STYLES } from '../styles.js';
import { templateById, TEMPLATES } from '../templates.js';
import { KEY_LETTERS, keyLabel, MODES } from '../theory.js';
import { button, checkbox, dialog, el, segmented, select } from './controls.js';
import { coverThumb } from './cover-thumb.js';
import { filePicker } from './files.js';
import { MIDI_ACCEPT, midiDialog } from './midi-import.js';
import { byTaste, readProfile } from '../you.js';
import { icon, trackArt } from './icons.js';
import { isProjectFile, PROJECT_ACCEPT, PROJECT_NAMES } from '../import/open.js';
import { novaGallery } from './nova-songs.js';
import { projectDialog } from './project-import.js';

const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const picture = (path, className) => { const i = document.createElement('img'); Object.assign(i, { src: asset(path), className, alt: '', loading: 'lazy', decoding: 'async', draggable: false }); i.addEventListener('error', () => i.remove(), { once: true }); return i; };

export function startDialog(app, { first = false, tab = 'templates', song = null } = {}) {
  const state = { chosen: styleById(app.ui.lastStyle ?? STYLES[0].id), family: 'tpl', query: '', bpm: null, key: null, seed: app.ui.seed, deck: null, busy: false };
  let keepWords = true;
  let gallery = null; // the songs of the studio, while their tab is open
  const body = el('div', 'start');
  const d = dialog(first ? 'Tu primera idea empieza aquí' : 'Empezar', body, { className: 'start-dialog', onClose: () => { gallery?.stop(); app.preview(null); } });

  async function open(project, message, label) {
    d.close();
    await app.openProject(project, message, { label });
    app.refresh();
    requestAnimationFrame(() => requestAnimationFrame(() => app.run.zoomFit()));
  }

  // ---------- gallery ----------

  const options = () => ({ bpm: state.bpm ?? undefined, key: state.key ?? undefined, seed: state.seed });
  const create = () => {
    const s = state.chosen;
    app.ui.lastStyle = s.id;
    app.saveUi();
    open(buildStyle(s, options()), `${s.name}: pulsa Espacio para escucharla.`, 'Empezar con un estilo');
  };

  const hero = el('div', 'hero');
  const grid = el('div', 'style-grid');
  grid.dataset.scroll = 'styles';

  function drawHero() {
    const s = state.chosen;
    const written = Boolean(s.template);
    const kinds = written ? templateById(s.template).tracks.map(([, kind, o]) => o?.icon ?? kind) : ['kick', 'snare', 'hat', 'bass', ...['arp', 'lead', 'pad'].filter((r) => (findGenre(s.genreId, s.subId).sub[r] ?? 'none') !== 'none'), 'voice'];
    hero.style.setProperty('--c', s.color);
    const listen = button('Escuchar', () => listenTo(listen), { icon: 'play', key: 'tpl-listen', title: 'Suena un trozo del coro' });
    hero.replaceChildren(
      picture(`art/fondos/${s.scene}.webp`, 'hero-art'),
      el('div', 'hero-text', el('h3', '', s.name), el('p', '', s.desc),
        el('div', 'hero-tracks', ...[...new Set(kinds)].slice(0, 12).map((k) => trackArt(k, 30)))),
      el('div', 'hero-go',
        el('p', 'muted', written ? 'Canción a medio hacer, escrita a mano' : `Se genera al momento: variación ${state.seed}`),
        el('div', 'row-wrap',
          select({ label: 'Tempo', className: 'inline', options: [-20, -10, 0, 10, 20].map((n) => [s.bpm + n, `${s.bpm + n} BPM`]), value: state.bpm ?? s.bpm, onChange: (v) => { state.bpm = Number(v); } }),
          select({ label: 'Tónica', className: 'inline', options: KEY_LETTERS.map((_, i) => [i, keyLabel(i)]), value: state.key ?? s.key, onChange: (v) => { state.key = Number(v); } })),
        el('div', 'row-wrap', listen,
          !written && button('Otra variación', () => { state.seed += 1; app.ui.seed = state.seed; app.saveUi(); drawHero(); hero.querySelector('[data-key="tpl-listen"]').click(); }, { icon: 'dice', key: 'tpl-dice' }),
          button('Empezar', create, { className: 'btn accent big', key: 'tpl-go', label: `Empezar con ${s.name}` }))));
  }

  async function listenTo(b) {
    if (b.dataset.on) return app.preview(null);
    const text = b.querySelector('span');
    b.dataset.on = '1';
    text.textContent = 'Preparando…';
    try {
      const played = await app.preview(buildStyle(state.chosen, options()), () => { delete b.dataset.on; text.textContent = 'Escuchar'; });
      if (played && b.dataset.on) text.textContent = 'Parar';
    } catch (err) {
      delete b.dataset.on;
      text.textContent = 'Escuchar';
      app.status(`No se pudo preparar la escucha: ${err.message}`, 'bad');
    }
  }

  function pick(s, focus = true) {
    app.preview(null);
    Object.assign(state, { chosen: s, bpm: null, key: null });
    for (const card of grid.querySelectorAll('.style-card')) card.setAttribute('aria-pressed', String(card.dataset.key === s.id));
    drawHero();
    if (focus) grid.querySelector(`[data-key="${s.id}"]`)?.focus();
  }

  const demo = button('', () => { d.close(); app.run.demo(); }, { className: 'demo-card', key: 'demo', label: `Abrir la canción de demostración: ${DEMO.name}` });
  demo.append(picture('art/covers/demo.webp', 'demo-art'), el('span', 'demo-text', el('small', '', 'Canción de demostración, 2:35'), el('strong', '', DEMO.name), el('span', '', DEMO.desc)), el('span', 'btn', icon('play'), 'Abrir'));

  function drawGrid() {
    const words = fold(state.query).split(/\s+/).filter(Boolean);
    const list = STYLES.filter((s) => (words.length ? words.every((w) => fold(`${s.name} ${s.desc} ${FAMILIES.find((f) => f.id === s.family)?.name}`).includes(w)) : state.family === 'tpl' ? s.template : s.family === state.family));
    list.splice(0, list.length, ...byTaste(list, readProfile(app.ui.you)));
    grid.replaceChildren(!words.length && state.family === 'tpl' ? demo : '', ...list.map((s) => {
      const b = button('', () => pick(s), { className: 'style-card', pressed: s.id === state.chosen.id, key: s.id, label: `${s.name}${s.template && state.family !== 'tpl' ? ', canción completa' : ''}. ${s.desc}` });
      b.style.setProperty('--c', s.color);
      b.append(picture(s.cover, 'style-cover'), el('strong', '', s.name), el('small', '', `${s.bpm} BPM${s.template ? ' · completa' : ''}`));
      b.addEventListener('dblclick', create);
      return b;
    }), list.length ? '' : el('p', 'hint', 'Ningún estilo se llama así. Prueba con «metal», «playa» o «808».'));
    grid.scrollTop = 0;
  }

  function templates() {
    const chips = el('div', 'family-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Familias de estilos');
    const drawChips = () => chips.replaceChildren(...[{ id: 'tpl', name: 'Completas', color: 'var(--accent)' }, ...FAMILIES].map((f) => {
      const b = button(f.name, () => { state.family = f.id; state.query = search.value = ''; drawChips(); drawGrid(); chips.querySelector(`[data-key="fam:${f.id}"]`).focus(); }, { className: 'chip', pressed: !state.query && state.family === f.id, key: `fam:${f.id}` });
      b.style.setProperty('--c', f.color);
      return b;
    }));
    const search = document.createElement('input');
    Object.assign(search, { type: 'search', className: 'text', placeholder: `Buscar entre ${STYLES.length} estilos`, spellcheck: false, value: state.query });
    search.setAttribute('aria-label', 'Buscar un estilo');
    search.addEventListener('input', () => { state.query = search.value; drawChips(); drawGrid(); });
    drawChips();
    drawHero();
    drawGrid();
    return [hero, el('div', 'style-filter', chips, search), grid];
  }

  // ---------- ideas ----------

  const shuffled = () => { const all = [...IDEAS]; for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } return all; };

  function idea() {
    state.deck ??= shuffled();
    const area = el('textarea', 'text');
    Object.assign(area, { rows: 2, maxLength: 400, value: app.ui.idea, placeholder: 'Synthwave nocturno y triste en la menor, a 100, con voz grave', dir: 'auto' });
    area.setAttribute('aria-label', 'Describe la canción');
    const missing = el('span', 'hint idea-ask', '');
    missing.setAttribute('role', 'status');
    area.addEventListener('input', () => { app.ui.idea = area.value; missing.textContent = ''; app.saveUi(); });
    const go = (again) => {
      const text = area.value.trim();
      if (!text) {
        missing.textContent = 'Escribe antes una idea, aunque sean dos palabras, o elige una de las de abajo.';
        return area.focus();
      }
      if (again) { app.ui.seed += 1; app.saveUi(); }
      const r = parseIdea(text);
      const next = generateFromGenre(createEmptyProject(), { genreId: r.genreId, subId: r.subId, key: r.key, mode: r.mode, seed: app.ui.seed, parts: r.parts, lyrics: keepWords ? lyricText(app.project) : '', bpm: r.bpm });
      Object.assign(next.tracks.find((t) => t.id === 'voice')?.synth ?? {}, r.voice);
      next.name = text.charAt(0).toUpperCase() + text.slice(1, 60);
      next.playMode = 'song';
      const { sub } = findGenre(r.genreId, r.subId);
      open(normalizeProject(next), `Entendí: ${sub.name}, ${next.bpm} BPM, ${keyLabel(next.key)}, ${MODES[next.mode].name}. Espacio para escucharla.`, 'Crear desde una idea');
    };
    area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go(false); });

    const style = select({ label: 'Estilo', className: 'inline', key: 'idea-style', options: [['', 'Cualquiera'], ...TEMPLATES.map((t) => [t.id, t.name])], value: app.ui.ideaStyle ?? '', onChange: (v) => { app.ui.ideaStyle = v; app.saveUi(); drawDeck(); } });
    const deck = el('div', 'idea-deck');
    const note = el('p', 'hint', '');
    note.setAttribute('role', 'status');
    const drawDeck = () => deck.replaceChildren(...state.deck.filter((x) => !app.ui.ideaStyle || x.style === app.ui.ideaStyle).slice(0, 6).map((x) => {
      const tpl = templateById(x.style);
      const card = el('article', 'idea-card', picture(`art/covers/${x.style}.webp`, 'idea-cover'),
        el('div', 'idea-text', el('h3', '', x.title), el('p', '', x.pitch), el('blockquote', '', x.hook), el('p', 'muted', `Truco: ${x.twist}`)),
        el('footer', 'row-wrap', el('small', 'muted', `${tpl.name}, ${x.bpm} BPM${x.fresh ? ', recién inventada' : ''}`), el('span', 'spacer'),
          button('Empezar con esta', () => open(buildIdea(x), `«${x.title}»: el gancho ya está en la letra y el truco en una nota.`, 'Empezar con una idea'), { className: 'btn small accent' })));
      card.style.setProperty('--c', tpl.color);
      return card;
    }));
    const ask = button('Inventar otra con la IA local', async () => {
      if (state.busy) return;
      state.busy = ask.disabled = true;
      note.textContent = 'Pensando con el modelo de tu PC. Puede tardar un minuto.';
      try {
        const wanted = app.ui.ideaStyle || TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)].id;
        const x = await askIdea(wanted, area.value);
        state.deck.unshift(x);
        note.textContent = `Nueva: «${x.title}».`;
      } catch (err) {
        state.deck = shuffled();
        note.textContent = `La IA local no contestó (${err.name === 'TimeoutError' ? 'tardó demasiado' : err.message}). Te dejo otras seis de la baraja.`;
      }
      state.busy = ask.disabled = false;
      drawDeck();
    }, { icon: 'spark', key: 'idea-ai' });
    drawDeck();
    return [
      el('div', 'idea-write', el('p', '', 'Escribe el estilo, el ánimo, el tempo o la voz, y lo que no digas lo elijo yo. Funciona sin conexión.'), area,
        lyricText(app.project) ? checkbox({ label: 'Usar la letra de la canción abierta', checked: keepWords, onChange: (v) => { keepWords = v; } }) : '',
        el('div', 'row-wrap', missing, el('span', 'spacer'), button('Otra variación', () => go(true), { icon: 'dice' }), button('Crear la canción', () => go(false), { className: 'btn accent big' }))),
      el('div', 'row-wrap idea-bar', el('h3', '', 'O toma una de estas'), el('span', 'spacer'), style, button('Barajar', () => { state.deck = shuffled(); note.textContent = ''; drawDeck(); }, { icon: 'dice', key: 'idea-shuffle' }), ask),
      note, deck];
  }

  // ---------- library and empty song ----------

  /** A song from the folder of the app. What was changed here wins over the file; the file only fills in what is missing. */
  async function openFromShelf(s, b) {
    b.disabled = true;
    const text = b.querySelector('span') ?? b;
    text.textContent = 'Abriendo…';
    try {
      const kept = (await getSong(s.id))?.project;
      let project = kept ? normalizeProject(kept) : null;
      const here = new Set(await takeIds());
      if (!project || [...referencedTakes(project)].some((id) => !here.has(id))) {
        const r = await fetch(`/__songs/${encodeURIComponent(s.file)}`);
        if (!r.ok) throw new Error('la app no encuentra el archivo');
        const read = await unpackSong(await r.blob());
        project ??= read.project;
      }
      await open(project, `«${project.name}» abierta. Pulsa Espacio para escucharla.`);
    } catch (err) {
      b.disabled = false;
      text.textContent = 'Abrir';
      app.status(`No se pudo abrir «${s.name}»: ${err.name === 'QuotaExceededError' ? 'el navegador no tiene sitio para su audio' : err.message}.`, 'warn');
    }
  }
  function shelfRow(s) {
    const go = button('Abrir', () => openFromShelf(s, go), { className: 'btn small', label: `Abrir ${s.name}` });
    const row = el('div', `version${s.cover ? ' with-cover' : ''}`, s.cover && coverThumb(s.cover), el('div', '', el('strong', '', s.name), el('span', 'muted', `${s.voice ? 'Con voz' : 'Instrumental'} · ${s.bpm} BPM, ${s.tracks} pistas`)), s.id === app.project.id ? el('span', 'chip', 'Abierta') : go);
    // The whole row opens the song, cover included; the button stays for the keyboard and screen readers.
    if (s.id !== app.project.id) { row.classList.add('opens'); row.addEventListener('click', (e) => { if (!e.target.closest('button') && !go.disabled) openFromShelf(s, go); }); }
    return row;
  }

  function songs() {
    const list = el('div', 'version-list', el('p', 'muted', 'Cargando…'));
    const shelf = el('div', 'song-shelf');
    const onShelf = LOCAL_SERVER ? fetch('/__songs/').then((r) => (r.ok ? r.json() : [])).catch(() => []) : Promise.resolve([]);
    onShelf.then((rows) => { if (rows.length) shelf.replaceChildren(el('h3', '', 'En este equipo'), el('p', 'hint', 'Tus canciones guardadas en la carpeta de la app, con su voz y sus pistas. La primera vez tardan unos segundos en abrirse.'), el('div', 'version-list', ...rows.map(shelfRow)), el('h3', '', 'En este navegador')); });
    Promise.all([listSongs(), onShelf]).then(([own, rows]) => own.filter((s) => !rows.some((r) => r.id === s.id))).then((all) => list.replaceChildren(...(all.length ? all.map((s) => el('div', `version${s.cover ? ' with-cover' : ''}`, s.cover && coverThumb(s.cover), el('div', '', el('strong', '', s.name), el('span', 'muted', `${new Date(s.at).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${s.bpm} BPM, ${s.tracks} pistas`)),
      s.id === app.project.id ? el('span', 'chip', 'Abierta') : button('Abrir', async () => open(normalizeProject((await getSong(s.id)).project), `«${s.name}» abierta.`), { className: 'btn small' })))
      : [el('p', '', 'Aquí aparecerán tus canciones en cuanto cambies algo.')]))).catch((err) => list.replaceChildren(el('p', '', `No se puede leer la biblioteca: ${err.message}`)));
    const error = el('p', 'shortcut-problem');
    error.setAttribute('role', 'alert');
    return [el('div', 'row-wrap', filePicker('Abrir una canción o un proyecto', async ([file]) => {
      try {
        if (isProjectFile(file)) { error.textContent = ''; return await projectDialog(app, file, { onOpen: () => d.close(), onError: (text) => { error.textContent = text; } }); }
        const { project, takes } = await unpackSong(file);
        await open(project, `«${project.name}» abierta${takes ? ` con ${takes} tomas` : ''}.`);
      } catch (err) {
        error.textContent = err instanceof SyntaxError ? 'Ese archivo no es una canción de Nova DAW o está dañado.' : err.message;
      }
    }, { accept: `.novadaw,.json,application/json,${PROJECT_ACCEPT}`, className: 'btn', key: 'open-file' }), filePicker('Traer un archivo MIDI', ([file]) => { d.close(); midiDialog(app, file); }, { accept: MIDI_ACCEPT, className: 'btn', name: 'keys' })), el('p', 'hint', `Abre canciones de Nova DAW y proyectos de ${PROJECT_NAMES}. También un .zip con el proyecto y sus audios.`), error, shelf, list];
  }

  const empty = () => [el('p', '', 'Diez pistas básicas, sin notas ni golpes, a 110 BPM. Para cuando ya tienes la idea en la cabeza.'), el('div', 'row-wrap', el('span', 'spacer'), button('Empezar en blanco', () => open(createBlankProject(), 'Canción en blanco. Marca pasos en «Canales» para poner el ritmo.', 'Empezar en blanco'), { className: 'btn accent big' }))];

  function draw() {
    app.preview(null);
    gallery?.stop();
    const nova = () => { gallery = novaGallery(app, { close: () => d.close(), first: song }); return gallery.nodes; };
    const panes = { templates, nova, idea, songs, empty };
    body.dataset.tab = tab;
    body.replaceChildren(segmented([['templates', 'Estilos', 'spark'], ['nova', 'Canciones de Nova', 'play'], ['idea', 'Ideas', 'pencil'], ['songs', 'Mis canciones', 'folder'], ['empty', 'En blanco', 'file']], tab, (v) => { tab = v; draw(); body.querySelector('[aria-pressed="true"]').focus(); }, 'Cómo empezar'), ...panes[tab]());
  }
  draw();
  if (tab === 'templates') {
    if (!state.chosen.template) { state.family = state.chosen.family; draw(); }
    // On phones the whole dialog scrolls. Focusing a style immediately would
    // hide the source tabs, the tempo, and the action that starts the song.
    if (window.matchMedia('(max-width: 860px)').matches) {
      body.querySelector('.segmented [aria-pressed="true"]')?.focus({ preventScroll: true });
      body.parentElement.scrollTop = 0;
    } else {
      grid.querySelector(`[data-key="${state.chosen.id}"]`)?.focus();
    }
  }
}
