// Pictures drawn by an image model that runs on this computer. Only appears when the local server has one ready.
import { colorsOf } from '../cover/recipe.js';
import { pictureOf } from '../cover/prompt.js';
import { putCoverImage, newImageId } from '../cover/store.js';
import { LOCAL_SERVER } from '../runtime.js';
import { button, el } from './controls.js';

let known = null;
const ask = async (path, options) => { const r = await fetch(`/__cover/${path}`, options); const data = await r.json().catch(() => ({})); if (!r.ok) throw new Error(data.error ?? `El servidor respondió ${r.status}.`); return data; };

export function imageModel(app, cover, { onImage, say, signal }) {
  const root = el('div', 'cover-model');
  if (!LOCAL_SERVER) return root;
  const draw = (state) => {
    if (!state?.ready) return root.replaceChildren();
    const go = button('Dibujar una imagen nueva', async () => {
      go.disabled = true;
      try {
        await ask('image', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ traits: cover().traits, colors: colorsOf(cover()), picture: pictureOf(cover().traits, cover().title), seed: Math.floor(Math.random() * 1e9) }) });
        for (;;) {
          await new Promise((done) => setTimeout(done, 1500));
          if (signal.aborted) return;
          const { job } = await ask('job');
          if (!job) throw new Error('El servidor se reinició a mitad del dibujo.');
          if (job.state === 'failed') throw new Error(job.error);
          say(job.message);
          if (job.state === 'done') {
            const blob = await (await fetch(`/__cover/file?id=${encodeURIComponent(job.id)}`)).blob();
            const id = newImageId();
            await putCoverImage(id, blob);
            onImage(id);
            say('Imagen lista. El título lo pone la app encima.');
            return;
          }
        }
      } catch (err) { say(`No se pudo dibujar: ${err.message}`); } finally { go.disabled = false; }
    }, { className: 'btn', icon: 'pencil', key: 'cv-model' });
    root.replaceChildren(el('h3', '', 'Pintarla en este equipo'), el('p', 'muted', `Con ${state.model}, sin internet. Usa la tarjeta gráfica y espera turno si está ocupada.`), el('div', 'row-wrap', go));
  };
  if (known) draw(known);
  else ask('status').then((x) => { known = x; draw(x); }).catch(() => {});
  return root;
}
