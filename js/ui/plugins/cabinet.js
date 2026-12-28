import { el } from '../controls.js';

// Where every control sits on the front of each instrument. The pictures of art/plugins/panel-*.webp are drawn from
// these same numbers, so the knobs fall in their seats. Units: a panel of 814 × 1030.
export const PANEL = [814, 1030];

/** knobs: centres; r: radius of the seat; plate: [width, height, distance below]; view: the envelope; acts: the buttons */
export const CABINET = {
  neon: { knobs: [[215, 142], [599, 142], [215, 404], [599, 404]], r: 86, plate: [300, 46, 126], view: [64, 690, 686, 282], acts: 614 },
  grave: { knobs: [[215, 476], [599, 476], [215, 740], [599, 740]], r: 88, plate: [306, 46, 128], view: [62, 58, 690, 276], acts: 948 },
  prisma: { knobs: [[122, 262], [308, 152], [506, 152], [692, 262]], r: 76, plate: [172, 74, 128], view: [56, 520, 702, 306], acts: 918 },
  pliegue: { knobs: [[122, 144], [312, 246], [502, 144], [692, 246]], r: 78, plate: [176, 74, 130], view: [60, 510, 694, 308], acts: 918 },
  madera: { knobs: [[122, 176], [312, 176], [502, 176], [692, 176]], r: 76, plate: [166, 74, 132], view: [64, 580, 686, 290], acts: 948 },
  valvula: { knobs: [[122, 562], [312, 562], [502, 562], [692, 562]], r: 76, plate: [172, 74, 132], view: [72, 74, 670, 300], acts: 868 },
  cuerda: { knobs: [[232, 152], [582, 152], [232, 430], [582, 430]], r: 90, plate: [290, 46, 134], view: [64, 712, 686, 262], acts: 638 },
  niebla: { knobs: [[122, 250], [312, 250], [502, 250], [692, 250]], r: 74, plate: [160, 74, 130], view: [64, 580, 686, 290], acts: 948 },
  clasico: { knobs: [[222, 142], [592, 142], [222, 766], [592, 766]], r: 84, plate: [296, 46, 124], view: [86, 340, 642, 268], acts: 960 },
  garganta: { knobs: [[172, 154], [642, 154], [172, 790], [642, 790]], r: 84, plate: [270, 46, 124], view: [92, 358, 630, 252], acts: 960 },
  operador: { knobs: [[215, 142], [599, 142], [215, 408], [599, 408]], r: 86, plate: [300, 46, 128], view: [64, 682, 686, 306], acts: 612 },
  horizonte: { knobs: [[215, 142], [599, 142], [215, 408], [599, 408]], r: 86, plate: [300, 46, 128], view: [64, 682, 686, 306], acts: 612 },
};

/** The front as one object: places the knobs in their seats, the buttons in their tray and the view behind its glass. */
export function cabinet(id, ctx, side, controls, view) {
  const plan = CABINET[id];
  if (!plan) return null;
  const [W, H] = PANEL;
  const pc = (v, all) => `${((v / all) * 100).toFixed(3)}%`;
  ctx.node.classList.add('cabinet');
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
