// Menu bar: every command of the studio under the word where people look for it. Options are always one click away.
import { ACTIONS, comboText, keyFor } from '../actions.js';
import { button, closeMenu, el, menu } from './controls.js';
import { MENUS } from './menus.js';
import { novaSongs, songsAtHand } from '../novasongs.js';
import { openNovaSong } from './nova-songs.js';
import { OPTION_PAGES } from './options.js';
import { WORKSPACES } from '../workspaces.js';

export function menubar(app, root) {
  // The songs of the studio are listed one by one, right in «Archivo»: a click opens each of them.
  const songItems = () => {
    const rows = songsAtHand();
    return rows.length ? [{ title: 'Canciones de Nova' }, el('div', 'menu-songs', ...rows.map((s) => {
      const b = button('', () => { closeMenu(); openNovaSong(app, s); }, { className: 'menu-item menu-song', key: `song:${s.id}`, label: `${s.name}, ${s.style}` });
      const art = Object.assign(document.createElement('img'), { src: s.cover, alt: '', width: 30, height: 30, loading: 'lazy', decoding: 'async' });
      b.replaceChildren(art, el('span', '', el('strong', '', s.name), el('small', '', s.style)));
      b.setAttribute('role', 'menuitem');
      return b;
    }))] : [];
  };
  const items = (list) => list.flatMap((x) => {
    if (x === '-') return x;
    if (x[2] === 'novaSongs') return [...songItems(), item(x)];
    return item(x);
  });
  const item = (x) => {
    const [text, ico, command, checked] = x;
    // What this build cannot do, like the installed plugins on the web, is not offered.
    if (!app.run[command] || !ACTIONS.some((a) => a.id === command)) return null;
    return { text: typeof text === 'function' ? text(app) : text, icon: checked?.(app.ui) ? 'check' : ico, hint: comboText(keyFor(app.ui, command)), run: () => app.run[command](), ...(checked && { checked: Boolean(checked(app.ui)) }) };
  };
  const optionItems = () => [...OPTION_PAGES.map(([id, name, ico]) => ({ text: name, icon: ico, run: () => app.run.settings(id) })), '-', { text: 'Todas las opciones', icon: 'gear', hint: comboText(keyFor(app.ui, 'settings')), run: () => app.run.settings() }];
  novaSongs();
  let open = null;
  const show = (b, name, list) => {
    open = name;
    const node = menu(b, list ? items(list).filter(Boolean) : optionItems(), { className: 'bar-menu' });
    b.classList.add('open');
    // Left and right walk along the bar, as in any desktop program.
    node.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const all = [...root.querySelectorAll('.menu-word')];
      const next = all[(all.indexOf(b) + d + all.length) % all.length];
      closeMenu(false);
      next.click();
    }, true);
    const gone = new MutationObserver(() => { if (!node.isConnected) { gone.disconnect(); b.classList.remove('open'); if (open === name) open = null; } });
    gone.observe(document.body, { childList: true });
  };
  const words = MENUS.map(([name, list]) => {
    const b = button(name, () => (b.classList.contains('open') ? closeMenu() : show(b, name, list)), { className: `menu-word${list ? '' : ' word-options'}`, key: `menu:${name}`, icon: list ? undefined : 'gear' });
    b.setAttribute('aria-haspopup', 'menu');
    b.addEventListener('pointerenter', () => { if (open && open !== name) show(b, name, list); });
    return b;
  });
  const nav = el('nav', 'menu-words', ...words);
  nav.setAttribute('aria-label', 'Menú principal');
  const spaces = el('div', 'workspaces', ...WORKSPACES.map((w) => button(w.name, () => { app.setUi(w.ui); app.status(`Espacio «${w.name}»: ${w.desc.toLowerCase()}`); }, { className: 'chip', title: w.desc, key: `space:${w.id}` })));
  spaces.setAttribute('role', 'group');
  spaces.setAttribute('aria-label', 'Espacios de trabajo');
  const live = Object.assign(document.createElement('canvas'), { width: 256, height: 48, className: 'spectrum' });
  live.setAttribute('aria-hidden', 'true');
  root.append(nav, spaces, live);
  return { spectrum: live };
}
