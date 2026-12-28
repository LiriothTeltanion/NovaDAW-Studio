// The part every instrument window shares: the effects of the sound as small controls, the two wheels beside the
// keyboard and the ordered pages with everything else.
import { CRAFTED, isCrafted, setMotor } from '../../craft.js';
import { macroValue, MORE, offered, turnMacro } from '../../macros.js';
import { clamp } from '../../util.js';
import { craftTabs } from '../craft-panel.js';
import { button, edit, el, fmt, knob, redraw } from '../controls.js';
import { wideKeys } from './parts.js';

const [WARM, WIDE, ECHO, ROOM, WHEEL, PRESS, LIFE] = MORE;

/** A strip that is moved with a finger; `back` returns to zero when it is let go, as the pressure of a hand does. */
function strip(ctx, macro, { back = false, hint }) {
  const [name] = macro;
  const thumb = el('i', 'hand-thumb');
  const node = el('div', 'hand-strip', el('span', 'hand-slot', thumb), el('small', '', name));
  const slot = node.firstChild;
  slot.tabIndex = 0;
  slot.dataset.key = `strip:${name}`;
  slot.setAttribute('role', 'slider');
  slot.setAttribute('aria-label', name);
  slot.setAttribute('aria-orientation', 'vertical');
  slot.setAttribute('aria-valuemin', '0');
  slot.setAttribute('aria-valuemax', '100');
  node.title = hint;
  const show = () => { const v = macroValue(ctx.track(), macro); slot.style.setProperty('--at', v); slot.setAttribute('aria-valuenow', String(Math.round(v * 100))); };
  const put = (v) => { ctx.live((t) => turnMacro(t, macro, clamp(v, 0, 1, 0))); show(); };
  slot.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    e.preventDefault();
    slot.setPointerCapture(e.pointerId);
    const r = slot.getBoundingClientRect();
    const move = (m) => put(1 - (m.clientY - r.top - 9) / (r.height - 18));
    edit.begin(name);
    move(e);
    slot.addEventListener('pointermove', move);
    slot.addEventListener('lostpointercapture', () => { slot.removeEventListener('pointermove', move); if (back) put(0); edit.finish(); }, { once: true });
  });
  slot.addEventListener('keydown', (e) => {
    const v = macroValue(ctx.track(), macro);
    const to = { ArrowUp: v + 0.05, ArrowRight: v + 0.05, ArrowDown: v - 0.05, ArrowLeft: v - 0.05, Home: 0, End: 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    edit.begin(name);
    put(to);
    edit.finishSoon();
  });
  return { node, show };
}

/** Everything under the picture. `low` is the first key; `hint` the line that says what the picture does. */
export function finishing(ctx, { low, hint, title = 'Todos los ajustes', editor }) {
  const { app, track } = ctx;
  const state = { page: 'sonido' };
  // What the new engine had, so that going to the classic one and back compares the two without losing anything.
  let kept = null;
  const swap = () => {
    const t = track();
    const on = isCrafted(t.synth);
    if (on) kept = { id: t.id, preset: t.preset, craft: structuredClone(t.synth.craft) };
    const back = !on && kept?.id === t.id && kept.preset === t.preset ? kept.craft : null;
    ctx.commit(on ? 'Sonido clásico' : 'Sonido nuevo', (x) => { setMotor(x.synth, !on); if (back) x.synth.craft = { ...structuredClone(back), fx: x.synth.craft.fx ?? undefined }; if (x.synth.craft && !x.synth.craft.fx) delete x.synth.craft.fx; });
    ctx.hear();
    app.status(on ? 'Suena como en las versiones de siempre. Pulsa otra vez para volver al nuevo.' : 'Suena con el motor nuevo. Pulsa otra vez para volver al clásico.', 'good');
  };
  const effects = el('div', 'finish-row');
  const wheel = strip(ctx, WHEEL, { hint: 'Rueda de modulación. Hace lo que diga la página «Modulación».' });
  const press = strip(ctx, PRESS, { back: true, hint: 'Presión sobre la tecla. Vuelve a cero al soltar.' });
  const wheels = el('div', 'hand-strips', wheel.node, press.node);
  const more = el('div', 'plugin-more');
  const extra = el('details', 'plugin-extra', el('summary', '', title), more);
  extra.addEventListener('toggle', () => ctx.redraw());
  const node = el('div', 'plugin-lower plugin-bottom', effects, el('p', 'plugin-hint', hint), el('div', 'plugin-keys', wheels, wideKeys(ctx, { low })), extra);
  const small = (t, m) => knob({ label: m[0], min: 0, max: 1, def: 0, value: macroValue(t, m), format: fmt.pct, key: `more:${t.id}:${m[0]}`, onInput: (x) => ctx.live((y) => turnMacro(y, m, x)) });
  return { node, open(page) { state.page = page; extra.open = true; ctx.redraw(); extra.scrollIntoView({ block: 'start', behavior: 'instant' }); }, render() {
    const t = track();
    const on = isCrafted(t.synth);
    wheels.hidden = !on;
    if (on) { wheel.show(); press.show(); }
    redraw(effects, ...[WARM, WIDE, ECHO, ROOM, LIFE].filter((m) => offered(t, m)).map((m) => small(t, m)),
      CRAFTED.includes(t.synth.engine ?? 'subtractive') && button('', swap, { className: `btn engine-chip${on ? ' on' : ''}`, key: `engine:${t.id}`, pressed: on, label: on ? 'Sonido nuevo. Volver al clásico' : 'Sonido clásico. Pasar al nuevo', title: on ? 'Sonido nuevo: cada nota sale un poco distinta, tocar más fuerte abre el brillo y hay filtros, modulación, rueda y presión. Pulsa para oír el clásico; puedes volver sin perder nada.' : 'Sonido clásico: suena exactamente como en las versiones anteriores. Pulsa para oír el nuevo: notas más vivas, filtros con carácter, modulación, rueda y presión.' }));
    const chip = effects.querySelector('.engine-chip');
    chip?.append(el('i', 'engine-lever'), el('span', '', el('b', '', on ? 'Sonido nuevo' : 'Sonido clásico'), el('small', '', on ? 'volver al clásico' : 'pasar al nuevo')));
    if (extra.open) redraw(more, ...craftTabs(app, t, state, () => [...(editor?.(t) ?? []), ...app.panels.dock.sound.details(t)], () => ctx.redraw()));
  } };
}
