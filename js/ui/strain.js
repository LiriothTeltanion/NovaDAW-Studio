// A quiet word when the audio starts to drop out: which track costs most, and freezing it with one click.
import { createStrain, heaviest } from '../strain.js';
import { freezeTrack } from './bounce.js';
import { button, el } from './controls.js';
import { icon } from './icons.js';

const EVERY = 500; // ms between two looks

export function strainNotice(app) {
  const strain = createStrain();
  const refused = new Set(); // tracks the reader does not want to hear about again in this session
  const box = el('div', 'strain-note glass');
  box.setAttribute('role', 'status');
  box.hidden = true;
  document.body.append(box);
  let last = 0;

  const hide = () => {
    box.hidden = true;
    box.replaceChildren();
    strain.reset();
  };
  function offer(t) {
    box.replaceChildren(
      el('span', 'strain-mark', icon('snow')),
      el('p', '', el('b', '', 'El sonido se está cortando. '), `«${t.name}» es la pista que más trabajo da. Congelada suena igual y no gasta.`),
      el('div', 'row-wrap',
        button('Congelar pista', () => { hide(); freezeTrack(app, t.id); }, { className: 'btn accent small', icon: 'snow', key: 'strain-freeze' }),
        button('Ahora no', () => { refused.add(t.id); hide(); }, { className: 'btn small', key: 'strain-no' })));
    box.hidden = false;
  }

  return {
    /** Called on every frame while something moves. */
    tick(now = performance.now()) {
      if (!app.playing || document.hidden) return strain.reset();
      if (now - last < EVERY) return undefined;
      last = now;
      if (!strain.sample(app.audio.ctx) || !box.hidden || app.audio.transport.recording) return undefined;
      const t = heaviest(app.project, refused);
      return t && offer(t);
    },
    hide,
  };
}
