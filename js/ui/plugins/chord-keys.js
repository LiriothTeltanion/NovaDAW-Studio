// Seven keys with the chords of the song's own key, laid over the keyboard drawn in a picture: a whole chord with one finger.
import { chordClasses, chordLabel, keyChords } from '../../chords.js';
import { el, redraw } from '../controls.js';

/** Notes of a chord close together, between F#3 and F4, with its root below. */
export function chordNotes(chord, low = 54) {
  const near = (pc) => low + ((((pc - low) % 12) + 12) % 12);
  const upper = chordClasses(chord).map(near).sort((a, b) => a - b);
  return [near(chord.root) - 12, ...upper];
}

export function chordKeys(ctx, [left, top, width, height]) {
  const { app, track } = ctx;
  const node = el('div', 'chord-keys');
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', 'Acordes de tu canción');
  Object.assign(node.style, { left: `${left * 100}%`, top: `${top * 100}%`, width: `${width * 100}%`, height: `${height * 100}%` });
  let was = '';
  const show = (notes, on) => { for (const n of notes) ctx.node.querySelector(`.wide-key[data-pitch="${n}"]`)?.classList.toggle('on', on); };
  function key(chord, i) {
    const b = el('button', 'chord-key', el('b', '', chordLabel(chord).replace('dim', '°')));
    b.type = 'button';
    b.title = `Acorde ${i + 1} de la tonalidad: ${chordLabel(chord)}`;
    b.setAttribute('aria-label', b.title);
    b.dataset.key = `chord-key:${i}`;
    const notes = () => chordNotes(chord, track().kind === 'bass' ? 42 : 54);
    b.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.preventDefault();
      b.focus({ preventScroll: true });
      b.setPointerCapture(e.pointerId);
      b.classList.add('on');
      app.sel.track = track().id;
      const held = notes();
      for (const n of held) app.noteOn(n, 0.72, { track: track().id });
      show(held, true);
      b.addEventListener('lostpointercapture', () => { b.classList.remove('on'); for (const n of held) app.noteOff(n, {}); show(held, false); }, { once: true });
    });
    b.addEventListener('click', (e) => { if (!e.detail) for (const n of notes()) ctx.hear(n, 0.9, 0.72); });
    return b;
  }
  return { node, render() {
    const { key: root, mode } = app.project;
    if (was === `${root}|${mode}`) return;
    was = `${root}|${mode}`;
    redraw(node, keyChords(root, mode).map(key));
  } };
}
