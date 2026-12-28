// «Generar» tab: editable parts from the app's own styles, lyrics from the local model, and audio from the local generator.
import { placeTake } from '../arrange.js';
import { audioKey, captionFor, engines, jobAudio, jobState, makeMusic, splitStems, writeLyrics } from '../ai.js';
import { sectionKey } from '../lyrics.js';
import { MOMENTS, PARTS, pourStyle } from '../pour.js';
import { cloneProject, makeTrack, STEPS_PER_BAR } from '../project.js';
import { FAMILIES, styleById, STYLES } from '../styles.js';
import { isOrchestra, orchestrate, ORCHESTRA_STYLES, removeOrchestra } from '../orchestra.js';
import { KITS, playForReal } from '../realband.js';
import { libraryEntries } from '../library/bank.js';
import { stepSeconds, uid } from '../util.js';
import { button, checkbox, el, redraw, segmented, select, textField } from './controls.js';
import { trackArt } from './icons.js';
import { motorStage } from './motor.js';
import { core } from './motor-art.js';
import { line, openJobs, watch } from '../engine/client.js';

const LANGS = [['es', 'Español'], ['en', 'English'], ['he', 'עברית']];
const SIZES = [['short', 'Cortos', 6], ['mid', 'Medios', 8], ['long', 'Largos', 11]];
const STEM_NAMES = { drums: ['Batería IA', 'audio', '#ff5d7a'], bass: ['Bajo IA', 'audio', '#7b8cff'], other: ['Resto IA', 'audio', '#48e5c2'], vocals: ['Voces IA', 'mic', '#7dffa8'] };
const newSeed = () => Math.floor(Math.random() * 1e6);

export function generatePanel(app) {
  let have = null; // which engines answer
  let asked = 0;
  const parts = { style: null, moment: 'Verso', on: new Set(PARTS.map((x) => x.id)), next: null, last: '' };
  const words = { section: 'Coro', lang: 'es', size: 'mid', lines: 4, theme: '', draft: null, busy: false, error: '', stop: null };
  const sound = { caption: null, bars: 8, sing: false, job: null, seconds: 0, error: '', takes: null, seed: 0, playing: false };

  const stage = motorStage(app);
  app.openMotor = (room) => stage.open(room);
  let before = 0;
  watch(({ finished }) => { // the card only counts; the stage tells the rest
    const n = openJobs().length;
    if (n !== before || finished.length) { before = n; redrawMe(); }
  });
  function motorCard() {
    const jobs = openJobs();
    const now = jobs.find((j) => j.state === 'running');
    const ready = line.jobs.filter((j) => j.state === 'done' && ['song', 'lyrics'].includes(j.kind));
    const go = (room, text, ic) => button(text, () => stage.open(room), { className: 'btn', icon: ic, key: `motor:${room}` });
    return el('section', 'gen-card gen-motor',
      el('div', 'gen-motor-top', core({ state: now ? 'work' : jobs.length ? 'wait' : 'idle', progress: now?.progress?.fraction ?? null, size: 84 }),
        el('div', '', el('h3', '', 'Motor Nova'), el('p', 'hint', now ? `Trabajando en «${now.title}».` : jobs.length ? `${jobs.length === 1 ? 'Un trabajo espera' : `${jobs.length} trabajos esperan`} su turno.` : 'Escribe la letra entera, crea varias tomas de tu canción y compáralas al mismo volumen.'))),
      button('Abrir el motor', () => stage.open(), { className: 'btn accent', icon: 'spark', key: 'motor-open' }),
      el('div', 'row-wrap', go('letra', 'Letra', 'lyrics'), go('cancion', 'Canción', 'wave'), go('tomas', ready.some((j) => j.kind === 'song') ? `Tomas (${ready.filter((j) => j.kind === 'song').length})` : 'Tomas', 'star'), go('turno', jobs.length ? `Turno (${jobs.length})` : 'Turno', 'clock')));
  }

  const redrawMe = () => { if (app.ui.dockTab === 'generate' && app.ui.dockOpen) app.panels.dock.render(); };
  async function look() {
    asked = Date.now();
    have = await engines();
    redrawMe();
  }
  const style = () => styleById(parts.style ?? (STYLES.find((s) => s.template === app.project.genre) ?? STYLES.find((s) => s.subId === app.project.subgenre) ?? STYLES[0]).id);

  // ---------- editable parts ----------

  function pour() {
    if (!parts.on.size) return app.status('Elige al menos una parte: batería, bajo, acordes o melodía.', 'warn');
    const seed = parts.next ?? newSeed(); // what was just heard, or a surprise
    parts.next = null;
    let r;
    app.commit(`Generar ${style().name}`, (p) => { r = pourStyle(p, { style: style(), seed, parts: [...parts.on], moment: parts.moment }); });
    parts.last = r.tracks.length ? `${r.tracks.join(', ')}.` : 'Este momento del estilo no toca esas partes. Prueba con el coro.';
    app.status(r.tracks.length ? `${style().name} en el patrón ${app.project.currentPattern}. Con Ctrl+Z vuelves a lo anterior.` : parts.last, r.tracks.length ? 'good' : 'warn');
    app.refresh();
  }

  /** Hear the result over a copy, without touching the song. */
  async function listen() {
    if (!parts.on.size) return app.status('Elige al menos una parte: batería, bajo, acordes o melodía.', 'warn');
    parts.next = newSeed();
    const copy = cloneProject(app.project);
    pourStyle(copy, { style: style(), seed: parts.next, parts: [...parts.on], moment: parts.moment });
    const id = copy.currentPattern;
    copy.clips = copy.tracks.filter((t) => t.type !== 'audio').map((t) => ({ id: uid('c'), track: t.id, start: 0, length: copy.patterns[id].bars * STEPS_PER_BAR, mute: false, pattern: id, offset: 0 }));
    copy.sections = [{ id: 's', label: 'Coro', start: 0, length: copy.patterns[id].bars * STEPS_PER_BAR }];
    app.refresh();
    await app.preview(copy, null);
  }

  function partsCard() {
    const s = style();
    const templates = STYLES.filter((x) => x.template);
    const pick = select({ label: 'Estilo', key: 'gen-style', options: [{ group: 'Canciones completas', options: templates.map((x) => [x.id, x.name]) }, ...FAMILIES.map((f) => ({ group: f.name, options: STYLES.filter((x) => x.subId && x.family === f.id).map((x) => [x.id, x.name]) }))], value: s.id, onChange: (v) => { parts.style = v; parts.next = null; parts.last = ''; sound.caption = null; app.refresh(); } });
    return el('section', 'gen-card',
      el('h3', '', 'Partes que puedes editar'),
      el('p', 'muted', `Escribe notas y golpes en el patrón ${app.project.currentPattern}, en tu tono y a tu tempo.`),
      el('div', 'row-wrap', pick, select({ label: 'Momento', key: 'gen-moment', options: MOMENTS, value: parts.moment, onChange: (v) => { parts.moment = v; parts.next = null; app.refresh(); } })),
      el('div', 'gen-parts', ...PARTS.map((x) => button('', () => { parts.next = null; parts.on.has(x.id) ? parts.on.delete(x.id) : parts.on.add(x.id); app.refresh(); }, { className: 'gen-part', pressed: parts.on.has(x.id), label: x.name, key: `gen:${x.id}` })).map((b, i) => { b.append(trackArt(PARTS[i].icon, 38), el('span', '', PARTS[i].name)); return b; })),
      el('div', 'row-wrap', button(parts.next ? 'Usar la que sonó' : 'Generar', pour, { className: 'btn accent', icon: 'spark', key: 'gen-go' }), button(parts.next ? 'Escuchar otra' : 'Escuchar antes', listen, { icon: 'play', key: 'gen-listen' })),
      el('p', 'hint', parts.last ? `Hecho: ${parts.last}` : 'Sustituye solo las partes marcadas. Lo demás no se toca.'));
  }

  // ---------- orchestra and recorded band ----------

  const orq = { style: 'amplia', all: false, next: null, last: '' };
  const band = { kit: KITS[0][0], last: '' };
  const orqPatterns = (p) => (orq.all ? Object.keys(p.patterns) : [p.currentPattern]);

  function addOrchestra() {
    const seed = orq.next ?? newSeed();
    orq.next = null;
    let r;
    app.commit('Orquestar', (p) => { r = orchestrate(p, { style: orq.style, patterns: orqPatterns(p), seed }); });
    orq.last = r.tracks.length ? `${r.tracks.join(', ')}.` : 'En este momento de la canción ese carácter no pide a nadie. Prueba en el coro.';
    app.status(r.tracks.length ? `Orquesta «${ORCHESTRA_STYLES[orq.style].name}» escrita ${orq.all ? 'en toda la canción' : `en el patrón ${app.project.currentPattern}`}. Cada nota se puede editar.` : orq.last, r.tracks.length ? 'good' : 'warn');
    app.refresh();
  }
  async function hearOrchestra() {
    orq.next = newSeed();
    const copy = cloneProject(app.project);
    orchestrate(copy, { style: orq.style, patterns: [copy.currentPattern], seed: orq.next });
    const id = copy.currentPattern;
    const length = copy.patterns[id].bars * STEPS_PER_BAR;
    copy.clips = copy.tracks.filter((t) => t.type !== 'audio').map((t) => ({ id: uid('c'), track: t.id, start: 0, length, mute: false, pattern: id, offset: 0 }));
    copy.sections = [{ id: 's', label: 'Coro', start: 0, length }];
    app.refresh();
    app.status('Preparando la orquesta…');
    await app.preview(copy, null);
  }

  function orchestraCard() {
    if (!libraryEntries().length) return null;
    const has = app.project.tracks.some(isOrchestra);
    return el('section', 'gen-card',
      el('h3', '', 'Orquesta alrededor de tu canción'),
      el('p', 'muted', 'Lee tus acordes y escribe cuerdas, vientos, arpa y timbales grabados. Lo tuyo no se toca.'),
      el('div', 'gen-styles', ...Object.entries(ORCHESTRA_STYLES).map(([id, x]) => button(x.name, () => { orq.style = id; orq.next = null; app.refresh(); }, { className: 'art-chip', pressed: orq.style === id, title: x.desc, key: `orq:${id}` }))),
      el('p', 'hint', ORCHESTRA_STYLES[orq.style].desc),
      checkbox({ label: 'En toda la canción, más o menos llena según la sección', checked: orq.all, key: 'orq-all', onChange: (v) => { orq.all = v; } }),
      el('div', 'row-wrap', button(orq.next ? 'Usar la que sonó' : 'Orquestar', addOrchestra, { className: 'btn accent', icon: 'spark', key: 'orq-go' }), button(orq.next ? 'Escuchar otra' : 'Escuchar antes', hearOrchestra, { icon: 'play', key: 'orq-listen' }),
        has && button('Quitar la orquesta', () => { app.commit('Quitar la orquesta', removeOrchestra); orq.last = ''; }, { icon: 'trash', key: 'orq-off' })),
      orq.last && el('p', 'hint', `Hecho: ${orq.last}`));
  }

  function bandCard() {
    if (!libraryEntries().length) return null;
    const go = (what) => {
      let r;
      app.commit('Pasar a instrumentos grabados', (p) => { r = playForReal(p, { kit: band.kit, ...what }); });
      band.last = r.changed.length ? `${r.changed.join(', ')} ahora ${r.changed.length === 1 ? 'suena grabada' : 'suenan grabadas'}.${r.kept.length ? ` Se queda como estaba: ${r.kept.join(', ')}.` : ''}` : 'Todo lo que se puede pasar ya está grabado.';
      app.status(band.last, 'good');
      app.refresh();
    };
    return el('section', 'gen-card',
      el('h3', '', 'Tocada de verdad'),
      el('p', 'muted', 'Cambia baterías, bajos, guitarras, pianos y cuerdas de sinte por instrumentos grabados. Tus notas y tu mezcla se quedan.'),
      select({ label: 'Batería', key: 'band-kit', options: KITS, value: band.kit, onChange: (v) => { band.kit = v; } }),
      el('div', 'row-wrap', button('Toda la canción', () => go({}), { className: 'btn accent', icon: 'spark', key: 'band-go' }), button('Solo la batería', () => go({ instruments: false }), { key: 'band-drums' })),
      band.last && el('p', 'hint', band.last));
  }

  // ---------- lyrics ----------

  async function write() {
    const p = app.project;
    words.busy = true;
    words.error = '';
    words.stop = new AbortController();
    redrawMe();
    try {
      const context = p.lyricBook.filter((l) => l.text.trim() && sectionKey(l.label) !== sectionKey(words.section)).map((l) => `[${l.label}]\n${l.text}`).join('\n');
      words.draft = { section: words.section, lang: words.lang, lines: await writeLyrics({ section: words.section, lang: words.lang, lines: words.lines, syllables: SIZES.find((x) => x[0] === words.size)[2], theme: words.theme, mood: style().desc, context }, AbortSignal.any([words.stop.signal, AbortSignal.timeout(240000)])) };
    } catch (e) {
      words.error = e.name === 'AbortError' ? '' : e.name === 'TimeoutError' ? 'Tardó demasiado: la tarjeta gráfica está ocupada con otra cosa.' : `No salió: ${e.message}.`;
    }
    words.busy = false;
    redrawMe();
  }

  function keepDraft() {
    const { section, lang, lines } = words.draft;
    const text = lines.map((l) => l.text).join('\n');
    app.commit('Usar letra generada', (p) => {
      let page = p.lyricBook.find((l) => l.label === section) ?? p.lyricBook.find((l) => sectionKey(l.label) === sectionKey(section));
      if (!page) p.lyricBook.push(page = { id: uid('l'), label: section, lang, text: '', note: '' });
      // Anything already written stays: the draft goes below it.
      page.text = page.text.trim() ? `${page.text.trimEnd()}\n\n${text}` : text;
      page.lang = lang;
      app.ui.lyric = page.id;
    });
    words.draft = null;
    app.setUi({ dockTab: 'lyrics' });
    app.status(`La letra está en «${section}». Cámbiala hasta que suene a ti.`, 'good');
  }

  function lyricsCard() {
    const sections = [...new Set([...app.project.sections.map((s) => s.label), 'Verso', 'Precoro', 'Coro', 'Puente'])];
    const d = words.draft;
    return el('section', 'gen-card',
      el('h3', '', 'Letra'),
      el('p', 'muted', have?.text ? 'La escribe el modelo de tu PC, sin conexión.' : 'Necesita Ollama con un modelo instalado en este PC.'),
      el('div', 'row-wrap', select({ label: 'Sección', key: 'gen-section', options: sections.map((x) => [x, x]), value: words.section, onChange: (v) => { words.section = v; } }), select({ label: 'Versos', key: 'gen-lines', options: [2, 4, 6, 8].map((n) => [n, String(n)]), value: words.lines, onChange: (v) => { words.lines = Number(v); } })),
      el('div', 'row-wrap', segmented(LANGS, words.lang, (v) => { words.lang = v; app.refresh(); }, 'Idioma'), segmented(SIZES.map(([id, name]) => [id, name]), words.size, (v) => { words.size = v; app.refresh(); }, 'Longitud de los versos')),
      textField({ label: 'De qué va', key: 'gen-theme', value: words.theme, maxLength: 200, placeholder: 'Volver a casa cuando ya no es tu casa', onChange: (v) => { words.theme = v; } }),
      words.busy ? el('div', 'gen-wait', el('progress'), el('span', '', 'Escribiendo…'), button('Parar', () => words.stop.abort(), { className: 'btn small' }))
        : button(d ? 'Escribir otra' : 'Escribir', write, { className: `btn${d ? '' : ' accent'}`, icon: 'lyrics', key: 'gen-write', disabled: !have?.text }),
      words.error && el('p', 'gen-error', words.error),
      d && el('div', 'gen-draft', (() => { const b = el('div', 'gen-lines', ...d.lines.map((l) => el('p', '', el('span', '', l.text), el('small', '', String(l.syllables))))); b.dir = d.lang === 'he' ? 'rtl' : 'ltr'; b.lang = d.lang; return b; })(),
        el('div', 'row-wrap', button(`Usar en ${d.section}`, keepDraft, { className: 'btn accent', key: 'gen-keep' }), button('Descartar', () => { words.draft = null; app.refresh(); }, { className: 'btn' }))));
  }

  // ---------- audio ----------

  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  async function follow(id) {
    for (;;) {
      const j = await jobState(id);
      sound.seconds = j.seconds;
      if (j.state === 'error') throw new Error(j.error);
      if (j.state === 'done') return j;
      const label = document.querySelector('[data-gen-clock]');
      if (label) label.textContent = `${j.seconds} s`;
      await wait(1500);
    }
  }

  async function compose() {
    const p = app.project;
    Object.assign(sound, { job: 'music', error: '', takes: null, seconds: 0, seed: newSeed() });
    redrawMe();
    try {
      const lyrics = sound.sing ? p.lyricBook.filter((l) => l.text.trim()).map((l) => `[${l.label}]\n${l.text}`).join('\n\n') : '';
      const { id } = await makeMusic({ caption: sound.caption ?? captionFor(style()), seconds: Math.max(10, sound.bars * STEPS_PER_BAR * stepSeconds(p.bpm)), bpm: p.bpm, key: audioKey(p), seed: sound.seed, lyrics, lang: p.lyricBook[0]?.lang });
      await follow(id);
      sound.takes = { id, name: `Boceto ${style().name}`, file: await jobAudio(id, 'mix', `Boceto ${style().name}`) };
      app.status('El boceto está listo. Escúchalo antes de ponerlo en la canción.', 'good');
    } catch (e) {
      sound.error = e.message;
    }
    sound.job = null;
    redrawMe();
  }

  /** Put audio files on tracks of their own, all starting at the same bar. */
  async function place(files) {
    const step = Math.floor(app.playhead / STEPS_PER_BAR) * STEPS_PER_BAR;
    const takes = await app.panels.dock.record.store(files.map((f) => f.file));
    if (takes.length !== files.length) return;
    app.commit('Añadir boceto de IA', (p) => files.forEach((f, i) => {
      const t = makeTrack({ kind: f.kind, name: f.name });
      if (f.color) t.color = f.color;
      p.tracks.push(t);
      placeTake(p, t.id, takes[i], step, takes[i].seconds);
      app.sel.track = t.id;
    }));
    app.refresh();
    app.status(`${files.length > 1 ? 'Las pistas están' : 'El boceto está'} en el compás ${step / STEPS_PER_BAR + 1}.`, 'good');
  }

  async function split() {
    Object.assign(sound, { job: 'stems', error: '', seconds: 0 });
    redrawMe();
    try {
      const { id } = await splitStems(sound.takes.id);
      const j = await follow(id);
      await place(await Promise.all(j.files.map(async (f) => ({ file: await jobAudio(id, f, STEM_NAMES[f][0]), name: STEM_NAMES[f][0], kind: STEM_NAMES[f][1], color: STEM_NAMES[f][2] }))));
    } catch (e) {
      sound.error = e.message;
    }
    sound.job = null;
    redrawMe();
  }

  function audioCard() {
    const p = app.project;
    const area = el('textarea', 'text');
    Object.assign(area, { rows: 2, maxLength: 500, value: sound.caption ?? captionFor(style()), dir: 'auto' });
    area.dataset.key = 'gen-caption';
    area.setAttribute('aria-label', 'Descripción del sonido');
    area.addEventListener('input', () => { sound.caption = area.value; });
    const t = sound.takes;
    let player = null;
    if (t) {
      player = el('audio');
      player.controls = true;
      player.src = t.url ??= URL.createObjectURL(t.file);
      player.setAttribute('aria-label', t.name);
    }
    const has = p.lyricBook.some((l) => l.text.trim());
    return el('section', 'gen-card',
      el('h3', '', 'Audio'),
      el('p', 'muted', have?.music ? `Un boceto grabado, a ${p.bpm} BPM. Lo genera tu tarjeta gráfica y puede tardar un par de minutos.` : 'Este PC no tiene el generador de audio (ACE-Step). Las partes y los sonidos de la app funcionan sin él.'),
      have?.music && el('label', 'control', el('span', 'row', 'Cómo suena'), area),
      have?.music && el('div', 'row-wrap', select({ label: 'Duración', key: 'gen-bars', options: [4, 8, 16, 32].map((n) => [n, `${n} compases`]), value: sound.bars, onChange: (v) => { sound.bars = Number(v); } }), has && checkbox({ label: 'Cantar mi letra', checked: sound.sing, onChange: (v) => { sound.sing = v; } })),
      have?.music && (sound.job ? el('div', 'gen-wait', el('progress'), el('span', '', sound.job === 'stems' ? 'Separando en pistas…' : 'Componiendo…'), (() => { const c = el('b', '', `${sound.seconds} s`); c.dataset.genClock = ''; return c; })())
        : button(t ? 'Componer otro' : 'Componer', compose, { className: `btn${t ? '' : ' accent'}`, icon: 'wave', key: 'gen-audio' })),
      sound.error && el('p', 'gen-error', sound.error),
      t && !sound.job && el('div', 'gen-draft', player, el('div', 'row-wrap', button('Poner en la canción', () => place([{ file: t.file, name: 'Boceto IA', kind: 'audio' }]), { className: 'btn accent', key: 'gen-place' }), have.stems && button('Separar en pistas', split, { icon: 'scissors', key: 'gen-split' }))),
      have?.music && el('p', 'hint', 'Es una idea para arrancar: antes de publicar algo con audio generado, revisa la licencia del modelo.'));
  }

  return {
    render(root) {
      if (Date.now() - asked > 60000) look();
      redraw(root, (() => { const box = el('div', 'gen', ...[motorCard(), partsCard(), orchestraCard(), bandCard(), lyricsCard(), audioCard()].filter(Boolean)); box.dataset.scroll = 'gen'; return box; })());
    },
  };
}
