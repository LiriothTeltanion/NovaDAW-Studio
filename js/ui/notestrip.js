// Character of the chosen notes: a row of knobs over the piano roll, and what its lower lane draws.
import { libraryEntry } from '../library/bank.js';
import { NOTE_SPEC, readNote, setExpression } from '../notedetail.js';
import { button, el, fmt, knob, select } from './controls.js';

const signed = (x, unit) => `${x > 0 ? '+' : ''}${x.toFixed(Math.abs(x) < 10 && x % 1 ? 1 : 0)}${unit}`;
const semis = (cents) => (cents ? signed(cents / 100, ' st') : 'No');
const tone = (x) => (Math.abs(x) < 0.005 ? 'Igual' : `${Math.round(Math.abs(x) * 100)} % ${x < 0 ? 'oscura' : 'clara'}`);

/** Lanes under the notes: [name, what it does, format]. `vel` is the strength, the rest belong to notedetail.js. */
export const LANES = {
  vel: ['Fuerza', 'Con cuánta fuerza se toca', (x) => `${Math.round(x * 100)} %`],
  bend: ['Entrada', 'Llega a la nota deslizándose desde abajo o desde arriba', semis],
  fall: ['Caída', 'Al acabar se cae o sube', semis],
  vib: ['Vibrato', 'Temblor de la afinación mientras dura', (x) => (x ? `${Math.round(x)} cent` : 'No')],
  tone: ['Brillo', 'Más oscura o más clara que las demás', tone],
  pan: ['Lugar', 'A la izquierda o a la derecha', fmt.pan],
};
export const laneSpec = (lane) => (lane === 'vel' ? [0.05, 1, 0.8] : NOTE_SPEC[lane]);
export const laneValue = (note, lane) => (lane === 'vel' ? note.velocity : readNote(note, lane));
export function setLane(note, lane, value) {
  if (lane === 'vel') note.velocity = value;
  else setExpression(note, lane, value);
}

/** Row that follows the choice of notes. `o` gives notes(), track() and changed(). */
export function noteStrip(app, o) {
  const node = el('section', 'note-strip');
  node.setAttribute('aria-label', 'Carácter de las notas elegidas');
  let sign = '';

  const edit = (fn) => app.live(() => o.notes().forEach(fn));
  const hear = () => { const n = o.notes()[0]; if (n) app.auditionNote(o.track().id, n); };

  function draw() {
    const notes = o.notes();
    const t = o.track();
    node.hidden = !notes.length || !app.ui.noteStrip;
    if (node.hidden) { sign = ''; return; }
    const next = JSON.stringify([t.id, t.synth.lib, notes.map((n) => [n.step, n.pitch, n.velocity, n.x])]);
    if (next === sign || node.contains(document.activeElement) && node.dataset.count === String(notes.length)) return;
    sign = next;
    node.dataset.count = String(notes.length);
    const first = notes[0];
    const dials = Object.entries(LANES).map(([lane, [label, hint, format]]) => {
      const [min, max, def] = laneSpec(lane);
      return knob({ label, min, max, def, value: laneValue(first, lane), format, key: `note:${lane}`, title: `${hint}. Arrastra arriba o abajo; doble clic lo quita.`, onInput: (v) => { edit((n) => setLane(n, lane, v)); o.changed(); } });
    });
    const arts = t.synth.engine === 'library' ? libraryEntry(t.synth.lib)?.arts ?? [] : [];
    node.replaceChildren(
      el('b', 'note-strip-title', notes.length === 1 ? 'Esta nota' : `${notes.length} notas`),
      el('div', 'note-strip-dials', ...dials),
      arts.length > 1 ? select({ label: 'Forma de tocar', key: 'note:art', options: [['', 'Como la pista'], ...arts.map((a) => [a.id, a.name])], value: first.x?.art ?? '', onChange: (v) => {
        app.commit('Forma de tocar la nota', () => o.notes().forEach((n) => setExpression(n, 'art', v || undefined)));
        hear();
      } }) : '',
      button('Oír', hear, { className: 'btn small', icon: 'play', key: 'note:hear' }),
      button('Quitar todo', () => { app.commit('Nota sin adornos', () => o.notes().forEach((n) => { delete n.x; })); }, { className: 'btn small', key: 'note:plain', disabled: !notes.some((n) => n.x) }),
    );
  }
  return { node, draw };
}
