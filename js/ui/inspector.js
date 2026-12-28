// Inspector: the selected track (look, sound, main controls) and the selected clip.
import * as arrange from '../arrange.js';
import { mixEditor } from './mix-editor.js';
import { isFrozen, isQuick } from '../frozen.js';
import { CLIP_SPEC, patternSteps, STEPS_PER_BAR, trackOf } from '../project.js';
import { applySound, soundName, soundOptions } from '../soundlab.js';
import { chooseTake } from '../takes.js';
import { KINDS, SWATCHES, trackLook } from '../tracks.js';
import { button, checkbox, el, fmt, menu, redraw, select, slider, textField } from './controls.js';
import { restoreNotes } from './bounce.js';
import { iconChoices, trackArt } from './icons.js';
import { fxKnob, MIX, mixerKnob } from './params.js';
import { tempoPanel } from './tempo.js';
import { KEY_SOLFEGE } from '../theory.js';
import { tunerDialog } from './tuner.js';
import { looseName } from './vst.js';

const ICON_NAMES = { snap: 'Chasquido', conga: 'Congas', tambourine: 'Pandereta', drummachine: 'Caja de ritmos', sub: 'Subgrave', ukulele: 'Ukelele', piano: 'Piano', organ: 'Órgano', accordion: 'Acordeón', synth: 'Sintetizador', choir: 'Coro', marimba: 'Marimba', kalimba: 'Kalimba', steelpan: 'Pailas', flute: 'Flauta', trumpet: 'Trompeta', megaphone: 'Megáfono', wave: 'Onda', cassette: 'Casete', vinyl: 'Vinilo', whistle: 'Silbato', star: 'Estrella', moon: 'Luna', sun: 'Sol', bolt: 'Rayo', flame: 'Llama', heart: 'Corazón', ghost: 'Fantasma', robot: 'Robot' };

export const presetOptions = (ui, none = 'Ajustado a mano') => soundOptions(ui, none);

export function inspector(app, root) {
  function lookMenu(anchor, t) {
    const look = trackLook(t);
    const set = (label, patch) => app.commit(label, (p) => Object.assign(trackOf(p, t.id), patch));
    const icons = el('div', 'icon-grid', ...iconChoices().map((name) => button('', () => { set('Cambiar icono', { icon: name }); anchor.click(); }, { className: 'btn icon-btn', art: name, artSize: 30, title: ICON_NAMES[name] ?? KINDS[name]?.name ?? name, pressed: look.icon === name })));
    const colors = el('div', 'swatches', ...SWATCHES.map((c, i) => {
      const b = button('', () => { set('Cambiar color', { color: c }); anchor.click(); }, { className: 'swatch', label: `Color ${i + 1}`, pressed: look.color === c });
      b.style.setProperty('--c', c);
      return b;
    }));
    const custom = document.createElement('input');
    custom.type = 'color';
    custom.value = look.color;
    custom.addEventListener('change', () => set('Cambiar color', { color: custom.value }));
    menu(anchor, [
      { title: 'Color' }, colors, el('label', 'control inline-color', el('span', 'row', 'Otro color'), custom),
      { title: 'Icono' }, icons,
      { text: 'Volver a lo automático', icon: 'spark', disabled: look.autoColor && look.autoIcon, run: () => set('Aspecto automático', { color: null, icon: null }) },
    ], { className: 'look-menu' });
  }

  /** Own tuning of a track: how far each of the twelve notes moves, and the way back. Only shown when there is one. */
  function tuningPanel(t) {
    const bars = el('div', 'tune-bars', ...t.tuning.cents.map((c, i) => { const b = el('span', c ? 'moved' : '', el('i'), el('small', '', KEY_SOLFEGE[i])); b.style.setProperty('--v', c / 100); b.title = `${KEY_SOLFEGE[i]}: ${c > 0 ? '+' : ''}${c} cents`; return b; }));
    bars.setAttribute('role', 'img');
    bars.setAttribute('aria-label', `Afinación ${t.tuning.name}: ${t.tuning.cents.map((c, i) => c && `${KEY_SOLFEGE[i]} ${c > 0 ? '+' : ''}${c} cents`).filter(Boolean).join(', ')}`);
    return el('div', 'tune-box', el('div', 'tune-head', el('b', '', t.tuning.name), button('Doce notas iguales', () => app.commit('Quitar la afinación propia', (p) => { delete trackOf(p, t.id).tuning; }), { className: 'btn small', key: 'tune-off', title: 'Quitar esta afinación de la pista. Las notas no cambian de sitio.' })), bars);
  }

  function trackPanel(t) {
    const look = trackLook(t);
    const face = button('', () => lookMenu(face, trackOf(app.project, t.id)), { className: 'face', title: 'Cambiar color e icono', key: 'face' });
    face.append(trackArt(look.icon, 52));
    face.style.setProperty('--c', look.color);
    const m = (key) => mixerKnob(app, t.id, key, ...MIX[key], { scope: 'i' });
    return el('section', 'insp-block',
      el('div', 'insp-head', face, textField({ label: 'Nombre de la pista', hideLabel: true, value: t.name, maxLength: 40, key: 'track-name', className: 'track-title', onChange: (v) => app.commit('Cambiar nombre de pista', (p) => { trackOf(p, t.id).name = v.trim() || KINDS[t.kind].name; }) })),
      el('p', 'muted', `${KINDS[t.kind].name}${look.autoColor && look.autoIcon ? ' · color e icono automáticos' : ''}`),
      isFrozen(app.project, t) && el('div', 'frozen-note', el('p', '', `${isQuick(t) ? 'Congelada: suena' : 'Suena'} como audio en «${trackOf(app.project, t.frozen.to).name}».${isQuick(t) ? ' Si cambias sus notas, descongélala para oírlas.' : ''}`), button(isQuick(t) ? 'Descongelar pista' : 'Volver a las notas', () => restoreNotes(app, t.id), { className: 'btn small', icon: isQuick(t) ? 'snow' : 'undo', key: 'restore-notes' })),
      t.type === 'synth' && t.synth.engine !== 'vocal' && select({ label: 'Sonido', key: 'preset', options: presetOptions(app.ui, looseName(t)), value: soundName(app.ui, t.preset) ? t.preset : '', onChange: (v) => { if (!v) return; app.commit('Cambiar sonido', (p) => applySound(trackOf(p, t.id), v, app.ui)); app.audition(t.id, t.kind === 'bass' ? 40 : 64, 0.85, 0.5); } }),
      el('div', 'knobs', m('volume'), m('pan'), m('reverb'), m('delay'), t.fx.compMode === 'full' ? button('Dinámica', () => mixEditor(app, t.id), { className: 'btn small' }) : fxKnob(app, t.id, 'comp', 'Compresión', fmt.pct, { scope: 'i' }), t.kind !== 'kick' && m('duck')),
      t.tuning && tuningPanel(t),
      button('Abrir instrumento', () => app.panels.windows.show(t.id), { className: 'btn small accent', icon: 'keys', key: 'open-plugin' }),
      button('Todo el sonido', () => app.setUi({ dockTab: 'sound', dockOpen: true }), { className: 'btn small', icon: 'gear', key: 'open-sound' }),
      button(t.mods?.length ? `Movimiento · ${t.mods.length}` : 'Movimiento', () => app.run.movement(), { className: 'btn small', icon: 'curve', key: 'open-movement', title: 'Mandos que se mueven solos, a ritmo' }),
    );
  }

  function clipPanel(c) {
    const p = app.project;
    const get = (q) => arrange.clipById(q, c.id);
    const place = `Compás ${Math.floor(c.start / STEPS_PER_BAR) + 1}, dura ${(c.length / STEPS_PER_BAR).toFixed(c.length % STEPS_PER_BAR ? 2 : 0)}`;
    if (!c.takes) {
      const pattern = p.patterns[c.pattern];
      return el('section', 'insp-block', el('h3', '', `Clip · ${pattern.label || `patrón ${c.pattern}`}`), el('p', 'muted', `${place}. El patrón tiene ${patternSteps(pattern) / 16} compases y se repite solo.`),
        checkbox({ label: 'Silenciado', checked: c.mute, onChange: (v) => app.commit('Silenciar clip', (q) => { get(q).mute = v; }), key: 'clip-mute' }));
    }
    const S = (key, label, format, opts = {}) => {
      const [min, max] = CLIP_SPEC[key];
      return slider({ label, min, max: opts.max ?? max, step: opts.step ?? 1, value: c[key], format, key: `clip:${key}`, onInput: (v) => app.live((q) => { get(q)[key] = v; }) });
    };
    const buffer = app.buffers.get(c.active);
    const seconds = buffer?.duration ?? 60;
    const takes = c.takes.map((id, i) => [id, `${i + 1} · ${p.pool.find((x) => x.id === id)?.name ?? 'Toma'}`]);
    return [el('section', 'insp-block', el('h3', '', 'Toma de audio'), el('p', 'muted', `${place}. ${buffer ? `${buffer.duration.toFixed(1)} s, ${buffer.numberOfChannels === 2 ? 'estéreo' : 'mono'}` : 'El audio no está en este navegador'}.`),
      c.takes.length > 1 && select({ label: 'Toma que suena', key: 'clip-take', options: c.comp ? [['', 'Combinada por tramos'], ...takes] : takes, value: c.comp ? '' : c.active, onChange: (v) => v && app.commit('Elegir toma', (q) => chooseTake(get(q), v)) }),
      S('gain', 'Ganancia', fmt.gain, { step: 0.01 }),
      S('nudgeMs', 'Adelantar o atrasar', fmt.ms),
      S('trimMs', 'Recorte al inicio', fmt.sec2 ?? ((v) => `${(v / 1000).toFixed(2)} s`), { max: Math.max(1000, Math.round(seconds * 1000)), step: 10 }),
      S('fadeInMs', 'Fundido de entrada', fmt.ms),
      S('fadeOutMs', 'Fundido de salida', fmt.ms),
      S('pitch', 'Afinación (cambia la velocidad)', fmt.semi),
      S('fine', 'Afinación fina', fmt.cents),
      el('div', 'row-wrap',
        checkbox({ label: 'Al revés', checked: c.reverse, key: 'clip-reverse', onChange: (v) => app.commit('Invertir toma', (q) => { get(q).reverse = v; }) }),
        checkbox({ label: 'Silenciada', checked: c.mute, key: 'clip-mute', onChange: (v) => app.commit('Silenciar clip', (q) => { get(q).mute = v; }) })),
      button(c.fix ? 'Afinar y encajar (con arreglos)' : 'Afinar y encajar', () => tunerDialog(app, c.id), { className: 'btn', icon: 'mic', key: 'clip-tuner', disabled: !buffer, title: 'Cada nota de la voz sobre su tecla y cada sonido en su compás' }),
    ), tempoPanel(app, c)];
  }

  return {
    render() {
      if (!app.ui.inspector) return root.replaceChildren();
      const t = trackOf(app.project, app.sel.track);
      const clips = app.project.clips.filter((c) => app.sel.clips.has(c.id));
      redraw(root, trackPanel(t),
        clips.length === 1 && clipPanel(clips[0]),
        clips.length > 1 && el('section', 'insp-block', el('h3', '', `${clips.length} clips elegidos`), el('p', 'muted', 'Arrástralos juntos. Con Ctrl los copias.')));
    },
  };
}
