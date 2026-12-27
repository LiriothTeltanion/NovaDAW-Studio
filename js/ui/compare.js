// Compare a saved version with the song as it is now: what changed, in words, and both by ear.
import { measureLoudness } from '../audio/loudness.js';
import { renderProject } from '../audio/sequencer.js';
import { describeChanges } from '../compare.js';
import { normalizeProject, referencedTakes, songSteps } from '../project.js';
import { getTake, takeToBuffer } from '../store.js';
import { button, dialog, el, segmented, select } from './controls.js';
import { icon } from './icons.js';

const LONGEST = 128; // steps: eight bars are enough to hear a difference
const AREAS = { Canción: 'gear', Pistas: 'faders', Estructura: 'route', Notas: 'keys', Sonido: 'spark', Mezcla: 'curve', Letra: 'lyrics' };

/** Where the same part of the song is in another version: by name and turn, else the same bars. */
function sameSpot(p, section, from) {
  const turn = from.sections.filter((s) => s.label === section.label).indexOf(section);
  const twin = p.sections.filter((s) => s.label === section.label)[turn] ?? section;
  const end = Math.min(songSteps(p), twin.start + Math.min(twin.length, LONGEST));
  return end > twin.start ? { start: twin.start, end } : null;
}

export function compareVersion(app, stored, when) {
  const now = app.project;
  const before = normalizeProject(stored.project);
  const changes = describeChanges(before, now);
  const sections = now.sections.length ? now.sections : [{ id: 'all', label: 'Desde el principio', start: 0, length: LONGEST }];
  const cursor = sections.find((s) => app.playhead >= s.start && app.playhead < s.start + s.length);
  let where = cursor?.id ?? sections[0].id;
  let side = 'now';
  let state = 'idle'; // idle | loading | playing
  let problem = '';
  let sound = null;
  let turn = 0;

  function hush() {
    turn += 1;
    for (const x of Object.values(sound ?? {})) if (x?.node) x.node.stop();
    sound = null;
    state = 'idle';
  }

  async function render(p) {
    const range = sameSpot(p, sections.find((s) => s.id === where), now);
    if (!range) return null;
    for (const id of referencedTakes(p)) {
      if (app.buffers.has(id)) continue;
      const take = await getTake(id).catch(() => null);
      if (take) app.buffers.set(id, takeToBuffer(take));
    }
    const buffer = await renderProject(p, { range, tail: 0, buffers: app.buffers });
    const { lufs } = measureLoudness(Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), buffer.sampleRate);
    return { buffer, lufs };
  }

  /** Both versions run together and only one is heard, so changing sides does not lose the place. */
  function start(parts) {
    const { ctx } = app.ensureAudio();
    const quietest = Math.min(...Object.values(parts).filter((x) => Number.isFinite(x?.lufs)).map((x) => x.lufs));
    const at = ctx.currentTime + 0.05;
    for (const [id, x] of Object.entries(parts)) {
      if (!x) continue;
      x.level = Number.isFinite(x.lufs) && Number.isFinite(quietest) ? 0.8 * 10 ** ((quietest - x.lufs) / 20) : 0.8;
      x.gain = new GainNode(ctx, { gain: id === side ? x.level : 0 });
      x.node = new AudioBufferSourceNode(ctx, { buffer: x.buffer, loop: true });
      x.node.connect(x.gain).connect(ctx.destination);
      x.node.start(at);
    }
    sound = parts;
    state = 'playing';
  }

  async function listen() {
    if (state !== 'idle') { hush(); return fill(); }
    if (app.playing) app.stop();
    await app.preview(null);
    state = 'loading';
    problem = '';
    const mine = ++turn;
    fill();
    try {
      const parts = { before: await render(before), now: await render(now) };
      if (mine !== turn) return;
      if (!parts.before || !parts.now) throw new Error(`esa parte no existe en la versión de ${parts.before ? 'ahora' : 'antes'}`);
      start(parts);
    } catch (err) {
      if (mine !== turn) return;
      state = 'idle';
      problem = `No se puede escuchar: ${err.message}.`;
    }
    fill();
  }

  function pick(next) {
    side = next;
    if (sound) {
      const { ctx } = app.ensureAudio();
      for (const [id, x] of Object.entries(sound)) x.gain.gain.setTargetAtTime(id === side ? x.level : 0, ctx.currentTime, 0.012);
    }
    fill();
  }

  const areas = Object.keys(AREAS).map((area) => [area, changes.filter((c) => c.area === area)]).filter(([, list]) => list.length);
  const d = dialog(`Comparar con «${stored.reason}»`, [], { className: 'wide compare', onClose: hush });
  function fill() {
    const focus = d.node.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const heard = segmented([['before', 'Antes'], ['now', 'Ahora']], side, pick, 'Versión que suena');
    d.fill(el('div', '',
      el('p', 'muted', `Versión del ${when}, frente a la canción tal como está ahora.`),
      el('section', 'compare-ear',
        button(state === 'playing' ? 'Parar' : state === 'loading' ? 'Preparando…' : 'Escuchar las dos', listen, { className: 'btn accent', icon: state === 'playing' ? 'stop' : 'play', key: 'compare-play' }),
        heard,
        select({ label: 'Parte', className: 'inline', key: 'compare-part', options: sections.map((s) => [s.id, `${s.label}, compás ${Math.floor(s.start / 16) + 1}`]), value: where, onChange: (v) => { where = v; hush(); fill(); } }),
        el('p', 'hint', problem || (state === 'playing' ? `Suena la de ${side === 'now' ? 'ahora' : 'antes'}. Cambia de lado sin perder el sitio.` : 'Las dos suenan igual de fuertes, para que no gane la más alta.'))),
      changes.length
        ? el('div', 'compare-list', ...areas.map(([area, list]) => el('section', '', el('h3', '', icon(AREAS[area], 18), area), el('ul', '', ...list.map((c) => el('li', '', c.text))))))
        : el('p', '', 'Son iguales: no ha cambiado nada desde entonces.'),
      el('div', 'dialog-actions',
        button('Recuperar la de antes', async () => {
          d.close();
          await app.openProject(before, `Recuperada la versión del ${when}. Ctrl + Z vuelve a la de antes.`, { label: 'Recuperar una versión' });
        }, { className: 'btn', icon: 'undo', key: 'compare-restore', disabled: !changes.length }),
        button('Seguir con la de ahora', () => d.close(), { className: 'btn', key: 'compare-keep' }))));
    if (focus) d.node.querySelector(`[data-key="${focus}"]`)?.focus();
  }
  fill();
}
