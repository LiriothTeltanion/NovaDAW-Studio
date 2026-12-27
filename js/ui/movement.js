// Movement window: the modulators of a track, each with its drawing and the cables to what it moves.
import { CHANCES, IDEAS, KINDS_OF_MOD, listener, makeMod, MAX_CABLES, MAX_MODS, modValue, RATES, restingAt, SHAPES, STEP_RATES } from '../modulators.js';
import { autoName, automationTargets, trackOf } from '../project.js';
import { heardWhen } from '../macros.js';
import { trackLook } from '../tracks.js';
import { clamp } from '../util.js';
import { button, checkbox, dialog, draggable, edit, el, fmt, iconButton, segmented, select, slider } from './controls.js';
import { icon, trackArt } from './icons.js';
import { cssVar } from './theme.js';

const W = 420;
const H = 118;
const TINTS = ['#3ef0ff', '#ff7ab8', '#ffd166', '#9dff6b'];
const percent = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.round(Math.abs(v) * 100)} %`;
/** Bipolar movements draw their zero in the middle; the others stand on the floor. */
const bipolar = (m) => m.kind === 'wave' || m.kind === 'chance';
const spanOf = (m) => (m.kind === 'steps' ? m.rate * 16 : m.kind === 'follow' ? 32 : Math.max(m.rate * (m.kind === 'chance' ? 4 : 2), 4));

export function movementDialog(app, trackId = app.sel.track) {
  let picked = 0; // step the keyboard is on
  let frame = null;
  let faces = [];
  const d = dialog('Movimiento', [], { className: 'wide movement', onClose: () => cancelAnimationFrame(frame) });
  const track = () => trackOf(app.project, trackId);
  const change = (label, fn) => { app.commit(label, (p) => { const t = trackOf(p, trackId); fn((t.mods ??= []), t, p); if (!t.mods.length) delete t.mods; }); draw(); };
  const live = (i, fn) => { app.live((p) => fn(trackOf(p, trackId).mods[i], p)); paint(true); };
  const mode = () => (app.playing ? app.audio.transport.mode : app.project.playMode);

  function add(m) {
    if ((track().mods?.length ?? 0) >= MAX_MODS) return app.status(`Caben ${MAX_MODS} movimientos por pista.`, 'warn');
    change('Añadir movimiento', (mods) => mods.push(m));
  }
  /** Track worth listening to: the kick when there is one. */
  const source = () => (app.project.tracks.find((t) => t.kind === 'kick' && t.id !== trackId) ?? app.project.tracks.find((t) => t.type !== 'audio' && t.id !== trackId))?.id ?? null;

  function paintScope(canvas, m, tint, now) {
    const g = canvas.getContext('2d');
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.clearRect(0, 0, W, H);
    const span = spanOf(m);
    const start = now === null ? 0 : Math.floor(now / span) * span;
    const hear = m.kind === 'follow' ? listener(app.project, mode()) : null;
    const y = (v) => (bipolar(m) ? H / 2 - v * (H / 2 - 12) : H - 10 - v * (H - 22));
    const line = cssVar('--edge') || '#333';
    g.strokeStyle = line;
    g.lineWidth = 1;
    const beats = span / 4;
    for (let b = 0; b <= beats; b += beats > 32 ? 16 : beats > 8 ? 4 : 1) { const x = (b / beats) * W; g.globalAlpha = b % 4 ? 0.45 : 1; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    g.globalAlpha = 1;
    g.beginPath(); g.moveTo(0, y(0)); g.lineTo(W, y(0)); g.stroke();
    if (m.kind === 'steps') {
      m.values.forEach((v, i) => {
        const w = W / 16;
        g.fillStyle = `color-mix(in srgb, ${tint}, transparent ${i === picked && document.activeElement === canvas ? 35 : 62}%)`;
        g.beginPath(); g.roundRect(i * w + 2, y(v), w - 4, Math.max(2, H - 10 - y(v)), 4); g.fill();
      });
    }
    const curve = new Path2D();
    for (let x = 0; x <= W; x += 2) curve.lineTo(x, y(modValue(m, start + (x / W) * span, hear)));
    const area = new Path2D(curve);
    area.lineTo(W, y(0)); area.lineTo(0, y(0));
    g.fillStyle = `color-mix(in srgb, ${tint}, transparent 82%)`;
    if (m.kind !== 'steps') g.fill(area);
    g.strokeStyle = tint;
    g.lineWidth = 2.2;
    g.lineJoin = 'round';
    g.shadowColor = tint;
    g.shadowBlur = m.on ? 8 : 0;
    g.globalAlpha = m.on ? 1 : 0.35;
    g.stroke(curve);
    g.shadowBlur = 0;
    g.globalAlpha = 1;
    if (now !== null) {
      const x = ((now - start) / span) * W;
      g.fillStyle = cssVar('--text') || '#fff';
      g.beginPath(); g.arc(x, y(modValue(m, now, hear)), 5, 0, 7); g.fill();
    }
  }

  /** Dials: where the control rests, how far it goes and where it is right now. */
  function paintDials(now) {
    const p = app.project;
    const t = track();
    if (!t) return;
    const hear = listener(p, mode());
    for (const n of d.node.querySelectorAll('[data-dial]')) {
      const param = n.dataset.dial;
      const base = restingAt(p, `${trackId}.${param}`);
      let moved = base;
      let low = base;
      let high = base;
      for (const m of t.mods ?? []) {
        if (!m.on) continue;
        for (const c of m.to) {
          if (c.param !== param) continue;
          if (now !== null) moved += c.depth * modValue(m, now, hear);
          low += bipolar(m) ? -Math.abs(c.depth) : Math.min(0, c.depth);
          high += bipolar(m) ? Math.abs(c.depth) : Math.max(0, c.depth);
        }
      }
      n.style.setProperty('--now', clamp(moved, 0, 1, base).toFixed(3));
      n.style.setProperty('--low', clamp(low, 0, 1, 0).toFixed(3));
      n.style.setProperty('--high', clamp(high, 0, 1, 1).toFixed(3));
    }
  }

  function paint(once = false) {
    if (!once) frame = requestAnimationFrame(() => paint());
    const now = app.playing ? app.position() : null;
    if (!once && now === null && paint.idle) return;
    paint.idle = now === null;
    const mods = track()?.mods ?? [];
    faces.forEach((canvas, i) => mods[i] && paintScope(canvas, mods[i], TINTS[i], now));
    paintDials(now);
  }

  function scope(m, i) {
    const canvas = el('canvas', 'mod-scope');
    Object.assign(canvas, { width: W * 2, height: H * 2 });
    canvas.dataset.key = `mod-scope:${m.id}`;
    if (m.kind !== 'steps') { canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `Dibujo del movimiento ${i + 1}`); return canvas; }
    const say = () => { canvas.setAttribute('aria-valuenow', String(Math.round(track().mods[i].values[picked] * 100))); canvas.setAttribute('aria-valuetext', `Paso ${picked + 1}: ${Math.round(track().mods[i].values[picked] * 100)} %`); };
    canvas.tabIndex = 0;
    canvas.classList.add('steps');
    canvas.setAttribute('role', 'slider');
    canvas.setAttribute('aria-label', 'Los dieciséis pasos. Izquierda y derecha eligen uno; arriba y abajo lo cambian');
    canvas.setAttribute('aria-valuemin', '0');
    canvas.setAttribute('aria-valuemax', '100');
    say();
    const write = (v) => { live(i, (x) => { x.values[picked] = clamp(v, 0, 1, 0); }); say(); };
    draggable(canvas, 'Dibujar pasos', (e) => {
      const box = canvas.getBoundingClientRect();
      picked = clamp(Math.floor(((e.clientX - box.left) / box.width) * 16), 0, 15, 0);
      const v = 1 - ((e.clientY - box.top) / box.height * H - 12) / (H - 22);
      write(v < 0.04 ? 0 : v > 0.96 ? 1 : v);
    });
    canvas.addEventListener('keydown', (e) => {
      const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      const up = { ArrowUp: 0.05, ArrowDown: -0.05, PageUp: 0.25, PageDown: -0.25 }[e.key];
      if (!side && !up) return;
      e.preventDefault();
      if (side) { picked = (picked + side + 16) % 16; say(); return paint(true); }
      edit.begin('Dibujar pasos');
      write(track().mods[i].values[picked] + up);
      edit.finishSoon();
    });
    canvas.addEventListener('focus', () => paint(true));
    canvas.addEventListener('blur', () => paint(true));
    return canvas;
  }

  function cable(m, i, c, k) {
    const name = autoName(app.project, `${trackId}.${c.param}`);
    const dial = el('div', 'mod-dial', el('i'));
    dial.dataset.dial = c.param;
    dial.setAttribute('aria-hidden', 'true');
    const when = heardWhen(track(), c.param);
    return el('div', 'mod-cable', dial,
      slider({ label: name, min: -1, max: 1, step: 0.01, value: c.depth, format: percent, key: `mod-depth:${m.id}:${c.param}`, title: `Cuánto lo mueve.${when ? ` ${when}` : ''}`, onInput: (v) => live(i, (x) => { x.to[k].depth = v; }) }),
      iconButton('close', `Soltar «${name}»`, () => change('Quitar conexión', (mods) => mods[i].to.splice(k, 1)), { key: `mod-cut:${m.id}:${c.param}` }));
  }

  function card(m, i) {
    const t = track();
    const free = automationTargets(app.project).filter((x) => x.id.startsWith(`${trackId}.`)).map((x) => x.id.slice(trackId.length + 1)).filter((param) => !m.to.some((c) => c.param === param) && (param !== 'fxFreq' || t.fx.filterType !== 'off'));
    const rates = m.kind === 'steps' ? STEP_RATES : RATES;
    const set = (label, fn) => change(label, (mods) => fn(mods[i]));
    const face = scope(m, i);
    faces[i] = face;
    const controls = {
      wave: () => [segmented(SHAPES, m.shape, (v) => set('Forma del movimiento', (x) => { x.shape = v; }), `Forma ${i + 1}`)],
      chance: () => [segmented(CHANCES, m.shape, (v) => set('Tipo de azar', (x) => { x.shape = v; }), `Azar ${i + 1}`), iconButton('dice', 'Otra tirada', () => set('Otra tirada', (x) => { x.id = makeMod().id; }), { key: `mod-dice:${i}` })],
      steps: () => [slider({ label: 'Suavizar', min: 0, max: 1, value: m.smooth, format: fmt.pct, key: `mod-smooth:${i}`, onInput: (v) => live(i, (x) => { x.smooth = v; }) })],
      follow: () => [select({ label: 'Escucha a', key: `mod-source:${i}`, options: app.project.tracks.filter((x) => x.type !== 'audio' && x.id !== trackId).map((x) => [x.id, x.name]), value: m.source ?? '', onChange: (v) => set('A quién escucha', (x) => { x.source = v; }) }),
        slider({ label: 'Tarda en soltar', min: 0.25, max: 16, log: true, value: m.hold, format: (v) => `${(v / 4).toFixed(1).replace('.', ',')} tiempos`, key: `mod-hold:${i}`, onInput: (v) => live(i, (x) => { x.hold = v; }) })],
    }[m.kind]();
    const node = el('section', `mod-card${m.on ? '' : ' off'}`,
      el('header', 'mod-head',
        el('span', 'mod-lamp', String(i + 1)),
        segmented(KINDS_OF_MOD, m.kind, (v) => set('Tipo de movimiento', (x) => { Object.assign(x, { kind: v, shape: v === 'chance' ? 'drift' : 'sine', rate: v === 'steps' ? 1 : 16, source: v === 'follow' ? x.source ?? source() : x.source }); }), `Tipo de movimiento ${i + 1}`),
        el('span', 'spacer'),
        checkbox({ label: 'Activo', checked: m.on, key: `mod-on:${i}`, onChange: (v) => set(v ? 'Encender movimiento' : 'Apagar movimiento', (x) => { x.on = v; }) }),
        iconButton('trash', `Quitar el movimiento ${i + 1}`, () => change('Quitar movimiento', (mods) => mods.splice(i, 1)), { key: `mod-del:${i}` })),
      el('div', 'mod-body',
        el('div', 'mod-left', face, el('div', 'mod-controls',
          m.kind !== 'follow' && select({ label: m.kind === 'steps' ? 'Cada paso' : 'Una vuelta', key: `mod-rate:${i}`, options: rates, value: rates.find(([r]) => Math.abs(r - m.rate) < 1e-3)?.[0], onChange: (v) => set('Velocidad del movimiento', (x) => { x.rate = Number(v); }) }),
          ...controls,
          m.kind === 'wave' && slider({ label: 'Empieza en', min: 0, max: 1, value: m.phase, format: (v) => `${Math.round(v * 360)}°`, key: `mod-phase:${i}`, onInput: (v) => live(i, (x) => { x.phase = v; }) }))),
        el('div', 'mod-cables',
          el('h4', '', icon('route', 15), 'Mueve'),
          ...m.to.map((c, k) => cable(m, i, c, k)),
          !m.to.length && el('p', 'hint', 'Todavía no mueve nada. Conéctalo a un mando.'),
          m.to.length < MAX_CABLES && free.length > 0 && select({ label: 'Conectar a', hideLabel: true, key: `mod-add:${i}`, options: [['', 'Conectar a…'], ...free.map((param) => [param, autoName(app.project, `${trackId}.${param}`)])], value: '', onChange: (v) => v && set('Conectar movimiento', (x) => { x.to.push({ param: v, depth: 0.25 }); }) }))));
    node.style.setProperty('--c', TINTS[i]);
    return node;
  }

  function idea(x) {
    const t = track();
    const first = automationTargets(app.project).some((y) => y.id === `${trackId}.${x.need}`);
    if (x.need && !first) return null;
    const m = x.make(source());
    if (m.kind === 'follow' && !m.source) return null;
    const canvas = el('canvas', 'mod-mini');
    Object.assign(canvas, { width: W * 2, height: H * 2 });
    canvas.setAttribute('aria-hidden', 'true');
    paintScope(canvas, { ...m, id: `${t.id}${x.id}` }, TINTS[IDEAS.indexOf(x) % 4], null);
    const text = m.kind === 'follow' ? `Baja cuando suena «${trackOf(app.project, m.source).name}», aunque esté silenciada.` : x.text;
    const b = button('', () => add(x.make(source())), { className: 'mod-idea', key: `mod-idea:${x.id}`, label: `${x.name}. ${text}` });
    b.append(canvas, el('strong', '', x.name), el('small', '', text));
    return b;
  }

  function draw() {
    const t = track();
    if (!t || !d.node.open) return;
    const key = d.node.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const top = d.node.querySelector('.dialog-body').scrollTop;
    const mods = t.mods ?? [];
    const look = trackLook(t);
    faces = [];
    const ideas = IDEAS.map(idea).filter(Boolean);
    d.fill([
      el('div', 'mod-track', el('span', 'track-icon', trackArt(look.icon, 34)),
        select({ label: 'Pista', hideLabel: true, key: 'mod-track', options: app.project.tracks.map((x) => [x.id, `${x.name}${x.mods?.length ? ` · ${x.mods.length}` : ''}`]), value: trackId, onChange: (v) => { trackId = v; app.selectTrack(v); draw(); } }),
        el('p', '', 'Mandos que se mueven solos, a ritmo, sin dibujar nada. Suman a lo que ya hagan tus curvas.'),
        button(app.playing ? 'Parar' : 'Oírlo', async () => { await app.run.play(); draw(); }, { className: 'btn accent', icon: app.playing ? 'stop' : 'play', key: 'mod-play' })),
      ...mods.map(card),
      mods.length < MAX_MODS && el('div', 'mod-new', el('h3', '', mods.length ? 'Añadir otro' : 'Empieza por uno'), el('div', 'mod-ideas', ...ideas),
        el('div', 'row-wrap', ...KINDS_OF_MOD.map(([kind, name]) => button(`${name} en blanco`, () => add(makeMod(kind, { rate: kind === 'steps' ? 1 : 16, shape: kind === 'chance' ? 'drift' : 'sine', ...(kind === 'follow' && { source: source() }) })), { className: 'btn small', icon: 'plus', key: `mod-blank:${kind}` })))),
    ]);
    d.node.querySelector('.dialog-body').scrollTop = top;
    if (key) d.node.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    paint(true);
  }
  draw();
  paint.idle = false;
  paint();
  return d;
}
