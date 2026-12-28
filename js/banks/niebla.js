// Niebla: clouds of partials for everything that has no edges.
import { bank, route } from './kit.js';

const [sounds, add] = bank('niebla');
export default sounds;
const FOG = { envAmount: 0, decay: 0.5, sustain: 1 };

add('niNave', 'pad', 'Nave vacía', 'cine · ambient · suave · largo', 'Un coro que ya se fue: queda la piedra.',
  { ...FOG, cloud: 'coro', blur: 0.45, color: 0.35, cutoff: 3600, attack: 0.7, release: 2.6 },
  { drift: 0.5, lfo2Rate: 0.11, mods: [route('lfo2>cutoff', 0.2), route('nota>pan', 0.2)], fx: { room: 0.6, roomType: 'catedral', roomSize: 7, roomTone: 0.4 } });
add('niMuroNegro', 'pad', 'Pared de lluvia', 'blackgaze · ancho · largo · sucio', 'Cuerdas saturadas y borrosas a la vez. El suelo de un tremolo.',
  { ...FOG, cloud: 'cuerdas', blur: 0.55, color: 0.7, cutoff: 6500, drive: 0.4, attack: 0.3, release: 1.8, noise: 0.05 },
  { drift: 0.5, lfo2Wave: 'random', lfo2Rate: 0.5, mods: [route('lfo2>cutoff', 0.2), route('lfo2>pan', 0.25)], fx: { warm: 0.55, wide: 0.4, room: 0.45, roomType: 'catedral', roomSize: 5 } });
add('niCuartetoSordo', 'pad', 'Arcos con sordina', 'cine · pop · cálido · expresivo', 'Cuerda íntima que se abre con la fuerza y con la rueda.',
  { ...FOG, cloud: 'cuerdas', blur: 0.12, color: 0.35, cutoff: 1800, attack: 0.16, release: 0.7, velSens: 0.8 },
  { velTone: 1, drift: 0.4, lfo2Rate: 5.2, lfo2Fade: 0.9, mods: [route('rueda>cutoff', 0.6), route('lfo2>pitch', 0.05)], fx: { warm: 0.2, room: 0.32, roomType: 'sala', roomSize: 2.4 } });
add('niPulso', 'keys', 'Faros en la niebla', 'synthwave · darksynth · con movimiento · ancho', 'El colchón respira a negras, como si el bombo lo empujara.',
  { ...FOG, cloud: 'coro', blur: 0.3, color: 0.6, cutoff: 5200, attack: 0.02, release: 0.5 },
  { lfo2Sync: '1/4', lfo2Wave: 'sawtooth', mods: [route('lfo2>level', -0.75), route('rueda>cutoff', -0.5)], fx: { warm: 0.3, wide: 0.5, room: 0.35, roomType: 'placa', roomSize: 2.5 } });
add('niEstaticaAzul', 'pad', 'Estática azul', 'ambient · lo-fi · suave · con movimiento', 'Aire y polvo de radio entre dos emisoras.',
  { ...FOG, cloud: 'aire', blur: 0.85, color: 0.45, cutoff: 2600, resonance: 1.6, attack: 0.9, release: 2.2, noise: 0.08 },
  { filter: 'fase', drift: 0.7, lfo2Wave: 'random', lfo2Rate: 0.35, mods: [route('lfo2>cutoff', 0.5), route('lfo2>pitch', 0.06)], fx: { warm: 0.5, warmTone: 0.35, room: 0.4, roomType: 'placa', roomSize: 3.5 } });
add('niCristalLento', 'bells', 'Escarcha', 'ambient · cine · brillante · largo', 'Ataque de cristal y cola de nube.',
  { ...FOG, cloud: 'cristal', blur: 0.08, color: 0.75, cutoff: 12000, attack: 0.006, decay: 1.4, sustain: 0.12, release: 2.4 },
  { velTone: 0.7, mods: [route('azar>pan', 0.4)], fx: { echo: 0.32, echoTime: '1/4.', echoBack: 0.5, room: 0.5, roomType: 'catedral', roomSize: 5, roomTone: 0.75 } });
add('niAmenaza', 'pad', 'Algo ahí abajo', 'darksynth · cine · oscuro · largo', 'Grave que se mueve sin que sepas qué es.',
  { ...FOG, cloud: 'abismo', blur: 0.7, color: 0.15, cutoff: 700, resonance: 3, drive: 0.3, attack: 1.4, release: 2.8, sub: 0.35 },
  { filter: 'escalera', push: 0.3, lfo2Wave: 'random', lfo2Rate: 0.2, mods: [route('lfo2>cutoff', 0.45), route('lfo2>level', 0.25)], fx: { warm: 0.45, warmType: 'valvula', room: 0.5, roomType: 'abismo', roomSize: 6, roomTone: 0.2 } });
add('niGolpeCoro', 'hits', 'Grito de coro', 'metalcore · cine · agresivo · corto', 'Un acorde de voces cortado en seco, para acentos.',
  { ...FOG, cloud: 'coro', blur: 0.1, color: 0.95, cutoff: 9000, drive: 0.3, attack: 0.004, decay: 0.35, sustain: 0.15, release: 0.35 },
  { velTone: 0.6, envA: 0.002, envD: 0.15, mods: [route('env>pitch', 0.1)], fx: { warm: 0.5, warmType: 'valvula', room: 0.4, roomType: 'catedral', roomSize: 2.8 } });
add('niCuerdaCorta', 'pluck', 'Arcos cortos', 'pop · trap · corto · limpio', 'Cuerdas en golpe seco para un estribillo o un ritmo de trap.',
  { ...FOG, cloud: 'cuerdas', blur: 0.05, color: 0.55, cutoff: 6000, envAmount: 0.2, filterDecay: 0.15, attack: 0.008, decay: 0.22, sustain: 0, release: 0.22 },
  { velTone: 1, fx: { warm: 0.2, room: 0.3, roomType: 'sala', roomSize: 1.8, roomTone: 0.6 } });
add('niBocaAbierta', 'lead', 'Canto sin letra', 'cine · blackgaze · expresivo · suave', 'Una sola voz de nube con vibrato en la rueda.',
  { ...FOG, cloud: 'coro', blur: 0.18, color: 0.55, cutoff: 4200, attack: 0.09, release: 0.6 },
  { solo: true, glide: 0.11, lfo2Rate: 5.3, lfo2Fade: 0.5, mods: [route('lfo2>pitch', 0.16, 'rueda'), route('presion>cutoff', 0.5)], fx: { warm: 0.15, echo: 0.22, echoTime: '1/4', room: 0.5, roomType: 'catedral', roomSize: 4.5 } });
add('niAlReves', 'pad', 'Al revés', 'trap · ambient · con movimiento · oscuro', 'La sala suena antes que el acorde: todo parece venir hacia ti.',
  { ...FOG, cloud: 'cristal', blur: 0.4, color: 0.35, cutoff: 3000, attack: 0.5, release: 0.8 },
  { drift: 0.6, lfo2Rate: 0.3, mods: [route('lfo2>pan', 0.4)], fx: { warm: 0.3, room: 0.7, roomType: 'inversa', roomSize: 3, roomTone: 0.45 } });
add('niOrganoLuz', 'keys', 'Órgano de luz', 'house · pop · brillante · limpio', 'Nubes afinadas que se tocan como un órgano, con giro lento.',
  { ...FOG, cloud: 'aire', blur: 0.12, color: 0.8, cutoff: 9500, attack: 0.012, release: 0.25 },
  { lfo2Rate: 0.7, mods: [route('lfo2>pan', 0.3), route('lfo2>cutoff', 0.15)], fx: { wide: 0.6, wideRate: 1.2, room: 0.22, roomType: 'placa', roomSize: 1.6, roomTone: 0.7 } });
