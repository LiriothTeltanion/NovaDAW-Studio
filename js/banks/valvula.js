// Válvula: electric guitars through their amplifier.
import { bank, route } from './kit.js';

const [sounds, add] = bank('guitar');
export default sounds;
const fx = (amp, more) => ({ fx: { amp, ...more } });
const VIB = { lfo2Rate: 5.4, lfo2Fade: 0.35 };

add('vaMuralla', 'guitar', 'Muralla', 'metalcore · agresivo · ancho', 'Rítmica doblada a los lados, apretada. Toca quintas en el grave.',
  { cutoff: 5600, decay: 1.4, release: 0.05, velSens: 0.45, detune: 0, width: 0 }, { uni: 2, uniWide: 1, body: 0.45, velTone: 0.6, fx: { warm: 0.3, warmType: 'valvula', room: 0.08, roomType: 'sala', roomSize: 0.5 } }, fx(0.85));
add('vaPalma', 'guitar', 'Palma tapada', 'metalcore · darksynth · corto · agresivo', 'Golpe seco con la palma sobre el puente, para el galope.',
  { cutoff: 2600, decay: 0.16, release: 0.03, velSens: 0.6, detune: 0, width: 0 }, { uni: 2, uniWide: 0.9, body: 0.7, velTone: 0.8, fx: { warm: 0.35, warmType: 'valvula' } }, fx(0.9));
add('vaTormenta', 'guitar', 'Trémolo en la niebla', 'blackgaze · ancho · largo · expresivo', 'Púa rápida, sala enorme. Repite la nota a semicorcheas y sube la rueda.',
  { cutoff: 7200, decay: 1.6, release: 0.35, velSens: 0.35, detune: 7, width: 0.6 }, { uni: 3, uniWide: 1, drift: 0.5, velTone: 0.5, mods: [route('rueda>cutoff', 0.35)], fx: { warm: 0.2, wide: 0.35, echo: 0.28, echoTime: '1/8.', echoBack: 0.45, room: 0.6, roomType: 'catedral', roomSize: 5.5, roomTone: 0.6 } }, fx(0.62));
add('vaAmanecer', 'guitar', 'Limpia de amanecer', 'blackgaze · ambient · limpio · largo', 'Arpegio cristalino que se deshace en eco y cola invertida.',
  { cutoff: 9000, decay: 1.8, release: 0.7, velSens: 0.7, detune: 0, width: 0.3 }, { drift: 0.4, body: 0.3, velTone: 0.8, fx: { wide: 0.5, echo: 0.4, echoTime: '1/4.', echoBack: 0.5, echoTone: 0.5, room: 0.5, roomType: 'inversa', roomSize: 3.2 } }, fx(0.06));
add('vaBlusera', 'guitar', 'Medianoche en el bar', 'lo-fi · cálido · expresivo', 'Válvula al borde: suave es limpia, fuerte se rompe.',
  { cutoff: 4200, decay: 1.7, release: 0.16, velSens: 0.9, detune: 0, width: 0 }, { solo: true, glide: 0.035, body: 0.55, velTone: 1, ...VIB, mods: [route('lfo2>pitch', 0.22, 'rueda')], fx: { warm: 0.4, warmType: 'valvula', room: 0.25, roomType: 'sala', roomSize: 1.7 } }, fx(0.36));
add('vaHeroe', 'guitar', 'Solo de azotea', 'synthwave · metalcore · expresivo · largo', 'Solista cantarina con sostén, vibrato en la rueda y eco de cinta.',
  { cutoff: 6800, decay: 2, release: 0.18, velSens: 0.3, detune: 3, width: 0 }, { solo: true, glide: 0.05, body: 0.35, ...VIB, mods: [route('lfo2>pitch', 0.32, 'rueda'), route('lfo2>pitch', 0.07)], fx: { warm: 0.3, warmType: 'valvula', echo: 0.36, echoTime: '1/8.', echoBack: 0.4, room: 0.28, roomType: 'placa', roomSize: 2.4 } }, fx(0.72));
add('vaTelefono', 'guitar', 'Radio pirata', 'lo-fi · trap · sucio · corto', 'Guitarra pequeña metida en un altavoz roto. Buena para un gancho de trap.',
  { cutoff: 1900, decay: 0.7, release: 0.08, velSens: 0.6, detune: 0, width: 0 }, { drift: 0.9, body: 1, lfo2Wave: 'random', lfo2Rate: 0.9, mods: [route('lfo2>pitch', 0.1)], fx: { warm: 0.85, warmType: 'duro', warmTone: 0.75, room: 0.18, roomType: 'placa', roomSize: 1 } }, fx(0.42));
add('vaDedosNoche', 'guitar', 'Eléctrica con los dedos', 'lo-fi · pop · suave · cálido', 'Pastilla del mástil y yemas: acordes de madrugada.',
  { cutoff: 2300, decay: 1.4, release: 0.3, velSens: 0.8, detune: 0, width: 0.15 }, { drift: 0.3, body: 0.6, velTone: 0.9, fx: { warm: 0.35, warmTone: 0.35, wide: 0.25, room: 0.24, roomType: 'sala', roomSize: 1.5, roomTone: 0.4 } }, fx(0.03));
add('vaOctavas', 'guitar', 'Funk de tejado', 'house · pop · corto · limpio', 'Rasgueo seco y comprimido, a semicorcheas.',
  { cutoff: 7600, decay: 0.3, release: 0.05, velSens: 0.75, detune: 0, width: 0.2 }, { body: 0.2, velTone: 1, mods: [route('azar>pan', 0.2)], fx: { wide: 0.3, echo: 0.14, echoTime: '1/8', room: 0.12, roomType: 'placa', roomSize: 0.9 } }, fx(0.12));
add('vaAbismo', 'guitar', 'Siete cuerdas', 'metalcore · oscuro · agresivo', 'Afinada muy abajo, con el grave controlado. Para el breakdown.',
  { cutoff: 4300, decay: 1.8, release: 0.06, velSens: 0.35, detune: 0, width: 0, octave: -1, sub: 0.15 }, { uni: 2, uniWide: 1, body: 0.3, fx: { warm: 0.45, warmType: 'duro', warmTone: 0.45, room: 0.1, roomType: 'sala', roomSize: 0.6 } }, fx(1));
add('vaDesierto', 'guitar', 'Carretera del Néguev', 'cine · pop · cálido · largo', 'Trémolo de amplificador y muelle: una carretera recta a mediodía.',
  { cutoff: 4800, decay: 1.9, release: 0.6, velSens: 0.7, detune: 0, width: 0.2 }, { body: 0.4, velTone: 0.7, lfo2Rate: 5.6, mods: [route('lfo2>level', 0.55)], fx: { warm: 0.3, room: 0.45, roomType: 'placa', roomSize: 3.2, roomTone: 0.65 } }, fx(0.18));
add('vaAlReves', 'guitar', 'Cinta al revés', 'ambient · blackgaze · con movimiento · suave', 'Entra desde el silencio, como grabada del revés.',
  { cutoff: 5200, decay: 2, release: 0.9, velSens: 0.2, detune: 5, width: 0.7 }, { uni: 2, uniWide: 0.8, envA: 0.9, envD: 4, envS: 1, mods: [route('env>level', 0.95), route('env>cutoff', 0.3)], fx: { warm: 0.25, echo: 0.3, echoTime: '1/4', room: 0.65, roomType: 'inversa', roomSize: 3.5 } }, fx(0.5));
