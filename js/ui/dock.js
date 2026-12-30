// Bottom dock: one tab per job, a shared pattern bar, resizable height.
import { addPattern, insertSection, removePattern } from '../arrange.js';
import { MAX_BARS, PATTERN_IDS, songSteps, STEPS_PER_BAR } from '../project.js';
import { clamp } from '../util.js';
import { autoPanel } from './automation.js';
import { channelsPanel } from './channels.js';
import { button, closeMenu, el, iconButton, menu, redraw, select, textField } from './controls.js';
import { generatePanel } from './generate.js';
import { icon } from './icons.js';
import { lyricsPanel } from './lyricbook.js';
import { midiPanel } from './midi.js';
import { mixerPanel } from './mixer.js';
import { recordPanel } from './record.js';
import { scenesPanel } from './scenes.js';
import { rollPanel } from './roll.js';
import { soundPanel } from './sound.js';

export const DOCK_TABS = [
  { id: 'channels', name: 'Canales', icon: 'grid', pattern: true }, { id: 'roll', name: 'Piano roll', icon: 'keys', pattern: true }, { id: 'mixer', name: 'Mezclador', icon: 'faders' },
  { id: 'sound', name: 'Sonido', icon: 'gear' }, { id: 'lyrics', name: 'Letra', icon: 'lyrics' }, { id: 'auto', name: 'Automatización', icon: 'curve', pattern: true }, { id: 'record', name: 'Grabar', icon: 'mic' },
  { id: 'midi', name: 'Teclado', icon: 'keyboard' }, { id: 'generate', name: 'Generar', icon: 'spark', pattern: true }, { id: 'scenes', name: 'Escenas', icon: 'route' },
];

export function dock(app, root) {
  const panels = { channels: channelsPanel(app), scenes: scenesPanel(app), roll: rollPanel(app), mixer: mixerPanel(app), sound: soundPanel(app), lyrics: lyricsPanel(app), auto: autoPanel(app), record: recordPanel(app), midi: midiPanel(app), generate: generatePanel(app) };
  const body = el('div', 'dock-body');
  body.id = 'dock-body';
  body.setAttribute('role', 'tabpanel');
  const bar = el('div', 'dock-bar');
  const grip = el('div', 'dock-grip');
  grip.tabIndex = 0;
  grip.setAttribute('role', 'separator');
  grip.setAttribute('aria-orientation', 'horizontal');
  grip.setAttribute('aria-label', 'Altura del panel inferior');
  const setHeight = (h) => {
    app.ui.dockHeight = Math.round(clamp(h, 180, innerHeight - 260, 330));
    document.documentElement.style.setProperty('--dock-h', `${app.ui.dockHeight}px`);
  };
  grip.addEventListener('pointerdown', (e) => {
    grip.setPointerCapture(e.pointerId);
    const from = app.ui.dockHeight + e.clientY;
    const move = (m) => setHeight(from - m.clientY);
    grip.addEventListener('pointermove', move);
    grip.addEventListener('lostpointercapture', () => { grip.removeEventListener('pointermove', move); app.saveUi(); app.refresh(); }, { once: true });
  });
  grip.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 24, ArrowDown: -24 }[e.key];
    if (!d) return;
    e.preventDefault();
    setHeight(app.ui.dockHeight + d);
    app.saveUi();
    app.refresh();
  });
  root.append(grip, bar, body);

  function patternMenu(anchor) {
    const p = app.project;
    const id = p.currentPattern;
    const pattern = p.patterns[id];
    menu(anchor, [
      textField({ label: `Nombre del patrón ${id}`, value: pattern.label, maxLength: 24, placeholder: 'Verso, Coro…', onChange: (v) => { closeMenu(); app.commit('Nombrar patrón', (q) => { q.patterns[id].label = v.trim(); }); } }),
      select({ label: 'Duración', options: Array.from({ length: MAX_BARS }, (_, i) => [i + 1, `${i + 1} ${i ? 'compases' : 'compás'}`]), value: pattern.bars, onChange: (v) => app.commit('Cambiar duración del patrón', (q) => { q.patterns[id].bars = Number(v); }) }),
      { text: 'Duplicar patrón', icon: 'copy', run: () => { const n = app.commit('Duplicar patrón', (q) => addPattern(q, { from: id })); if (!n) app.status('Ya usas los 26 patrones.', 'warn'); } },
      { text: 'Vaciar patrón', icon: 'close', run: () => app.commit('Vaciar patrón', (q) => { Object.assign(q.patterns[id], { drums: {}, rolls: {}, notes: {}, automation: [] }); delete q.patterns[id].detail; }) },
      { text: 'Borrar patrón y sus clips', icon: 'trash', danger: true, disabled: Object.keys(p.patterns).length < 2, run: () => app.commit('Borrar patrón', (q) => removePattern(q, id)) },
    ], { className: 'menu-form' });
  }

  function patternBar() {
    const p = app.project;
    const chips = PATTERN_IDS.filter((id) => p.patterns[id]).map((id) => button(id, () => {
      app.live((q) => { q.currentPattern = id; });
      app.refresh();
    }, { className: 'pat', pressed: id === p.currentPattern, title: `Patrón ${id}${p.patterns[id].label ? `: ${p.patterns[id].label}` : ''}`, key: `pat:${id}` }));
    const current = app.pattern();
    const letters = el('div', 'pats', ...chips);
    letters.addEventListener('wheel', (e) => { if (!e.deltaX && letters.scrollWidth > letters.clientWidth) { e.preventDefault(); letters.scrollLeft += e.deltaY; } }, { passive: false });
    // The letter of the open pattern stays in sight, however many there are.
    requestAnimationFrame(() => { const on = letters.querySelector('[aria-pressed="true"]'); if (on) letters.scrollLeft = on.offsetLeft - letters.offsetLeft - (letters.clientWidth - on.offsetWidth) / 2; });
    return el('div', 'pattern-bar', letters,
      iconButton('plus', 'Patrón nuevo', () => { const id = app.commit('Patrón nuevo', (q) => addPattern(q)); if (!id) app.status('Ya usas los 26 patrones.', 'warn'); }, { key: 'pat-new' }),
      button(`${current.label || `Patrón ${p.currentPattern}`} · ${current.bars} c.`, (e) => patternMenu(e.currentTarget), { className: 'btn small', key: 'pat-menu', title: 'Nombre, duración y más' }),
      button('Colocar en la canción', () => {
        const bar = songSteps(p) / STEPS_PER_BAR + 1;
        app.commit('Colocar patrón', (q) => { app.sel.section = insertSection(q, songSteps(q), q.currentPattern).id; });
        app.status(`«${current.label || `Patrón ${p.currentPattern}`}» colocado al final, en el compás ${bar}.`, 'good');
      }, { className: 'btn small', icon: 'plus', key: 'pat-place', title: 'Lo añade al final del arreglo como una sección nueva' }));
  }

  function render() {
    const { ui } = app;
    if (!panels[ui.dockTab]) ui.dockTab = 'channels';
    const tab = DOCK_TABS.find((t) => t.id === ui.dockTab);
    root.dataset.open = ui.dockOpen ? 'on' : 'off';
    const tabs = el('div', 'tabs', ...DOCK_TABS.map((t) => {
      const on = ui.dockOpen && t.id === ui.dockTab;
      const b = button(t.name, () => app.setUi({ dockTab: t.id, dockOpen: !(on) }), { className: 'tab', icon: t.icon, key: `tab:${t.id}` });
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(on));
      b.setAttribute('aria-controls', 'dock-body');
      return b;
    }));
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Paneles');
    tabs.addEventListener('keydown', (e) => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!d) return;
      e.preventDefault();
      const list = [...tabs.children];
      list[(list.indexOf(document.activeElement) + d + list.length) % list.length].focus();
    });
    redraw(bar, tabs, ui.dockOpen && tab.pattern && patternBar(), iconButton(ui.dockOpen ? 'down' : 'up', ui.dockOpen ? 'Plegar el panel' : 'Abrir el panel', () => app.setUi({ dockOpen: !ui.dockOpen }), { key: 'dock-toggle' }));
    if (!ui.dockOpen) return body.replaceChildren();
    body.dataset.tab = ui.dockTab;
    panels[ui.dockTab].render(body);
  }

  const active = () => (app.ui.dockOpen ? panels[app.ui.dockTab] : null);
  return {
    render,
    record: panels.record,
    sound: panels.sound,
    setPlayhead: (step, mode) => active()?.setPlayhead?.(step, mode),
    onBar: (pos) => active()?.onBar?.(pos),
    onNote: (pitch, on) => active()?.onNote?.(pitch, on),
  };
}
export const empty = (name, text, ...actions) => el('div', 'empty', icon(name, 34), el('p', '', text), actions.length ? el('div', 'row-wrap', ...actions) : null);
