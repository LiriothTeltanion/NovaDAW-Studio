// Builds the front of an instrument from its plan: knobs in their seats, buttons in their tray, one lamp for everything.
import { el } from '../controls.js';
import { CABINET, PANEL } from './cabinet-plan.js';

/** Without a graphics card the glass behind an open window rests too. A mark on the page is far cheaper than a :has() rule. */
export const markPlain = (on = Boolean(document.querySelector('.plugin.plain'))) => document.documentElement.classList.toggle('plain-window', on);

/** The front as one object: places the knobs in their seats, the buttons in their tray and the view behind its glass. */
export function cabinet(id, ctx, side, controls, view, graphics = true) {
  const plan = CABINET[id];
  if (!plan) return null;
  const [W, H] = PANEL;
  const pc = (v, all) => `${((v / all) * 100).toFixed(3)}%`;
  ctx.node.classList.add('cabinet');
  ctx.node.classList.toggle('plain', !graphics); // blurring what is behind costs 45 frames a second without a graphics card
  if (!graphics) markPlain(true);
  side.classList.add('cab-side');
  controls.classList.add('cab-controls');
  side.style.setProperty('--dial', `${((plan.r * 2.06) / W * 100).toFixed(2)}cqw`);
  const [x, y, w, h] = plan.view;
  if (view) {
    view.classList.add('cab-view');
    Object.assign(view.style, { left: pc(x, W), top: pc(y, H), width: pc(w, W), height: pc(h, H) });
  }
  // One lamp for the whole window. Only its opacity changes, so the graphics card does all the work.
  const lamp = el('div', 'cab-lamp');
  lamp.setAttribute('aria-hidden', 'true');
  ctx.node.append(lamp);
  let last = -1;
  return {
    seat(knobs, actions) {
      knobs.forEach((k, i) => {
        const [a, b] = plan.knobs[i];
        k.classList.add('cab-knob');
        if (plan.plate[1] > 60) k.classList.add('tall');
        Object.assign(k.style, { left: pc(a, W), top: pc(b, H) });
        k.style.setProperty('--plate', `${((plan.plate[2] / W) * 100).toFixed(2)}cqw`);
        k.style.setProperty('--wide', `${((plan.plate[0] / W) * 100).toFixed(2)}cqw`);
      });
      if (actions) actions.style.top = pc(plan.acts, H);
      return [...knobs, actions];
    },
    frame(st, still) {
      const v = still ? 0.12 : Math.min(1, 0.1 + st.level * 0.85 + st.hit * 0.3);
      if (Math.abs(v - last) < 0.004) return;
      last = v;
      lamp.style.opacity = v.toFixed(3);
    },
  };
}
