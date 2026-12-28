// Icon set drawn for this app: 24×24, one rounded stroke, colour inherited from the text.

import { asset } from '../assets.js';

const D = {
  // instruments
  kick: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM5 18l-2 3M19 18l2 3',
  snare: 'M4 9c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3ZM4 9v6c0 1.7 3.6 3 8 3s8-1.3 8-3V9M8 12v5.5M12 12.5V18M16 12v5.5M15 5l5-3',
  clap: 'M8 13 5.5 9.5a1.4 1.4 0 0 1 2.3-1.6L11 12 7.6 6.8A1.4 1.4 0 0 1 10 5.2l3.6 5.3-1.8-4a1.4 1.4 0 0 1 2.6-1.1l3.4 7.2a5.5 5.5 0 0 1-9.3 5.8L6 15.5M18 3l1-1.5M20.5 6l2-.5',
  rim: 'M5 12c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3ZM5 12v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4M3 4l11 6',
  hat: 'M3 12c3-1.5 15-1.5 18 0M3 14c3 1.5 15 1.5 18 0M12 5v5.8M12 15.2V21M9 21h6',
  openhat: 'M3 9c3-1.5 15-1.5 18 0M3 15.5c3 1.5 15 1.5 18 0M12 4v3.8M12 16.7V21M9 21h6',
  ride: 'M3 13 21 7M4.5 14.8C8 15 18 11.5 20.5 9M12 10.2V21M9 21h6M10.5 9l3 .5',
  crash: 'M4 11 19 6M5.5 12.5c3 .5 11-2 13.5-4.5M12 9v12M9 21h6M20 12l2 1M18 15l1.5 1.5M5 6 3.5 4.5',
  tom: 'M5 8c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3ZM5 8v8c0 1.7 3.1 3 7 3s7-1.3 7-3V8M7 18.5 6 22M17 18.5l1 3.5',
  perc: 'M8.5 4.5c3-2 7 2 5 5s-6 3-7.5 1.5-1-4.7 2.5-6.5ZM12.5 11l5.5 7a1.5 1.5 0 0 0 2.3-2L14 10M5 15l-1.5 2M8 16l-.5 2.5',
  cowbell: 'M9 5h6l4 14H5L9 5ZM10 5V3h4v2M9 13h6',
  bass: 'M14 10 20 4M18.5 3.5l2 2M14 10c1.5 1.5 1 3-.5 4s-1.5 4-4.5 5.5-6-1-5-4.5 4.5-3 5.5-5S12.5 8.5 14 10ZM8 16l1.5-1.5',
  guitar: 'M13.5 10.5 20 4M18 3l3 3M14 13c-1 .5-1 1.5-1.5 3s-3 4.5-6 4-4-3-2.5-5.5 3.5-1.5 4-3 .5-2.5 2-3l1.5 2 1.5.5-.5 1.5 1.5.5ZM7.5 16.5h.01',
  acoustic: 'M14 10l6-6M18.5 3 21 5.5M14.5 9.5c1.7 1.7.9 3.3-.3 4.3-.9.8-.8 2.6-2 4-2 2.3-5.4 2.6-7.4.6s-1.7-5.4.6-7.4c1.4-1.2 3.2-1.1 4-2 1-1.2 3.4-1.2 5.1.5ZM9 13a1.7 1.7 0 1 0 0 3.4A1.7 1.7 0 0 0 9 13Z',
  keys: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM9 13v6M15 13v6M7.7 5v8h2.6V5M13.7 5v8h2.6V5',
  arp: 'M4 18h3v-4h3v-4h3V6h3v4h3v4h2',
  lead: 'M3 14c2.5 0 2.5-8 5-8s2.5 12 5 12 2.5-9 4.5-9S20 12 21 12',
  pad: 'M3 9c3-3 6 3 9 0s6 3 9 0M3 14c3-3 6 3 9 0s6 3 9 0M3 19c3-3 6 3 9 0s6 3 9 0',
  strings: 'M4 20 20 4M12 8c2-1 4 0 5 1s2 3 1 5M5 10c1.5 1 1.5 2.5 1 4s0 4 2 5 4.5 0 5-2-1-2.5 0-4M9 15l1.5 1.5',
  bells: 'M6 17c1.5-1.5 1.5-3 1.5-6a4.5 4.5 0 0 1 9 0c0 3 0 4.5 1.5 6H6ZM10.5 20a1.7 1.7 0 0 0 3 0M12 4.5V6.5',
  voice: 'M9 4a5 5 0 0 1 5 5c0 1 1.5 2.5 1.5 3.5H14V15c0 1-1 1.5-2.5 1.5V20M5 20v-5c-2-2-2-6 0-8.5M18 8c1 1 1 3 0 4M20.5 6c2 2 2 6 0 8',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3ZM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6',
  wave: 'M3 12h1.5M7 8v8M10 5v14M13 9v6M16 6v12M19 10v4M21.5 12H21',
  whistle: 'M3 9h9V6h3v3.5a5.5 5.5 0 1 1-8 3L3 12V9ZM12.5 13a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4M18 4l1.5-1.5M20 7l2-.5',
  // free choice
  star: 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8L12 3.5Z',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10Z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',
  bolt: 'M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z',
  flame: 'M12 3c1 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 1.5-4.5C10 9.5 10.5 11 10.5 11 12 9 12.5 6 12 3Z',
  heart: 'M12 20C7 16 3.5 13 3.5 9A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8.5 2c0 4-3.5 7-8.5 11Z',
  ghost: 'M5 20V11a7 7 0 0 1 14 0v9l-2.3-1.8L14.3 20 12 18.2 9.7 20l-2.4-1.8L5 20ZM9.5 11h.01M14.5 11h.01',
  robot: 'M6 9h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1ZM12 9V5M12 4.5h.01M9 13h.01M15 13h.01M9.5 16h5M3 13v2M21 13v2',
  // interface
  play: 'M7 4.5v15l12-7.5-12-7.5Z', stop: 'M6 6h12v12H6z', record: 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12Z',
  start: 'M6 5v14M19 5v14l-10-7 10-7Z', loop: 'M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4',
  snow: 'M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5M4.5 11 8 10.2 7.2 6.8M19.5 13l-3.5.8.8 3.4M19.5 11 16 10.2l.8-3.4M4.5 13l3.5.8-.8 3.4',
  metronome: 'M8.5 4h7l3 16h-13l3-16ZM6.5 15h11M12 15l6-9', undo: 'M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-4', redo: 'm16 5 4 4-4 4M20 9H10a5.5 5.5 0 0 0 0 11h4',
  image: 'M4 4h16v16H4ZM4 16l5-5 4 4 2.5-2.5L20 17M15.5 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z', lock: 'M6 11h12v9H6ZM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2', unlock: 'M6 11h12v9H6ZM8.5 11V7.5a3.5 3.5 0 0 1 6.8-1.2M12 14.5v2', dice: 'M5 5h14v14H5ZM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01',
  file: 'M6 3h8l5 5v13H6V3ZM14 3v5h5', folder: 'M3 6h6l2 2.5h10V19H3V6Z', save: 'M4 4h13l3 3v13H4V4ZM8 4v5h7V4M7 20v-6h10v6', share: 'M12 15V3M8 7l4-4 4 4M5 12v8h14v-8',
  layers: 'M12 3l9 5-9 5-9-5 9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6', scissors: 'M6 4a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM6 15a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8 8l12 10M8 16 20 6',
  pencil: 'm4 20 1-4L16 5l3 3L8 19l-4 1ZM14 7l3 3', cursor: 'm6 3 12 9-5.5 1L10 19 6 3Z', magnet: 'M5 4h4v8a3 3 0 0 0 6 0V4h4v8a7 7 0 0 1-14 0V4ZM5 8h4M15 8h4',
  sliders: 'M6 4v9M6 17v3M12 4v3M12 11v9M18 4v10M18 18v2M4 15h4M10 9h4M16 16h4',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1', search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 21 21',
  down: 'm6 9 6 6 6-6', up: 'm6 15 6-6 6 6', left: 'm15 6-6 6 6 6', right: 'm9 6 6 6-6 6', close: 'M6 6l12 12M18 6 6 18', check: 'm5 12.5 4.5 4.5L19 7.5', warn: 'M12 4 2.5 20h19L12 4ZM12 10v5M12 17.5h.01',
  lyrics: 'M5 5h14M5 9h9M5 13h14M5 17h7M17 16v5M14.5 18.5h5', curve: 'M4 18c5 0 5-12 9-12 3 0 3 6 7 6M4 18h.01M13 6h.01M20 12h.01', faders: 'M6 4v16M12 4v16M18 4v16M4 14h4M10 8h4M16 12h4', grid: 'M4 5h4v4H4zM10 5h4v4h-4zM16 5h4v4h-4zM4 13h4v4H4zM10 13h4v4h-4zM16 13h4v4h-4z',
  route: 'M6 16a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM18 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM15.5 5.5H9a3.5 3.5 0 0 0 0 7h6a3.5 3.5 0 0 1 0 7H8.5', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16ZM12 8v4.5l3 2', keyboard: 'M3 7h18v11H3zM7 11h.01M11 11h.01M15 11h.01M7 15h10M18 11h.01',
  note: 'M5 4h14v11l-5 5H5V4ZM14 20v-5h5M8 8h8M8 12h5', dots: 'M5 12h.01M12 12h.01M19 12h.01', dice: 'M5 5h14v14H5zM9 9h.01M15 15h.01M15 9h.01M9 15h.01', spark: 'M12 3c.7 5 3.3 7.5 8.5 9-5.2 1.5-7.8 4-8.5 9-.7-5-3.3-7.5-8.5-9C8.7 10.5 11.3 8 12 3Z', panel: 'M4 5h16v14H4zM10 5v14', image: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5',
};

/** Illustrated icons (art/icons/*.webp). The line set above is the fallback and the choice for a quieter look. */
export const ART_ICONS = ['kick', 'snare', 'clap', 'snap', 'rim', 'hat', 'openhat', 'ride', 'crash', 'tom', 'conga', 'perc', 'tambourine', 'cowbell', 'drummachine', 'sub', 'bass', 'guitar', 'acoustic', 'ukulele', 'keys', 'piano', 'organ', 'accordion', 'synth', 'arp', 'lead', 'pad', 'strings', 'choir', 'bells', 'marimba', 'kalimba', 'steelpan', 'flute', 'trumpet', 'voice', 'mic', 'megaphone', 'wave', 'cassette', 'vinyl', 'star', 'moon', 'sun', 'bolt', 'flame', 'ghost'];
const ART = new Set(ART_ICONS);
/** Closest drawing for a name that only exists in the other set. */
const LINE_OF = { snap: 'clap', conga: 'tom', tambourine: 'perc', drummachine: 'grid', sub: 'kick', ukulele: 'acoustic', piano: 'keys', organ: 'keys', accordion: 'keys', synth: 'keys', choir: 'voice', marimba: 'bells', kalimba: 'bells', steelpan: 'bells', flute: 'whistle', trumpet: 'whistle', megaphone: 'mic', cassette: 'wave', vinyl: 'wave' };
const ART_OF = { whistle: 'flute', robot: 'voice', curve: null, heart: null };
let rich = true;
export const setRichIcons = (on) => { rich = on; };

/** Picture of an instrument: illustrated, or the line drawing when requested or there is no art. */
export function trackArt(name, size = 24) {
  const art = ART.has(name) ? name : ART_OF[name];
  if (!rich || !art) return icon(name, Math.round(size * 0.78));
  const img = document.createElement('img');
  img.className = 'art';
  img.src = asset(`art/icons/${art}.webp`);
  img.width = img.height = size;
  img.alt = '';
  img.draggable = false;
  img.addEventListener('error', () => img.replaceWith(icon(name, Math.round(size * 0.78))), { once: true });
  return img;
}

/** Icons offered for a track, instruments first. */
export const TRACK_ICONS = ['kick', 'snare', 'clap', 'rim', 'hat', 'openhat', 'ride', 'crash', 'tom', 'perc', 'cowbell', 'bass', 'guitar', 'acoustic', 'keys', 'arp', 'lead', 'pad', 'strings', 'bells', 'voice', 'mic', 'wave', 'whistle', 'star', 'moon', 'sun', 'bolt', 'flame', 'heart', 'ghost', 'robot'];

const NS = 'http://www.w3.org/2000/svg';
export function icon(name, size = 18) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('icon');
  if (['play', 'stop', 'record'].includes(name)) svg.classList.add('solid');
  if (name === 'dots') svg.classList.add('dots');
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', D[name] ?? D[LINE_OF[name]] ?? D.wave);
  svg.append(path);
  return svg;
}
export const hasIcon = (name) => name in D || ART.has(name);
export const iconChoices = () => (rich ? [...ART_ICONS, 'heart', 'robot'] : TRACK_ICONS);
