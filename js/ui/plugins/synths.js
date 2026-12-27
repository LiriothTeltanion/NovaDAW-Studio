// Windows of the synthesizers: each one draws what it does and lets you play with it on the screen.
import { SYNTHS } from '../../engines.js';
import { MACROS, macroValue, setMacro } from '../../soundlab.js';
import { el, fmt, knob, redraw } from '../controls.js';
import { registerPlugin, stage } from './window.js';

function simple(id) {
  const s = SYNTHS[id];
  registerPlugin(id, { title: s.name, color: s.color, width: 760, height: 520, build(ctx) {
    const screen = stage('plugin-screen', (g, w, h, st) => { g.strokeStyle = s.color; g.beginPath(); for (let x = 0; x < w; x += 2) g.lineTo(x, h / 2 + (st.wave?.[Math.floor((x / w) * st.wave.length)] ?? 0) * h * 0.4); g.stroke(); }, `Onda de ${s.name}`);
    const controls = el('div', 'plugin-controls');
    ctx.body.append(screen.canvas, controls);
    return { frame: screen.frame, render() { const t = ctx.track(); redraw(controls, MACROS[s.engine].map((m, i) => knob({ label: m[0], min: 0, max: 1, value: macroValue(t, m), format: fmt.pct, key: `plug:${t.id}:${i}`, onInput: (x) => ctx.live((y) => setMacro(y, m, x)) }))); } };
  } });
}
for (const id of Object.keys(SYNTHS)) simple(id);
