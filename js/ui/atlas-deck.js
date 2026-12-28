// Creative cards on the table: draw one, turn it over, do what it says.
import { applyEdit, CARD_GROUPS, CARDS, EDITS, wishOf } from '../atlas/cards.js';
import { usableMethods } from '../composer.js';
import { button, el, iconButton, segmented } from './controls.js';
import { icon } from './icons.js';

/** Emblem of a card, different for each one: a small constellation grown from its name. */
function emblem(card) {
  let h = 2166136261;
  for (const ch of card.id + card.text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const next = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; return h / 4294967296; };
  const n = 3 + Math.floor(next() * 5);
  const rings = 2 + Math.floor(next() * 3);
  let s = '';
  for (let r = 0; r < rings; r++) {
    const radius = 24 + r * (62 / rings);
    const turn = next() * Math.PI * 2;
    // Only steps that visit every point, so the line always closes over all of them.
    const steps = Array.from({ length: Math.ceil(n / 2) - 1 }, (_, i) => i + 1).filter((v) => { let a = v; let b = n; while (b) [a, b] = [b, a % b]; return a === 1; });
    const step = steps[Math.floor(next() * steps.length)];
    const at = (i) => { const a = turn + (i / n) * Math.PI * 2; return [100 + Math.cos(a) * radius, 100 + Math.sin(a) * radius]; };
    const order = Array.from({ length: n + 1 }, (_, i) => at((i * step) % n).map((v) => v.toFixed(1)).join(' '));
    s += `<g class="turn" style="--t:${(26 + r * 14).toFixed(0)}s;--d:${r % 2 ? 'reverse' : 'normal'}"><path d="M${order.join('L')}" fill="var(--hue)" fill-opacity="${(0.05 + r * 0.03).toFixed(2)}"/>${Array.from({ length: n }, (_, i) => { const [x, y] = at(i); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(2.2 + next() * 3.4).toFixed(1)}"/>`; }).join('')}<circle class="orbit" cx="100" cy="100" r="${radius.toFixed(1)}"/></g>`;
  }
  const box = el('div', 'atd-emblem');
  box.innerHTML = `<svg viewBox="0 0 200 200" aria-hidden="true">${s}<circle cx="100" cy="100" r="9" class="heart"/></svg>`;
  return box;
}

export function deckPanel(c) {
  const { app } = c;
  const s = { group: '', card: null, seen: [], side: 'front' };
  const node = el('section', 'atd');
  const pool = () => CARDS.filter((x) => !s.group || x.group === s.group);
  function draw(card = null) {
    const all = pool();
    const fresh = all.filter((x) => !s.seen.includes(x.id));
    const from = fresh.length ? fresh : all.filter((x) => x !== s.card);
    s.card = card ?? from[Math.floor(Math.random() * from.length)];
    s.seen = [...s.seen, s.card.id].slice(-60);
    paint();
  }
  /** The part of the song a change would touch, in words. */
  function target() {
    const t = app.project.tracks.find((x) => x.id === app.sel.track && x.type === 'synth') ?? app.project.tracks.find((x) => x.type === 'synth' && Object.values(app.project.patterns).some((p) => p.notes[x.id]?.length));
    if (!t) return null;
    const clip = app.project.clips.find((x) => app.sel.clips.has(x.id) && x.track === t.id && x.pattern);
    const pattern = clip?.pattern ?? (app.project.patterns[app.project.currentPattern]?.notes[t.id]?.length ? app.project.currentPattern : Object.keys(app.project.patterns).find((k) => app.project.patterns[k].notes[t.id]?.length));
    return pattern ? { track: t.id, name: t.name, pattern } : null;
  }
  function act(card) {
    if (card.edit) {
      const to = target();
      if (!to) return app.status('Elige primero una pista con notas.', 'warn');
      app.commit(`Carta: ${EDITS[card.edit].name.toLowerCase()}`, (p) => { applyEdit(p, card.edit, to); });
      return c.done(`Hecho en «${to.name}», patrón ${to.pattern}. Escúchalo; Deshacer lo devuelve a como estaba.`);
    }
    if (card.wish) return c.compose(wishOf(card, usableMethods()));
    if (card.open) { c.close(); app.run[card.open](); }
  }
  function paint() {
    const { card } = s;
    const g = CARD_GROUPS[card.group];
    const to = card.edit ? target() : null;
    const front = el('article', 'atd-card', el('header', '', el('span', '', g.name), icon('spark', 16)), emblem(card), el('h3', '', card.text), el('p', '', card.how),
      el('footer', '', card.edit ? button(EDITS[card.edit].name, () => act(card), { className: 'btn accent', icon: 'pencil', title: to ? `En «${to.name}», patrón ${to.pattern}` : 'Hace falta una pista con notas', disabled: !to }) : card.wish ? button('Componer así', () => act(card), { className: 'btn accent', icon: 'spark' }) : card.open ? button('Ir a grabarlo', () => act(card), { className: 'btn accent', icon: 'mic' }) : el('span', 'atd-hand', 'Esta se hace a mano'), to && el('small', 'muted', `En «${to.name}»`)));
    front.setAttribute('aria-live', 'polite');
    const fav = `card:${card.id}`;
    const heart = iconButton('heart', c.isFav(fav) ? 'Quitar de favoritos' : 'Guardar esta carta', () => { c.toggleFav(fav); paint(); }, { pressed: c.isFav(fav) });
    const saved = CARDS.filter((x) => c.isFav(`card:${x.id}`));
    node.style.setProperty('--hue', g.color);
    node.replaceChildren(
      el('div', 'atd-head', segmented([['', 'Todas'], ...Object.entries(CARD_GROUPS).map(([id, x]) => [id, x.name])], s.group, (v) => { s.group = v; draw(); }, 'Tipo de carta')),
      el('div', 'atd-table', el('div', 'atd-stack', el('i'), el('i'), el('i'), front)),
      el('div', 'atd-acts', button('Otra carta', () => draw(), { className: 'btn big accent', icon: 'dice', key: 'atd-next' }), heart),
      saved.length ? el('div', 'atd-saved', el('span', 'atp-label', 'Guardadas'), ...saved.map((x) => { const b = button(x.text, () => draw(x), { className: 'atc-chip' }); b.style.setProperty('--hue', CARD_GROUPS[x.group].color); return b; })) : '');
  }
  draw();
  return { node, refresh: paint, show: (id) => draw(CARDS.find((x) => x.id === id)) };
}
