// Only the local project remembers the reference. Its file stays out of the pool.
import { AUDIO_ACCEPT, decodeSound } from '../audio/decode.js';
import { measureLoudness } from '../audio/loudness.js';
import { renderProject } from '../audio/sequencer.js';
import { songSteps } from '../project.js';
import { matchGains, normalizeReference } from '../reference.js';
import { button } from './controls.js';
import { filePicker } from './files.js';

function lufs(buffer) {
  const channels = Array.from({ length: Math.min(buffer.numberOfChannels, 2) }, (_, i) => buffer.getChannelData(i));
  return measureLoudness(channels, buffer.sampleRate).lufs;
}

async function load(app, file) {
  const p = app.project;
  try {
    if (file.size > 100 * 1024 ** 2) throw new Error('Elige un archivo de menos de 100 MB.');
    app.status('Leyendo la referencia…');
    const ctx = new OfflineAudioContext(2, 1, 48000);
    const audio = await decodeSound(ctx, file);
    const level = lufs(audio);
    if (!Number.isFinite(level)) throw new Error('La referencia es demasiado corta o está en silencio.');
    if (app.project !== p) return;
    const channels = Array.from({ length: Math.min(2, audio.numberOfChannels) }, (_, i) => audio.getChannelData(i).slice());
    const take = await app.panels.dock.record.keep({ channels, sampleRate: audio.sampleRate, name: 'Referencia' });
    if (!take || app.project !== p) return;
    app.commit('Cargar referencia', () => { p.reference = normalizeReference({ ...take, take: take.id, lufs: level, name: file.name }); });
    app.status('Referencia lista. La comparación solo afecta a la escucha. El archivo queda en este navegador.', 'good');
  } catch (err) {
    app.status('No se pudo cargar la referencia. ' + err.message, 'bad');
  }
}

/** Compare a short mix excerpt at the playhead to the reference without pushing either level up. */
async function match(app) {
  const p = app.project;
  const ref = p.reference;
  const end = songSteps(p);
  const start = Math.min(Math.max(0, end - 64), Math.floor(app.position() ?? app.playhead));
  try {
    app.status('Midiendo hasta cuatro compases de la mezcla…');
    const mix = await renderProject(structuredClone(p), { buffers: app.buffers, range: { start, end: Math.min(end, start + 64) }, tail: 0 });
    if (p !== app.project || ref !== p.reference) return;
    const level = lufs(mix);
    if (!Number.isFinite(level)) throw new Error('Prueba en un tramo con sonido.');
    app.ensureAudio().monitor.match(matchGains(level, ref.lufs));
    app.status('Escucha igualada. Mezcla ' + level.toFixed(1) + ' LUFS · Referencia ' + ref.lufs.toFixed(1) + ' LUFS.', 'good');
    app.refresh();
  } catch (err) { app.status('No se pudo igualar. ' + err.message, 'bad'); }
}

export function listeningTools(app) {
  const p = app.project;
  const ref = p.reference;
  const available = ref && app.buffers.has(ref.take);
  const active = app.audio?.monitor.state || {};
  function toggle(key) {
    const monitor = app.ensureAudio().monitor;
    if (key === 'compare' && !app.playing) app.play();
    if (key === 'compare' && !app.playing) return;
    monitor.apply({ [key]: !monitor.state[key] });
    app.refresh();
  }
  const tools = [['mono', 'Mono'], ['dim', '−15 dB'], ['bass', 'Solo graves']];
  const soft = app.ui.softSolo === true;
  return [
    button('Solo suave', () => {
      app.setUi({ softSolo: !soft });
      app.audio?.graph.apply(app.project);
      app.status(soft ? 'El solo vuelve a callar las demás pistas.' : 'Al pulsar S, las demás pistas quedan de fondo, 16 dB por debajo. Solo cambia lo que oyes.');
    }, { className: 'btn small', key: 'listen-soft', pressed: soft, title: 'Al pulsar S en una pista, las demás se oyen de fondo' }),
    ...tools.map(([key, label]) => button(label, () => toggle(key), {
      className: 'btn small', key: 'listen-' + key, pressed: !!active[key], title: 'Solo en la escucha · ' + label,
    })),
    filePicker(available ? 'Cambiar referencia' : 'Cargar referencia', ([file]) => load(app, file), { accept: AUDIO_ACCEPT, key: 'reference-file' }),
    available && button(active.compare ? 'Volver a mi mezcla' : 'Escuchar referencia', () => toggle('compare'), {
      className: 'btn small', key: 'listen-compare', pressed: !!active.compare, title: ref.name, disabled: !!app.audio?.transport.recording,
    }),
    available && button(app.audio?.monitor.matched ? 'Quitar ajuste' : 'Igualar volumen', () => {
      if (app.audio?.monitor.matched) { app.audio.monitor.match(); app.refresh(); }
      else match(app);
    }, { className: 'btn small', key: 'listen-match', title: 'Atenúa la más fuerte durante la escucha' }),
    ref && button('Quitar referencia', () => app.commit('Quitar referencia', (q) => { q.reference = null; }), { className: 'btn small' }),
  ];
}
