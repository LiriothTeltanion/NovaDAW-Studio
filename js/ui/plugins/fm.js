// Windows of «Operador» and «Horizonte». Everything on the picture is a control: the six glasses hold
// the operators, the beams between them are the modulation amounts, and the rings hold the four layers.
import { asset } from '../../assets.js';
import { SYNTHS } from '../../engines.js';
import { CORNERS, hertz } from '../../horizonte.js';
import { algorithmOf, ALGORITHMS, applyAlgorithm, OP_SPEC, OPS } from '../../operador.js';
import { MACROS, macroValue } from '../../soundlab.js';
import { turnMacro } from '../../macros.js';
import { clamp } from '../../util.js';
import { routingDrawing, routingText } from '../algorithm.js';
import { button, draggable, el, fmt, knob, nudge, redraw } from '../controls.js';
import { envelopeGraph } from '../envelope.js';
import { LAYER_COLORS, light, orbitAt, ball } from '../faces-fm.js';
import { horizontePanel, layerName } from '../horizonte.js';
import { operadorPanel, pickAlgorithm } from '../operador.js';
import { cabinet } from './cabinet.js';
import { finishing } from './finish.js';
import { relief } from './relief.js';
import { registerPlugin, stage } from './window.js';

const TAU = Math.PI * 2;
const RATIOS = [0.25, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 31];
const FONT = '"Segoe UI Variable", "Segoe UI", system-ui, sans-serif';

function glow(g, color, x, y, r, alpha) {
  if (alpha <= 0.004) return;
  g.globalAlpha = Math.min(1, alpha);
  g.drawImage(light(color), x - r, y - r, r * 2, r * 2);
}

/** Picture, live canvas and controls on top; knobs to the right; keyboard and full editor below. */
function frame(id, ctx, { draw, label, hint, over, side, editor }) {
  const { app, track } = ctx;
  const picture = Object.assign(new Image(), { className: 'plugin-picture', src: asset(`art/plugins/${id}.webp`), alt: '', draggable: false });
  picture.addEventListener('load', () => ctx.redraw(), { once: true });
  picture.addEventListener('error', () => picture.remove(), { once: true });
  const screen = stage('plugin-screen', (g, w, h, st) => { if (track()?.synth) draw(g, w, h, st, track().synth, picture.complete && picture.naturalWidth ? picture : null); }, label);
  const macros = el('div', 'plugin-controls');
  const own = el('div', 'fm-side');
  const bottom = finishing(ctx, { low: track().kind === 'bass' ? 24 : 36, hint, title: 'Editor completo y efectos', editor: (t) => [el('div', `editor editor-${id}`, ...editor(app, t.id))] });
  const depth = relief(picture, { lamp: [0.5, id === 'operador' ? 0.497 : 0.4], depth: 0 });
  const pane = el('div', 'plugin-view', picture, depth?.canvas, screen.canvas, over);
  pane.addEventListener('pointermove', (e) => { const r = pane.getBoundingClientRect(); depth?.point((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
  pane.addEventListener('pointerleave', () => depth?.point(null));
  const panel = el('div', 'plugin-lower plugin-side', macros, own);
  const front = cabinet(id, ctx, panel, macros, own, Boolean(depth));
  ctx.body.append(el('div', 'plugin-front', pane, panel), bottom.node);
  return {
    canvas: screen.canvas,
    frame: (st, still) => { depth?.frame(st, SYNTHS[id].color, still); screen.frame(st); front?.frame(st, still); },
    close: () => depth?.close(),
    render() {
      const t = track();
      const macro = (m, i) => knob({ label: m[0], min: 0, max: 1, value: macroValue(t, m), def: macroValue(t, m), format: fmt.pct, key: `plug:${t.id}:${i}`, onInput: (x) => ctx.live((y) => turnMacro(y, m, x)) });
      redraw(macros, front.seat(MACROS[id].map(macro), app.panels.dock.sound.actions(t)));
      redraw(own, ...side(t));
      bottom.render();
    },
  };
}

/** Rebuilds the controls over the picture, but never under a pointer that is dragging one of them. */
function overlay(over, fill) {
  let held = false;
  let late = false;
  const draw = () => { late = held; if (!held) redraw(over, ...fill()); };
  over.addEventListener('gotpointercapture', () => { held = true; });
  over.addEventListener('lostpointercapture', () => { held = false; if (late) draw(); });
  return draw;
}

/** Control laid over the picture: dragging and arrows do the same. `at` in fractions of the picture. */
function handle(className, key, name, [x, y], { drag, keys, value, press }) {
  const n = el('div', className);
  n.tabIndex = 0;
  n.dataset.key = key;
  n.setAttribute('role', 'slider');
  n.setAttribute('aria-label', name);
  n.setAttribute('aria-valuemin', '0');
  n.setAttribute('aria-valuemax', '100');
  n.title = name;
  n.style.left = `${x * 100}%`;
  n.style.top = `${y * 100}%`;
  const say = () => { const [v, text] = value(); n.setAttribute('aria-valuenow', String(Math.round(v * 100))); n.setAttribute('aria-valuetext', text); };
  let from = null;
  n.addEventListener('pointerdown', (e) => { from = e.button ? null : value.start?.() ?? value()[0]; press?.(); });
  draggable(n, name, (m, start) => { drag(m, start, from); say(); });
  n.addEventListener('keydown', (e) => {
    const act = keys[e.key];
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    nudge(name, act);
    say();
  });
  say();
  return n;
}

// ---------- Operador ----------

/** Centre of each glass in the picture (0–1) and its radius, in widths. */
const GLASS = [[0.4992, 0.1715], [0.7142, 0.3275], [0.7142, 0.6663], [0.4992, 0.825], [0.2852, 0.6663], [0.2852, 0.3275]];
const CORE = [0.4992, 0.497];
const LENS = 0.0885;
const ASPECT = 1.5;
const BRASS = '#ffb066';
const PUSH = '#a98bff';

/** Path of the beam from one glass to another, in widths: start, bend and end. It goes round the core. */
function beam(a, b) {
  const p = ([x, y]) => [x, y / ASPECT];
  const [ca, cb, core] = [p(GLASS[a]), p(GLASS[b]), p(CORE)];
  let [mx, my] = [(ca[0] + cb[0]) / 2 - core[0], (ca[1] + cb[1]) / 2 - core[1]];
  let far = Math.hypot(mx, my);
  if (far < 0.03) { [mx, my] = [cb[1] - ca[1], ca[0] - cb[0]]; far = Math.hypot(mx, my); }
  // The way back runs beside the way there.
  const reach = Math.max(0.2, Math.min(far, 0.21)) + (a > b ? 0.045 : 0);
  const bend = [core[0] + (mx / far) * reach, core[1] + (my / far) * reach];
  const rim = (c) => { const d = Math.hypot(bend[0] - c[0], bend[1] - c[1]); return [c[0] + ((bend[0] - c[0]) / d) * LENS, c[1] + ((bend[1] - c[1]) / d) * LENS]; };
  return [rim(ca), bend, rim(cb)];
}
/** Where the loop of an operator that pushes itself sits: outside its glass. */
function loop(i) {
  const [x, y] = [GLASS[i][0], GLASS[i][1] / ASPECT];
  const out = Math.atan2(y - CORE[1] / ASPECT, x - CORE[0]) + (i === 0 || i === 3 ? 0.95 : 0);
  return [x + Math.cos(out) * LENS * 1.22, y + Math.sin(out) * LENS * 1.22];
}
const BEAMS = Array.from({ length: OPS }, (_, a) => Array.from({ length: OPS }, (__, b) => (a === b ? null : beam(a, b))));
const LOOPS = GLASS.map((_, i) => loop(i));
const middle = (a, b) => { if (a === b) return [LOOPS[a][0], LOOPS[a][1] * ASPECT]; const [s, c, e] = BEAMS[a][b]; return [(s[0] + 2 * c[0] + e[0]) / 4, ((s[1] + 2 * c[1] + e[1]) / 4) * ASPECT]; };

const WAVES = {
  seno: Math.sin, triangulo: (x) => (2 / Math.PI) * Math.asin(Math.sin(x)), sierra: (x) => 1 - 2 * ((((x / TAU) % 1) + 1) % 1), cuadrada: (x) => (Math.sin(x) >= 0 ? 0.8 : -0.8),
  media: (x) => Math.max(0, Math.sin(x)) * 1.6 - 0.6, organo: (x) => (Math.sin(x) + 0.5 * Math.sin(2 * x) + 0.3 * Math.sin(3 * x)) / 1.4, ruido: (x) => Math.sin(x * 7.3) * Math.sin(x * 3.1 + 1) * Math.sin(x * 17.7),
};

/** Level of an envelope `t` seconds into a held note: what the glass shows while the note lasts. */
function follow(env, t, stretch) {
  let from = 0;
  for (let i = 0; i < 3; i++) {
    const length = env.t[i] * (i ? stretch : 1);
    if (t < length) { const u = t / length; return from + (env.l[i] - from) * (env.l[i] > from ? 1 - (1 - u) ** 3 : u); }
    t -= length;
    from = env.l[i];
  }
  return from;
}

/** Spectrum of the live wave in a few logarithmic bands. Tables are made once per window length. */
const BANDS = 56;
const tables = new Map();
function spectrum(wave, out) {
  if (!wave) { for (let k = 0; k < BANDS; k++) out[k] *= 0.9; return; }
  const n = Math.min(1024, wave.length);
  let table = tables.get(n);
  if (!table) {
    table = { cos: new Float32Array(BANDS * n), sin: new Float32Array(BANDS * n) };
    for (let k = 0; k < BANDS; k++) for (let i = 0; i < n; i++) {
      const hz = 55 * 2 ** ((k / (BANDS - 1)) * 7.6);
      const hann = 0.5 - 0.5 * Math.cos((TAU * i) / n);
      table.cos[k * n + i] = Math.cos((TAU * hz * i) / 48000) * hann;
      table.sin[k * n + i] = Math.sin((TAU * hz * i) / 48000) * hann;
    }
    tables.set(n, table);
  }
  for (let k = 0; k < BANDS; k++) {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) { re += wave[i] * table.cos[k * n + i]; im += wave[i] * table.sin[k * n + i]; }
    const db = 20 * Math.log10((Math.hypot(re, im) * 4) / n + 1e-6);
    out[k] = Math.max(clamp((db + 66) / 60, 0, 1, 0), out[k] * 0.88);
  }
}

function drawEngine(g, w, h, st, s, art, local) {
  const { fm } = s;
  if (!fm) return;
  const { t, level } = st;
  const index = s.fmIndex ?? 1;
  const u = w; // lengths are in widths
  if (st.hit > 0.95 && local.hit <= 0.95) local.since = t;
  local.hit = st.hit;
  spectrum(st.wave, local.bands);
  g.save();
  g.lineCap = 'round';
  g.textAlign = 'center';

  // The wheels turn with the sound.
  local.turn += level * 0.02;
  if (art && local.turn) for (const [x, y, r, d] of [[0.0705, 0.1695, 0.0385, 1], [0.929, 0.1695, 0.0385, -1]]) {
    g.save();
    g.translate(x * w, y * h);
    g.beginPath();
    g.arc(0, 0, r * u, 0, TAU);
    g.clip();
    g.rotate(local.turn * d);
    g.drawImage(art, -x * w, -y * h, w, h);
    g.restore();
  }

  for (let i = 0; i < OPS; i++) {
    const { env, level: amount } = fm.ops[i];
    const held = level > 0.02 ? follow(env, t - local.since, s.fmTime ?? 1) : 0.35;
    local.power[i] = amount * held;
  }

  // Beams: thicker with the amount, light runs along them.
  g.globalCompositeOperation = 'lighter';
  for (let a = 0; a < OPS; a++) for (let b = 0; b < OPS; b++) {
    const amount = fm.mat[a][b];
    if (amount <= 0) continue;
    const push = clamp(amount * fm.ops[a].level * (0.4 + 0.6 * index), 0, 1.3, 0);
    const live = local.power[a];
    if (a === b) {
      const [x, y] = LOOPS[a];
      const r = LENS * 0.3 * u;
      for (const [width, alpha] of [[0.011, 0.1], [0.003, 0.75]]) { g.beginPath(); g.arc(x * u, y * u, r, 0, TAU); g.strokeStyle = PUSH; g.lineWidth = Math.max(1, width * u * (0.5 + push)); g.globalAlpha = alpha; g.stroke(); }
      const turn = t * 3 + a;
      glow(g, '#e6dcff', x * u + Math.cos(turn) * r, y * u + Math.sin(turn) * r, LENS * 0.2 * u, 0.5 + 0.5 * live);
      continue;
    }
    const [p, c, q] = BEAMS[a][b];
    g.beginPath();
    g.moveTo(p[0] * u, p[1] * u);
    g.quadraticCurveTo(c[0] * u, c[1] * u, q[0] * u, q[1] * u);
    g.strokeStyle = PUSH;
    g.lineWidth = u * 0.02 * (0.35 + push);
    g.globalAlpha = 0.07 + 0.1 * push + 0.12 * live * level;
    g.stroke();
    g.lineWidth = u * 0.0075 * (0.35 + push);
    g.globalAlpha = 0.22 + 0.2 * push;
    g.stroke();
    g.strokeStyle = '#efe8ff';
    g.lineWidth = Math.max(1, u * 0.0017);
    g.globalAlpha = 0.55 + 0.4 * live;
    g.stroke();
    for (let k = 0; k < 4; k++) {
      const x = (t * (0.18 + 0.4 * push) + k / 4 + a * 0.13) % 1;
      const y = 1 - x;
      glow(g, k % 2 ? '#cbb8ff' : '#ffffff', (y * y * p[0] + 2 * x * y * c[0] + x * x * q[0]) * u, (y * y * p[1] + 2 * x * y * c[1] + x * x * q[1]) * u, u * (0.008 + 0.013 * push) * (1 + 0.6 * live), (0.3 + 0.7 * push) * Math.sin(Math.PI * x) * (0.55 + 0.45 * Math.max(live, level)));
    }
  }

  // The core: spectrum of what sounds, around the algorithm.
  const [cx, cy] = [CORE[0] * w, CORE[1] * h];
  glow(g, BRASS, cx, cy, u * 0.17, 0.1 + 0.4 * level);
  for (let k = 0; k < BANDS * 2; k++) {
    const band = k < BANDS ? k : 2 * BANDS - 1 - k;
    const a = Math.PI / 2 + ((k + 0.5) / (BANDS * 2)) * TAU;
    const v = local.bands[band];
    const from = u * 0.083;
    const to = from + u * (0.003 + 0.03 * v);
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * from, cy + Math.sin(a) * from);
    g.lineTo(cx + Math.cos(a) * to, cy + Math.sin(a) * to);
    g.strokeStyle = band < BANDS * 0.42 ? BRASS : band < BANDS * 0.72 ? '#ff8fb0' : PUSH;
    g.lineWidth = u * 0.0026;
    g.globalAlpha = 0.35 + 0.65 * v;
    g.stroke();
  }

  for (let i = 0; i < OPS; i++) {
    const op = fm.ops[i];
    const heard = op.out > 0;
    const color = heard ? BRASS : PUSH;
    const [x, y] = [GLASS[i][0] * w, GLASS[i][1] * h];
    const R = LENS * u;
    const power = local.power[i];
    const bright = level > 0.02 ? power * (0.45 + 0.55 * level) : power * 0.9;
    if (heard && op.level > 0) glow(g, color, x, y, R * 2.1, 0.55 * power * level);
    g.save();
    g.beginPath();
    g.arc(x, y, R * 0.985, 0, TAU);
    g.clip();
    glow(g, color, x, y + R * 0.35, R * 1.55, 0.12 + 0.62 * bright);
    glow(g, color, x, y, R * 0.7, 0.55 * bright);
    // Its own wave, bent by whoever pushes it: this is what FM does.
    const cycles = clamp(op.fixed ? 2 : op.ratio, 0.5, 9, 1);
    const shape = WAVES[op.wave] ?? Math.sin;
    for (let pass = 0; pass < 2; pass++) {
      g.beginPath();
      for (let k = 0; k <= 110; k++) {
        const v = k / 55 - 1;
        let phase = (v + 1) * Math.PI * cycles - t * (1.1 + cycles * 0.25);
        for (let m = 0; m < OPS; m++) {
          const amount = fm.mat[m][i];
          if (amount > 0 && fm.ops[m].level > 0) phase += amount * fm.ops[m].level * index * 1.7 * Math.sin((v + 1) * Math.PI * clamp(fm.ops[m].fixed ? 2 : fm.ops[m].ratio, 0.5, 12, 1) - t * 1.7);
        }
        const py = y - shape(phase) * R * (0.06 + 0.46 * op.level * (level > 0.02 ? 0.35 + 0.65 * (power / (op.level || 1)) : 0.8)) * Math.sqrt(Math.max(0, 1 - v * v));
        k ? g.lineTo(x + v * R * 0.94, py) : g.moveTo(x + v * R * 0.94, py);
      }
      g.strokeStyle = pass ? '#fff6ea' : color;
      g.lineWidth = u * (pass ? 0.0019 : 0.0075);
      g.globalAlpha = op.level > 0 ? (pass ? 0.92 : 0.3 + 0.3 * bright) : 0.25;
      g.stroke();
    }
    g.restore();
    // Level around the rim.
    const a0 = Math.PI * 0.75;
    g.lineWidth = u * 0.0042;
    g.strokeStyle = '#ffffff';
    g.globalAlpha = 0.12;
    g.beginPath();
    g.arc(x, y, R * 0.93, a0, a0 + Math.PI * 1.5);
    g.stroke();
    if (op.level > 0.004) {
      g.strokeStyle = color;
      g.globalAlpha = 0.95;
      g.beginPath();
      g.arc(x, y, R * 0.93, a0, a0 + Math.PI * 1.5 * op.level);
      g.stroke();
      const end = a0 + Math.PI * 1.5 * op.level;
      glow(g, '#fff3df', x + Math.cos(end) * R * 0.93, y + Math.sin(end) * R * 0.93, u * 0.012, 0.95);
    }
    if (local.chosen === i) { g.strokeStyle = '#fff4e2'; g.lineWidth = u * 0.0022; g.globalAlpha = 0.9; g.beginPath(); g.arc(x, y, R * 1.005, 0, TAU); g.stroke(); }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.shadowColor = '#000';
    g.shadowBlur = 5;
    g.fillStyle = heard ? '#ffd9ae' : '#d9ccff';
    g.font = `700 ${Math.max(11, u * 0.021)}px ${FONT}`;
    g.fillText(String(i + 1), x, y - R * 0.6);
    g.fillStyle = '#ffffff';
    g.font = `600 ${Math.max(10, u * 0.0165)}px ${FONT}`;
    g.fillText(op.fixed ? `${Math.round(op.hz)} Hz` : `× ${local.ratios(op.ratio)}`, x, y + R * 0.76);
    g.shadowBlur = 0;
    g.globalCompositeOperation = 'lighter';
  }
  if (local.cable) {
    const [a, x, y] = local.cable;
    g.beginPath();
    g.moveTo(GLASS[a][0] * w, GLASS[a][1] * h);
    g.lineTo(x * w, y * h);
    g.strokeStyle = '#efe8ff';
    g.lineWidth = u * 0.004;
    g.globalAlpha = 0.9;
    g.stroke();
    glow(g, '#ffffff', x * w, y * h, u * 0.02, 1);
  }
  g.restore();
}

function buildOperador(ctx) {
  const { app, track } = ctx;
  const fmOf = () => track().synth.fm;
  const number = new Map();
  const local = {
    chosen: 0, since: 0, hit: 0, turn: 0, cable: null, power: new Float32Array(OPS), bands: new Float32Array(BANDS),
    ratios: (v) => { if (!number.has(v)) { if (number.size > 400) number.clear(); number.set(v, String(+v.toFixed(2)).replace('.', ',')); } return number.get(v); },
  };
  const over = el('div', 'fm-over');
  const near = (v, d) => { let k = 0; RATIOS.forEach((r, i) => { if (Math.abs(Math.log(r / v)) < Math.abs(Math.log(RATIOS[k] / v))) k = i; }); return RATIOS[clamp(k + d, 0, RATIOS.length - 1, 0)]; };
  const choose = (i) => { if (local.chosen !== i) { local.chosen = i; view.render(); } };
  const opText = (i) => { const op = fmOf().ops[i]; return `${op.out > 0 ? 'suena' : 'empuja'}, nivel ${fmt.pct(op.level)}, ${op.fixed ? `${Math.round(op.hz)} hercios` : `proporción ${local.ratios(op.ratio)}`}`; };

  function glass(i) {
    const set = (fn) => ctx.live((t) => fn(t.synth.fm.ops[i]));
    const size = () => over.clientWidth || 700;
    const value = () => [fmOf().ops[i].level, opText(i)];
    value.start = () => ({ ...fmOf().ops[i] });
    const tune = (d) => set((op) => { if (op.fixed) op.hz = clamp(op.hz * 2 ** (d / 12), ...OP_SPEC.hz); else op.ratio = near(op.ratio, d); });
    let cable = false;
    const n = handle('fm-lens', `fm-lens:${i}`, `Operador ${i + 1}. Arriba y abajo cambia el nivel; a los lados, la proporción`, GLASS[i], {
      value,
      drag(m, start, from) {
        if (cable) { const r = over.getBoundingClientRect(); local.cable = [i, (m.clientX - r.left) / r.width, (m.clientY - r.top) / r.height]; return; }
        const [dx, dy] = [(m.clientX - start.clientX) / size(), (start.clientY - m.clientY) / size()];
        // The first direction of the drag decides, so moving the level does not detune.
        n.dataset.axis ||= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (n.dataset.axis === 'y') set((op) => { op.level = clamp(from.level + dy * 4.5, 0, 1, 0); });
        else set((op) => { if (op.fixed) op.hz = clamp(from.hz * 2 ** (dx * 12), ...OP_SPEC.hz); else op.ratio = m.shiftKey ? clamp(from.ratio * 2 ** (dx * 4), ...OP_SPEC.ratio) : near(from.ratio, Math.round(dx * 45)); });
      },
      keys: {
        ArrowUp: () => set((op) => { op.level = clamp(op.level + 0.03, 0, 1, 0); }), ArrowDown: () => set((op) => { op.level = clamp(op.level - 0.03, 0, 1, 0); }),
        ArrowRight: () => tune(1), ArrowLeft: () => tune(-1), Enter: () => choose(i), ' ': () => choose(i),
      },
    });
    n.addEventListener('pointerdown', (e) => {
      const r = n.getBoundingClientRect();
      n.dataset.axis = '';
      // From the brass ring comes a cable; from the glass, the level and the tuning.
      cable = !e.button && Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) > r.width * 0.405;
    }, true);
    n.addEventListener('pointermove', (e) => { const r = n.getBoundingClientRect(); n.classList.toggle('rim', Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) > r.width * 0.405); });
    n.addEventListener('lostpointercapture', () => {
      const end = local.cable;
      local.cable = null;
      if (!cable || !end) { choose(i); return; }
      const to = GLASS.findIndex(([x, y]) => Math.hypot(x - end[1], (y - end[2]) / ASPECT) < LENS * 1.3);
      // After the drag has closed its own undo step.
      if (to >= 0) setTimeout(() => ctx.commit(to === i ? 'Realimentar operador' : 'Conectar operadores', (t) => { const row = t.synth.fm.mat[i]; row[to] = row[to] > 0 ? 0 : to === i ? 0.5 : 1; }));
    });
    return n;
  }

  function bead(a, b) {
    const read = () => fmOf().mat[a][b];
    const set = (v) => ctx.live((t) => { t.synth.fm.mat[a][b] = clamp(v, 0, 1, 0); });
    const draw = () => { n.style.setProperty('--v', read().toFixed(2)); n.firstChild.textContent = Math.round(read() * 100); };
    const step = (d) => () => { set(Math.max(0.01, read() + d)); draw(); };
    const cut = () => ctx.commit('Soltar conexión', (t) => { t.synth.fm.mat[a][b] = 0; });
    const n = handle('fm-bead', `fm-bead:${a}:${b}`, a === b ? `Realimentación del operador ${a + 1}. Arrastra arriba o abajo; Supr la quita` : `El operador ${a + 1} empuja a ${b + 1}. Arrastra arriba o abajo; Supr lo suelta`, middle(a, b), {
      value: () => [read(), fmt.pct(read())],
      drag: (m, start, from) => { set(Math.max(0.01, from + (start.clientY - m.clientY) / 130)); draw(); },
      keys: { ArrowUp: step(0.05), ArrowRight: step(0.05), ArrowDown: step(-0.05), ArrowLeft: step(-0.05) },
    });
    n.addEventListener('keydown', (e) => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); cut(); } });
    n.addEventListener('dblclick', cut);
    n.append(el('span'));
    draw();
    return n;
  }

  function core() {
    const fm = fmOf();
    const n = algorithmOf(fm);
    const step = (d) => () => ctx.commit('Cambiar algoritmo', (t) => applyAlgorithm(t.synth.fm, ((n ?? 1) - 1 + d + ALGORITHMS.length) % ALGORITHMS.length + 1));
    const pick = button('', () => pickAlgorithm(app, track().id), { className: 'fm-core-pick', key: 'fm-core', label: `Elegir algoritmo. ${routingText(fm)}` });
    pick.innerHTML = `${routingDrawing(fm)}<b>${n ? `Algoritmo ${n}` : 'Libre'}</b>`;
    return el('div', 'fm-core', pick, el('div', 'fm-core-steps', button('', step(-1), { className: 'fm-step', icon: 'left', key: 'fm-core-prev', label: 'Algoritmo anterior' }), button('', step(1), { className: 'fm-step', icon: 'right', key: 'fm-core-next', label: 'Algoritmo siguiente' })));
  }

  const view = frame('operador', ctx, {
    over,
    label: 'Los seis operadores en sus visores, las conexiones entre ellos y el espectro de lo que suena.',
    hint: 'En un visor: ↕ nivel · ↔ proporción (Mayús, fino). Desde su aro de latón, tira un cable hasta otro visor para conectarlos. Las cifras de los haces son la fuerza.',
    draw: (g, w, h, st, s, art) => drawEngine(g, w, h, st, s, art, local),
    editor: operadorPanel,
    side: (t) => {
      const i = local.chosen;
      const op = t.synth.fm.ops[i];
      const tabs = el('div', 'fm-tabs', ...t.synth.fm.ops.map((x, k) => button(String(k + 1), () => choose(k), { className: `fm-tab${x.out > 0 ? ' heard' : ''}`, pressed: k === i, key: `fm-tab:${k}`, label: `Operador ${k + 1}` })));
      tabs.setAttribute('role', 'group');
      tabs.setAttribute('aria-label', 'Operador elegido');
      return [tabs, el('p', 'fm-say', el('b', '', `Operador ${i + 1}`), ` ${op.out > 0 ? 'Se oye' : 'Da color'} · ${fmt.pct(op.level)} · ${op.fixed ? `${Math.round(op.hz)} Hz` : `× ${local.ratios(op.ratio)}`}`),
        el('div', `editor-operador fm-env${op.out > 0 ? '' : ' push'}`, envelopeGraph({ label: `Envolvente del operador ${i + 1}`, key: `fm-env:${i}`, get: () => fmOf().ops[i].env, set: (change) => ctx.live((x) => change(x.synth.fm.ops[i].env)) }))];
    },
  });
  const controls = overlay(over, () => {
    const beads = [];
    fmOf().mat.forEach((row, a) => row.forEach((v, b) => { if (v > 0) beads.push(bead(a, b)); }));
    return [...GLASS.map((_, i) => glass(i)), core(), ...beads];
  });
  return { frame: view.frame, close: view.close, render() { controls(); view.render(); } };
}

// ---------- Horizonte ----------

/** The rings of the picture, inside out: half width and half height, in widths and heights. */
const RINGS = [[0.339, 0.163], [0.364, 0.1825], [0.3885, 0.2035], [0.416, 0.2255]];
const EYE = [0.4985, 0.379];
const PLANETS = CORNERS.map(([x, y], i) => [EYE[0] + x * RINGS[i][0] * 0.74, EYE[1] + y * RINGS[i][1] * 0.673]);
/** The square of the orbit pad inside the innermost ring. */
const PAD = [0.235, 0.112];
const spot = new Float32Array(2);

/** A curtain of aurora: bright foot, long fading rays. Painted once per colour. */
const curtains = new Map();
function curtain(color) {
  let c = curtains.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = 24;
  c.height = 128;
  const g = c.getContext('2d');
  const up = g.createLinearGradient(0, 0, 0, 128);
  up.addColorStop(0, 'transparent');
  up.addColorStop(0.55, `color-mix(in srgb, ${color} 28%, transparent)`);
  up.addColorStop(0.9, color);
  up.addColorStop(0.95, '#fff');
  up.addColorStop(1, 'transparent');
  g.fillStyle = up;
  g.fillRect(0, 0, 24, 128);
  g.globalCompositeOperation = 'destination-in';
  const side = g.createLinearGradient(0, 0, 24, 0);
  side.addColorStop(0, 'transparent');
  side.addColorStop(0.5, '#000');
  side.addColorStop(1, 'transparent');
  g.fillStyle = side;
  g.fillRect(0, 0, 24, 128);
  curtains.set(color, c);
  return c;
}
/** Feet of the four curtains over the planet: start, bend and end. */
const FEET = [[[0.09, 0.805], [0.2, 0.75], [0.33, 0.725]], [[0.66, 0.862], [0.76, 0.84], [0.89, 0.79]], [[0.4, 0.785], [0.5, 0.755], [0.63, 0.735]], [[0.42, 0.925], [0.53, 0.9], [0.65, 0.862]]];

function drawHorizon(g, w, h, st, s, local, bpm) {
  if (!s.hz) return;
  const { t, level, wave, hit } = st;
  orbitAt(s, t * hertz(s.orbitRate, s.orbitSync, bpm), spot);
  const px = spot[0];
  const py = spot[1];
  const [cx, cy] = [EYE[0] * w, EYE[1] * h];
  g.save();
  g.lineCap = 'round';
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < CORNERS.length; i++) {
    const l = s.hz.layers[i];
    local.share[i] = l.on ? Math.sqrt(((1 + CORNERS[i][0] * px) / 2) * ((1 + CORNERS[i][1] * py) / 2)) * l.level : 0;
  }

  // Stars breathe.
  for (let i = 0; i < 26; i++) glow(g, '#dfeaff', (0.07 + ((i * 0.618) % 1) * 0.86) * w, (0.03 + ((i * 0.377) % 1) * 0.1 + (i % 3 ? 0 : 0.5)) * h, w * 0.004, 0.25 + 0.6 * Math.abs(Math.sin(t * (0.5 + (i % 5) * 0.17) + i)));

  // Dawn on the edge of the planet, then one aurora per layer: taller and brighter with its share of the sound.
  g.beginPath();
  g.moveTo(w * 0.05, h * 0.735);
  g.quadraticCurveTo(w * 0.47, h * 0.635, w * 0.948, h * 0.744);
  g.strokeStyle = '#ffc777';
  for (const [width, alpha] of [[0.03, 0.1], [0.012, 0.22], [0.0028, 0.6]]) { g.lineWidth = w * width * (0.7 + 0.6 * level); g.globalAlpha = alpha * level; g.stroke(); }
  for (let i = 0; i < FEET.length; i++) {
    const share = local.share[i];
    if (share < 0.01) continue;
    const [a, b, c] = FEET[i];
    const art = curtain(LAYER_COLORS[i]);
    for (let k = 0; k < 46; k++) {
      const u = (k + 0.5) / 46;
      const v = 1 - u;
      const sway = Math.sin(u * 9 + t * 0.7 + i * 2) * 0.007;
      const x = v * v * a[0] + 2 * u * v * b[0] + u * u * c[0] + sway;
      const y = v * v * a[1] + 2 * u * v * b[1] + u * u * c[1] + sway * 0.8;
      const live = wave ? Math.abs(wave[Math.floor(u * (wave.length - 1))]) : 0;
      const ray = 0.45 + 0.55 * Math.abs(Math.sin(u * 23 + t * 0.9 + i) * Math.sin(u * 7 - t * 0.43));
      const tall = h * (0.035 + 0.2 * share * ray * (0.35 + 0.9 * level) + 0.12 * live * share);
      g.globalAlpha = clamp((0.1 + 0.5 * level + 0.15 * hit) * (0.35 + share) * ray * Math.sin(Math.PI * u) * 1.5, 0, 0.85, 0);
      g.drawImage(art, x * w - w * 0.009, y * h - tall, w * 0.018, tall);
    }
  }

  // Each ring lights up with its layer, and sparks run along it.
  for (let i = 0; i < RINGS.length; i++) {
    const share = local.share[i];
    const [rx, ry] = [RINGS[i][0] * w, RINGS[i][1] * h];
    g.strokeStyle = LAYER_COLORS[i];
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    for (const [width, alpha] of [[0.011, 0.13], [0.0022, 0.85]]) { g.lineWidth = Math.max(1, w * width * (0.5 + share)); g.globalAlpha = alpha * (0.12 + share) * (0.6 + 0.8 * level); g.stroke(); }
    for (let k = 0; k < 3; k++) { const a = t * (0.16 + 0.05 * i) * (i % 2 ? -1 : 1) + (k * TAU) / 3 + i; glow(g, LAYER_COLORS[i], cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, w * (0.006 + 0.01 * share), 0.25 + 0.75 * share); }
  }

  // Inside: the sound itself, one ribbon per layer.
  g.save();
  g.beginPath();
  g.ellipse(cx, cy, RINGS[0][0] * w * 0.985, RINGS[0][1] * h * 0.97, 0, 0, TAU);
  g.clip();
  glow(g, '#5d7bff', cx + px * PAD[0] * w, cy + py * PAD[1] * h, w * 0.2, 0.12 + 0.3 * level);
  for (let i = 0; i < RINGS.length; i++) {
    const share = local.share[i];
    if (share < 0.01) continue;
    g.beginPath();
    for (let k = 0; k <= 120; k++) {
      const u = k / 120;
      const env = Math.sin(Math.PI * u) ** 1.4;
      const live = wave ? wave[Math.floor(u * (wave.length - 1))] * (0.7 + 0.25 * i) : 0;
      const calm = Math.sin(u * (7 + i * 3.1) + t * (0.6 + i * 0.21) + i * 1.7) * (0.02 + 0.012 * i);
      const y = cy + (calm * (1 - 0.5 * level) - clamp(live, -0.6, 0.6, 0) * 0.2 * (0.4 + share)) * env * h;
      const x = cx + (u - 0.5) * RINGS[0][0] * w * 1.95;
      k ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = LAYER_COLORS[i];
    g.lineWidth = w * 0.0085 * (0.3 + share);
    g.globalAlpha = 0.09 + 0.14 * share;
    g.stroke();
    g.lineWidth = Math.max(1, w * 0.0018);
    g.globalAlpha = 0.3 + 0.7 * share;
    g.stroke();
  }
  // Path of the orbit.
  if (s.orbitSize > 0.01 && s.orbitShape !== 'azar') {
    const [keepX, keepY] = [px, py];
    g.beginPath();
    for (let k = 0; k <= 64; k++) { orbitAt(s, k / 64, spot); const [x, y] = [cx + spot[0] * PAD[0] * w, cy + spot[1] * PAD[1] * h]; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.strokeStyle = '#dfe8ff';
    g.lineWidth = Math.max(1, w * 0.0016);
    g.globalAlpha = 0.55;
    g.stroke();
    spot[0] = keepX;
    spot[1] = keepY;
  }
  g.restore();

  const mx = cx + px * PAD[0] * w;
  const my = cy + py * PAD[1] * h;
  for (let i = 0; i < PLANETS.length; i++) {
    const share = local.share[i];
    const color = LAYER_COLORS[i];
    const { on } = s.hz.layers[i];
    const [x, y] = [PLANETS[i][0] * w, PLANETS[i][1] * h];
    const r = w * (0.02 + 0.024 * share) * (1 + 0.1 * hit * share);
    if (share > 0.01) {
      g.beginPath();
      g.moveTo(mx, my);
      g.quadraticCurveTo((mx + x) / 2, (my + y) / 2 - h * 0.03, x, y);
      g.strokeStyle = color;
      g.lineWidth = w * 0.006 * share;
      g.globalAlpha = 0.5 * share;
      g.stroke();
      glow(g, color, x, y, r * (2.6 + 1.6 * level * share), 0.3 + 0.55 * share);
    }
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = on ? 1 : 0.35;
    g.drawImage(ball(color), x - r, y - r, r * 2, r * 2);
    g.globalCompositeOperation = 'lighter';
    if (local.chosen === i) { g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(1, w * 0.0016); g.globalAlpha = 0.85; g.beginPath(); g.arc(x, y, r * 1.35, 0, TAU); g.stroke(); }
  }
  glow(g, '#cfe0ff', mx, my, w * (0.03 + 0.03 * level + 0.012 * hit), 0.9);
  glow(g, '#ffffff', mx, my, w * 0.013, 1);
  g.restore();
}

function buildHorizonte(ctx) {
  const { app, track } = ctx;
  const synth = () => track().synth;
  const local = { chosen: -1, share: new Float32Array(CORNERS.length) };
  const over = el('div', 'fm-over');

  function point() {
    const place = (x, y) => { ctx.live((t) => Object.assign(t.synth, { orbitX: clamp(x, -1, 1, 0), orbitY: clamp(y, -1, 1, 0) })); move(); };
    const from = (e) => { const r = over.getBoundingClientRect(); return [((e.clientX - r.left) / r.width - EYE[0]) / PAD[0], ((e.clientY - r.top) / r.height - EYE[1]) / PAD[1]]; };
    const by = (dx, dy) => () => place(synth().orbitX + dx * 0.05, synth().orbitY + dy * 0.05);
    const where = () => [EYE[0] + synth().orbitX * PAD[0], EYE[1] + synth().orbitY * PAD[1]];
    const n = handle('hz-point', 'hz-point', 'Centro de la órbita. Acércalo a la capa que quieras oír más', where(), {
      value: () => [(synth().orbitX + 1) / 2, `horizontal ${Math.round(synth().orbitX * 100)}, vertical ${Math.round(-synth().orbitY * 100)}`],
      drag: (m) => place(...from(m)),
      keys: { ArrowLeft: by(-1, 0), ArrowRight: by(1, 0), ArrowUp: by(0, -1), ArrowDown: by(0, 1), Home: () => place(0, 0) },
    });
    const move = () => { const [x, y] = where(); n.style.left = `${x * 100}%`; n.style.top = `${y * 100}%`; };
    // Anywhere inside the rings takes the point there and lets it be dragged on.
    const zone = el('div', 'hz-zone');
    Object.assign(zone.style, { left: `${(EYE[0] - RINGS[0][0]) * 100}%`, top: `${(EYE[1] - RINGS[0][1]) * 100}%`, width: `${RINGS[0][0] * 200}%`, height: `${RINGS[0][1] * 200}%` });
    zone.addEventListener('pointerdown', (e) => { if (!e.button) nudge('Mover la órbita', () => place(...from(e))); });
    draggable(zone, 'Mover la órbita', (m) => place(...from(m)));
    return [zone, n];
  }

  function planet(i) {
    const layer = () => synth().hz.layers[i];
    const set = (v) => ctx.live((t) => { t.synth.hz.layers[i].level = clamp(v, 0, 1, 0); });
    const n = handle('hz-planet', `hz-planet:${i}`, `Capa ${i + 1}: ${layerName(app, layer().sound)}. Arriba y abajo cambia su nivel; Intro la enciende o la apaga`, PLANETS[i], {
      value: () => [layer().level, layer().on ? fmt.pct(layer().level) : 'apagada'],
      drag: (m, start, from) => { local.chosen = i; set(from + (start.clientY - m.clientY) / 130); },
      keys: { ArrowUp: () => set(layer().level + 0.03), ArrowDown: () => set(layer().level - 0.03) },
      press: () => { local.chosen = i; },
    });
    n.style.setProperty('--c', LAYER_COLORS[i]);
    n.append(el('span', '', String(i + 1)));
    const flip = () => ctx.commit(layer().on ? 'Apagar capa' : 'Encender capa', (t) => { t.synth.hz.layers[i].on = !t.synth.hz.layers[i].on; });
    n.addEventListener('dblclick', flip);
    n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); flip(); } });
    return n;
  }

  const view = frame('horizonte', ctx, {
    over,
    label: 'Las cuatro capas en sus anillos, el punto que las mezcla y el sonido en el centro.',
    hint: 'Arrastra dentro de los anillos para mezclar las cuatro capas. En cada planeta: ↕ su nivel, doble clic lo apaga.',
    draw: (g, w, h, st, s) => drawHorizon(g, w, h, st, s, local, app.project.bpm),
    editor: horizontePanel,
    side: (t) => [el('div', 'hz-rows', ...t.synth.hz.layers.map((l, i) => {
      const flip = button(String(i + 1), () => ctx.commit(l.on ? 'Apagar capa' : 'Encender capa', (x) => { x.synth.hz.layers[i].on = !l.on; }), { className: 'hz-lamp', pressed: l.on, key: `hz-lamp:${i}`, label: `Capa ${i + 1}, ${l.on ? 'encendida' : 'apagada'}` });
      const out = el('output', '', fmt.pct(l.level));
      const range = Object.assign(document.createElement('input'), { type: 'range', min: 0, max: 1, step: 0.01, value: l.level });
      range.dataset.key = `hz-level:${i}`;
      range.setAttribute('aria-label', `Nivel de la capa ${i + 1}`);
      range.addEventListener('input', () => { nudge(`Nivel de la capa ${i + 1}`, () => ctx.live((x) => { x.synth.hz.layers[i].level = Number(range.value); })); out.textContent = fmt.pct(Number(range.value)); });
      const row = el('div', `hz-row${l.on ? '' : ' off'}`, flip, el('span', 'hz-name', layerName(app, l.sound)), out, range);
      row.style.setProperty('--c', LAYER_COLORS[i]);
      return row;
    }))],
  });
  const controls = overlay(over, () => [...point(), ...PLANETS.map((_, i) => planet(i))]);
  return { frame: view.frame, close: view.close, render() { controls(); view.render(); } };
}

const size = { width: 1180, height: 850 };
registerPlugin('operador', { title: SYNTHS.operador.name, color: SYNTHS.operador.color, ...size, build: buildOperador });
registerPlugin('horizonte', { title: SYNTHS.horizonte.name, color: SYNTHS.horizonte.color, ...size, build: buildHorizonte });
