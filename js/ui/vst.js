// The plugins of one track in the Sound panel: its instrument, its effects and what each one is doing.
import { statusOf, usable } from '../vst/words.js';
import { asset } from '../assets.js';
import { pictureUrl } from '../vst/client.js';
import { trackOf } from '../project.js';
import { button, closeMenu, el, group, iconButton, menu } from './controls.js';

/** One colour per maker: known ones get their own, the rest a steady one from the name. */
const MAKERS = { Arturia: '#4fc3e8', 'Native Instruments': '#ff9b5c', iZotope: '#7be0b0', Antares: '#5b9dff', Yamaha: '#b78bff' };
export function makerColor(vendor) {
  const known = Object.keys(MAKERS).find((name) => vendor.toLowerCase().includes(name.toLowerCase()));
  if (known) return MAKERS[known];
  let h = 0;
  for (const c of vendor) h = (h * 31 + c.codePointAt(0)) % 360;
  return `hsl(${h} 62% 66%)`;
}
const initials = (name) => (name.match(/[\p{L}\p{N}]+/gu) ?? ['?']).slice(0, 2).map((w) => w[0].toUpperCase()).join('') + (name.match(/\d+$/)?.[0].slice(0, 2) ?? '');

/** The real window of the plugin, or its initials in the colour of its maker. */
export function pluginArt(plugin, className = '') {
  const box = el('span', `vst-art ${className}`);
  box.style.setProperty('--c', makerColor(plugin.vendor ?? ''));
  const letters = el('span', 'vst-letters', initials(plugin.name));
  letters.setAttribute('aria-hidden', 'true');
  box.append(letters);
  if (plugin.picture) {
    const img = document.createElement('img');
    Object.assign(img, { src: pictureUrl(plugin.picture), alt: '', draggable: false, decoding: 'async' });
    img.addEventListener('error', () => img.remove(), { once: true });
    box.append(img);
  }
  return box;
}

/** What to call a sound that is not in the list of presets: the plugin, or simply «adjusted by hand». */
export const looseName = (t) => (t.synth?.engine === 'vst' && t.synth.vst?.name) || 'Ajustado a mano';

/** Tile of the instrument rack. */
export function pluginButton(app, pressed, onClick) {
  if (!app.vst.visible) return null;
  const b = button('', onClick, { className: 'inst vst-tile', pressed, key: 'inst:vst', label: 'Mis VST. Los instrumentos instalados en este PC.', title: 'Los instrumentos instalados en este PC.' });
  const art = el('span', 'inst-art thumb');
  const img = Object.assign(document.createElement('img'), { src: asset('art/synths/misvst.webp'), alt: '', draggable: false, decoding: 'async' });
  img.addEventListener('error', () => img.remove(), { once: true });
  art.append(img);
  b.append(art, el('span', 'inst-name', 'Mis VST'));
  return b;
}

/** Why there is nothing to list yet, or null. */
export function listNote(app) {
  const { list } = app.vst;
  if (!list.asked) { app.vst.load(); return 'Buscando tus plugins…'; }
  if (list.error) return list.error;
  if (!list.supported) return 'Los plugins VST3 solo funcionan en la edición de tu PC con Windows.';
  if (!list.available) return 'Falta construir el ayudante de VST. En la carpeta de Nova DAW: node scripts/build-vst-bridge.mjs --fetch';
  if (list.scanning) return `Probando tus plugins uno a uno… ${list.scanning.done} de ${list.scanning.total || '?'}${list.scanning.name ? `: ${list.scanning.name}` : ''}`;
  return list.plugins.length ? null : 'No encontré ningún plugin VST3 en este PC.';
}

export function pluginList(app, t) {
  const note = listNote(app);
  const parts = [button('Ver la galería', () => app.run.vst(), { className: 'btn small', icon: 'grid', key: 'vst-gallery' }), note && el('p', 'hint', note)];
  const byMaker = Map.groupBy(app.vst.list.plugins.filter((x) => x.kind === 'instrument' && usable(x)), (x) => x.vendor || 'Otros');
  for (const [maker, plugins] of byMaker) parts.push(el('h3', '', maker), ...plugins.map((x) => button(x.name, () => app.vst.setInstrument(t.id, x), { className: 'sound-item', pressed: t.synth.engine === 'vst' && t.synth.vst?.id === x.id, key: `vst:${x.id}`, title: statusOf(x)[0] })));
  const box = el('div', 'sound-list', ...parts.filter(Boolean));
  box.dataset.scroll = 'sounds:vst';
  return box;
}

function stateLine(app, trackId, live) {
  const state = app.vst.state(trackId);
  const words = live?.status === 'opening' && live.panel ? ['Leyendo sus mandos… la primera vez puede tardar medio minuto.', 'working']
    : live?.status === 'opening' ? ['Abriendo su ventana… la primera vez puede tardar medio minuto.', 'working']
    : live?.dirty ? ['Cambios sin aplicar: ciérralo o pulsa «Actualizar sonido».', 'missing']
      : state ? [state.text, state.kind] : null;
  if (!words) return null;
  const p = el('p', 'vst-state', words[0]);
  p.dataset.kind = words[1];
  p.setAttribute('role', 'status');
  return p;
}

/** Buttons shared by an instrument and an effect. */
function windowButtons(app, owner, key) {
  const live = app.vst.session(owner);
  const own = !app.vst.find(app.vst.refOf(owner)?.id)?.noWindow; // its own window stays open
  return [
    own && button(live?.window ? 'Traer su ventana' : 'Abrir su ventana', () => app.vst.openWindow(owner), { className: 'btn small accent', icon: 'pencil', key: `${key}:open`, disabled: live?.status === 'opening' }),
    button(own ? 'Mandos' : 'Abrir sus mandos', () => app.vst.openControls(owner), { className: `btn small${own ? '' : ' accent'}`, icon: 'sliders', key: `${key}:knobs`, label: own ? 'Mandos: todos sus controles en una ventana de Nova DAW' : undefined }),
    (live?.window || live?.panel) && live.dirty && button('Actualizar sonido', () => app.vst.apply(live), { className: 'btn small', icon: 'save', key: `${key}:apply` }),
  ].filter(Boolean);
}

export function pluginHead(app, t, keys) {
  const ref = t.synth.vst;
  if (!ref) return el('section', 'inst-head vst-head', el('p', 'hint', 'Elige un instrumento de la lista.'));
  if (app.vst.visible && !app.vst.list.asked) app.vst.load();
  const known = app.vst.find(ref.id);
  const owner = { track: t.id, uid: null };
  const live = app.vst.session(owner);
  const absent = app.vst.list.asked && !app.vst.list.scanning && !known;
  const help = !app.vst.visible ? 'Este sonido viene de un plugin de otro PC. Aquí suena el audio que guarda la canción.'
    : absent && !app.vst.list.available ? `Para cambiar ${ref.name} falta construir el ayudante de VST. Mientras, suena el audio que guarda la canción.`
    : absent ? `Falta ${ref.name} en este PC. La canción conserva su sonido y su último audio.`
      : known?.status === 'empty' && !ref.state ? statusOf(known)[2] : `${ref.vendor || 'Plugin'} · VST3. Su sonido viaja dentro de la canción.`;
  const octave = (d) => app.commit('Octava', (p) => { const s = trackOf(p, t.id).synth; s.octave = Math.max(-3, Math.min(3, s.octave + d)); });
  const box = el('section', 'inst-head vst-head', pluginArt(known ?? ref, 'wide'),
    el('div', 'inst-text', el('h3', '', ref.name), el('p', '', help), stateLine(app, t.id, live),
      app.vst.visible && !absent && el('div', 'row-wrap', ...windowButtons(app, owner, 'vst'), app.vst.state(t.id)?.kind === 'error' && button('Reintentar', () => app.vst.retry(), { className: 'btn small', key: 'vst-retry' }))),
    el('div', 'vst-octave', iconButton('minus', 'Una octava más grave', () => octave(-1), { key: 'vst-oct-down' }), el('span', '', `Octava ${t.synth.octave > 0 ? '+' : ''}${t.synth.octave}`), iconButton('plus', 'Una octava más aguda', () => octave(1), { key: 'vst-oct-up' })),
    keys);
  box.setAttribute('aria-label', `Instrumento ${ref.name}`);
  box.style.setProperty('--c', makerColor(ref.vendor));
  return box;
}

function addMenu(app, t, anchor) {
  const note = listNote(app);
  const effects = app.vst.list.plugins.filter((x) => x.kind === 'effect' && usable(x));
  const byMaker = Map.groupBy(effects, (x) => x.vendor || 'Otros');
  menu(anchor, [
    note && { title: note },
    ...[...byMaker].flatMap(([maker, plugins]) => [{ title: maker }, ...plugins.map((x) => ({ text: x.name, icon: 'plus', run: () => { const id = app.vst.addEffect(t.id, x); if (id) app.vst.openWindow({ track: t.id, uid: id }); } }))]),
    { text: 'Ver la galería', icon: 'grid', run: () => app.run.vst() },
  ].filter(Boolean));
}

/** «Mis efectos VST»: after the notes, before the channel of the mixer. */
export function pluginEffects(app, t) {
  const list = t.vstfx ?? [];
  if (!app.vst.visible && !list.length) return null;
  if (app.vst.visible && !app.vst.list.asked) app.vst.load();
  const rows = list.map((x, i) => {
    const owner = { track: t.id, uid: x.uid };
    const live = app.vst.session(owner);
    const row = el('div', `vst-fx${x.on ? '' : ' off'}`, pluginArt(app.vst.find(x.id) ?? x, 'chip'), el('div', 'vst-fx-name', el('b', '', x.name), el('small', '', x.on ? x.vendor : 'Apagado')),
      ...(app.vst.visible ? windowButtons(app, owner, `fx:${x.uid}`) : []),
      live?.input && (live.window || live.panel) && button(live.playing ? 'Parar la pista' : 'Oír la pista por él', () => { live.playing = !live.playing; app.vst.listen(live, live.playing); app.refresh(); }, { className: 'btn small', icon: live.playing ? 'stop' : 'play', key: `fx:${x.uid}:hear` }),
      iconButton('dots', `Más opciones de ${x.name}`, (e) => menu(e.currentTarget, [
        { text: x.on ? 'Apagar' : 'Encender', icon: 'bolt', run: () => app.vst.editEffect(t.id, x.uid, x.on ? 'Apagar un efecto VST' : 'Encender un efecto VST', (l, at) => { l[at].on = !l[at].on; }) },
        { text: 'Antes', icon: 'up', disabled: i === 0, run: () => app.vst.editEffect(t.id, x.uid, 'Ordenar efectos VST', (l, at) => l.splice(at - 1, 0, ...l.splice(at, 1))) },
        { text: 'Después', icon: 'down', disabled: i === list.length - 1, run: () => app.vst.editEffect(t.id, x.uid, 'Ordenar efectos VST', (l, at) => l.splice(at + 1, 0, ...l.splice(at, 1))) },
        { text: 'Quitar', icon: 'trash', danger: true, run: () => { closeMenu(); app.vst.removeEffect(t.id, x.uid); } },
      ]), { key: `fx:${x.uid}:more` }));
    if (live?.dirty) row.append(el('small', 'vst-pending', 'Cambios sin aplicar'));
    return row;
  });
  const state = list.length && t.synth?.engine !== 'vst' ? stateLine(app, t.id, null) : null;
  const delay = list.some((x) => x.on) && app.vst.delayOf(t.id);
  return group('Mis efectos VST', [el('div', 'vst-chain', ...rows, state, app.vst.visible && button('Añadir un efecto VST', (e) => addMenu(app, t, e.currentTarget), { className: 'btn small', icon: 'plus', key: 'vst-fx-add' }), list.length > 0 && el('p', 'hint', `Se aplican a la pista entera, antes de los efectos y el volumen de Nova DAW. Las teclas también se oyen a través de ellos${delay ? `, con unos ${delay} ms de retraso` : ''}.`))].filter(Boolean));
}
