// Floating window of a track that plays an installed VST3 plugin: its picture, the way to its own window and the effects behind it.
import { el, redraw } from '../controls.js';
import { pluginArt, pluginEffects, pluginHead } from '../vst.js';
import { registerPlugin } from './window.js';

registerPlugin('vst', {
  title: 'Instrumento VST', width: 640, height: 640,
  build({ app, body, track }) {
    const box = el('div', 'plugin-installed');
    body.append(box);
    return { render() {
      const t = track();
      const ref = t.synth.vst;
      redraw(box, ref && pluginArt(app.vst.find(ref.id) ?? ref, 'front'), pluginHead(app, t, app.panels.dock.sound.keyboard(t)), pluginEffects(app, t));
    } };
  },
});
