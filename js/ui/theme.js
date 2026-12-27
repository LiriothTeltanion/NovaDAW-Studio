// Themes are CSS variable sets (see css/app.css); this module only switches them.
import { asset } from '../assets.js';
import { setRichIcons } from './icons.js';
import { setNoteNames } from '../util.js';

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
  applyOwn(ui);
  setRichIcons(ui.richIcons !== false);
  setNoteNames(ui.noteNames);
  root.dataset.motion = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : ui.motion ?? 'full';
}

let ownPicture = null;
export const setOwnPicture = (blob) => { if (ownPicture) URL.revokeObjectURL(ownPicture); ownPicture = blob ? URL.createObjectURL(blob) : null; };
export const hasOwnPicture = () => Boolean(ownPicture);

/** Picture behind the panels. `auto` follows the style of the song. */
export function applyScene(ui, own) {
  const root = document.documentElement;
  const id = ui.scene === 'auto' ? own ?? 'ondas2' : ui.scene;
  const on = Boolean(id) && ui.scene !== 'off' && ui.glass;
  root.dataset.scene = on ? 'on' : 'off';
  if (!on) return;
  const url = ui.scene === 'own' && ownPicture ? `url("${ownPicture}")` : `url("${asset(`art/fondos/${id === 'own' ? 'ondas2' : id}.webp`)}")`;
  if (root.style.getPropertyValue('--scene') !== url) root.style.setProperty('--scene', url);
  root.style.setProperty('--scene-level', String(ui.sceneLevel ?? 0.55));
}
/** Colours and shapes chosen by the user, on top of any theme. */
export const OWN_COLORS = [['bg', 'Fondo', ['--bg']], ['panel', 'Paneles', ['--surface']], ['text', 'Texto', ['--text', '--clip-text']], ['muted', 'Texto suave', ['--muted']], ['select', 'Selección', ['--select']], ['grid', 'Rejilla', ['--grid', '--grid-alt']]];
export const FONTS = [['', 'La del sistema'], ['Georgia, "Times New Roman", serif', 'Clásica'], ['"Cascadia Mono", Consolas, monospace', 'De máquina'], ['"Trebuchet MS", "Segoe UI", sans-serif', 'Redondeada'], ['Verdana, "Segoe UI", sans-serif', 'Ancha y clara']];
function applyOwn(ui) {
  const root = document.documentElement;
  const put = (name, value) => (value ? root.style.setProperty(name, value) : root.style.removeProperty(name));
  const own = ui.colors ?? {};
  for (const [id, , vars] of OWN_COLORS) for (const v of vars) put(v, /^#[0-9a-f]{6}$/i.test(own[id] ?? '') ? own[id] : null);
  put('--bg-wash', own.bg ? `radial-gradient(90rem 40rem at 78% -12%, color-mix(in srgb, ${own.bg}, var(--accent) 16%) 0%, transparent 62%)` : null);
  put('--glass', own.panel ? (ui.glass ? `color-mix(in srgb, ${own.panel} ${Math.round((ui.glassTint ?? 0.68) * 100)}%, transparent)` : own.panel) : null);
  put('--round', ui.round === 12 ? null : `${ui.round}px`);
  put('--blur', ui.blur === 20 ? null : `${ui.blur}px`);
  put('--space', ui.space === 8 ? null : `${ui.space}px`);
  put('--row', ui.rowSize ? `${ui.rowSize}px` : null);
  put('--fs', ui.textSize ? `${ui.textSize}px` : null);
  put('--explorer-w', ui.explorerWidth === 270 ? null : `${ui.explorerWidth}px`);
  put('--font', ui.font || null);
  document.body.dataset.explorerSide = ui.explorerSide;
}
export const isLight = () => document.documentElement.dataset.theme === 'papel';

/** Resolved value of a theme variable, for canvas drawing. */
export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
