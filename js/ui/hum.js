// «Pasar a notas»: a hummed, whistled or played take becomes a track that any instrument can play.
import { clipEnd, freePatternId, placeClip } from '../arrange.js';
import { renderTrack } from '../audio/sequencer.js';
import { bounceSong } from '../bounce.js';
import { setTrackPreset, SYNTH_PRESETS } from '../genres.js';
import { hearLine } from '../ear/client.js';
import { sungNotes } from '../singing.js';
import { editNotes, emptyPattern, makeTrack, MAX_BARS, MAX_TRACKS, STEPS_PER_BAR, trackOf } from '../project.js';
import { midiToName } from '../util.js';
import { button, checkbox, dialog, el, segmented, select } from './controls.js';

const SOUNDS = [['lib:flauta', 'lead'], ['lib-violin-ligado', 'strings'], ['lib-chelo-ligado', 'strings'], ['lib:trompeta', 'lead'], ['lib-sax-noche', 'lead'], ['lib-gtr-solista', 'guitar'], ['lib:piano', 'keys'], ['lib:kalimba', 'bells'], ['lib:bajo-pua', 'bass'], ['neonPluck', 'arp'], ['lead', 'lead']];

export function humDialog(app, clipId) {
  const p = app.project;
  const clip = p.clips.find((c) => c.id === clipId);
  const source = trackOf(p, clip.track);
  const sounds = SOUNDS.filter(([id]) => SYNTH_PRESETS[id]);
  const state = { sound: sounds[0][0], grid: 1, scale: true, octave: 0, line: null, notes: [], error: '', done: 0 };
  let gone = false;
  const from = Math.floor(clip.start / STEPS_PER_BAR) * STEPS_PER_BAR;
  const bars = Math.min(MAX_BARS, Math.ceil((clipEnd(clip) - from) / STEPS_PER_BAR));
  const d = dialog(`Pasar «${source.name}» a notas`, '', { className: 'hum', onClose: () => { gone = true; } });

  function read() {
    state.notes = sungNotes(state.line, { bpm: p.bpm, key: p.key, mode: p.mode, steps: bars * STEPS_PER_BAR, track: source }, { grid: state.grid, scale: state.scale, octave: state.octave });
    draw();
  }

  function picture() {
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: 1040, height: 220, className: 'hum-notes' });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${state.notes.length} notas: ${state.notes.slice(0, 24).map((n) => midiToName(n.pitch)).join(', ')}`);
    const g = canvas.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    const lo = Math.min(...state.notes.map((n) => n.pitch)) - 2;
    const hi = Math.max(...state.notes.map((n) => n.pitch)) + 2;
    const total = bars * STEPS_PER_BAR;
    g.fillStyle = 'rgb(128 128 160 / .25)';
    for (let b = 0; b <= bars; b++) g.fillRect((b / bars) * 1040, 0, 1, 220);
    g.fillStyle = css.getPropertyValue('--accent') || '#48e5c2';
    const h = Math.max(5, 210 / (hi - lo));
    for (const n of state.notes) { g.globalAlpha = 0.4 + 0.6 * n.velocity; g.beginPath(); g.roundRect((n.step / total) * 1040 + 1, 214 - ((n.pitch - lo + 1) / (hi - lo + 1)) * 208, Math.max(4, (n.length / total) * 1040 - 2), h - 1, 3); g.fill(); }
    return canvas;
  }

  function finish() {
    if (app.project !== p || !p.clips.includes(clip)) { state.error = 'La canción cambió mientras tanto. Cierra y vuelve a probar.'; return draw(); }
    const id = freePatternId(p);
    if (!id) { state.error = 'Ya usas los 26 patrones. Borra alguno que no suene.'; return draw(); }
    if (p.tracks.length >= MAX_TRACKS) { state.error = `La canción ya tiene ${MAX_TRACKS} pistas. Quita una y vuelve a probar.`; return draw(); }
    const [preset, kind] = sounds.find(([x]) => x === state.sound);
    const t = makeTrack({ kind, name: `${source.name.slice(0, 30)} · notas` });
    setTrackPreset(t, preset);
    app.commit('Pasar audio a notas', (q) => {
      q.patterns[id] = emptyPattern(bars, 'Melodía');
      editNotes(q.patterns[id], t.id).push(...state.notes.map((n) => ({ ...n })));
      q.tracks.splice(q.tracks.findIndex((x) => x.id === source.id), 0, t);
      placeClip(q, { track: t.id, start: from, length: bars * STEPS_PER_BAR, pattern: id });
      q.currentPattern = id;
    });
    d.close();
    app.selectTrack(t.id);
    app.setUi({ dockTab: 'roll', dockOpen: true });
    app.status(`${state.notes.length} notas en «${t.name}». Tu grabación sigue en su pista: silénciala si solo quieres el instrumento.`, 'good');
  }

  function draw() {
    if (gone) return;
    const ready = Boolean(state.line);
    d.fill([
      el('p', 'muted', 'Sirve para una sola voz a la vez: tarareo, silbido, canto o un instrumento que toca una nota detrás de otra.'),
      ready ? (state.notes.length ? picture() : el('p', 'hum-empty', 'No encuentro notas claras. Prueba con un trozo sin otros instrumentos y más cerca del micrófono.')) : el('p', 'hum-empty', `Escuchando… ${Math.round(state.done * 100)} %`),
      el('div', 'row-wrap',
        select({ label: 'Que lo toque', key: 'hum-sound', options: sounds.map(([id]) => [id, SYNTH_PRESETS[id].name]), value: state.sound, onChange: (v) => { state.sound = v; } }),
        segmented([[0, 'Como lo canté'], [1, '1/16'], [2, '1/8'], [4, '1/4']], state.grid, (v) => { state.grid = Number(v); if (ready) read(); }, 'Ajuste al ritmo'),
        segmented([[-1, '−1 octava'], [0, 'Igual'], [1, '+1 octava']], state.octave, (v) => { state.octave = Number(v); if (ready) read(); }, 'Octava')),
      checkbox({ label: 'Llevar cada nota a la escala de la canción', checked: state.scale, onChange: (v) => { state.scale = v; if (ready) read(); } }),
      state.error ? el('p', 'problem', state.error) : '',
      el('div', 'row-wrap end', button('Cancelar', () => d.close()), button(ready ? `Crear pista con ${state.notes.length} notas` : 'Crear pista', finish, { className: 'btn accent', icon: 'spark', disabled: !state.notes.length, key: 'hum-go' })),
    ]);
  }

  draw();
  (async () => {
    try {
      const range = { start: from, end: from + bars * STEPS_PER_BAR };
      const audio = await renderTrack(bounceSong(p, source.id, { effects: false }), source.id, { buffers: app.buffers, range, tail: 0, onProgress: (x) => { state.done = x / 2; } });
      if (gone) return;
      const channels = [audio.getChannelData(0), audio.getChannelData(1)].map((c) => c.subarray(Math.round(0.026 * audio.sampleRate)));
      state.line = await hearLine(channels, audio.sampleRate, (x) => { state.done = 0.5 + x / 2; });
      if (gone) return;
      read();
    } catch (error) {
      state.error = `No se pudo leer el audio: ${error.message}`;
      draw();
    }
  })();
}
