// Editing panel of «Horizonte»: the orbit pad, a card per layer and the two movements.
import { ENGINE_SPEC, SYNTHS, synthOfEngine } from '../engines.js';
import { SYNTH_PRESETS } from '../genres.js';
import { CORNERS, GRAIN_SPEC, LAYER_ENGINES, LAYER_SPEC, MOVE_SPEC, orbitGains, orbitPoint } from '../horizonte.js';
import { normalizeLayerSound, trackOf } from '../project.js';
import { ENUM_NAMES, MACROS, macroValue, ownSounds, setMacro } from '../soundlab.js';
import { CATS } from '../sounds.js';
import { clamp, midiToName } from '../util.js';
import { checkbox, draggable, el, fmt, knob, nudge, select } from './controls.js';
import { LAYER_COLORS } from './faces-fm.js';
import { details } from './operador.js';
import { specKnob } from './params.js';


const TARGETS = { filter: 'Filtro', pan: 'Paneo', level: 'Volumen', pitch: 'Afinación' };
const SHAPES = { sine: 'Onda suave', triangle: 'Triángulo', sawtooth: 'Rampa', random: 'Al azar, suave', steps: 'Al azar, a saltos' };
const octaves = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} oct`;
const semis = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} st`;

/** Name of the sound in each layer: known sounds keep theirs until something changes. */
function soundOf(app, sound) {
  if (sound.engine === 'grano') return 'Granos de un audio';
  const bare = ({ level, ...x }) => JSON.stringify(normalizeLayerSound({ ...x, level: 1, octave: 0 }));
  const own = bare(sound);
  const hit = Object.entries(SYNTH_PRESETS).find(([, p]) => p.synth.engine === sound.engine && bare(p.synth) === own);
  return hit ?? null;
}

export function layerName(app, sound) {
  const x = soundOf(app, sound);
  return Array.isArray(x) ? x[1].name : x ?? `${SYNTHS[synthOfEngine(sound.engine)].name}, a mano`;
}

export function horizontePanel(app, id) {
  const synthOf = (p) => trackOf(p, id).synth;
  const s = synthOf(app.project);
  const layerOf = (i) => (p) => synthOf(p).hz.layers[i];
  const S = (key, label, format, opts) => specKnob(app, ENGINE_SPEC.horizonte, key, label, synthOf, format, { key: `snd:${key}`, ...opts });
  const names = s.hz.layers.map((l) => layerName(app, l.sound));

  // ---------- orbit ----------

  function pad() {
    const box = el('div', 'orbit');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    path.setAttribute('viewBox', '-100 -100 200 200');
    path.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS(path.namespaceURI, 'path');
    line.setAttribute('class', 'orbit-line');
    const zone = document.createElementNS(path.namespaceURI, 'circle');
    zone.setAttribute('class', 'orbit-zone');
    path.innerHTML = '<path class="orbit-grid" d="M 0 -100 V 100 M -100 0 H 100"/>';
    path.append(zone, line);
    const dot = el('span', 'orbit-dot');
    dot.tabIndex = 0;
    dot.dataset.key = 'hz-orbit';
    dot.setAttribute('role', 'slider');
    dot.setAttribute('aria-label', 'Centro de la órbita. Flechas para moverlo entre las cuatro capas');
    const corners = s.hz.layers.map((l, i) => {
      const c = el('span', `orbit-corner${l.on ? '' : ' off'}`, el('b', '', String(i + 1)), el('i', ''));
      c.style.setProperty('--c', LAYER_COLORS[i]);
      c.dataset.corner = String(i);
      c.title = `Capa ${i + 1}: ${names[i]}`;
      return c;
    });
    const draw = () => {
      const now = synthOf(app.project);
      dot.style.left = `${(now.orbitX + 1) * 50}%`;
      dot.style.top = `${(now.orbitY + 1) * 50}%`;
      const wander = now.orbitShape === 'azar';
      zone.setAttribute('cx', now.orbitX * 100);
      zone.setAttribute('cy', now.orbitY * 100);
      zone.setAttribute('r', wander ? now.orbitSize * 100 : 0);
      line.setAttribute('d', now.orbitSize < 0.01 || wander ? '' : `M ${Array.from({ length: 65 }, (_, i) => orbitPoint(now, i / 64).map((v) => (v * 100).toFixed(1)).join(' ')).join(' L ')}`);
      const gains = orbitGains(now.orbitX, now.orbitY);
      corners.forEach((c, i) => c.style.setProperty('--v', gains[i].toFixed(2)));
      dot.setAttribute('aria-valuenow', String(Math.round(now.orbitX * 100)));
      dot.setAttribute('aria-valuetext', gains.map((g, i) => `capa ${i + 1} ${Math.round(g * 100)} %`).join(', '));
    };
    const place = (x, y) => { app.live((p) => { Object.assign(synthOf(p), { orbitX: clamp(x, -1, 1), orbitY: clamp(y, -1, 1) }); }); draw(); };
    const point = (e) => { const r = box.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1]; };
    draggable(dot, 'Mover la órbita', (m) => place(...point(m)));
    box.addEventListener('pointerdown', (e) => { if (e.target !== dot && !e.button) nudge('Mover la órbita', () => place(...point(e))); });
    dot.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Home: null }[e.key];
      if (d === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      const now = synthOf(app.project);
      nudge('Mover la órbita', () => (d ? place(now.orbitX + d[0] * 0.05, now.orbitY + d[1] * 0.05) : place(0, 0)));
    });
    box.append(path, ...corners, dot);
    draw();
    box.redraw = draw;
    return box;
  }

  function orbitGroup() {
    const area = pad();
    const choose = (key, label) => select({ label, key: `snd:${key}`, options: Object.entries(ENUM_NAMES[key]), value: s[key], onChange: (v) => app.commit(label, (p) => { synthOf(p)[key] = v; }) });
    return el('fieldset', 'group hz-orbit', el('legend', '', 'Órbita'), area, el('div', 'controls',
      S('orbitSize', 'Recorrido', fmt.pct, { after: area.redraw }), choose('orbitShape', 'Camino'), choose('orbitSync', 'Una vuelta cada'),
      s.orbitSync === 'libre' && S('orbitRate', 'Velocidad', fmt.rate, { log: true })),
    el('p', 'hint', 'Cada esquina es una capa. Arrastra el punto hacia la que quieras oír más.'));
  }

  // ---------- layers ----------

  const poolOptions = () => app.project.pool.map((x) => [x.id, x.name]);

  function soundPicker(i) {
    const { sound } = s.hz.layers[i];
    const found = soundOf(app, sound);
    const value = sound.engine === 'grano' ? 'grano' : Array.isArray(found) ? found[0] : '';
    const usable = Object.entries(SYNTH_PRESETS).filter(([, p]) => LAYER_ENGINES.includes(p.synth.engine));
    const own = ownSounds(app.ui).filter((x) => LAYER_ENGINES.includes(x.synth.engine));
    return select({
      label: `Sonido de la capa ${i + 1}`, hideLabel: true, className: 'layer-sound', key: `hz:${i}:sound`, value,
      options: [!value && ['', names[i]], ['grano', 'Granos de un audio de la canción'], own.length && { group: 'Mis sonidos', options: own.map((x) => [`my:${x.id}`, x.name]) },
        ...Object.entries(CATS).map(([cat, group]) => ({ group, options: usable.filter(([, p]) => p.cat === cat).map(([key, p]) => [key, p.name]) })).filter((g) => g.options.length)].filter(Boolean),
      onChange: (v) => {
        const from = v === 'grano' ? { engine: 'grano', sample: app.project.pool[0]?.id ?? null, attack: 0.3, release: 1.5, sustain: 1, cutoff: 9000, envAmount: 0, level: 2 } : v.startsWith('my:') ? own.find((x) => `my:${x.id}` === v)?.synth : SYNTH_PRESETS[v]?.synth;
        if (!from) return;
        app.commit('Sonido de la capa', (p) => { const l = layerOf(i)(p); l.sound = normalizeLayerSound({ ...structuredClone(from), octave: 0 }); l.on = true; });
        if (v === 'grano') { app.loadBuffers(); if (!app.project.pool.length) app.status('Los granos salen de un audio de la canción. Trae o graba uno y elígelo aquí.', 'warn'); }
        app.audition(id, 60, 0.85, 1.4);
      },
    });
  }

  function layerCard(i) {
    const l = s.hz.layers[i];
    const L = (key, label, format, opts) => specKnob(app, LAYER_SPEC, key, label, layerOf(i), format, { key: `hz:${i}:${key}`, title: `${label} de la capa ${i + 1}`, ...opts });
    const G = (key, label, format, opts) => specKnob(app, GRAIN_SPEC, key, label, (p) => layerOf(i)(p).sound, format, { key: `hz:${i}:${key}`, ...opts });
    const grains = l.sound.engine === 'grano';
    const holder = (p) => ({ synth: layerOf(i)(p).sound, fx: {} });
    const macros = grains ? [
      select({ label: 'Audio', key: `hz:${i}:sample`, options: [['', app.project.pool.length ? 'Elige un audio' : 'La canción no tiene audios'], ...poolOptions()], value: l.sound.sample ?? '', onChange: (v) => { app.commit('Audio de los granos', (p) => { layerOf(i)(p).sound.sample = v || null; }); app.loadBuffers(); } }),
      select({ label: 'Nota original', key: `hz:${i}:root`, options: Array.from({ length: 73 }, (_, n) => [n + 24, midiToName(n + 24)]), value: l.sound.root, onChange: (v) => app.commit('Nota original', (p) => { layerOf(i)(p).sound.root = Number(v); }) }),
      G('pos', 'Posición', fmt.pct), G('travel', 'Avance', fmt.pct), G('spray', 'Dispersión', fmt.pct), G('size', 'Tamaño', fmt.sec, { log: true }), G('density', 'Densidad', (v) => `${Math.round(v)}/s`), G('shimmer', 'Brillo de octava', fmt.pct),
    ] : (MACROS[l.sound.engine] ?? []).map((m, n) => knob({ label: m[0], min: 0, max: 1, value: macroValue(holder(app.project), m), def: macroValue(holder(app.project), m), format: fmt.pct, key: `hz:${i}:mac${n}`, onInput: (x) => app.live((p) => setMacro(holder(p), m, x)) }));
    const env = (key, label) => specKnob(app, { attack: [0.003, 2, 0.005], release: [0.02, 4, 0.25] }, key, label, (p) => layerOf(i)(p).sound, fmt.sec, { log: true, key: `hz:${i}:${key}` });
    const card = el('section', `layer${l.on ? '' : ' off'}`,
      el('header', 'layer-head', el('span', 'op-n', String(i + 1)), checkbox({ label: l.on ? 'Suena' : 'Apagada', checked: l.on, key: `hz:${i}:on`, onChange: (v) => app.commit(v ? 'Encender capa' : 'Apagar capa', (p) => { layerOf(i)(p).on = v; }) }), el('span', 'muted', grains ? 'Granular' : SYNTHS[synthOfEngine(l.sound.engine)].name)),
      soundPicker(i),
      el('div', 'controls', L('level', 'Nivel', fmt.pct), L('pan', 'Paneo', fmt.pan), L('cut', 'Filtro', octaves), L('octave', 'Octava', fmt.int, { round: true })),
      details(`hz${i}`, 'Más ajustes', el('div', 'controls', L('tune', 'Afinación', semis), L('delay', 'Entra a los', fmt.sec), env('attack', 'Ataque'), env('release', 'Final')), el('h4', '', grains ? 'Granos' : 'Carácter del sonido'), el('div', 'controls', ...macros)));
    card.style.setProperty('--c', LAYER_COLORS[i]);
    card.setAttribute('aria-label', `Capa ${i + 1}: ${names[i]}`);
    return card;
  }

  // ---------- movements ----------

  function moveGroup(i) {
    const where = (p) => synthOf(p).hz.moves[i];
    const m = s.hz.moves[i];
    const choose = (key, label, options) => select({ label, key: `hz:m${i}:${key}`, options: Object.entries(options), value: m[key], onChange: (v) => app.commit(label, (p) => { where(p)[key] = v; }) });
    const K = (key, label, format, opts) => specKnob(app, MOVE_SPEC, key, label, where, format, { key: `hz:m${i}:${key}`, ...opts });
    return el('fieldset', 'group', el('legend', '', `Movimiento ${i + 1}`), el('div', 'controls',
      choose('target', 'Mueve', TARGETS), choose('shape', 'Forma', SHAPES), choose('sync', 'Cada', ENUM_NAMES.orbitSync),
      m.sync === 'libre' && K('rate', 'Velocidad', fmt.rate, { log: true }), K('depth', 'Cantidad', fmt.pct),
      checkbox({ label: 'Capas cruzadas', checked: m.cross, key: `hz:m${i}:cross`, title: 'La mitad de las capas se mueve al revés que la otra mitad.', onChange: (v) => app.commit('Cruzar capas', (p) => { where(p).cross = v; }) })));
  }

  return [
    el('div', 'hz-top', orbitGroup(), el('div', 'layers', ...CORNERS.map((_, i) => layerCard(i)))),
    moveGroup(0), moveGroup(1),
    el('fieldset', 'group', el('legend', '', 'Conjunto'), el('div', 'controls', S('motion', 'Movimiento', fmt.pct), S('entry', 'Escalonado', fmt.pct))),
  ];
}
