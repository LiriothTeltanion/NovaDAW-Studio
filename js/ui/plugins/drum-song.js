// The drawer of the drummers: one plays the whole song, and each section can be changed.
import { DRUMMERS, DRUMMER_FAMILIES, drummerById, drumSong, formOf, playingOf } from '../../drummer.js';
import { applyKitStyle, kitStyle } from '../../drumkit.js';
import { grooveById, GROOVE_FAMILIES, GROOVES, writeGroove } from '../../grooves.js';
import { STEPS_PER_BAR } from '../../project.js';
import { button, checkbox, el, fmt, knob, select } from '../controls.js';
import { listenButton } from './drum-panels.js';

export const SONG = { id: 'radio', family: 'Todos', force: 0.5, busy: 0.5, fills: true, kit: true, muteAudio: true, own: {} };

const GROOVE_OPTIONS = GROOVE_FAMILIES.map((f) => ({ group: f, options: GROOVES.filter((g) => g.family === f).map((g) => [g.id, g.name]) }));

export function songPanel(ctx, face) {
  const { app } = ctx;
  const o = face.song;
  const d = drummerById(o.id) ?? DRUMMERS[0];
  const p = app.project;
  const form = formOf(p);
  const mine = o.song === p.id ? o.own : {}; // choices belong to the sections of one song
  const hand = { force: o.force, busy: o.busy, own: mine };
  const set = (patch) => { Object.assign(o, patch); app.saveUi(); ctx.redraw(); };
  const chorus = (who) => (q, id) => {
    if (o.kit) applyKitStyle(q, who.kit);
    const x = playingOf(who, { id: '', label: 'Coro' }, hand);
    writeGroove(q, id, x.groove, x);
    if (o.kit) applyKitStyle(q, who.kit);
  };

  const cards = DRUMMERS.filter((x) => o.family === 'Todos' || x.family === o.family).map((x) => {
    const b = button('', () => { set({ id: x.id }); if (!app.playing) face.rehearse(`who:${x.id}`, chorus(x), { again: true }); }, { className: 'who', pressed: x.id === d.id, key: `who:${x.id}`, label: `${x.name}. ${x.desc}` });
    b.style.setProperty('--k', kitStyle(x.kit).color);
    b.append(el('b', '', x.name), el('small', '', x.desc), el('i', '', kitStyle(x.kit).name));
    return el('div', 'who-cell', b, listenButton(face, `who:${x.id}`, x.name, chorus(x)));
  });
  const list = el('div', 'who-list', ...cards);
  list.dataset.scroll = 'drummers';

  const rows = form.map((s, i) => {
    const x = playingOf(d, s, hand);
    const own = mine[s.id];
    const bars = Math.round((s.length / STEPS_PER_BAR) * 10) / 10;
    const hear = (q, id) => { if (o.kit) applyKitStyle(q, d.kit); if (x.groove) writeGroove(q, id, x.groove, x); if (o.kit) applyKitStyle(q, d.kit); };
    const bar = el('i', 'force');
    bar.style.setProperty('--v', x.groove ? x.intensity : 0);
    return el('div', `part part-${x.part}`,
      el('span', 'part-name', el('b', '', s.label), el('small', '', `${bars} ${bars === 1 ? 'compás' : 'compases'}`)),
      bar,
      select({ label: `Ritmo de ${s.label}`, hideLabel: true, value: own ?? '', key: `part:${i}`, className: 'grow',
        options: [['', `${grooveById(d.grooves[x.part]).name} (del baterista)`], ['none', 'Sin batería'], ...GROOVE_OPTIONS],
        onChange: (v) => { const next = { ...mine }; if (v) next[s.id] = v; else delete next[s.id]; set({ own: next, song: p.id }); } }),
      x.groove && listenButton(face, `part:${i}`, `${s.label}: ${grooveById(x.groove).name}`, hear));
  });

  const write = () => {
    let r;
    app.commit(`Baterista: ${d.name}`, (q) => {
      r = drumSong(q, d.id, { ...hand, fills: o.fills, kit: o.kit, muteAudio: o.muteAudio });
      // A form written from nothing has new sections: what was chosen for each one goes with them.
      if (!p.sections.length) o.own = Object.fromEntries(q.sections.flatMap((s, i) => (mine[form[i]?.id] ? [[s.id, mine[form[i].id]]] : [])));
      o.song = q.id;
    });
    if (r.full) return app.status('Esta canción ya usa los 26 patrones. Quita alguno para que el baterista pueda escribir los suyos.', 'warn');
    app.loadBuffers();
    app.saveUi();
    const more = [r.fills && `${r.fills} redobles`, r.added.length && `pistas nuevas: ${r.added.join(', ')}`, r.muted.length && `«${r.muted.join('», «')}» en silencio para que no suenen dos baterías`, r.missing.length && `no cabían pistas para ${r.missing.join(', ')}`].filter(Boolean);
    app.status(`${d.name} toca ${r.sections} secciones${more.length ? `; ${more.join('; ')}` : ''}. Pulsa Espacio para oírlo o Ctrl + Z para dejarla como estaba.`, 'good');
  };

  const K = (key, label, title) => knob({ label, min: 0, max: 1, value: o[key], def: 0.5, format: fmt.pct, key: `who:${key}`, title, onInput: (v) => { o[key] = v; }, onChange: () => { app.saveUi(); ctx.redraw(); } });
  const flag = (key, label, title) => checkbox({ label, checked: o[key], title, key: `who-${key}`, onChange: (v) => set({ [key]: v }) });
  const audio = p.tracks.some((t) => t.type === 'audio' && /^bater[ií]a\b|^drums\b/i.test(t.name));
  return [
    el('div', 'chips', ...['Todos', ...DRUMMER_FAMILIES].map((f) => button(f, () => set({ family: f }), { className: 'art-chip', pressed: o.family === f, key: `whofam:${f}` }))),
    list,
    el('section', 'groove-now who-now',
      el('div', 'who-head', el('h3', '', d.name), button('Que toque toda la canción', write, { className: 'btn accent small', icon: 'plus', key: 'who-write' })),
      !p.sections.length && el('p', 'hint', form.length > 1 ? 'La canción está vacía: el baterista le dará forma, de la intro al final.' : 'La canción no tiene secciones: tocará el mismo ritmo de principio a fin. Ponle secciones para que haga verso y coro.'),
      el('div', 'parts', ...rows),
      el('div', 'groove-set',
        K('force', 'Fuerza', 'Con cuánta fuerza toca toda la canción. El coro siempre va por encima del verso.'), K('busy', 'Notas', 'Cuánto adorna: a la izquierda lo justo, a la derecha todo lo que sabe.'),
        el('div', 'checks',
          flag('fills', 'Redobles entre secciones', 'El último compás de cada sección lleva a la siguiente.'),
          flag('kit', `Con su batería: ${kitStyle(d.kit).name}`, 'Si lo quitas, toca con la batería que ya tienes.'),
          audio && flag('muteAudio', 'Callar la batería grabada', 'La pista de audio «Batería» queda en silencio; no se borra.')))),
  ];
}
