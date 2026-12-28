// Operador: six operators with the hands on the modulation.
import { hold, hz, op, patch, ring, tick } from '../sounds-operador.js';
import { bank, route } from './kit.js';

const [sounds, add] = bank('operador');
export default sounds;
const OPEN = { cutoff: 14000, envAmount: 0, attack: 0.003, decay: 0.3, sustain: 1, release: 0.4, velSens: 0.4, width: 0.6 };

add('oxNocturno', 'keys', 'Eléctrico nocturno', 'lo-fi · cálido · suave', 'Piano eléctrico con la tapa cerrada; la fuerza enciende las lengüetas.',
  { ...OPEN, cutoff: 6000, fm: patch(5, 0.25, [op(1, 1, ring(3.8, 0.3)), op(1, 0.66, ring(1.8), { vel: 0.9 }), op(1, 0.94, ring(4, 0.3), { fine: 4 }), op(14, 0.56, tick(0.35), { vel: 0.9, kr: -0.4 }), op(0.5, 0.8, ring(2.6, 0.3)), op(2, 0.5, ring(1), { vel: 0.7 })]) },
  { drift: 0.4, velTone: 0.8, lfo2Rate: 4.4, mods: [route('lfo2>pan', 0.35), route('fuerza>shape', 0.3)], fx: { warm: 0.35, wide: 0.25, room: 0.18, roomType: 'sala', roomSize: 1.3 } });
add('oxAutobus', 'bass', 'Tapa de acero', 'synthwave · house · corto · brillante', 'El bajo digital de los ochenta con más pecho.',
  { ...OPEN, release: 0.06, width: 0, sub: 0.25, fm: patch(16, 0.5, [op(1, 1, [0.001, 0.3, 0.92, 0.9, 0.55, 0.06]), op(1, 0.82, ring(0.35, 0.06), { vel: 0.7 }), op(3, 0.76, ring(0.22, 0.05), { vel: 0.6 }), op(7, 0.6, tick(0.07), { vel: 0.8 }), op(1, 0.74, ring(0.3, 0.06)), op(2, 0.7, tick(0.18))]) },
  { solo: true, velTone: 0.8, fx: { warm: 0.35, warmType: 'valvula' } });
add('oxTriton', 'bass', 'Tritón', 'darksynth · metalcore · agresivo · con movimiento', 'Gruñido que muerde a tresillos. La rueda cambia la mandíbula.',
  { ...OPEN, release: 0.06, width: 0.2, sub: 0.3, drive: 0.3, cutoff: 5200, resonance: 2, fm: patch(18, 0.6, [op(1, 1, hold(0.003, 0.06)), op(1, 0.86, hold(0.003, 0.06)), op(3, 0.76, hold(0.003, 0.06)), op(2, 0.78, hold(0.01, 0.06)), op(1, 0.72, hold(0.003, 0.06)), op(0.5, 0.7, hold(0.003, 0.06))]) },
  { filter: 'vocal', push: 0.4, solo: true, glide: 0.04, lfo2Sync: '1/8t', lfo2Wave: 'sine', mods: [route('lfo2>shape', 0.8), route('lfo2>cutoff', 0.35), route('rueda>cutoff', 0.6)], fx: { warm: 0.5, warmType: 'duro' } });
add('oxCarrillon', 'bells', 'Carillón de invierno', 'pop · cine · brillante · limpio', 'Campanitas de latón que se tocan en acordes.',
  { ...OPEN, release: 1.2, fm: patch(5, 0.1, [op(2, 1, ring(3.2, 1)), op(7, 0.68, ring(1.2), { vel: 0.7, kr: -0.3 }), op(4, 0.86, ring(2.2, 1), { fine: 5 }), op(11, 0.6, ring(0.6), { vel: 0.7, kr: -0.4 }), op(1, 0.8, ring(4, 1)), op(3.5, 0.62, ring(1.6))]) },
  { velTone: 0.6, mods: [route('azar>pan', 0.35)], fx: { room: 0.36, roomType: 'placa', roomSize: 3, roomTone: 0.75 } });
add('oxGong', 'hits', 'Gong del fin', 'cine · metalcore · oscuro · largo', 'Bronce enorme que tarda en abrirse.',
  { ...OPEN, release: 3, fm: patch(18, 0.35, [op(0.5, 1, [0.01, 1.6, 0.95, 6, 0, 3]), op(0.707, 0.86, [0.35, 1.4, 0.9, 5, 0, 3]), op(1.34, 0.8, [0.7, 1.2, 0.9, 4, 0, 3]), op(1.62, 0.78, [0.5, 1.6, 0.85, 4.5, 0, 3]), op(0.31, 0.8, [0.02, 2, 0.9, 5, 0, 3]), op(2.21, 0.72, [0.9, 1.2, 0.8, 3, 0, 3])]) },
  { velTone: 0.8, drift: 0.4, fx: { warm: 0.35, warmType: 'valvula', room: 0.5, roomType: 'abismo', roomSize: 7, roomTone: 0.4 } });
add('oxFlautaBambu', 'lead', 'Flauta de caña', 'cine · trap · suave · expresivo', 'Soplo, nota y un poco de armónico que aparece con la presión.',
  { ...OPEN, noise: 0.06, cutoff: 5200, release: 0.18, fm: patch(5, 0.15, [op(1, 1, hold(0.06, 0.15)), op(2, 0.46, [0.03, 0.12, 0.7, 0.4, 0.6, 0.1]), op(2, 0.62, hold(0.09, 0.12)), op(1, 0.5, hold(0.05, 0.1)), hz(1900, 0.5, [0.01, 0.05, 0.6, 0.1, 0, 0.05]), hz(730, 0.9, [0.01, 0.06, 0.6, 0.1, 0, 0.05])]) },
  { solo: true, glide: 0.07, drift: 0.4, lfo2Rate: 5.1, lfo2Fade: 0.6, mods: [route('lfo2>pitch', 0.15), route('lfo2>level', 0.18), route('presion>shape', 0.5)], fx: { echo: 0.24, echoTime: '1/4', echoTone: 0.35, room: 0.36, roomType: 'placa', roomSize: 2.8 } });
add('oxSables', 'lead', 'Dos sables', 'darksynth · synthwave · agresivo · expresivo', 'Lead FM que pasa de seno a sierra con la mano.',
  { ...OPEN, voices: 2, spread: 0.18, release: 0.12, drive: 0.25, cutoff: 9000, fm: patch(5, 0.55, [op(1, 1, hold(0.005, 0.1)), op(1, 0.78, hold(0.005, 0.1)), op(1, 0.95, hold(0.005, 0.1), { fine: 9 }), op(2, 0.74, hold(0.01, 0.1)), op(2, 0.7, hold(0.005, 0.1), { fine: -7 }), op(1, 0.76, hold(0.005, 0.1))]) },
  { solo: true, glide: 0.045, lfo2Rate: 5.7, mods: [route('rueda>shape', 0.6), route('presion>shape', 0.35), route('lfo2>pitch', 0.2, 'presion')], fx: { warm: 0.4, warmType: 'valvula', echo: 0.28, echoTime: '1/8.', room: 0.2, roomType: 'placa' } });
add('oxMosaico', 'pluck', 'Mosaico', 'house · ambient · corto · con movimiento', 'Piezas de cerámica, cada una de un tono: un arpegio cambia solo.',
  { ...OPEN, release: 0.25, fm: patch(5, 0.2, [op(1, 1, ring(0.6, 0.25)), op(3, 0.74, tick(0.14), { vel: 0.6 }), op(2, 0.8, ring(0.4, 0.25)), op(5.5, 0.66, tick(0.1), { vel: 0.6 }), op(4, 0.6, ring(0.24, 0.2)), op(9, 0.56, tick(0.06))]) },
  { velTone: 0.7, mods: [route('azar>shape', 0.75), route('azar>pan', 0.5)], fx: { echo: 0.36, echoTime: '1/8.', echoBack: 0.5, room: 0.28, roomType: 'placa', roomSize: 2 } });
add('oxOleaje', 'pad', 'Oleaje de latón', 'blackgaze · ambient · ancho · con movimiento', 'Acorde que rompe y se retira cada cuatro segundos.',
  { ...OPEN, attack: 0.5, release: 2.4, voices: 2, spread: 0.24, width: 1, fm: patch(5, 0.2, [op(1, 1, hold(0.4, 2)), op(1, 0.6, hold(1.2, 2)), op(2, 0.84, hold(0.6, 2), { fine: 6 }), op(3, 0.56, hold(1.8, 2)), op(0.5, 0.9, hold(0.5, 2), { fine: -5 }), op(1, 0.58, hold(1.4, 2))]) },
  { drift: 0.5, lfo2Rate: 0.24, mods: [route('lfo2>shape', 0.55), route('lfo2>pan', 0.2)], fx: { wide: 0.35, room: 0.52, roomType: 'catedral', roomSize: 5.5 } });
add('oxTrompetas', 'brass', 'Sección de latón', 'reggaetón · pop · agresivo · corto', 'Metales con mordida para golpes a contratiempo.',
  { ...OPEN, release: 0.1, voices: 2, spread: 0.12, fm: patch(22, 0.5, [op(1, 1, [0.03, 0.25, 0.92, 0.5, 0.8, 0.1]), op(1, 0.8, [0.05, 0.2, 0.86, 0.4, 0.82, 0.1], { vel: 0.7 }), op(1, 0.95, [0.035, 0.25, 0.92, 0.5, 0.8, 0.1], { fine: 7 }), op(2, 0.8, [0.04, 0.25, 0.9, 0.5, 0.75, 0.1]), op(1, 0.84, [0.03, 0.25, 0.92, 0.5, 0.8, 0.1], { fine: -8 }), op(1, 0.8, [0.055, 0.2, 0.86, 0.4, 0.8, 0.1], { vel: 0.7 })]) },
  { velTone: 1, envA: 0.002, envD: 0.07, mods: [route('env>pitch', -0.1), route('presion>shape', 0.3)], fx: { warm: 0.35, warmType: 'valvula', room: 0.2, roomType: 'placa', roomSize: 1.3 } });
add('oxTeletipo', 'pluck', 'Teletipo', 'darksynth · trap · corto · sucio', 'Clic metálico con altura: sirve de percusión y de melodía.',
  { ...OPEN, release: 0.05, fm: patch(18, 0.7, [op(1, 1, tick(0.09)), op(3.7, 0.86, tick(0.05)), op(7.3, 0.82, tick(0.04)), hz(3200, 0.7, tick(0.02)), op(1.5, 0.7, tick(0.08)), op(5.1, 0.7, tick(0.03))]) },
  { velTone: 0.9, mods: [route('azar>shape', 0.5), route('azar>pan', 0.6)], fx: { warm: 0.5, warmType: 'duro', echo: 0.2, echoTime: '1/16', room: 0.14, roomType: 'placa', roomSize: 0.7 } });
add('oxOrganoSotano', 'keys', 'Órgano de rave', 'house · cálido · corto', 'El acorde de órgano que levanta una pista.',
  { ...OPEN, release: 0.06, fm: patch(32, 0.1, [op(0.5, 0.95, [0.001, 0.12, 0.9, 0.4, 0.6, 0.05]), op(1, 1, [0.001, 0.14, 0.9, 0.4, 0.62, 0.05]), op(2, 0.9, [0.001, 0.1, 0.85, 0.3, 0.5, 0.05]), op(3, 0.84, [0.001, 0.06, 0.7, 0.2, 0.3, 0.05]), op(4, 0.74, tick(0.09)), op(6, 0.68, tick(0.05))]) },
  { velTone: 0.4, fx: { warm: 0.4, wide: 0.3, room: 0.18, roomType: 'placa', roomSize: 1.2 } });
