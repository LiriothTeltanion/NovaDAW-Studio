// What a cover becomes outside the studio: files for the shops, small previews and the tags of the exported sound.
import { KEY_LETTERS, MODES } from '../theory.js';
import { renderCover, toBlob } from './render.js';
import { coverKey, getCoverImage, putCoverImage } from './store.js';
import { tagAudio } from './tags.js';

/** Sizes checked against the shops' own pages on 2026-12-28 (see docs/covers.md). */
export const SIZES = {
  shops: { name: 'Tiendas', w: 4000, h: 4000, types: ['jpg', 'png'], desc: 'Cuadrada de 4000 × 4000, lo que pide hoy Apple Music.' },
  classic: { name: 'Cuadrada clásica', w: 3000, h: 3000, types: ['jpg', 'png'], desc: '3000 × 3000. Spotify y muchas distribuidoras la aceptan.' },
  vertical: { name: 'Vertical', w: 1080, h: 1920, types: ['jpg', 'png'], desc: '9:16 para historias y vídeos cortos, con hueco para los botones del teléfono.' },
  wide: { name: 'Horizontal', w: 1920, h: 1080, types: ['jpg', 'png'], desc: '16:9 para vídeos y cabeceras.' },
  thumb: { name: 'Miniatura', w: 640, h: 640, types: ['jpg', 'png'], desc: '640 × 640, ligera para mandar por mensaje.' },
};
const MIME = { jpg: 'image/jpeg', png: 'image/png' };

export async function coverFile(cover, size, type = 'jpg', options) {
  const { w, h } = typeof size === 'string' ? SIZES[size] : size;
  const made = await renderCover(cover, w, h, options);
  if (!made) return null;
  const blob = await toBlob(made.canvas, MIME[type], 0.93);
  made.canvas.width = made.canvas.height = 1;
  return blob;
}

const urls = new Map();
/** Address of a small preview, painted once and kept for the next visits. */
export function thumbUrl(cover, px = 320) {
  const key = `${coverKey(cover)}-${px}`;
  if (!urls.has(key)) {
    urls.set(key, (async () => {
      let blob = await getCoverImage(key).catch(() => null);
      if (!blob) {
        blob = await coverFile(cover, { w: px, h: px });
        putCoverImage(key, blob).catch(() => {});
      }
      return URL.createObjectURL(blob);
    })().catch(() => { urls.delete(key); return ''; }));
    // Every change of a cover makes a new preview: let the oldest go.
    if (urls.size > 60) { const [first, old] = urls.entries().next().value; urls.delete(first); old.then((u) => u && URL.revokeObjectURL(u)); }
  }
  return urls.get(key);
}

let signature = '';
/** Name that signs what is exported when a song has none of its own. */
export const signAs = (name) => { signature = name ?? ''; };
export const songTags = (p) => ({ title: p.cover?.title || p.name, artist: p.cover?.artist || signature, bpm: p.bpm, key: `${KEY_LETTERS[p.key]}${MODES[p.mode].steps.includes(3) ? 'm' : ''}` });
/** Puts the cover inside an exported sound. Songs without a cover come out byte for byte as before. */
export async function withCover(p, bytes) {
  if (!p.cover) return bytes;
  return tagAudio(bytes, { ...songTags(p), picture: await coverBytes(p) });
}
export const coverBytes = async (p, px = 1400) => (p.cover ? new Uint8Array(await (await coverFile(p.cover, { w: px, h: px })).arrayBuffer()) : null);
