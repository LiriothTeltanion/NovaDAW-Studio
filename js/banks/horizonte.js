// Horizonte: four sounds of the house in orbit, with the effects and the hands of the second engine.
import { NOVA_PRESETS } from '../sounds.js';
import { circle, layerOf, move } from '../sounds-horizonte.js';
import { bank, route } from './kit.js';

const [sounds, add] = bank('horizonte');
export default sounds;
const OPEN = { cutoff: 14000, envAmount: 0, attack: 0.003, decay: 0.3, sustain: 1, release: 1.5, velSens: 0.25 };
const layer = (...args) => layerOf(NOVA_PRESETS, ...args);
const stack = (layers, moves = [], more = {}) => ({ ...OPEN, ...more, hz: { layers, moves } });

add('hxPrimerSol', 'pad', 'Primer sol', 'blackgaze · ambient · largo · ancho', 'Del gris al dorado: el órgano entra cuando ya no lo esperas.',
  stack([layer('nieblaCuerdas', { level: 0.8 }), layer('nieblaCristal', { level: 0.5, octave: 1, delay: 1 }), layer('neonCielo', { level: 0.5, cut: -0.8, delay: 1.6 })], [move('filter', 'sine', 0.06, 0.45)], circle(0.4, 0.05, { release: 3 })),
  { mods: [route('rueda>cutoff', -0.4)], fx: { wide: 0.3, room: 0.5, roomType: 'catedral', roomSize: 6 } });
add('hxMadrugada', 'keys', 'Autobús de madrugada', 'synthwave · lo-fi · cálido', 'Teclas eléctricas sobre un colchón que apenas se ve.',
  stack([layer('opSuitcase', { level: 0.9 }), layer('nieblaCoro', { level: 0.32, cut: -1 }), layer('neonCielo', { level: 0.22, octave: -1, cut: -1.5, delay: 0.3 })], [move('pan', 'sine', 0.2, 0.2)], { release: 0.9 }),
  { velTone: 0.6, fx: { warm: 0.35, echo: 0.2, echoTime: '1/8.', room: 0.24, roomType: 'placa' } });
add('hxBatalla', 'hits', 'Puertas de hierro', 'cine · metalcore · agresivo · oscuro', 'Tambor, metal y sub en un solo golpe.',
  stack([layer('opTambor', { level: 0.9, octave: -1 }), layer('opChatarra', { level: 0.5, octave: -1, delay: 0.02 }), layer('graveRoto', { level: 0.7, octave: -1 })], [], { drive: 0.35, decay: 1.4, sustain: 0.1, release: 1.4 }),
  { envA: 0.002, envD: 0.5, mods: [route('env>cutoff', 0.4)], fx: { warm: 0.6, warmType: 'duro', room: 0.42, roomType: 'abismo', roomSize: 4 } });
add('hxCampanario', 'bells', 'Campanario sumergido', 'cine · ambient · oscuro · largo', 'Una campana que se oye desde debajo del agua.',
  stack([layer('maderaCampana', { level: 0.8, octave: -1, cut: -1 }), layer('nieblaAbismo', { level: 0.4 }), layer('opTemplo', { level: 0.4, tune: 0.07, delay: 0.12 })], [move('pitch', 'sine', 0.3, 0.06), move('filter', 'sine', 0.15, 0.4)], { cutoff: 2600, release: 3 }),
  { filter: 'fase', drift: 0.4, lfo2Rate: 0.12, mods: [route('lfo2>cutoff', 0.4)], fx: { warm: 0.3, room: 0.62, roomType: 'abismo', roomSize: 7, roomTone: 0.3 } });
add('hxGigantes', 'brass', 'Gigantes de bronce', 'cine · darksynth · agresivo · largo', 'Metales apilados en octavas. Toca una sola nota grave.',
  stack([layer('neonMetal', { level: 0.75, octave: -1 }), layer('opTrompas', { level: 0.8 }), layer('graveLargo', { level: 0.5, octave: -1 })], [move('filter', 'sawtooth', 0.12, 0.3)], { drive: 0.3, attack: 0.06, release: 0.9 }),
  { push: 0.3, velTone: 0.9, envA: 0.5, envD: 3, envS: 0.8, mods: [route('env>cutoff', 0.35), route('presion>cutoff', 0.4)], fx: { warm: 0.45, warmType: 'valvula', room: 0.36, roomType: 'catedral', roomSize: 3.6 } });
add('hxHilandera', 'pluck', 'Hilandera', 'house · pop · corto · con movimiento', 'Madera, vidrio y cuerda digital en tres sitios del estéreo.',
  stack([layer('maderaKalimba', { level: 0.75, pan: -0.5 }), layer('opGotaCobre', { level: 0.55, octave: 1, pan: 0.5, delay: 0.04 }), layer('prismaCampana', { level: 0.4, delay: 0.08 })], [move('pan', 'steps', 2, 0.4, { sync: '1/8' })], { release: 0.6 }),
  { velTone: 0.7, mods: [route('azar>cutoff', 0.15)], fx: { echo: 0.36, echoTime: '1/8.', echoBack: 0.45, room: 0.22, roomType: 'placa' } });
add('hxVelo', 'pad', 'Velo rasgado', 'blackgaze · sucio · ancho · largo', 'El muro: cuerdas, sierra y aire por la misma válvula.',
  stack([layer('nieblaCuerdas', { level: 0.85 }), layer('neonCielo', { level: 0.6, tune: 0.08, pan: -0.3 }), layer('nieblaAire', { level: 0.5, octave: 1, pan: 0.3 })], [move('level', 'random', 0.7, 0.25)], { drive: 0.45, attack: 0.15, release: 2 }),
  { drift: 0.5, fx: { warm: 0.6, warmType: 'valvula', wide: 0.5, room: 0.45, roomType: 'catedral', roomSize: 5 } });
add('hxRadar', 'lead', 'Radar', 'synthwave · darksynth · expresivo · brillante', 'Solista con sombra: la segunda capa llega un instante después.',
  stack([layer('neonHimno', { level: 0.8 }), layer('opCristalino', { level: 0.35, octave: 1, delay: 0.09 }), layer('prismaCampana', { level: 0.3, pan: 0.4, delay: 0.18 })], [], { release: 0.4 }),
  { solo: true, glide: 0.05, lfo2Rate: 5.5, mods: [route('lfo2>pitch', 0.22, 'rueda'), route('presion>cutoff', 0.3)], fx: { warm: 0.3, echo: 0.34, echoTime: '1/8.', room: 0.24, roomType: 'placa' } });
add('hxMotorNoche', 'bass', 'Motor de noche', 'darksynth · agresivo · con movimiento', 'Tres graves a la vez que laten a corcheas.',
  stack([layer('graveLargo', { level: 0.85 }), layer('neonSucio', { level: 0.5, cut: -0.6 }), layer('opReptil', { level: 0.45 })], [move('filter', 'sawtooth', 4, 0.55, { sync: '1/8' })], { drive: 0.3, release: 0.12 }),
  { solo: true, push: 0.3, mods: [route('rueda>cutoff', 0.4)], fx: { warm: 0.5, warmType: 'valvula' } });
add('hxInverno', 'pad', 'Respiración de hielo', 'trap · ambient · oscuro · con movimiento', 'Fondo que aspira a cada compás y deja sitio al 808.',
  stack([layer('nieblaCristal', { level: 0.8 }), layer('nieblaCoro', { level: 0.6, octave: -1 }), layer('opVoces', { level: 0.4, tune: 0.05 })], [move('level', 'sawtooth', 0.5, 0.8, { sync: '1/1' })], { attack: 0.1, release: 1.6 }),
  { lfo2Rate: 0.2, mods: [route('lfo2>pan', 0.4)], fx: { room: 0.6, roomType: 'inversa', roomSize: 3.4, roomTone: 0.6 } });
add('hxFeria', 'keys', 'Feria abandonada', 'cine · lo-fi · oscuro · expresivo', 'Órgano, caja de música y un viento que desafina.',
  stack([layer('opOrganoAlba', { level: 0.6, cut: -0.8 }), layer('opCaja', { level: 0.6, octave: 1, tune: 0.12 }), layer('nieblaAire', { level: 0.35 })], [move('pitch', 'random', 0.8, 0.14)], { release: 0.5 }),
  { drift: 1, fx: { warm: 0.6, warmTone: 0.35, room: 0.3, roomType: 'sala', roomSize: 2.4, roomTone: 0.3 } });
add('hxDespegue', 'hits', 'Cuenta atrás', 'house · cine · con movimiento · largo', 'Subida de cuatro capas para llegar al estribillo. Mantén la nota dos compases.',
  stack([layer('neonSucio', { level: 0.5 }), layer('nieblaAire', { level: 0.7, octave: 1 }), layer('opNiquel', { level: 0.5, delay: 0.6 })], [], { attack: 0.3, release: 0.5, cutoff: 500, resonance: 3 }),
  { envA: 3.6, envD: 8, envS: 1, lfo2Sync: '1/16', lfo2Wave: 'square', mods: [route('env>cutoff', 1), route('env>pitch', 0.6), route('lfo2>level', 0.6)], fx: { warm: 0.35, room: 0.4, roomType: 'catedral', roomSize: 3 } });
