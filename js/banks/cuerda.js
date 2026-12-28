// Cuerda: nylon, steel, harp and the strings of other places.
import { bank, route } from './kit.js';

const [sounds, add] = bank('pluck');
export default sounds;

add('cuPatio', 'guitar', 'Nylon del patio', 'reggaetón · pop · cálido · corto', 'La guitarra del gancho latino: cerca, seca y con dedos.',
  { cutoff: 2600, decay: 0.75, release: 0.18, velSens: 0.75, width: 0.25 }, { body: 0.75, velTone: 0.9, mods: [route('azar>cutoff', 0.12)], fx: { warm: 0.15, room: 0.14, roomType: 'sala', roomSize: 0.8 } });
add('cuBosque', 'guitar', 'Acero del bosque', 'blackgaze · cine · limpio · largo', 'Acústica abierta para la intro antes del muro.',
  { cutoff: 6200, decay: 1.5, release: 0.7, velSens: 0.65, width: 0.5 }, { body: 0.6, drift: 0.2, velTone: 0.7, uni: 2, uniWide: 0.6, fx: { room: 0.36, roomType: 'sala', roomSize: 2.6, roomTone: 0.6 } });
add('cuDoce', 'guitar', 'Doce cuerdas', 'pop · blackgaze · brillante · ancho', 'Cuerdas dobladas que brillan solas. Rasguea acordes abiertos.',
  { cutoff: 9500, decay: 1.4, release: 0.5, velSens: 0.55, width: 0.8 }, { uni: 3, uniWide: 1, drift: 0.7, body: 0.35, velTone: 0.6, fx: { wide: 0.45, room: 0.22, roomType: 'placa', roomSize: 1.8, roomTone: 0.7 } });
add('cuArpa', 'pluck', 'Arpa de agua', 'cine · ambient · suave · largo', 'Glisandos lentos en una sala de piedra.',
  { cutoff: 2100, decay: 2, release: 1.6, velSens: 0.7, width: 0.8 }, { body: 0, velTone: 0.8, mods: [route('nota>pan', 0.5)], fx: { wide: 0.45, room: 0.55, roomType: 'catedral', roomSize: 4.2, roomTone: 0.55 } });
add('cuKoto', 'pluck', 'Seda y puente', 'trap · cine · expresivo · limpio', 'Cuerda de seda que se dobla un instante al atacar. Va bien sobre un 808.',
  { cutoff: 7400, decay: 0.9, release: 0.35, velSens: 0.8, width: 0.3 }, { body: 0.4, velTone: 1, envA: 0.002, envD: 0.09, mods: [route('env>pitch', 0.12), route('presion>pitch', 0.35)], fx: { echo: 0.24, echoTime: '1/8.', echoTone: 0.5, room: 0.3, roomType: 'placa', roomSize: 2 } });
add('cuPizzicato', 'pluck', 'Pellizco de orquesta', 'cine · pop · corto · suave', 'Toda la sección tirando de la cuerda a la vez.',
  { cutoff: 1900, decay: 0.22, release: 0.16, velSens: 0.85, width: 0.7 }, { uni: 3, uniWide: 0.9, drift: 0.6, body: 0.85, velTone: 0.9, fx: { room: 0.34, roomType: 'sala', roomSize: 2.2 } });
add('cuLaud', 'pluck', 'Laúd del zoco', 'house · cine · cálido · expresivo', 'Cuerda grave y redonda. La rueda le da un vibrato ancho de mano izquierda.',
  { cutoff: 2100, decay: 0.8, release: 0.2, velSens: 0.8, width: 0.15 }, { solo: true, glide: 0.03, body: 1, velTone: 0.9, lfo2Rate: 5.8, mods: [route('lfo2>pitch', 0.3, 'rueda')], fx: { warm: 0.25, echo: 0.2, echoTime: '1/8', room: 0.2, roomType: 'sala', roomSize: 1.4 } });
add('cuCassette', 'guitar', 'Cassette de verano', 'lo-fi · cálido · con movimiento', 'Nylon grabada en una cinta que baila.',
  { cutoff: 1700, decay: 1, release: 0.3, velSens: 0.6, width: 0.3 }, { body: 0.7, drift: 1, lfo2Wave: 'random', lfo2Rate: 1.1, mods: [route('lfo2>pitch', 0.12)], fx: { warm: 0.7, warmTone: 0.3, wide: 0.25, room: 0.2, roomType: 'sala', roomSize: 1.2, roomTone: 0.25 } });
add('cuBajoAcustico', 'bass', 'Contrabajo de club', 'lo-fi · pop · cálido · corto', 'Cuerda gorda con madera. Camina bien a negras.',
  { cutoff: 1100, decay: 0.8, release: 0.12, velSens: 0.8, width: 0, sub: 0.25 }, { solo: true, body: 1, velTone: 0.9, glide: 0.02, fx: { warm: 0.3, room: 0.1, roomType: 'sala', roomSize: 0.9, roomTone: 0.3 } });
add('cuClave', 'keys', 'Clavecín de sombra', 'darksynth · cine · brillante · corto', 'Púas mecánicas, siempre a la misma fuerza. Barroco y siniestro.',
  { cutoff: 14000, decay: 0.45, release: 0.06, velSens: 0.05, width: 0.35 }, { uni: 3, uniWide: 0.5, body: 0, fx: { warm: 0.45, warmType: 'duro', warmTone: 0.85, room: 0.38, roomType: 'catedral', roomSize: 3.4, roomTone: 0.6 } });
add('cuEspejismo', 'pad', 'Espejismo', 'ambient · blackgaze · ancho · largo', 'Cuerdas que nacen sin púa y se quedan suspendidas.',
  { cutoff: 3400, decay: 2, release: 2.4, velSens: 0.3, width: 1 }, { uni: 3, uniWide: 1, drift: 0.6, envA: 0.7, envD: 5, envS: 1, mods: [route('env>level', 0.95)], fx: { wide: 0.4, echo: 0.3, echoTime: '1/4.', echoBack: 0.55, room: 0.65, roomType: 'abismo', roomSize: 6.5 } });
add('cuArpegioNeon', 'pluck', 'Cuerda eléctrica', 'synthwave · house · corto · brillante', 'Pellizco con cinta y eco: a medio camino entre cuerda y sinte.',
  { cutoff: 5400, decay: 0.34, release: 0.18, velSens: 0.6, width: 0.4 }, { velTone: 0.7, body: 0, mods: [route('azar>pan', 0.5)], fx: { warm: 0.55, warmType: 'valvula', wide: 0.3, echo: 0.42, echoTime: '1/8.', echoBack: 0.5, room: 0.18, roomType: 'placa' } });
