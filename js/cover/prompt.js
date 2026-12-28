// What the local image model is asked for: the scene of the song, in plain English, with no words in it, no real people and nobody's style.
import { THEMES } from './themes.js';
import { topicsOf } from './mix.js';

const PLACE = {
  noche: 'a quiet street under a deep night sky', luna: 'a huge moon low over still water', estrellas: 'a sky crowded with stars above a dark plain', sol: 'a blazing sun over an empty horizon', amanecer: 'first light behind distant hills', atardecer: 'a long orange dusk over the coast', lluvia: 'rain on a window, city lights melting behind it', tormenta: 'a storm front with lightning over open fields', niebla: 'a pine forest dissolving in fog', frio: 'a frozen lake with cracked ice', verano: 'an empty beach at noon with one parasol', mar: 'a single great wave about to break', rio: 'a calm lake with something glowing beneath the surface', fuego: 'a lone bonfire on black sand', montana: 'a sharp mountain above the clouds', desierto: 'endless dunes with one line of footprints', bosque: 'an ancient tree with exposed roots', flor: 'one enormous flower growing indoors', ciudad: 'wet neon streets between tall buildings', casa: 'a small lit house alone in a field', puerta: 'a door standing by itself in the open', camino: 'an empty road running to the horizon', tren: 'a train crossing shallow water', adios: 'an empty platform and one suitcase', amor: 'two chairs close together facing the sea', beso: 'two red petals touching', desamor: 'a cracked mirror on a table', soledad: 'one chair in a vast empty room', memoria: 'a room full of old photographs turned to face the wall', tiempo: 'a clock half buried in sand', infancia: 'a paper boat in a puddle that reflects the sky', sueno: 'a bed floating above the clouds', mirada: 'an eye-shaped lake seen from above', espejo: 'a mirror in a forest that reflects another season', mente: 'a labyrinth seen from above at dusk', muerte: 'a candle just blown out, smoke rising', rabia: 'a volcano under a red sky', libertad: 'an open cage and a sky full of birds', encierro: 'light through a barred window on a bare wall', secreto: 'a key on dark velvet', mensaje: 'a bottle on the shore with a rolled sheet inside', fiesta: 'an empty dance floor full of coloured light', musica: 'an old instrument with light coming out of it', maquina: 'an abandoned control room, one lamp still on', espacio: 'a small astronaut-like suit left on a red planet', poder: 'an empty throne in the desert', azar: 'dice rolling on black glass', fe: 'a shaft of light in an empty stone chapel', subida: 'a staircase that climbs into the sky', animal: 'a wolf-shaped cloud over a plain', historia: 'ruined columns half covered by the sea',
};
const LOOK = {
  metal: 'dark oil painting, heavy texture, low light', rock: 'grainy analogue photograph, hard contrast', synthwave: 'retro-futuristic airbrush illustration, glowing edges', pop: 'clean studio photograph, bold flat colours', hiphop: 'cinematic photograph, wide lens, strong shadows', latin: 'warm printed poster texture, saturated colours', reggae: 'sun-bleached photograph, warm haze', house: 'minimal still life, soft coloured light', techno: 'stark monochrome architectural photograph', dnb: 'fast motion-blurred photograph, cold light', soul: 'soft film photograph, amber light', mundo: 'gouache painting on rough paper', ambient: 'very soft long-exposure photograph, pale haze', orquesta: 'classical landscape painting, dramatic light',
};
const HOUR = { noche: 'at night', dia: 'in daylight', alba: 'at dawn', tarde: 'at dusk', '': '' };
const near = ([r, g, b]) => {
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (hi - lo < 28) return hi < 70 ? 'black' : hi > 190 ? 'off-white' : 'grey';
  const h = (hi === r ? ((g - b) / (hi - lo) + 6) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4) * 60;
  const name = [[18, 'red'], [45, 'orange'], [68, 'yellow'], [160, 'green'], [200, 'teal'], [255, 'blue'], [290, 'violet'], [335, 'magenta'], [361, 'red']].find(([a]) => h < a)[1];
  return `${hi < 90 ? 'deep ' : hi > 215 && lo > 120 ? 'pale ' : ''}${name}`;
};

/** The order for the image model. `colors` are the five inks of the cover. */
export function imagePrompt(traits, colors = []) {
  const [id] = topicsOf(traits)[0];
  const theme = THEMES[id];
  const inks = [...new Set(colors.map((c) => near([1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)))))].slice(0, 4);
  return [
    `Square picture for a music release: ${PLACE[id]}${theme.hour && !/night|dawn|dusk|noon|light/.test(PLACE[id]) ? ` ${HOUR[theme.hour]}` : ''}.`,
    `${LOOK[traits.family] ?? LOOK.pop}, ${traits.bpm < 90 ? 'still and spacious' : traits.bpm > 135 ? 'tense, full of movement' : 'balanced composition'}, ${traits.minor ? 'melancholic' : 'hopeful'} mood.`,
    inks.length ? `Colours: ${inks.join(', ')}.` : '',
    'One clear subject, calm area in the lower third. No text, no letters, no logos, no watermark, no people, no faces.',
  ].filter(Boolean).join(' ');
}
export const PLACES_OF_THEMES = PLACE;
