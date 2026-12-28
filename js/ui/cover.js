// The cover studio: proposals made from the open song, what to keep and what to change, and the files that come out.
import { renderProject } from '../audio/sequencer.js';
import { FAMILIES, familyById, takesOf } from '../cover/families.js';
import { ALIGNS, FACES, FINISHES, loadFaces, PLACES } from '../cover/lettering.js';
import { loopOf, mover, recordLoop, videoFormat } from '../cover/motion.js';
import { coverFile, SIZES } from '../cover/output.js';
import { LAYERS, optionsOf, settle, whyOf } from '../cover/mix.js';
import { inksOf, PALETTES, palettesFor, tuned } from '../cover/palette.js';
import { colorsOf, coverOf, LOCKS, LOOKS, mixedCover, normalizeCover, propose, vary } from '../cover/recipe.js';
import { letteringFor, renderCover } from '../cover/render.js';
import { newImageId, putCoverImage } from '../cover/store.js';
import { SYMBOL_IDS, SYMBOLS } from '../cover/symbols.js';
import { songTraits, withMix } from '../cover/traits.js';
import { songSteps } from '../project.js';
import { keyLabel, MODES } from '../theory.js';
import { listSongs } from '../store.js';
import { slug } from '../util.js';
import { button, checkbox, dialog, el, fmt, iconButton, redraw, segmented, select, slider } from './controls.js';
import { download, filePicker, megabytes } from './files.js';
import { imageModel } from './cover-model.js';

const FRAMES = { square: ['Cuadrada', 1, 1], vertical: ['Vertical', 9, 16], wide: ['Horizontal', 16, 9] };
const TABS = [['idea', 'Composición', 'grid'], ['layers', 'Capas', 'layers'], ['color', 'Colores', 'sun'], ['words', 'Letra', 'lyrics'], ['frame', 'Imagen', 'image'], ['files', 'Exportar', 'share']];
/** Unsaved covers wait here while the page is open, one per song. */
const drafts = new Map();
/** What each knob says at its two ends. */
const KNOBS = { strange: ['Más limpia', 'Más extraña'], light: ['Más oscura', 'Más luminosa'], sense: ['Más literal', 'Más abstracta'] };
/** The sense of a cover for a place of the third knob. */
const senseAt = (v) => (v < -0.33 ? 'literal' : v > 0.33 ? 'abstracta' : 'metafora');
const STYLE_LAYERS = ['layout', 'style', 'ground', 'light', 'texture', 'frame', 'shape'];
/** A drawing as a small icon that takes the colour of the text. */
function symbolIcon(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '-4 -4 108 108');
  svg.setAttribute('aria-hidden', 'true');
  for (const [tone, path, width] of SYMBOLS[id][2]) {
    const n = document.createElementNS(svg.namespaceURI, 'path');
    n.setAttribute('d', path);
    n.setAttribute('class', `tone-${tone}`);
    if (width) { n.style.fill = 'none'; n.style.strokeWidth = width; } else n.style.stroke = 'none';
    svg.append(n);
  }
  return svg;
}
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const quiet = () => document.documentElement.dataset.motion === 'off' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Paints into a canvas already on the page and gives up when `signal` says so. */
async function paintInto(canvas, recipe, w, h, signal, text = true) {
  const made = await renderCover(recipe, w, h, { signal, text });
  if (!made || signal?.aborted) return null;
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d').drawImage(made.canvas, 0, 0);
  canvas.dataset.ready = '1';
  return made.info;
}

/** Brings any photo to a size the shops accept, without the place and the camera that photos carry. */
async function readPhoto(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('Este navegador no puede leer esa imagen. Prueba con un JPG o un PNG.'); });
  const k = Math.min(1, 4000 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, c.width, c.height);
  const small = Math.min(img.width, img.height) < 1500;
  img.close();
  return { blob: await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.94)), small };
}

/** Covers of the other saved songs, the newest first, so that this one does not look like them. */
async function lastCovers(id) {
  const songs = await Promise.race([listSongs(), new Promise((done) => setTimeout(done, 500, []))]).catch(() => []);
  return songs.filter((x) => x.id !== id && x.cover).slice(0, 6).map((x) => normalizeCover(x.cover)).filter(Boolean);
}

let opening = false;
export async function coverDialog(app) {
  // Two quick presses open one studio.
  if (opening) return;
  opening = true;
  const recent = await lastCovers(app.project.id);
  opening = false;
  const p = app.project;
  const kept = drafts.get(p.id);
  const artist = p.cover?.artist ?? (app.ui.you?.artist || app.ui.coverArtist || '');
  const fresh = songTraits(p);
  const s = {
    traits: p.cover?.traits ?? kept?.now.traits ?? fresh, round: kept?.round ?? 1, now: null, options: [], past: [], future: [], locks: kept?.locks ?? {}, held: kept?.held ?? {}, bias: kept?.bias ?? { strange: 0, light: 0, sense: 0 }, search: '',
    tab: 'idea', frame: 'square', guides: false, moving: false, busy: null, info: null, note: '',
  };
  const series = () => app.ui.coverSeries ?? null;
  const ideas = () => propose(s.traits, { count: 9, recent, bias: s.bias, series: series(), seed: s.round, title: s.now?.title ?? p.name, artist: s.now?.artist ?? artist, keep: s.now, locks: s.locks });
  s.options = propose(s.traits, { count: 9, recent, bias: s.bias, series: series(), seed: s.round, title: p.cover?.title ?? p.name, artist });
  s.now = kept?.now ?? (p.cover && normalizeCover(p.cover)) ?? s.options[0];

  const stage = el('canvas', 'cover-canvas');
  stage.setAttribute('role', 'img');
  const guides = el('div', 'cover-guides');
  guides.setAttribute('aria-hidden', 'true');
  const easel = el('div', 'cover-easel', stage, guides);
  const glowing = el('div', 'cover-aura');
  const facts = el('p', 'cover-facts');
  const strip = el('div', 'cover-strip');
  const tools = el('div', 'cover-tools');
  const panel = el('div', 'cover-panel');
  const foot = el('div', 'cover-foot');
  const live = el('p', 'cover-live');
  live.setAttribute('role', 'status');
  const body = el('div', 'cover-studio', el('div', 'cover-left', glowing, tools, easel, facts, strip), el('div', 'cover-right', panel, foot));
  const jobs = new AbortController();
  let painting = null;
  let timer = 0;
  let film = 0;
  const d = dialog('Carátula de la canción', body, { className: 'cover-dialog', onClose: () => {
    jobs.abort(); painting?.abort(); clearTimeout(timer); cancelAnimationFrame(film);
    const saved = p.cover && JSON.stringify(p.cover) === JSON.stringify(s.now);
    if (saved) drafts.delete(p.id);
    else if (s.past.length) { drafts.set(p.id, { now: s.now, round: s.round, locks: s.locks, held: s.held, bias: s.bias }); app.status('La carátula no se guardó con la canción. Te espera tal como estaba si la abres antes de cerrar la página.', 'warn'); }
  } });

  const shape = () => { const [, w, h] = FRAMES[s.frame]; const side = Math.min(1000, Math.round(Math.max(420, easel.clientWidth) * Math.min(2, devicePixelRatio))); return w >= h ? [side, Math.round((side * h) / w)] : [Math.round((side * w) / h), side]; };
  const describe = () => `Carátula «${s.now.title || 'sin título'}»${s.now.artist ? ` de ${s.now.artist}` : ''}, composición ${nameOf(s.now)}`;
  const nameOf = (x) => (x.mix ? optionsOf('layout').find(([id]) => id === x.mix.layout)[1] : familyById(x.family).name);

  /** Repaint the stage: at once in small, then in full when the hand stops. */
  function paint(fast = false) {
    painting?.abort();
    painting = new AbortController();
    clearTimeout(timer);
    cancelAnimationFrame(film);
    const { signal } = painting;
    const [w, h] = shape();
    const k = fast ? Math.min(1, 380 / Math.min(w, h)) : 1;
    easel.dataset.busy = '1';
    const go = async () => {
      if (s.moving && !fast) return void play(signal, w, h);
      const info = await paintInto(stage, s.now, Math.round(w * k), Math.round(h * k), signal);
      if (signal.aborted) return;
      delete easel.dataset.busy;
      s.info = info;
      stage.setAttribute('aria-label', describe());
      body.style.setProperty('--c1', colorsOf(s.now)[2]);
      body.style.setProperty('--c2', colorsOf(s.now)[3]);
      drawFacts();
      if (fast) timer = setTimeout(() => paint(), 260);
    };
    go().catch((err) => { if (!signal.aborted) { delete easel.dataset.busy; say(`No se pudo pintar: ${err.message}`); } });
  }
  async function play(signal, w, h) {
    const k = Math.min(1, 640 / Math.max(w, h));
    const [mw, mh] = [Math.round(w * k), Math.round(h * k)];
    const frame = await mover(s.now, mw, mh, { signal });
    if (!frame || signal.aborted) return;
    stage.width = mw; stage.height = mh;
    delete easel.dataset.busy;
    const g = stage.getContext('2d');
    const { seconds } = loopOf(s.now.traits.bpm);
    const from = performance.now();
    const step = () => { if (signal.aborted || !stage.isConnected) return; frame(g, (((performance.now() - from) / 1000) / seconds) % 1, quiet()); film = requestAnimationFrame(step); };
    step();
  }

  const say = (text) => { s.note = text; live.textContent = text; };
  /** Change the cover. `soft` changes come from a slider and share one step back. */
  let softly = 0;
  function change(fn, { soft = false, redrawAll = true } = {}) {
    const next = structuredClone(s.now);
    fn(next);
    if (!soft || performance.now() - softly > 900) { s.past.push(s.now); if (s.past.length > 60) s.past.shift(); }
    softly = soft ? performance.now() : 0;
    s.future = [];
    s.now = normalizeCover(next);
    paint(soft);
    if (redrawAll) draw(); else { drawTools(); drawFoot(); }
  }
  function travel(from, to) { const x = from.pop(); if (!x) return; to.push(s.now); s.now = x; paint(); draw(); }

  // ---------- the left side: stage, proposals ----------

  function drawTools() {
    redraw(tools,
      segmented(Object.entries(FRAMES).map(([id, [name]]) => [id, name]), s.frame, (v) => { s.frame = v; easel.dataset.frame = v; draw(); paint(); }, 'Forma que ves'),
      el('span', 'spacer'),
      iconButton('undo', 'Deshacer en la carátula', () => travel(s.past, s.future), { key: 'cv-undo', disabled: !s.past.length }),
      iconButton('redo', 'Rehacer en la carátula', () => travel(s.future, s.past), { key: 'cv-redo', disabled: !s.future.length }),
      button(s.moving ? 'Parar' : 'Mover', () => { s.moving = !s.moving; drawTools(); paint(); }, { className: 'btn', icon: s.moving ? 'stop' : 'play', pressed: s.moving, key: 'cv-move', title: 'Ver la versión animada' }),
      s.frame === 'vertical' && button('Zona segura', () => { s.guides = !s.guides; easel.dataset.guides = s.guides ? '1' : ''; drawTools(); }, { className: 'btn', pressed: s.guides, key: 'cv-guides', title: 'Marca lo que tapan los botones del teléfono' }));
  }
  function drawFacts() {
    const t = s.now.traits;
    const loud = [...t.sections].sort((a, b) => b.energy - a.energy)[0];
    facts.replaceChildren(el('span', '', s.now.mix ? whyOf(t, s.now.mix, s.now.title) : `Sale de tu canción: ${keyLabel(t.key)} ${{ aeolian: 'menor', ionian: 'mayor' }[t.mode] ?? MODES[t.mode].name.split(' ')[0].toLowerCase()}, ${t.bpm} BPM${loud ? `, con la fuerza en «${loud.label}»` : ''}${t.motif ? `, y habla de ${{ noche: 'la noche', mar: 'el mar', fuego: 'el fuego', ciudad: 'la ciudad', bosque: 'el bosque', lluvia: 'la lluvia', sol: 'el sol', amor: 'el amor' }[t.motif]}` : ''}.`),
      s.info?.ratio ? el('span', `cover-ratio ${s.info.ratio >= 4.5 ? 'good' : 'warn'}`, `Contraste ${s.info.ratio.toFixed(1).replace('.', ',')}:1${s.info.ratio < 4.5 ? ', cuesta leerla' : s.info.shaded ? (s.now.mix ? ', sobre una etiqueta' : ', con un velo suave detrás') : ''}`) : '');
  }
  let leaning = 0;
  let stripJob = null;
  function drawStrip() {
    stripJob?.abort();
    stripJob = new AbortController();
    const { signal } = stripJob;
    const cards = s.options.map((o, i) => {
      const c = el('canvas', '');
      c.width = c.height = 8;
      const b = el('button', 'cover-option', c, el('span', '', nameOf(o)));
      b.type = 'button';
      b.dataset.key = `cv-opt-${i}`;
      b.setAttribute('aria-label', `Propuesta ${i + 1}: ${nameOf(o)}${o.mix ? `, ${optionsOf('sense').find(([id]) => id === o.mix.sense)[1].toLowerCase()}` : ''}`);
      b.addEventListener('click', () => { change((x) => { delete x.mix; Object.assign(x, structuredClone(o), { title: x.title, artist: x.artist }); }); });
      return [b, c, o];
    });
    redraw(strip, el('div', 'cover-strip-row', ...cards.map(([b]) => b)), el('div', 'cover-strip-actions',
      button('Otras nueve', () => { s.round++; s.options = ideas(); drawStrip(); }, { className: 'btn', icon: 'dice', key: 'cv-more' }),
      button('Variar esta', () => change((x) => Object.assign(x, vary(s.now, s.locks, Math.floor(Math.random() * 1e6), s.bias))), { className: 'btn', icon: 'redo', key: 'cv-vary', title: 'La misma idea, dibujada de otra forma' }),
      el('div', 'cover-locks', el('span', 'muted', 'No tocar'), ...Object.entries(LOCKS).map(([id, name]) => button(name, () => { s.locks = { ...s.locks, [id]: !s.locks[id] }; drawStrip(); }, { className: 'chip', icon: s.locks[id] ? 'lock' : 'unlock', pressed: !!s.locks[id], key: `cv-lock-${id}`, title: `${s.locks[id] ? 'Dejar cambiar' : 'Conservar'} ${name.toLowerCase()} al pedir otras` })))));
    (async () => { for (const [b, c, o] of cards) { await paintInto(c, o, 240, 240, signal).catch(() => {}); if (signal.aborted || jobs.signal.aborted) return; b.dataset.ready = '1'; } })();
  }

  // ---------- the right side ----------

  /** The other ways of building the composition in use. */
  function forms() {
    const n = s.now.mix || s.now.family === 'photo' ? 1 : takesOf(s.now.family);
    if (n < 2) return el('div', '');
    const row = el('div', 'cover-forms');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `Formas de ${nameOf(s.now)}`);
    const list = Array.from({ length: n }, (_, take) => {
      const made = coverOf(s.now.traits, { family: s.now.family, palette: s.now.palette, seed: s.now.seed, take, title: s.now.title, artist: s.now.artist });
      Object.assign(made, { hue: s.now.hue, vivid: s.now.vivid, colors: s.now.colors, ...(s.locks.lettering && { lettering: { ...s.now.lettering } }) });
      const c = el('canvas', '');
      c.width = c.height = 8;
      const b = el('button', 'cover-option', c);
      b.type = 'button';
      b.dataset.key = `cv-form-${take}`;
      b.setAttribute('aria-label', `Forma ${take + 1} de ${n}`);
      b.setAttribute('aria-pressed', String((s.now.take ?? 0) === take));
      b.addEventListener('click', () => change((x) => { delete x.take; Object.assign(x, take && { take }, { lettering: { ...made.lettering } }); }));
      return [b, c, made];
    });
    row.append(...list.map(([b]) => b));
    setTimeout(async () => { for (const [b, c, made] of list) { if (!b.isConnected || jobs.signal.aborted) return; if (await paintInto(c, made, 150, 150).catch(() => null)) b.dataset.ready = '1'; } }, 120);
    return el('section', 'cover-ways', el('h3', '', `Formas de «${nameOf(s.now)}»`), row);
  }
  const panels = {
    idea() {
      const list = FAMILIES.map((f) => {
        const c = el('canvas', '');
        c.width = c.height = 8;
        const b = el('button', 'cover-family', c, el('span', '', el('strong', '', f.name), el('small', '', f.desc)));
        b.type = 'button';
        b.dataset.key = `cv-fam-${f.id}`;
        b.setAttribute('aria-pressed', String(s.now.family === f.id));
        b.addEventListener('click', () => change((x) => { const n = coverOf(x.traits, { family: f.id, palette: x.palette, seed: x.seed }); x.family = f.id; delete x.mix; delete x.take; x.grain = n.grain; if (!s.locks.lettering) x.lettering = n.lettering; }));
        return [b, c, f];
      });
      setTimeout(async () => { for (const [b, c, f] of list) { if (!b.isConnected || jobs.signal.aborted) return; const n = coverOf(s.now.traits, { family: f.id, palette: s.now.palette, seed: s.now.seed }); Object.assign(n, { hue: s.now.hue, vivid: s.now.vivid, colors: s.now.colors }); await paintInto(c, n, 116, 116, null, false).catch(() => {}); } }, 350);
      return [forms(), el('p', 'muted', 'Cada composición dibuja la forma de tu canción: su energía, su ritmo, su melodía o sus instrumentos.'), el('div', 'cover-families', ...list.map(([b]) => b))];
    },
    layers() {
      const now = s.now.mix;
      const seed = () => 1 + Math.floor(Math.random() * 1e6);
      const { sense, ...lean } = s.bias;
      const make = (keep, extra = {}) => {
        const c = mixedCover(s.now.traits, { sense: keep.sense ?? senseAt(sense), seed: extra.seed ?? s.now.seed, title: s.now.title, artist: s.now.artist, keep, bias: lean });
        change((x) => { const { palette, hue, vivid, colors, lettering, frame, photo } = x; Object.assign(x, c, { photo, frame }); if (s.locks.palette || extra.dress === false) Object.assign(x, { palette, hue, vivid, colors }); if (s.locks.lettering || extra.dress === false) x.lettering = lettering; });
      };
      const held = () => (now ? Object.fromEntries(Object.keys(LAYERS).filter((k) => s.held[k]).map((k) => [k, now[k]])) : {});
      const knobs = Object.entries(KNOBS).map(([id, [a, b]]) => el('div', 'cover-lean', el('span', '', a), slider({ label: `${a} o ${b.toLowerCase()}`, min: -1, max: 1, step: 0.05, value: s.bias[id], format: (v) => (Math.abs(v) < 0.05 ? 'en medio' : v < 0 ? a.toLowerCase() : b.toLowerCase()), key: `cv-lean-${id}`, onInput: (v) => { s.bias = { ...s.bias, [id]: v }; clearTimeout(leaning); leaning = setTimeout(() => { if (s.tab === 'layers') panelsMake(); }, 220); } }), el('span', '', b)));
      const panelsMake = () => { const keep = held(); delete keep[s.held.sense ? '' : 'sense']; make(keep, { seed: s.now.mix ? s.now.seed : seed() }); };
      const set = (layer, value) => { const c = settle(s.now.traits, now, { [layer]: value }, { seed: s.now.seed, title: s.now.title, bias: lean }); const moved = Object.keys(LAYERS).filter((k) => k !== layer && k !== 'symbols' && c[k] !== now[k]); change((x) => { x.mix = c; }); say(moved.length ? `También cambió ${moved.map((k) => LAYERS[k].toLowerCase()).join(', ')}, porque no casaba.` : ''); };
      if (!now) return [el('p', 'muted', 'Esta carátula es una de las composiciones enteras. Las carátulas a capas se montan con piezas sueltas: lugar, dibujo, impresión, luz, textura, marco y título.'), button('Montar una a capas', () => make({}, { seed: seed() }), { className: 'btn accent', icon: 'layers', key: 'cv-make' }), el('h3', '', 'Hacia dónde'), el('div', 'cover-leans', ...knobs)];
      const row = (k) => el('div', 'cover-layer',
        k === 'symbols' ? el('div', 'control', el('span', 'row', LAYERS[k]), el('span', 'cover-chosen', ...now.symbols.slice(0, 6).map((id) => { const b = el('span', '', symbolIcon(id)); b.title = SYMBOLS[id][0]; return b; })))
          : select({ label: LAYERS[k], options: optionsOf(k), value: now[k], onChange: (v) => set(k, v), key: `cv-layer-${k}` }),
        iconButton(s.held[k] ? 'lock' : 'unlock', `${s.held[k] ? 'Dejar cambiar' : 'No tocar'}: ${LAYERS[k].toLowerCase()}`, () => { s.held = { ...s.held, [k]: !s.held[k] }; drawPanel(); }, { key: `cv-hold-${k}`, pressed: !!s.held[k] }),
        iconButton('dice', `Sortear ${LAYERS[k].toLowerCase()}`, () => { const keep = { ...now }; delete keep[k]; if (k === 'sense') delete keep.symbols; if (k === 'layout') delete keep.scene; make(keep, { seed: seed(), dress: false }); }, { key: `cv-roll-${k}` }));
      const found = SYMBOL_IDS.filter((id) => plain(`${SYMBOLS[id][0]} ${SYMBOLS[id][1]}`).includes(plain(s.search.trim())));
      const grid = el('div', 'cover-symbols', ...found.map((id) => {
        const b = el('button', 'cover-symbol', symbolIcon(id));
        b.type = 'button'; b.title = SYMBOLS[id][0]; b.dataset.key = `cv-sym-${id}`;
        b.setAttribute('aria-label', SYMBOLS[id][0]); b.setAttribute('aria-pressed', String(now.symbols[0] === id));
        b.addEventListener('click', () => change((x) => { x.mix.symbols = [id, ...x.mix.symbols.filter((o) => o !== id)].slice(0, Math.max(3, x.mix.symbols.length)); }));
        return b;
      }));
      if (!found.length) grid.append(el('p', 'muted', 'No hay ningún dibujo con ese nombre. Prueba con «mar», «noche», «viaje» o «música».'));
      const find = Object.assign(document.createElement('input'), { type: 'search', className: 'text', value: s.search, placeholder: 'Busca: luna, viaje, casa…', spellcheck: false });
      find.dataset.key = 'cv-search';
      find.setAttribute('aria-label', 'Buscar un dibujo');
      find.addEventListener('input', () => { s.search = find.value; drawPanel(); });
      // Own styles: how it is made, without what it shows.
      const mine = app.ui.coverStyles ?? [];
      const asStyle = (name) => ({ name, mix: Object.fromEntries(STYLE_LAYERS.map((k) => [k, now[k]])), palette: s.now.palette, hue: s.now.hue, vivid: s.now.vivid, colors: s.now.colors, lettering: { ...s.now.lettering }, grain: s.now.grain });
      const wear = (x) => { const mix = settle(s.now.traits, now, x.mix, { seed: s.now.seed, title: s.now.title }); change((c) => Object.assign(c, { mix, palette: x.palette, hue: x.hue, vivid: x.vivid, colors: x.colors, lettering: { ...x.lettering }, grain: x.grain })); };
      const keepStyles = (list) => { app.ui.coverStyles = list.slice(-24); app.saveUi(); drawPanel(); };
      return [
        el('h3', '', 'Hacia dónde'), el('div', 'cover-leans', ...knobs),
        el('div', 'row-wrap', button('Sortear lo que no está bloqueado', () => make(held(), { seed: seed() }), { className: 'btn', icon: 'dice', key: 'cv-roll' })),
        el('h3', '', 'Capa por capa'), el('div', 'cover-layers', ...Object.keys(LAYERS).map(row)),
        el('h3', '', `Dibujos (${found.length})`), find, grid,
        el('h3', '', 'Tus estilos'), el('div', 'row-wrap', ...mine.map((x, i) => el('span', 'cover-own-style', button(x.name, () => wear(x), { className: 'chip', key: `cv-style-${i}`, title: 'Vestir esta carátula con el estilo' }), iconButton('close', `Quitar el estilo ${x.name}`, () => keepStyles(mine.filter((o) => o !== x)), { key: `cv-style-off-${i}` }))),
          button('Guardar este estilo', () => keepStyles([...mine, asStyle(`${nameOf(s.now)} ${mine.length + 1}`)]), { className: 'btn small', icon: 'plus', key: 'cv-style-save' })),
        el('p', 'muted', 'Un estilo guarda cómo está hecha, no lo que enseña. Sirve para cualquier canción.'),
        el('h3', '', 'Serie para un disco'), el('div', 'row-wrap', button(series() ? 'Dejar de hacer serie' : 'Hacer serie con esta', () => { if (series()) delete app.ui.coverSeries; else { const { name, palette, hue, vivid, colors, ...x } = asStyle('serie'); app.ui.coverSeries = x; } app.saveUi(); s.options = ideas(); drawStrip(); drawPanel(); }, { className: 'btn', pressed: !!series(), key: 'cv-series' })),
        el('p', 'muted', series() ? 'Las propuestas de todas tus canciones comparten composición, impresión, marco y letra. Cambian el dibujo y los colores.' : 'Las carátulas de un mismo disco pueden compartir composición, impresión, marco y letra, y cambiar de dibujo y de colores en cada canción.'),
      ];
    },
    color() {
      const colors = colorsOf(s.now);
      const swatch = (x) => {
        const c = tuned(x.colors, { hue: s.now.hue, vivid: s.now.vivid });
        const b = el('button', 'cover-palette', el('span', 'cover-inks', ...c.map((v) => { const n = el('i', ''); n.style.background = v; return n; })), el('span', '', x.name));
        b.type = 'button';
        b.dataset.key = `cv-pal-${x.id}`;
        b.setAttribute('aria-pressed', String(!s.now.colors && s.now.palette === x.id));
        b.addEventListener('click', () => change((n) => { n.palette = x.id; n.colors = null; }));
        return b;
      };
      const best = palettesFor(s.now.traits).slice(0, 8);
      const NAMES = ['Fondo', 'Sombra', 'Medio', 'Acento', 'Luz'];
      return [
        el('h3', '', 'Para esta canción'), el('div', 'cover-palettes', ...best.map(swatch)),
        el('h3', '', 'Ajuste'), el('div', 'cover-sliders',
          slider({ label: 'Tono', min: -180, max: 180, step: 1, value: s.now.hue, format: (v) => `${v > 0 ? '+' : ''}${Math.round(v)}°`, key: 'cv-hue', onInput: (v) => change((x) => { x.hue = v; x.colors = null; }, { soft: true, redrawAll: false }) }),
          slider({ label: 'Viveza', min: 0, max: 1.6, step: 0.02, value: s.now.vivid, format: fmt.pct, key: 'cv-vivid', onInput: (v) => change((x) => { x.vivid = v; x.colors = null; }, { soft: true, redrawAll: false }) })),
        el('h3', '', 'Desde una foto'), el('div', 'row-wrap', filePicker('Sacar los colores de una foto', async ([file]) => {
          try {
            const img = await createImageBitmap(file).catch(() => { throw new Error('Este navegador no puede leer esa imagen. Prueba con un JPG o un PNG.'); });
            const c = Object.assign(document.createElement('canvas'), { width: 96, height: 96 });
            const g = c.getContext('2d', { willReadFrequently: true });
            g.drawImage(img, 0, 0, 96, 96); img.close();
            const five = inksOf(g.getImageData(0, 0, 96, 96).data);
            if (!five) throw new Error('Esa imagen casi no tiene píxeles visibles.');
            change((x) => { x.colors = five; }); say('Colores sacados de la foto. La foto no se guarda.');
          } catch (err) { say(err.message); }
        }, { accept: 'image/*', className: 'btn', name: 'palette', key: 'cv-from-photo' })),
        el('h3', '', 'Uno por uno'), el('div', 'cover-own', ...colors.map((c, i) => {
          const input = Object.assign(document.createElement('input'), { type: 'color', value: c });
          input.dataset.key = `cv-ink-${i}`;
          input.addEventListener('input', () => change((x) => { x.colors = [...colorsOf(s.now)]; x.colors[i] = input.value; }, { soft: true, redrawAll: false }));
          return el('label', '', input, el('span', '', NAMES[i]));
        })),
        el('h3', '', 'Todas'), el('div', 'cover-palettes', ...PALETTES.filter((x) => !best.includes(x)).map(swatch)),
      ];
    },
    words() {
      const L = s.now.lettering;
      const text = (label, key, max) => {
        const input = Object.assign(document.createElement('input'), { type: 'text', className: 'text', value: s.now[key], maxLength: max, dir: 'auto', spellcheck: false });
        input.dataset.key = `cv-${key}`;
        input.addEventListener('input', () => change((x) => { x[key] = input.value; }, { soft: true, redrawAll: false }));
        return el('label', 'control', el('span', 'row', label), input);
      };
      const set = (k) => (v) => change((x) => { x.lettering[k] = v; });
      const sample = (s.now.title || 'Título').slice(0, 16);
      const faces = Object.entries(FACES).map(([id, f]) => {
        const name = el('span', 'cover-face-sample', f.caps ? sample.toLocaleUpperCase('es') : sample);
        name.dir = 'auto';
        Object.assign(name.style, { fontFamily: `"Cover ${f.file}"${f.hebrew ? `, "Cover ${f.hebrew}"` : ''}, sans-serif`, fontWeight: f.weight, letterSpacing: `${Math.max(-0.02, f.track)}em` });
        const b = el('button', 'cover-face', name, el('small', '', f.name));
        b.type = 'button';
        b.dataset.key = `cv-face-${id}`;
        b.setAttribute('aria-pressed', String(L.face === id));
        b.addEventListener('click', () => set('face')(id));
        return b;
      });
      loadFaces(Object.keys(FACES));
      const ink = Object.assign(document.createElement('input'), { type: 'color', value: L.ink === 'auto' ? s.info?.ink ?? '#ffffff' : L.ink });
      ink.setAttribute('aria-label', 'Color de la letra');
      ink.dataset.key = 'cv-ink';
      ink.addEventListener('input', () => change((x) => { x.lettering.ink = ink.value; }, { soft: true, redrawAll: false }));
      return [
        el('div', 'cover-names', text('Título', 'title', 80), text('Artista', 'artist', 60)),
        el('p', 'muted', 'Las tiendas solo admiten aquí el título y el nombre del artista.'),
        el('h3', '', 'Tipo de letra'), el('div', 'cover-faces', ...faces),
        el('div', 'cover-pairs',
          select({ label: 'Lugar', options: Object.entries(PLACES), value: L.place, onChange: set('place'), key: 'cv-place' }),
          select({ label: 'Acabado', options: Object.entries(FINISHES), value: L.finish, onChange: set('finish'), key: 'cv-finish' }),
          select({ label: 'Alineación', options: [['auto', 'La de la composición'], ...Object.entries(ALIGNS)], value: L.align, onChange: set('align'), key: 'cv-align' }),
          select({ label: 'Mayúsculas', options: [['auto', 'Las de la letra'], ['si', 'Todo en mayúsculas'], ['no', 'Como lo escribes']], value: L.caps, onChange: set('caps'), key: 'cv-caps' })),
        el('div', 'cover-sliders',
          slider({ label: 'Tamaño', min: 0.4, max: 1.6, step: 0.02, value: L.size, format: fmt.pct, key: 'cv-size', onInput: (v) => change((x) => { x.lettering.size = v; }, { soft: true, redrawAll: false }) }),
          slider({ label: 'Espacio entre letras', min: -0.05, max: 0.4, step: 0.01, value: L.spacing, format: (v) => `${Math.round(v * 100)}`, key: 'cv-spacing', onInput: (v) => change((x) => { x.lettering.spacing = v; }, { soft: true, redrawAll: false }) })),
        el('div', 'row-wrap', el('label', 'cover-ink', ink, el('span', '', 'Color de la letra')), L.ink !== 'auto' && button('Elegirlo por contraste', () => set('ink')('auto'), { className: 'btn small', key: 'cv-ink-auto' })),
      ];
    },
    frame() {
      const f = s.now.frame;
      const move = (k) => (v) => change((x) => { x.frame[k] = v; }, { soft: true, redrawAll: k === 'zoom' && (v === 1) !== (s.now.frame.zoom === 1) });
      const near = f.zoom > 1;
      // The drawing waits as it was, with its letters; a cover opened again with its photo goes back to the first idea.
      const undress = () => { const back = s.drawing ?? s.options[0]; change((x) => { delete x.mix; delete x.take; const { family, mix, take, seed, lettering, grain, vignette } = structuredClone(back); Object.assign(x, { family, seed, grain, vignette, ...(mix && { mix }), ...(take && { take }), ...(!s.locks.lettering && { lettering }) }); }); };
      const usePhoto = (id, extra = {}) => {
        if (s.now.family !== 'photo') s.drawing = structuredClone(s.now);
        change((x) => { x.photo = { id, look: x.photo?.look ?? 'natural', clear: true, ...extra }; x.family = 'photo'; });
        if (s.now.photo.clear) settle();
      };
      // The title looks for the place where it leaves the subject alone, unless the person has pinned it.
      const settle = async () => {
        if (s.locks.lettering) return;
        const { id } = s.now.photo;
        const lettering = await letteringFor(s.now).catch(() => null);
        if (lettering && s.now.family === 'photo' && s.now.photo?.id === id && !s.locks.lettering) change((x) => { x.lettering = { ...x.lettering, place: lettering.place, align: lettering.align, size: lettering.size }; });
      };
      const pick = filePicker(s.now.photo ? 'Cambiar la foto' : 'Poner una foto mía', async ([file]) => {
        try {
          const { blob, small } = await readPhoto(file);
          const id = newImageId();
          await putCoverImage(id, blob);
          usePhoto(id);
          say(small ? 'Foto puesta. Es pequeña para una tienda: en grande puede verse borrosa.' : 'Foto puesta. Se guarda en este navegador, sin el lugar ni la cámara.');
        } catch (err) { say(err.message); }
      }, { accept: 'image/*', className: 'btn', name: 'image', key: 'cv-photo' });
      return [
        el('h3', '', 'Encuadre'), el('div', 'cover-sliders',
          slider({ label: 'Acercar', min: 1, max: 3, step: 0.01, value: f.zoom, format: (v) => `${v.toFixed(2).replace('.', ',')}×`, key: 'cv-zoom', onInput: move('zoom') }),
          near && slider({ label: 'De lado a lado', min: -1, max: 1, step: 0.01, value: f.x, key: 'cv-x', onInput: move('x') }),
          near && slider({ label: 'De arriba abajo', min: -1, max: 1, step: 0.01, value: f.y, key: 'cv-y', onInput: move('y') })),
        near && el('p', 'muted', 'También puedes arrastrar la carátula.'),
        el('h3', '', 'Acabado'), el('div', 'cover-sliders',
          slider({ label: 'Grano', min: 0, max: 1, step: 0.01, value: s.now.grain, format: fmt.pct, key: 'cv-grain', onInput: (v) => change((x) => { x.grain = v; }, { soft: true, redrawAll: false }) }),
          slider({ label: 'Bordes oscuros', min: 0, max: 1, step: 0.01, value: s.now.vignette, format: fmt.pct, key: 'cv-vignette', onInput: (v) => change((x) => { x.vignette = v; }, { soft: true, redrawAll: false }) })),
        el('h3', '', 'Tu foto'), el('div', 'row-wrap', pick, s.now.photo && button(s.now.family === 'photo' ? 'Volver al dibujo' : 'Usar la foto', () => (s.now.family === 'photo' ? undress() : usePhoto(s.now.photo.id, s.now.photo)), { className: 'btn', key: 'cv-photo-off' })),
        s.now.family === 'photo' && segmented(Object.entries(LOOKS), s.now.photo.look, (v) => change((x) => { x.photo.look = v; }), 'Aspecto de la foto'),
        s.now.family === 'photo' && checkbox({ label: 'Dejar libre el motivo', checked: !!s.now.photo.clear, key: 'cv-photo-clear', title: 'Coloca el título y mueve o encoge la foto para que las letras no tapen lo principal. También recorta el papel que rodea algunas imágenes.', onChange: (v) => { change((x) => { x.photo.clear = v; }); if (v) settle(); } }),
        imageModel(app, () => s.now, { onImage: (id) => usePhoto(id, { made: true, look: 'natural' }), say, signal: jobs.signal }),
        el('h3', '', 'La canción'), el('p', 'muted', s.now.traits.heard ? 'La forma sale de la mezcla, medida sobre el sonido.' : 'La forma sale de las notas y los volúmenes de tu canción.'),
        el('div', 'row-wrap',
          button('Leer la canción otra vez', () => { s.traits = songTraits(p); change((x) => { x.traits = s.traits; }); s.options = ideas(); drawStrip(); say('Leída tal como está ahora.'); }, { className: 'btn', icon: 'redo', key: 'cv-read' }),
          button('Medir la mezcla', hear, { className: 'btn', icon: 'wave', disabled: !!s.busy || !songSteps(p), key: 'cv-hear', title: 'Calcula la mezcla en silencio y usa su forma real' })),
      ];
    },
    files() {
      const save = (id, type) => work(`Pintando ${SIZES[id].w} × ${SIZES[id].h}`, async () => {
        const blob = await coverFile(s.now, id, type, { onProgress: (x) => bar(x) });
        const name = `${slug(s.now.title || p.name)}-${SIZES[id].w}x${SIZES[id].h}.${type}`;
        download(blob, name);
        return `${name}, ${megabytes(blob.size)}. Está en tu carpeta de descargas.`;
      });
      const video = (w, h, sound) => work('Grabando el bucle', async () => {
        const { seconds, bars } = loopOf(s.now.traits.bpm);
        const audio = sound ? await loudest(bars, seconds) : null;
        const r = await recordLoop(s.now, { w, h, sound: audio, loops: sound ? Math.max(1, Math.round(8 / seconds)) : 1, signal: jobs.signal, onProgress: bar });
        if (!r) return 'Parado.';
        const name = `${slug(s.now.title || p.name)}-${w}x${h}.${r.extension}`;
        download(r.blob, name);
        return `${name}: ${r.seconds.toFixed(1).replace('.', ',')} s, ${megabytes(r.blob.size)}${r.fps < 24 ? `. Este equipo solo llegó a ${Math.round(r.fps)} imágenes por segundo` : ''}.`;
      });
      const format = videoFormat();
      const off = !!s.busy;
      return [
        el('p', 'muted', 'El título, el artista y la carátula van también dentro del archivo que exportes, sea WAV, FLAC o Ligero, y del paquete para otro programa.'),
        ...Object.entries(SIZES).map(([id, x]) => el('div', 'cover-file', el('i', `cover-shape ${x.w > x.h ? 'wide' : x.w < x.h ? 'tall' : ''}`), el('div', '', el('strong', '', x.name), el('small', 'muted', x.desc)), ...x.types.map((type) => button(type.toUpperCase(), () => save(id, type), { className: 'btn', disabled: off, label: `Guardar ${x.name} en ${type.toUpperCase()}`, key: `cv-${id}-${type}` })))),
        el('h3', '', 'Animada'),
        format ? el('p', 'muted', `Un bucle de ${loopOf(s.now.traits.bpm).bars} compases que respira con tu bombo, en ${format[1].toUpperCase()}. Con sonido dura unos segundos más y lleva tu parte más fuerte. ${globalThis.VideoEncoder ? 'Tarda unos segundos.' : 'Se graba a tiempo real y en silencio.'}`) : el('p', 'muted', 'Este navegador no sabe grabar vídeo. Prueba con Chrome o Edge.'),
        format && el('div', 'row-wrap', ...[['Cuadrada', 1080, 1080], ['Vertical', 1080, 1920]].flatMap(([name, w, h]) => [
          button(`${name}, muda`, () => video(w, h, false), { className: 'btn', icon: 'play', disabled: off, key: `cv-film-${h}` }),
          button(`${name} con sonido`, () => video(w, h, true), { className: 'btn', icon: 'wave', disabled: off || !songSteps(p), key: `cv-film-${h}-s` })])),
      ];
    },
  };

  const meter = el('progress', 'cover-bar');
  meter.max = 1;
  meter.setAttribute('aria-label', 'Progreso');
  const bar = (x) => { meter.value = x; };
  async function work(label, fn) {
    if (s.busy) return;
    if (app.playing) app.stop();
    if (s.moving) { s.moving = false; paint(); }
    s.busy = label;
    bar(0); say(`${label}…`); draw();
    try { say(await fn()); } catch (err) { say(`No se pudo: ${err.message}`); }
    s.busy = null;
    if (!jobs.signal.aborted) draw();
  }
  const hear = () => work('Midiendo la mezcla', async () => {
    const audio = await renderProject(p, { mode: 'song', buffers: app.buffers, onProgress: bar });
    s.traits = withMix(songTraits(p), Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i)), audio.sampleRate);
    change((x) => { x.traits = s.traits; });
    s.options = ideas(); drawStrip();
    return 'Medida. La carátula sigue ahora la forma real del sonido.';
  });
  /** The loudest bars of the song, cut to the length of the loop. */
  async function loudest(bars, seconds) {
    const e = s.now.traits.energy;
    const total = songSteps(p);
    const top = e.indexOf(Math.max(...e));
    const start = Math.max(0, Math.min(total - bars * 16, Math.round(((top / e.length) * total) / 16) * 16));
    const audio = await renderProject(p, { mode: 'song', range: { start, end: start + bars * 16 }, buffers: app.buffers, onProgress: (x) => bar(x * 0.3) });
    const size = Math.min(audio.length, Math.round(seconds * audio.sampleRate));
    const cut = new AudioBuffer({ numberOfChannels: audio.numberOfChannels, length: size, sampleRate: audio.sampleRate });
    const fade = Math.round(audio.sampleRate * 0.012);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const from = audio.getChannelData(c);
      const to = cut.getChannelData(c);
      to.set(from.subarray(0, size));
      // The tail of the last hit joins the first one, so the seam is not heard.
      for (let i = 0; i < fade; i++) { const k = i / fade; to[size - fade + i] *= 1 - k; to[i] = to[i] * k + (from[size + i] ?? 0) * (1 - k); }
    }
    return cut;
  }

  function drawFoot() {
    const same = p.cover && JSON.stringify(p.cover) === JSON.stringify(s.now);
    redraw(foot, s.busy ? meter : '', live, el('div', 'row-wrap',
      p.cover && button('Quitarla de la canción', () => { app.commit('Quitar la carátula', (q) => { delete q.cover; }); say('La canción se queda sin carátula. Puedes deshacerlo con Ctrl+Z.'); draw(); }, { className: 'btn', icon: 'trash', key: 'cv-drop', disabled: !!s.busy }),
      el('span', 'spacer'),
      button(same ? 'Guardada con la canción' : p.cover ? 'Guardar los cambios' : 'Usar esta carátula', keep, { className: 'btn accent', icon: 'save', key: 'cv-save', disabled: same || !!s.busy })));
  }
  function keep() {
    app.commit(p.cover ? 'Cambiar la carátula' : 'Poner carátula', (q) => { q.cover = structuredClone(s.now); });
    if (s.now.artist !== app.ui.coverArtist) { app.ui.coverArtist = s.now.artist; app.saveUi(); }
    say('Guardada con la canción. La verás en «Mis canciones», junto al nombre y dentro de lo que exportes.');
    drawFoot();
  }
  const drawPanel = () => draw();
  function draw() {
    drawTools();
    redraw(panel, segmented(TABS, s.tab, (v) => { s.tab = v; draw(); panel.scrollTop = 0; }, 'Qué cambiar'), el('div', 'cover-pane', ...[panels[s.tab]()].flat().filter(Boolean)));
    drawFoot();
  }

  // Drag the picture to frame it, once it is bigger than its frame.
  easel.addEventListener('pointerdown', (e) => {
    if (s.now.frame.zoom <= 1 || e.button !== 0) return;
    easel.setPointerCapture(e.pointerId);
    const from = { ...s.now.frame };
    const box = easel.getBoundingClientRect();
    const reach = (size) => (size * (from.zoom - 1)) / 2;
    const move = (ev) => change((x) => { x.frame.x = Math.max(-1, Math.min(1, from.x - (ev.clientX - e.clientX) / reach(box.width))); x.frame.y = Math.max(-1, Math.min(1, from.y - (ev.clientY - e.clientY) / reach(box.height))); }, { soft: true, redrawAll: false });
    const stop = () => { easel.removeEventListener('pointermove', move); if (s.tab === 'frame') draw(); };
    easel.addEventListener('pointermove', move);
    easel.addEventListener('pointerup', stop, { once: true });
    easel.addEventListener('pointercancel', stop, { once: true });
  });
  d.node.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.target.matches('input[type="text"]')) return;
    if (e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) travel(s.future, s.past); else travel(s.past, s.future); }
    if (e.key.toLowerCase() === 'y') { e.preventDefault(); travel(s.future, s.past); }
  });

  easel.dataset.frame = s.frame;
  if (!quiet()) body.dataset.lively = '1';
  draw();
  paint();
  drawStrip();
  return d;
}
