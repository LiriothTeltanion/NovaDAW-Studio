// The composer of the atlas: say what you feel, get three whole songs, hear them, change one thing and keep the one you like.
import { bestPart } from '../atlas/examples.js';
import { INSTRUMENTS, instrumentById } from '../atlas/instruments.js';
import { METHOD_FAMILIES } from '../atlas/methods.js';
import { PLACES, REGIONS } from '../atlas/places.js';
import { rhythmById } from '../atlas/rhythms.js';
import { scaleById } from '../atlas/scales.js';
import { MOODS, STYLES, styleById } from '../atlas/styles.js';
import { canVary, compareSongs, ERAS, propose, surprise, TRAITS, traitsOf, tuneLine, usableMethods, VARIATIONS, vary } from '../composer.js';
import { addToSong } from '../humsong/build.js';
import { songSteps } from '../project.js';
import { instrumentArt } from './atlas-art.js';
import { button, el, iconButton, select, slider } from './controls.js';
import { icon } from './icons.js';

export const MOOD_COLOR = { calma: '#7fd3e8', esperanza: '#9fe39a', alegria: '#ffd166', euforia: '#ff8a4c', pasion: '#ff5d7a', nostalgia: '#d6a3ff', tristeza: '#7f9cff', misterio: '#8c7bff', tension: '#ff9e6b', rabia: '#ff4b4b', orgullo: '#ffb84d', solemne: '#c9b48a', elegancia: '#f0c9d9' };
/** How each feeling moves: height, speed and roughness of its line. */
const MOOD_WAVE = { calma: [5, 1, 0], esperanza: [7, 1.4, 0], alegria: [9, 2.4, 0], euforia: [13, 3.2, 0], pasion: [13, 1.8, 0.2], nostalgia: [8, 0.9, 0], tristeza: [5, 0.7, 0], misterio: [7, 1.7, 0.35], tension: [10, 3, 0.5], rabia: [13, 4, 1], orgullo: [11, 1.2, 0], solemne: [9, 0.6, 0], elegancia: [6, 2, 0] };
function wave(mood) {
  const [h, speed, rough] = MOOD_WAVE[mood];
  const pts = Array.from({ length: 41 }, (_, i) => { const x = i / 40; const y = Math.sin(x * Math.PI * 2 * speed) * h * Math.sin(x * Math.PI) + (rough ? ((i % 2) * 2 - 1) * h * 0.6 * rough * Math.sin(x * Math.PI) : 0); return `${(x * 80).toFixed(1)} ${(16 - y).toFixed(1)}`; });
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 80 32');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = `<path d="M${pts.join('L')}"/>`;
  return s;
}
const SECTION_TONE = (power) => 0.1 + power * 0.42;

/** The whole song in one picture: sections as light, the tune on top of the band. */
function songPicture(song) {
  const canvas = el('canvas', 'atp-song');
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `La canción entera: ${song.project.sections.map((x) => x.label).join(', ')}`);
  const data = tuneLine(song.project);
  const draw = () => {
    const w = canvas.clientWidth; const h = canvas.clientHeight;
    if (!w || !h) return;
    const k = Math.min(2, devicePixelRatio || 1);
    canvas.width = w * k; canvas.height = h * k;
    const g = canvas.getContext('2d');
    g.scale(k, k);
    const color = getComputedStyle(canvas).getPropertyValue('--hue').trim() || '#ffb46b';
    const x = (at) => (at / data.end) * w;
    song.project.sections.forEach((s, i) => {
      const power = song.story.parts[i]?.power ?? 0.5;
      const fill = g.createLinearGradient(0, 0, 0, h);
      fill.addColorStop(0, color); fill.addColorStop(1, 'transparent');
      g.globalAlpha = SECTION_TONE(power); g.fillStyle = fill;
      const top = (1 - power) * h * 0.42;
      g.beginPath(); g.roundRect(x(s.start) + 1, top, Math.max(2, x(s.length) - 2), h - top, [7, 7, 0, 0]); g.fill();
    });
    const all = [...data.tune, ...data.others].map((n) => n.pitch);
    const lo = Math.min(...all) - 2; const hi = Math.max(...all) + 2;
    const y = (p) => 18 + (1 - (p - lo) / (hi - lo)) * (h - 34);
    g.globalAlpha = 0.34; g.fillStyle = '#ffffff';
    for (const n of data.others) g.fillRect(x(n.at), y(n.pitch), Math.max(1, x(n.end - n.at) - 0.5), 1.6);
    g.globalAlpha = 0.55; g.fillStyle = color;
    for (const n of data.hits) g.fillRect(x(n.at), h - 3 - n.v * 6, 1, n.v * 6);
    g.globalAlpha = 1; g.fillStyle = '#ffffff'; g.shadowColor = color; g.shadowBlur = 7;
    for (const n of data.tune) { g.beginPath(); g.roundRect(x(n.at), y(n.pitch) - 1.3, Math.max(1.8, x(n.end - n.at) - 0.6), 3.2, 1.6); g.fill(); }
    g.shadowBlur = 0; g.globalAlpha = 0.86; g.font = '600 10.5px system-ui, sans-serif';
    song.project.sections.forEach((s) => { const room = x(s.length) - 10; if (g.measureText(s.label).width < room) g.fillText(s.label, x(s.start) + 7, 13); });
  };
  new ResizeObserver(draw).observe(canvas);
  return canvas;
}

const TRAIT_COLOR = { variedad: '#ffd166', memoria: '#ff8fb1', voz: '#7fe3c4', pulso: '#ff9e5e', tension: '#b79bff', contraste: '#74c7ff' };
const amount = (v) => (v < 0.2 ? 'muy poca' : v < 0.4 ? 'poca' : v < 0.6 ? 'como casi todas' : v < 0.8 ? 'bastante' : 'mucha');
/** One petal per trait. Long means more of it than the usual song, never better: there is no mark to chase. */
function traitFlower(score) {
  const values = traitsOf(score);
  const n = TRAITS.length;
  const petals = TRAITS.map((t, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; const r = 14 + values[t.id] * 28; const p = (turn, k) => `${(50 + Math.cos(a + turn) * r * k).toFixed(1)} ${(50 + Math.sin(a + turn) * r * k).toFixed(1)}`; return `<path style="--c:${TRAIT_COLOR[t.id]}" d="M50 50Q${p(-0.5, 0.8)} ${p(0, 1.14)}Q${p(0.5, 0.8)} 50 50Z"/>`; }).join('');
  const s = el('div', 'atp-traits');
  s.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46"/><circle cx="50" cy="50" r="28"/>${petals}<circle class="heart" cx="50" cy="50" r="5"/></svg>`;
  const words = TRAITS.map((t) => `${t.name}: ${amount(values[t.id])}`);
  s.title = words.join('\n');
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', `Rasgos frente a lo que suele escribir la app. ${words.join(', ')}.`);
  return s;
}
/** The key of the flowers, once for the three songs. */
const traitLegend = () => el('div', 'atp-legend', el('span', '', 'Pétalo largo: más de ese rasgo que en otras canciones de la app. No es una nota.'), el('ul', '', ...TRAITS.map((t) => { const li = el('li', '', t.name); li.style.setProperty('--c', TRAIT_COLOR[t.id]); li.title = `Mide ${t.says}`; return li; })));

export function composePanel(c) {
  const { app } = c;
  const s = { want: { mood: 'nostalgia', energy: null, style: '', region: '', era: '', method: '', instruments: [], scale: '', rhythm: '' }, songs: [], seed: Math.floor(Math.random() * 9e5) + 1, turn: 0, where: 'end' };
  const node = el('section', 'atp');
  const form = el('div', 'atp-form');
  const out = el('div', 'atp-out');
  out.setAttribute('aria-live', 'polite');
  node.append(form, out);

  const wish = () => {
    const w = Object.fromEntries(Object.entries(s.want).filter(([, v]) => v !== '' && v !== null && !(Array.isArray(v) && !v.length)));
    if (w.style) for (const k of ['region', 'era']) delete w[k];
    if (w.style && w.mood && !s.moodAsked) delete w.mood;
    return w;
  };
  function run(want = wish(), says = '') {
    c.stop();
    s.seed = (s.seed * 48271) % 2147483647;
    s.says = says;
    s.songs = propose({ ...want, seed: s.seed }, { count: 3, tries: 8 });
    drawOut();
    // On a phone the songs are below the form.
    if (node.clientWidth && out.offsetTop > node.clientHeight * 0.6) out.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    else out.scrollTo?.({ top: 0 });
  }
  function dice() {
    const w = surprise(Math.floor(Math.random() * 1e9));
    Object.assign(s.want, { mood: w.mood, energy: null, style: w.style, region: '', era: '', method: w.method ?? '', instruments: w.instruments ?? [], scale: '', rhythm: '' });
    s.moodAsked = false;
    drawForm();
    const guest = w.instruments?.map((id) => instrumentById(id).name)[0];
    run(wish(), `${styleById(w.style).name}${guest ? `, con ${guest} de invitado` : ''}${w.method ? `, y el método «${usableMethods().find((m) => m.id === w.method).name}»` : ''}.`);
  }

  function drawForm() {
    const w = s.want;
    const set = (k) => (v) => { w[k] = v; if (k === 'style' && v) { w.region = ''; w.era = ''; } drawForm(); };
    const moods = el('div', 'atp-moods', ...Object.entries(MOODS).map(([id, name]) => {
      const b = el('button', 'atp-mood', wave(id), el('span', '', name));
      b.type = 'button';
      b.style.setProperty('--hue', MOOD_COLOR[id]);
      b.setAttribute('aria-pressed', w.mood === id);
      b.addEventListener('click', () => { w.mood = w.mood === id ? '' : id; s.moodAsked = Boolean(w.mood); drawForm(); });
      return b;
    }));
    const styles = [['', 'Que lo elija la app'], ...[...STYLES].sort((a, b) => a.name.localeCompare(b.name, 'es')).map((x) => [x.id, x.name])];
    const pickers = el('div', 'atp-pickers',
      select({ label: 'Estilo', options: styles, value: w.style, onChange: set('style') }),
      select({ label: 'Lugar', options: [['', w.style ? PLACES[styleById(w.style).place][0] : 'Cualquiera'], ...Object.entries(REGIONS).map(([id, r]) => [id, r.name])], value: w.region, onChange: (v) => { w.region = v; if (v) w.style = ''; drawForm(); } }),
      select({ label: 'Época', options: [['', 'Cualquiera'], ...ERAS.map((e) => [e.id, e.name])], value: w.era, onChange: (v) => { w.era = v; if (v) w.style = ''; drawForm(); } }),
      select({ label: 'Método', options: [['', 'Ninguno en especial'], ...usableMethods().map((m) => [m.id, `${METHOD_FAMILIES[m.family]}: ${m.name}`])], value: w.method, onChange: set('method') }));
    const energy = el('div', 'atp-energy', slider({ label: 'Energía', min: 0, max: 1, step: 0.05, value: w.energy ?? 0.5, format: (v) => (w.energy === null ? 'la del estilo' : v < 0.25 ? 'íntima' : v < 0.5 ? 'tranquila' : v < 0.75 ? 'viva' : 'a tope'), onInput: (v) => { w.energy = v; energy.querySelector('.btn').setAttribute('aria-pressed', 'false'); } }), button('La del estilo', () => { w.energy = null; drawForm(); }, { className: 'btn small', pressed: w.energy === null }));
    const finder = el('input', 'control');
    Object.assign(finder, { type: 'search', placeholder: 'Añadir un instrumento…', autocomplete: 'off' });
    finder.setAttribute('aria-label', 'Añadir un instrumento');
    const list = el('datalist');
    list.id = 'atp-instruments';
    list.append(...INSTRUMENTS.map((x) => { const o = el('option'); o.value = x.name; return o; }));
    finder.setAttribute('list', list.id);
    finder.addEventListener('input', () => { const x = INSTRUMENTS.find((i) => i.name.toLowerCase() === finder.value.trim().toLowerCase()); if (x && !w.instruments.includes(x.id)) { w.instruments = [...w.instruments, x.id].slice(-3); drawForm(); form.querySelector('.atp-band input')?.focus(); } });
    const band = el('div', 'atp-band', el('span', 'atp-label', 'Instrumentos que quieres oír'), el('div', 'atp-players', ...w.instruments.map((id) => { const x = instrumentById(id); const b = button(x.name, () => { w.instruments = w.instruments.filter((i) => i !== id); drawForm(); }, { className: 'atp-player', title: `Quitar ${x.name}` }); b.prepend(instrumentArt(x.art)); b.append(icon('close', 13)); return b; }), w.instruments.length < 3 && el('span', 'atp-find', finder, list)));
    const extra = [w.scale && ['scale', scaleById(w.scale).name], w.rhythm && ['rhythm', rhythmById(w.rhythm).name]].filter(Boolean).map(([k, name]) => button(name, () => { w[k] = ''; drawForm(); }, { className: 'atc-chip', title: `Quitar ${name}`, icon: 'close' }));
    form.style.setProperty('--hue', MOOD_COLOR[w.mood] ?? '#b58bff');
    form.replaceChildren(el('h3', '', '¿Qué quieres que se sienta?'), moods, pickers, energy, band, extra.length ? el('div', 'atc-chips', ...extra) : '',
      el('div', 'atp-run', button('Componer tres canciones', () => run(), { className: 'btn accent big', icon: 'spark', key: 'atp-run' }), button('Sorpréndeme', dice, { className: 'btn big', icon: 'dice', key: 'atp-dice' })),
      el('p', 'muted atp-foot', 'Las escribe la app en tu equipo, nota a nota. No copia canciones ni usa grabaciones de nadie.'));
  }

  function drawOut() {
    if (!s.songs.length) {
      out.replaceChildren(el('div', 'atp-empty', el('div', 'atp-orbit', ...['sitar', 'saxo', 'djembe', 'piano', 'kora', 'violin'].map((id, i) => { const a = instrumentArt(instrumentById(id).art); a.style.setProperty('--i', i); return a; })), el('h3', '', 'Tres canciones enteras en un momento'), el('p', '', 'Elige una emoción y pulsa «Componer tres canciones». Cada una trae melodía, acordes, bajo, percusión y partes, y todo se puede editar.')));
      return;
    }
    const words = compareSongs(s.songs);
    out.replaceChildren(...[s.says && el('p', 'atp-says', icon('dice', 18), el('span', '', s.says)), traitLegend(), ...s.songs.map((song, i) => songCard(song, i, words[i]))].filter(Boolean));
  }

  function songCard(song, i, words) {
    const { plan, project, story, score } = song;
    const key = `song:${i}:${plan.seed}:${plan.ideas}`;
    const seconds = Math.round(story.seconds);
    const range = bestPart(song, 24);
    const listen = button('Escuchar', () => c.hear(key, () => ({ project, range })), { className: 'btn accent', icon: 'play' });
    listen.dataset.hear = key;
    const change = el('div', 'atp-changes', ...Object.entries(VARIATIONS).map(([id, v]) => button(v.name, () => { if (!canVary(song, id)) return; c.stop(); s.turn++; s.songs[i] = vary(song, id, s.turn); s.songs[i].changed = v.name; drawOut(); out.querySelectorAll('.atp-card')[i]?.querySelector('.atp-changes button')?.focus({ preventScroll: true }); }, { className: 'btn small', title: canVary(song, id) ? v.text : 'La app solo tiene este ritmo de esta tradición.', disabled: !canVary(song, id) })));
    const band = [plan.lead, plan.second, plan.comp, plan.bass].filter((x, k, l) => x && l.indexOf(x) === k);
    const card = el('article', 'atp-card',
      el('div', 'atp-top', traitFlower(score), el('div', 'atp-name', el('h4', '', plan.style.name), el('p', '', `${PLACES[plan.style.place][0]} · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} · ${project.tracks.length} pistas${song.changed ? ` · ${song.changed.toLowerCase()}` : ''}`), words.length > 0 && el('ul', 'atp-words', ...words.map((w) => el('li', '', `La ${w}`)))), el('div', 'atp-band-art', ...band.slice(0, 4).map((x) => { const b = button('', () => c.open('instrument', x.id), { className: 'atp-inst', label: `Ficha de ${x.name}`, title: x.name }); b.append(instrumentArt(x.art)); return b; }))),
      songPicture(song),
      el('p', 'atp-why', song.why),
      song.origins.length > 0 && el('p', 'atp-origin', icon('globe', 17), el('span', '', song.origins.map((o) => o.text).join(' '))),
      el('div', 'atp-acts', listen, button('Abrirla', () => openSong(song), { icon: 'folder', title: 'Abrirla como canción nueva. La que tienes queda guardada en tu biblioteca.' }), button('Añadir a la mía', () => addSong(song), { icon: 'plus', title: 'Ponerla al final de la canción abierta' })),
      el('div', 'atp-vary', el('span', 'atp-label', 'Cambiar solo una cosa'), change));
    card.style.setProperty('--hue', REGIONS[PLACES[plan.style.place][3]].color);
    return card;
  }
  async function openSong(song) {
    c.close();
    await app.openProject(structuredClone(song.project), `«${song.project.name}» lista: ${song.project.tracks.length} pistas que puedes editar. Con Deshacer vuelves a la canción de antes.`, { label: 'Abrir una canción del atlas' });
    app.run.zoomFit?.();
  }
  function addSong(song) {
    const at = Math.ceil(songSteps(app.project) / 16) * 16;
    try { addToSong(app.cloneProject(), song.project, { at }); } catch (e) { return app.status(e.message, 'warn'); }
    const slow = Math.abs(app.project.bpm - song.project.bpm) > 2;
    app.commit('Añadir una canción del atlas', (p) => { const added = addToSong(p, song.project, { at }); p.playMode = 'song'; app.sel.clips = new Set(added.clips); app.sel.track = added.tracks[0]; });
    c.done(`Añadida desde el compás ${at / 16 + 1}.${slow ? ` Sonará a ${Math.round(app.project.bpm)}, el tempo de tu canción, en vez de ${Math.round(song.project.bpm)}.` : ''}`);
  }
  drawForm();
  drawOut();
  return {
    node, run,
    /** Arrive with part of the wish already decided, from a card of the atlas. */
    set(want) {
      if (want.surprise) return dice();
      Object.assign(s.want, { mood: '', energy: null, style: '', region: '', era: '', method: '', instruments: [], scale: '', rhythm: '' }, want);
      for (const k of Object.keys(s.want)) s.want[k] ??= k === 'instruments' ? [] : k === 'energy' ? null : '';
      s.moodAsked = Boolean(want.mood);
      drawForm();
      run();
    },
  };
}
