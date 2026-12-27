// Themes are CSS variable sets (see css/app.css); this module only switches them.
import { asset } from '../assets.js';
import { setRichIcons } from './icons.js';

export const THEMES = [
  ['noche', 'Noche neón'], ['amanecer', 'Amanecer en el Néguev'], ['tormenta', 'Neón pesado'], ['aurora', 'Aurora'], ['cassette', 'Cinta de madrugada'], ['tropical', 'Trópico'], ['grafito', 'Grafito'], ['papel', 'Papel (claro)'],
];
export const DENSITIES = [['compact', 'Compacta'], ['normal', 'Normal'], ['large', 'Amplia']];
export const ACCENTS = [['', 'El del tema'], ['#3ef0ff', 'Cian'], ['#ff7ab8', 'Rosa'], ['#b18cff', 'Violeta'], ['#7dffa8', 'Verde'], ['#ffd166', 'Ámbar'], ['#ff8a5c', 'Coral']];

/** Relative luminance, to choose dark or light text over a colour. */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function applyTheme(ui) {
  const root = document.documentElement;
  root.dataset.theme = THEMES.some(([id]) => id === ui.theme) ? ui.theme : 'noche';
  root.dataset.density = ui.density;
  root.dataset.glass = ui.glass ? 'on' : 'off';
  root.style.setProperty('--dock-h', `${ui.dockHeight}px`);
  // A custom accent only applies where it can be read: the light theme keeps its own dark one.
  const accent = /^#[0-9a-f]{6}$/i.test(ui.accent ?? '') && !isLight() ? ui.accent : null;
  for (const [name, value] of [['--accent', accent], ['--on-accent', accent && (luminance(accent) > 0.3 ? '#0b0a18' : '#ffffff')]]) value ? root.style.setProperty(name, value) : root.style.removeProperty(name);
  setRichIcons(ui.richIcons !== false);
}

/** Picture behind the panels. `auto` follows the style of the song. */
export function applyScene(ui, own) {
  const root = document.documentElement;
  const id = ui.scene === 'auto' ? own ?? 'ondas2' : ui.scene;
  const on = Boolean(id) && ui.scene !== 'off' && ui.glass;
  root.dataset.scene = on ? 'on' : 'off';
  if (!on) return;
  const url = `url("${asset(`art/fondos/${id}.webp`)}")`;
  if (root.style.getPropertyValue('--scene') !== url) root.style.setProperty('--scene', url);
  root.style.setProperty('--scene-level', String(ui.sceneLevel ?? 0.55));
}
export const isLight = () => document.documentElement.dataset.theme === 'papel';

/** Resolved value of a theme variable, for canvas drawing. */
export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
