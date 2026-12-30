// The three drawers beside the drum stage: the chosen piece, the kits and the grooves.
import { AUDIO_ACCEPT } from '../../audio/decode.js';
import { applyKitStyle, applyOwnKit, captureKit, currentStyle, KIT_FAMILIES, KIT_STYLES, kitStyle, MAX_OWN_KITS, micField, MIC_NAMES, MICS_SPEC, movableMics, pieceOf, putKit, putSettings, sideField, SOURCE_NAMES, sourceOf, styleSettings, styleSource } from '../../drumkit.js';
import { HAS_FLOOR } from '../../audio/drum-life.js';
import { buildGroove, GROOVE_FAMILIES, grooveById, GROOVES, writeGroove } from '../../grooves.js';
import { libraryEntries, libraryEntry } from '../../library/bank.js';
import { cloneProject, DRUM_MODELS, DRUM_MORE_SPEC, DRUM_SPEC, drumTracks, STEPS_PER_BAR, trackOf } from '../../project.js';
import { KIT_NAMES } from '../../soundlab.js';
import { KINDS, trackLook } from '../../tracks.js';
import { uid } from '../../util.js';
import { button, checkbox, el, fmt, group, iconButton, knob, select, textField } from '../controls.js';
import { filePicker } from '../files.js';
import { trackArt } from '../icons.js';
import { fxKnob, mixerKnob, specKnob } from '../params.js';
import { asset } from '../../assets.js';

/** Sound of a drum in words: the recording, the user's own audio or the synthesized model. */
export function soundOf(p, t) {
  const d = t.drumParams;
  if (d.kit) { const kit = libraryEntry(d.kit); return `${kit?.name ?? 'Batería que no está'} · ${kit?.pieces?.[pieceOf(t)]?.name ?? pieceOf(t)}`; }
  if (d.sample) return p.pool.find((x) => x.id === d.sample)?.name ?? 'Sonido tuyo';
  return `${KIT_NAMES[d.model] ?? d.model} · ${KINDS[t.kind].name}`;
}

/** Loop the current pattern without touching the song: `change(copy)` may alter it first. Resolves to what will sound. */
export function rehearse(app, change, { music = false, bars = 2, loops = 2, onEnd } = {}) {
  const p = cloneProject(app.project);
  const id = p.currentPattern;
  p.patterns[id].bars = Math.min(bars, p.patterns[id].bars);
  const has = () => drumTracks(p).some((t) => p.patterns[id].drums[t.id]?.some(Boolean));
  if (!has()) writeGroove(p, id, 'rock-recto', { complexity: 0.45 });
  change?.(p, id);
  const length = p.patterns[id].bars * STEPS_PER_BAR;
  for (const t of p.tracks) {
    t.mixer.solo = false;
    if (t.type === 'drum' ? false : !music) t.mixer.mute = true;
    delete t.frozen;
  }
  p.curves = [];
  p.clips = p.tracks.filter((t) => t.type !== 'audio').map((t) => ({ id: uid('c'), track: t.id, start: 0, length, mute: false, pattern: id, offset: 0 }));
  return app.preview(p, onEnd, { range: { start: 0, end: length }, loops }).then((on) => (on ? { p, pattern: p.patterns[id], length, loops } : null));
}

// ---------- the chosen piece ----------

export function piecePanel(ctx, t, face) {
  const { app } = ctx;
  if (!t) return [el('p', 'hint', 'Elige una pieza de la batería o añade una con «+».')];
  const where = (p) => trackOf(p, t.id).drumParams;
  const edit = (label, fn) => { app.commit(label, (p) => fn(trackOf(p, t.id), p)); face.strike(trackOf(app.project, t.id), 0.85); };
  const D = (key, label, format) => specKnob(app, DRUM_SPEC, key, label, where, format, { key: `kit:${t.id}:${key}` });
  const X = (key, label, title) => specKnob(app, DRUM_MORE_SPEC, key, label, where, fmt.pct, { key: `kit:${t.id}:${key}`, title });
  const M = (key, label, format) => mixerKnob(app, t.id, key, label, format, { scope: 'kit' });
  const d = t.drumParams;
  const recorded = libraryEntries().filter((x) => x.kind === 'drum');
  const options = [
    ...(d.sample && !d.kit ? [[`own:${d.sample}`, soundOf(app.project, t)]] : []),
    ...recorded.map((k) => ({ group: `Grabada: ${k.name}`, options: Object.entries(k.pieces).map(([id, x]) => [`rec:${k.id}:${id}`, x.name]) })),
    { group: 'Sintetizada', options: DRUM_MODELS.map((m) => [`syn:${m}`, KIT_NAMES[m]]) },
  ];
  const value = d.kit ? `rec:${d.kit}:${pieceOf(t)}` : d.sample ? `own:${d.sample}` : `syn:${d.model}`;
  const flat = options.flatMap((o) => (Array.isArray(o) ? [o] : o.options)).map(([v]) => v);
  const use = (v) => {
    const [from, id, piece] = v.split(':');
    if (from === 'own') return;
    edit('Cambiar la pieza', (x) => {
      const y = x.drumParams;
      delete y.kit;
      delete y.piece;
      y.sample = null;
      if (from === 'syn') { y.model = id; return; }
      putKit(y, x.kind, id, piece);
    });
    app.loadBuffers();
  };
  const step = (by) => use(flat[(flat.indexOf(value) + by + flat.length) % flat.length]);
  const mics = movableMics(t);
  const flag = (key, text, on, name) => button(text, () => app.commit(name, (p) => { const m = trackOf(p, t.id).mixer; m[key] = !m[key]; }), { className: `btn small flag-${key}`, pressed: on, key: `kit-${key}`, title: name });
  const look = trackLook(t);
  return [
    el('header', 'piece-head',
      trackArt(look.icon, 38),
      el('div', '', el('h3', '', t.name), el('p', 'source', el('span', `badge ${sourceOf(t)}`, SOURCE_NAMES[sourceOf(t)]), soundOf(app.project, t))),
      flag('mute', 'Silenciar', t.mixer.mute, `Silenciar ${t.name}`), flag('solo', 'Solo', t.mixer.solo, `Escuchar solo ${t.name}`)),
    el('div', 'piece-sound',
      iconButton('left', 'Sonido anterior', () => step(-1), { key: 'kit-prev' }),
      select({ label: 'Grabación o modelo', hideLabel: true, options, value, onChange: use, key: 'kit-sound', className: 'grow' }),
      iconButton('right', 'Sonido siguiente', () => step(1), { key: 'kit-next' }),
      button('Probar', () => face.strike(t, 0.9), { className: 'btn small accent', icon: 'play', key: 'kit-try' })),
    group('Golpe', [D('tune', 'Afinación', fmt.semi), D('decay', 'Duración', fmt.times), D('tone', 'Brillo', fmt.pct), D('drive', 'Saturación', fmt.pct)], 'on-head'),
    group('En la mezcla', [M('volume', 'Volumen', fmt.gain), M('pan', 'Paneo', fmt.pan), M('reverb', 'Reverb', fmt.pct),
      t.fx.compMode === 'full' ? el('p', 'hint', 'Compresor completo: se ajusta en el mezclador.') : fxKnob(app, t.id, 'comp', 'Compresión', fmt.pct, { scope: 'kit' })], 'on-metal'),
    mics.length > 0 && group('Micrófonos: cuánto oyen y hacia qué lado miran', mics.map((m) => micPair(m)), 'on-mesh'),
    group('Capas propias', [X('ataque', 'Ataque', 'Un chasquido de la app encima del golpe: el mazo en el bombo, la baqueta en la caja.'), HAS_FLOOR.has(t.kind) && X('fondo', 'Fondo', 'Peso por debajo del golpe, afinado con la pieza.')].filter(Boolean)),
    mics.length > 0 && group('La sala y los vecinos', [X('aplaste', 'Sala aplastada', 'La sala entera pasa por un compresor fuerte y suena detrás del golpe.'), X('corte', 'Cierre de la sala', 'Cierra la sala de golpe, como en las cajas de los ochenta.'), X('sangrado', 'Sangrado', 'Los micros de las otras piezas también oyen este golpe, y los bordones de la caja tiemblan.')]),
    group('Toque humano', [D('humanTime', 'Tiempo', fmt.ms), D('humanVel', 'Fuerza', fmt.pct), X('vivo', 'Golpes vivos', 'Nunca se repite la misma toma seguida, y en los redobles se oyen las dos manos.')]),
    el('div', 'row-wrap', filePicker('Usar un sonido mío', (files) => own(files), { accept: AUDIO_ACCEPT, key: 'kit-own' }),
      d.sample && button('Quitar el sonido mío', () => edit('Quitar sonido propio', (x) => { x.drumParams.sample = null; }), { className: 'btn small', key: 'kit-own-off' })),
  ];

  /** One microphone: a big knob for how much it hears and a small one for the side it looks at. */
  function micPair(m) {
    const k = micField(t, m);
    const name = MIC_NAMES[k];
    const side = specKnob(app, MICS_SPEC, sideField(m), `${name}: hacia qué lado mira`, where, fmt.pan, { key: `kit:${t.id}:side:${m}`, after: face.dirtyMics });
    side.classList.add('mic-side');
    return el('div', 'mic-pair', specKnob(app, MICS_SPEC, k, name, where, fmt.pct, { key: `kit:${t.id}:mic:${m}`, after: face.dirtyMics }), side);
  }

  async function own(files) {
    const [take] = await app.panels.dock.record.store(files.slice(0, 1));
    if (!take) return;
    app.commit('Cargar un sonido propio', (p) => {
      p.pool.push({ id: take.id, name: take.name, seconds: take.seconds });
      const x = trackOf(p, t.id).drumParams;
      x.sample = take.id;
      delete x.kit; // a recorded kit would sound instead of the user's audio
      delete x.piece;
    });
    app.status(`«${take.name}» suena ahora en ${t.name}.`, 'good');
    face.strike(trackOf(app.project, t.id), 0.9);
  }
}

// ---------- kits ----------

/** Where each style looks at its photograph, so that two cards with the same one never look alike. */
const CROP = ['50% 62%', '22% 40%', '78% 70%', '50% 30%', '30% 75%'];

export function kitsPanel(ctx, face) {
  const { app } = ctx;
  const now = currentStyle(app.project);
  const own = app.ui.myKits ?? [];
  const seen = {};
  const hear = (key, change) => face.rehearse(key, change);
  const card = (s) => {
    const n = (seen[s.art] = (seen[s.art] ?? -1) + 1);
    const on = now?.id === s.id;
    const main = button('', () => {
      app.commit(`Batería: ${s.name}`, (p) => applyKitStyle(p, s.id));
      app.loadBuffers();
      app.status(`Batería «${s.name}» puesta en ${drumTracks(app.project).length} pistas. Tus ritmos, volúmenes y paneos siguen igual.`, 'good');
      if (!app.playing) hear(`kit:${s.id}`, null);
    }, { className: 'kit-card', pressed: on, key: `style:${s.id}`, label: `${s.name}. ${SOURCE_NAMES[styleSource(s)]}. ${s.desc}` });
    const shot = el('span', 'shot');
    shot.style.backgroundImage = `url("${asset(`art/plugins/${s.art}.webp`)}")`;
    shot.style.backgroundPosition = CROP[n % CROP.length];
    main.style.setProperty('--k', s.color);
    main.append(shot, el('b', '', s.name), el('span', `badge ${styleSource(s)}`, SOURCE_NAMES[styleSource(s)]), el('small', '', s.desc), ...(on && !now.exact ? [el('em', '', 'Retocada por ti')] : []));
    return el('div', 'kit-cell', main, listenButton(face, `kit:${s.id}`, s.name, (p) => applyKitStyle(p, s.id)));
  };
  const mine = own.map((k) => el('div', 'own-kit',
    button(k.name, () => { let n = 0; app.commit(`Batería: ${k.name}`, (p) => { n = applyOwnKit(p, k); }); app.loadBuffers(); app.status(n ? `«${k.name}» puesta en ${n} pistas.` : `«${k.name}» no comparte ninguna pieza con esta canción.`, n ? 'good' : 'warn'); if (n && !app.playing) hear(`own:${k.id}`, null); }, { className: 'btn small grow', icon: 'heart', key: `mykit:${k.id}` }),
    listenButton(face, `own:${k.id}`, k.name, (p) => applyOwnKit(p, k)),
    iconButton('trash', `Quitar «${k.name}» de tus baterías`, () => {
      const at = app.ui.myKits.indexOf(k);
      app.setUi({ myKits: app.ui.myKits.filter((x) => x !== k) });
      face.removed = { kit: k, at };
      ctx.redraw();
    }, { key: `mykit-off:${k.id}` })));
  const back = face.removed && el('p', 'own-undo', `«${face.removed.kit.name}» ya no está en tus baterías.`, button('Recuperar', () => { const { kit, at } = face.removed; face.removed = null; app.setUi({ myKits: (app.ui.myKits ?? []).toSpliced(at, 0, kit) }); ctx.redraw(); }, { className: 'btn small', key: 'mykit-back' }));
  back?.setAttribute('role', 'status');
  const name = textField({ label: 'Nombre de tu batería', hideLabel: true, value: '', maxLength: 40, placeholder: now ? `${kitStyle(now.id).name}, a mi manera` : 'Mi batería', className: 'grow', key: 'mykit-name', onChange: () => {} });
  const save = () => {
    if (own.length >= MAX_OWN_KITS) return app.status(`Ya guardas ${MAX_OWN_KITS} baterías: quita alguna antes.`, 'warn');
    const field = name.querySelector('input');
    const kit = captureKit(app.project, field.value || field.placeholder);
    app.setUi({ myKits: [...own, kit] });
    app.status(`«${kit.name}» guardada. La tienes en todas tus canciones.`, 'good');
    ctx.redraw();
  };
  const shelf = KIT_FAMILIES[face.shelf.kits] ? face.shelf.kits : 'Todas';
  const shown = shelf === 'Todas' ? KIT_STYLES : KIT_FAMILIES[shelf].map(kitStyle);
  return [
    el('div', 'chips', ...['Todas', ...Object.keys(KIT_FAMILIES)].map((f) => button(f, () => { face.shelf.kits = f; app.saveUi(); ctx.redraw(); }, { className: 'art-chip', pressed: shelf === f, key: `kitfam:${f}` }))),
    el('div', 'kit-grid', ...shown.map(card)),
    el('p', 'hint', 'Cada batería cambia la grabación de cada pieza, su afinación, duración, micrófonos, sala y compresión. Se deshace de una vez. «Grabada» son golpes reales, palmadas y chasquidos incluidos. Lo que se grabó sin micro de sala lleva una «Sala simulada», calculada por la app.'),
    group('Tus baterías', [el('div', 'own-save', name, button('Guardar la de ahora', save, { className: 'btn small', icon: 'heart', key: 'mykit-save' })), ...mine, back, !own.length && !back && el('p', 'hint', 'Ajusta las piezas a tu gusto, ponle nombre y la tendrás en todas tus canciones.')].filter(Boolean), 'own-kits'),
  ];
}

/** Round button that plays something and stops it when pressed again. */
export function listenButton(face, key, name, change, options) {
  const on = face.hearing === key;
  return iconButton(on ? 'stop' : 'play', on ? 'Parar' : `Escuchar «${name}» sin cambiar nada`, () => face.rehearse(key, change, options), { className: 'btn icon-btn listen', key: `hear:${key}`, pressed: on });
}

// ---------- grooves ----------

const ROWS = ['crash', 'ride', 'openhat', 'hat', 'cowbell', 'perc', 'clap', 'rim', 'snare', 'tom', 'kick'];

/** The groove as a small score: a row per drum, a mark per hit, taller when it is stronger. */
function score(built, bars = 2) {
  const rows = ROWS.filter((k) => built.lanes[k]);
  const total = bars * STEPS_PER_BAR;
  const [cw, rh] = [100 / total, 11];
  const marks = [];
  for (let b = 0; b <= bars * 4; b++) marks.push(`<path d="M${b * cw * 4} 0V${rows.length * rh}" class="${b % 4 ? 'beat' : 'bar'}"/>`);
  rows.forEach((k, r) => {
    for (const h of built.lanes[k]) {
      if (h.step >= total) continue;
      const tall = 2 + h.v * 7;
      const w = Math.max(0.5, (cw * 0.72) / h.roll);
      for (let i = 0; i < h.roll; i++) marks.push(`<rect x="${((h.step + h.shift + i / h.roll) * cw).toFixed(2)}" y="${(r * rh + (rh - tall) / 2).toFixed(1)}" width="${w.toFixed(2)}" height="${tall.toFixed(1)}" rx=".4" fill="${KINDS[k].color}" opacity="${(0.4 + h.v * 0.6).toFixed(2)}"/>`);
    }
  });
  const box = el('div', 'score');
  const names = el('div', 'score-names', ...rows.map((k) => el('span', '', KINDS[k].name)));
  const pic = el('div', 'score-pic');
  pic.innerHTML = `<svg viewBox="0 0 100 ${rows.length * rh}" preserveAspectRatio="none" role="img" aria-label="Ritmo de ${rows.length} piezas en ${bars} compases">${marks.join('')}</svg>`;
  box.style.setProperty('--rows', rows.length);
  box.append(names, pic);
  return box;
}

export function groovesPanel(ctx, face) {
  const { app } = ctx;
  const o = face.groove;
  const x = grooveById(o.id) ?? GROOVES[0];
  const id = app.project.currentPattern;
  const pattern = app.project.patterns[id];
  const options = { intensity: o.intensity, complexity: o.complexity, ghosts: o.ghosts, fill: o.fill };
  const picture = el('div', 'score-box');
  const draw = () => picture.replaceChildren(score(buildGroove(x.id, { ...options, intensity: o.intensity, complexity: o.complexity, bars: 2, songSwing: app.project.swing })));
  draw();
  const set = (patch) => { Object.assign(o, patch); app.saveUi(); ctx.redraw(); };
  const K = (key, label, title) => knob({ label, min: 0, max: 1, value: o[key], def: key === 'intensity' ? 0.7 : 0.5, format: fmt.pct, key: `groove:${key}`, title, onInput: (v) => { o[key] = v; draw(); app.saveUi(); } });
  const change = (p, at) => writeGroove(p, at, x.id, { ghosts: o.ghosts, fill: o.fill, intensity: o.intensity, complexity: o.complexity, mode: o.keep ? 'keep' : 'replace' });
  const write = () => {
    let r;
    app.commit(`Ritmo: ${x.name}`, (p) => { r = change(p, id); });
    app.loadBuffers();
    app.status(`«${x.name}» escrito en el patrón ${id}${r.added.length ? `, con pistas nuevas: ${r.added.join(', ')}` : ''}.${r.missing.length ? ` No cabían más pistas para: ${r.missing.join(', ')}.` : ''} Cada golpe se puede editar.`, r.missing.length ? 'warn' : 'good');
  };
  const fits = (y) => app.project.bpm >= y.bpm[0] && app.project.bpm <= y.bpm[1];
  const list = GROOVES.filter((y) => o.family === 'Todos' || (o.family === 'A mi tempo' ? fits(y) : y.family === o.family)).map((y) => {
    const b = button(y.name, () => { set({ id: y.id }); face.rehearse('groove', (p, at) => writeGroove(p, at, y.id, { ghosts: o.ghosts, fill: o.fill, intensity: o.intensity, complexity: o.complexity, mode: o.keep ? 'keep' : 'replace' }), { music: o.music, again: true }); }, { className: 'groove-item', pressed: y.id === x.id, key: `groove:${y.id}`, title: `${y.desc} Se siente bien entre ${y.bpm[0]} y ${y.bpm[1]} pulsos por minuto.` });
    b.append(el('small', '', `${y.bpm[0]}–${y.bpm[1]} ppm`));
    return b;
  });
  const box = el('div', 'groove-list', ...list);
  box.dataset.scroll = 'grooves';
  const { bpm } = app.project;
  const far = bpm < x.bpm[0] - 12 || bpm > x.bpm[1] + 12;
  return [
    el('div', 'chips', ...['Todos', 'A mi tempo', ...GROOVE_FAMILIES].map((f) => button(f, () => set({ family: f }), { className: 'art-chip', pressed: o.family === f, key: `fam:${f}` }))),
    box,
    el('section', 'groove-now',
      el('h3', '', x.name), el('p', '', x.desc), picture,
      far && el('p', 'hint', `Tu canción va a ${Math.round(bpm)} pulsos por minuto y este ritmo se siente natural entre ${x.bpm[0]} y ${x.bpm[1]}.`),
      el('div', 'groove-set',
        K('intensity', 'Intensidad', 'Con cuánta fuerza se toca. Las baterías grabadas cambian de toma, no solo de volumen.'), K('complexity', 'Complejidad', 'Por debajo del 25 % quedan los golpes principales; por encima del 40 % y del 75 % entran más.'),
        el('div', 'checks',
          checkbox({ label: 'Notas fantasma', checked: o.ghosts, onChange: (v) => set({ ghosts: v }), key: 'groove-ghosts', title: x.ghosts ? 'Golpes muy suaves de caja entre los fuertes.' : 'Este ritmo no las lleva.' }),
          checkbox({ label: 'Redoble al final', checked: o.fill, onChange: (v) => set({ fill: v }), key: 'groove-fill' }),
          checkbox({ label: 'Dejar las piezas que no usa', checked: o.keep, onChange: (v) => set({ keep: v }), key: 'groove-keep' }),
          checkbox({ label: 'Escuchar con la música', checked: o.music, onChange: (v) => set({ music: v }), key: 'groove-music' }))),
      el('div', 'row-wrap',
        button(face.hearing === 'groove' ? 'Parar' : 'Escuchar', () => face.rehearse('groove', change, { music: o.music }), { icon: face.hearing === 'groove' ? 'stop' : 'play', key: 'groove-hear' }),
        button(`Poner en el patrón ${pattern.label || id}`, write, { className: 'btn accent', icon: 'plus', key: 'groove-write' }))),
  ];
}

/** Settings for a new piece, so that it matches the style the song wears. */
export function dressNew(p, t) {
  const now = currentStyle({ ...p, tracks: p.tracks.filter((x) => x !== t) });
  if (!now) return;
  const s = styleSettings(kitStyle(now.id), t.kind);
  if (pieceOf(t) !== t.kind && s.drum.kit === t.drumParams.kit) s.drum.piece = pieceOf(t);
  putSettings(t, s);
}
