// Everything a sound can do, in four ordered pages: its own settings, what moves what, the effects that travel
// with it and the engine that plays it. Used by the instrument windows and by the sound panel.
import { CRAFTED, CRAFT_FX_SPEC, CRAFT_SPEC, craftFxOf, craftOf, DOUBLES, ECHO_TIMES, FILTERS, isCrafted, LFO2_WAVES, MOD_FROM, MOD_TO, MOD_VIA, MODS, ROOMS, setMotor, SHAPE_OF, WARMTHS, writeCraft } from '../craft.js';
import { SYNC_IDS } from '../horizonte.js';
import { trackOf } from '../project.js';
import { ENUM_NAMES } from '../soundlab.js';
import { clamp } from '../util.js';
import { button, checkbox, el, fmt, group, iconButton, knob, segmented, select } from './controls.js';

export const PAGES = [['sonido', 'Sonido'], ['modulacion', 'Modulación'], ['efectos', 'Efectos'], ['motor', 'Motor']];
const FROM = { lfo1: ['LFO 1', '#36e0ff'], lfo2: ['LFO 2', '#8f8bff'], env: ['Envolvente 2', '#ffb45e'], fuerza: ['Fuerza', '#ff6f91'], nota: ['Altura', '#7ef0a6'], azar: ['Azar', '#d6c9ff'], rueda: ['Rueda', '#ffe27a'], presion: ['Presión', '#ff8ad4'] };
const TO = { pitch: 'Afinación', cutoff: 'Filtro', resonance: 'Resonancia', level: 'Volumen', pan: 'Paneo', shape: 'Forma' };
const FILTER_TEXT = { limpio: ['Limpio', 'El de siempre, sin color.'], escalera: ['Escalera', 'Cuatro polos, grave redondo y saturación suave.'], acido: ['Ácido', 'Chilla al subir la resonancia.'], vocal: ['Boca', 'Tres formantes: el corte recorre las vocales.'], fase: ['Fase', 'Huecos que barren el espectro, como un phaser.'] };
const LFO_TEXT = { sine: 'Seno', triangle: 'Triángulo', sawtooth: 'Sierra', square: 'Cuadrada', random: 'Azar suave', steps: 'Escalones' };
const WARM_TEXT = { cinta: 'Cinta', valvula: 'Válvula', duro: 'Dura' };
const ROOM_TEXT = { sala: 'Sala', placa: 'Placa', catedral: 'Catedral', abismo: 'Abismo', inversa: 'Inversa' };
const names = (list, text) => list.map((x) => [x, Array.isArray(text[x]) ? text[x][0] : text[x] ?? x]);

/** Tools to read and write the craft of one track. */
function hands(app, id) {
  const sound = (p) => trackOf(p, id).synth;
  const now = () => sound(app.project);
  const put = (key, value) => (p) => { const def = (key.startsWith('craft.fx.') ? CRAFT_FX_SPEC : CRAFT_SPEC)[key.split('.').at(-1)]?.[2]; writeCraft(sound(p), key, value === def ? undefined : value); };
  return {
    now, sound,
    dial(box, key, label, format, opts = {}) {
      const [min, max, def] = (box ? CRAFT_FX_SPEC : CRAFT_SPEC)[key];
      const path = `craft.${box ? 'fx.' : ''}${key}`;
      return knob({ label, min, max, def, value: (box ? craftFxOf : craftOf)(now())[key], format, key: `cr:${id}:${key}`, onInput: (x) => app.live(put(path, x)), ...opts });
    },
    pick(box, key, label, list, text) {
      return select({ label, key: `cr:${id}:${key}`, options: names(list, text), value: (box ? craftFxOf : craftOf)(now())[key], onChange: (v) => app.commit(label, (p) => { writeCraft(sound(p), `craft.${box ? 'fx.' : ''}${key}`, v); }) });
    },
    mods(label, change) { app.commit(label, (p) => { const s = sound(p); const list = change([...(s.craft?.mods ?? [])]); writeCraft(s, 'craft.mods', list.length ? list : undefined); }); },
  };
}

/** Offer to switch to the second engine, for the pages that need it. */
function invite(app, id, why) {
  return el('div', 'craft-invite', el('p', '', why), button('Pasar al sonido nuevo', () => { app.commit('Sonido nuevo', (p) => setMotor(trackOf(p, id).synth, true)); app.status('Suena con el motor nuevo. En la página «Motor» puedes volver al clásico.', 'good'); }, { className: 'btn accent', key: `craft-on:${id}` }));
}

// ---------- modulation: a patch bay whose cables can be dragged ----------

const [W, H] = [640, 264];
const jackY = (list, i) => 28 + (i * (H - 48)) / (list.length - 1);
const svg = (tag, attrs, ...children) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...children);
  return n;
};
const cable = (a, b, pull = 30) => `M ${a[0]} ${a[1]} C ${a[0] + 150} ${a[1] + pull}, ${b[0] - 150} ${b[1] + pull}, ${b[0]} ${b[1]}`;

function patchbay(app, id, h) {
  const s = h.now();
  const { mods } = craftOf(s);
  const shape = SHAPE_OF[s.engine ?? 'subtractive'];
  const ends = MOD_TO.filter((x) => x !== 'shape' || shape);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'patchbay', role: 'img', 'aria-label': mods.length ? `Conexiones: ${mods.map((m) => `${FROM[m.from][0]} mueve ${TO[m.to]}`).join(', ')}` : 'Sin conexiones todavía' });
  const from = (key) => [150, jackY(MOD_FROM, MOD_FROM.indexOf(key))];
  const to = (key) => [W - 150, jackY(ends, ends.indexOf(key))];
  const wires = svg('g', {});
  for (const [i, m] of mods.entries()) {
    if (!ends.includes(m.to)) continue;
    const d = cable(from(m.from), to(m.to), 18 + i * 9);
    const thick = 3 + Math.abs(m.amount) * 8;
    wires.append(svg('path', { d, class: 'wire-shadow', 'stroke-width': thick + 4 }), svg('path', { d, class: 'wire', stroke: FROM[m.from][1], 'stroke-width': thick }), svg('path', { d, class: `wire-flow${m.amount < 0 ? ' back' : ''}`, 'stroke-width': Math.max(1.4, thick / 3) }));
  }
  root.append(wires);
  const jack = (x, y, name, color, side, data) => {
    const on = mods.some((m) => m[side] === data);
    const g = svg('g', { class: `jack${on ? ' on' : ''}`, 'data-side': side, 'data-id': data, style: `--j:${color}` },
      svg('circle', { cx: x, cy: y, r: 15, class: 'jack-hit' }), svg('circle', { cx: x, cy: y, r: 9.5, class: 'jack-ring' }), svg('circle', { cx: x, cy: y, r: 4, class: 'jack-hole' }),
      svg('text', { x: side === 'from' ? x - 20 : x + 20, y: y + 5, 'text-anchor': side === 'from' ? 'end' : 'start' }, name));
    root.append(g);
  };
  MOD_FROM.forEach((k) => jack(...from(k), FROM[k][0], FROM[k][1], 'from', k));
  ends.forEach((k) => jack(...to(k), k === 'shape' ? shape : TO[k], '#e9e6f7', 'to', k));
  // Drag from a source to what it should move.
  root.addEventListener('pointerdown', (e) => {
    const start = e.target.closest?.('.jack');
    if (!start || e.button) return;
    e.preventDefault();
    const side = start.dataset.side;
    const at = (side === 'from' ? from : to)(start.dataset.id);
    const live = svg('path', { class: 'wire live', stroke: side === 'from' ? FROM[start.dataset.id][1] : '#fff', 'stroke-width': 5 });
    root.append(live);
    root.setPointerCapture(e.pointerId);
    const point = (m) => { const r = root.getBoundingClientRect(); return [((m.clientX - r.left) / r.width) * W, ((m.clientY - r.top) / r.height) * H]; };
    const move = (m) => { const p = point(m); live.setAttribute('d', side === 'from' ? cable(at, p) : cable(p, at)); };
    const up = (m) => {
      root.removeEventListener('pointermove', move);
      live.remove();
      const p = point(m);
      const other = side === 'from' ? ends : MOD_FROM;
      const place = side === 'from' ? to : from;
      const hit = other.map((k) => [k, Math.hypot(place(k)[0] - p[0], place(k)[1] - p[1])]).sort((a, b) => a[1] - b[1])[0];
      if (hit[1] > 60 && !(side === 'from' ? p[0] > W - 170 : p[0] < 170)) return;
      connect(app, id, h, side === 'from' ? start.dataset.id : hit[0], side === 'from' ? hit[0] : start.dataset.id);
    };
    root.addEventListener('pointermove', move);
    root.addEventListener('pointerup', up, { once: true });
  });
  return root;
}
function connect(app, id, h, from, to) {
  const list = craftOf(h.now()).mods;
  if (list.some((m) => m.from === from && m.to === to)) return app.status(`${FROM[from][0]} ya mueve ${TO[to].toLowerCase()}. Cambia su cantidad en la lista.`);
  if (list.length >= MODS) return app.status(`Caben ${MODS} conexiones. Quita una para poner otra.`, 'warn');
  h.mods('Conectar modulación', (x) => [...x, { from, to, amount: to === 'pitch' ? 0.12 : 0.35 }]);
}

function rows(app, id, h) {
  const { mods } = craftOf(h.now());
  const shape = SHAPE_OF[h.now().engine ?? 'subtractive'];
  const set = (i, change) => (x) => x.map((m, j) => (j === i ? { ...m, ...change } : m));
  return el('div', 'mod-rows', ...mods.map((m, i) => {
    const row = el('div', 'mod-row',
      select({ label: `Origen ${i + 1}`, hideLabel: true, key: `mod-f:${i}`, options: MOD_FROM.map((k) => [k, FROM[k][0]]), value: m.from, onChange: (v) => h.mods('Origen de la modulación', set(i, { from: v })) }),
      el('span', 'muted', 'mueve'),
      select({ label: `Destino ${i + 1}`, hideLabel: true, key: `mod-t:${i}`, options: MOD_TO.filter((k) => k !== 'shape' || shape).map((k) => [k, k === 'shape' ? shape : TO[k]]), value: m.to, onChange: (v) => h.mods('Destino de la modulación', set(i, { to: v })) }),
      knob({ label: 'Cantidad', min: -1, max: 1, def: 0, value: m.amount, format: (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)} %`, key: `mod-a:${i}`, onInput: (v) => app.live((p) => { const c = h.sound(p).craft; c.mods = c.mods.map((y, j) => (j === i ? { ...y, amount: clamp(v, -1, 1, 0) } : y)); }) }),
      select({ label: 'Lo abre', key: `mod-v:${i}`, options: MOD_VIA.map((k) => [k, k ? FROM[k][0] : 'Siempre']), value: m.via ?? '', onChange: (v) => h.mods('Quién abre la modulación', (x) => x.map((y, j) => { if (j !== i) return y; const { via, ...rest } = y; return v ? { ...rest, via: v } : rest; })) }),
      iconButton('trash', 'Quitar esta conexión', () => h.mods('Quitar modulación', (x) => x.filter((_, j) => j !== i)), { key: `mod-x:${i}` }));
    row.style.setProperty('--j', FROM[m.from][1]);
    return row;
  }), mods.length < MODS && button('Añadir conexión', () => connect(app, id, h, ...freePair(mods)), { className: 'btn small', icon: 'plus', key: 'mod-add' }));
}
const freePair = (mods) => { for (const from of ['lfo2', 'rueda', 'fuerza', 'presion', 'env', 'azar', 'nota', 'lfo1']) for (const to of ['cutoff', 'pan', 'level', 'pitch']) if (!mods.some((m) => m.from === from && m.to === to)) return [from, to]; return ['lfo2', 'cutoff']; };

function modulation(app, id) {
  const h = hands(app, id);
  if (!isCrafted(h.now())) return [invite(app, id, 'Aquí conectas qué mueve qué: un segundo LFO, otra envolvente, la fuerza, la rueda o la presión de tus dedos. Hace falta el sonido nuevo. El sonido cambia un poco al pasar: tiene deriva y responde más a la fuerza.')];
  const synced = craftOf(h.now()).lfo2Sync !== 'libre';
  return [
    el('div', 'patch', el('p', 'hint', 'Tira un cable de un origen a lo que quieres mover. El grosor es la cantidad.'), patchbay(app, id, h)),
    rows(app, id, h),
    group('LFO 2', [h.pick(0, 'lfo2Wave', 'Forma', LFO2_WAVES, LFO_TEXT), h.pick(0, 'lfo2Sync', 'Al compás', SYNC_IDS, ENUM_NAMES.orbitSync), !synced && h.dial(0, 'lfo2Rate', 'Velocidad', fmt.rate, { log: true }), h.dial(0, 'lfo2Fade', 'Tarda en entrar', fmt.sec)].filter(Boolean)),
    group('Envolvente 2', [h.dial(0, 'envA', 'Ataque', fmt.sec, { log: true }), h.dial(0, 'envD', 'Caída', fmt.sec, { log: true }), h.dial(0, 'envS', 'Sostenido', fmt.pct), h.dial(0, 'envR', 'Final', fmt.sec, { log: true })]),
  ];
}

// ---------- effects: four pedals ----------

function effects(app, id) {
  const h = hands(app, id);
  const fx = craftFxOf(h.now());
  const pedal = (key, name, color, note, ...controls) => {
    const on = fx[key] >= 0.005;
    const box = el('section', `fxbox${on ? ' on' : ''}`, el('header', '', el('i', 'fx-lamp'), el('h4', '', name)), el('div', 'fxbox-main', h.dial(1, key, 'Cantidad', fmt.pct)), el('div', 'fxbox-more', ...controls), el('p', 'hint', note));
    box.style.setProperty('--p', color);
    return box;
  };
  return [el('p', 'hint pedals-note', 'Viajan con el sonido: si lo guardas o lo pasas a otra pista, van con él. Suenan en este orden, antes del compresor y la mezcla.'), el('div', 'fxboxes',
    pedal('warm', 'Calor', '#ff9a4d', 'Saturación con sobremuestreo.', h.pick(1, 'warmType', 'Tipo', WARMTHS, WARM_TEXT), h.dial(1, 'warmTone', 'Brillo', fmt.pct)),
    pedal('wide', 'Conjunto', '#5fd6ff', 'Copias desafinadas a los lados.', h.dial(1, 'wideRate', 'Velocidad', fmt.rate, { log: true })),
    pedal('echo', 'Eco de cinta', '#c78bff', 'Cada repetición pierde agudos y baila.', h.pick(1, 'echoTime', 'Tiempo', ECHO_TIMES, Object.fromEntries(ECHO_TIMES.map((x) => [x, x.endsWith('.') ? `${x.slice(0, -1)} con puntillo` : x]))), h.dial(1, 'echoBack', 'Repeticiones', fmt.pct), h.dial(1, 'echoTone', 'Brillo', fmt.pct), h.dial(1, 'echoWow', 'Baile', fmt.pct)),
    pedal('room', 'Espacio', '#7ef0c8', 'Reverberación con primeras reflexiones.', h.pick(1, 'roomType', 'Lugar', ROOMS, ROOM_TEXT), h.dial(1, 'roomSize', 'Duración', fmt.sec, { log: true }), h.dial(1, 'roomTone', 'Brillo', fmt.pct))), group('Al final', [h.dial(1, 'out', 'Salida', fmt.db)])];
}

// ---------- engine ----------

function curve(kind) {
  const f = { limpio: (x) => (x < 0.55 ? 0.62 : Math.max(0, 0.62 - (x - 0.55) * 1.6)), escalera: (x) => (x < 0.5 ? 0.55 + Math.exp(-(((x - 0.5) * 12) ** 2)) * 0.25 : Math.max(0, 0.8 - (x - 0.5) * 4)), acido: (x) => (x < 0.5 ? 0.35 : 0) + Math.exp(-(((x - 0.5) * 16) ** 2)) * 0.62 + (x >= 0.5 ? Math.max(0, 0.35 - (x - 0.5) * 3) : 0), vocal: (x) => 0.12 + [0.25, 0.48, 0.74].reduce((a, c, i) => a + Math.exp(-(((x - c) * 18) ** 2)) * (0.75 - i * 0.17), 0), fase: (x) => 0.42 + Math.cos(x * 24) * 0.34 }[kind];
  return svg('svg', { viewBox: '0 0 100 44', preserveAspectRatio: 'none', class: 'filter-curve', 'aria-hidden': 'true' }, svg('path', { d: `M ${Array.from({ length: 51 }, (_, i) => `${i * 2} ${(41 - f(i / 50) * 38).toFixed(1)}`).join(' L ')}` }));
}
function motor(app, id) {
  const h = hands(app, id);
  const s = h.now();
  const on = isCrafted(s);
  const c = craftOf(s);
  const engine = s.engine ?? 'subtractive';
  const strings = ['guitar', 'pluck'].includes(engine);
  const choice = segmented([[1, 'Clásico', null, 'Suena como en las versiones anteriores'], [2, 'Nuevo', null, 'Notas vivas, filtros y modulación']], on ? 2 : 1, (v) => app.commit(v === 2 ? 'Sonido nuevo' : 'Sonido clásico', (p) => setMotor(h.sound(p), v === 2)), 'Motor del sonido');
  const head = el('section', 'motor-head', choice, el('p', 'hint', on ? 'Nuevo: cada nota sale un poco distinta, tocar más fuerte abre el brillo y el filtro satura sin aristas. Volver al clásico borra lo que hayas puesto en esta página y en «Modulación»; deshacer lo devuelve.' : 'Clásico: suena igual que siempre. El nuevo añade deriva, filtros con carácter, modulación y respuesta de los dedos. Tus canciones no cambian solas: lo eliges tú, sonido a sonido.'));
  if (!on) return [head];
  const hasFilter = !strings && engine !== 'vocal';
  const filters = hasFilter && el('div', 'filters', ...FILTERS.map((f) => { const b = button('', () => app.commit('Filtro', (p) => writeCraft(h.sound(p), 'craft.filter', f === 'limpio' ? undefined : f)), { className: 'filter-card', pressed: c.filter === f, key: `flt:${f}`, label: `${FILTER_TEXT[f][0]}. ${FILTER_TEXT[f][1]}` }); b.append(curve(f), el('b', '', FILTER_TEXT[f][0]), el('small', '', FILTER_TEXT[f][1])); return b; }));
  return [head, filters && el('section', 'group-box', el('h4', '', 'Carácter del filtro'), filters),
    group('Vida', [h.dial(0, 'drift', 'Deriva', fmt.pct), h.dial(0, 'velTone', 'Fuerza y brillo', fmt.pct), hasFilter && h.dial(0, 'track', 'Filtro y teclado', fmt.pct), hasFilter && h.dial(0, 'push', 'Empuje al filtro', fmt.pct), strings && h.dial(0, 'body', 'Caja', fmt.pct)].filter(Boolean)),
    group('Voces', [DOUBLES.includes(engine) && h.dial(0, 'uni', 'Copias', fmt.int, { round: true }), DOUBLES.includes(engine) && h.dial(0, 'uniWide', 'Apertura', fmt.pct), h.dial(0, 'glide', 'Deslizar', fmt.sec), checkbox({ label: 'Una sola voz', checked: c.solo, key: 'cr:solo', title: 'Cada nota corta la anterior, como un sinte monofónico.', onChange: (v) => app.commit('Una sola voz', (p) => writeCraft(h.sound(p), 'craft.solo', v || undefined)) })].filter(Boolean)),
    group('Manos', [h.dial(0, 'wheel', 'Rueda', fmt.pct), h.dial(0, 'press', 'Presión', fmt.pct)])];
}

/** The page of a track: `own` gives the controls that belong to the instrument. */
export function craftPage(app, t, page, own) {
  if (page === 'modulacion') return modulation(app, t.id);
  if (page === 'efectos') return effects(app, t.id);
  if (page === 'motor') return motor(app, t.id);
  return [el('div', 'groups', ...own())];
}
/** Pages this track can use. Recordings keep to their own engine: they only take the effects. */
export const pagesOf = (t) => (CRAFTED.includes(t.synth.engine ?? 'subtractive') ? PAGES : PAGES.filter(([id]) => ['sonido', 'efectos'].includes(id)));
/** Tabs and the chosen page. `state.page` remembers it. */
export function craftTabs(app, t, state, own, change) {
  const pages = pagesOf(t);
  const page = pages.some(([id]) => id === state.page) ? state.page : 'sonido';
  return [segmented(pages, page, (v) => { state.page = v; change(); }, 'Página de ajustes'), el('div', `craft-page page-${page}`, ...craftPage(app, t, page, own))];
}
