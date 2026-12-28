// Prisma: two-operator frequency modulation, from glass keys to metal.
import { bank, route } from './kit.js';

const [sounds, add] = bank('prisma');
export default sounds;
const OPEN = { envAmount: 0, detune: 4, width: 0.4 };

add('prTerciopelo', 'keys', 'Terciopelo eléctrico', 'pop · lo-fi · cálido · expresivo', 'Piano eléctrico redondo: suave si acaricias, con dientes si aprietas.',
  { ...OPEN, ratio: 1, index: 0.12, indexDecay: 0.7, indexHold: 0.2, ratio2: 14, mix2: 0.12, cutoff: 5200, attack: 0.002, decay: 1.7, sustain: 0.1, release: 0.3, lfoRate: 4.2 },
  { drift: 0.3, velTone: 0.9, mods: [route('fuerza>shape', 0.45), route('lfo1>pan', 0.35, 'rueda')], fx: { warm: 0.25, wide: 0.3, room: 0.14, roomType: 'sala', roomSize: 1.2 } });
add('prHielo', 'keys', 'Teclas de hielo', 'synthwave · brillante · limpio', 'Teclado digital de balada con coro ancho y placa.',
  { ...OPEN, ratio: 1, index: 0.2, indexDecay: 1.1, indexHold: 0.3, ratio2: 7, mix2: 0.35, cutoff: 11000, attack: 0.002, decay: 1.9, sustain: 0.2, release: 0.5, detune: 7, width: 0.7 },
  { velTone: 0.6, mods: [route('fuerza>shape', 0.3)], fx: { wide: 0.6, room: 0.3, roomType: 'placa', roomSize: 2.6, roomTone: 0.7 } });
add('prMotor', 'bass', 'Motor de cristal', 'synthwave · house · corto · brillante', 'Bajo sincopado de los ochenta, con chasquido metálico en cada nota.',
  { ...OPEN, ratio: 1, index: 0.42, indexDecay: 0.11, indexHold: 0.18, ratio2: 3, mix2: 0.3, cutoff: 6500, attack: 0.002, decay: 0.26, sustain: 0.4, release: 0.05, detune: 0, width: 0, sub: 0.3 },
  { solo: true, velTone: 0.8, mods: [route('fuerza>shape', 0.4)], fx: { warm: 0.3 } });
add('prColmillo', 'bass', 'Colmillo', 'darksynth · metalcore · agresivo · con movimiento', 'Gruñido FM que se abre y se cierra al compás. La rueda lo acelera hacia el ruido.',
  { ...OPEN, ratio: 1, index: 0.6, indexDecay: 0.5, indexHold: 0.7, ratio2: 2, mix2: 0.4, cutoff: 3800, resonance: 2, drive: 0.4, attack: 0.003, decay: 0.4, sustain: 0.85, release: 0.07, detune: 0, width: 0.1, sub: 0.35 },
  { filter: 'escalera', push: 0.4, solo: true, lfo2Sync: '1/8', lfo2Wave: 'sine', mods: [route('lfo2>shape', 0.55), route('rueda>shape', 0.4), route('lfo2>cutoff', 0.25)], fx: { warm: 0.45, warmType: 'valvula' } });
add('prGota2', 'pluck', 'Lluvia en el toldo', 'lo-fi · ambient · corto · suave', 'Gotas afinadas, cada una en un sitio distinto del estéreo.',
  { ...OPEN, ratio: 3, index: 0.14, indexDecay: 0.06, indexHold: 0, ratio2: 5, mix2: 0.1, cutoff: 4200, attack: 0.002, decay: 0.24, sustain: 0, release: 0.35, width: 0.6, noise: 0.02 },
  { drift: 0.6, mods: [route('azar>pan', 0.7), route('azar>shape', 0.4)], fx: { warm: 0.3, echo: 0.35, echoTime: '1/8.', echoBack: 0.5, echoTone: 0.3, room: 0.3, roomSize: 2 } });
add('prSantuario', 'bells', 'Santuario', 'cine · ambient · largo · brillante', 'Campana inarmónica en una nave grande. Una nota por compás basta.',
  { ...OPEN, ratio: 2.76, index: 0.3, indexDecay: 2.2, indexHold: 0.05, ratio2: 5.4, mix2: 0.35, cutoff: 12000, attack: 0.002, decay: 2, sustain: 0, release: 2.4, detune: 9, width: 0.7 },
  { velTone: 0.7, uni: 2, uniWide: 0.6, fx: { room: 0.55, roomType: 'catedral', roomSize: 6.5, roomTone: 0.6 } });
add('prCajaMusica', 'bells', 'Cajita de cuerda', 'pop · lo-fi · suave · corto', 'Lengüetas pequeñas con un poco de cuerda gastada.',
  { ...OPEN, ratio: 4, index: 0.1, indexDecay: 0.3, indexHold: 0, ratio2: 11, mix2: 0.12, cutoff: 8500, attack: 0.002, decay: 0.8, sustain: 0, release: 0.7, detune: 5, width: 0.3 },
  { drift: 0.8, lfo2Wave: 'random', lfo2Rate: 0.8, mods: [route('lfo2>pitch', 0.05)], fx: { warm: 0.35, warmTone: 0.4, room: 0.22, roomType: 'sala', roomSize: 1.4 } });
add('prSirena', 'lead', 'Sirena de cromo', 'synthwave · pop · brillante · expresivo', 'Lead metálico cantable: la presión lo endurece, la rueda le da vibrato.',
  { ...OPEN, ratio: 1, index: 0.26, indexDecay: 0.2, indexHold: 0.75, ratio2: 2, mix2: 0.15, cutoff: 6500, attack: 0.012, decay: 0.3, sustain: 0.85, release: 0.2, detune: 8, width: 0.4 },
  { solo: true, glide: 0.06, lfo2Rate: 5.4, lfo2Fade: 0.4, mods: [route('lfo2>pitch', 0.2, 'rueda'), route('presion>shape', 0.6)], fx: { warm: 0.25, echo: 0.28, echoTime: '1/8.', room: 0.2, roomType: 'placa' } });
add('prFlautaRota', 'lead', 'Flauta de vidrio', 'trap · cine · suave · oscuro', 'Silbido hueco con aire, para melodías solitarias sobre un 808.',
  { ...OPEN, ratio: 2, index: 0.04, indexDecay: 0.15, indexHold: 0.4, ratio2: 3, mix2: 0.05, noise: 0.08, cutoff: 3000, attack: 0.05, decay: 0.3, sustain: 0.9, release: 0.25, detune: 0, width: 0.1 },
  { solo: true, glide: 0.09, drift: 0.5, lfo2Rate: 5, lfo2Fade: 0.7, mods: [route('lfo2>pitch', 0.13), route('lfo2>level', 0.15)], fx: { warm: 0.2, echo: 0.3, echoTime: '1/4', echoTone: 0.3, room: 0.35, roomType: 'placa', roomSize: 3 } });
add('prMareaFM', 'pad', 'Marea de vidrio', 'ambient · blackgaze · ancho · con movimiento', 'La modulación sube y baja como una ola y cambia el color del acorde entero.',
  { ...OPEN, ratio: 1, index: 0.16, indexDecay: 3, indexHold: 0.8, ratio2: 5, mix2: 0.15, cutoff: 5200, attack: 0.8, decay: 1, sustain: 0.95, release: 2.4, detune: 14, width: 1 },
  { drift: 0.5, uni: 2, uniWide: 0.8, lfo2Rate: 0.09, mods: [route('lfo2>shape', 0.5), route('nota>pan', 0.25)], fx: { wide: 0.4, room: 0.5, roomType: 'abismo', roomSize: 6 } });
add('prMetralla', 'pluck', 'Metralla', 'darksynth · house · corto · sucio', 'Golpe metálico seco para secuencias a semicorcheas.',
  { ...OPEN, ratio: 1.5, index: 0.65, indexDecay: 0.07, indexHold: 0.05, ratio2: 7, mix2: 0.45, cutoff: 5200, resonance: 2.5, drive: 0.35, attack: 0.002, decay: 0.13, sustain: 0, release: 0.08, width: 0.5 },
  { filter: 'escalera', push: 0.3, velTone: 0.9, mods: [route('azar>shape', 0.35), route('azar>pan', 0.4)], fx: { warm: 0.4, warmType: 'duro', room: 0.12, roomSize: 0.6 } });
add('prSaxo', 'brass', 'Metal de callejón', 'cine · lo-fi · cálido · expresivo', 'Viento de caña imaginario: el aire entra antes que la nota.',
  { ...OPEN, ratio: 1, index: 0.3, indexDecay: 0.35, indexHold: 0.6, ratio2: 3, mix2: 0.1, noise: 0.05, cutoff: 3400, resonance: 1.2, attack: 0.045, decay: 0.4, sustain: 0.8, release: 0.14, detune: 3, width: 0.15 },
  { filter: 'escalera', solo: true, glide: 0.05, velTone: 0.8, lfo2Rate: 5.1, lfo2Fade: 0.8, mods: [route('lfo2>pitch', 0.16), route('presion>shape', 0.4)], fx: { warm: 0.35, room: 0.28, roomType: 'placa', roomSize: 1.8 } });
