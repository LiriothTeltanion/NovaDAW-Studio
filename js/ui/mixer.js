// Mixer: vertical faders with meters, equalizer and sends per track, master section.
import { groupById, isGroup, mixerOrder, usesComp } from '../groups.js';
import { listeningTools } from './listening.js';
import { groupMenu, mixEditor } from './mix-editor.js';
import { DELAY_BEATS, MIXER_SPEC, trackOf } from '../project.js';
import { trackLook } from '../tracks.js';
import { button, checkbox, el, fmt, redraw, select } from './controls.js';
import { icon } from './icons.js';
import { masterKnob, MIX, mixerKnob, specKnob } from './params.js';

const DELAY_NAMES = { 0.25: 'Semicorchea', 0.5: 'Corchea', 0.75: 'Corchea con puntillo', 1: 'Negra' };

function fader(app, { value, label, key, set, def }) {
  const out = el('output', 'fader-out', fmt.gain(value));
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', min: 0, max: 1.2, step: 0.01, value, className: 'fader' });
  input.dataset.key = key;
  input.setAttribute('aria-label', label);
  input.setAttribute('aria-valuetext', fmt.gain(value));
  let begun = false;
  const write = (v) => {
    if (!begun) app.commit(label, () => {}, { render: false });
    begun = true;
    out.textContent = fmt.gain(v);
    input.setAttribute('aria-valuetext', fmt.gain(v));
    app.live((p) => set(p, v));
  };
  input.addEventListener('input', () => write(Number(input.value)));
  input.addEventListener('change', () => { begun = false; app.refresh(); });
  input.addEventListener('dblclick', () => { input.value = def; write(def); begun = false; app.refresh(); });
  input.title = 'Doble clic: valor inicial';
  return [input, out];
}

export function mixerPanel(app) {
  function strip(t) {
    const bus = isGroup(t);
    const channel = (p) => (bus ? groupById(p, t.id) : trackOf(p, t.id)).mixer;
    const look = bus ? { color: t.color } : trackLook(t);
    const open = () => mixEditor(app, t.id);
    const K = (key) => bus ? specKnob(app, MIXER_SPEC, key, MIX[key][0], channel, MIX[key][1], { key: 'bus-' + t.id + '-' + key }) : mixerKnob(app, t.id, key, ...MIX[key], { scope: 'm' });
    const toggle = (key, label) => () => app.commit(label, (p) => { const m = channel(p); m[key] = !m[key]; });
    const [input, out] = fader(app, { value: t.mixer.volume, label: `Volumen de ${t.name}`, key: `fader:${t.id}`, def: bus ? 1 : 0.8, set: (p, v) => { channel(p).volume = v; } });
    const meter = el('i', 'meter tall');
    meter.dataset.meter = t.id;
    const active = [t.fx.filterType !== 'off' && 'Filtro', t.fx.drive >= 0.01 && 'Saturación', t.fx.amp >= 0.01 && 'Amplificador', t.fx.crush >= 0.01 && 'Bits', t.fx.chorus >= 0.01 && 'Chorus', usesComp(t) && 'Compresor'].filter(Boolean);
    const node = el('div', `strip${app.sel.track === t.id ? ' selected' : ''}`,
      button(t.name, bus ? open : () => app.selectTrack(t.id), { className: 'strip-name', icon: bus ? 'faders' : undefined, art: look.icon, artSize: 26, key: `strip:${t.id}`, pressed: app.sel.track === t.id }),
      el('div', 'strip-body', el('div', 'strip-main', el('div', 'fader-box', input), meter), el('div', 'strip-knobs', K('high'), K('reverb'), K('mid'), K('delay'), K('low'), K('pan'))),
      el('div', 'strip-actions', button('EQ', open, { className: 'strip-fx', key: 'eq-' + t.id, label: 'Ecualizador y compresor de ' + t.name }),
        !bus && button(active.length ? active.join(', ') : 'Efectos', () => { app.sel.track = t.id; app.setUi({ dockTab: 'sound' }); }, { className: `strip-fx${active.length ? ' on' : ''}`, key: `fxs:${t.id}`, title: `Efectos de ${t.name}` })),
      el('div', 'strip-foot', out, el('div', 'track-buttons', button('M', toggle('mute', 'Silenciar pista'), { className: 'ms mute', pressed: t.mixer.mute, label: `Silenciar ${t.name}`, key: `mm:${t.id}` }), button('S', toggle('solo', 'Solo de pista'), { className: 'ms solo', pressed: t.mixer.solo, label: `Solo de ${t.name}`, key: `ms:${t.id}` }))));
    if (bus) node.classList.add('bus');
    node.style.setProperty('--c', look.color);
    return node;
  }

  function master(p) {
    const K = (key, label, format, options) => masterKnob(app, key, label, format, options);
    const [input, out] = fader(app, { value: p.master.volume, label: 'Volumen del máster', key: 'fader:master', def: 0.85, set: (q, v) => { q.master.volume = v; } });
    const meter = el('i', 'meter tall');
    meter.dataset.meter = 'master';
    return el('div', 'strip master',
      el('div', 'master-groups',
        el('fieldset', '', el('legend', '', 'Fuerza'), K('push', 'Empuje', fmt.db), K('compThreshold', 'Umbral', fmt.db), K('compRatio', 'Ratio', (v) => `${v.toFixed(1)}:1`)),
        el('fieldset', '', el('legend', '', 'Tono'), K('low', 'Graves', fmt.db), K('mid', 'Medios', fmt.db), K('high', 'Agudos', fmt.db)),
        el('fieldset', '', el('legend', '', 'Reverb'), K('reverbSize', 'Tamaño', fmt.sec), K('reverbDecay', 'Caída', fmt.num)),
        el('fieldset', '', el('legend', '', 'Eco'), K('delayFeedback', 'Repetición', fmt.pct), K('delayTone', 'Tono', fmt.hz, { log: true }),
          select({ label: 'Tiempo', key: 'delay-beats', options: DELAY_BEATS.map((b) => [b, DELAY_NAMES[b]]), value: p.master.delayBeats, onChange: (v) => app.commit('Tiempo del eco', (q) => { q.master.delayBeats = Number(v); }) }))),
      el('div', 'master-side',
        el('div', 'strip-main', el('div', 'fader-box', input), meter), out,
        checkbox({ label: 'Limitador', checked: p.master.limiter, key: 'limiter', title: 'Evita que la mezcla pase de −1 dB', onChange: (v) => app.commit('Limitador', (q) => { q.master.limiter = v; }) }),
        checkbox({ label: 'Mezcla lista', checked: p.done.mix, key: 'mix-done', title: 'Marca este paso de la ruta', onChange: (v) => app.commit('Marcar mezcla', (q) => { q.done.mix = v; }) }),
        button('Máster · EQ', () => mixEditor(app, 'master'), { className: 'btn small', key: 'eq-master' })));
  }

  return {
    render(root) {
      const p = app.project;
      const scroll = el('div', 'mixer', ...mixerOrder(p).flatMap(({ group, tracks }) => [...(group ? [strip(group)] : []), ...tracks.map(strip)]));
      scroll.dataset.scroll = 'mixer';
      redraw(root, el('div', 'mix-bar',
        button('Grupos', (e) => groupMenu(app, e.currentTarget), { className: 'btn small', icon: 'plus', key: 'mix-groups' }),
        button('EQ y dinámica · ' + trackOf(p, app.sel.track).name, () => mixEditor(app, app.sel.track), { className: 'btn small', icon: 'curve', key: 'mix-edit' }),
        button('Cadenas', () => app.run.chains(), { className: 'btn small', icon: 'route', key: 'mix-chains', title: 'Efectos listos para la pista elegida, los tuyos y mezclas enteras' }),
        button('Sonoridad', () => app.run.loudness(), { className: 'btn small', icon: 'wave', key: 'mix-loudness', title: 'Mide la mezcla y mira qué hará cada plataforma con ella' }), ...listeningTools(app)),
        el('div', 'mixer-wrap', scroll, master(p)));
    },
  };
}
