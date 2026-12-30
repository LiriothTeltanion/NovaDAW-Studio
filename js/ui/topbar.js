// Top bar: song name, transport, position, tempo and key, song path, saving and menus.
import { keyFor, comboText } from '../actions.js';
import { nextStep, songPath } from '../path.js';
import { sectionAt } from '../arrange.js';
import { songSteps, STEPS_PER_BAR } from '../project.js';
import { chordName, KEY_LETTERS, keyLabel, MODE_IDS, MODES } from '../theory.js';
import { clamp, clock } from '../util.js';
import { button, checkbox, el, fmt, iconButton, menu, redraw, segmented, select, slider, textField } from './controls.js';
import { coverButton } from './cover-thumb.js';
import { icon } from './icons.js';
import { changeKey } from './tools.js';

const pad = (n) => String(n).padStart(2, '0');

export function topbar(app, root) {
  const hint = (id, text) => `${text} (${comboText(keyFor(app.ui, id)) || 'sin atajo'})`;
  const pos = el('output', 'pos-main');
  const time = el('span', 'pos-time');
  const where = el('span', 'pos-section');
  const saveNode = el('button', 'save-state');
  saveNode.type = 'button';
  saveNode.dataset.key = 'save-state';
  saveNode.addEventListener('click', () => app.run.versions());
  let bannerNode = null;

  function tick(step) {
    const p = app.project;
    if (!p) return;
    const s = step ?? (p.playMode === 'song' && !app.stage?.on ? app.playhead : 0);
    pos.textContent = `${Math.floor(s / STEPS_PER_BAR) + 1}.${Math.floor((s % STEPS_PER_BAR) / 4) + 1}.${Math.floor(s % 4) + 1}`;
    if (app.stage?.on) {
      time.textContent = `${clock((s * 15) / p.bpm)} en directo`;
      where.textContent = app.stage.now();
    } else if (p.playMode === 'song') {
      time.textContent = `${clock((s * 15) / p.bpm)} / ${clock((songSteps(p) * 15) / p.bpm)}`;
      where.textContent = sectionAt(p, Math.floor(s))?.label ?? 'Canción';
    } else {
      time.textContent = `${app.pattern().bars} compases en bucle`;
      where.textContent = `Patrón ${p.currentPattern}`;
    }
  }

  function renderSave() {
    const { state, at, owner } = app.save;
    const text = !owner ? 'Solo lectura' : state === 'saving' ? 'Guardando…' : state === 'error' ? 'Sin guardar' : at ? `Guardada ${pad(at.getHours())}:${pad(at.getMinutes())}` : 'Guardada';
    saveNode.dataset.state = owner ? state : 'error';
    saveNode.replaceChildren(icon(state === 'error' || !owner ? 'warn' : 'check', 14), el('span', '', text));
    saveNode.setAttribute('aria-label', text + '. Ver versiones');
    saveNode.title = 'Se guarda sola en este ordenador. Pulsa para ver las versiones.';
  }

  function fileMenu(e) {
    const r = app.run;
    const k = (id) => comboText(keyFor(app.ui, id));
    menu(e.currentTarget, [
      { text: 'Empezar: estilos y mis canciones', icon: 'spark', hint: k('start'), run: r.start },
      { text: 'Mis canciones', icon: 'folder', hint: k('songs'), run: r.songs },
      { text: 'Ideas para una canción', icon: 'pencil', hint: k('ideas'), run: r.ideas },
      '-',
      { text: 'Guardar en un archivo', icon: 'save', hint: k('save'), run: r.save },
      { text: 'Versiones guardadas', icon: 'clock', run: r.versions },
      { text: 'Abrir un proyecto de otro programa', icon: 'folder', run: r.importProject },
      { text: 'Traer un archivo MIDI', icon: 'keys', run: r.importMidi },
      { text: 'Exportar audio, MIDI o pistas', icon: 'share', hint: k('export'), run: r.export },
      '-',
      { text: 'Dónde está todo', icon: 'search', hint: k('palette'), run: r.palette },
      { text: 'Atajos de teclado', icon: 'keyboard', hint: k('help'), run: r.help },
      { text: 'Opciones', icon: 'gear', hint: k('settings'), run: () => r.settings() },
      { text: 'Guía de diez minutos', icon: 'route', run: r.guide },
      { text: 'Novedades', icon: 'star', run: r.news },
      { text: 'Tu opinión', icon: 'heart', run: r.feedback },
    ]);
  }

  function tempoMenu(e) {
    const p = app.project;
    const taps = [];
    const bpm = textField({ label: 'Tempo (BPM)', value: String(p.bpm), maxLength: 3, onChange: (v) => app.commit('Cambiar tempo', (x) => { x.bpm = Math.round(clamp(v, 40, 220, x.bpm)); }) });
    menu(e.currentTarget, [
      bpm,
      button('Marcar el pulso', () => {
        const now = performance.now();
        if (taps.length && now - taps.at(-1) > 2000) taps.length = 0;
        taps.push(now);
        if (taps.length < 4) return;
        const beat = (taps.at(-1) - taps[0]) / (taps.length - 1);
        const value = Math.round(clamp(60000 / beat, 40, 220));
        bpm.querySelector('input').value = String(value);
        app.commit('Marcar tempo', (x) => { x.bpm = value; });
      }, { className: 'btn', icon: 'metronome', title: 'Pulsa cuatro veces o más al ritmo de la canción' }),
      slider({ label: 'Swing', min: 0, max: 0.5, step: 0.01, value: p.swing, format: fmt.pct, onInput: (v) => app.live((x) => { x.swing = v; }), title: 'Retrasa las semicorcheas pares para que el ritmo balancee' }),
      button('Pulso de cada pista', () => app.run.pocket(), { className: 'btn', icon: 'faders', key: 'open-pocket', title: 'Swing propio y adelanto o retraso de cada pista' }),
    ], { className: 'menu-form' });
  }

  function keyMenu(e) {
    const p = app.project;
    let { key, mode } = p;
    let move = true;
    const info = el('p', 'hint');
    const describe = () => { info.textContent = `${MODES[mode].mood} Acordes: ${[0, 3, 4, 5].map((d) => chordName(key, mode, d)).join(', ')}…`; };
    describe();
    menu(e.currentTarget, [
      select({ label: 'Tónica', options: KEY_LETTERS.map((_, i) => [i, keyLabel(i)]), value: key, onChange: (v) => { key = Number(v); describe(); } }),
      select({ label: 'Modo o escala', options: MODE_IDS.map((id) => [id, MODES[id].name]), value: mode, onChange: (v) => { mode = v; describe(); } }),
      info,
      checkbox({ label: 'Mover también las notas ya escritas', checked: true, onChange: (v) => { move = v; } }),
      button('Aplicar tonalidad', () => { app.commit('Cambiar tonalidad', (x) => changeKey(x, key, mode, move)); app.status(`Canción en ${keyLabel(key)}, ${MODES[mode].name}.`, 'good'); }, { className: 'btn accent' }),
    ], { className: 'menu-form' });
  }

  function pathMenu(e) {
    const steps = songPath(app.project);
    menu(e.currentTarget, [
      { title: 'Ruta hasta la canción terminada' },
      ...steps.map((s) => {
        const b = button(s.name, () => { document.body.click(); s.go(app); }, { className: `path-step${s.done ? ' done' : ''}`, icon: s.done ? 'check' : 'right' });
        b.append(el('small', '', s.done ? s.doneText : s.hint));
        return b;
      }),
    ], { className: 'path-menu' });
  }

  function render() {
    const p = app.project;
    const playing = app.playing;
    const steps = songPath(p);
    const done = steps.filter((s) => s.done).length;
    const next = nextStep(steps);
    const undoBtn = iconButton('undo', app.undoLabel ? hint('undo', `Deshacer: ${app.undoLabel.toLowerCase()}`) : 'Nada que deshacer', app.run.undo, { key: 'undo', disabled: !app.undoLabel });
    const redoBtn = iconButton('redo', app.redoLabel ? hint('redo', `Rehacer: ${app.redoLabel.toLowerCase()}`) : 'Nada que rehacer', app.run.redo, { key: 'redo', disabled: !app.redoLabel });
    const monitor = app.audio?.monitor.state;
    const recording = Boolean(app.audio?.transport.recording);
    const path = button('', pathMenu, { className: 'path-btn', key: 'path', title: next ? 'Siguiente paso: ' + next.name : 'Ruta completa' });
    path.style.setProperty('--done', String(done / steps.length));
    path.append(el('span', 'path-ring', el('b', '', `${done}/${steps.length}`)), el('span', 'path-text', el('small', '', next ? 'Siguiente paso' : 'Ruta completa'), el('span', '', next?.name ?? 'Canción terminada')));

    redraw(root,
      el('div', 'top-song',
        iconButton('folder', 'Menú de la canción', fileMenu, { key: 'file-menu', label: 'Menú de la canción' }),
        textField({ label: 'Nombre de la canción', hideLabel: true, className: 'song-name', key: 'song-name', value: p.name, onChange: (v) => app.commit('Cambiar nombre', (x) => { x.name = v.trim().slice(0, 80) || 'Canción sin título'; }) }),
        saveNode,
        p.cover ? coverButton(app) : iconButton('image', 'Crear la carátula de la canción', app.run.cover, { key: 'cover', className: 'btn icon-btn cover-new' })),
      el('div', 'top-transport',
        iconButton('start', hint('toStart', 'Volver al principio'), app.run.toStart, { key: 'to-start' }),
        iconButton(playing ? 'stop' : 'play', hint('play', playing ? 'Parar' : 'Reproducir'), app.run.play, { className: 'btn play-btn', key: 'play', pressed: playing }),
        iconButton('record', hint('record', 'Grabar en la pista elegida'), app.run.record, { className: 'btn icon-btn rec-btn', key: 'record', pressed: recording || app.recordingNotes }),
        iconButton('curve', hint('moves', app.moves.armed ? 'Dejar de grabar los mandos' : 'Grabar mandos: escribe lo que muevas mientras suena la canción'), app.run.moves, { className: 'btn icon-btn rec-btn', key: 'moves', pressed: app.moves.armed }),
        iconButton('loop', hint('loop', 'Bucle'), app.run.loop, { key: 'loop', pressed: p.loop.on }),
        iconButton('metronome', hint('metronome', 'Metrónomo'), app.run.metronome, { key: 'metronome', pressed: p.master.metronome }),
        segmented([['pattern', 'Patrón'], ['song', 'Canción']], p.playMode, app.setMode, 'Qué suena')),
      el('div', 'top-display', el('div', 'pos', pos, el('div', 'pos-sub', where, time)),
        button(`${p.bpm} BPM`, tempoMenu, { className: 'chip', key: 'tempo', title: 'Tempo y swing' }),
        button(`${KEY_LETTERS[p.key]} ${{ aeolian: 'menor', ionian: 'mayor' }[p.mode] ?? MODES[p.mode].name.split(' ')[0].toLowerCase()}`, keyMenu, { className: 'chip', key: 'key', title: `Tonalidad: ${keyLabel(p.key)}, ${MODES[p.mode].name}` })),
      path,
      el('div', 'top-right', undoBtn, redoBtn,
        button('Dónde está…', app.run.palette, { className: 'btn finder-btn', icon: 'search', key: 'palette', title: hint('palette', 'Encuentra cualquier opción y ve a ella') }),
        button('Opciones', () => app.run.settings(), { className: 'btn options-btn', icon: 'gear', key: 'settings', title: hint('settings', 'Todas las opciones') }),
        button('Exportar', app.run.export, { className: 'btn accent', icon: 'share', key: 'export', title: hint('export', 'Exportar') })),
    );
    const notices = [monitor?.compare && 'Referencia', monitor?.mono && 'Mono', monitor?.dim && '−15 dB', monitor?.bass && 'Solo graves'].filter(Boolean);
    if (notices.length) {
      const reset = button(notices.join(' · '), () => {
        app.audio.monitor.apply({ compare: false, dim: false, mono: false, bass: false });
        app.refresh();
      }, { className: 'listen-state', key: 'listen-reset', title: 'Volver a la mezcla normal' });
      root.querySelector('.pos-sub').replaceChildren(reset);
    }
    tick(app.position());
    renderSave();
  }

  /** Persistent message under the bar until it is dismissed. */
  function banner(text, actions) {
    bannerNode?.remove();
    bannerNode = el('div', 'banner', icon('warn'), el('span', '', text), ...actions.map(([t, fn]) => button(t, fn, { className: 'btn small' })), iconButton('close', 'Cerrar aviso', () => bannerNode.remove()));
    bannerNode.setAttribute('role', 'status');
    root.after(bannerNode);
  }

  return { render, tick, renderSave, banner };
}
