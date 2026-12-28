// The drawer beside a stage: tabs, a panel that says when there is more below, and a lamp that follows the sound.
import { button, el } from '../controls.js';
import { still } from './scene.js';

/**
 * @returns {{ side, tabs, panel, glow(level) }} `glow` takes the loudness of this moment, from 0 to 1
 */
export function drawer(app, label) {
  const tabs = el('div', 'kit-tabs');
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', label);
  const panel = el('div', 'kit-panel');
  panel.setAttribute('role', 'tabpanel');
  // One light falls on the leather or the velvet, behind the plates; the other makes metal and lacquer gleam in front.
  const lights = [el('div', 'side-lamp'), el('div', 'side-gleam')];
  for (const x of lights) x.setAttribute('aria-hidden', 'true');
  const more = button('Más ajustes', () => panel.scrollBy({ top: panel.clientHeight * 0.8, behavior: still(app) ? 'auto' : 'smooth' }), { className: 'btn small side-more', icon: 'down', key: 'side-more' });
  const side = el('div', 'kit-side plugin-lower', lights[0], tabs, panel, more, lights[1]);
  let left = null;
  const look = () => {
    const now = panel.scrollHeight - panel.clientHeight - panel.scrollTop > 24;
    if (now === left) return;
    left = now;
    // The button leaves without taking the keyboard with it.
    if (!now && document.activeElement === more) panel.querySelector('[tabindex="0"], button, select')?.focus({ preventScroll: true });
    side.toggleAttribute('data-more', now);
    more.hidden = !now;
  };
  panel.addEventListener('scroll', look, { passive: true });
  const size = new ResizeObserver(look);
  size.observe(panel);
  new MutationObserver(look).observe(panel, { childList: true });
  let shown = -1;
  return {
    side, tabs, panel,
    glow(level) {
      const v = still(app) ? 0.12 : Math.round((0.12 + 0.88 * Math.min(1, level)) * 25) / 25;
      if (v === shown) return;
      shown = v;
      for (const x of lights) x.style.opacity = v;
    },
  };
}
