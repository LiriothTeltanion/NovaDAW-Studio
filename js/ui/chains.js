// Chains window: the effects of a track as a pedalboard, ready-made ones to try with an amount, the
// ones the user keeps, and whole mixes carried from one song to another.
import { applyChain, applyMix, blend, chainOf, chainsFor, matchMix, MAX_KEPT, MAX_MIXES, mixOf, normalizeChains, normalizeMixes, pedals } from '../chains.js';
import { groupById, groupsOf } from '../groups.js';
import { cloneProject, trackOf } from '../project.js';
import { trackLook } from '../tracks.js';
import { uid } from '../util.js';
import { button, checkbox, dialog, el, iconButton, redraw, segmented, select } from './controls.js';
import { icon, trackArt } from './icons.js';

const PAINT = { Filtro: '#7b8cff', Amplificador: '#ff8a5c', Saturación: '#ff5d7a', Bits: '#9dff6b', Tono: '#ffd166', Compresor: '#48e5c2', Chorus: '#b18cff', Eco: '#5cc8ff', Sala: '#ff7ab8' };

function board(chain, big = false) {
  const list = pedals(chain);
  const node = el('div', `pedalboard${big ? ' big' : ''}`);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', list.length ? `Efectos encendidos: ${list.map(([n, v]) => `${n} al ${Math.round(v * 100)} %`).join(', ')}` : 'Sin efectos');
  for (const [name, v] of list) {
    const p = el('span', 'pedal', el('i', 'pedal-led'), el('i', 'pedal-knob'), big && el('b', '', name));
    p.title = `${name}: ${Math.round(v * 100)} %`;
    p.style.setProperty('--c', PAINT[name]);
    p.style.setProperty('--v', v.toFixed(2));
    node.append(p);
  }
  if (!list.length) node.append(el('span', 'muted', 'Sin efectos'));
  return node;
}

export function chainsDialog(app, id = app.sel.track, tab = 'chains') {
  let before = chainOf(owner(app.project));
  let pick = null; // { name, chain } being tried
  let amount = 1;
  let side = 'now';
  let song = null; // the project as it was while a mix is tried
  let mix = null;
  const parts = { level: true, chain: true, groups: true, master: false };
  const d = dialog('Cadenas y mezclas', [], { className: 'wide chains', onClose: () => { drop(); } });

  function owner(p) { return groupById(p, id) ?? trackOf(p, id); }
  const put = (chain) => app.live((p) => applyChain(owner(p), chain));
  const now = () => (pick ? blend(before, pick.chain, amount) : before);
  /** Leave the song as it was before trying. */
  function drop() {
    if (pick) put(before);
    pick = null;
    untry();
  }
  const heard = () => put(side === 'now' ? now() : before);

  function choose(x) {
    if (pick?.id === x.id) { put(before); pick = null; } else { pick = x; side = 'now'; heard(); }
    draw();
  }
  function keep() {
    const chain = now();
    const { name } = pick;
    put(before);
    pick = null;
    app.commit(`Cadena «${name}»`, (p) => applyChain(owner(p), chain));
    before = chainOf(owner(app.project));
    app.status(`«${name}» está en «${owner(app.project).name}».`, 'good');
    draw();
  }
  const store = (key, list) => { app.ui[key] = list; app.saveUi(); };

  function saveChain() {
    const mine = normalizeChains(app.ui.chains);
    const input = d.node.querySelector('[data-key="chain-name"]');
    const name = input.value.trim() || `Cadena de ${owner(app.project).name}`;
    if (mine.length >= MAX_KEPT && !mine.some((c) => c.name === name)) return app.status(`Caben ${MAX_KEPT} cadenas. Borra alguna.`, 'warn');
    store('chains', [{ id: uid('n'), name, from: owner(app.project).name, chain: structuredClone(now()) }, ...mine.filter((c) => c.name !== name)]);
    app.status(`«${name}» guardada: la tienes en todas tus canciones.`, 'good');
    draw();
  }

  function card(x, mine) {
    const on = pick?.id === x.id;
    const b = button('', () => choose(x), { className: 'chain-card', pressed: on, key: `chain:${x.id}`, label: `${x.name}. ${x.text ?? `Guardada desde ${x.from}`}` });
    b.append(board(x.chain), el('strong', '', x.name), el('small', '', x.text ?? (x.from ? `Guardada desde «${x.from}»` : 'Tuya')));
    return mine ? el('div', 'chain-mine', b, iconButton('trash', `Borrar «${x.name}»`, () => { store('chains', normalizeChains(app.ui.chains).filter((c) => c.id !== x.id)); draw(); }, { key: `chain-del:${x.id}` })) : b;
  }

  function chainsPage() {
    const x = owner(app.project);
    const mine = normalizeChains(app.ui.chains);
    const all = chainsFor(x.kind);
    const good = all.filter((c) => c.fits.includes(x.kind));
    const rest = all.filter((c) => !good.includes(c));
    const range = document.createElement('input');
    Object.assign(range, { type: 'range', min: 0, max: 100, step: 1, value: String(amount * 100) });
    range.dataset.key = 'chain-amount';
    const out = el('output', '', `${Math.round(amount * 100)} %`);
    const face = el('div', 'chain-face', board(now(), true));
    range.addEventListener('input', () => { amount = Number(range.value) / 100; out.textContent = `${range.value} %`; side = 'now'; heard(); face.replaceChildren(board(now(), true)); });
    const name = document.createElement('input');
    Object.assign(name, { type: 'text', className: 'text', maxLength: 40, placeholder: `Cadena de ${x.name}` });
    name.dataset.key = 'chain-name';
    name.setAttribute('aria-label', 'Nombre para guardarla');
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveChain(); });
    const look = x.kind ? trackLook(x) : { icon: null };
    return [
      el('div', 'chain-top', el('div', 'chain-who', look.icon ? el('span', 'track-icon', trackArt(look.icon, 34)) : icon('faders', 26),
        select({ label: 'Pista', hideLabel: true, key: 'chain-track', options: [...app.project.tracks, ...groupsOf(app.project)].map((t) => [t.id, t.name]), value: id, onChange: (v) => { drop(); id = v; if (trackOf(app.project, v)) app.selectTrack(v); before = chainOf(owner(app.project)); draw(); } })), face),
      el('div', 'chain-try',
        button(app.playing ? 'Parar' : 'Oírlo', async () => { await app.run.play(); draw(); }, { className: 'btn', icon: app.playing ? 'stop' : 'play', key: 'chain-play' }),
        pick ? el('label', 'control chain-amount', el('span', 'row', `Cantidad de «${pick.name}»`, out), range) : el('p', 'hint', 'Pulsa una cadena para probarla. Nada cambia hasta que te la quedes.'),
        pick && segmented([['before', 'Antes'], ['now', 'Ahora']], side, (v) => { side = v; heard(); draw(); }, 'Comparar'),
        pick && button('Quedármela', keep, { className: 'btn accent', icon: 'check', key: 'chain-keep' })),
      el('div', 'chain-save', name, button('Guardar la de esta pista', saveChain, { className: 'btn small', icon: 'plus', key: 'chain-save' })),
      mine.length > 0 && el('h3', '', 'Tuyas'),
      mine.length > 0 && el('div', 'chain-grid', ...mine.map((c) => card(c, true))),
      good.length > 0 && el('h3', '', `Para ${x.name}`),
      good.length > 0 && el('div', 'chain-grid', ...good.map((c) => card(c))),
      el('h3', '', good.length ? 'Las demás' : 'Cadenas'),
      el('div', 'chain-grid', ...rest.map((c) => card(c))),
      el('p', 'hint', 'Una cadena lleva los efectos, el tono, el compresor, la reverb y el eco. El volumen y el sitio de la pista no se tocan. Los efectos VST tampoco.'),
    ];
  }

  // ---------- whole mixes ----------

  /** The transport hears the song with the mix on, without touching the song. */
  function untry() {
    if (!song) return;
    song = null;
    app.heard = null;
    if (app.audio) app.audio.graph.apply(app.project);
  }
  function tryMix() {
    if (app.stage.on) app.stop();
    song = cloneProject(app.project);
    applyMix(song, mix, matchMix(mix, song), parts);
    app.heard = () => song;
    app.ensureAudio().graph.apply(song);
  }
  function takeMix() {
    const chosen = mix;
    const n = matchMix(chosen, app.project).size;
    untry();
    app.commit(`Mezcla «${chosen.name}»`, (p) => applyMix(p, chosen, matchMix(chosen, p), parts));
    app.audio?.graph.apply(app.project);
    mix = null;
    before = chainOf(owner(app.project));
    app.status(`«${chosen.name}» puesta en ${n} ${n === 1 ? 'pista' : 'pistas'}. Ctrl + Z la quita.`, 'good');
    draw();
  }
  function saveMix() {
    const mine = normalizeMixes(app.ui.mixes);
    const name = d.node.querySelector('[data-key="mix-name"]').value.trim() || app.project.name.slice(0, 40);
    if (mine.length >= MAX_MIXES && !mine.some((m) => m.name === name)) return app.status(`Caben ${MAX_MIXES} mezclas. Borra alguna.`, 'warn');
    store('mixes', [mixOf(app.project, name), ...mine.filter((m) => m.name !== name)]);
    app.status(`Mezcla «${name}» guardada. Ábrela desde cualquier otra canción.`, 'good');
    draw();
  }

  function strips(m) {
    const node = el('div', 'mix-strips');
    node.setAttribute('aria-hidden', 'true');
    for (const t of m.tracks.slice(0, 18)) {
      const s = el('i');
      s.style.setProperty('--v', Math.min(1, t.mixer.volume / 1.2).toFixed(2));
      s.style.setProperty('--c', trackLook({ ...t, icon: null, color: null }).color);
      node.append(s);
    }
    return node;
  }

  function mixesPage() {
    const mine = normalizeMixes(app.ui.mixes);
    const name = document.createElement('input');
    Object.assign(name, { type: 'text', className: 'text', maxLength: 40, placeholder: app.project.name });
    name.dataset.key = 'mix-name';
    name.setAttribute('aria-label', 'Nombre de la mezcla');
    const pairs = mix && matchMix(mix, app.project);
    const alone = mix ? app.project.tracks.filter((t) => !pairs.has(t.id)) : [];
    const unused = mix ? mix.tracks.filter((s) => ![...pairs.values()].includes(s)) : [];
    const part = (key, label) => checkbox({ label, checked: parts[key], key: `mix-part:${key}`, onChange: (v) => { parts[key] = v; if (song) tryMix(); draw(); } });
    return [
      el('p', 'mix-lead', 'Guarda cómo está mezclada esta canción y llévalo a otra: volúmenes, sitio, tono, efectos y grupos. Las notas no viajan.'),
      el('div', 'chain-save', name, button('Guardar esta mezcla', saveMix, { className: 'btn small accent', icon: 'plus', key: 'mix-save' })),
      mine.length ? el('div', 'chain-grid', ...mine.map((m) => {
        const b = button('', () => { untry(); mix = mix?.id === m.id ? null : m; draw(); }, { className: 'chain-card', pressed: mix?.id === m.id, key: `mix:${m.id}`, label: `Mezcla «${m.name}», ${m.tracks.length} pistas` });
        b.append(strips(m), el('strong', '', m.name), el('small', '', `${m.tracks.length} pistas${m.groups.length ? ` · ${m.groups.length} grupos` : ''}`));
        return el('div', 'chain-mine', b, iconButton('trash', `Borrar «${m.name}»`, () => { if (mix?.id === m.id) { untry(); mix = null; } store('mixes', normalizeMixes(app.ui.mixes).filter((x) => x.id !== m.id)); draw(); }, { key: `mix-del:${m.id}` }));
      })) : el('p', 'hint', 'Todavía no has guardado ninguna.'),
      mix && el('div', 'mix-match',
        el('h3', '', `«${mix.name}» en esta canción`),
        el('ul', '', ...app.project.tracks.filter((t) => pairs.has(t.id)).map((t) => { const li = el('li', '', el('span', '', pairs.get(t.id).name), icon('right', 13), el('strong', '', t.name)); li.style.setProperty('--c', trackLook(t).color); return li; })),
        alone.length > 0 && el('p', 'hint', `Se quedan como están: ${alone.map((t) => t.name).join(', ')}.`),
        unused.length > 0 && el('p', 'hint', `No tienen pareja aquí: ${unused.map((s) => s.name).join(', ')}.`),
        el('div', 'row-wrap', part('level', 'Volumen y sitio'), part('chain', 'Tono y efectos'), part('groups', 'Grupos'), part('master', 'Máster')),
        el('div', 'row-wrap',
          button(app.playing ? 'Parar' : 'Reproducir', async () => { await app.run.play(); draw(); }, { className: 'btn', icon: app.playing ? 'stop' : 'play', key: 'mix-play' }),
          segmented([['mine', 'Tu mezcla'], ['tried', `«${mix.name}»`]], song ? 'tried' : 'mine', (v) => { if (v === 'tried') tryMix(); else untry(); draw(); }, 'Comparar mezclas'),
          button('Ponerla', takeMix, { className: 'btn accent', icon: 'check', key: 'mix-take', disabled: !pairs.size }))),
    ];
  }

  function draw() {
    if (!d.node.open) return;
    redraw(d.node.querySelector('.dialog-body'),
      el('div', 'chain-tabs', segmented([['chains', 'Efectos de una pista', 'route'], ['mixes', 'Mezclas enteras', 'faders']], tab, (v) => { drop(); mix = null; tab = v; draw(); }, 'Qué guardar o traer')),
      ...(tab === 'chains' ? chainsPage() : mixesPage()));
  }
  draw();
  return d;
}
