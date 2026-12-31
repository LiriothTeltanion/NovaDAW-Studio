// «Motor Nova»: the stage where a lyric is written, a song is made and its takes are compared. Everything heavy happens
// in the server's waiting line; this only orders, shows and places the results.
import { placeTake } from '../arrange.js';
import { captionFor } from '../ai.js';
import { encodeWav } from '../audio/wav.js';
import { renderProject } from '../audio/sequencer.js';
import { audioFile, audioUrl, call, cancel, forget, line, openJobs, order, readEngine, sendAudio, watch } from '../engine/client.js';
import { contextOfSong } from '../engine/atlas-context.js';
import { contextForWords, hasContext, musicalContext, provideContext } from '../engine/context.js';
import { MEASURES, measureLyric, melodyPhrases } from '../engine/lyric-measure.js';
import { barAt, beatShift, onTheBeat, placeStems, STEM_LOOKS, trusted } from '../engine/place.js';
import { LIMITS, sectionsOf, songOrder } from '../engine/song-plan.js';
import { loadHebrew } from '../engine/hebrew-words.js';
import { endingOf, loadEnglish, rhymes } from '../engine/sounds-of-words.js';
import { CHARACTER_PARTS } from '../engine/take-character.js';
import { KEY_TIE, readKey, TAKE_PARTS } from '../engine/take-measure.js';
import { UNCLEAR, worstStretch } from '../engine/words-heard.js';
import { sectionKey } from '../lyrics.js';
import { makeTrack, STEPS_PER_BAR } from '../project.js';
import { STYLES } from '../styles.js';
import { keyLabel } from '../theory.js';
import { uid } from '../util.js';
import { button, checkbox, dialog, el, iconButton, redraw, segmented, select, slider, textField } from './controls.js';
import { icon } from './icons.js';
import { bars, core, HUES, ghostTakes, takeDisc, verseArt } from './motor-art.js';

const LANGS = [['es', 'Español'], ['en', 'English'], ['he', 'עברית']];
const ROOMS = [['letra', 'Letra', 'lyrics'], ['cancion', 'Canción', 'wave'], ['tomas', 'Tomas', 'star'], ['turno', 'Turno', 'clock']];
const HOWS = [['otra', 'De otra manera'], ['concreto', 'Más concreto'], ['intimo', 'Más íntimo'], ['corto', 'Más corto'], ['largo', 'Más largo'], ['rima', 'Que rime mejor']];
const HEBREW_SUNG = 'Cantar en hebreo está en pruebas: sale menos claro que el español. En siete tomas nuestras se entendió entre el 72 y el 90 % de la letra. Pide cuatro o más y quédate con la más clara.';
const HEBREW = 'El hebreo está en pruebas. La app comprueba que cada palabra exista, pero no que la frase diga algo: lee cada verso antes de usarlo.';
// What happens next while a job waits, by the reason it gives.
const AFTER = {
  card: 'Empezará solo en cuanto la suelte. Puedes seguir trabajando o cerrar la página: el turno no se pierde.',
  memory: 'Empezará solo cuando haya sitio. Para ayudar, cierra otro programa pesado o algunas pestañas del navegador.',
  studio: 'Empezará solo al cerrarlo.',
};
const VOICES = [['', 'La que elija'], ['female vocal', 'De mujer'], ['male vocal', 'De hombre'], ['female and male vocals', 'A dúo'], ['choir vocals', 'Coro']];
const KEPT = 'nova-daw-motor';
const TASK = { song: 'Canción nueva', cover: 'Guiada', repaint: 'Tramo nuevo' };
const HOW_MADE = { variar: 'Variación', alargar: 'Alargada', tramo: 'Tramo nuevo', guia: 'Con tu canción como guía' };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'ahora mismo' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'long' }); };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const comma = (n, d = 1) => n.toFixed(d).replace('.', ',').replace('-', '−');

export function motorStage(app) {
  const memory = () => { try { return JSON.parse(localStorage.getItem(KEPT)) ?? {}; } catch { return {}; } };
  const kept = memory();
  const form = { theme: '', view: '', mood: '', hook: '', lang: null, syllables: 8, care: 'cuidado', melody: true, on: null, ...kept.form };
  const song = { caption: null, sing: true, voice: '', takes: 3, search: 6, mode: 'song', strength: 0.65, on: null, ...kept.song };
  let draft = kept.draft ?? null; // { job, title, lang, sections: [{ label, chorus, targets, lines, others }] }
  const ui = { room: 'letra', line: null, word: null, tool: null, take: null, set: null, cut: null, more: 30, error: '', busy: '' };
  let box = null;
  let unwatch = null;
  const save = () => { try { localStorage.setItem(KEPT, JSON.stringify({ form, song, draft })); } catch { /* full or private: it only loses the memory of the form */ } };
  const draw = () => { if (box?.isConnected) redraw(box, ...stage()); };
  const say = (text, tone = 'good') => { app.status(text, tone); };
  const style = () => STYLES.find((s) => s.template === app.project.genre) ?? STYLES.find((s) => s.subId === app.project.subgenre) ?? STYLES[0];
  const lang = () => form.lang ?? app.project.lyricBook[0]?.lang ?? (app.ui.you?.lang || 'es');
  const track = () => app.project;
  provideContext('atlas', () => contextOfSong(app.project));

  /** Run an order and show what went wrong in place, not in a log. */
  async function attempt(label, work) {
    ui.error = '';
    ui.busy = label;
    draw();
    try { return await work(); } catch (e) { if (!e.cancelled) ui.error = `${e.message}${/[.!?]$/.test(e.message) ? '' : '.'}`; return null; } finally { ui.busy = ''; draw(); }
  }

  // ---------- one player for every take: changing take keeps the place, at equal loudness ----------

  const audio = new Audio();
  audio.preload = 'auto';
  const now = { job: null, file: null };
  const isOn = (j, f) => now.job === j && now.file === f;
  function hear(jobId, take) {
    if (isOn(jobId, take.file)) return audio.paused ? audio.play().catch(() => {}) : audio.pause();
    const at = now.job && audio.duration ? audio.currentTime : 0;
    const same = now.job === jobId;
    Object.assign(now, { job: jobId, file: take.file });
    audio.src = audioUrl(jobId, take.file);
    audio.volume = Math.min(1, take.gain ?? 1);
    if (same && at) audio.addEventListener('loadedmetadata', () => { audio.currentTime = Math.min(at, audio.duration - 0.2); }, { once: true });
    if (app.playing) app.stop();
    audio.play().catch(() => {});
    draw();
  }
  for (const e of ['play', 'pause', 'ended']) audio.addEventListener(e, () => { draw(); turn(); });
  let spinning = false;
  function turn() {
    if (spinning) return;
    spinning = true;
    const frame = () => {
      const x = audio.duration ? audio.currentTime / audio.duration : 0;
      for (const d of box?.querySelectorAll('[data-disc]') ?? []) d.firstElementChild?.setProgress?.(d.dataset.disc === `${now.job}/${now.file}` ? x : 0);
      const c = box?.querySelector('[data-clock]');
      if (c && audio.duration) c.textContent = `${clock(audio.currentTime)} / ${clock(audio.duration)}`;
      const s = box?.querySelector('[data-seek]');
      if (s && document.activeElement !== s) s.value = String(Math.round(x * 1000));
      if (box?.isConnected && !audio.paused) requestAnimationFrame(frame); else spinning = false;
    };
    frame();
  }

  // ---------- words ----------

  const labels = () => {
    const mine = [...new Set(track().sections.map((s) => s.label))].filter((l) => !/^(intro|outro|breakdown|solo|final|drop)$/i.test(l));
    return [...new Set([...mine, ...['Verso', 'Precoro', 'Coro', 'Puente'].filter((l) => !mine.some((m) => m.toLowerCase().startsWith(l.slice(0, 3).toLowerCase())))])].slice(0, 12);
  };
  const chosen = () => form.on ?? (track().sections.length ? labels().filter((l) => track().sections.some((s) => s.label === l)).slice(0, 6) : ['Verso', 'Coro']);
  const melodies = () => Object.fromEntries(labels().map((l) => [l, melodyPhrases(track(), l)]).filter(([, f]) => f.length > 1));

  async function write() {
    const on = labels().filter((l) => chosen().includes(l));
    if (!on.length) { ui.error = 'Elige al menos una sección.'; return draw(); }
    const context = musicalContext();
    const tunes = form.melody ? melodies() : {};
    // Pages that are not being rewritten count as already said.
    const written = track().lyricBook.filter((l) => l.text.trim() && !on.some((x) => sectionKey(x) === sectionKey(l.label))).map((l) => l.text);
    await attempt('Pidiendo turno', async () => {
      await order('lyrics', form.theme.trim() || 'Letra sin tema', { lang: lang(), theme: form.theme, view: form.view, mood: form.mood || style().desc, hook: form.hook, syllables: form.syllables, care: form.care, melodies: tunes, written, context, sections: on.map((label) => ({ label })) });
      save();
    });
  }

  function openLyric(job) {
    const r = job.result;
    draft = { job: job.id, title: r.idea.title, idea: r.idea, lang: r.lang, model: r.model, score: r.score, scale: r.scale ?? null, sections: r.sections.map((s) => ({ label: s.label, chorus: s.chorus, targets: s.targets, lines: [...s.lines], made: [...s.lines], says: s.says ?? null, sense: s.sense ?? null, others: s.others.map((o) => o.lines) })) };
    Object.assign(ui, { room: 'letra', line: null, word: null, tool: null });
    save();
    draw();
  }
  const measure = (s) => measureLyric(s.lines, { lang: draft.lang, targets: s.targets, phrases: form.melody ? melodyPhrases(track(), s.label) : [], chorus: s.chorus, hook: s.chorus ? draft.idea.hook ?? '' : '',
    // How natural a sentence sounds was heard by the model when it wrote it: it only holds for lines nobody touched.
    sense: s.sense && s.lines.map((l, i) => (l === s.made?.[i] ? s.sense[i] ?? null : null)), scale: draft.scale ?? null });
  /** Who wrote a line: the model, or the person. Drafts from before this was kept count as the model's. */
  const mine = (s, i) => Boolean(s.made) && !s.made.includes(s.lines[i]) && !s.offered?.includes(s.lines[i]) && !s.others.some((o) => o.includes(s.lines[i]));

  async function reline(how) {
    const { s: si, l: at } = ui.line;
    const s = draft.sections[si];
    ui.tool = { kind: 'linea', wait: true };
    const job = await attempt('Buscando otras maneras', () => order('words', `Verso: ${s.lines[at]}`, { what: 'linea', lang: draft.lang, lines: s.lines, at, how, chorus: s.chorus, phrases: form.melody ? melodyPhrases(track(), s.label) : [], written: draft.sections.filter((x) => x !== s).map((x) => x.lines.join('\n')) }));
    ui.tool = job ? { kind: 'linea', job: job.id } : null;
    draw();
  }
  async function reword(what) {
    const { s: si, l: at } = ui.line;
    const text = draft.sections[si].lines[at];
    const word = ui.word ?? text.split(/\s+/).at(-1);
    ui.tool = { kind: what, wait: true };
    const job = await attempt('Buscando palabras', () => order('words', `${what === 'rimas' ? 'Rimas con' : 'En lugar de'} «${word}»`, { what, lang: draft.lang, word, line: text, written: draft.sections.map((x) => x.lines.join('\n')) }));
    ui.tool = job ? { kind: what, job: job.id } : null;
    draw();
  }
  function setLine(text, fromModel = false) {
    const { s, l } = ui.line;
    draft.sections[s].lines[l] = text;
    if (fromModel) (draft.sections[s].offered ??= []).push(text);
    save();
    draw();
  }
  function keepLyric() {
    app.commit('Usar la letra del Motor Nova', (p) => {
      for (const s of draft.sections) {
        const text = s.lines.join('\n');
        const page = p.lyricBook.find((l) => l.label === s.label);
        const own = s.lines.filter((_, i) => mine(s, i)).length;
        const note = `Letra escrita con el Motor Nova (${draft.model ?? 'modelo local'})${own ? `; ${plural(own, 'verso tuyo', 'versos tuyos')}` : ''}.`;
        if (!page) { p.lyricBook.push({ id: uid('l'), label: s.label, lang: draft.lang, text, note }); continue; }
        if (!page.note) page.note = note;
        // What was already written stays: the new words go below it.
        if (!page.text.includes(text)) page.text = page.text.trim() ? `${page.text.trimEnd()}\n\n${text}` : text;
        page.lang = draft.lang;
      }
    });
    app.refresh();
    say(`«${draft.title}» está en el cuaderno de letras. Lo que ya tenías sigue ahí.`);
  }

  const LETTERS = ['#5fe6ff', '#ffb86b', '#c99bff', '#7dffb0', '#ff8fb8'];
  function rhymeMarks(lines) {
    const ends = lines.map((l) => endingOf(l, draft.lang));
    const groups = [];
    return ends.map((e) => {
      let g = groups.findIndex((x) => rhymes(x, e) >= 0.7 || (x && e && x.last === e.last));
      if (g < 0) g = groups.push(e) - 1;
      return g;
    }).map((g, i, all) => ({ letter: String.fromCharCode(65 + g), color: LETTERS[g % LETTERS.length], alone: all.filter((x) => x === g).length < 2 }));
  }

  function sheetSection(s, si) {
    const m = measure(s);
    const marks = rhymeMarks(s.lines);
    const rtl = draft.lang === 'he';
    const rows = s.lines.map((text, i) => {
      const r = m.lines[i];
      const open = ui.line?.s === si && ui.line.l === i;
      const input = document.createElement('input');
      Object.assign(input, { className: 'mt-line', value: text, maxLength: 140, dir: rtl ? 'rtl' : 'ltr', lang: draft.lang, spellcheck: true });
      input.dataset.key = `ln:${si}:${i}`;
      input.setAttribute('aria-label', `${s.label}, verso ${i + 1}`);
      input.addEventListener('focus', () => {
        if (ui.line?.s === si && ui.line.l === i) return;
        // One frame later, so that what the keyboard selected, or already typed, is still there after drawing the tools.
        requestAnimationFrame(() => {
          if (!input.isConnected || document.activeElement !== input) return;
          const kept = [input.selectionStart, input.selectionEnd];
          s.lines[i] = input.value.trim() || text;
          Object.assign(ui, { line: { s: si, l: i }, word: null, tool: null });
          draw();
          box.querySelector(`[data-key="ln:${si}:${i}"]`)?.setSelectionRange(...kept);
        });
      });
      input.addEventListener('change', () => { s.lines[i] = input.value.trim() || text; save(); draw(); });
      input.addEventListener('dblclick', () => { ui.word = input.value.slice(input.selectionStart, input.selectionEnd).trim() || null; draw(); });
      const pips = el('span', 'mt-pips', ...r.stress.slice(0, 18).map((x) => el('i', x ? 'on' : '')));
      pips.title = `${r.syllables} sílabas${r.wanted ? `, pensadas ${r.wanted}` : ''}. Los puntos grandes son los golpes de voz.${r.sure ? '' : ' En este idioma es una estimación.'}`;
      const mark = el('span', `mt-rhyme${marks[i].alone ? ' alone' : ''}`, marks[i].letter);
      mark.style.setProperty('--c', marks[i].color);
      mark.title = marks[i].alone ? 'Verso suelto' : `Rima ${marks[i].letter}`;
      const by = el('span', `mt-by${mine(s, i) ? ' mine' : ''}`, mine(s, i) ? 'Tuyo' : 'Máquina');
      const again = iconButton('dice', `Pedir otra vez el verso ${i + 1} de ${s.label}`, () => { Object.assign(ui, { line: { s: si, l: i }, word: null, tool: null }); reline('otra'); }, { key: `re:${si}:${i}`, disabled: Boolean(ui.busy) });
      const meaning = text === s.made?.[i] ? s.says?.[i] : null; // it only holds for lines nobody touched
      const row = el('div', `mt-row${open ? ' open' : ''}`, mark, input, pips, by, el('small', r.wanted && Math.abs(r.syllables - r.wanted) > 1 ? 'off' : '', `${r.sure ? '' : '≈'}${r.syllables}`), again);
      return el('div', '', row, meaning && el('p', 'mt-says', meaning), r.faults.length > 0 && !open && el('p', 'mt-fault', r.faults[0].text), open && lineTools(s, i, r));
    });
    const others = s.others.length > 0 && el('div', 'row-wrap', ...s.others.map((o, k) => button(`Otra versión ${k + 1}`, () => { s.others[k] = s.lines; s.lines = o; Object.assign(ui, { line: null, tool: null }); save(); draw(); }, { className: 'btn small', icon: 'undo', title: `${o.join(' / ')}`, key: `oth:${si}:${k}` })));
    return el('section', `mt-verse${s.chorus ? ' chorus' : ''}`, el('header', '', el('h4', '', s.label), el('b', '', String(m.score))), ...rows, others);
  }

  function lineTools(s, i, r) {
    const job = ui.tool?.job && line.jobs.find((j) => j.id === ui.tool.job);
    const kids = [el('div', 'row-wrap', ...HOWS.map(([id, name]) => button(name, () => reline(id), { className: 'btn small', key: `how:${id}`, disabled: Boolean(ui.busy) })))];
    const words = s.lines[i].split(/\s+/).filter(Boolean);
    kids.push(el('div', 'mt-words', ...words.map((w, k) => button(w, () => { ui.word = w; draw(); }, { className: 'mt-word', pressed: (ui.word ?? words.at(-1)) === w, key: `w:${k}` })), button('Rimas', () => reword('rimas'), { className: 'btn small', key: 'w-rh' }), button('Otra palabra', () => reword('sinonimos'), { className: 'btn small', key: 'w-sy' })));
    if (mine(s, i) && s.made[i]) kids.push(el('div', 'row-wrap', button('Volver al de la máquina', () => setLine(s.made[i]), { className: 'btn small', icon: 'undo', key: 'mt-back', title: s.made[i] })));
    if (r.faults.length) kids.push(el('p', 'mt-fault', r.faults.map((f) => f.text).join('. ')));
    if (job && ['waiting', 'running'].includes(job.state)) kids.push(waitRow(job));
    if (job?.state === 'error') kids.push(el('p', 'gen-error', job.error));
    if (job?.state === 'done') {
      const x = job.result;
      if (x.what === 'linea') kids.push(el('div', 'mt-options', ...x.options.map((o, k) => { const b = button('', () => { setLine(o.text, true); }, { className: 'mt-option', key: `op:${k}` }); const t = el('span', '', o.text); t.dir = 'auto'; b.append(t, el('small', '', `${o.syllables} síl. · ${o.score}${o.score > x.before ? ` (+${o.score - x.before})` : ''}`)); return b; })));
      else kids.push(el('div', 'mt-options words', ...x.words.map((w, k) => button(w.word, () => { const old = ui.word ?? words.at(-1); const now_ = s.lines[i].split(/(\s+)/); const at = now_.lastIndexOf(old); if (at >= 0) { now_[at] = w.word + (old.match(/[.,;:!?…]+$/)?.[0] ?? ''); ui.word = now_[at]; setLine(now_.join('')); } }, { className: `mt-word${w.full ? ' full' : ''}`, title: w.full ? 'Rima entera' : w.full === false ? 'Rima de vocales' : `${w.syllables} sílabas`, key: `ow:${k}` }))), x.what === 'sinonimos' ? el('p', 'hint', 'Las propone el modelo: comprueba que digan lo que quieres.') : el('p', 'hint', 'Comprobadas por su sonido. Las marcadas riman enteras.'));
      if (!(x.options ?? x.words).length) kids.push(el('p', 'hint', 'No salió ninguna que encaje. Prueba con otra palabra.'));
    }
    return el('div', 'mt-tools', ...kids);
  }

  function lyricRoom() {
    const waiting = line.jobs.filter((j) => j.kind === 'lyrics' && ['waiting', 'running'].includes(j.state));
    const done = line.jobs.filter((j) => j.kind === 'lyrics' && j.state === 'done');
    const failed = line.jobs.find((j) => j.kind === 'lyrics');
    const tunes = melodies();
    const context = musicalContext();
    const area = el('textarea', 'text');
    Object.assign(area, { rows: 3, maxLength: 400, value: form.theme, placeholder: 'Volver a casa cuando ya no es tu casa', dir: 'auto' });
    area.dataset.key = 'mt-theme';
    area.addEventListener('input', () => { form.theme = area.value; });
    area.addEventListener('change', save);
    const field = (label, name, placeholder) => textField({ label, key: `mt-${name}`, value: form[name], maxLength: 160, placeholder, onChange: (v) => { form[name] = v; save(); } });
    const writer = line.info?.words?.[lang()];
    const left = el('div', 'mt-form',
      el('label', 'control', el('span', 'row', 'De qué va'), area),
      el('div', 'mt-two', field('Quién habla', 'view', 'Una hija a su padre'), field('Tono', 'mood', 'Sereno, con humor')),
      field('Frase del estribillo, si ya la tienes', 'hook', 'La llave ya no abre'),
      el('div', 'mt-field', el('span', 'row', 'Idioma'), segmented(LANGS, lang(), (v) => { form.lang = v; save(); if (v === 'en') loadEnglish(); if (v === 'he') loadHebrew(); draw(); }, 'Idioma')),
      el('div', 'mt-field', el('span', 'row', 'Secciones'), el('div', 'mt-chips', ...labels().map((l) => button(l, () => { const on = new Set(chosen()); on.has(l) ? on.delete(l) : on.add(l); form.on = [...on]; save(); draw(); }, { className: 'art-chip', pressed: chosen().includes(l), key: `sec:${l}` })))),
      Object.keys(tunes).length > 0 && checkbox({ label: `Medir los versos con mi melodía (${Object.keys(tunes).join(', ')})`, checked: form.melody, key: 'mt-melody', onChange: (v) => { form.melody = v; save(); draw(); } }),
      slider({ label: 'Sílabas por verso', min: 4, max: 14, step: 1, value: form.syllables, format: (v) => String(Math.round(v)), key: 'mt-syl', onInput: (v) => { form.syllables = Math.round(v); save(); } }),
      el('div', 'mt-field', el('span', 'row', 'Cuidado'), segmented([['rapido', 'Un borrador'], ['cuidado', 'Con calma']], form.care, (v) => { form.care = v; save(); draw(); }, 'Cuidado')),
      hasContext(context) && el('p', 'hint', `Tendrá en cuenta: ${contextForWords(context).split('\n')[0]}`),
      el('div', 'row-wrap', button(draft ? 'Escribir otra' : 'Escribir la letra', write, { className: 'btn accent', icon: 'lyrics', key: 'mt-write', disabled: line.state !== 'ready' || Boolean(ui.busy) || !writer })),
      el('p', 'hint', writer ? `La escribe ${writer.name}, en este PC y sin conexión.` : ''),
      ui.error && el('p', 'gen-error', ui.error));
    if (lang() === 'he') left.append(el('p', 'mt-trial', HEBREW));
    if (line.info && !writer) left.append(needs(line.info.ollama === false ? 'Falta Ollama, el programa que ejecuta el modelo de letra. Si ya lo tienes, ábrelo.' : 'Ollama está abierto, pero no tiene ningún modelo.', 'letra', 'Mientras, puedes escribir en el cuaderno de letras: las rimas, las sílabas y los acentos funcionan sin modelo.'));
    const right = el('div', 'mt-sheet');
    right.dataset.scroll = 'mt-sheet';
    right.append(...waiting.map((j) => waitCard(j)));
    if (failed?.state === 'error' && !waiting.length) right.append(el('p', 'gen-error', failed.error));
    if (draft) {
      if (draft.lang === 'en') loadEnglish();
      if (draft.lang === 'he') loadHebrew();
      const measures = draft.sections.map(measure);
      const total = Math.round(measures.reduce((s, m, i) => s + m.score * (draft.sections[i].chorus ? 2 : 1), 0) / draft.sections.reduce((s, x) => s + (x.chorus ? 2 : 1), 0));
      const parts = Object.fromEntries(Object.keys(MEASURES).map((k) => { const has = measures.filter((m) => Number.isFinite(m.parts[k])); return [k, has.length ? has.reduce((s, m) => s + m.parts[k], 0) / has.length : NaN]; }));
      const all = draft.sections.reduce((n, s) => n + s.lines.length, 0), own = draft.sections.reduce((n, s) => n + s.lines.filter((_, i) => mine(s, i)).length, 0);
      const text = el('p', '', draft.idea.story);
      text.dir = 'auto';
      right.append(el('header', 'mt-title', el('div', '', el('h3', '', draft.title), text, el('p', 'hint', `Elegida entre ${draft.sections[0]?.others.length + 1} versiones de cada parte. Pulsa un verso para cambiarlo.`)), el('div', 'mt-total', el('b', '', String(total)), el('small', '', 'de 100')), bars(parts, MEASURES)),
        el('div', 'mt-made', icon('spark', 20), el('p', '', `La ha escrito una máquina: ${draft.model ?? 'un modelo local'}, en este PC. ${own ? `${plural(own, 'verso es tuyo', 'versos son tuyos')} de ${all}.` : `De momento, los ${all} versos son suyos.`} Escribe encima de cualquiera, o pulsa el dado para pedir otro.`)),
        ...(draft.lang === 'he' ? [el('p', 'mt-trial', HEBREW)] : []),
        ...draft.sections.map(sheetSection),
        el('p', 'hint', `La nota mide sílabas, rimas, acentos, tópicos y repeticiones${Number.isFinite(parts.sense) ? ', y lo natural que suena cada frase' : '. No mide si una frase suena rara'}. Tampoco sabe si la letra emociona: eso lo decides tú.`),
        el('div', 'mt-foot', button('Usar en mi canción', keepLyric, { className: 'btn accent', icon: 'check', key: 'mt-keep' }), button('Cantarla', () => { keepLyric(); song.sing = true; ui.room = 'cancion'; save(); draw(); }, { icon: 'mic', key: 'mt-sing' }), button('Cerrar esta letra', () => { draft = null; save(); draw(); }, { className: 'btn', key: 'mt-close' })));
    } else if (!waiting.length) right.append(emptyNote(verseArt(), 'Aquí aparecerá tu letra', 'Primero busca varias ideas, luego el estribillo y después las estrofas. De cada parte escribe varias versiones y se queda con la que mejor canta.'));
    if (done.length > 1 || (done.length && !draft)) right.append(el('div', 'mt-past', el('h4', '', 'Letras anteriores'), ...done.slice(0, 8).map((j) => button(j.result.idea.title, () => openLyric(j), { className: 'art-chip', pressed: draft?.job === j.id, title: ago(j.ended), key: `past:${j.id}` }))));
    return el('div', 'mt-room letra', left, right);
  }

  /** Something is not installed: what, how to get it and what works meanwhile. */
  function needs(what, part, meanwhile) {
    const order_ = `node scripts/setup-engine.mjs --install ${part}`;
    return el('div', 'mt-need', el('h4', '', what), el('p', '', 'Abre una terminal en la carpeta de Nova DAW y escribe esto. Primero te dice el nombre, la licencia y el tamaño, y no descarga nada sin tu sí.'), el('code', '', order_),
      el('div', 'row-wrap', button('Copiar la orden', () => navigator.clipboard.writeText(order_).then(() => say('Orden copiada.'), () => say('Selecciónala y cópiala con Ctrl+C.', 'bad')), { className: 'btn small', icon: 'copy', key: `need:${part}` }), button('Volver a mirar', () => readEngine().then(draw), { className: 'btn small', key: `look:${part}` })), el('p', 'hint', meanwhile));
  }
  const emptyNote = (art, title, text) => el('div', 'mt-empty', art, el('h3', '', title), el('p', '', text));

  // ---------- a new song ----------

  const whole = () => sectionsOf(track()).map((s, i) => ({ ...s, i }));
  const picked = () => { const all = whole(); return song.on ? all.filter((s) => song.on.includes(s.i)) : all; };
  const planned = () => songOrder(track(), { caption: song.caption ?? captionFor(style()), sing: song.sing, sections: picked(), lang: track().lyricBook.find((l) => l.text.trim())?.lang ?? 'es', context: musicalContext(), voice: song.voice });

  /** The project itself as audio, for the model to follow its chords, tempo and melody. */
  async function bounce() {
    const all = whole();
    const on = picked();
    const range = song.on && on.length < all.length ? (() => { const from = track().sections.slice().sort((a, b) => a.start - b.start); const a = from[on[0].i], b = from[on.at(-1).i]; return { start: a.start, end: b.start + b.length }; })() : null;
    await app.loadBuffers();
    const buffer = await renderProject(track(), { mode: 'song', range, buffers: app.buffers });
    return { bytes: encodeWav(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), buffer.sampleRate, { bitDepth: 16 }), seconds: buffer.duration };
  }

  async function compose() {
    const o = planned();
    const guide = song.mode === 'cover';
    await attempt(guide ? 'Preparando tu canción como guía' : 'Pidiendo turno', async () => {
      const params = { task: guide ? 'cover' : 'song', takes: song.takes, tries: Math.max(song.takes, song.search), song: o, key: o.key, minor: o.minor, origin: guide ? { how: 'guia' } : null };
      if (guide) { const b = await bounce(); Object.assign(params, { source: { source: await sendAudio(b.bytes) }, strength: song.strength, total: b.seconds }); }
      const job = await order('song', `${track().name}${guide ? ', guiada' : ''}`, params);
      ui.set = job.id;
      save();
    });
    if (!ui.error) { ui.room = 'tomas'; ui.take = null; draw(); }
  }

  function songRoom() {
    const o = planned();
    const all = whole();
    const on = new Set(picked().map((s) => s.i));
    const sung = track().lyricBook.some((l) => l.text.trim());
    const area = el('textarea', 'text');
    Object.assign(area, { rows: 3, maxLength: LIMITS.caption, value: song.caption ?? captionFor(style()), dir: 'auto' });
    area.dataset.key = 'mt-caption';
    area.addEventListener('input', () => { song.caption = area.value; });
    area.addEventListener('change', save);
    const kind = line.info?.music?.kind;
    // The whole job, not only the singing: planning a take is longer than singing it.
    const past = line.jobs.filter((j) => j.kind === 'song' && j.state === 'done' && j.result.takes[0]?.took && j.started).map((j) => (j.ended - j.started) / 1000 / (j.result.tried ?? j.result.takes.length) / j.result.takes[0].measure.seconds).sort((a, b) => a - b);
    // The one in the middle: a night with the card shared with others says nothing about today.
    const guess = past.length ? past[(past.length - 1) >> 1] * o.seconds * (kind === 'full' ? Math.max(song.takes, song.search) : song.takes) : null;
    const mode = (id, name, text, ic) => { const b = button('', () => { song.mode = id; save(); draw(); }, { className: 'mt-mode', pressed: song.mode === id, label: name, key: `mode:${id}`, disabled: id === 'cover' && kind === 'sketch' }); b.append(icon(ic, 22), el('b', '', name), el('span', '', text)); return b; };
    const strip = el('div', 'mt-strip', ...all.map((s) => { const b = button('', () => { const set = new Set(on); set.has(s.i) ? set.delete(s.i) : set.add(s.i); song.on = set.size === all.length ? null : [...set].sort((a, c) => a - c); save(); draw(); }, { className: `mt-part${/coro|drop/i.test(s.label) ? ' high' : ''}`, pressed: on.has(s.i), label: `${s.label}, ${s.bars} compases`, key: `part:${s.i}` }); b.style.setProperty('--n', s.bars); const page = song.sing && track().lyricBook.find((l) => l.text.trim() && sectionKey(l.label) === sectionKey(s.label)); const first = page && el('q', '', page.text.trim().split('\n')[0]); if (first) first.dir = 'auto'; b.append(...[first, el('b', '', s.label), el('small', '', `${s.bars} comp.`)].filter(Boolean)); return b; }));
    return el('div', 'mt-room cancion',
      el('div', 'mt-modes', mode('song', 'Canción nueva', 'Toma tu estructura, tu letra, tu tempo y tu tono, y compone todo lo demás.', 'spark'), mode('cover', 'Con mi canción como guía', 'Escucha lo que ya has hecho y sigue tus acordes, tu ritmo y tu melodía.', 'wave')),
      el('div', 'mt-columns',
        el('div', 'mt-form',
          el('label', 'control', el('span', 'row', 'Cómo suena (el modelo entiende mejor el inglés)'), area),
          el('div', 'row-wrap', button('Volver al estilo de la canción', () => { song.caption = null; save(); draw(); }, { className: 'btn small', key: 'mt-cap' })),
          song.mode === 'cover' && slider({ label: 'Parecido con tu canción', min: 0.2, max: 1, step: 0.05, value: song.strength, format: (v) => `${Math.round(v * 100)} %`, key: 'mt-str', onInput: (v) => { song.strength = v; save(); } }),
          sung ? checkbox({ label: 'Cantar mi letra', checked: song.sing, key: 'mt-sing2', onChange: (v) => { song.sing = v; save(); draw(); } }) : el('p', 'hint', 'Aún no hay letra en el cuaderno, así que será instrumental.'),
          sung && song.sing && select({ label: 'Voz', key: 'mt-voice', options: VOICES, value: song.voice, onChange: (v) => { song.voice = v; save(); } }),
          !o.instrumental && o.language === 'he' && el('p', 'mt-trial', HEBREW_SUNG),
          el('div', 'mt-field', el('span', 'row', 'Tomas para comparar'), segmented([1, 2, 3, 4, 6].map((n) => [n, String(n)]), song.takes, (v) => { song.takes = v; save(); draw(); }, 'Tomas')),
          kind === 'full' && el('div', 'mt-field', el('span', 'row', 'Intentos'), segmented([[1, 'Los justos'], [6, '6'], [12, '12']], song.search, (v) => { song.search = v; save(); draw(); }, 'Intentos'),
            el('p', 'hint', song.search > song.takes ? `Hace ${song.search} y te enseña ${song.takes === 1 ? 'la mejor' : `las ${song.takes} mejores`}: letra clara, estribillo que crece, brillo y anchura. Las demás se descartan.` : 'Te enseña todo lo que salga, sin escoger.'))),
        el('div', 'mt-plan',
          el('div', 'mt-facts', ...[['Duración', clock(o.seconds)], ['Tempo', `${track().bpm} BPM`], ['Tono', keyLabel(track().key) + (o.minor ? ' menor' : ' mayor')], ['Voz', o.instrumental ? 'Instrumental' : LANGS.find((l) => l[0] === o.language)?.[1] ?? '']].map(([k, v]) => el('div', '', el('small', '', k), el('b', '', v)))),
          el('div', 'mt-field', el('span', 'row', track().sections.length ? 'Secciones de tu canción' : 'Una estructura habitual, porque la canción aún está vacía'), strip),
          ...o.problems.map((x) => el('p', 'mt-fault', x)),
          song.mode === 'song' && el('p', 'hint', 'Los acordes exactos no se pueden pedir por escrito a este modelo. Si quieres los tuyos, usa tu canción como guía.'),
          !line.info && el('p', 'hint', 'Leyendo el equipo…'),
          kind === null && needs('Este PC no tiene el generador de audio.', 'musica', 'Necesita una gráfica NVIDIA con 8 GB libres. Sin él siguen funcionando la letra y el compositor de notas de la app.'),
          kind === 'sketch' && el('p', 'hint', 'Este PC usa el lanzador antiguo: solo canciones nuevas y de dos minutos como mucho.'),
          line.info?.busy && el('p', 'mt-wait', icon('clock'), el('span', '', line.info.busy.code === 'orphan' ? line.info.busy.text : `${line.info.busy.text} Tu pedido esperará su turno solo, aunque cierres la página.`), freeCard()),
          el('div', 'row-wrap', button(song.takes === 1 ? 'Crear la canción' : `Crear ${song.takes} tomas`, compose, { className: 'btn accent big', icon: 'spark', key: 'mt-compose', disabled: line.state !== 'ready' || !kind || Boolean(ui.busy) || !on.size || o.seconds > LIMITS.most })),
          ui.busy && el('p', 'hint', `${ui.busy}…`), ui.error && el('p', 'gen-error', ui.error),
          guess && el('p', 'hint', `Por las anteriores, unos ${guess < 90 ? `${Math.round(guess)} segundos` : `${Math.round(guess / 60)} minutos`} cuando le toque.`))));
  }

  // ---------- takes ----------

  const sets = () => line.jobs.filter((j) => j.kind === 'song' && j.state === 'done');
  const current = () => sets().find((j) => j.id === ui.set) ?? sets()[0] ?? null;
  const takeOf = (job) => job.result.takes.find((t) => t.file === ui.take) ?? job.result.takes[0];
  const nameOf = (job, t) => `${job.title} · toma ${job.result.takes.indexOf(t) + 1}`;

  async function putIn(job, t) {
    await attempt('Trayendo la toma', async () => {
      const [take] = await app.panels.dock.record.store([await audioFile(job.id, t.file, nameOf(job, t))]);
      if (!take) return;
      const start = barAt(app.playhead);
      app.commit('Poner una toma del Motor Nova', (p) => {
        const tr = makeTrack({ kind: 'audio', name: 'Toma del motor' });
        p.tracks.push(tr);
        onTheBeat(placeTake(p, tr.id, take, start, take.seconds), beatShift(t.measure, p.bpm));
        app.sel.track = tr.id;
      });
      app.refresh();
      say(`La toma está en el compás ${start / STEPS_PER_BAR + 1}.`);
    });
  }
  const splitOf = (job, t) => line.jobs.find((j) => j.kind === 'stems' && j.ask?.id === job.id && j.ask?.file === t.file);
  async function split(job, t) {
    const p = track();
    await attempt('Pidiendo turno', () => order('stems', nameOf(job, t), { from: { id: job.id, file: t.file }, song: { bpm: p.bpm, key: p.key, mode: p.mode, first: beatShift(t.measure, p.bpm) } }, { parent: job.id, ask: { id: job.id, file: t.file } }));
  }
  async function placeAll(stems, job, t) {
    await attempt('Trayendo las pistas', async () => {
      const useful = stems.result.stems.filter((s) => !s.empty);
      const files = await Promise.all(useful.map((s) => audioFile(stems.id, s.name, STEM_LOOKS[s.name].name)));
      const takes = await app.panels.dock.record.store(files);
      if (takes.length !== files.length) return;
      const start = barAt(app.playhead);
      let r;
      app.commit('Pasar la toma al arreglo por pistas', (p) => { r = placeStems(p, useful.map((s, i) => ({ stem: s.name, take: takes[i], info: s })), { start, shift: beatShift(t.measure, p.bpm), label: 'Pistas' }); app.sel.track = r.tracks[0]; });
      app.refresh();
      say(`${plural(r.tracks.length, 'pista', 'pistas')} en el arreglo${r.notes.length ? ` y ${plural(r.notes.length, 'pista de notas', 'pistas de notas')} en silencio, para que las edites` : ''}.`);
    });
  }
  /** Vary, extend or redo a stretch: the official ways this model has to work from an existing recording. */
  async function again(job, t, how) {
    const total = t.measure.seconds;
    const params = { takes: how === 'variar' ? song.takes : 2, song: { ...job.result.song }, key: track().key, minor: planned().minor, ...readKey(job.result.song.keyscale), source: { id: job.id, file: t.file }, origin: { id: job.id, file: t.file, how } };
    if (how === 'variar') Object.assign(params, { task: 'cover', strength: song.strength, total });
    if (how === 'alargar') {
      // The new part starts where the music fades, never on silence.
      const from = Math.max(3, total - (t.measure.cut ? 0.5 : 6));
      Object.assign(params, { task: 'repaint', start: from, end: Math.min(from + 90, total + ui.more), total: Math.min(from + 90, total + ui.more) });
    }
    if (how === 'tramo') Object.assign(params, { task: 'repaint', start: ui.cut[0], end: ui.cut[1], total });
    await attempt('Pidiendo turno', async () => { const j = await order('song', job.title, params, { parent: job.id }); ui.next = j.id; ui.cut = null; });
  }

  function cutter(t, sections) {
    const total = t.measure.seconds;
    const top = Math.min(total, 90);
    const [a, b] = ui.cut;
    const set = (from, to) => { const x = Math.max(0, Math.min(total - 3, from)); ui.cut = [x, Math.max(x + 3, Math.min(total, x + top, to))]; };
    const view = el('div', 'mt-cutter', ...t.measure.shape.map((v, i, all) => { const s = (i / all.length) * total; const bar = el('i', s >= a && s <= b ? 'in' : ''); bar.style.height = `${Math.max(4, v * 100)}%`; return bar; }));
    return el('div', 'mt-cut',
      view,
      el('div', 'mt-chips', ...sections.filter((s) => s.seconds >= 3 && s.start + 3 < total).map((s, k) => button(s.label, () => { set(s.start, s.start + s.seconds); draw(); }, { className: 'art-chip', pressed: Math.abs(a - s.start) < 0.2 && Math.abs(b - Math.min(total, s.start + s.seconds)) < 0.2, key: `cut:${k}` }))),
      el('div', 'mt-two',
        slider({ label: 'Desde', min: 0, max: Math.max(1, total - 3), step: 0.5, value: a, format: clock, key: 'cut-a', onInput: (v) => { set(v, v + (b - a)); paint(view); } }),
        slider({ label: 'Hasta', min: 3, max: total, step: 0.5, value: b, format: clock, key: 'cut-b', onInput: (v) => { set(Math.min(a, v - 3), v); paint(view); } })),
      el('p', 'hint', 'Entre 3 y 90 segundos. Lo de fuera del tramo no se toca.'));
    function paint(v) { [...v.children].forEach((n, i, all) => { const s = (i / all.length) * total; n.className = s >= ui.cut[0] && s <= ui.cut[1] ? 'in' : ''; }); }
  }

  /** Which words came through and which line to try again. */
  function lyricHeard(m, full) {
    const lost = m.heard.lines.filter((l) => l.share < UNCLEAR);
    const worst = worstStretch(m.heard, m.seconds);
    const box = el('div', 'mt-heard', el('p', '', el('b', '', `Se entiende el ${Math.round(100 * m.heard.share)} % de la letra. `), lost.length ? `${lost.length === 1 ? 'Un verso sale poco claro' : `${lost.length} versos salen poco claros`}:` : 'Todos los versos salen claros.'),
      lost.length > 0 && el('ul', '', ...lost.slice(0, 4).map((l) => { const li = el('li', '', l.text); li.dir = 'auto'; return li; })),
      full && worst && button('Cantar otra vez ese tramo', () => { ui.cut = [worst.from, worst.to]; draw(); }, { className: 'btn small', icon: 'mic', key: 'mt-again-line', title: `Prepara el tramo de «${worst.line}»`, disabled: Boolean(ui.busy) }));
    return box;
  }

  function takesRoom() {
    const open = line.jobs.filter((j) => (j.kind === 'song' || j.kind === 'stems') && ['waiting', 'running'].includes(j.state));
    const job = current();
    if (!job) return el('div', 'mt-room tomas', ...open.map((j) => waitCard(j)), !open.length && emptyNote(ghostTakes(), 'Todavía no hay tomas', 'Cuando crees una canción, cada toma se dibujará aquí con su propio sonido, lista para comparar al mismo volumen.'));
    const t = takeOf(job);
    const m = t.measure;
    const sections = job.result.task === 'song' ? job.result.song.sections : [];
    const discs = job.result.takes.map((x, i) => {
      const on = isOn(job.id, x.file) && !audio.paused;
      const b = button('', () => { ui.take = x.file; ui.cut = null; hear(job.id, x); }, { className: 'mt-take', pressed: x === t, label: `Toma ${i + 1}, nota ${x.measure.score}. ${on ? 'Pausar' : 'Escuchar'}`, key: `take:${x.file}` });
      const plate = el('span', '', takeDisc({ shape: x.measure.shape, sections, seconds: x.measure.seconds, score: x.measure.score, hue: HUES[i % HUES.length], cut: x.measure.cut, holes: x.measure.holes }), icon(on ? 'stop' : 'play', 22));
      plate.dataset.disc = `${job.id}/${x.file}`;
      b.style.setProperty('--mt', HUES[i % HUES.length]);
      if (on) b.dataset.on = '';
      b.append(plate, el('b', '', `Toma ${i + 1}`), el('small', '', i ? clock(x.measure.seconds) : `La mejor medida · ${clock(x.measure.seconds)}`));
      return b;
    });
    const stems = splitOf(job, t);
    const notes = stems?.state === 'done' ? stems.result.stems : null;
    const facts = [['Tempo', m.bpm ? `${comma(m.bpm)} BPM` : 'Sin pulso claro'], ['Tono', m.key.sure < KEY_TIE ? 'Sin tono claro' : `${keyLabel(m.key.key)} ${m.key.minor ? 'menor' : 'mayor'}`], ['Volumen', `${comma(m.lufs)} LUFS`], ['Cortes', m.holes.length ? plural(m.holes.length, 'silencio', 'silencios') : m.cut ? 'Acaba de golpe' : 'Ninguno']];
    const seek = el('input');
    Object.assign(seek, { type: 'range', min: 0, max: 1000, value: 0 });
    seek.dataset.seek = '';
    seek.dataset.key = 'mt-seek';
    seek.setAttribute('aria-label', 'Lugar de la canción');
    seek.addEventListener('input', () => { if (audio.duration && now.job === job.id) audio.currentTime = (Number(seek.value) / 1000) * audio.duration; });
    const full = line.info?.music?.kind === 'full';
    const index = job.result.takes.indexOf(t);
    const act = el('div', 'mt-actions', button('Poner en la canción', () => putIn(job, t), { className: 'btn accent', icon: 'plus', key: 'mt-put', disabled: Boolean(ui.busy) }),
      line.info?.stems && !stems && button('Separar en pistas', () => split(job, t), { icon: 'scissors', key: 'gen-split', disabled: Boolean(ui.busy) }),
      full && button('Variar', () => again(job, t, 'variar'), { icon: 'dice', key: 'mt-vary', title: 'Otra versión que sigue la melodía y el ritmo de esta', disabled: Boolean(ui.busy) }),
      full && button('Rehacer un tramo', () => { const s = sections.find((x) => x.seconds >= 3 && x.seconds <= 90) ?? { start: 0, seconds: Math.min(20, m.seconds) }; ui.cut = ui.cut ? null : [s.start, Math.min(m.seconds, s.start + s.seconds)]; draw(); }, { icon: 'pencil', key: 'mt-cut', pressed: Boolean(ui.cut) }),
      full && button(`Alargar ${ui.more} s`, () => again(job, t, 'alargar'), { icon: 'right', key: 'mt-more', disabled: Boolean(ui.busy) || m.seconds + 5 > 600 }));
    const detail = el('div', 'mt-detail',
      el('header', '', el('h3', '', nameOf(job, t)), el('p', 'hint', [TASK[job.result.task] && (HOW_MADE[job.result.origin?.how] ?? TASK[job.result.task]), ago(job.ended), t.took && `tardó ${Math.round(t.took)} s`].filter(Boolean).join(' · '))),
      el('div', 'mt-player', button(isOn(job.id, t.file) && !audio.paused ? 'Pausa' : 'Escuchar', () => hear(job.id, t), { icon: isOn(job.id, t.file) && !audio.paused ? 'stop' : 'play', key: 'mt-play' }), seek, (() => { const c = el('span', 'mono', `0:00 / ${clock(m.seconds)}`); c.dataset.clock = ''; return c; })()),
      el('p', 'hint', job.result.takes.length > 1 ? 'Todas suenan igual de fuertes, y al cambiar de toma sigues en el mismo segundo.' : ''),
      el('div', 'mt-facts four', ...facts.map(([k, v]) => el('div', '', el('small', '', k), el('b', '', v)))),
      bars(m.parts, { ...TAKE_PARTS, ...CHARACTER_PARTS }),
      m.heard && !ui.cut && lyricHeard(m, full),
      ui.cut && cutter(t, sections),
      ui.cut && el('div', 'row-wrap', button('Rehacer este tramo', () => again(job, t, 'tramo'), { className: 'btn accent', icon: 'spark', key: 'mt-cut-go', disabled: Boolean(ui.busy) }), button('Dejarlo', () => { ui.cut = null; draw(); }, { className: 'btn' })),
      !ui.cut && act,
      m.key.sure >= KEY_TIE && m.parts.key < 0.6 && el('p', 'mt-trial', 'Su tono no es el que pediste. Sola suena bien; junto a las pistas que ya tenías puede desafinar. Prueba otra toma o ponla en una canción vacía.'),
      ui.busy && el('p', 'hint', `${ui.busy}…`), ui.error && el('p', 'gen-error', ui.error),
      stems && ['waiting', 'running'].includes(stems.state) && waitCard(stems),
      stems?.state === 'error' && el('p', 'gen-error', stems.error),
      notes && el('div', 'mt-stems', ...notes.map((s) => { const look = STEM_LOOKS[s.name]; const row = el('div', s.empty ? 'empty' : '', el('i'), el('b', '', look.name), el('span', '', s.empty ? 'No hay nada en esta pista' : trusted(s) ? `Con notas para editar (fiabilidad ${Math.round(s.sure * 100)} %)` : s.name === 'other' ? 'Audio' : 'Audio. Las notas no salieron claras y no se ponen')); row.style.setProperty('--c', look.color); return row; }),
        button('Pasar todo al arreglo', () => placeAll(stems, job, t), { className: 'btn accent', icon: 'grid', key: 'mt-stems', disabled: Boolean(ui.busy) })),
      el('p', 'hint', `Semilla ${t.seed}. La nota mide si la toma está entera, afinada, a tempo y, si hay voz, clara; no si te gusta.`));
    detail.style.setProperty('--mt', HUES[index % HUES.length]);
    const past = sets().length > 1 && el('div', 'mt-chips', ...sets().slice(0, 10).map((j) => button(`${j.title} · ${ago(j.ended)}`, () => { Object.assign(ui, { set: j.id, take: null, cut: null }); draw(); }, { className: 'art-chip', pressed: j === job, key: `set:${j.id}` })));
    return el('div', 'mt-room tomas', el('div', 'mt-gallery', ...open.filter((j) => j.kind === 'song').map((j) => waitCard(j)), past, el('div', `mt-discs n${discs.length}`, ...discs)), detail);
  }

  // ---------- the line ----------

  const KIND = { song: 'Canción', stems: 'Pistas', lyrics: 'Letra', words: 'Palabras' };
  function waitRow(j) {
    const p = j.progress?.fraction ?? null;
    const bar = el('progress');
    if (j.state === 'running' && p !== null) { bar.max = 1; bar.value = p; }
    if (j.state === 'waiting') bar.hidden = true;
    return el('div', 'mt-waiting', bar, el('span', '', j.state === 'running' ? [j.progress?.step, j.progress?.note].filter(Boolean).join(' · ') : j.waiting?.text ?? `En la cola, puesto ${j.place}`), j.state === 'running' && j.progress?.crowd && el('small', 'warn', j.progress.crowd), j.state === 'waiting' && j.waiting?.code && el('small', '', AFTER[j.waiting.code] ?? 'Empezará solo cuando se pueda.'), button(j.state === 'running' ? 'Parar' : 'Quitar', () => cancel(j.id).catch((e) => { ui.error = e.message; draw(); }), { className: 'btn small', key: `stop:${j.id}` }));
  }
  function waitCard(j) {
    const c = el('div', 'mt-job', core({ state: j.state === 'running' ? 'work' : 'wait', progress: j.state === 'running' ? j.progress?.fraction ?? null : null, size: 62 }), el('div', '', el('b', '', `${KIND[j.kind]}: ${j.title}`), j.state === 'running' && el('small', '', `Empezó ${ago(j.started)}${j.way ? `, en ${j.way}` : ''}`), waitRow(j)));
    return c;
  }
  /** Only for a reservation left by a job that died with the last restart. */
  const freeCard = () => line.info?.busy?.code === 'orphan' && button('Liberar la tarjeta', () => attempt('Liberando la tarjeta', async () => { await call('free', {}); await readEngine(); }), { className: 'btn small', icon: 'undo', key: 'mt-free', disabled: Boolean(ui.busy) });
  function lineRoom() {
    const open = [...openJobs()].sort((a, b) => a.created - b.created);
    const past = line.jobs.filter((j) => !['waiting', 'running'].includes(j.state));
    const i = line.info;
    const facts = i && [
      ['Tarjeta gráfica', i.cardOff ? 'Desactivada en los ajustes' : i.card ? `${i.card.name}, ${comma(i.card.free / 1024)} de ${comma(i.card.total / 1024)} GB libres` : 'No hay una compatible'],
      ['Memoria', `${Math.round(Math.min(i.memory.free, i.memory.promise))} GB disponibles de ${Math.round(i.memory.total)}`],
      ['Música', { full: 'Generador completo', sketch: 'Lanzador antiguo', null: 'No instalado' }[i.music.kind]],
      ['Separador de pistas', i.stems ? 'Instalado' : 'No instalado'],
      ['Medir si se entiende la letra', i.hear ? 'Instalado' : 'No instalado'],
      ...LANGS.map(([id, name]) => [`Letra en ${name}`, i.words[id] ? `${i.words[id].name}${i.test?.langs?.[id]?.best === i.words[id].name ? ', elegido en la comparación' : ''}` : 'Sin modelo']),
    ];
    return el('div', 'mt-room turno',
      el('div', 'mt-queue', el('h3', '', open.length ? `${plural(open.length, 'trabajo', 'trabajos')} en marcha o esperando` : 'Nada esperando'), el('p', 'hint', 'Solo se hace un trabajo pesado cada vez, con prioridad baja, para que lo que escuches o grabes no se corte. La cola sigue aunque cierres la página.'),
        line.info?.busy?.code === 'orphan' && el('p', 'mt-wait', icon('clock'), el('span', '', line.info.busy.text), freeCard()),
        ...open.map(waitCard), ui.error && el('p', 'gen-error', ui.error),
        past.length > 0 && el('h4', '', 'Terminados'),
        ...past.slice(0, 30).map((j) => el('div', 'mt-done', el('i', `s-${j.state}`), el('div', '', el('b', '', `${KIND[j.kind]}: ${j.title}`), el('small', '', `${{ done: 'Hecho', error: j.error, cancelled: 'Parado' }[j.state]} · ${ago(j.ended)}`)),
          j.state === 'done' && ['song', 'lyrics'].includes(j.kind) && button('Ver', () => { if (j.kind === 'lyrics') openLyric(j); else { Object.assign(ui, { room: 'tomas', set: j.id, take: null }); draw(); } }, { className: 'btn small', key: `see:${j.id}` }),
          iconButton('trash', ui.sure === j.id ? 'Pulsa otra vez para borrar este trabajo y su audio' : 'Borrar este trabajo y su audio', () => { if (ui.sure !== j.id) { ui.sure = j.id; return draw(); } ui.sure = null; forget(j.id).catch(() => {}); }, { className: `btn icon-btn${ui.sure === j.id ? ' sure' : ''}`, key: `del:${j.id}` })))),
      el('aside', 'mt-machine', el('h3', '', 'Este PC'), i ? el('dl', '', ...facts.flatMap(([k, v]) => [el('dt', '', k), el('dd', '', v)])) : el('p', 'hint', 'Leyendo el equipo…'), el('p', 'hint', 'Para añadir o quitar modelos: «node scripts/setup-engine.mjs» en la carpeta de Nova DAW. Dice nombre, licencia y tamaño antes de descargar nada.')));
  }

  // ---------- stage ----------

  function stage() {
    const n = openJobs().length;
    box.dataset.room = ui.room;
    const working = openJobs().find((j) => j.state === 'running');
    const rail = el('nav', 'mt-rail', core({ state: working ? 'work' : n ? 'wait' : 'idle', progress: working?.progress?.fraction ?? null, size: 52 }), ...ROOMS.map(([id, name, ic]) => { const b = button(name, () => { Object.assign(ui, { room: id, error: '' }); if (id === 'turno') readEngine(); draw(); }, { className: 'mt-tab', icon: ic, key: `room:${id}` }); if (ui.room === id) b.setAttribute('aria-current', 'page'); if (id === 'turno' && n) b.append(el('em', '', String(n))); return b; }));
    rail.setAttribute('aria-label', 'Salas del motor');
    const room = { letra: lyricRoom, cancion: songRoom, tomas: takesRoom, turno: lineRoom }[ui.room]();
    room.dataset.scroll = `mt-${ui.room}`;
    return [rail, line.state === 'off' ? emptyNote(core({ size: 150 }), 'El motor vive en tu PC', 'En esta versión web no hay modelos. Descarga Nova DAW y ábrelo con su servidor local para escribir letras y crear canciones. Las partes con notas, la orquesta y la banda funcionan aquí.') : room];
  }

  function onChange({ finished }) {
    for (const j of finished) {
      if (j.state === 'done' && j.kind === 'lyrics') { if (!draft || draft.job !== j.id) openLyric(j); say(`La letra «${j.result.idea.title}» está lista.`); }
      if (j.state === 'done' && j.kind === 'song') { Object.assign(ui, { set: j.id, take: null, cut: null }); say(`${plural(j.result.takes.length, 'toma lista', 'tomas listas')} de «${j.title}».`); }
      if (j.state === 'error') say(j.error, 'bad');
    }
    // Typing in a field is not interrupted by the clock of a job.
    const typing = box?.contains(document.activeElement) && /^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox' && !finished.length;
    if (typing) { for (const j of openJobs()) refreshJob(j); return; }
    draw();
  }
  function refreshJob(j) {
    const b = box.querySelector(`[data-key="stop:${j.id}"]`)?.closest('.mt-waiting');
    b?.replaceWith(waitRow(j));
  }

  return {
    ui, core,
    open(room = null) {
      if (room) ui.room = room;
      ui.error = '';
      const d = dialog('Motor Nova', '', { className: 'motor', onClose: () => { audio.pause(); unwatch?.(); unwatch = null; box = null; save(); app.refresh(); } });
      box = el('div', 'mt');
      d.fill(box);
      unwatch = watch(onChange);
      readEngine();
      draw();
      return d;
    },
    get draft() { return draft; },
  };
}
