// The gallery of the studio's own songs: hear a piece at once, open them whole with all their tracks.
import { bringSong, lastWins, novaSongs } from '../novasongs.js';
import { button, el } from './controls.js';
import { megabytes } from './files.js';

const LANG = { es: 'En español', en: 'En inglés', he: 'En hebreo' };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const picture = (src, className, size) => Object.assign(document.createElement('img'), { src, className, alt: '', width: size, height: size, loading: 'lazy', decoding: 'async', draggable: false });
const nextTurn = lastWins();

/** Bring a song and open it, saying how it goes in the status line. */
export async function openNovaSong(app, song, { fresh = false, onProgress = null, onDone = null } = {}) {
  const turn = nextTurn();
  let told = -1;
  try {
    app.status(`Preparando «${song.name}»…`);
    const project = await bringSong(song, { fresh, onProgress(share) {
      onProgress?.(share);
      if (turn.stale()) return;
      const now = Math.floor(share * 20) * 5;
      if (now !== told) { told = now; app.status(`Bajando «${song.name}»: ${now} %. Solo hace falta la primera vez.`); }
    } });
    const opened = await turn.finish(() => {
      onDone?.();
      return app.openProject(project, `«${song.name}» abierta con su voz y sus pistas. Pulsa Espacio para escucharla.`, { label: `Abrir «${song.name}»` });
    });
    if (!opened) return false;
    app.refresh();
    requestAnimationFrame(() => requestAnimationFrame(() => app.run.zoomFit()));
    return true;
  } catch (err) {
    const why = err.name === 'QuotaExceededError' ? 'el navegador no tiene sitio para su audio' : navigator.onLine === false ? 'no hay conexión y todavía no estaba guardada' : err.message;
    app.status(`No se pudo abrir «${song.name}»: ${why}.`, 'warn');
    return false;
  }
}

/** @param {{ close: () => void, first?: string|null }} o */
export function novaGallery(app, { close, first = null }) {
  const hero = el('div', 'hero nova-hero');
  const grid = el('div', 'style-grid nova-grid');
  grid.dataset.scroll = 'nova-songs';
  const player = new Audio();
  player.preload = 'none';
  let songs = [];
  let chosen = null;
  let listen = null;

  const label = () => { if (listen) { const on = !player.paused; listen.querySelector('span').textContent = on ? 'Parar' : 'Escuchar un trozo'; listen.dataset.on = on ? '1' : ''; } };
  for (const what of ['play', 'pause', 'ended']) player.addEventListener(what, label);
  const hush = () => player.pause();

  function drawHero() {
    const s = chosen;
    hero.style.setProperty('--c', s.color ?? 'var(--accent)');
    listen = button('Escuchar un trozo', () => {
      if (!player.paused) return hush();
      app.preview(null);
      if (app.playing) app.stop();
      if (player.src !== s.sample) player.src = s.sample;
      player.play().catch((err) => app.status(`No se puede escuchar ahora: ${err.message}`, 'warn'));
    }, { icon: 'play', key: 'nova-listen' });
    const bar = el('i', 'nova-progress');
    const opener = (text, fresh, extra) => {
      const b = button(text, async () => {
        hush();
        for (const x of hero.querySelectorAll('button')) x.disabled = true;
        bar.style.setProperty('--v', '0.02');
        if (!await openNovaSong(app, s, { fresh, onProgress: (v) => bar.style.setProperty('--v', String(Math.max(0.02, v))), onDone: close })) { bar.style.setProperty('--v', '0'); for (const x of hero.querySelectorAll('button')) x.disabled = false; }
      }, extra);
      return b;
    };
    const words = el('blockquote', '', ...(s.words ?? []).map((line) => el('span', '', line)));
    words.dir = 'auto';
    words.lang = s.lang;
    hero.replaceChildren(
      picture(s.cover, 'hero-art', 640),
      el('div', 'hero-text', el('h3', '', s.name), el('p', '', s.about), words,
        el('p', 'muted', [LANG[s.lang] ?? '', s.style, `${Math.round(s.bpm)} BPM`, clock(s.seconds), `${s.stems.length} pistas de audio`].filter(Boolean).join(' · '))),
      el('div', 'hero-go', picture(s.cover, 'nova-cover', 148), listen,
        el('div', 'row-wrap', opener('Abrir', false, { className: 'btn accent big', icon: 'folder', key: 'nova-open', label: `Abrir ${s.name}` })),
        opener('Abrir como canción nueva', true, { className: 'btn small', key: 'nova-fresh', title: 'La original otra vez, aunque hayas cambiado la tuya' }),
        bar, el('small', 'muted', `${megabytes(s.bytes)} la primera vez; después queda en este equipo.`)));
  }

  function pick(s, focus = true) {
    hush();
    chosen = s;
    for (const card of grid.children) card.setAttribute('aria-pressed', String(card.dataset.key === `nova:${s.id}`));
    drawHero();
    if (focus) grid.querySelector(`[data-key="nova:${s.id}"]`)?.focus();
  }

  hero.append(el('p', 'muted', 'Cargando las canciones…'));
  novaSongs().then((rows) => {
    songs = rows;
    if (!songs.length) return hero.replaceChildren(el('p', '', 'Las canciones de Nova no están a mano ahora. Hace falta conexión la primera vez.'));
    grid.replaceChildren(...songs.map((s) => {
      const b = button('', () => pick(s), { className: 'style-card', key: `nova:${s.id}`, label: `${s.name}. ${s.about}` });
      b.style.setProperty('--c', s.color ?? 'var(--accent)');
      b.append(picture(s.cover, 'style-cover nova-square', 320), el('strong', '', s.name), el('small', '', s.style));
      b.addEventListener('dblclick', () => hero.querySelector('[data-key="nova-open"]').click());
      return b;
    }));
    pick(songs.find((s) => s.id === first) ?? songs[0], false);
    return undefined;
  });
  return { nodes: [hero, grid], stop: hush };
}
