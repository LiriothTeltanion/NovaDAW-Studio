// Small pictures of a cover for lists, the player and the export window.
import { thumbUrl } from '../cover/output.js';
import { el } from './controls.js';

export function coverThumb(cover, px = 160) {
  const img = el('img', 'cover-thumb');
  Object.assign(img, { alt: '', width: px, height: px, decoding: 'async' });
  thumbUrl(cover, px).then((url) => { if (url) img.src = url; });
  return img;
}

export function coverButton(app) {
  const b = el('button', 'cover-open', coverThumb(app.project.cover));
  Object.assign(b, { type: 'button', title: 'Carátula de la canción' });
  b.setAttribute('aria-label', 'Abrir la carátula de la canción');
  b.dataset.key = 'cover';
  b.addEventListener('click', app.run.cover);
  return b;
}
