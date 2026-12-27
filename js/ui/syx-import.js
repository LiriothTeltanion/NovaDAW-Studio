// Dialog to bring a classic FM bank (.syx): pick the voices to keep, and they join «Mis sonidos».
import { addOwn } from '../soundlab.js';
import { levelOf, readSyx, voiceToSynth } from '../syx.js';
import { button, checkbox, dialog, el } from './controls.js';

const MAX_BYTES = 1048576;

/** @param {(sound: object) => void} onReady gets the first sound that was kept */
export async function syxDialog(app, file, onReady) {
  let bank;
  try {
    if (file.size > MAX_BYTES) throw new Error('Ese archivo es demasiado grande para ser un banco de sonidos.');
    bank = readSyx(new Uint8Array(await file.arrayBuffer()));
  } catch (err) {
    return app.status(err.message, 'bad');
  }
  const rows = bank.voices.map((v) => ({ ...voiceToSynth(v), take: true }));
  const go = button('', keep, { className: 'btn accent big', key: 'syx-go' });
  go.append(el('span'));
  const count = () => {
    const n = rows.filter((r) => r.take).length;
    go.disabled = !n;
    go.lastChild.textContent = n === 1 ? 'Guardar 1 sonido' : `Guardar ${n} sonidos`;
  };
  const list = el('div', 'syx-list');
  const draw = () => {
    list.replaceChildren(...rows.map((r) => checkbox({ label: r.name, checked: r.take, onChange: (v) => { r.take = v; count(); } })));
    count();
  };
  const all = (take) => { for (const r of rows) r.take = take; draw(); };
  const d = dialog(`Traer sonidos de «${file.name.replace(/\.syx$/i, '').slice(0, 40)}»`, [
    el('p', 'hint', 'Se convierten en sonidos de Operador y quedan en «Mis sonidos». Se parecen mucho al original, aunque no son idénticos.'),
    bank.damaged > 0 && el('p', 'syx-warn', 'La suma de control no coincide: el archivo puede estar dañado. Escucha los sonidos antes de usarlos.'),
    rows.length > 1 && el('div', 'syx-marks', button('Marcar todos', () => all(true), { className: 'btn small' }), button('Quitar todos', () => all(false), { className: 'btn small' })),
    list, go,
  ], { className: 'wide' });
  draw();

  function keep() {
    const taken = rows.filter((r) => r.take);
    const sounds = taken.map(({ name, synth }) => addOwn(app.ui, { name, cat: 'keys', synth: { ...synth, level: levelOf(synth) } }));
    d.close();
    app.saveUi();
    onReady(sounds[0]);
    app.status(taken.length === 1 ? `«${taken[0].name}» está en tus sonidos.` : `${taken.length} sonidos nuevos en «Mis sonidos». Suena el primero: «${taken[0].name}».`, 'good');
  }
}
