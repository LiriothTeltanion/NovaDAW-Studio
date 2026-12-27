// Editing panel of «Operador»: how the operators connect, one strip per operator with its envelope,
// and the routing matrix for those who want to connect them by hand.
import { ENGINE_SPEC } from '../engines.js';
import { algorithmOf, ALGORITHMS, applyAlgorithm, OP_SPEC, OP_WAVES, OPS, PITCH_RANGE } from '../operador.js';
import { ENUM_NAMES } from '../soundlab.js';
import { trackOf } from '../project.js';
import { clamp } from '../util.js';
import { button, dialog, draggable, el, fmt, nudge, select } from './controls.js';
import { algorithmDrawing, routingDrawing, routingText } from './algorithm.js';
import { envelopeGraph } from './envelope.js';
import { specKnob } from './params.js';

const WAVE_NAMES = { seno: 'Seno', triangulo: 'Triángulo', sierra: 'Sierra', cuadrada: 'Cuadrada', media: 'Medio seno', organo: 'Órgano', ruido: 'Ruido' };
const CURVES = [['lin', 'Curva recta'], ['exp', 'Curva suave']];
const semis = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} st`;
const signed = (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)} %`;
const tidy = (v) => String(+v.toFixed(3));
const NOTES = ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const note = (v) => `${NOTES[Math.round(v) % 12]} ${Math.floor(Math.round(v) / 12) - 1}`;

/** Which folded parts are open; kept while the app is open, so a redraw does not close them. */
const opened = new Set();
export function details(key, title, ...children) {
  const d = el('details', 'more', el('summary', '', title), ...children);
  d.open = opened.has(key);
  d.firstChild.dataset.key = `more:${key}`;
  d.addEventListener('toggle', () => (d.open ? opened.add(key) : opened.delete(key)));
  return d;
}

/** Window with the 32 algorithms, for the synth of track `id`. */
export function pickAlgorithm(app, id) {
  const fmOf = (p) => trackOf(p, id).synth.fm;
  const fm = fmOf(app.project);
  const now = algorithmOf(fm);
  const d = dialog('Elegir algoritmo', [
    el('p', 'hint', 'Los operadores de abajo se oyen; los de arriba les dan color. Tus niveles, afinaciones y envolventes se conservan.'),
    el('div', 'alg-grid', ...ALGORITHMS.map((_, i) => {
      const b = button('', () => { d.close(); app.commit(`Algoritmo ${i + 1}`, (p) => applyAlgorithm(fmOf(p), i + 1)); app.audition(id, 60, 0.85, 0.7); }, { className: 'alg-pick', pressed: now === i + 1, label: `Algoritmo ${i + 1}: suenan ${ALGORITHMS[i].carriers.map((x) => x + 1).join(', ')}` });
      b.innerHTML = `${algorithmDrawing(i + 1)}<span class="alg-n">${i + 1}</span>`;
      return b;
    })),
  ], { className: 'wide' });
  d.node.querySelector('[aria-pressed="true"]')?.focus();
}

/** Panel for the synth of track `id`. */
export function operadorPanel(app, id) {
  const synthOf = (p) => trackOf(p, id).synth;
  const fmOf = (p) => synthOf(p).fm;
  const opOf = (i) => (p) => fmOf(p).ops[i];
  const fm = fmOf(app.project);
  const heard = (i) => fm.ops[i].out > 0;
  const live = (i) => fm.ops[i].level > 0;

  // ---------- routing ----------

  function routing() {
    const n = algorithmOf(fm);
    const art = el('div', 'fm-chart');
    art.innerHTML = routingDrawing(fm);
    art.setAttribute('role', 'img');
    art.setAttribute('aria-label', routingText(fm));
    const step = (d) => app.commit('Cambiar algoritmo', (p) => applyAlgorithm(fmOf(p), ((n ?? 1) - 1 + d + ALGORITHMS.length) % ALGORITHMS.length + 1));
    return el('fieldset', 'group fm-routing', el('legend', '', n ? `Algoritmo ${n}` : 'Conexiones libres'), art,
      el('div', 'row-wrap', button('Anterior', () => step(-1), { className: 'btn small', key: 'fm-prev' }), button('Elegir…', () => pickAlgorithm(app, id), { className: 'btn small accent', key: 'fm-pick' }), button('Siguiente', () => step(1), { className: 'btn small', key: 'fm-next' })),
      details('matrix', 'Conectar a mano', el('p', 'hint', 'Cada fila empuja a las columnas. Pulsa para conectar o soltar; arrastra arriba o abajo para la fuerza.'), matrix()));
  }

  function matrix() {
    const cell = (from, to) => {
      const out = to === OPS;
      const read = () => (out ? fmOf(app.project).ops[from].out : fmOf(app.project).mat[from][to]);
      const name = out ? `Salida del operador ${from + 1}` : from === to ? `Realimentación del operador ${from + 1}` : `Operador ${from + 1} empuja a ${to + 1}`;
      const b = el('div', `mx-cell${out ? ' out' : from === to ? ' self' : ''}`);
      const label = el('span', '');
      b.tabIndex = 0;
      b.dataset.key = `mx:${from}:${to}`;
      b.setAttribute('role', 'slider');
      b.setAttribute('aria-label', name);
      b.setAttribute('aria-valuemin', '0');
      b.setAttribute('aria-valuemax', '100');
      b.title = name;
      b.append(label);
      const draw = () => {
        const v = read();
        b.style.setProperty('--v', v.toFixed(2));
        b.classList.toggle('on', v > 0);
        label.textContent = v > 0 ? Math.round(v * 100) : '';
        b.setAttribute('aria-valuenow', String(Math.round(v * 100)));
        b.setAttribute('aria-valuetext', v > 0 ? fmt.pct(v) : 'Sin conectar');
      };
      const write = (v) => {
        app.live((p) => { const x = clamp(v, 0, 1); if (out) fmOf(p).ops[from].out = x; else fmOf(p).mat[from][to] = x; });
        draw();
      };
      let start = 0;
      b.addEventListener('pointerdown', () => { start = read(); b.dataset.moved = ''; });
      draggable(b, name, (m, from0) => write(start + (from0.clientY - m.clientY) / 120));
      const toggle = () => app.commit(read() > 0 ? 'Soltar conexión' : 'Conectar operadores', (p) => { const v = read() > 0 ? 0 : from === to ? 0.5 : 1; if (out) fmOf(p).ops[from].out = v; else fmOf(p).mat[from][to] = v; });
      b.addEventListener('click', () => { if (!b.dataset.moved) toggle(); });
      b.addEventListener('keydown', (e) => {
        const move = { ArrowUp: 0.05, ArrowDown: -0.05 }[e.key];
        const side = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (e.key === 'Enter' || e.key === ' ') toggle();
        else if (move) nudge(name, () => write(read() + move));
        else if (side) b.parentElement.querySelector(`[data-key="mx:${from}:${to + side}"]`)?.focus();
        else return;
        e.preventDefault();
        e.stopPropagation();
      });
      draw();
      return b;
    };
    const head = [el('span', 'mx-head'), ...fm.ops.map((_, i) => el('span', 'mx-head', String(i + 1))), el('span', 'mx-head', 'Sale')];
    const grid = el('div', 'mx', ...head, ...fm.ops.flatMap((_, a) => [el('span', 'mx-head', String(a + 1)), ...Array.from({ length: OPS + 1 }, (__, b) => cell(a, b))]));
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Matriz de conexiones');
    return grid;
  }

  // ---------- operators ----------

  /** Exact tuning: arrows go from one whole ratio to the next, typing takes any number. */
  function tuning(i) {
    const op = fm.ops[i];
    const [key, unit] = op.fixed ? ['hz', 'Hz'] : ['ratio', '×'];
    const [min, max] = OP_SPEC[key];
    const input = document.createElement('input');
    Object.assign(input, { type: 'text', inputMode: 'decimal', className: 'text', value: tidy(op[key]).replace('.', ',') });
    input.dataset.key = `op:${i}:tune`;
    input.setAttribute('aria-label', op.fixed ? `Frecuencia del operador ${i + 1}, en hercios` : `Proporción del operador ${i + 1} respecto a la nota`);
    const set = (v) => app.commit('Afinar operador', (p) => { fmOf(p).ops[i][key] = clamp(v, min, max, op[key]); });
    input.addEventListener('change', () => set(Number(input.value.replace(',', '.'))));
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') return input.blur();
      const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      if (op.fixed) return set(op.hz * 2 ** (d / 12));
      const v = op.ratio;
      set(d > 0 ? (v < 1 ? Math.min(1, v * 2) : Math.floor(v) + 1) : v <= 1 ? v / 2 : Math.ceil(v) - 1);
    });
    return el('label', 'op-tune', el('span', '', op.fixed ? 'Fija' : 'Proporción'), input, el('span', 'muted', unit));
  }

  function strip(i) {
    const op = fm.ops[i];
    const K = (key, label, format, opts) => specKnob(app, OP_SPEC, key, label, opOf(i), format, { key: `op:${i}:${key}`, title: `${label} del operador ${i + 1}`, ...opts });
    const to = fm.mat[i].map((v, b) => (v > 0 && b !== i ? b + 1 : 0)).filter(Boolean);
    const role = !live(i) ? 'En silencio' : [heard(i) && 'Suena', to.length && `Empuja a ${to.join(', ')}`].filter(Boolean).join(' · ') || 'Sin conectar';
    const box = el('section', `op${heard(i) ? ' heard' : ''}${live(i) ? '' : ' silent'}`,
      el('header', 'op-head', el('span', 'op-n', String(i + 1)), el('span', 'op-role', role)),
      envelopeGraph({ label: `Envolvente del operador ${i + 1}`, key: `op:${i}:env`, get: () => opOf(i)(app.project).env, set: (change) => app.live((p) => change(opOf(i)(p).env)) }),
      el('div', 'op-main', K('level', heard(i) ? 'Volumen' : 'Empuje', fmt.pct), tuning(i)),
      details(`op${i}`, 'Más ajustes', el('div', 'controls',
        select({ label: 'Onda', key: `op:${i}:wave`, options: OP_WAVES.map((w) => [w, WAVE_NAMES[w]]), value: op.wave, onChange: (v) => app.commit('Onda del operador', (p) => { opOf(i)(p).wave = v; }) }),
        select({ label: 'Afinación', key: `op:${i}:fixed`, options: [['no', 'Sigue a la nota'], ['yes', 'Frecuencia fija']], value: op.fixed ? 'yes' : 'no', onChange: (v) => app.commit('Afinación del operador', (p) => { opOf(i)(p).fixed = v === 'yes'; }) }),
        K('fine', 'Fino', fmt.cents), K('vel', 'Fuerza al tocar', fmt.pct), K('ams', 'Le llega el LFO', fmt.pct), K('pan', 'Paneo', fmt.pan), K('rate', 'Agudos más cortos', fmt.pct),
        K('kbp', 'Nota central', note, { round: true }), K('kl', 'Nivel en graves', signed), K('kr', 'Nivel en agudos', signed),
        select({ label: 'Hacia los graves', key: `op:${i}:klc`, options: CURVES, value: op.klc, onChange: (v) => app.commit('Curva de teclado', (p) => { opOf(i)(p).klc = v; }) }),
        select({ label: 'Hacia los agudos', key: `op:${i}:krc`, options: CURVES, value: op.krc, onChange: (v) => app.commit('Curva de teclado', (p) => { opOf(i)(p).krc = v; }) }))));
    box.setAttribute('aria-label', `Operador ${i + 1}: ${role}`);
    return box;
  }

  // ---------- the whole instrument ----------

  const spec = ENGINE_SPEC.operador;
  const S = (key, label, format, opts) => specKnob(app, spec, key, label, synthOf, format, { key: `snd:${key}`, ...opts });
  const strips = el('div', 'ops', ...fm.ops.map((_, i) => strip(i)));
  return [
    // Brightness, metal and length are the big macros of the header: here goes the rest.
    el('div', 'fm-top', routing(), el('fieldset', 'group fm-shape', el('legend', '', 'Conjunto'), el('div', 'controls',
      S('fmFeedback', 'Realimentación', fmt.pct), S('voices', 'Voces apiladas', fmt.int, { round: true }), S('spread', 'Apertura', fmt.pct)),
    el('h4', '', 'Vibrato y temblor de los operadores'), el('div', 'controls',
      select({ label: 'Forma', key: 'snd:fmWave', options: Object.entries(ENUM_NAMES.fmWave), value: synthOf(app.project).fmWave, onChange: (v) => app.commit('Forma del LFO', (p) => { synthOf(p).fmWave = v; }) }),
      S('fmVib', 'Vibrato', fmt.cents), S('fmTrem', 'Temblor', fmt.pct), S('fmRate', 'Velocidad', fmt.rate, { log: true }), S('fmDelay', 'Entra a los', fmt.sec)),
    details('fmpitch', 'Curva de tono', el('p', 'hint', 'Mueve la afinación de todos los operadores. En el centro no cambia nada.'),
      envelopeGraph({ label: 'Curva de tono', key: 'fm:pitch', range: [-PITCH_RANGE, PITCH_RANGE], format: semis, get: () => fmOf(app.project).pitch, set: (change) => app.live((p) => change(fmOf(p).pitch)) })))),
    strips,
  ];
}
