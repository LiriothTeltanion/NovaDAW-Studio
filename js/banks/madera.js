// Madera: struck bars, tines, glass and bells.
import { bank, route } from './kit.js';

const [sounds, add] = bank('madera');
export default sounds;
const HIT = { envAmount: 0, attack: 0.003, decay: 1, sustain: 1 };

add('maSelva', 'pluck', 'Marimba de selva', 'pop · house · cálido · corto', 'Barras graves de palo rosa, cada golpe en un punto distinto de la madera.',
  { ...HIT, material: 'marimba', hardness: 0.35, ring: 1, cutoff: 7000, release: 0.45, width: 0.6 },
  { drift: 0.4, velTone: 0.9, mods: [route('azar>pan', 0.35)], fx: { warm: 0.15, room: 0.2, roomType: 'sala', roomSize: 1.3 } });
add('maSecuencia', 'pluck', 'Maquinaria de madera', 'cine · house · corto · con movimiento', 'Semicorcheas minimalistas: el eco completa el dibujo.',
  { ...HIT, material: 'marimba', hardness: 0.7, ring: 0.45, cutoff: 9000, release: 0.2, width: 0.4 },
  { velTone: 0.8, mods: [route('azar>cutoff', 0.2)], fx: { echo: 0.42, echoTime: '1/8.', echoBack: 0.45, echoTone: 0.5, room: 0.16, roomType: 'placa' } });
add('maPulgares', 'pluck', 'Pulgares', 'lo-fi · ambient · suave · cálido', 'Kalimba con zumbido de cinta y una habitación pequeña.',
  { ...HIT, material: 'kalimba', hardness: 0.3, ring: 1.3, cutoff: 4200, release: 0.7, width: 0.35, noise: 0.015 },
  { drift: 0.8, velTone: 0.7, lfo2Wave: 'random', lfo2Rate: 0.7, mods: [route('lfo2>pitch', 0.05), route('azar>pan', 0.3)], fx: { warm: 0.45, warmTone: 0.4, room: 0.24, roomType: 'sala', roomSize: 1.6, roomTone: 0.4 } });
add('maCaribe', 'pluck', 'Muelle del Caribe', 'reggaetón · pop · brillante · corto', 'Pailas afinadas con el sol de frente. Para el gancho del verano.',
  { ...HIT, material: 'pailas', hardness: 0.55, ring: 0.8, cutoff: 10000, release: 0.3, width: 0.5 },
  { velTone: 0.8, uni: 2, uniWide: 0.5, fx: { warm: 0.2, room: 0.22, roomType: 'placa', roomSize: 1.6, roomTone: 0.6 } });
add('maBarLento', 'bells', 'Vibráfono de bar', 'lo-fi · cálido · suave · largo', 'Giro lento y mazas de lana, a las tres de la mañana.',
  { ...HIT, material: 'vibrafono', hardness: 0.15, ring: 1.2, tremRate: 3.1, cutoff: 5200, release: 1, width: 0.5 },
  { drift: 0.4, velTone: 0.9, fx: { warm: 0.35, warmTone: 0.4, room: 0.3, roomType: 'sala', roomSize: 2.2 } });
add('maEspectro', 'pad', 'Arco sobre metal', 'cine · ambient · largo · oscuro', 'Barras frotadas en vez de golpeadas: entran sin ataque y se quedan.',
  { ...HIT, material: 'vibrafono', hardness: 0.1, ring: 3, tremRate: 0, cutoff: 3200, attack: 0.9, release: 2.5, width: 0.9 },
  { drift: 0.6, uni: 3, uniWide: 0.8, lfo2Rate: 0.12, mods: [route('lfo2>cutoff', 0.25), route('lfo2>pan', 0.25)], fx: { wide: 0.3, room: 0.6, roomType: 'abismo', roomSize: 6.5, roomTone: 0.4 } });
add('maCopaAlta', 'bells', 'Brindis', 'pop · cine · brillante · limpio', 'Una copa golpeada con la uña, y su reflejo.',
  { ...HIT, material: 'vidrio', hardness: 0.75, ring: 0.9, cutoff: 14000, release: 1, width: 0.6 },
  { velTone: 0.7, mods: [route('azar>pan', 0.4)], fx: { echo: 0.2, echoTime: '1/8', echoTone: 0.7, room: 0.35, roomType: 'placa', roomSize: 2.8, roomTone: 0.75 } });
add('maTorre', 'bells', 'Torre del reloj', 'metalcore · cine · oscuro · largo', 'Campana grande para abrir un tema oscuro. Tócala grave.',
  { ...HIT, material: 'campana', hardness: 0.8, ring: 2.2, cutoff: 6000, release: 3, width: 0.5, octave: -1 },
  { velTone: 0.6, fx: { warm: 0.4, warmType: 'valvula', room: 0.55, roomType: 'catedral', roomSize: 7, roomTone: 0.35 } });
add('maFiesta', 'pluck', 'Patio en fiesta', 'reggaetón · cálido · corto · sucio', 'Balafón con calabazas que zumban, apretado y cercano.',
  { ...HIT, material: 'balafon', hardness: 0.8, ring: 0.6, cutoff: 6500, drive: 0.25, release: 0.18, width: 0.4 },
  { velTone: 0.9, drift: 0.5, fx: { warm: 0.45, warmType: 'valvula', room: 0.12, roomType: 'sala', roomSize: 0.7 } });
add('maHielo', 'bells', 'Carámbanos', 'blackgaze · ambient · brillante · largo', 'Vidrio muy agudo que cae hacia atrás, para el final de un tema.',
  { ...HIT, material: 'vidrio', hardness: 0.4, ring: 2.4, cutoff: 9000, release: 2.6, width: 0.9 },
  { uni: 2, uniWide: 0.9, mods: [route('azar>pan', 0.6)], fx: { echo: 0.3, echoTime: '1/4.', echoBack: 0.55, room: 0.6, roomType: 'inversa', roomSize: 3.5, roomTone: 0.7 } });
add('maJuguete', 'keys', 'Piano de juguete', 'pop · lo-fi · corto · limpio', 'Varillas pequeñas y desiguales: el encanto está en lo que desafina.',
  { ...HIT, material: 'kalimba', hardness: 0.95, ring: 0.5, cutoff: 12000, release: 0.25, width: 0.25 },
  { drift: 1, velTone: 0.6, mods: [route('azar>pitch', 0.04)], fx: { warm: 0.25, room: 0.16, roomType: 'sala', roomSize: 0.8 } });
add('maImpacto', 'hits', 'Yunque', 'metalcore · cine · agresivo · sucio', 'Metal contra metal, reventado. Dóblalo con la caja del breakdown.',
  { ...HIT, material: 'campana', hardness: 1, ring: 0.5, cutoff: 14000, drive: 0.7, release: 0.6, width: 0.5, noise: 0.12 },
  { velTone: 0.4, envA: 0.002, envD: 0.12, mods: [route('env>pitch', 0.25)], fx: { warm: 0.7, warmType: 'duro', warmTone: 0.65, room: 0.35, roomType: 'placa', roomSize: 2 } });
