// Explorer on the right: instruments and samples always at hand, to hear and drag into the song.
import { SYNTHS } from '../engines.js';
import { FAMILIES } from '../library/presets.js';
import { libraryEntries } from '../library/bank.js';
import { makeTrack, MAX_TRACKS, trackOf } from '../project.js';
import { applySound, soundsOf } from '../soundlab.js';
import { SYNTH_PRESETS } from '../genres.js';
import { asset } from '../assets.js';
import { button, el, iconButton } from './controls.js';
import { hush, samplesPanel } from './samples.js';

const KIND_OF = { bass: 'bass', bajos: 'bass', cuerdas: 'strings', guitarras: 'guitar', teclas: 'keys', laminas: 'bells' };
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** A new track with a sound, below the selected one. */
export function trackWith(app, preset, name) {
  if (app.project.tracks.length >= MAX_TRACKS) return app.status(`La canción ya tiene ${MAX_TRACKS} pistas.`, 'warn');
  const cat = SYNTH_PRESETS[preset]?.cat;
  const t = makeTrack({ kind: KIND_OF[cat] ?? 'lead', name: name.slice(0, 40) });
  app.commit(`Añadir ${name}`, (p) => { applySound(t, preset, app.ui); p.tracks.splice(p.tracks.findIndex((x) => x.id === app.sel.track) + 1 || p.tracks.length, 0, t); });
  app.selectTrack(t.id);
  app.setUi({ dockTab: 'sound', dockOpen: true });
  app.audition(t.id, KIND_OF[cat] === 'bass' ? 40 : 64, 0.85, 0.8);
  return t;
}

export function explorer(app, root) {
  const state = { open: new Set(['cuerdas']), find: '', drawn: null };
  const body = el('div', 'explorer-body');
  body.dataset.scroll = 'explorer';
  const tabs = el('div', 'explorer-tabs');
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Explorador');
  root.append(el('div', 'explorer-top', tabs, iconButton('close', 'Cerrar el explorador', () => app.run.explorer(), { key: 'explorer-close' })), body);

  /** Hear a preset on the selected track without changing it, when that track can play it. */
  function item(preset, name) {
    const use = () => {
      const t = trackOf(app.project, app.sel.track);
      if (t?.type !== 'synth' || t.kind === 'voice') return trackWith(app, preset, name);
      app.commit('Cambiar sonido', (p) => applySound(trackOf(p, t.id), preset, app.ui));
      app.audition(t.id, t.kind === 'bass' ? 40 : 64, 0.85, 0.8);
      app.status(`${t.name} suena ahora con «${name}».`, 'good');
    };
    const b = button(name, use, { className: 'explorer-item', key: `exp:${preset}`, title: 'Pulsa para ponerlo en la pista elegida. Arrástralo al arreglo o usa + para una pista nueva.' });
    b.draggable = true;
    b.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/x-nova-sound', JSON.stringify([preset, name])); e.dataTransfer.effectAllowed = 'copy'; });
    return el('div', 'explorer-row', b, iconButton('plus', `Pista nueva con ${name}`, () => trackWith(app, preset, name)));
  }
  function family(id, name, art, color, list) {
    const open = state.open.has(id) || Boolean(state.find);
    const head = button(name, () => { open ? state.open.delete(id) : state.open.add(id); state.drawn = null; render(); }, { className: 'explorer-family', key: `expf:${id}` });
    head.setAttribute('aria-expanded', String(open));
    head.style.setProperty('--c', color);
    if (art) { const img = Object.assign(document.createElement('img'), { src: asset(`art/synths/${art}.webp`), alt: '', loading: 'lazy' }); img.addEventListener('error', () => img.remove(), { once: true }); head.prepend(img); }
    head.append(el('small', 'muted', String(list.length)));
    return el('section', 'explorer-group', head, ...(open ? list.map(([preset, text]) => item(preset, text)) : []));
  }
  function instruments() {
    const words = fold(state.find).split(/\s+/).filter(Boolean);
    const keep = (list, group) => (words.length ? list.filter(([, name]) => words.every((w) => fold(`${name} ${group}`).includes(w))) : list);
    const recorded = Object.entries(FAMILIES).map(([id, name]) => [id, name, id, '#ffd37a', keep(libraryEntries().filter((x) => x.family === id && x.kind !== 'drum').map((x) => [`lib:${x.id}`, x.name]), name)]);
    const synths = Object.entries(SYNTHS).filter(([id, s]) => id !== 'sonoteca' && s.first).map(([id, s]) => [`s:${id}`, s.name, s.art, s.color, keep(soundsOf(id).flatMap(([, list]) => list.map(([k, p]) => [k, p.name])), s.name)]);
    const part = (title, groups) => { const full = groups.filter((x) => x[4].length); return full.length ? [el('h3', '', title), ...full.map((x) => family(...x))] : []; };
    const out = [...part('Instrumentos grabados', recorded), ...part('Sintetizadores', synths)];
    return out.length ? out : [el('p', 'muted', 'Nada se llama así.')];
  }
  const find = Object.assign(document.createElement('input'), { type: 'search', className: 'text', placeholder: 'Violín, bajo, campana…' });
  find.setAttribute('aria-label', 'Buscar un instrumento');
  const list = el('div', 'explorer-list');
  find.addEventListener('input', () => { state.find = find.value; list.replaceChildren(...instruments()); });

  function render() {
    root.hidden = !app.ui.explorer;
    document.body.dataset.explorer = app.ui.explorer ? 'on' : 'off';
    if (root.hidden) { state.drawn = null; return; }
    const tab = app.ui.explorerTab === 'samples' ? 'samples' : 'instruments';
    const stamp = `${tab}/${libraryEntries().length}`;
    if (state.drawn === stamp) return;
    const from = body.scrollTop;
    const same = state.drawn?.split('/')[0] === tab || state.drawn === null;
    state.drawn = stamp;
    hush(app);
    tabs.replaceChildren(...[['instruments', 'Instrumentos', 'keys'], ['samples', 'Samples', 'wave']].map(([id, name, ico]) => button(name, () => app.setUi({ explorerTab: id }), { className: 'explorer-tab', pressed: tab === id, icon: ico, key: `expt:${id}` })));
    if (tab === 'samples') body.replaceChildren(samplesPanel(app));
    else { list.replaceChildren(...instruments()); body.replaceChildren(find, list); }
    if (same) body.scrollTop = from;
  }
  return { render };
}
