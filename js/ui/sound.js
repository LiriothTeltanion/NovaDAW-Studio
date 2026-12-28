import { AUDIO_ACCEPT } from '../audio/decode.js';
import { mixEditor } from './mix-editor.js';
// Sound panel: the instrument rack, the sounds of each instrument, its controls and the insert effects.
import { asset } from '../assets.js';
import { playersOf } from '../audio/phrasing.js';
import { ENGINE_ENUMS, ENGINE_SPEC, SYNTHS, synthOfEngine } from '../engines.js';
import { libraryEntries, libraryEntry } from '../library/bank.js';
import { FAMILIES } from '../library/presets.js';
import { micField, MICS_SPEC, movableMics, putKit, roomRecorded } from '../drumkit.js';
import { turnMacro } from '../macros.js';
import { DRUM_MODELS, DRUM_SPEC, FILTER_TYPES, LFO_TARGETS, LFO_WAVES, SYNTH_SPEC, trackOf, VOICE_SPEC, VOWELS, WAVES } from '../project.js';
import { applySound, balance, ENUM_NAMES, invent, KIT_NAMES, MACROS, macroValue, ownPreset, ownSound, ownSounds, saveOwn, soundName, soundOptions, soundsOf, USES } from '../soundlab.js';
import { dress } from '../evolve.js';
import { presetOf } from '../genres.js';
import { CAT_OF_KIND, CATS } from '../sounds.js';
import { trackLook } from '../tracks.js';
import { midiToName } from '../util.js';
import { button, closeMenu, el, fmt, group, iconButton, knob, menu, redraw, segmented, select, textField } from './controls.js';
import { craftPage, pagesOf } from './craft-panel.js';
import { filePicker } from './files.js';
import { trackArt } from './icons.js';
import { looseName, pluginButton, pluginEffects, pluginHead, pluginList } from './vst.js';
import { horizontePanel } from './horizonte.js';
import { details, operadorPanel } from './operador.js';
import { filterOptions, FILTER_NAMES, fxKnob, specKnob } from './params.js';
import { syxDialog } from './syx-import.js';

const WAVE_NAMES = { sine: 'Seno', triangle: 'Triángulo', sawtooth: 'Sierra', square: 'Cuadrada' };
const LFO_NAMES = { cutoff: 'Filtro', pitch: 'Afinación (vibrato)', amp: 'Volumen (trémolo)', pan: 'Paneo' };
const signedPct = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)} %`;
/** Labels and units of the controls that only one engine has. */
const ENGINE_LABELS = {
  voices: ['Voces apiladas', fmt.int, { round: true }], spread: ['Apertura', fmt.pct], morph: ['Forma', fmt.pct], morphEnv: ['Viaje de la forma', signedPct], morphTime: ['Tiempo del viaje', fmt.sec, { log: true }],
  punch: ['Golpe', fmt.pct], punchTime: ['Caída del golpe', fmt.sec, { log: true }], glide: ['Deslizamiento', fmt.ms], grit: ['Armónicos', fmt.pct],
  ratio: ['Proporción', fmt.times], index: ['Modulación', fmt.pct], indexDecay: ['Caída del brillo', fmt.sec, { log: true }], indexHold: ['Brillo que queda', fmt.pct], ratio2: ['Proporción 2', fmt.times], mix2: ['Golpe metálico', fmt.pct],
  double: ['Segundo músico', fmt.pct], seccion: ['Músicos de la sección', (v) => String(1 + playersOf(v))], fraseo: ['Fraseo', fmt.pct], legato: ['Ligado entre notas', fmt.pct], start: ['Ataque recortado', fmt.sec], body: ['Cuerpo', fmt.db], air: ['Aire', fmt.db], drift: ['Afinación viva', fmt.cents],
  hardness: ['Dureza de la maza', fmt.pct], ring: ['Resonancia', fmt.times, { log: true }], tremRate: ['Giro', fmt.rate], blur: ['Bruma', fmt.pct], color: ['Luz', fmt.pct],
};
/** Synths with an editor of their own instead of a plain list of knobs. */
const EDITORS = { operador: operadorPanel, horizonte: horizontePanel };
const ENUM_LABELS = { table: 'Tabla de onda', material: 'Material', cloud: 'Nube' };
const ART = { neon: 'synth', clasico: 'synth', muestra: 'wave', garganta: 'voice' };
const KIT_ART = { analog: 'drummachine', acoustic: 'snare', metal: 'flame', trap: 'sub', retro80: 'cassette', rock: 'kick', urbano: 'conga', lofi: 'vinyl', club: 'openhat' };
const PIANO = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si', 'Do'];
const VOICES = {
  femenina: ['Aguda', { formant: 1.17, octave: 0, vibDepth: 30, breath: 0.2, brightness: 0.55 }],
  masculina: ['Grave', { formant: 0.88, octave: -1, vibDepth: 25, breath: 0.12, brightness: 0.45 }],
  intima: ['Íntima', { breath: 0.55, consonants: 0.4, vibDepth: 18, attack: 0.07, brightness: 0.35 }],
  robot: ['Robótica', { vibDepth: 0, drift: 0, glide: 15, brightness: 0.85, breath: 0.05 }],
  lirica: ['Lírica', { vibDepth: 70, vibRate: 5.8, vibDelay: 0.15, glide: 90, brightness: 0.7 }],
};

/** Picture of an instrument, or a tile in its colour when it has none. */
function instrumentArt(id, className, picture = null) {
  const { color } = SYNTHS[id];
  const art = picture ?? SYNTHS[id].art;
  const box = el('span', `inst-art ${className}`);
  box.style.setProperty('--c', color);
  if (art) {
    const img = document.createElement('img');
    Object.assign(img, { src: asset(`art/synths/${art}.webp`), alt: '', draggable: false, decoding: 'async' });
    img.addEventListener('error', () => img.replaceWith(trackArt(ART[id] ?? 'synth', 30)), { once: true });
    box.append(img);
  } else box.append(trackArt(ART[id] ?? 'synth', 30));
  return box;
}

/** Photo of a recorded kit. */
const KIT_PHOTO = { palmadas: 'palmadas', 'percusion-latina': 'latina', 'bateria-marcha': 'marcha', 'bateria-oxido': 'oxido', 'bateria-salvaje': 'salvaje' };
function kitPhoto(id) {
  const img = document.createElement('img');
  Object.assign(img, { src: asset(`art/synths/${KIT_PHOTO[id] ?? 'estudio2'}.webp`), alt: '', draggable: false, decoding: 'async' });
  img.addEventListener('error', () => img.remove(), { once: true });
  return img;
}

const MIC_NAMES = { cerca: 'Cercano', aire: 'Aéreo', sala: 'Sala', simulada: 'Sala simulada' };
const MIC_KEYS = Object.keys(MICS_SPEC);
/** Give a drum track the kit of another one, with the piece that suits it. */
function useKit(track, from) {
  const d = track.drumParams;
  delete d.kit;
  delete d.piece;
  if (!from.kit) return (d.model = from.model);
  const { pieces } = libraryEntry(from.kit);
  const piece = pieces[track.kind] ? track.kind : Object.keys(pieces).find((id) => pieces[id].kind === track.kind);
  if (!piece) return null;
  for (const k of MIC_KEYS) { if (from[k] === undefined) delete d[k]; else d[k] = from[k]; }
  d.simulada = roomRecorded(from.kit, from.piece) ? from.sala : from.simulada ?? 0;
  putKit(d, track.kind, from.kit, piece);
  return d;
}

export function soundPanel(app) {
  const synthOf = (id) => (p) => trackOf(p, id).synth;
  const choose = (t, key, label, values, names, where = synthOf(t.id)) => select({ label, key: `snd:${key}`, options: values.map((v) => [v, names[v] ?? v]), value: where(app.project)[key], onChange: (v) => app.commit(label, (p) => { where(p)[key] = v; }) });
  /** What the rack shows for each track, the family to invent and the names of sounds not saved yet. */
  const view = { track: null, instrument: null, cat: null, removed: null, busy: false };
  const invented = new Map();

  const pitchOf = (t) => (t.kind === 'bass' || SYNTHS[synthOfEngine(t.synth?.engine)].name === 'Grave' ? 40 : 64);
  const hear = (id, seconds = 0.7) => { const t = trackOf(app.project, id); if (t) app.audition(id, pitchOf(t), 0.85, seconds); };

  async function ownSample(files, t) {
    const [take] = await app.panels.dock.record.store(files.slice(0, 1));
    if (!take) return;
    app.commit('Cargar un sonido propio', (p) => {
      p.pool.push({ id: take.id, name: take.name, seconds: take.seconds });
      const x = trackOf(p, t.id);
      if (x.type === 'drum') x.drumParams.sample = take.id;
      else Object.assign(x.synth, { engine: 'sampler', sample: take.id, root: 60 }), (x.preset = null);
    });
    app.status(t.type === 'drum' ? `«${take.name}» suena ahora en ${t.name}.` : `«${take.name}» es ahora un instrumento. Si suena desafinado, cambia su nota original.`, 'good');
    app.audition(t.id, 60, 0.9, 0.8);
  }

  function load(t, preset) {
    app.commit('Cambiar sonido', (p) => applySound(trackOf(p, t.id), preset, app.ui));
    invented.delete(t.id);
    view.instrument = null;
    hear(t.id);
  }

  // ---------- instrument rack ----------

  function chooseInstrument(t, id) {
    const { first, engine } = SYNTHS[id];
    if (engine === 'vocal') {
      const guide = app.project.tracks.find((x) => x.synth?.engine === 'vocal');
      if (guide) app.selectTrack(guide.id);
      return app.status(guide ? 'Garganta canta en la pista de voz guía: aquí la tienes.' : 'Garganta canta la letra en una pista «Voz guía». Añádela desde el arreglo.');
    }
    view.instrument = id;
    if (!first) return app.refresh(); // «Tu sonido» needs an audio file: the list offers them
    load(t, first);
  }

  function rack(t, current) {
    const tiles = Object.entries(SYNTHS).map(([id, s]) => {
      const b = button('', () => chooseInstrument(t, id), { className: 'inst', pressed: id === current, key: `inst:${id}`, label: `${s.name}. ${s.desc}`, title: s.desc });
      b.style.setProperty('--c', s.color);
      b.append(instrumentArt(id, 'thumb'), el('span', 'inst-name', s.name));
      return b;
    });
    const box = el('div', 'rack', ...tiles, pluginButton(app, current === 'vst', () => { view.instrument = 'vst'; app.refresh(); }));
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Instrumentos');
    box.dataset.scroll = 'rack';
    return box;
  }

  function ownMenu(anchor, sound) {
    const field = textField({ label: 'Nombre del sonido', value: sound.name, maxLength: 40, onChange: (v) => {
      closeMenu();
      if (v.trim()) sound.name = v.trim();
      app.saveUi();
      app.refresh();
    } });
    menu(anchor, [field, { text: 'Borrar de mis sonidos', icon: 'trash', danger: true, run: () => {
      view.removed = { sound, at: ownSounds(app.ui).indexOf(sound) };
      app.ui.mySounds = ownSounds(app.ui).filter((x) => x !== sound);
      app.saveUi();
      app.refresh();
    } }], { className: 'menu-form' });
  }

  function restore() {
    const { sound, at } = view.removed;
    app.ui.mySounds = ownSounds(app.ui).toSpliced(at, 0, sound);
    view.removed = null;
    app.saveUi();
    app.refresh();
    app.status(`«${sound.name}» vuelve a estar en tus sonidos.`, 'good');
  }

  function soundList(t, current) {
    const item = (preset, name) => button(name, () => load(t, preset), { className: 'sound-item', pressed: t.preset === preset, key: `sound:${preset}` });
    const own = ownSounds(app.ui);
    const parts = [];
    if (current === 'vst') return pluginList(app, t);
    const rows = own.map((x) => el('div', 'own-row', item(ownPreset(x), x.name), iconButton('dots', `Cambiar nombre o borrar «${x.name}»`, (e) => ownMenu(e.currentTarget, x), { className: 'btn icon-btn', key: `own:${x.id}` })));
    // A whole bank of own sounds folds away, so that the ones of the instrument stay at hand.
    if (own.length > 8) {
      const many = details('own', `Mis sonidos (${own.length})`, ...rows);
      many.className = 'own-many';
      parts.push(many);
    } else if (own.length || view.removed) parts.push(el('h3', '', 'Mis sonidos'), ...rows);
    if (view.removed) {
      const note = el('p', 'own-undo', `«${view.removed.sound.name}» borrado.`, button('Deshacer', restore, { className: 'btn small', key: 'own-undo' }));
      note.setAttribute('role', 'status');
      parts.push(note);
    }
    if (SYNTHS[current].engine === 'sampler') {
      const { pool } = app.project;
      parts.push(el('h3', '', 'Audio de esta canción'), ...pool.map((x) => button(x.name, () => {
        app.commit('Usar un audio como instrumento', (p) => { const y = trackOf(p, t.id); Object.assign(y.synth, { engine: 'sampler', sample: x.id, root: y.synth.root ?? 60 }); y.preset = null; });
        invented.delete(t.id);
        app.loadBuffers();
        hear(t.id);
      }, { className: 'sound-item', pressed: t.synth.engine === 'sampler' && t.synth.sample === x.id, key: `sound:${x.id}` })), !pool.length && el('p', 'hint', 'Trae un golpe, una nota o un ruido y tócalo con el teclado.'), filePicker('Traer un audio', (files) => ownSample(files, t), { accept: 'audio/*', key: 'snd-bring' }));
    } else for (const [name, list] of soundsOf(current)) parts.push(el('h3', '', name), ...list.map(([id, p]) => item(id, p.name)));
    if (current === 'operador') parts.push(el('h3', '', 'Bancos clásicos'), filePicker('Traer un banco .syx', ([file]) => syxDialog(app, file, (x) => load(t, ownPreset(x))), { accept: '.syx', key: 'snd-syx' }));
    const box = el('div', 'sound-list', ...parts.filter(Boolean));
    box.dataset.scroll = `sounds:${current}`;
    return box;
  }

  /** `here` keeps the instrument whose window asks for it, with the new engine and its effects. */
  async function inventNow(t, here = false) {
    if (view.busy) return;
    view.busy = true;
    const engine = here ? t.synth.engine ?? 'subtractive' : null;
    const kind = here ? presetOf(t.preset)?.cat ?? CAT_OF_KIND[t.kind] : null;
    const made = invent(kind ?? view.cat ?? 'lead', Math.random, engine);
    const { name, cat } = made;
    const synth = here ? dress(made.synth, cat) : made.synth;
    const amp = engine === 'guitar' ? +(0.05 + Math.random() * 0.85).toFixed(2) : 0;
    app.status('Inventando un sonido…');
    try {
      synth.level = await balance(synth, cat);
      if (!trackOf(app.project, t.id)) return;
      app.commit('Inventar un sonido', (p) => { const x = trackOf(p, t.id); x.synth = { ...synth, octave: x.synth.octave ?? 0 }; x.fx.amp = amp; x.preset = null; });
      invented.set(t.id, { name, cat });
      view.instrument = null;
      hear(t.id, 0.9);
      app.status(`Nuevo: «${name}», con el sintetizador ${SYNTHS[synthOfEngine(synth.engine)].name}. Si te gusta, guárdalo como tuyo.`, 'good');
    } catch (err) {
      app.status(`No salió ningún sonido: ${err.message}. Prueba otra vez.`, 'bad');
    } finally {
      view.busy = false;
    }
  }

  const inventor = (t) => el('div', 'inventor',
    button('Inventar un sonido', () => inventNow(t), { className: 'btn small accent', icon: 'dice', key: 'snd-invent' }),
    select({ label: 'Familia del sonido inventado', hideLabel: true, className: 'inventor-cat', key: 'snd-cat', options: Object.entries(CATS), value: view.cat, onChange: (v) => { view.cat = v; } }));

  // ---------- recorded instruments ----------

  /** Ways of playing the instrument: bow, pizzicato, mute… One note can have its own in the piano roll. */
  function articulations(t) {
    const arts = libraryEntry(t.synth.lib)?.arts ?? [];
    if (arts.length < 2) return null;
    const row = el('div', 'arts', ...arts.map((a) => button(a.name, () => {
      app.commit(`Tocar: ${a.name.toLowerCase()}`, (p) => { trackOf(p, t.id).synth.art = a.id; });
      hear(t.id, a.short ? 0.3 : 0.9);
    }, { className: 'art-chip', pressed: (t.synth.art ?? arts[0].id) === a.id, key: `art:${a.id}` })));
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Forma de tocar');
    return row;
  }

  // ---------- instrument head: art, macros and a small keyboard ----------

  function keyboard(t) {
    const base = pitchOf(t) < 60 ? 36 : 60;
    const strip = el('div', 'mini-keys');
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', 'Teclado para probar el sonido');
    PIANO.forEach((name, i) => {
      const pitch = base + i;
      const key = el('button', `mini-key${name.includes('#') ? ' black' : ''}`);
      key.type = 'button';
      key.dataset.key = `mini:${i}`;
      key.setAttribute('aria-label', `${name} ${midiToName(pitch)}`);
      const off = () => { if (key.dataset.on) { delete key.dataset.on; app.noteOff?.(pitch, {}); } };
      key.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        key.dataset.on = '1';
        if (app.noteOn) app.noteOn(pitch, 0.85, {});
        else app.audition(t.id, pitch, 0.85, 0.5);
      });
      for (const type of ['pointerup', 'pointerleave', 'pointercancel']) key.addEventListener(type, off);
      key.addEventListener('click', (e) => { if (!e.detail) app.audition(t.id, pitch, 0.85, 0.5); }); // Enter or Space
      strip.append(key);
    });
    return strip;
  }

  function save(t) {
    const from = invented.get(t.id);
    const name = from?.name ?? `${soundName(app.ui, t.preset) ?? SYNTHS[synthOfEngine(t.synth.engine)].name} personalizado`;
    const sound = saveOwn(app.ui, t, name, from?.cat ?? CAT_OF_KIND[t.kind] ?? 'lead');
    app.commit('Guardar un sonido', (p) => { trackOf(p, t.id).preset = ownPreset(sound); });
    invented.delete(t.id);
    app.saveUi();
    app.status(`«${sound.name}» guardado en tus sonidos. Lo tienes en todas tus canciones.`, 'good');
  }

  function head(t) {
    if (t.synth.engine === 'vst') return pluginHead(app, t, keyboard(t));
    const id = synthOfEngine(t.synth.engine);
    const s = SYNTHS[id];
    const vocal = s.engine === 'vocal';
    const sample = s.engine === 'sampler' ? app.project.pool.find((x) => x.id === t.synth.sample)?.name : null;
    const recordedAs = s.engine === 'library' ? libraryEntry(t.synth.lib) : null;
    const name = invented.get(t.id)?.name ?? sample ?? soundName(app.ui, t.preset) ?? recordedAs?.name ?? (vocal ? 'Voz guía' : 'Ajustado a mano');
    const macros = MACROS[s.engine].map((m, i) => knob({ label: m[0], min: 0, max: 1, value: macroValue(t, m), def: macroValue(t, m), format: fmt.pct, key: `mac:${i}`, title: `${m[0]}: arrastra arriba o abajo.`, onInput: (x) => app.live((p) => turnMacro(trackOf(p, t.id), m, x)) }));
    const box = el('section', 'inst-head', instrumentArt(id, 'wide', recordedAs?.family in FAMILIES && recordedAs.family !== 'tuyas' ? recordedAs.family : null),
      el('div', 'inst-text', el('h3', '', name), el('p', '', el('b', '', s.name), ` ${recordedAs?.desc ?? s.desc}`), recordedAs && articulations(t), !vocal && s.engine !== 'sampler' && !ownSound(app.ui, t.preset) && button('Guardar como mío', () => save(t), { className: 'btn small', icon: 'heart', key: 'snd-save' })),
      el('div', 'macros', ...macros), keyboard(t));
    box.setAttribute('aria-label', `Instrumento ${s.name}`);
    box.style.setProperty('--c', s.color);
    return box;
  }

  // ---------- detailed controls ----------

  function synth(t) {
    const engine = t.synth.engine ?? 'subtractive';
    if (engine === 'vst') return [];
    const uses = USES[engine];
    const S = (key, label, format, opts) => uses.has(key) && specKnob(app, SYNTH_SPEC, key, label, synthOf(t.id), format, { key: `snd:${key}`, ...opts });
    const box = (title, list) => { const own = list.filter(Boolean); return own.length > 0 && group(title, own); };
    const waves = uses.has('oscMix');
    const nova = ENGINE_SPEC[engine];
    return [
      nova && !EDITORS[engine] && group(SYNTHS[synthOfEngine(engine)].name, [
        ...Object.entries(ENGINE_ENUMS[engine] ?? {}).map(([key, values]) => choose(t, key, ENUM_LABELS[key], values, ENUM_NAMES[key])),
        ...Object.keys(nova).map((key) => { const [label, format, opts] = ENGINE_LABELS[key]; return specKnob(app, nova, key, label, synthOf(t.id), format, { key: `snd:${key}`, ...opts }); }),
      ]),
      engine === 'sampler' && group('Nota del audio', [select({ label: 'Nota original del sonido', key: 'snd:root', options: Array.from({ length: 73 }, (_, i) => [i + 24, midiToName(i + 24)]), value: t.synth.root, onChange: (v) => app.commit('Nota original', (p) => { trackOf(p, t.id).synth.root = Number(v); }) })]),
      box(waves ? 'Osciladores' : 'Fuente', [
        waves && choose(t, 'wave', 'Onda 1', WAVES, WAVE_NAMES), waves && choose(t, 'wave2', 'Onda 2', WAVES, WAVE_NAMES),
        S('oscMix', engine === 'neon' ? 'Segunda onda' : 'Mezcla 1-2', fmt.pct), S('osc2Semi', 'Semitonos 2', fmt.semi, { round: true }), S('osc2Fine', 'Fino 2', fmt.cents, { round: true }), S('detune', 'Desafinado', fmt.cents), S('sub', 'Subgrave', fmt.pct), S('noise', 'Ruido', fmt.pct), S('width', 'Anchura', fmt.pct), S('octave', 'Octava', fmt.int, { round: true }),
      ]),
      box('Filtro', [
        uses.has('resonance') && choose(t, 'filterType', 'Tipo', FILTER_TYPES, FILTER_NAMES),
        S('cutoff', 'Corte', fmt.hz, { log: true }), S('resonance', 'Resonancia', fmt.num), S('envAmount', 'Envolvente', fmt.pct), S('filterDecay', 'Caída', fmt.sec, { log: true }), S('drive', 'Saturación', fmt.pct),
      ]),
      box('Volumen en el tiempo', [S('attack', 'Ataque', fmt.sec, { log: true }), S('decay', uses.has('sustain') ? 'Caída' : 'Sostenido', fmt.sec, { log: true }), S('sustain', 'Sostenido', fmt.pct), S('release', 'Final', fmt.sec, { log: true }), S('velSens', 'Respuesta', fmt.pct), S('level', 'Nivel', fmt.gain)]),
      uses.has('lfoDepth') && group('Movimiento (LFO)', [choose(t, 'lfoTarget', 'Mueve', engine === 'guitar' ? ['pitch'] : LFO_TARGETS, LFO_NAMES), engine !== 'guitar' && choose(t, 'lfoWave', 'Forma', LFO_WAVES, WAVE_NAMES), S('lfoRate', 'Velocidad', fmt.rate, { log: true }), S('lfoDepth', 'Cantidad', fmt.pct)].filter(Boolean)),
    ];
  }

  function voice(t) {
    const V = (key, label, format, opts) => specKnob(app, VOICE_SPEC, key, label, synthOf(t.id), format, { key: `snd:${key}`, ...opts });
    const S = (key, label, format, opts) => specKnob(app, SYNTH_SPEC, key, label, synthOf(t.id), format, { key: `snd:${key}`, ...opts });
    return [
      group('Carácter', [
        ...Object.values(VOICES).map(([name, patch]) => button(name, () => { app.commit(`Voz ${name.toLowerCase()}`, (p) => Object.assign(trackOf(p, t.id).synth, patch)); app.audition(t.id, 62, 0.9, 1); }, { className: 'btn small' })),
        select({ label: 'Vocal sin letra', key: 'snd:vowel', options: VOWELS.map((v) => [v, v.toUpperCase()]), value: t.synth.vowel, onChange: (v) => app.commit('Vocal', (p) => { trackOf(p, t.id).synth.vowel = v; }) }),
      ]),
      group('Timbre', [V('formant', 'Tamaño', fmt.times), V('brightness', 'Brillo', fmt.pct), V('breath', 'Aliento', fmt.pct), V('consonants', 'Consonantes', fmt.pct), S('octave', 'Octava', fmt.int, { round: true })]),
      group('Entonación', [V('vibRate', 'Vibrato', fmt.rate), V('vibDepth', 'Profundidad', fmt.cents), V('vibDelay', 'Retardo', fmt.sec), V('glide', 'Portamento', fmt.ms), V('drift', 'Deriva', fmt.cents)]),
      group('Volumen en el tiempo', [S('attack', 'Ataque', fmt.sec, { log: true }), S('decay', 'Caída', fmt.sec, { log: true }), S('sustain', 'Sostenido', fmt.pct), S('release', 'Final', fmt.sec, { log: true })]),
    ];
  }

  /** Recorded kits: the whole kit at once, and any piece of any kit for this track. */
  function recordedKits(t) {
    const all = libraryEntries().filter((x) => x.kind === 'drum');
    if (!all.length) return null;
    const { kit, piece } = t.drumParams;
    const use = (entry, id) => {
      app.commit('Cambiar batería', (p) => {
        putKit(trackOf(p, t.id).drumParams, t.kind, entry.id, id);
      });
      app.audition(t.id, 60, 0.9);
    };
    const fits = (entry) => (entry.pieces[t.kind] ? t.kind : Object.keys(entry.pieces).find((id) => entry.pieces[id].kind === t.kind) ?? Object.keys(entry.pieces)[0]);
    const row = el('div', 'kits recorded', ...all.map((x) => button(x.name, () => use(x, fits(x)), { className: 'kit photo', pressed: kit === x.id, key: `rec:${x.id}`, title: x.desc })).map((b, i) => { b.prepend(kitPhoto(all[i].id)); return b; }));
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Baterías grabadas');
    const now = all.find((x) => x.id === kit);
    const list = now && el('div', 'pieces', ...Object.entries(now.pieces).map(([id, x]) => button(x.name, () => use(now, id), { className: 'sound-item', pressed: (piece ?? t.kind) === id, key: `piece:${id}` })));
    list?.setAttribute('role', 'group');
    list?.setAttribute('aria-label', `Piezas de ${now.name}`);
    return el('div', 'kit-box', el('h3', 'kit-title', 'Grabadas de verdad'), row, now && el('p', 'hint', now.desc), list);
  }

  function kits(t) {
    const row = el('div', 'kits', ...DRUM_MODELS.map((m) => button(KIT_NAMES[m], () => {
      app.commit('Cambiar batería', (p) => { const d = trackOf(p, t.id).drumParams; Object.assign(d, { model: m, sample: null }); delete d.kit; delete d.piece; });
      app.audition(t.id, 60, 0.9);
    }, { className: 'kit', art: KIT_ART[m], artSize: 34, pressed: !t.drumParams.sample && !t.drumParams.kit && t.drumParams.model === m, key: `kit:${m}` })));
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Batería');
    return el('div', 'kit-box', recordedKits(t), el('h3', 'kit-title', 'Sintetizadas'), row);
  }

  function drum(t) {
    const where = (p) => trackOf(p, t.id).drumParams;
    const D = (key, label, format) => specKnob(app, DRUM_SPEC, key, label, where, format, { key: `snd:${key}` });
    const sample = app.project.pool.find((x) => x.id === t.drumParams.sample);
    return [
      group('Golpe', [
        t.drumParams.sample && button(`Quitar «${sample?.name ?? 'sonido propio'}»`, () => app.commit('Quitar sonido propio', (p) => { where(p).sample = null; }), { className: 'btn small' }),
        D('tune', 'Afinación', fmt.semi), D('decay', 'Duración', fmt.times), D('tone', 'Brillo', fmt.pct), D('drive', 'Saturación', fmt.pct),
        !t.drumParams.sample && button('Esta batería en todas las pistas', () => app.commit('Cambiar toda la batería', (p) => { for (const x of p.tracks) if (x.type === 'drum') useKit(x, t.drumParams); }), { className: 'btn small', key: 'kit-all' }),
      ].filter(Boolean)),
      t.drumParams.kit && group('Micrófonos', movableMics(t).map((m) => { const k = micField(t, m); return specKnob(app, MICS_SPEC, k, MIC_NAMES[k], where, fmt.pct, { key: `mic:${m}` }); })),
      group('Toque humano', [D('humanTime', 'Tiempo', fmt.ms), D('humanVel', 'Fuerza', fmt.pct)]),
    ];
  }

  function effects(t) {
    const F = (key, label, format, opts) => fxKnob(app, t.id, key, label, format, opts);
    return group('Efectos, en este orden', [
      select({ label: 'Filtro', key: 'fx:type', options: filterOptions(), value: t.fx.filterType, onChange: (v) => app.commit('Filtro de efecto', (p) => { trackOf(p, t.id).fx.filterType = v; }) }),
      F('filterFreq', 'Frecuencia', fmt.hz, { log: true }), F('filterQ', 'Resonancia', fmt.num), F('drive', 'Saturación', fmt.pct), F('amp', 'Amplificador', fmt.pct), F('crush', 'Baja fidelidad', fmt.pct), F('chorus', 'Chorus', fmt.pct), F('chorusRate', 'Vel. chorus', fmt.rate, { log: true }), t.fx.compMode === 'full' ? button('Editar compresor', () => mixEditor(app, t.id), { className: 'btn small' }) : F('comp', 'Compresor', fmt.pct),
    ]);
  }

  return {
    /** Every control of a track, for the floating windows. */
    details: (t) => [...(t.synth?.engine === 'vocal' ? voice(t) : t.type === 'synth' ? synth(t) : drum(t)), effects(t)].filter(Boolean),
    articulations, keyboard,
    /** Try, step through the sounds, invent and save: the same everywhere. */
    actions(t) {
      const list = soundsOf(synthOfEngine(t.synth.engine)).flatMap(([, x]) => x.map(([id]) => id));
      const step = (d) => load(t, list[(list.indexOf(t.preset) + d + list.length) % list.length]);
      const go = (text, name, run, key) => button(text, run, { className: 'btn small', icon: name, key: `${key}:${t.id}` });
      return el('div', 'plugin-actions', go('Probar', 'play', () => hear(t.id, 0.9), 'plug-try'), list.length > 1 && go('Anterior', 'left', () => step(-1), 'plug-prev'), list.length > 1 && go('Siguiente', 'right', () => step(1), 'plug-next'),
        t.synth.engine !== 'sampler' && go('Inventar', 'dice', () => inventNow(t, true), 'plug-invent'), t.synth.engine !== 'vocal' && !ownSound(app.ui, t.preset) && go('Guardar', 'save', () => save(t), 'plug-save'));
    },
    render(root) {
      const t = trackOf(app.project, app.sel.track);
      const vocal = t.synth?.engine === 'vocal';
      const playable = t.type === 'synth' && !vocal;
      if (view.track !== t.id) Object.assign(view, { track: t.id, instrument: null, cat: CAT_OF_KIND[t.kind] ?? 'lead' });
      const bar = el('div', 'panel-bar sound-bar',
        select({ label: 'Pista', className: 'inline', key: 'snd-track', options: app.project.tracks.map((x) => [x.id, x.name]), value: t.id, onChange: (v) => app.selectTrack(v) }),
        playable && select({ label: 'Sonido', className: 'inline', key: 'snd-preset', options: soundOptions(app.ui, invented.get(t.id)?.name ?? looseName(t)), value: soundName(app.ui, t.preset) ? t.preset : '', onChange: (v) => { if (v) load(t, v); } }),
        t.type !== 'audio' && button('Probar', () => (t.type === 'drum' ? app.audition(t.id, 60, 0.9) : hear(t.id, vocal ? 1.2 : 0.7)), { className: 'btn small', icon: 'play', key: 'snd-try' }),
        t.type !== 'audio' && !vocal && filePicker('Usar un sonido mío', (files) => ownSample(files, t), { accept: AUDIO_ACCEPT }));
      const body = vocal ? voice(t) : t.type === 'synth' ? synth(t) : t.type === 'drum' ? drum(t) : [];
      const editor = t.type === 'synth' && EDITORS[t.synth.engine]?.(app, t.id);
      const groups = el('div', 'groups', ...[...body, effects(t), pluginEffects(app, t)].filter(Boolean));
      const color = trackLook(t).color;
      // The same pages as in the window of the instrument; the first one is the panel of always.
      const pages = t.type === 'synth' && t.synth.engine !== 'vst' ? pagesOf(t) : [];
      const page = pages.some(([id]) => id === view.page) ? view.page : 'sonido';
      const tabs = pages.length > 0 && el('div', 'craft-tabs', segmented(pages, page, (v) => { view.page = v; app.refresh(); }, 'Página de ajustes'));
      const main = el('div', 'sound-main', t.type === 'synth' && head(t), t.type === 'drum' && kits(t), tabs, ...(page === 'sonido' ? [editor && el('div', `editor editor-${t.synth.engine}`, ...editor), groups] : [el('div', `craft-page page-${page}`, ...craftPage(app, t, page))]));
      main.dataset.scroll = 'sound';
      main.style.setProperty('--c', color);
      if (!playable) return redraw(root, bar, el('div', 'sound-panel solo', main));
      const current = view.instrument ?? (t.synth.engine === 'vst' ? 'vst' : synthOfEngine(t.synth.engine));
      redraw(root, bar, el('div', 'sound-panel', el('div', 'sound-browser', rack(t, current), el('div', 'sound-side', inventor(t), soundList(t, current))), main));
    },
  };
}
