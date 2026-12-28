// «Teclado» panel: the connected keyboard, what each of its controls moves right now, and teaching it new jobs.
import { BANK, LEARNABLE, targetName } from '../midimap.js';
import { button, el, fmt, iconButton, redraw, select } from './controls.js';
import { icon } from './icons.js';

const COUNT = ['primer', 'segundo', 'tercer', 'cuarto', 'quinto', 'sexto', 'séptimo', 'octavo', 'noveno'];
const TRANSPORT = [['action:back', 'left', 'Un compás atrás'], ['action:forward', 'right', 'Un compás adelante'], ['action:stop', 'stop', 'Parar'], ['action:play', 'play', 'Reproducir'], ['action:record', 'record', 'Grabar'], ['action:loop', 'loop', 'Bucle']];

export function midiPanel(app) {
  let signature = '';
  let after = null;
  const chosen = { target: 'track:cutoff' };
  const head = el('div', 'panel-bar midi-head');
  const side = el('div', 'midi-side');
  const live = el('p', 'midi-live');
  live.setAttribute('role', 'status');
  const cells = { knobs: [], faders: [], pads: [] };

  // ---------- the drawing: built once, then only its values change ----------

  function part(kind, i) {
    const target = kind === 'knob' ? `slot:${i + 1}` : i === 8 ? 'master' : `strip:${i + 1}`;
    const b = button('', () => learn(target), { className: `midi-${kind}`, key: `midi:${target}` });
    b.append(el('i', 'midi-move'), el('span', 'midi-name'), el('small', 'midi-value'));
    return b;
  }
  function pad(i) {
    const b = button('', () => app.control.tapPad(i), { className: 'midi-pad', key: `midi:pad${i}` });
    b.append(el('b', '', String(i + 1)), el('span', 'midi-name'));
    return b;
  }
  for (let i = 0; i < 9; i++) { cells.knobs.push(part('knob', i)); cells.faders.push(part('fader', i)); }
  for (let i = 0; i < 16; i++) cells.pads.push(pad(i));
  const bankText = el('span', 'midi-bank-text');
  const bankDown = iconButton('left', 'Ocho pistas atrás', () => app.control.setBank(app.control.bank - 1), { key: 'midi-bank-' });
  const bankUp = iconButton('right', 'Ocho pistas adelante', () => app.control.setBank(app.control.bank + 1), { key: 'midi-bank+' });
  const knobTitle = el('h3', '');
  // Pads read like on the keyboard: number 1 is the bottom left corner.
  const padRows = [12, 8, 4, 0].flatMap((from) => cells.pads.slice(from, from + 4));
  const board = el('div', 'midi-board',
    el('section', 'midi-pads', el('h3', '', 'Pads: batería'), el('div', 'midi-pad-grid', ...padRows)),
    el('section', 'midi-controls',
      knobTitle, el('div', 'midi-row', ...cells.knobs),
      el('div', 'midi-bank', el('h3', '', 'Faders: volumen'), bankDown, bankText, bankUp),
      el('div', 'midi-row', ...cells.faders)),
  );
  const tourBox = el('div', 'midi-tour');
  tourBox.setAttribute('role', 'status');
  const view = el('div', 'midi-view', live, el('div', 'midi-main', board, side));
  view.dataset.scroll = 'midi';

  function learn(target) {
    chosen.target = target;
    app.control.learn(target);
  }

  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const flag = (node, name, on) => node.toggleAttribute(`data-${name}`, on);

  function paint(s) {
    const cell = (node, c, kind, i) => {
      node.style.setProperty('--v', c.x.toFixed(3));
      node.style.setProperty('--hand', (c.hand ?? 0).toFixed(3));
      node.style.setProperty('--c', c.color ?? 'var(--accent)');
      flag(node, 'glow', c.glow);
      flag(node, 'free', c.free);
      flag(node, 'waiting', c.hand !== null);
      flag(node, 'learning', s.learning === c.target || s.tour?.target === c.target);
      text(node.querySelector('.midi-name'), c.short);
      text(node.querySelector('.midi-value'), c.free ? '' : fmt.pct(c.x));
      const label = `${kind} ${i + 1}: ${c.label}${c.free ? '' : `, ${fmt.pct(c.x)}`}${c.hand === null ? '' : '. El control real aún no llega a ese valor'}. Pulsa para asignarle otro control`;
      if (node.getAttribute('aria-label') !== label) { node.setAttribute('aria-label', label); node.title = label; }
    };
    s.knobs.forEach((c, i) => cell(cells.knobs[i], c, 'Mando', i));
    s.faders.forEach((c, i) => cell(cells.faders[i], c, 'Fader', i));
    s.pads.forEach((p, i) => {
      const node = cells.pads[i];
      const name = p.custom ? targetName(p.custom) : p.name || 'Libre';
      node.style.setProperty('--c', p.color ?? 'var(--accent)');
      flag(node, 'glow', p.glow);
      flag(node, 'free', !p.name && !p.custom);
      node.disabled = !p.name;
      text(node.querySelector('.midi-name'), name);
      node.setAttribute('aria-label', `Pad ${i + 1}: ${name}`);
    });
    text(knobTitle, `Mandos: ${s.track || 'pista elegida'}`);
    text(bankText, `Pistas ${s.bank * BANK + 1} a ${Math.min(app.project.tracks.length, (s.bank + 1) * BANK)}`);
    bankDown.disabled = s.bank === 0;
    bankUp.disabled = s.bank >= s.banks - 1;
    const bytes = s.last ? `Último mensaje: ${s.last.name} (${s.last.bytes.join(' ')}) desde ${s.last.port}.` : s.on ? 'Toca o mueve algo del teclado y lo verás aquí.' : '';
    text(live, s.message ? `${s.message}${s.learning ? '' : ` ${bytes}`}` : bytes);
    flag(live, 'learning', Boolean(s.learning));
    if (s.knobs.some((c) => c.glow) || s.faders.some((c) => c.glow) || s.pads.some((p) => p.glow)) after ??= setTimeout(() => { after = null; update(); }, 280);
  }

  // ---------- connection and learning: rebuilt only when they change ----------

  async function connect() {
    try {
      const found = await app.enableMidi();
      app.status(found.length ? `Teclado listo: ${found.map((i) => i.name).join(', ')}.` : 'No veo ningún teclado. Conéctalo por USB y aparecerá solo.', found.length ? 'good' : 'warn');
    } catch (err) {
      app.status(`No se pudo usar el teclado: ${err.name === 'NotAllowedError' || err.name === 'SecurityError' ? 'el navegador no dio permiso. Actívalo en el candado de la barra de direcciones' : err.message}.`, 'bad');
    }
    app.refresh();
  }

  function drawHead(s) {
    const names = s.ports.filter((p) => p.active).map((p) => p.name);
    const label = !s.supported ? 'Este navegador no habla MIDI: abre Nova DAW en Chrome o Edge' : !s.on ? 'Teclado sin activar' : names.length ? `Conectado: ${names.join(' y ')}` : s.input ? 'Esperando a que vuelva tu teclado' : 'No hay ningún teclado conectado';
    const dot = el('span', 'midi-state', icon(names.length ? 'check' : 'keyboard', 18), el('span', '', label));
    dot.dataset.on = names.length ? 'yes' : 'no';
    redraw(head, dot,
      s.supported && button(s.on ? 'Buscar de nuevo' : 'Activar el teclado', connect, { className: `btn small${s.on ? '' : ' accent'}`, icon: 'keys', key: 'midi-panel-on' }),
      s.on && s.ports.length > 1 && select({ label: 'Escuchar', className: 'inline', key: 'midi-port', options: [['', 'Todos'], ...s.ports.filter((p) => !p.daw).map((p) => [p.id, p.name])], value: s.input, onChange: (v) => app.control.select(v) }),
      el('span', 'spacer'),
      ...TRANSPORT.map(([target, name, title]) => iconButton(name, `${title}. Pulsa para asignarle otro control`, () => learn(target), { className: 'btn icon-btn midi-transport', key: `midi:${target}`, pressed: s.learning === target })));
  }

  function drawSide(s) {
    const picker = select({ label: 'Quiero mover', key: 'midi-target', options: LEARNABLE.map(([group, options]) => ({ group, options })), value: chosen.target, onChange: (v) => { chosen.target = v; if (app.control.state().learning) app.control.learn(v); } });
    redraw(side,
      el('h3', '', 'Asignar controles'), picker,
      s.learning
        ? button('Cancelar', () => app.control.learn(null), { className: 'btn small', icon: 'close', key: 'midi-learn' })
        : button('Asignar', () => learn(chosen.target), { className: 'btn small accent', icon: 'spark', key: 'midi-learn', disabled: !s.on }),
      s.custom.length
        ? el('ul', 'midi-custom', ...s.custom.map((c) => el('li', '', el('span', '', el('strong', '', c.name), ` ${c.does}`), iconButton('close', `Quitar ${c.name}`, () => app.control.forget(c.source), { key: `midi-forget:${c.source}` }))))
        : el('p', 'hint', s.known ? `Los controles de ${s.name} ya vienen repartidos. Cambia el que quieras.` : 'Sirve cualquier teclado, pad o controlador. Reparte todos los mandos de una vez, o elige qué mover y pulsa «Asignar».'),
      button(s.custom.length ? 'Repartir los mandos otra vez' : 'Repartir los mandos', () => app.control.startTour(), { className: `btn small${s.custom.length || s.known ? '' : ' accent'}`, icon: 'route', key: 'midi-tour', disabled: !s.on || !s.name }),
      s.custom.length > 0 && button('Volver a los de fábrica', () => app.control.reset(), { className: 'btn small', key: 'midi-reset' }),
      el('p', 'hint', s.name ? `Se guarda para ${s.name}. Cada instrumento recuerda lo suyo.` : 'Cada instrumento que conectes recuerda sus propios controles.'));
  }

  function drawTour(s) {
    tourBox.hidden = !s.tour;
    if (!s.tour) return tourBox.replaceChildren();
    const { tour: t } = s;
    redraw(tourBox,
      el('div', 'midi-tour-text', el('small', '', `Paso ${t.stage + 1} de ${t.stages}: ${t.title}`), el('strong', '', t.say), el('span', '', `Toca: ${COUNT[t.at]}${t.stage === 2 ? ' botón' : t.stage === 1 ? ' fader' : ' mando'}, para «${targetName(t.target)}».`)),
      el('progress', '', ''),
      el('div', 'row-wrap', button(t.at ? 'No tengo más' : 'No tengo de estos', () => app.control.skipTour(), { className: 'btn', icon: 'right', key: 'midi-tour-skip' }), button('Terminar', () => app.control.stopTour(), { className: 'btn', icon: 'close', key: 'midi-tour-stop' })));
    Object.assign(tourBox.querySelector('progress'), { max: t.total, value: t.at });
  }

  function update() {
    if (!view.isConnected || !app.project) return;
    const s = app.control.state();
    const next = JSON.stringify([s.supported, s.on, s.ports, s.input, s.learning, s.custom, s.tour, s.known]);
    if (next !== signature) {
      signature = next;
      if (s.learning) chosen.target = s.learning;
      drawHead(s);
      drawSide(s);
      drawTour(s);
    }
    paint(s);
  }

  let subscribed = false;
  return {
    render(root) {
      if (!subscribed) { app.control.subscribe(update); subscribed = true; }
      if (view.parentNode !== root || head.parentNode !== root) { root.replaceChildren(head, tourBox, view); signature = ''; }
      update();
    },
  };
}
