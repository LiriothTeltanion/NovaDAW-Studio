// Pieces of the recorded-instrument window: ways of playing, answer to strength, neck of the guitar and pedals.
import { fingering, fretAt, TUNINGS } from '../../fretboard.js';
import { trackOf } from '../../project.js';
import { clamp, midiToName } from '../../util.js';
import { asset } from '../../assets.js';
import { button, edit, el, fmt, select } from '../controls.js';
import { FILTER_NAMES, fxKnob } from '../params.js';
import { figure } from './figures.js';
import { glow, picture, TAU } from './scene.js';
import { stage } from './window.js';

// ---------- ways of playing ----------

/** articulation → [how the note lives, in a few words] */
const ARTS = {
  largo: ['hold', 'Nota sostenida'], corto: ['short', 'Nota breve'], pizz: ['pluck', 'Cuerda pellizcada'], tremolo: ['ripple', 'El arco tiembla'],
  normal: ['pluck', 'Como se toca siempre'], liso: ['hold', 'Nota recta'], expresivo: ['swell', 'Crece y respira'], vibrato: ['vib', 'La nota ondula'],
  sordina: ['muted', 'Velada y lejana'], recta: ['muted', 'Fina y metálica'], harmon: ['muted', 'Íntima, de club'], fuerte: ['hold', 'Con todo'], suave: ['muted', 'Con delicadeza'],
  blanda: ['pluck', 'Golpe redondo'], dura: ['pluck', 'Golpe claro'], arco: ['swell', 'Lámina frotada'], golpe: ['pluck', 'Un golpe'], redoble: ['ripple', 'Golpes seguidos'],
  abierta: ['pluck', 'La cuerda resuena'], apagada: ['short', 'La nota se corta'], martillo: ['pluck', 'Ligada con el dedo'], puente: ['short', 'Rara y metálica'],
  microfono: ['pluck', 'El aire de la caja'], pastilla: ['pluck', 'El sonido enchufado'], dedos: ['pluck', 'Con la yema'], pua: ['pluck', 'Brillo y ataque'], redondo: ['pluck', 'Tono cálido'],
  dulce: ['muted', 'Suave'], limpio: ['hold', 'Sin aspereza'], sucio: ['ripple', 'Con mordida'], melodia: ['pluck', 'Para cantar'],
};
const LIFE = {
  hold: (t) => Math.min(1, t * 9, (1 - t) * 7), short: (t) => (t < 0.3 ? Math.min(1, t * 40) * (1 - t / 0.3) ** 0.7 : 0), pluck: (t) => Math.min(1, t * 45) * Math.exp(-t * 3.1),
  ripple: (t) => Math.min(1, t * 9, (1 - t) * 7) * (0.62 + 0.38 * Math.sin(t * 62)), swell: (t) => Math.sin(Math.PI * t) ** 1.3, muted: (t) => 0.55 * Math.min(1, t * 9, (1 - t) * 5), vib: (t) => Math.min(1, t * 9, (1 - t) * 7) * 0.62,
};
/** Drawing of a note from its start to its end: as tall as it is loud. */
function life(kind) {
  const n = 64;
  const up = [];
  const down = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const h = Math.max(0.03, LIFE[kind](t)) * 12;
    const mid = 14 + (kind === 'vib' ? Math.sin(t * 38) * 4.5 : 0);
    up.push(`${(t * 100).toFixed(1)} ${(mid - h).toFixed(1)}`);
    down.unshift(`${(t * 100).toFixed(1)} ${(mid + h).toFixed(1)}`);
  }
  return `<svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path d="M${up.join('L')}L${down.join('L')}Z"/></svg>`;
}

/** Where to look at the figure in each button, so that they are close-ups of the instrument and not the same stamp. */
const LOOK = [[0.5, 0.62], [0.42, 0.4], [0.6, 0.72], [0.5, 0.25], [0.35, 0.55]];
export function articulationButtons(ctx, t, entry, figureId) {
  const arts = entry?.arts ?? [];
  if (arts.length < 2) return el('p', 'hint', `Esta grabación tiene una sola forma de tocar${arts[0] ? `: ${arts[0].name.toLowerCase()}` : ''}.`);
  const now = t.synth.art ?? arts[0].id;
  const box = el('div', 'ways', ...arts.map((a, i) => {
    const [kind, words] = ARTS[a.id] ?? [a.short ? 'short' : 'hold', a.short ? 'Nota breve' : 'Nota sostenida'];
    const b = button('', () => {
      ctx.commit(`Tocar: ${a.name.toLowerCase()}`, (x) => { x.synth.art = a.id; });
      ctx.hear(undefined, a.short ? 0.35 : 1.4);
    }, { className: 'way', pressed: now === a.id, key: `way:${a.id}`, label: `${a.name}: ${words.toLowerCase()}` });
    const pic = document.createElement('canvas');
    pic.width = 300;
    pic.height = 116;
    const paint = () => {
      const f = figure(figureId);
      if (!f) return;
      const g = pic.getContext('2d');
      const [x, y] = LOOK[i % LOOK.length];
      const w = Math.min(f.canvas.width, 170);
      const h = (w * pic.height) / pic.width;
      const left = clamp(f.canvas.width * x - w / 2, 0, f.canvas.width - w, 0);
      g.clearRect(0, 0, 300, 116);
      g.imageSmoothingQuality = 'high';
      g.drawImage(f.canvas, left, clamp(f.canvas.height * y - h / 2, 0, f.canvas.height - h, 0), w, h, 0, 0, 300, 116);
    };
    figure(figureId, paint);
    paint();
    const note = el('span', 'life');
    note.innerHTML = life(kind);
    b.append(pic, note, el('b', '', a.name), el('small', '', words));
    return b;
  }));
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Forma de tocar');
  return box;
}

// ---------- answer to strength ----------

/** Volume of a note against how hard it is played, over the strengths that were really recorded. */
export function strengthCurve(ctx, layers) {
  const pic = stage('strength', (g, w, h, st) => {
    const y = ctx.track().synth;
    const c = getComputedStyle(pic.canvas).getPropertyValue('--c').trim() || '#ffd37a';
    const at = (v) => 1 - y.velSens + y.velSens * v ** 1.4;
    const X = (v) => 10 + v * (w - 20);
    const Y = (v) => h - 8 - v * (h - 18);
    layers().forEach(([a, b], i) => {
      g.fillStyle = c;
      g.globalAlpha = 0.07 + 0.09 * (i % 2);
      g.fillRect(X(a), 4, X(b) - X(a) - 1, h - 8);
    });
    g.globalAlpha = 1;
    g.beginPath();
    for (let i = 0; i <= 60; i++) g.lineTo(X(i / 60), Y(at(i / 60)));
    g.lineWidth = 2.5;
    g.strokeStyle = c;
    g.stroke();
    g.lineTo(X(1), Y(0));
    g.lineTo(X(0), Y(0));
    g.globalAlpha = 0.16;
    g.fillStyle = c;
    g.fill();
    g.globalAlpha = 1;
    const v = clamp(st.level, 0, 1, 0);
    if (v > 0.03) { g.beginPath(); g.arc(X(v), Y(at(v)), 5, 0, TAU); g.fillStyle = '#fff'; g.fill(); }
  }, 'Volumen de la nota según la fuerza con que se toca. Arrastra arriba o abajo para cambiar cuánto responde.');
  const { canvas } = pic;
  const out = el('output', 'strength-out');
  const say = () => {
    const n = layers().length;
    out.textContent = `Respuesta ${fmt.pct(ctx.track().synth.velSens)}${n ? ` · ${n === 1 ? 'una fuerza grabada' : `${n} fuerzas grabadas`}` : ''}`;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    const from = ctx.track().synth.velSens;
    const move = (m) => { edit.begin('Respuesta a la fuerza'); ctx.live((t) => { t.synth.velSens = clamp(from + (m.clientY - e.clientY) / 90, 0, 1, from); }); say(); };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('lostpointercapture', () => { canvas.removeEventListener('pointermove', move); edit.finish(); }, { once: true });
  });
  return { node: el('div', 'strength-box', canvas, out), frame: pic.frame, render: say };
}

// ---------- the neck ----------

export function neck(ctx, kind, { fretless = false } = {}) {
  const tuning = TUNINGS[kind];
  const { open, frets } = tuning;
  const n = open.length;
  const wood = picture('art/ui/material-palisandro.webp');
  let sounding = [];
  let anchor = 3;
  let hand = { string: n - 1, fret: 3 };
  let base = null;
  const lit = new Map(); // string:fret → brightness
  const plan = (w, h) => {
    const x0 = 58;
    const long = w - x0 - 14;
    return { x0, long, X: (f) => x0 + fretAt(f, frets) * long, Y: (s) => 16 + ((n - 1 - s) / (n - 1)) * (h - 32) };
  };
  function bake(w, h, k) {
    base = document.createElement('canvas');
    Object.assign(base, { width: w * k, height: h * k });
    const g = base.getContext('2d');
    g.scale(k, k);
    const { x0, X, Y } = plan(w, h);
    if (wood.img) { g.fillStyle = g.createPattern(wood.img, 'repeat'); g.save(); g.scale(0.5, 0.5); g.fillRect(0, 0, w * 2, h * 2); g.restore(); } else { g.fillStyle = '#3a2113'; g.fillRect(0, 0, w, h); }
    const round = g.createLinearGradient(0, 0, 0, h);
    for (const [at, ink] of [[0, 'rgba(0,0,0,.72)'], [0.14, 'rgba(0,0,0,.12)'], [0.45, 'rgba(255,235,210,.10)'], [0.86, 'rgba(0,0,0,.2)'], [1, 'rgba(0,0,0,.8)']]) round.addColorStop(at, ink);
    g.fillStyle = round;
    g.fillRect(0, 0, w, h);
    // inlays of pearl
    for (const f of [3, 5, 7, 9, 12, 15, 17, 19]) {
      const x = (X(f - 1) + X(f)) / 2;
      for (const y of f === 12 ? [h * 0.3, h * 0.7] : [h / 2]) {
        const p = g.createRadialGradient(x - 2, y - 2, 1, x, y, 7);
        p.addColorStop(0, '#fffdf4');
        p.addColorStop(0.7, '#cfc8d6');
        p.addColorStop(1, '#8f8a9c');
        g.fillStyle = p;
        g.beginPath();
        g.arc(x, y, fretless ? 3 : 6, 0, TAU);
        g.fill();
      }
    }
    if (!fretless) for (let f = 1; f <= frets; f++) {
      const m = g.createLinearGradient(X(f) - 3, 0, X(f) + 3, 0);
      for (const [at, ink] of [[0, 'rgba(0,0,0,.55)'], [0.3, '#8d8a86'], [0.5, '#fffdf6'], [0.75, '#7e7a76'], [1, 'rgba(0,0,0,.45)']]) m.addColorStop(at, ink);
      g.fillStyle = m;
      g.fillRect(X(f) - 3, 3, 6, h - 6);
    }
    const nut = g.createLinearGradient(x0 - 9, 0, x0, 0);
    nut.addColorStop(0, '#8b8068');
    nut.addColorStop(0.5, '#fbf4e2');
    nut.addColorStop(1, '#a99c80');
    g.fillStyle = nut;
    g.fillRect(x0 - 9, 2, 9, h - 4);
    g.font = '600 11px system-ui';
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    open.forEach((p, s) => g.fillText(midiToName(p), 25, Y(s) + 4));
  }
  const pic = stage('neck', (g, w, h, st) => {
    const k = Math.min(2, devicePixelRatio || 1);
    if (!base || base.width !== Math.round(w * k)) bake(w, h, k);
    g.drawImage(base, 0, 0, w, h);
    const { x0, long, X, Y } = plan(w, h);
    const c = getComputedStyle(pic.canvas).getPropertyValue('--c').trim() || '#ffd37a';
    const loud = new Set(sounding.map((s) => s.string));
    open.forEach((_, s) => {
      const thick = 1 + (n - 1 - s) * (kind === 'bass' ? 0.95 : 0.48);
      const wave = loud.has(s) ? Math.sin(st.t * 95 + s) * Math.min(2.4, 0.5 + st.level * 2.6) : 0;
      g.beginPath();
      g.moveTo(x0 - 9, Y(s) + 1.5);
      g.quadraticCurveTo(x0 + long / 2, Y(s) + 2.5 + wave, w, Y(s) + 1.5);
      g.lineWidth = thick + 1;
      g.strokeStyle = 'rgba(0,0,0,.55)';
      g.stroke();
      g.beginPath();
      g.moveTo(x0 - 9, Y(s));
      g.quadraticCurveTo(x0 + long / 2, Y(s) + wave, w, Y(s));
      g.lineWidth = thick;
      g.strokeStyle = s < n / 2 ? '#d9b98a' : '#e4e6ee';
      g.stroke();
    });
    for (const s of sounding) lit.set(`${s.string}:${s.fret}`, 1);
    for (const [key, v] of lit) {
      const [s, f] = key.split(':').map(Number);
      const x = f ? (X(f - 1) + X(f)) / 2 : x0 - 4;
      glow(g, x, Y(s), 30, 26, /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffd37a', v * 0.8);
      g.globalAlpha = v;
      g.beginPath();
      g.arc(x, Y(s), 10, 0, TAU);
      g.fillStyle = c;
      g.fill();
      g.fillStyle = '#1d1003';
      g.font = '700 10px system-ui';
      g.textAlign = 'center';
      g.fillText(midiToName(open[s] + f).replace(/-?\d+$/, ''), x, Y(s) + 3.5);
      g.globalAlpha = 1;
      if (v < 0.06) lit.delete(key); else lit.set(key, v * 0.88);
    }
    if (document.activeElement === pic.canvas) {
      const x = hand.fret ? (X(hand.fret - 1) + X(hand.fret)) / 2 : x0 - 4;
      g.beginPath();
      g.arc(x, Y(hand.string), 13, 0, TAU);
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.stroke();
    }
  }, `Mástil con las notas que suenan. Pulsa una cuerda para tocarla, o muévete con las flechas y pulsa Intro.`);
  const { canvas } = pic;
  canvas.tabIndex = 0;
  canvas.dataset.key = 'neck';
  const play = (spot, v = 0.85) => { lit.set(`${spot.string}:${spot.fret}`, 1); hand = spot; anchor = spot.fret || anchor; ctx.hear(open[spot.string] + spot.fret - 12 * ctx.track().synth.octave, 1.3, v); };
  const spotAt = (e) => {
    const r = canvas.getBoundingClientRect();
    const { x0, X, Y } = plan(r.width, r.height);
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const string = open.map((_, s) => s).reduce((a, b) => (Math.abs(Y(b) - y) < Math.abs(Y(a) - y) ? b : a));
    let fret = 0;
    while (x > x0 && fret < frets && x > X(fret)) fret++;
    return { string, fret };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    let last = spotAt(e);
    play(last);
    const move = (m) => { const s = spotAt(m); if (s.string !== last.string) play(last = s, 0.75); };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('lostpointercapture', () => canvas.removeEventListener('pointermove', move), { once: true });
  });
  canvas.addEventListener('keydown', (e) => {
    const d = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[e.key];
    if (e.altKey || (!d && e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    e.stopPropagation();
    if (d) hand = { string: clamp(hand.string + d[0], 0, n - 1, 0), fret: clamp(hand.fret + d[1], 0, frets, 0) }; else play(hand);
  });
  picture('art/ui/material-palisandro.webp', () => { base = null; });
  return {
    node: canvas, frame: pic.frame,
    /** Pitches that sound now: the hand goes where it would play them. */
    show(pitches) {
      sounding = fingering(pitches, tuning, anchor);
      const held = sounding.filter((s) => s.fret).map((s) => s.fret);
      if (held.length) anchor = held.reduce((a, b) => a + b, 0) / held.length;
    },
  };
}

// ---------- pedals ----------

/** [id, name, colour, main field, what it sounds like when switched on, knobs] in the order the signal crosses them. */
const PEDALS = [
  ['filtro', 'Filtro', '#7ad7ff', 'filterType', 'lowpass', [['filterFreq', 'Frecuencia', fmt.hz, { log: true }], ['filterQ', 'Pico', fmt.num]]],
  ['saturacion', 'Saturación', '#ffb03a', 'drive', 0.35, [['drive', 'Cantidad', fmt.pct]]],
  ['ampli', 'Amplificador', '#ff6a3d', 'amp', 0.5, [['amp', 'Ganancia', fmt.pct]]],
  ['cinta', 'Baja fidelidad', '#c9e265', 'crush', 0.3, [['crush', 'Desgaste', fmt.pct]]],
  ['chorus', 'Chorus', '#b78bff', 'chorus', 0.4, [['chorus', 'Cantidad', fmt.pct], ['chorusRate', 'Velocidad', fmt.rate, { log: true }]]],
  ['compresor', 'Compresor', '#58e0b0', 'comp', 0.35, [['comp', 'Cantidad', fmt.pct]]],
];
const isOn = (fx, key) => (key === 'filterType' ? fx.filterType !== 'off' : key === 'comp' && fx.compMode === 'full' ? true : fx[key] > 0.004);

/** Effects of the track as pedals. Switching one off keeps its setting for the next time it is pressed. */
export function pedalBoard(ctx, t, memory) {
  const { app } = ctx;
  return el('div', 'pedals', ...PEDALS.map(([id, name, colour, main, first, knobs]) => {
    const on = isOn(t.fx, main);
    const full = main === 'comp' && t.fx.compMode === 'full';
    const box = el('section', `pedal${on ? ' on' : ''}`);
    box.style.setProperty('--p', colour);
    box.style.backgroundImage = `linear-gradient(160deg, color-mix(in srgb, ${colour} 52%, transparent), color-mix(in srgb, ${colour} 20%, rgb(0 0 0 / .5))), url("${asset('art/ui/material-anodizado.webp')}")`;
    box.setAttribute('aria-label', name);
    const flip = () => {
      const was = trackOf(app.project, t.id).fx[main];
      if (on) memory.set(`${t.id}:${main}`, was);
      ctx.commit(on ? `Apagar ${name.toLowerCase()}` : `Encender ${name.toLowerCase()}`, (x) => { x.fx[main] = on ? (main === 'filterType' ? 'off' : 0) : memory.get(`${t.id}:${main}`) ?? first; if (!on && main === 'filterType' && x.fx.filterFreq > 9000) x.fx.filterFreq = 2400; });
      if (!app.playing) ctx.hear(undefined, 1);
    };
    const foot = button('', flip, { className: 'foot', pressed: on, key: `pedal:${id}`, label: `${name}: ${on ? 'encendido' : 'apagado'}`, title: full ? 'Compresor completo: se ajusta en el mezclador' : on ? 'Pisar para apagar' : 'Pisar para encender', disabled: full });
    box.append(el('span', 'led'), el('b', 'pedal-name', name),
      el('div', 'pedal-knobs', ...knobs.map(([key, label, format, opts]) => fxKnob(app, t.id, key, label, format, { ...opts, scope: 'pedal', after: () => { if (isOn(trackOf(app.project, t.id).fx, main) !== on) ctx.redraw(); } }))),
      el('div', 'pedal-foot', id === 'filtro' && on && select({ label: 'Tipo de filtro', hideLabel: true, key: 'pedal-filter', options: Object.entries(FILTER_NAMES).filter(([k]) => ['lowpass', 'highpass', 'bandpass'].includes(k)), value: t.fx.filterType, onChange: (v) => ctx.commit('Tipo de filtro', (x) => { x.fx.filterType = v; }) }), foot));
    return box;
  }));
}
