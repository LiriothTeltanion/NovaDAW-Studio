// Garganta: a singer made of air and shape. They sound best with lyrics written in the notes.
import { bank, route } from './kit.js';

const [sounds, add] = bank('vocal');
export default sounds;
const MOUTH = { cutoff: 14000, velSens: 0.5 };

add('gaAlba', 'voz', 'Alba', 'pop · limpio · expresivo', 'Voz principal clara, con aire y vibrato que llega tarde.',
  { ...MOUTH, vowel: 'a', formant: 1.06, vibRate: 5.4, vibDepth: 0.22, vibDelay: 0.35, glide: 45, breath: 0.16, drift: 0.3, brightness: 0.62, attack: 0.03, release: 0.16 }, { velTone: 0.7, fx: { warm: 0.12, room: 0.24, roomType: 'placa', roomSize: 1.8 } });
add('gaSusurro', 'voz', 'Al oído', 'ambient · trap · suave', 'Casi todo aire: para estrofas íntimas.',
  { ...MOUTH, vowel: 'a', formant: 1, vibDepth: 0.04, vibDelay: 0.6, glide: 30, breath: 0.75, drift: 0.35, brightness: 0.4, attack: 0.05, release: 0.22 }, { velTone: 0.9, fx: { warm: 0.2, wide: 0.25, room: 0.18, roomType: 'sala', roomSize: 1 } });
add('gaCoroNave', 'voz', 'Coro de la nave', 'cine · blackgaze · ancho · largo', 'Ocho gargantas en piedra, sin letra.',
  { ...MOUTH, vowel: 'o', formant: 0.96, vibRate: 4.8, vibDepth: 0.16, vibDelay: 0.2, glide: 60, breath: 0.22, drift: 0.7, brightness: 0.42, attack: 0.22, release: 0.8 }, { uni: 3, uniWide: 1, fx: { wide: 0.3, room: 0.6, roomType: 'catedral', roomSize: 5.5 } });
add('gaMonje', 'voz', 'Monje de sal', 'cine · oscuro · largo', 'Grave y cerrada, casi una nota de tubo.',
  { ...MOUTH, vowel: 'u', formant: 0.8, vibDepth: 0.05, glide: 110, breath: 0.1, drift: 0.4, brightness: 0.28, attack: 0.12, release: 0.5 }, { uni: 2, uniWide: 0.6, solo: true, fx: { warm: 0.3, room: 0.5, roomType: 'catedral', roomSize: 6, roomTone: 0.3 } });
add('gaRobot', 'voz', 'Autómata', 'house · synthwave · limpio · corto', 'Afinación perfecta, sin aire ni vibrato: la máquina que canta.',
  { ...MOUTH, vowel: 'e', formant: 1, vibDepth: 0, glide: 0, breath: 0, drift: 0, brightness: 0.85, attack: 0.008, release: 0.05 }, { uni: 2, uniWide: 0.4, fx: { wide: 0.5, warm: 0.2, echo: 0.2, echoTime: '1/8' } });
add('gaPatinada', 'voz', 'Voz de azotea', 'trap · reggaetón · expresivo · limpio', 'Notas que resbalan con afinación marcada y doblaje a los lados.',
  { ...MOUTH, vowel: 'a', formant: 1.04, vibDepth: 0.05, vibDelay: 0.5, glide: 130, breath: 0.12, drift: 0.04, brightness: 0.7, attack: 0.015, release: 0.12 }, { solo: true, uni: 2, uniWide: 0.7, fx: { warm: 0.22, echo: 0.3, echoTime: '1/4', echoTone: 0.45, room: 0.26, roomType: 'placa', roomSize: 2 } });
add('gaGigante', 'voz', 'Gigante', 'darksynth · metalcore · oscuro · agresivo', 'Garganta enorme y rota. Dobla la voz principal una octava abajo.',
  { ...MOUTH, vowel: 'o', formant: 0.7, vibDepth: 0.03, glide: 70, breath: 0.32, drift: 0.6, brightness: 0.5, attack: 0.02, release: 0.2, octave: -1, drive: 0.4 }, { uni: 2, uniWide: 0.5, fx: { warm: 0.65, warmType: 'valvula', room: 0.24, roomType: 'abismo', roomSize: 2.4 } });
add('gaDuende', 'voz', 'Duende', 'pop · house · brillante · corto', 'Voz pequeña y aguda para adornos y respuestas.',
  { ...MOUTH, vowel: 'i', formant: 1.42, vibRate: 6.4, vibDepth: 0.12, vibDelay: 0.12, glide: 25, breath: 0.1, drift: 0.2, brightness: 0.75, attack: 0.012, release: 0.1 }, { fx: { wide: 0.3, echo: 0.26, echoTime: '1/8.', room: 0.16, roomType: 'placa' } });
add('gaEspectro', 'voz', 'Voz tras el muro', 'blackgaze · ambient · con movimiento · largo', 'Lejana, borrosa y ancha. La rueda la acerca.',
  { ...MOUTH, vowel: 'a', formant: 1.02, vibRate: 5, vibDepth: 0.2, glide: 90, breath: 0.4, drift: 0.7, brightness: 0.3, attack: 0.14, release: 0.7, cutoff: 2600 }, { uni: 3, uniWide: 1, mods: [route('rueda>cutoff', 0.8)], fx: { warm: 0.2, echo: 0.3, echoTime: '1/4.', echoBack: 0.5, room: 0.7, roomType: 'abismo', roomSize: 6 } });
add('gaRadio', 'voz', 'Locutora perdida', 'lo-fi · sucio · cálido', 'Una emisora de madrugada con la cinta gastada.',
  { ...MOUTH, vowel: 'e', formant: 1.03, vibDepth: 0.1, glide: 50, breath: 0.25, drift: 0.6, brightness: 0.55, attack: 0.03, release: 0.14, cutoff: 3600 }, { lfo2Wave: 'random', lfo2Rate: 0.9, mods: [route('lfo2>pitch', 0.08)], fx: { warm: 0.85, warmType: 'duro', warmTone: 0.7, room: 0.14, roomType: 'sala', roomSize: 0.7 } });
add('gaVocales', 'voz', 'Boca que cambia', 'house · trap · con movimiento', 'La garganta crece y encoge a corcheas: un canto convertido en ritmo.',
  { ...MOUTH, vowel: 'o', formant: 1, vibDepth: 0, glide: 20, breath: 0.06, drift: 0.1, brightness: 0.8, attack: 0.01, release: 0.08 }, { solo: true, lfo2Sync: '1/8', lfo2Wave: 'triangle', mods: [route('lfo2>shape', 0.75), route('lfo2>pan', 0.35)], fx: { warm: 0.3, echo: 0.22, echoTime: '1/8.', room: 0.14, roomType: 'placa' } });
add('gaSoprano', 'voz', 'Soprano de cristal', 'cine · brillante · expresivo · largo', 'Voz de ópera con vibrato ancho en un teatro vacío.',
  { ...MOUTH, vowel: 'a', formant: 1.16, vibRate: 5.9, vibDepth: 0.5, vibDelay: 0.18, glide: 75, breath: 0.05, drift: 0.25, brightness: 0.72, attack: 0.07, release: 0.35 }, { solo: true, mods: [route('presion>level', 0.3)], fx: { room: 0.48, roomType: 'catedral', roomSize: 3.8, roomTone: 0.6 } });
