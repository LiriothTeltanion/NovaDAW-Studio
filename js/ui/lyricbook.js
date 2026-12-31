// Lyric notebook: one page per section, in Spanish, English or Hebrew, tied to the arrangement by its name.
import { sectionAt } from '../arrange.js';
import { assignLyrics, countSyllables, pageOf, rhymeScheme, rhymesFor, sectionKey } from '../lyrics.js';
import { SECTION_LABELS, STEPS_PER_BAR } from '../project.js';
import { uid } from '../util.js';
import { button, el, menu, redraw, segmented, textField } from './controls.js';
import { icon } from './icons.js';

const LANGS = [['es', 'Español'], ['en', 'English'], ['he', 'עברית']];
const versesOf = (text) => {
  const n = text.split('\n').filter((x) => x.trim()).length;
  return n ? `${n} ${n > 1 ? 'versos' : 'verso'}` : 'vacía';
};
export const dirOf = (lang) => (lang === 'he' ? 'rtl' : 'ltr');
const barOf = (s) => Math.floor(s.start / STEPS_PER_BAR) + 1;

/** Page of the section playing at a step. */
export function pageAt(p, step) {
  const s = sectionAt(p, step);
  return s && pageOf(p, s);
}

export function lyricsPanel(app) {
  let typing = false; // an undo step is already open for this burst of typing
  let idle = null;
  let teleprompter = null;
  const page = () => app.project.lyricBook.find((l) => l.id === app.ui.lyric) ?? app.project.lyricBook[0] ?? null;

  function write(id, patch) {
    if (!typing) app.commit('Escribir letra', () => {}, { render: false });
    typing = true;
    clearTimeout(idle);
    idle = setTimeout(() => { typing = false; }, 1500);
    app.live((p) => Object.assign(p.lyricBook.find((l) => l.id === id), patch));
  }

  function addPage(label, lang = page()?.lang ?? 'es') {
    const id = uid('l');
    app.commit('Añadir página de letra', (p) => p.lyricBook.push({ id, label, lang, text: '', note: '' }));
    app.ui.lyric = id;
    app.saveUi();
    app.refresh();
  }

  function addMenu(e) {
    const p = app.project;
    const have = new Set(p.lyricBook.map((l) => sectionKey(l.label)));
    const inSong = [...new Set(p.sections.map((s) => s.label))].filter((l) => !have.has(sectionKey(l)));
    menu(e.currentTarget, [
      inSong.length > 0 && { title: 'Secciones de la canción sin letra' }, ...inSong.map((l) => ({ text: l, icon: 'plus', run: () => addPage(l) })),
      { title: 'Otra página' }, ...SECTION_LABELS.map((l) => ({ text: l, run: () => addPage(l) })), { text: 'Ideas sueltas', icon: 'note', run: () => addPage('Ideas') },
    ]);
  }

  /** Syllables and rhyme letter for each line, beside the text. */
  function gutterRows(l) {
    const lines = l.text.split('\n');
    const scheme = rhymeScheme(lines, l.lang);
    return lines.map((line, i) => {
      const n = line.trim() ? countSyllables(line, l.lang) : 0;
      const r = scheme[i];
      const row = el('div', 'gut', el('b', '', n ? String(n) : ''), el('i', r && !r.alone ? `rhyme r${(r.letter.charCodeAt(0) - 65) % 6}${r.soft ? ' soft' : ''}` : 'rhyme', r && !r.alone ? r.letter : ''));
      if (n) row.title = `${n} sílabas${r && !r.alone ? `, rima ${r.letter}${r.soft ? ' (solo vocales)' : ''}` : ''}`;
      return row;
    });
  }

  function lastWord(area) {
    const line = area.value.slice(0, area.selectionStart).split('\n').at(-1);
    const words = line.trim() ? line : area.value.slice(0, area.selectionStart).trimEnd().split('\n').at(-1);
    return words.match(/[\p{L}\p{M}'’]+(?=[^\p{L}]*$)/u)?.[0] ?? '';
  }

  function editor(l) {
    const area = el('textarea', 'lyric-area');
    Object.assign(area, { value: l.text, maxLength: 4000, spellcheck: true, lang: l.lang, dir: dirOf(l.lang), placeholder: { es: 'Escribe una línea por verso…', en: 'One line per verse…', he: 'שורה אחת לכל בית…' }[l.lang] });
    area.dataset.key = `lyric:${l.id}`;
    area.dataset.scroll = `lyric:${l.id}`;
    area.setAttribute('aria-label', `Letra de ${l.label}`);
    const gutter = el('div', 'gutter', ...gutterRows(l));
    gutter.setAttribute('aria-hidden', 'true');
    const total = el('p', 'hint');
    const rhymes = el('div', 'rhymes');
    const count = () => {
      const lines = area.value.split('\n').filter((x) => x.trim());
      const counts = lines.map((x) => countSyllables(x, l.lang));
      const spread = counts.length > 1 ? Math.max(...counts) - Math.min(...counts) : 0;
      total.textContent = !lines.length ? 'A la izquierda verás las sílabas de cada verso y su letra de rima.' : `${lines.length} versos, ${counts.reduce((a, b) => a + b, 0)} sílabas.${spread > 4 ? ` Hay versos con ${spread} sílabas de diferencia: puede costar cantarlos igual.` : ''}${l.lang === 'he' ? ' En hebreo sin puntos vocálicos la cuenta es aproximada.' : ''}`;
    };
    const suggest = () => {
      const word = lastWord(area);
      const list = word ? rhymesFor(word, l.lang) : [];
      rhymes.replaceChildren(el('span', 'muted', word ? 'Rimas con ' : 'Pon el cursor tras una palabra para ver rimas.', word ? el('bdi', '', `«${word}»`) : ''),
        ...list.map((r) => button(r.word, () => {
          area.setRangeText(`${/\s$|^$/.test(area.value.slice(0, area.selectionStart)) ? '' : ' '}${r.word}`, area.selectionStart, area.selectionEnd, 'end');
          area.focus();
          area.dispatchEvent(new Event('input'));
        }, { className: `chip${r.soft ? ' soft' : ''}`, title: r.soft ? 'Rima asonante: coinciden las vocales' : 'Rima consonante' })),
        word && !list.length ? el('span', 'hint', 'No tengo ninguna en mi lista corta.') : '');
    };
    area.addEventListener('input', () => {
      write(l.id, { text: area.value });
      gutter.replaceChildren(...gutterRows({ ...l, text: area.value }));
      gutter.scrollTop = area.scrollTop;
      count();
      suggest();
      const tab = document.querySelector(`[data-key="page:${l.id}"] small`);
      if (tab) tab.textContent = versesOf(area.value);
    });
    area.addEventListener('scroll', () => { gutter.scrollTop = area.scrollTop; });
    area.addEventListener('click', suggest);
    area.addEventListener('keyup', (e) => { if (/^(Arrow|Home|End)/.test(e.key)) suggest(); });
    area.addEventListener('blur', () => { typing = false; });
    area.addEventListener('change', () => app.panels.top.render());
    count();
    suggest();
    return [el('div', `lyric-edit ${dirOf(l.lang)}`, gutter, area), total, rhymes];
  }

  function side(l) {
    const p = app.project;
    const linked = p.sections.filter((s) => pageOf(p, s) === l);
    const note = el('textarea', 'text');
    Object.assign(note, { rows: 4, maxLength: 1000, value: l.note, dir: 'auto', placeholder: 'Imagen, emoción, cómo se canta…' });
    note.dataset.key = `lnote:${l.id}`;
    note.setAttribute('aria-label', `Ideas para ${l.label}`);
    note.addEventListener('input', () => write(l.id, { note: note.value }));
    const voice = p.tracks.find((t) => t.kind === 'voice');
    return el('div', 'lyric-side',
      segmented(LANGS, l.lang, (lang) => app.commit('Idioma de la letra', (q) => { q.lyricBook.find((x) => x.id === l.id).lang = lang; }), 'Idioma'),
      textField({ label: 'Sección', value: l.label, maxLength: 24, key: 'lyric-label', onChange: (v) => app.commit('Nombrar página', (q) => { q.lyricBook.find((x) => x.id === l.id).label = v.trim() || 'Verso'; }) }),
      linked.length ? el('div', 'row-wrap', el('span', 'muted', 'Suena en el compás'), ...linked.map((s) => button(String(barOf(s)), () => { app.sel.section = s.id; app.setPlayheadStart(s.start); app.refresh(); }, { className: 'chip', title: `Ir a ${s.label}, compás ${barOf(s)}` })))
        : el('p', 'hint', `Ninguna sección del arreglo se llama «${l.label}».`),
      el('label', 'control', el('span', 'row', 'Ideas y notas'), note),
      voice && button('Repartir en la voz guía', () => {
        let r;
        app.commit('Repartir letra', (q) => { r = assignLyrics(q, voice.id); });
        app.status(r.placed ? `${r.placed} sílabas colocadas en ${voice.name}${r.leftover ? `. Sobran ${r.leftover}: añade notas a la melodía` : ''}.` : 'La voz guía no tiene notas en las secciones con letra.', r.placed ? 'good' : 'warn');
      }, { className: 'btn small', icon: 'voice', title: 'Una sílaba por nota; vuelve a pulsar si cambias la letra' }),
      button('Quitar página', () => app.commit('Quitar página de letra', (q) => { q.lyricBook = q.lyricBook.filter((x) => x.id !== l.id); }), { className: 'btn small danger', icon: 'trash' }));
  }

  /** Mark in the list the page that sounds. While writing, the open page never changes by itself. */
  let pages = null;
  function mark(step) {
    if (!pages?.isConnected) return;
    const id = step === null ? null : pageAt(app.project, Math.floor(step))?.id;
    for (const b of pages.querySelectorAll('.lyric-tab')) b.classList.toggle('sounds', b.dataset.key === `page:${id}`);
  }

  function follow(step) {
    if (!teleprompter?.isConnected) return;
    const s = sectionAt(app.project, Math.floor(step));
    const l = pageAt(app.project, Math.floor(step));
    teleprompter.dir = dirOf(l?.lang);
    teleprompter.replaceChildren(el('h3', '', s?.label ?? 'Sin sección'), ...(l?.text.trim() ? l.text.trim().split('\n').map((x) => el('p', '', x || '\u00a0')) : [el('p', 'muted', 'Esta sección no tiene letra.')]));
  }

  return {
    render(root) {
      const p = app.project;
      const l = page();
      const reading = app.ui.reading === true;
      const list = el('div', 'lyric-list', ...p.lyricBook.map((x) => {
        const b = button(x.label, () => { app.ui.lyric = x.id; app.saveUi(); app.refresh(); }, { className: 'lyric-tab', pressed: x === l, key: `page:${x.id}` });
        b.append(el('small', '', versesOf(x.text)));
        return b;
      }), button('Añadir página', addMenu, { className: 'btn small', icon: 'plus', key: 'page-add' }),
      p.lyricBook.length > 0 && button(reading ? 'Volver a escribir' : 'Leer mientras suena', () => app.setUi({ reading: !reading }), { className: 'btn small', icon: reading ? 'pencil' : 'lyrics', key: 'reading' }));
      list.dataset.scroll = 'pages';
      pages = list;
      if (!l) return redraw(root, el('div', 'empty', icon('lyrics', 34), el('p', '', 'Aún no hay letra. Empieza por el coro: es lo que la gente recuerda.'), el('div', 'row-wrap', button('Escribir el coro', () => addPage('Coro'), { className: 'btn accent' }), button('Otra sección', addMenu, { className: 'btn' }))));
      if (reading) {
        teleprompter = el('div', 'teleprompter');
        redraw(root, el('div', 'lyrics', list, teleprompter));
        return follow(app.position() ?? app.playhead);
      }
      redraw(root, el('div', 'lyrics', list, el('div', 'lyric-main', ...editor(l)), side(l)));
      const area = root.querySelector('.lyric-area');
      root.querySelector('.gutter').scrollTop = area.scrollTop;
    },
    onBar: (pos) => { mark(pos ? pos.step : null); if (pos) follow(pos.step); },
  };
}
