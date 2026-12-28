// Every composition of the cover studio, and which ones suit a song.
import { canvasOf, sweep, mixHex, paper, TAU, tones } from './paint.js';
import { MATTER } from './families-matter.js';
import { NIGHT } from './families-night.js';
import { MIX } from './mix.js';
import { drawSeated, seatPicture } from './seat.js';

/** A picture brought by the person, or drawn by the local image model, treated with the colours of the cover. */
function photo(s) {
  const { W, H } = s;
  const [deep, dark, mid, hot, light] = s.c;
  const img = s.art.photo;
  if (!img) return s.layer({ z: 0.05 }, (g) => { g.fillStyle = sweep(g, [0, 0, W, H], [[0, dark], [1, deep]]); g.fillRect(0, 0, W, H); });
  const [iw, ih] = [img.naturalWidth ?? img.width, img.naturalHeight ?? img.height];
  const cover = Math.max(W / iw, H / ih);
  const box = [(W - iw * cover) / 2, (H - ih * cover) / 2, iw * cover, ih * cover];
  // The picture makes room for the letters, and leaves behind the paper it came on.
  const known = s.art.study;
  const seat = known && seatPicture(known, s.boxes, W, H, (iw * known.crop.w) / (ih * known.crop.h));
  const put = (g, k) => (seat ? drawSeated(g, img, known, seat, W, H, k) : g.drawImage(img, ...box));
  s.layer({ z: 0.08, breathe: 0.5 }, (g, k) => {
    g.imageSmoothingQuality = 'high';
    if (s.look !== 'puntos') put(g, k);
    if (s.look === 'tinta') {
      // Two inks: the shadows take the dark one, the lights the bright one.
      g.globalCompositeOperation = 'saturation'; g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'multiply'; g.fillStyle = mixHex(light, hot, 0.18); g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighten'; g.fillStyle = mixHex(deep, dark, 0.6); g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'soft-light'; g.fillStyle = sweep(g, [0, 0, W, H], [[0, hot], [1, mid]]); g.globalAlpha = 0.75; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    } else if (s.look === 'puntos') {
      g.drawImage(paper(W, H, s.n, light, 1, 700), 0, 0, W, H);
      const sheet = seat ? canvasOf(640, (640 * H) / W) : null;
      if (sheet) { const q = sheet.getContext('2d'); q.scale(640 / W, 640 / W); drawSeated(q, img, known, seat, W, H, 640 / W); }
      const tone = tones(sheet ?? img, 320);
      const [bx, by, bw, bh] = sheet ? [0, 0, W, H] : box;
      g.globalCompositeOperation = 'multiply';
      for (const [ink, dx, dy, cell, angle, gain] of [[hot, 5, -3, 8, 1.3, 0.7], [deep, 0, 0, 6, 0.79, 1]]) {
        const n = Math.ceil(Math.hypot(W, H) / cell / 2) + 1;
        const [c, sn] = [Math.cos(angle), Math.sin(angle)];
        g.fillStyle = ink;
        g.beginPath();
        for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) {
          const x = W / 2 + (i * c - j * sn) * cell;
          const y = H / 2 + (i * sn + j * c) * cell;
          if (x < -cell || y < -cell || x > W + cell || y > H + cell) continue;
          const r = Math.sqrt((1 - tone.at((x - bx) / bw, (y - by) / bh)) * gain) * cell * 0.72;
          if (r > 0.4) { g.moveTo(x + dx + r, y + dy); g.arc(x + dx, y + dy, r, 0, TAU); }
        }
        g.fill();
      }
    }
  });
}

export const PHOTO = { id: 'photo', name: 'Tu foto', desc: 'Una imagen tuya, al natural o con las tintas de la carátula.', fits: '', mood: '', art: ['photo'], draw: photo, place: 'abajo', face: 'recta', grain: 0.3 };
export const FAMILIES = [...NIGHT, ...MATTER].map((f) => ({ grain: 0.35, finish: 'limpio', ...f, fits: f.fits.split(' '), mood: f.mood.split(' ').filter(Boolean) }));
/** How many ways a composition has of being built; the first is always 0. */
export const takesOf = (id) => 1 + (familyById(id).takes?.length ?? 0);
export const familyById = (id) => (id === 'photo' ? PHOTO : id === 'mix' ? MIX : FAMILIES.find((f) => f.id === id) ?? FAMILIES[0]);

/** Compositions ordered by how well they suit a song, the best one first. */
export function familiesFor(traits) {
  const score = (f) => {
    const at = f.fits.indexOf(traits.family);
    return (at < 0 ? 0 : 6 - at) + (traits.motif && f.mood.includes(traits.motif) ? 2.5 : 0) + (f.acoustic ? (traits.mood.acoustic - 40) / 25 : 0) + (f.id === 'mist' && /gaze|post|doom|ambient|dream/.test(traits.id) ? 4 : 0) + (f.id === 'neon' && /wave|outrun|retro/.test(traits.id) ? 3 : 0) + (f.id === 'portrait' && !traits.solo ? -4 : 0);
  };
  return [...FAMILIES].sort((a, b) => score(b) - score(a));
}
