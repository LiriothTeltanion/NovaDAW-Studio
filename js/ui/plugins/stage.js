// The window of a recorded instrument: it stands on a stage, and where it stands is how it sounds.
import { playersOf, seatsOf } from '../../audio/phrasing.js';
import { spansAt } from '../../audio/sequencer.js';
import { ENGINE_SPEC } from '../../engines.js';
import { libraryEntry, openInstrument, warmUp, zonesOf } from '../../library/bank.js';
import { SYNTH_SPEC } from '../../project.js';
import { depthOf, walk } from '../../seat.js';
import { clamp, isBlackKey } from '../../util.js';
import { button, edit, el, fmt, group, redraw } from '../controls.js';
import { mixerKnob, specKnob } from '../params.js';
import { figure, figureOf } from './figures.js';
import { wideKeys } from './parts.js';
import { dust, glow, light, makeCanvas, photoStage, still, TAU } from './scene.js';
import { articulationButtons, neck, pedalBoard, strengthCurve } from './stage-parts.js';
import { registerPlugin } from './window.js';

/** Stage of each family: colour of its light, height where the floor begins (0–1), nearest place that the buttons leave free, and how much the floor mirrors. */
const STAGES = {
  cuerdas: { color: '#ffc26b', floor: 0.6, mirror: 0.24 }, maderas: { color: '#cfe08a', floor: 0.58, mirror: 0.24 }, metales: { color: '#ffc04d', floor: 0.57, mirror: 0.42 },
  teclas: { color: '#8fb4ff', floor: 0.63, mirror: 0.3 }, guitarras: { color: '#ff7a55', floor: 0.55, mirror: 0.06 }, bajos: { color: '#5fb2ff', floor: 0.755, near: 0.885, mirror: 0.18 },
  laminas: { color: '#5fe6d0', floor: 0.57, mirror: 0.3 }, percusion: { color: '#ffb070', floor: 0.54, mirror: 0.3 }, mundo: { color: '#ffb469', floor: 0.56, mirror: 0.2 },
};
const NEAR = 0.945;
/** Instruments a player holds: here they rest on a stand. [stands, how high (0–1 of the whole)] */
const HELD = { violin: 1, viola: 1, violines: 3, violas: 3, trompeta: 1, trombon: 1, trompa: 1, 'saxo-alto': 1, ocarina: 1, kalimba: 1, erhu: 1, glockenspiel: 2 };
const ZONE_COLORS = ['#ffd37a', '#7fd8ff', '#ff9fb2', '#9fe8a8', '#c9a8ff', '#ffb27a'];
const TABS = [['tocar', 'Tocar', 'note'], ['sonido', 'Sonido', 'gear'], ['pedales', 'Pedales', 'bolt']];
const ORCHESTRA = new Set(['cuerdas', 'maderas', 'metales', 'percusion']);

/** The instrument with its stand, its light and its shade, painted once. */
function actor(id, tint) {
  const f = figure(id);
  if (!f) return null;
  const H = 620;
  const stands = HELD[id] ?? 0;
  const tall = stands ? 0.74 : 1;
  const h = H * tall;
  const w = Math.max(h * f.ratio, stands ? H * 0.34 : 0) + 24;
  const make = (paint) => { const c = makeCanvas(w, H); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; paint(g); return c; };
  const metal = (g, x0, y0, x1, y1, width) => {
    for (const [ink, k, off] of [['#0b0b0e', 1, 0], ['#3c3e46', 0.62, 0], ['#a9adb8', 0.18, -0.12]]) {
      g.strokeStyle = ink;
      g.lineWidth = width * k;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x0 + off * width, y0);
      g.lineTo(x1 + off * width, y1);
      g.stroke();
    }
  };
  const plain = make((g) => {
    for (let i = 0; i < stands; i++) {
      const x = w / 2 + (i - (stands - 1) / 2) * ((h * f.ratio) / stands) * (stands === 2 ? 1.3 : 1);
      const foot = Math.min(H * 0.11, (h * f.ratio) / stands / 2 + 18);
      metal(g, x, h * 0.55, x, H - 34, 9);
      for (const d of [-1, 0.25, 1]) metal(g, x, H - 58, x + foot * d, H - 5, 7);
      metal(g, x - 16, h * 0.9, x + 16, h * 0.9, 8);
    }
    g.drawImage(f.canvas, (w - h * f.ratio) / 2, 0, h * f.ratio, h);
    // The light of the room falls on it: its colour from above without greying the blacks, and shade near the floor.
    const outline = makeCanvas(w, H);
    outline.getContext('2d').drawImage(g.canvas, 0, 0);
    for (const [mode, top, end] of [['soft-light', `${tint}70`, `${tint}00`], ['multiply', '#ffffff00', 'rgba(20, 14, 26, 0.62)']]) {
      const shade = g.createLinearGradient(0, 0, 0, H);
      shade.addColorStop(0.1, top);
      shade.addColorStop(1, end);
      g.globalCompositeOperation = mode;
      g.fillStyle = shade;
      g.fillRect(0, 0, w, H);
    }
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(outline, 0, 0);
  });
  const lit = make((g) => {
    g.drawImage(plain, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = tint;
    g.globalAlpha = 0.35;
    g.fillRect(0, 0, w, H);
  });
  const mirror = make((g) => {
    g.save();
    g.translate(0, H);
    g.scale(1, -1);
    g.filter = 'blur(3px)';
    g.drawImage(plain, 0, 0);
    g.restore();
    g.globalCompositeOperation = 'destination-in';
    const fade = g.createLinearGradient(0, 0, 0, H * 0.55);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, 'transparent');
    g.fillStyle = fade;
    g.fillRect(0, 0, w, H);
  });
  return { plain, lit, mirror, ratio: w / H, tall: f.tall / tall };
}

function build(ctx) {
  const { app, node, track } = ctx;
  const memory = (app.ui.stageFace ??= {});
  const view = { tab: memory.tab ?? 'tocar', lib: null, art: null, figure: null, stage: STAGES.cuerdas, actor: null, range: '', layers: [], hot: '', hit: [], drag: false, neckOn: true };
  const kept = new Map(); // last setting of each pedal
  const look = { pan: 0, depth: 0.2, two: 0 }; // where the picture is now: it walks to where the song says

  // ---------- the stage ----------

  const shot = photoStage({ className: 'hall-photo', draw });
  const { canvas, scene } = shot;
  let beam = null;

  const foot = (depth) => { const near = view.stage.near ?? NEAR; return near + (view.stage.floor + 0.045 - near) * depth; };
  const size = (depth) => 0.66 - 0.27 * depth;
  const reach = (depth) => 0.36 - 0.12 * depth;

  /** The cone of the spotlight, baked: it only moves and stretches. */
  function cone(color) {
    const c = makeCanvas(256, 256);
    const g = c.getContext('2d');
    g.filter = 'blur(7px)';
    const r = g.createLinearGradient(0, 0, 0, 256);
    r.addColorStop(0, `${color}66`);
    r.addColorStop(1, `${color}10`);
    g.fillStyle = r;
    g.beginPath();
    g.moveTo(112, -10);
    g.lineTo(144, -10);
    g.lineTo(238, 250);
    g.lineTo(18, 250);
    g.fill();
    return c;
  }

  function player(g, sc, state, pan, depth, alpha, flip) {
    const a = view.actor;
    const [spotX, y] = sc.at(0.5 + pan * reach(depth), foot(depth));
    const h = size(depth) * a.tall * sc.box.h;
    const w = h * a.ratio;
    const x = clamp(spotX, w * 0.46, sc.w - w * 0.46, sc.w / 2); // a wide section never leaves the picture
    const e = still(app) ? 0 : state.level;
    const { color, mirror } = view.stage;
    // Shadow and light on the floor
    g.globalAlpha = 0.8 * alpha;
    g.drawImage(light('#000000'), x - w * 0.62, y - w * 0.13, w * 1.24, w * 0.26);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'lighter';
    glow(g, x, y, w * 1.25, w * 0.3, color, (0.14 + e * 0.5) * alpha);
    if (e > 0.02) glow(g, x, y - h * 0.5, h * 0.62, h * 0.62, color, e * 0.42 * alpha);
    for (const born of view.hit) {
      const age = state.t - born;
      if (age > 1.1) continue;
      g.globalAlpha = (1 - age / 1.1) ** 2 * 0.6 * alpha;
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(x, y, w * (0.4 + age * 1.1), w * (0.09 + age * 0.24), 0, 0, TAU);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    const sway = Math.sin(state.t * 2.1 + (flip ? 1.7 : 0)) * e * 0.014;
    g.save();
    g.translate(x, y);
    g.globalAlpha = mirror * alpha;
    g.save();
    g.scale(flip ? -1 : 1, 1);
    g.drawImage(a.mirror, -w / 2, -h * 0.012, w, h);
    g.restore();
    g.rotate(sway);
    g.scale((flip ? -1 : 1) * (1 - e * 0.006), 1 + e * 0.012);
    g.globalAlpha = alpha;
    g.drawImage(a.plain, -w / 2, -h, w, h);
    const lift = Math.min(1, e * 0.75 + state.hit * 0.25 + (view.drag ? 0.18 : 0));
    if (lift > 0.01 && !still(app)) {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = lift * 0.55 * alpha;
      g.drawImage(a.lit, -w / 2, -h, w, h);
    }
    g.restore();
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    return [x, y, w, h];
  }

  function draw(g, sc, state) {
    const t = track();
    const { mixer, synth } = t;
    const frozen = still(app);
    const walkTo = (key, to) => { look[key] = frozen || Math.abs(to - look[key]) < 0.002 ? to : look[key] + (to - look[key]) * (view.drag ? 0.5 : 0.16); };
    walkTo('pan', mixer.pan);
    walkTo('depth', depthOf(mixer));
    walkTo('two', synth.double ?? 0);
    if (state.hit > 0.98 && !(state.t - (view.hit.at(-1) ?? -9) < 0.12)) view.hit = [...view.hit.slice(-3), state.t];
    const { color } = view.stage;
    beam ??= cone(color);
    const [x, y] = sc.at(0.5 + look.pan * reach(look.depth), foot(look.depth));
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5 + (frozen ? 0 : state.level * 0.5);
    const wide = sc.box.w * (0.42 - 0.1 * look.depth);
    g.drawImage(beam, x - wide / 2, -8, wide, y + 24);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    if (view.actor) {
      // The rest of the section sits further back, each one in the chair where it sounds.
      seatsOf(synth.seccion ?? 0).forEach((seat, i, all) => player(g, sc, state, clamp(look.pan + seat, -1.12, 1.12, 0), Math.min(1, look.depth + 0.16 + 0.1 * ((all.length - 1 - i) >> 1)), 0.78, i % 2 === 0));
      if (look.two > 0.01) {
        // The engine opens the two players to both sides of the place; further when «Segundo músico» is higher.
        const open = 0.85 * look.two;
        const at = (side) => clamp(look.pan + side * open, -1.12, 1.12, 0);
        player(g, sc, state, at(1), look.depth, Math.min(1, look.two * 4), true);
        view.box = player(g, sc, state, at(-1), look.depth, 1, false);
      } else view.box = player(g, sc, state, look.pan, look.depth, 1, false);
    }
    g.globalCompositeOperation = 'lighter';
    dust(g, sc.w, sc.h, frozen ? 0 : state.t, color, 30, 0.42);
    g.globalCompositeOperation = 'source-over';
    if (Math.abs(x - view.x) > 0.5 || Math.abs(y - view.y) > 0.5 || view.x === undefined) {
      Object.assign(view, { x, y });
      grip.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    }
  }

  // ---------- walking ----------

  const grip = el('div', 'player-grip');
  grip.tabIndex = 0;
  grip.dataset.key = 'player';
  grip.setAttribute('role', 'slider');
  grip.setAttribute('aria-label', 'Lugar del músico en el escenario. Izquierda y derecha cambian el paneo; arriba lo aleja y abajo lo acerca');
  grip.setAttribute('aria-valuemin', '-100');
  grip.setAttribute('aria-valuemax', '100');
  const cross = el('span');
  cross.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 2l3 4H9zM12 22l3-4H9zM2 12l4-3v6zM22 12l-4-3v6zM11 6h2v12h-2zM6 11h12v2H6z" fill="currentColor"/></svg>';
  grip.append(cross);
  const readout = el('div', 'hall-readout');
  function place(start, to) {
    edit.begin('Mover al músico');
    ctx.live((t) => Object.assign(t.mixer, walk(start, to)));
    say();
    if (still(app)) shot.frame(ctx.state);
  }
  function say() {
    const m = track().mixer;
    const words = [['Paneo', fmt.pan(m.pan)], ['Sala', fmt.pct(m.reverb)], ['Volumen', fmt.gain(m.volume)], ['Agudos', fmt.db(m.high)]];
    readout.replaceChildren(...words.map(([a, b]) => el('span', '', el('small', '', a), el('b', '', b))));
    grip.setAttribute('aria-valuenow', String(Math.round(m.pan * 100)));
    grip.setAttribute('aria-valuetext', words.map((x) => x.join(' ')).join(', '));
  }
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return scene.from(e.clientX - r.left, e.clientY - r.top); };
  function drag(e, target) {
    if (e.button || !scene.img) return;
    e.preventDefault();
    grip.focus({ preventScroll: true });
    target.setPointerCapture(e.pointerId);
    const start = { ...track().mixer };
    const from = { pan: start.pan, depth: depthOf(start) };
    const [x0, y0] = spot(e);
    view.drag = true;
    node.dataset.walking = '1';
    const move = (m) => {
      const [x, y] = spot(m);
      const depth = clamp(from.depth + (y - y0) / (foot(1) - foot(0)), 0, 1, 0);
      const pan = clamp(from.pan + (x - x0) / reach(depth), -1, 1, 0);
      place(start, { depth, pan: Math.abs(pan) < 0.035 ? 0 : pan });
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('lostpointercapture', () => {
      target.removeEventListener('pointermove', move);
      view.drag = false;
      delete node.dataset.walking;
      edit.finish();
      if (!app.playing) ctx.hear(undefined, 1.2);
    }, { once: true });
  }
  canvas.addEventListener('pointerdown', (e) => drag(e, canvas));
  grip.addEventListener('pointerdown', (e) => drag(e, grip));
  grip.addEventListener('dblclick', () => { place({ ...track().mixer }, { pan: 0 }); edit.finish(); });
  grip.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key];
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ctx.hear(undefined, 1.2); return; }
    if (!d || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    const start = { ...track().mixer };
    place(start, { pan: Math.round((start.pan + d[0]) * 100) / 100, depth: depthOf(start) + d[1] });
    edit.finishSoon();
  });

  // ---------- frame ----------

  const title = el('div', 'hall-title');
  const actions = el('div', 'hall-actions');
  const tabs = el('div', 'kit-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Paneles del instrumento');
  const panel = el('div', 'kit-panel');
  panel.setAttribute('role', 'tabpanel');
  const foots = el('div', 'hall-keys');
  const legend = el('div', 'hall-legend');
  const bottom = el('div', 'plugin-lower hall-bottom', legend, foots);
  const curve = strengthCurve(ctx, () => view.layers);
  ctx.body.append(el('div', 'hall-front',
    el('div', 'hall-stage', canvas, title, grip, readout, actions),
    el('div', 'kit-side plugin-lower', tabs, panel)), bottom);
  let board = null; // neck

  /** Notes that were really recorded for this way of playing, and the keys each one answers for. */
  function mapNotes(t) {
    const zones = (zonesOf(t.synth.lib) ?? []).filter((z, _, all) => z.a === (all.some((x) => x.a === t.synth.art) ? t.synth.art : all[0].a));
    const roots = [...new Set(zones.map((z) => z.k))].sort((a, b) => a - b);
    const of = new Map();
    for (const z of zones) for (let p = z.lo; p <= z.hi; p++) of.set(p, z.k);
    const marks = [...new Set(zones.flatMap((z) => [z.v0, z.v1]))].sort((a, b) => a - b);
    return { roots, of, layers: marks.slice(1).map((v, i) => [marks[i], v]), takes: new Set(zones.map((z) => z.r)).size };
  }

  function paintKeys(t, entry) {
    const map = mapNotes(t);
    view.layers = map.layers;
    const own = t.synth.octave * 12;
    const lo = (entry?.lo ?? 48) - own;
    const hi = (entry?.hi ?? 84) - own;
    const low = clamp(Math.floor((lo - 1) / 12) * 12, 0, 96, 36);
    const octaves = clamp(Math.ceil((hi - low) / 12), 3, 8, 4);
    const strung = ['guitarras', 'bajos'].includes(entry?.family);
    const key = [t.synth.lib, t.synth.art, own, map.roots.length, strung && view.neckOn].join();
    if (key !== view.range) {
      view.range = key;
      const color = (p) => { const k = map.of.get(p + own); return k === undefined ? null : ZONE_COLORS[map.roots.indexOf(k) % ZONE_COLORS.length]; };
      if (strung && view.neckOn) {
        board = neck(ctx, entry.family === 'bajos' ? 'bass' : 'guitar', { fretless: entry.id === 'contrabajo-jazz' });
        foots.replaceChildren(board.node);
      } else {
        board = null;
        const keys = wideKeys(ctx, { low, octaves, mark: color });
        for (const k of keys.children) {
          const p = Number(k.dataset.pitch);
          const root = map.roots.includes(p + own);
          if (root) k.classList.add('recorded');
          if (p < lo || p > hi) k.classList.add('beyond');
          k.setAttribute('aria-label', `${k.getAttribute('aria-label')}${root ? ', grabada' : p < lo || p > hi ? ', fuera de su registro real' : ''}`);
          k.classList.toggle('black-key', isBlackKey(p));
        }
        foots.replaceChildren(keys);
      }
    }
    const n = map.roots.length;
    redraw(legend,
      n ? el('p', 'hint', el('i', 'dot'), `${n} notas grabadas de verdad${map.layers.length > 1 ? `, a ${map.layers.length} fuerzas` : ''}${map.takes > 1 ? ` y ${map.takes} tomas` : ''}. ${strung && view.neckOn ? 'El mástil enseña dónde se tocaría lo que suena; pulsa una cuerda para oírla.' : 'Cada color va con la grabación de la tecla que lleva el punto. Más abajo en la tecla, más fuerte.'}`)
        : el('p', 'hint', 'Cargando las notas grabadas…'),
      strung && button(view.neckOn ? 'Ver teclado' : 'Ver mástil', () => { view.neckOn = !view.neckOn; ctx.redraw(); }, { className: 'btn small', icon: view.neckOn ? 'keyboard' : 'guitar', key: 'neck-switch' }));
  }

  function sounding() {
    const pos = app.position?.();
    if (pos === null || pos === undefined) return [];
    const p = app.project;
    const id = track().id;
    const out = [];
    for (const s of spansAt(p, app.audio.transport.mode, Math.floor(pos))) {
      if (s.track?.id !== id) continue;
      const at = s.local + (pos % 1);
      for (const n of s.pattern.notes[id] ?? []) if (at >= n.step && at < n.step + n.length) out.push(n.pitch);
    }
    return out;
  }
  function follow() {
    const now = still(app) ? [] : sounding();
    const key = now.join();
    if (key === view.hot) return;
    view.hot = key;
    if (board) board.show(now.map((p) => p + 12 * track().synth.octave));
    else for (const k of foots.querySelectorAll('.wide-key')) k.classList.toggle('sing', now.includes(Number(k.dataset.pitch)));
  }

  const knobsOf = (t) => {
    const where = (p) => p.tracks.find((x) => x.id === t.id).synth;
    const of = (spec) => (key, label, format, opts) => specKnob(app, spec, key, label, where, format, { key: `hall:${key}`, ...opts });
    return [of(ENGINE_SPEC.library), of(SYNTH_SPEC)];
  };
  function playTab(t, entry, id) {
    const [E, S] = knobsOf(t);
    return [el('h4', '', 'Forma de tocar'), articulationButtons(ctx, t, entry, id), el('h4', '', 'Respuesta a la fuerza'), curve.node,
      group('Las manos', [S('attack', 'Ataque', fmt.sec, { log: true }), S('release', 'Final', fmt.sec, { log: true }), E('fraseo', 'Fraseo', fmt.pct), E('legato', 'Ligado', fmt.pct)]),
      group('Cuántos tocan', [E('double', 'Segundo músico', fmt.pct), E('seccion', 'Sección', (v) => (playersOf(v) ? `${1 + playersOf(v)} músicos` : 'Uno'))]),
      el('p', 'hint', 'Con «Fraseo», las notas que se tocan se ligan de verdad, la frase crece al subir y nunca se repite la misma toma. «Sección» sienta a más músicos con otras notas grabadas.')];
  }
  function soundTab(t) {
    const [E, S] = knobsOf(t);
    const M = (key, label, format) => mixerKnob(app, t.id, key, label, format, { scope: 'hall', after: say });
    return [
      group('Timbre', [E('body', 'Cuerpo', fmt.db), E('air', 'Aire', fmt.db), S('cutoff', 'Apertura', fmt.hz, { log: true }), S('drive', 'Calor', fmt.pct)]),
      group('Cada nota', [S('attack', 'Ataque', fmt.sec, { log: true }), S('release', 'Final', fmt.sec, { log: true }), E('start', 'Recorte', fmt.sec), E('legato', 'Ligado', fmt.pct)]),
      group('Vida', [E('drift', 'Afinación viva', fmt.cents), S('lfoDepth', 'Vibrato', fmt.pct), S('lfoRate', 'Velocidad', fmt.rate, { log: true }), E('double', 'Segundo músico', fmt.pct)]),
      group('En la sala', [M('volume', 'Volumen', fmt.gain), M('pan', 'Paneo', fmt.pan), M('reverb', 'Sala', fmt.pct), M('delay', 'Eco', fmt.pct)]),
      t.synth.lfoTarget !== 'pitch' && t.synth.lfoDepth > 0.01 && el('p', 'hint', 'El movimiento de este sonido va al volumen o al filtro, no a la afinación. Se elige en el panel Sonido.'),
    ].filter(Boolean);
  }

  function render() {
    const t = track();
    const entry = libraryEntry(t.synth.lib);
    const family = STAGES[entry?.family] ? entry.family : 'cuerdas';
    const id = figureOf(entry);
    if (view.lib !== t.synth.lib) {
      view.lib = t.synth.lib;
      Object.assign(view, { figure: id, stage: STAGES[family], actor: actor(id, STAGES[family].color), neckOn: true });
      beam = null;
      Object.assign(look, { pan: t.mixer.pan, depth: depthOf(t.mixer), two: t.synth.double ?? 0 });
      figure(id, () => { if (view.figure === id && !view.actor) { view.actor = actor(id, STAGES[family].color); if (still(app)) shot.frame(ctx.state); } });
      node.style.setProperty('--c', view.stage.color);
      openInstrument(view.lib).then(() => { if (node.isConnected) ctx.redraw(); }, () => app.status('No se pudieron leer las notas de este instrumento.', 'warn'));
    }
    if (view.art !== `${t.synth.lib}/${t.synth.art}`) { view.art = `${t.synth.lib}/${t.synth.art}`; warmUp(t.synth.lib, { art: t.synth.art }).catch(() => {}); }
    shot.show(`art/plugins/${family}.webp`, [0.12, 0.12, 0.88, 1], () => ctx.redraw());
    redraw(title, el('h3', '', entry?.name ?? 'Instrumento'), el('p', '', entry?.desc ?? 'Esta librería ya no está en tu equipo.'));
    say();
    redraw(actions, app.panels.dock.sound.actions(t), ORCHESTRA.has(family) && button('Sección completa', () => app.run.dock9(), { className: 'btn small accent', icon: 'spark', key: 'hall-orchestra', title: 'Abre el generador de orquesta, que escribe cuerdas, maderas, metales y percusión alrededor de tu canción' }));
    redraw(tabs, TABS.map(([key, name, art]) => {
      const b = button(name, () => { view.tab = memory.tab = key; app.saveUi(); ctx.redraw(); }, { className: 'kit-tab', icon: art, key: `hall-tab:${key}` });
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(view.tab === key));
      return b;
    }));
    paintKeys(t, entry);
    curve.render();
    panel.dataset.tab = view.tab;
    redraw(panel, view.tab === 'sonido' ? soundTab(t) : view.tab === 'pedales' ? [pedalBoard(ctx, t, kept), el('p', 'hint', 'La señal los cruza en este orden. Al apagar uno, recuerda su ajuste mientras la ventana siga abierta.')]
      : playTab(t, entry, id));
  }

  return {
    title: 'Sala de músicos',
    render,
    frame(state) {
      shot.frame(state);
      follow();
      board?.frame(state);
      if (view.tab === 'tocar') curve.frame(state);
    },
  };
}
registerPlugin('sonoteca', { title: 'Sala de músicos', color: '#ffc26b', width: 1180, height: 760, build });
