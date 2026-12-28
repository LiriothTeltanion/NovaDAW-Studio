// Pieces shared by the instrument windows: a wide keyboard and a volume envelope drawn by hand.
import { SYNTH_SPEC } from '../../project.js';
import { clamp, isBlackKey, midiToName } from '../../util.js';
import { el, fmt } from '../controls.js';
import { bead, skin } from './skins.js';
import { stage } from './window.js';

/** Keyboard of `octaves` from `low`. Lower on the key plays harder. `mark(pitch)` may return a colour. */
export function wideKeys(ctx, { low = 36, octaves = 4, mark } = {}) {
  const { app } = ctx;
  const box = el('div', 'wide-keys');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', 'Teclado del instrumento');
  const whites = octaves * 7 + 1;
  let n = 0;
  const down = new Set();
  const press = (key, e) => {
    const r = key.getBoundingClientRect();
    const pitch = Number(key.dataset.pitch);
    if (down.has(pitch)) return;
    for (const p of [...down]) lift(p);
    down.add(pitch);
    key.classList.add('on');
    app.sel.track = ctx.track().id;
    app.noteOn(pitch, clamp(0.35 + ((e.clientY - r.top) / r.height) * 0.65, 0.2, 1, 0.8), { track: ctx.track().id });
  };
  const lift = (pitch) => { down.delete(pitch); box.querySelector(`[data-pitch="${pitch}"]`)?.classList.remove('on'); app.noteOff(pitch, {}); };
  for (let pitch = low; pitch <= low + octaves * 12; pitch++) {
    const black = isBlackKey(pitch);
    const key = el('button', `wide-key${black ? ' black' : ''}`);
    key.type = 'button';
    key.tabIndex = pitch === low + 12 ? 0 : -1;
    key.dataset.pitch = pitch;
    key.setAttribute('aria-label', midiToName(pitch));
    key.style.left = `${((black ? n - 0.32 : n) / whites) * 100}%`;
    key.style.width = `${(black ? 0.64 : 1) * (100 / whites)}%`;
    if (!black) { n++; if (pitch % 12 === 0) key.append(el('small', '', midiToName(pitch))); }
    const colour = mark?.(pitch);
    if (colour) key.style.setProperty('--mark', colour);
    key.addEventListener('click', (e) => { if (!e.detail) ctx.hear(pitch, 0.6); });
    box.append(key);
  }
  const keyAt = (e) => document.elementFromPoint(e.clientX, e.clientY)?.closest('.wide-key');
  box.addEventListener('pointerdown', (e) => {
    const key = keyAt(e);
    if (!key || e.button) return;
    e.preventDefault();
    key.focus({ preventScroll: true });
    box.setPointerCapture(e.pointerId);
    press(key, e);
    const move = (m) => { const k = keyAt(m); if (k && box.contains(k)) press(k, m); };
    box.addEventListener('pointermove', move);
    box.addEventListener('lostpointercapture', () => { box.removeEventListener('pointermove', move); for (const p of [...down]) lift(p); }, { once: true });
  });
  box.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 12, ArrowDown: -12 }[e.key];
    const from = Number(document.activeElement?.dataset?.pitch);
    if (!d || !from) return;
    e.preventDefault();
    e.stopPropagation();
    box.querySelector(`[data-pitch="${from + d}"]`)?.focus();
  });
  return box;
}

const unlog = (v, [a, b]) => Math.log(clamp(v, a, b, a) / a) / Math.log(b / a);
const relog = (x, [a, b]) => a * (b / a) ** clamp(x, 0, 1, 0);

/** Attack, decay, sustain and release as a line with handles. `uses` says which of them the engine has. */
export function envelope(ctx, uses, look = null) {
  const foot = look === 'garganta' ? 46 : look ? 38 : 12; // room for the figures
  const has = ['attack', 'decay', 'sustain', 'release'].filter((k) => uses.has(k));
  if (has.length < 2) return null;
  const spec = (k) => SYNTH_SPEC[k];
  const part = (k) => (k === 'sustain' ? 0 : unlog(ctx.track().synth[k], spec(k)));
  const points = (w, h) => {
    const y = ctx.track().synth;
    const quarter = (w - 24) / 4;
    const a = 12 + (uses.has('attack') ? part('attack') : 0.02) * quarter;
    const d = a + 8 + (uses.has('decay') ? part('decay') : 0.5) * quarter;
    const level = uses.has('sustain') ? y.sustain : 0;
    const s = d + quarter * 0.75;
    const r = s + 6 + (uses.has('release') ? part('release') : 0.3) * quarter;
    const z = (v) => h - foot - v * (h - foot - 14);
    return { o: [12, z(0)], a: [a, z(1)], d: [d, z(level)], s: [s, z(level)], r: [r, z(0)], zero: z(0) };
  };
  const pic = stage('envelope', (g, w, h, st) => {
    const p = points(w, h);
    const c = getComputedStyle(pic.canvas).getPropertyValue('--c') || '#3ef0ff';
    skin(look, g, p, w, h, st, c);
    for (const [k, on] of [['a', 'attack'], ['d', 'decay'], ['r', 'release']]) if (uses.has(on)) bead(g, p[k], c);
  }, 'Volumen en el tiempo. Arrastra los puntos.');
  const { canvas } = pic;
  const out = el('output', 'envelope-out');
  // One column per stage, name over figure: long values never run into each other.
  const NAME = { attack: 'Ataque', decay: 'Caída', sustain: 'Sostenido', release: 'Final' };
  const say = () => { const y = ctx.track().synth; out.replaceChildren(...has.map((k) => el('span', '', el('small', '', NAME[k]), ' ', el('b', '', k === 'sustain' ? fmt.pct(y[k]) : fmt.sec(y[k]))))); };
  canvas.addEventListener('pointerdown', (e) => {
    const r = canvas.getBoundingClientRect();
    const [w, h] = [r.width, r.height];
    const p = points(w, h);
    const x = e.clientX - r.left;
    const grab = [['a', 'attack'], ['d', 'decay'], ['r', 'release']].filter(([, k]) => uses.has(k)).sort((m, n) => Math.abs(p[m[0]][0] - x) - Math.abs(p[n[0]][0] - x))[0];
    if (!grab) return;
    canvas.setPointerCapture(e.pointerId);
    const quarter = (w - 24) / 4;
    const from = { attack: 12, decay: p.a[0] + 8, release: p.s[0] + 6 }[grab[1]];
    const move = (m) => {
      ctx.live((t) => {
        t.synth[grab[1]] = relog((m.clientX - r.left - from) / quarter, spec(grab[1]));
        if (grab[1] === 'decay' && uses.has('sustain')) t.synth.sustain = clamp((h - foot - (m.clientY - r.top)) / (h - foot - 14), spec('sustain')[0], spec('sustain')[1], 0.5);
      });
      say();
    };
    move(e);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('lostpointercapture', () => canvas.removeEventListener('pointermove', move), { once: true });
  });
  return { node: el('div', 'envelope-box', el('b', '', 'Volumen en el tiempo'), canvas, out), frame: pic.frame, render: say };
}
