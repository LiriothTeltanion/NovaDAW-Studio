// «Que crezca el estribillo»: shows how far the music steps back in each section, and writes it as curves.
import { GROWTH, growChorus, isChorus, isSinger, stepBack, whyNot } from '../grow.js';
import { STEPS_PER_BAR } from '../project.js';
import { button, dialog, el, segmented } from './controls.js';

const db = (v) => `${v < 0.05 ? '0' : `−${v.toFixed(1).replace('.', ',')}`} dB`;

export function growDialog(app) {
  let how = 'clear';
  const d = dialog('Que crezca el estribillo', [], { className: 'grow' });
  const p = () => app.project;

  function apply() {
    let done = null;
    app.commit('Que crezca el estribillo', (q) => { done = growChorus(q, GROWTH[how][1]); q.playMode = 'song'; });
    d.close();
    const kept = done.kept.length ? ` ${done.kept.join(', ')} ya ${done.kept.length === 1 ? 'tenía su curva' : 'tenían su curva'} y no se ${done.kept.length === 1 ? 'ha' : 'han'} tocado.` : '';
    app.status(done.moved.length ? `La música deja sitio en las estrofas y el estribillo se abre. Ctrl+Z lo deshace.${kept}` : `No había nada que mover.${kept}`, done.moved.length ? 'ok' : 'warn');
  }

  function draw() {
    const why = whyNot(p());
    const amount = GROWTH[how][1];
    const total = p().sections.reduce((s, x) => s + x.length, 0) || 1;
    const singer = p().tracks.some(isSinger);
    d.fill([
      el('p', 'hint', 'Subir el estribillo solo aplasta la mezcla. Lo que lo hace grande es lo que va antes: aquí la música baja un poco en las estrofas y vuelve entera al llegar.'),
      why ? el('p', 'gen-error', why) : el('div', 'grow-bars', ...p().sections.map((s) => {
        const low = stepBack(s.label) * amount;
        const bar = el('div', `grow-bar${isChorus(s.label) ? ' high' : ''}`, el('i'), el('b', '', s.label), el('small', '', db(low)));
        bar.style.flexGrow = String(s.length / total);
        bar.style.setProperty('--h', `${Math.round(100 * 10 ** (-low / 12))}%`);
        bar.title = `${s.label}: ${db(low)}, ${s.length / STEPS_PER_BAR} compases`;
        return bar;
      })),
      el('div', 'mt-field', el('span', 'row', 'Cuánto'), segmented(Object.entries(GROWTH).map(([id, [name]]) => [id, name]), how, (v) => { how = v; draw(); }, 'Cuánto')),
      el('p', 'hint', `${singer ? 'La voz no baja: gana un poco de sala en el estribillo. ' : ''}Queda escrito como curvas de automatización, y puedes retocarlas. Las que hayas dibujado tú se respetan.`),
      el('div', 'row-wrap', button('Aplicar', apply, { className: 'btn accent', icon: 'spark', disabled: Boolean(why), key: 'grow-go' }), button('Cancelar', () => d.close(), { className: 'btn' })),
    ]);
    d.node.querySelector('[data-key="grow-go"]')?.focus({ preventScroll: true });
  }
  draw();
  return d;
}
