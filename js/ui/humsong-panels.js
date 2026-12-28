// What each step of «Tararear y crear música» offers under the stage. Each panel returns { body, head?, chords? }.
import { AUDIO_ACCEPT } from '../audio/decode.js';
import { choicesFor, FORMS, LAYER_IDS, LAYERS, layersOf, singers, STYLES, styleOf, SYNTH_FAMILIES, synthSingers, VOICES } from '../humsong.js';
import { EAR } from '../humsong/listen.js';
import { forget, MOST, MOUTH, readMouth, taught } from '../humsong/mouth.js';
import { bendsNotes, bestOctave, holdsNotes, playerEntry, PLAYS, registerOf } from '../humsong/play.js';
import { chordLabel, spellChordsIn } from '../chords.js';
import { FAMILIES, libraryEntry } from '../library/bank.js';
import { getTake } from '../store.js';
import { listSamples, sampleAudio } from '../samples.js';
import { KEY_SOLFEGE, keyLabel, MODES } from '../theory.js';
import { asset } from '../assets.js';
import { midiToName } from '../util.js';
import { button, checkbox, el, segmented, select, textField } from './controls.js';
import { filePicker } from './files.js';
import { icon, trackArt } from './icons.js';

/** A slider of this window: it changes the sketch, never the open song, so it leaves no undo step. */
function range({ label, value, min = 0, max = 1, step = 0.01, say, onInput, onDone, key, hint, disabled = false }) {
  const input = Object.assign(document.createElement('input'), { type: 'range', min, max, step, value, disabled });
  input.dataset.key = key;
  const out = el('output', '', say(value));
  const paint = () => input.style.setProperty('--at', `${((input.value - min) / (max - min)) * 100}%`);
  input.addEventListener('input', () => { out.textContent = say(Number(input.value)); paint(); onInput(Number(input.value)); });
  if (onDone) input.addEventListener('change', onDone);
  paint();
  const node = el('label', 'hs-range', el('span', '', label), out, input);
  if (hint) node.title = hint;
  return node;
}
const picture = (src, spare) => {
  const img = Object.assign(new Image(), { alt: '', loading: 'lazy', decoding: 'async', draggable: false, src: asset(src) });
  img.addEventListener('error', () => { if (spare && !img.dataset.spare) { img.dataset.spare = '1'; img.src = asset(spare); } else img.remove(); });
  return img;
};
const card = (title, className, ...children) => el('section', `hs-card ${className}`, title && el('h3', '', title), ...children);
const pct = (v) => `${Math.round(v * 100)} %`;
const words = (list) => (v) => list[Math.min(list.length - 1, Math.floor(v * list.length))];

// ---------- 1 · your voice ----------

export function voicePanel(c) {
  const { app, s } = c;
  const files = filePicker('Elegir un archivo', ([f]) => c.fromFile(f), { accept: AUDIO_ACCEPT, className: 'btn', name: 'folder', key: 'hs-file' });
  const takes = app.project.pool.slice(-40).reverse();
  const list = el('div', 'hs-takes');
  const row = (name, detail, art, read) => {
    const b = button('', async () => {
      b.disabled = true;
      const x = await read().catch(() => null);
      if (!x) { b.disabled = false; b.append(el('em', '', 'No está en este navegador')); return; }
      c.take({ channels: x.channels.slice(0, 2).map((d) => d.slice(0, 90 * x.sampleRate)), rate: x.sampleRate, name });
    }, { className: 'hs-take' });
    b.append(icon(art, 16), el('span', '', name), el('small', '', detail));
    return b;
  };
  const secs = (v) => (v ? `${v.toFixed(1).replace('.', ',')} s` : '');
  list.append(...takes.map((t) => row(t.name, secs(t.seconds), 'mic', () => getTake(t.id))));
  if (!takes.length) list.append(el('p', 'muted hs-none', 'Aquí saldrán las tomas de esta canción y tus samples.'));
  listSamples().then((all) => {
    if (!all.length) return;
    list.querySelector('.hs-none')?.remove();
    list.append(...all.slice(0, 40).map((x) => row(x.name, secs(x.seconds), 'wave', () => sampleAudio(x.id))));
  }).catch(() => {});
  const known = readMouth(app.ui.mouth);
  const school = s.part === 'beat' && card('Enséñame tus sonidos', 'hs-school',
    el('p', 'muted', taught(known) > 1 ? 'Ya reconozco los que ves encendidos. Pulsa otro para añadirlo, o el mismo para darme más ejemplos.' : 'Pulsa un tambor y haz tu sonido cuatro o cinco veces, con pausas. Con dos sonidos distintos ya empiezo a distinguirlos.'),
    el('div', 'hs-pads', ...MOUTH.map(([id, name, how]) => {
      const n = known[id]?.length ?? 0;
      const b = button('', () => c.lesson(id), { className: `hs-pad${n ? ' on' : ''}`, key: `hs-pad-${id}`, label: `${name}: ${n ? `${n} ejemplos` : 'sin enseñar'}. Grabar ejemplos` });
      b.append(trackArt(id, 26), el('strong', '', name), el('small', '', n ? `${n} de ${MOST}` : `«${how}»`));
      return b;
    })),
    taught(known) > 0 && el('div', 'hs-line', select({ label: 'Olvidar un sonido', key: 'hs-forget', options: [['', 'Elige uno'], ...MOUTH.filter(([id]) => known[id]).map(([id, name]) => [id, name])], value: '', onChange: (v) => { if (v) { app.ui.mouth = forget(app.ui.mouth, v); app.saveUi(); c.draw(); } } }), el('span', 'muted', 'Se guardan números, no grabaciones.')));
  const count = el('div', 'hs-line',
    segmented([[0, 'Libre'], [1, 'Con cuenta'], [2, 'Cuenta doble']], s.count, (v) => { s.count = Number(v); c.draw(); }, 'Entrada'),
    s.count > 0 && el('div', 'hs-tempo small', ...tempoButtons(s.countBpm, (v) => { s.countBpm = v; c.draw(); }, 'count')));
  const along = s.part === 'tune' && el('div', 'hs-along', checkbox({ label: `Oír ${playerEntry(s.player.lib).name.toLowerCase()} mientras canto`, checked: s.live, onChange: (v) => { s.live = v; c.draw(); }, key: 'hs-live-on' }), s.live && el('p', 'muted', 'Usa auriculares: si suena por los altavoces, el micrófono lo vuelve a grabar.'));
  return { body: [school || '', el('div', 'hs-grid three',
    card('Qué vas a hacer', '', el('div', 'hs-kinds',
      ...[['tune', 'Una melodía', 'Tararear, cantar o silbar', 'whistle', c.s.tune], ['beat', 'Un ritmo', 'Beatbox: pum, ka, ts', 'kick', c.s.beat]].map(([id, name, what, art, has]) => {
        const b = button('', () => c.setPart(id), { className: 'hs-kind', pressed: s.part === id, key: `hs-kind-${id}` });
        b.append(trackArt(art, 34), el('strong', '', name), el('span', '', what), ...(has ? [el('em', '', 'Hecho')] : []));
        return b;
      })), s.tune || s.beat ? button('Empezar de cero', () => c.fresh(), { className: 'btn small', icon: 'undo', key: 'hs-fresh' }) : el('p', 'muted', 'Puedes hacer las dos cosas: primero la melodía y luego su ritmo.')),
    card('Cómo entras', '', count, el('p', 'muted', s.count ? 'La cuenta suena por tus altavoces y fija el tempo: cántale encima.' : 'Sin cuenta ni metrónomo. Encuentro el tempo escuchando tus notas. «Con cuenta» el ritmo sale más exacto.'), along),
    card('O trae algo que ya tienes', 'hs-bring', el('div', 'hs-line', files, el('span', 'muted', 'Una voz sola, hasta 90 segundos')), list))] };
}

function tempoButtons(value, onChange, key) {
  const input = Object.assign(document.createElement('input'), { type: 'number', min: 40, max: 220, step: 1, value: Math.round(value), className: 'text hs-bpm' });
  input.setAttribute('aria-label', 'Tempo en BPM');
  input.dataset.key = `hs-bpm-${key}`;
  const set = (v) => onChange(Math.round(Math.min(220, Math.max(40, v || value))));
  input.addEventListener('change', () => set(Number(input.value)));
  return [button('', () => set(value - 1), { className: 'btn icon-btn', icon: 'minus', label: 'Más lento', key: `hs-slower-${key}` }), input, el('span', 'muted', 'BPM'), button('', () => set(value + 1), { className: 'btn icon-btn', icon: 'plus', label: 'Más rápido', key: `hs-faster-${key}` })];
}

// ---------- 2 · your tune ----------

let taps = [];
export function tunePanel(c) {
  const { s } = c;
  const both = s.tune && s.beat;
  const head = [both && segmented([['tune', 'Melodía'], ['beat', 'Ritmo']], s.part, (v) => c.setPart(v), 'Qué se ve'), s.part === 'tune' && !s.beat && button('Añadir un ritmo con la boca', () => c.setPart('beat'), { className: 'btn small', icon: 'plus', key: 'hs-more-beat' }), button('Grabar otra vez', () => c.again(), { className: 'btn small', icon: 'mic', key: 'hs-again' })].filter(Boolean);
  const beat = s.part === 'beat' && s.beat;
  const now = c.bpm();
  const setBpm = (v) => {
    if (s.tune) return c.retune({ bpm: v, first: null });
    s.beat.fixed = v;
    s.beat.first = null;
    c.readBeat();
    c.touched();
  };
  const tap = () => {
    const t = performance.now();
    if (t - (taps.at(-1) ?? 0) > 2200) taps = [];
    taps = [...taps, t].slice(-9);
    if (taps.length > 3) setBpm(Math.round(60000 / ((taps.at(-1) - taps[0]) / (taps.length - 1))));
  };
  const shift = (steps) => {
    const unit = 60 / now / 4;
    if (!beat && s.tune) return c.retune({ first: c.got().first + steps * unit });
    s.beat.first = s.beat.clock.first + steps * unit;
    c.readBeat();
    c.touched();
  };
  const sure = s.tune?.sure ?? { tempo: 1, key: 1 };
  const tempo = card('Tempo', '',
    el('div', 'hs-tempo', ...tempoButtons(now, setBpm, 'tune')),
    el('div', 'hs-line', button('Marcar', tap, { className: 'btn small', icon: 'metronome', title: 'Pulsa al ritmo, cuatro veces o más', key: 'hs-tap' }), button('½', () => setBpm(now / 2), { className: 'btn small', label: 'A la mitad', disabled: now / 2 < 40, key: 'hs-half' }), button('×2', () => setBpm(now * 2), { className: 'btn small', label: 'Al doble', disabled: now * 2 > 220, key: 'hs-double' })),
    s.tune && !beat && checkbox({ label: 'Canté sin tempo fijo: que el compás me siga', checked: s.tune.opt.free, onChange: (v) => c.retune({ free: v }), key: 'hs-free' }),
    el('div', 'hs-line', el('span', 'muted', 'El uno del compás'), button('', () => shift(1), { className: 'btn icon-btn', icon: 'left', label: 'Mover las notas a la izquierda', key: 'hs-nudge-l' }), button('', () => shift(-1), { className: 'btn icon-btn', icon: 'right', label: 'Mover las notas a la derecha', key: 'hs-nudge-r' })),
    s.tune && sure.tempo < 0.12 && el('p', 'muted', 'Dudo entre este tempo y su doble o su mitad: prueba ½ y ×2.'));
  const { key, mode } = c.tone();
  const setTone = (change) => { if (s.tune) return c.retune(change); Object.assign(s.beat, change); s.edited = false; c.harmonise(); c.touched(); };
  const tone = card('Tono', '',
    el('div', 'hs-line', select({ label: 'Nota', key: 'hs-key', options: Array.from({ length: 12 }, (_, k) => [k, keyLabel(k)]), value: key, onChange: (v) => setTone({ key: Number(v), mode }) }), select({ label: 'Escala', key: 'hs-mode', options: Object.entries(MODES).map(([id, m]) => [id, m.name]), value: mode, onChange: (v) => setTone({ key, mode: v }) })),
    s.tune && !beat ? checkbox({ label: 'Llevar todas las notas a la escala', checked: s.tune.opt.strict, onChange: (v) => c.retune({ strict: v }), key: 'hs-strict' }) : el('p', 'muted', 'Lo usarán los acordes que pongamos debajo.'),
    s.tune && el('p', 'muted', MODES[mode].mood));
  if (beat) {
    const h = s.selected === null ? null : s.beat.hits[s.selected];
    return { head, body: [el('div', 'hs-grid three', tempo, tone, card('Golpes', '', checkbox({ label: 'Al corregir uno, cambiar los que suenan igual', checked: s.alike !== false, onChange: (v) => { s.alike = v; }, key: 'hs-alike' }), el('p', 'hs-big', `${s.beat.hits.length} golpes en ${s.beat.bars} ${s.beat.bars === 1 ? 'compás' : 'compases'}`), el('p', 'muted', 'Arrastra un punto a otra fila para cambiar de tambor.'), el('div', 'hs-line', button('Borrar golpe', () => c.remove(), { className: 'btn small danger', icon: 'trash', disabled: !h, key: 'hs-del' }))))] };
  }
  const n = s.selected === null ? null : c.notes()[s.selected];
  const edit = card(n ? `${KEY_SOLFEGE[((n.pitch % 12) + 12) % 12]} (${midiToName(n.pitch)}) · compás ${Math.floor(n.step / 16) + 1}` : `${c.notes().length} notas`, 'hs-note',
    el('p', 'muted', n ? 'También puedes arrastrarla arriba o abajo.' : 'Toca una nota para corregirla. La luz naranja es tu voz: si una nota no la sigue, muévela.'),
    el('div', 'hs-line',
      button('Subir', () => c.editNote(s.selected, n.pitch + 1), { className: 'btn small', icon: 'up', disabled: !n, key: 'hs-up' }), button('Bajar', () => c.editNote(s.selected, n.pitch - 1), { className: 'btn small', icon: 'down', disabled: !n, key: 'hs-down' }),
      button('Unir con la siguiente', () => c.merge(), { className: 'btn small', icon: 'magnet', disabled: !n || !c.notes()[s.selected + 1], key: 'hs-merge' }), button('Borrar', () => c.remove(), { className: 'btn small danger', icon: 'trash', disabled: !n, key: 'hs-del' })),
    el('div', 'hs-line', segmented([[0, 'Como lo canté'], [1, '1/16'], [2, '1/8'], [4, '1/4']], s.tune.opt.grid, (v) => c.retune({ grid: Number(v) }), 'Ajuste al ritmo')),
    s.tune.sure.key < 0.08 && el('p', 'muted', 'No estoy muy seguro del tono: escucha «Las dos juntas» y corrige si hace falta.'));
  const ear = { ...EAR, ...s.tune.ear };
  const listen = card('Cómo te oigo', '',
    el('div', 'hs-line', segmented([[0.15, 'Notas largas'], [0.5, 'Normal'], [0.85, 'Cada adorno']], ear.detail, (v) => c.rehear({ detail: Number(v) }), 'Detalle')),
    range({ label: 'Nota más corta', value: ear.shortest, min: 30, max: 300, step: 10, say: (v) => `${v} ms`, onInput: (v) => { ear.shortest = v; }, onDone: () => c.rehear({ shortest: ear.shortest }), key: 'hs-shortest' }),
    range({ label: 'No hacer caso a lo flojo', value: ear.quiet, min: 0.01, max: 0.4, step: 0.01, say: pct, onInput: (v) => { ear.quiet = v; }, onDone: () => c.rehear({ quiet: ear.quiet }), key: 'hs-quiet' }),
    el('p', 'muted', 'Al cambiarlo escucho tu toma otra vez: se pierden las notas que hayas corregido a mano.'));
  return { head, body: [el('div', 'hs-grid four even', tempo, tone, listen, edit)] };
}

// ---------- 3 · who plays it ----------

export function playerPanel(c) {
  const { app, s } = c;
  if (!c.notes().length) {
    return { body: [el('div', 'hs-grid one', card('Tu ritmo lo toca la batería del estilo', '', el('p', 'muted', 'Elígela en el paso siguiente. Si quieres una melodía encima, tararéala ahora.'), el('div', 'hs-line', button('Tararear una melodía', () => { c.setPart('tune'); }, { className: 'btn accent', icon: 'mic', key: 'hs-sing' }))))] };
  }
  const all = singers();
  const synths = SYNTH_FAMILIES.filter(([id]) => synthSingers(id.slice(6)).length);
  const families = [...Object.entries(FAMILIES).filter(([id]) => all.some((x) => x.family === id)), ...synths];
  const ART = { 'synth-lead': 'neon', 'synth-bass': 'grave', 'synth-pluck': 'prisma', 'synth-pad': 'niebla', 'synth-keys': 'operador', 'synth-bells': 'madera', 'synth-brass': 'clasico', 'synth-guitar': 'valvula' };
  const row = el('div', 'hs-families');
  row.dataset.keep = 'families';
  row.append(...families.map(([id, name]) => {
    const b = button('', () => { s.family = id; c.draw(); }, { className: 'hs-family', pressed: s.family === id, key: `hs-fam-${id}` });
    const art = ART[id] ?? id;
    b.append(picture(`art/plugins/${art}.webp`, `art/synths/${art}.webp`), el('span', '', name));
    return b;
  }));
  const pick = (id) => { Object.assign(s.player, { lib: id, octave: null, short: 'auto', grit: libraryEntry(id)?.family === 'guitarras' ? styleOf(s.style).grit ?? 0 : 0 }); s.chosen = true; c.draw(); c.listen('frase'); };
  const entry = playerEntry(s.player.lib);
  const list = el('div', 'hs-players', ...(s.family.startsWith('synth-') ? synthSingers(s.family.slice(6)) : all.filter((x) => x.family === s.family)).map((x) => {
    const b = button('', () => pick(x.id), { className: 'hs-player', pressed: x.id === s.player.lib, key: `hs-lib-${x.id}`, title: x.desc });
    b.append(icon(x.id === s.player.lib ? 'wave' : 'play', 14), el('span', '', x.name));
    return b;
  }));
  const set = (key) => (v) => { s.player[key] = v; c.touchedSoft(); };
  const holds = holdsNotes(entry);
  const bends = bendsNotes(entry);
  const guitar = entry.family === 'guitarras' || entry.family === 'bajos';
  const pizz = entry.arts.some((a) => a.id === 'pizz');
  const short = pizz || entry.arts.some((a) => a.id === 'corto');
  const auto = bestOctave(c.notes(), entry);
  const octave = s.player.octave ?? auto;
  const mine = app.ui.humPlays ?? [];
  const use = (change) => { Object.assign(s.player, change); c.touched(); if (!c.heard()) c.listen('frase'); };
  const FIELDS = ['timing', 'dynamics', 'vibrato', 'slides', 'follow', 'vowels', 'voices', 'attack', 'brightness', 'body', 'second', 'grit', 'short'];
  const same = (set) => Object.entries(set).every(([k, v]) => s.player[k] === v);
  const nameIt = Object.assign(document.createElement('input'), { type: 'text', className: 'text', maxLength: 24, placeholder: 'Nombre' });
  nameIt.setAttribute('aria-label', 'Nombre de tu manera de tocar');
  const keep = () => {
    const name = nameIt.value.trim();
    if (!name) return nameIt.focus();
    app.ui.humPlays = [...mine.filter((x) => x.name !== name), { name, lib: s.player.lib, set: Object.fromEntries(FIELDS.map((k) => [k, s.player[k]])) }].slice(-24);
    app.saveUi();
    c.draw();
  };
  const ways = el('div', 'hs-ways',
    ...PLAYS.map(([id, name, what, set]) => button(name, () => use(set), { className: 'chip', pressed: same(set), title: what, key: `hs-way-${id}` })),
    ...mine.map((x, i) => button(x.name, () => { s.family = playerEntry(x.lib)?.family ?? s.family; use({ ...x.set, ...(playerEntry(x.lib) && { lib: x.lib, octave: null }) }); s.chosen = true; }, { className: 'chip own', pressed: x.lib === s.player.lib && same(x.set), title: 'Tuya. Trae también el instrumento.', key: `hs-mine-${i}` })),
    el('span', 'hs-keep', nameIt, button('Guardar la mía', keep, { className: 'btn small', icon: 'save', key: 'hs-keep-way' })),
    mine.length > 0 && button('Quitar la última', () => { app.ui.humPlays = mine.slice(0, -1); app.saveUi(); c.draw(); }, { className: 'btn small', icon: 'trash', key: 'hs-drop-way' }));
  ways.setAttribute('role', 'group');
  ways.setAttribute('aria-label', 'Maneras de tocar');
  return { body: [el('div', 'hs-play', row, ways,
    el('div', 'hs-grid four',
      card(entry.name, 'hs-who', list, el('p', 'muted', entry.desc), register(entry, c.notes().map((n) => n.pitch + 12 * octave))),
      card('Cuánto sigue a tu voz', '',
        bends && el('div', 'hs-line', segmented([['notas', 'Nota a nota'], ['voz', 'Toda la curva']], s.player.follow, (v) => { s.player.follow = v; c.touched(); }, 'Qué sigue de tu voz')),
        range({ label: 'Tiempo', value: s.player.timing, say: words(['Exacto', 'Suelto', 'Como canté']), onInput: set('timing'), key: 'hs-timing', hint: 'Cuánto respeta tus adelantos y retrasos' }),
        range({ label: 'Fuerza', value: s.player.dynamics, say: pct, onInput: set('dynamics'), key: 'hs-dynamics', hint: 'Cantar fuerte o suave se vuelve tocar fuerte o suave' }),
        range({ label: 'Vibrato', value: s.player.vibrato, say: (v) => (bends ? pct(v) : 'No puede'), onInput: set('vibrato'), key: 'hs-vibrato', disabled: !bends || s.player.follow === 'voz' }),
        range({ label: 'Deslizamientos', value: s.player.slides, say: (v) => (bends ? pct(v) : 'No puede'), onInput: set('slides'), key: 'hs-slides', disabled: !bends || s.player.follow === 'voz' }),
        range({ label: 'Vocales', value: s.player.vowels, say: (v) => (v < 0.05 ? 'No cuentan' : pct(v)), onInput: set('vowels'), key: 'hs-vowels', hint: 'Una «i» o una «a» abren el sonido; una «u» lo oscurece' })),
      card('Cómo suena', '',
        range({ label: 'Entrada', value: s.player.attack, say: words(['Inmediata', 'Suave', 'Lenta', 'Como niebla']), onInput: set('attack'), key: 'hs-attack' }),
        range({ label: 'Brillo', value: s.player.brightness, min: -1, max: 1, say: (v) => (v < -0.33 ? 'Oscuro' : v > 0.33 ? 'Brillante' : 'Natural'), onInput: set('brightness'), key: 'hs-bright' }),
        range({ label: 'Cuerpo', value: s.player.body, min: -1, max: 1, say: (v) => (v < -0.33 ? 'Delgado' : v > 0.33 ? 'Grueso' : 'Natural'), onInput: set('body'), key: 'hs-body' }),
        guitar ? range({ label: 'Distorsión', value: s.player.grit, say: pct, onInput: set('grit'), key: 'hs-grit' }) : range({ label: 'Segundo músico', value: s.player.second, say: (v) => (v < 0.05 ? 'Solo' : pct(v)), onInput: set('second'), key: 'hs-second' }),
        guitar && range({ label: 'Segundo músico', value: s.player.second, say: (v) => (v < 0.05 ? 'Solo' : pct(v)), onInput: set('second'), key: 'hs-second' })),
      card('Manera de tocar', '',
        el('div', 'hs-line', segmented(VOICES, s.player.voices, (v) => { s.player.voices = v; c.touched(); if (!c.heard()) c.listen('frase'); }, 'Cuántas voces')),
        el('div', 'hs-line', segmented([[-1, '−1'], [0, 'Mejor registro'], [1, '+1']], octave - auto, (v) => { s.player.octave = Number(v) ? auto + Number(v) : null; c.touched(); }, 'Octava')),
        short ? el('div', 'hs-line', segmented([['auto', 'Cortas: automático'], ...(pizz ? [['pizz', 'Pizzicato']] : []), ['nunca', 'Todo largo']], s.player.short, (v) => { s.player.short = v; c.touched(); }, 'Notas cortas')) : el('p', 'muted', 'Este instrumento tiene una sola manera de tocar.'),
        el('p', 'muted', short ? `Las notas breves pasan a ${pizz && s.player.short === 'pizz' ? 'pizzicato' : holds ? 'golpe corto' : 'toque corto'}; las largas ${holds ? 'se ligan entre sí' : 'se dejan sonar'}.` : ''))))] };
}

/** Where the line falls on the instrument: all it reaches, where it sounds best, and the tune. */
function register(entry, pitches) {
  const [lo, hi] = [Math.min(entry.lo, ...pitches) - 1, Math.max(entry.hi, ...pitches) + 1];
  const at = (p) => `${((p - lo) / (hi - lo)) * 100}%`;
  const [a, b] = registerOf(entry);
  const bar = el('div', 'hs-register', el('i', 'reach'), el('i', 'best'), ...pitches.map((p) => { const dot = el('b', p < entry.lo || p > entry.hi ? 'out' : ''); dot.style.left = at(p); return dot; }));
  const put = (node, x, y) => { node.style.left = at(x); node.style.right = `${100 - parseFloat(at(y))}%`; };
  put(bar.children[0], entry.lo, entry.hi);
  put(bar.children[1], a, b);
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', `De ${midiToName(entry.lo)} a ${midiToName(entry.hi)}; suena mejor de ${midiToName(a)} a ${midiToName(b)}`);
  return el('div', 'hs-reg', bar, el('small', 'muted', `Alcance ${midiToName(entry.lo)}–${midiToName(entry.hi)} · mejor ${midiToName(a)}–${midiToName(b)}`));
}

// ---------- 4 · the band ----------

export function bandPanel(c) {
  const { app, s } = c;
  const { key, mode } = c.tone();
  spellChordsIn(key, mode);
  const same = (a, b) => a.root === b.root && a.quality === b.quality && (a.bass ?? null) === (b.bass ?? null);
  const chords = s.chords.map((x, i) => button(chordLabel(x), () => { s.bar = s.bar === i ? null : i; c.draw(); }, { className: 'hs-chord', pressed: s.bar === i, label: `Compás ${i + 1}: ${chordLabel(x)}. Cambiar`, key: `hs-chord-${i}` }));

  const styles = el('div', 'hs-styles', ...STYLES.map((x) => {
    const b = button('', () => {
      Object.assign(s, { style: x.id, layers: { ...layersOf(x.id), ...(s.beat && { bateria: { on: true, amount: x.on.bateria } }) }, harmony: null, take: 0 });
      if (!s.chosen && s.tune) { Object.assign(s.player, { lib: x.lead, grit: x.grit ?? 0, octave: null }); s.family = libraryEntry(x.lead).family; }
      c.draw();
      c.listen('parte');
    }, { className: 'hs-style', pressed: s.style === x.id, title: x.desc, key: `hs-style-${x.id}` });
    b.append(picture(`art/fondos/min/${x.art}.webp`, `art/fondos/${x.art}.webp`), el('strong', '', x.name), el('span', '', x.desc));
    b.style.setProperty('--c', x.color);
    return b;
  }));
  styles.dataset.keep = 'styles';

  const pickHarmony = (h) => () => { Object.assign(s, { harmonyId: h.id, chords: h.chords, edited: false, bar: null }); c.touched(); };
  const options = s.bar === null || !s.chords[s.bar] ? null : choicesFor(c.notes(), s.bar, { key, mode }).slice(0, 12);
  const harmony = card(options ? `Compás ${s.bar + 1}: ¿qué acorde?` : 'Acordes para tu melodía', 'hs-harmony',
    ...(options
      ? [el('div', 'hs-choices', ...options.map((o) => button(chordLabel(o.chord), () => { s.chords = s.chords.map((x, i) => (i === s.bar ? { ...x, ...o.chord } : x)); s.edited = true; c.touched(); }, { className: `chip${o.own ? '' : ' soft'}`, pressed: same(o.chord, s.chords[s.bar]), title: o.own ? 'De tu escala' : 'Prestado de otra escala', key: `hs-opt-${chordLabel(o.chord)}` }))), el('p', 'muted', 'Primero los que mejor sostienen lo que cantas. Los de borde discontinuo vienen de otra escala.'), button('Listo', () => { s.bar = null; c.draw(); }, { className: 'btn small', key: 'hs-bar-done' })]
      : [...s.options.map((h) => {
        const b = button('', pickHarmony(h), { className: 'hs-option', pressed: !s.edited && s.harmonyId === h.id, key: `hs-har-${h.id}` });
        b.append(el('strong', '', h.name), el('em', '', s.tune ? `${Math.round(h.match * 100)} % dentro` : ''), el('span', '', h.chords.slice(0, 8).map(chordLabel).join(' · ')), ...(s.harmonyId === h.id ? [el('small', '', h.why)] : []));
        return b;
      }), s.edited && el('p', 'muted', 'Has cambiado acordes a mano. Elige una de las tres para volver a empezar.')]));

  const style = styleOf(s.style);
  const layers = card('Tu banda', 'hs-layers', ...LAYER_IDS.map((id) => {
    const layer = s.layers[id];
    const meta = LAYERS[id];
    const useless = id === 'contra' && !s.tune;
    const name = id === 'bateria' && s.beat ? 'Tu beatbox' : id === 'armonia' ? style.names?.[s.harmony ?? style.harmony] ?? ((s.harmony ?? style.harmony) === 'piano' ? 'Piano' : 'Guitarra') : meta.name;
    const flip = button('', () => { layer.on = !layer.on; c.touched(); }, { className: 'hs-switch', pressed: layer.on, disabled: useless, label: `${name}: ${layer.on ? 'suena' : 'apagada'}`, title: meta.what, key: `hs-on-${id}` });
    flip.append(trackArt(meta.icon, 26), el('span', '', name), el('i', 'hs-dot'));
    const amount = Object.assign(document.createElement('input'), { type: 'range', min: 0.2, max: 1, step: 0.01, value: layer.amount, disabled: !layer.on || useless });
    amount.setAttribute('aria-label', `Intensidad de ${name.toLowerCase()}`);
    amount.dataset.key = `hs-amount-${id}`;
    const paint = () => amount.style.setProperty('--at', `${((amount.value - 0.2) / 0.8) * 100}%`);
    amount.addEventListener('input', () => { layer.amount = Number(amount.value); paint(); c.touchedSoft(); });
    paint();
    const line = el('div', `hs-layer${layer.on ? ' on' : ''}`, flip, amount);
    line.style.setProperty('--c', meta.color);
    return line;
  }), el('div', 'hs-line', segmented([['piano', 'Piano'], ['guitarra', style.names?.guitarra ?? 'Guitarra']], s.harmony ?? style.harmony, (v) => { s.harmony = v; c.touched(); }, 'Quién lleva los acordes'), button(s.take ? `Otra versión · ${s.take + 1}` : 'Otra versión', () => { s.take = (s.take + 1) % 12; c.draw(); c.listen('parte'); }, { className: 'btn small', icon: 'dice', title: 'Los mismos acordes y tu misma melodía, tocados de otra manera', key: 'hs-take' })));

  const full = !c.empty();
  const shift = full && s.tune ? c.shiftToSong() : 0;
  const shape = card('La canción', 'hs-shape',
    el('div', 'hs-forms', ...Object.entries(FORMS).map(([id, f]) => {
      const b = button('', () => { s.form = id; c.touched(); }, { className: 'hs-form', pressed: s.form === id, key: `hs-form-${id}` });
      b.append(el('strong', '', f.name), el('div', 'hs-parts', ...f.parts.map(([label, power]) => { const x = el('i'); x.style.setProperty('--p', String(0.25 + power * 0.75)); x.title = label; return x; })), el('span', '', f.desc));
      return b;
    })),
    textField({ label: 'Nombre', value: s.name, maxLength: 60, onChange: (v) => { s.name = v.trim() || 'Canción tarareada'; }, key: 'hs-name' }),
    checkbox({ label: 'Guardar también mi voz, en una pista silenciada', checked: s.keepVoice, onChange: (v) => { s.keepVoice = v; }, key: 'hs-keep' }),
    full && el('div', 'hs-line', select({ label: 'Si la añades a esta canción, ponla', key: 'hs-where', options: [['final', 'Al final'], ['cursor', `Donde está el cursor (compás ${Math.floor(app.playhead / 16) + 1})`], ['inicio', 'Desde el principio']], value: s.where, onChange: (v) => { s.where = v; } })),
    full && shift !== 0 && checkbox({ label: `Llevarla al tono de la canción (${shift > 0 ? '+' : '−'}${Math.abs(shift)} semitonos)`, checked: s.fitKey, onChange: (v) => { s.fitKey = v; }, key: 'hs-fit' }),
    full && Math.round(c.bpm()) !== app.project.bpm && el('p', 'muted', `Añadida aquí sonará a ${app.project.bpm} BPM, el tempo de esta canción.`));
  return { chords, body: [styles, el('div', 'hs-grid three wide', harmony, layers, shape)] };
}
