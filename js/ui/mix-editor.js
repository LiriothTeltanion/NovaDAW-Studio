// The editor changes the same mixer and insert values as the channel strip.
// One graph watches the selected channel and releases the analyser when closed.
import { BANDS, eqResponse, eqValues, fullFromQuick } from '../eq.js';
import { addGroup, groupById, groupsOf, MAX_GROUPS, removeGroup, routeTrack, suggestedGroups } from '../groups.js';
import { FX_SPEC, MASTER_SPEC, MIXER_SPEC, trackOf } from '../project.js';
import { button, checkbox, dialog, el, fmt, group, menu, select, slider, textField } from './controls.js';

export function groupMenu(app, anchor) {
  const p = app.project;
  const create = (opts) => {
    const g = app.commit('Crear grupo', (q) => addGroup(q, opts));
    if (g) mixEditor(app, g.id);
  };
  const full = groupsOf(p).length >= MAX_GROUPS;
  menu(anchor, [
    { title: 'Agrupar pistas libres' },
    ...suggestedGroups(p).map((g) => ({ text: g.name + ' · ' + g.tracks.length, icon: 'plus', disabled: full, run: () => create(g) })),
    { text: 'Grupo personalizado', icon: 'plus', disabled: full, run: () => create({}) },
    ...groupsOf(p).map((g) => ({ text: g.name, icon: 'faders', run: () => mixEditor(app, g.id) })),
  ]);
}

export function mixEditor(app, id) {
  const p = app.project;
  const bus = groupById(p, id);
  const master = id === 'master';
  const x = bus || trackOf(p, id);
  const fx = master ? p.master : x.fx;
  const mix = master ? p.master : x.mixer;
  const fxSpec = master ? MASTER_SPEC : FX_SPEC;
  const name = master ? 'Máster' : x.name;
  let frame;
  const d = dialog('Mezcla · ' + name, '', { className: 'wide mix-editor', onClose() {
    cancelAnimationFrame(frame);
    app.audio?.graph.watch(null);
  } });
  const eq = el('canvas', 'eq-plot');
  eq.width = 1400;
  eq.height = 272;
  eq.setAttribute('aria-label', 'Respuesta del ecualizador de 20 Hz a 20 kHz. Puedes mover cada punto con los controles de abajo.');
  const reduction = el('meter', 'mix-reduction');
  reduction.min = 0;
  reduction.max = 30;
  reduction.setAttribute('aria-label', 'Reducción de ganancia en dB');
  const reading = el('output', '', '0.0 dB');
  const freqs = Array.from({ length: 401 }, (_, i) => 20 * 1000 ** (i / 400));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const state = () => master ? p.master : eqValues(x);
  const point = (v, b) => [Math.log(v[b.freq] / 20) / Math.log(1000), 0.5 - (v[b.gain] ?? 0) / 32];
  const source = (key) => Object.hasOwn(MIXER_SPEC, key) ? mix : fx;
  let spectrum;
  function paint() {
    const c = eq.getContext('2d');
    const w = eq.width, h = eq.height;
    const v = state();
    const watch = app.audio?.graph.watch(id);
    const rate = app.audio?.ctx.sampleRate || 48000;
    c.clearRect(0, 0, w, h);
    if (watch && app.playing) {
      spectrum ??= new Uint8Array(watch.frequencyBinCount);
      watch.getByteFrequencyData(spectrum);
      c.fillStyle = '#9fbeff45';
      freqs.forEach((hz, i) => {
        const level = spectrum[Math.round(hz * watch.fftSize / rate)] || 0;
        c.fillRect(w * i / 400, h, w / 400 + 1, -level * h / 255);
      });
    }
    c.strokeStyle = '#b6d0e938';
    c.beginPath();
    c.moveTo(0, h/2); c.lineTo(w, h/2);
    c.font = '21px system-ui';
    c.fillStyle = '#d8e7ff';
    for (const hz of [50, 100, 250, 500, 1000, 2000, 5000, 10000]) {
      const left = Math.log(hz / 20) / Math.log(1000) * w;
      c.moveTo(left, 0); c.lineTo(left, h);
      c.fillText(hz < 1000 ? hz : hz / 1000 + 'k', left + 6, h - 8);
    }
    c.stroke();
    c.beginPath();
    c.strokeStyle = '#57f1e6';
    c.lineWidth = 3;
    eqResponse(v, freqs, rate).forEach((db, i) => c.lineTo(w * i / 400, h * (0.5 - db / 32)));
    c.stroke();
    c.lineWidth = 1;
    for (const b of BANDS) {
      const [u, y] = point(v, b);
      c.beginPath();
      c.fillStyle = b.gain ? '#57f1e6' : '#ffcf73';
      c.arc(u * w, h * y, 10, 0, 2 * Math.PI);
      c.fill();
    }
    const db = app.audio?.graph.reduction(id) || 0;
    reduction.value = -db;
    reading.textContent = fmt.db(db);
  }
  // Draw on edits and at a capped frame rate while monitoring an active graph.
  let last = 0;
  function animate(now) {
    if (!d.node.open) return;
    if (p !== app.project) return d.close();
    if (now - last > 55 && app.audio) { paint(); last = now; }
    frame = requestAnimationFrame(animate);
  }
  let drag;
  const normal = (e) => {
    const rect = eq.getBoundingClientRect();
    return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
  };
  eq.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || drag) return;
    const [u, y] = normal(e);
    const cost = (band) => {
      const [a, b] = point(state(), band);
      return Math.hypot(a - u, (b - y) * 0.2);
    };
    const b = BANDS.slice().sort((a, b) => cost(a) - cost(b))[0];
    if (cost(b) > 0.06) return;
    eq.setPointerCapture(e.pointerId);
    drag = { b, pointer: e.pointerId, started: false };
  });
  eq.addEventListener('pointermove', (e) => {
    if (drag?.pointer !== e.pointerId) return;
    const [u, y] = normal(e);
    const { b } = drag;
    if (!drag.started) app.commit('Mover banda de ecualización', () => {}, { render: false });
    drag.started = true;
    app.live(() => {
      fx[b.freq] = clamp(Math.round(20 * 1000 ** u), ...fxSpec[b.freq]);
      if (b.gain) source(b.gain)[b.gain] = clamp((0.5 - y) * 32, -12, 12);
    });
    paint();
  });
  eq.addEventListener('lostpointercapture', () => { drag = null; draw(); app.refresh(); });

  function control(key, label, format, log = false) {
    const obj = source(key);
    const [min, max] = (obj === mix && !master ? MIXER_SPEC : fxSpec)[key];
    return slider({ min, max, log, label, key: 'mix-edit-' + key, format, value: obj[key],
      onInput: (v) => { app.live(() => { obj[key] = v; }); paint(); } });
  }
  function draw() {
    const routing = master ? null : group('Enrutamiento', [
      bus ? textField({ label: 'Nombre del grupo', value: x.name, maxLength: 40, onChange: (name) => {
        app.commit('Renombrar grupo', () => { x.name = name.trim() || x.name; });
        d.node.querySelector('h2').textContent = 'Mezcla · ' + x.name;
      } }) : select({ label: 'Enviar a', key: 'route', options: [['', 'Máster'], ...groupsOf(p).map((g) => [g.id, g.name])],
        value: x.group ?? '', onChange: (to) => app.commit('Enviar a grupo', (q) => routeTrack(q, id, to)) }),
      select({ label: 'Hacer hueco a', key: 'duck-source', value: mix.duckFrom ?? '',
        options: [['', 'Todos los bombos'], ...p.tracks.filter((t) => t.id !== id).map((t) => [t.id, t.name])],
        onChange: (v) => app.commit('Elegir origen del agache', () => { mix.duckFrom = v || null; }) }),
      control('duck', 'Agache', fmt.pct),
    ], 'mix-grid');
    const members = bus && group('Pistas del grupo', [
      ...p.tracks.map((t) => checkbox({ label: t.name, checked: t.group === id, key: 'member-' + t.id,
        onChange: (yes) => app.commit('Cambiar grupo de pista', (q) => routeTrack(q, t.id, yes ? id : null)) })),
      button('Disolver grupo', () => { app.commit('Disolver grupo', (q) => removeGroup(q, id)); d.close(); },
        { className: 'btn small', title: 'Las pistas vuelven al máster y conservan sus ajustes.' }),
    ], 'mix-grid');
    const bands = BANDS.map((b) => group(b.name, [
      control(b.freq, 'Frecuencia', fmt.hz, true),
      b.gain && control(b.gain, 'Nivel', fmt.db), b.q && control(b.q, 'Ancho (Q)', fmt.num),
    ]));
    const full = master || fx.compMode === 'full';
    d.fill([
      el('div', 'row-wrap', button(app.playing ? 'Parar' : 'Reproducir', () => { app.run.play(); draw(); },
        { icon: app.playing ? 'stop' : 'play', className: 'btn small' }),
        el('span', 'hint', 'Arrastra los puntos para ajustar el tono. Los extremos amarillos recortan graves y agudos.')),
      eq, el('div', 'mix-bands', ...bands),
      group('Compresor', [
        !master && checkbox({ label: 'Control completo', key: 'full-comp', checked: full, onChange: (on) => {
          app.commit('Cambiar modo de compresión', () => {
            if (on && !fx.compEdited) Object.assign(fx, fullFromQuick(fx.comp), { compEdited: true });
            fx.compMode = on ? 'full' : 'quick';
          });
          draw();
        } }),
        ...(full ? [control('compThreshold', 'Umbral', fmt.db), control('compRatio', 'Proporción', fmt.num),
          control('compAttack', 'Ataque', fmt.sec, true), control('compRelease', 'Relajación', fmt.sec, true),
          control('compKnee', 'Codo', fmt.db), control('compMakeup', 'Ganancia', fmt.db)] : [control('comp', 'Compresión', fmt.pct)]),
        el('label', 'control', el('span', 'row', 'Reducción', reading), reduction),
      ], 'mix-grid'), routing, members,
      bus && group('Efectos del grupo', [control('drive', 'Saturación', fmt.pct), control('chorus', 'Chorus', fmt.pct),
        control('crush', 'Reducción de bits', fmt.pct)], 'mix-grid'),
    ]);
    paint();
  }
  draw();
  frame = requestAnimationFrame(animate);
}
