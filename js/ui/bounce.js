// «Pasar a audio»: renders one track to a new audio track, and «Volver a las notas» undoes it.
import { renderTrack } from '../audio/sequencer.js';
import { bounceProblem, bounceSong, freeze, melt, placeBounce, rangeSeconds, thaw, trimRender } from '../bounce.js';
import { isQuick } from '../frozen.js';
import { MIXER_AUTO, STEPS_PER_BAR, trackOf } from '../project.js';
import { button, checkbox, dialog, el, segmented } from './controls.js';

const bar = (step) => Math.floor(step / STEPS_PER_BAR) + 1;

/** Render a track and store it. Fails with a message if the song changes meanwhile; `gone` tells when nobody waits for it. */
async function record(app, id, { range = null, effects = true, onProgress, gone = () => false }) {
  const p = app.project;
  const { name } = trackOf(p, id);
  const audio = await renderTrack(bounceSong(p, id, { effects }), id, { buffers: app.buffers, range, onProgress });
  if (gone()) return null;
  const channels = trimRender([audio.getChannelData(0), audio.getChannelData(1)], audio.sampleRate, rangeSeconds(p, range));
  if (app.project !== p || !trackOf(app.project, id) || bounceProblem(app.project, id, range)) throw new Error('la canción cambió mientras tanto. Vuelve a probar');
  const take = await app.panels.dock.record.keep({ sampleRate: audio.sampleRate, channels, name: `${name} en audio`.slice(0, 60), bpm: p.bpm });
  if (!take) throw new Error('no se pudo guardar en este navegador');
  return take;
}

/** Everything that decides how a track sounds; the faders of the others do not. */
function heardOf(p, id) {
  const q = bounceSong(p, id);
  return JSON.stringify([q.bpm, q.swing, q.patterns, q.curves, q.clips, q.master, q.tracks.map((t) => (t.id === id ? t : t.id))]);
}

const freezing = new Set();
/** «Congelar pista»: one click, no questions. Its notes, sound and mixer stay as they are, asleep. */
export async function freezeTrack(app, id) {
  const p = app.project;
  const { name } = trackOf(p, id);
  const problem = bounceProblem(p, id);
  if (problem || freezing.has(id)) return app.status(problem ?? `«${name}» ya se está congelando.`, 'warn');
  freezing.add(id);
  const say = (x) => app.status(`Congelando «${name}»… ${Math.round(x * 100)} %`);
  say(0);
  try {
    // What is edited while it renders would not be heard: start again from the song as it is.
    const before = heardOf(p, id);
    const take = await record(app, id, { onProgress: say });
    if (heardOf(app.project, id) !== before) throw new Error('la canción cambió mientras tanto. Vuelve a probar');
    app.commit('Congelar pista', (q) => { freeze(q, id, take); });
    app.status(`«${name}» está congelada: suena igual y ya no gasta. «Descongelar» devuelve sus notas y su sonido.`, 'good');
  } catch (err) {
    app.status(`No se pudo congelar «${name}»: ${err.message}.`, 'bad');
  } finally {
    freezing.delete(id);
  }
}

export function bounceDialog(app, id) {
  const p = app.project;
  const t = trackOf(p, id);
  const section = p.sections.find((s) => s.id === app.sel.section);
  const ranges = { all: null, section: section && { start: section.start, end: section.start + section.length }, loop: { start: p.loop.start, end: p.loop.end } };
  const state = { what: 'all', effects: true, busy: false, done: 0, error: '' };
  let gone = false;
  const lanes = p.curves.some((l) => l.target.startsWith(id + '.') && MIXER_AUTO.includes(l.target.split('.')[1])) || Object.values(p.patterns).some((x) => x.automation.some((l) => l.target.startsWith(`${id}.`) && MIXER_AUTO.includes(l.target.split('.')[1])));

  const d = dialog(`Pasar «${t.name}» a audio`, '', { className: 'bounce', onClose: () => { gone = true; } });

  async function go() {
    const range = ranges[state.what];
    Object.assign(state, { busy: true, done: 0, error: '' });
    draw();
    try {
      const take = await record(app, id, { range, effects: state.effects, onProgress: (x) => { state.done = x; progress(); }, gone: () => gone });
      if (!take) return app.status('No se pasó a audio: cerraste la ventana antes de terminar.');
      app.commit('Pasar a audio', (q) => {
        const { track, clip } = placeBounce(q, id, take, { range, effects: state.effects });
        app.sel.track = track.id;
        app.sel.clips = new Set([clip.id]);
      });
      d.close();
      app.status(`«${t.name}» suena ahora como audio. Sus notas siguen guardadas: «Volver a las notas» las recupera.`, 'good');
    } catch (err) {
      Object.assign(state, { busy: false, error: `No se pudo pasar a audio: ${err.message}.` });
      if (gone) app.status(state.error, 'bad');
      else draw();
    }
  }

  let meter = null;
  function progress() {
    if (!meter) return;
    meter.value = state.done;
    meter.nextSibling.textContent = `${Math.round(state.done * 100)} %`;
  }

  function draw() {
    const range = ranges[state.what];
    const problem = bounceProblem(app.project, id, range);
    const options = [['all', 'Toda la pista'], section && ['section', `«${section.label}»`], ['loop', `Bucle, compases ${bar(p.loop.start)} a ${bar(p.loop.end - 1)}`]].filter(Boolean);
    meter = null;
    if (state.busy) {
      meter = el('progress', '');
      meter.max = 1;
      meter.setAttribute('aria-label', 'Avance');
      d.fill([el('div', 'bounce-body', el('p', '', 'Preparando el audio…'), el('div', 'bounce-progress', meter, el('output', '', '0 %')))]);
      return progress();
    }
    d.fill([el('div', 'bounce-body',
      el('p', '', 'Crea una pista de audio con este sonido, justo debajo. La original se queda en silencio con todas sus notas, y puedes volver a ella cuando quieras.'),
      segmented(options, state.what, (v) => { state.what = v; draw(); }, 'Qué parte'),
      checkbox({ label: 'Con sus efectos y su mezcla', checked: state.effects, key: 'bounce-fx', onChange: (v) => { state.effects = v; draw(); } }),
      el('p', 'hint', state.effects ? 'Los efectos quedan dentro del audio. La pista nueva empieza con el mezclador plano.' : `Solo el sonido limpio. Los efectos y el mezclador se copian a la pista nueva.${lanes ? ' La automatización de volumen, panorama y envíos de esta pista no se copia.' : ''}`),
      state.error && el('p', 'bounce-error', state.error),
      problem && el('p', 'bounce-error', problem),
      el('div', 'row-wrap bounce-go', button('Pasar a audio', go, { className: 'btn accent big', icon: 'wave', key: 'bounce-go', disabled: Boolean(problem) }), button('Cancelar', () => d.close())))]);
  }
  draw();
  d.node.querySelector('[data-key="bounce-go"]').focus();
}

/** Bring the notes back. A frozen track returns to what it was; after «Pasar a audio» the audio track stays with its clips muted. */
export function restoreNotes(app, id) {
  const { name } = trackOf(app.project, id);
  if (isQuick(trackOf(app.project, id))) {
    const kept = app.commit('Descongelar pista', (p) => melt(p, id));
    app.sel.track = id;
    app.refresh();
    return app.status(kept ? `«${name}» vuelve a sonar con sus notas. Cambiaste cosas en su pista de audio, así que sigue ahí, silenciada.` : `«${name}» está descongelada, tal como era.`, 'good');
  }
  app.commit('Volver a las notas', (p) => { thaw(p, id); });
  app.sel.track = id;
  app.refresh();
  app.status(`«${name}» vuelve a sonar con sus notas. Su audio sigue en la pista de abajo, silenciado.`, 'good');
}
