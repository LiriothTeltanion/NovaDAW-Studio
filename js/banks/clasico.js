// Clásico: two oscillators, one filter and nothing to hide.
import { bank, route } from './kit.js';

const [sounds, add] = bank('subtractive');
export default sounds;

add('clVoltaje', 'bass', 'Voltaje', 'synthwave · cálido · corto', 'Bajo de sinte de cinco cables: sierra, cuadrada y filtro de escalera.',
  { wave: 'sawtooth', wave2: 'square', osc2Semi: -12, osc2Fine: 4, oscMix: 0.45, detune: 0, width: 0, cutoff: 620, resonance: 3, envAmount: 0.45, filterDecay: 0.16, attack: 0.003, decay: 0.3, sustain: 0.5, release: 0.07 },
  { filter: 'escalera', push: 0.35, drift: 0.4, solo: true, glide: 0.02, velTone: 0.8, mods: [route('rueda>cutoff', 0.5)], fx: { warm: 0.3 } });
add('clAcido', 'bass', 'Ácido de sótano', 'house · agresivo · con movimiento', 'Línea que chilla y resbala. Acentúa con la fuerza y abre con la rueda.',
  { wave: 'sawtooth', wave2: 'square', osc2Semi: 0, osc2Fine: 0, oscMix: 0, detune: 0, width: 0, cutoff: 380, resonance: 14, envAmount: 0.6, filterDecay: 0.13, drive: 0.35, attack: 0.003, decay: 0.24, sustain: 0.25, release: 0.04 },
  { filter: 'acido', push: 0.5, solo: true, glide: 0.06, velTone: 1, mods: [route('rueda>cutoff', 0.7), route('fuerza>resonance', 0.3)], fx: { warm: 0.4, warmType: 'valvula', echo: 0.16, echoTime: '1/8.' } });
add('clTaurus', 'bass', 'Pedal de titán', 'darksynth · cine · oscuro · largo', 'Grave de pedal que hace temblar la mesa.',
  { wave: 'sawtooth', wave2: 'sawtooth', osc2Semi: -12, osc2Fine: 7, oscMix: 0.5, detune: 5, width: 0.1, cutoff: 260, resonance: 1.5, envAmount: 0.25, filterDecay: 0.9, attack: 0.02, decay: 0.8, sustain: 0.85, release: 0.5, sub: 0.3 },
  { filter: 'escalera', push: 0.6, drift: 0.7, solo: true, mods: [route('presion>cutoff', 0.4)], fx: { warm: 0.45, warmType: 'valvula', room: 0.14, roomType: 'sala' } });
add('clPortamento', 'lead', 'Hilo de plata', 'trap · pop · suave · expresivo', 'Triángulo que resbala de nota en nota, con vibrato que llega tarde.',
  { wave: 'triangle', wave2: 'sine', osc2Semi: 12, osc2Fine: 0, oscMix: 0.2, detune: 0, width: 0, cutoff: 5200, envAmount: 0, attack: 0.02, decay: 0.3, sustain: 0.95, release: 0.16 },
  { solo: true, glide: 0.13, drift: 0.2, lfo2Rate: 5.5, lfo2Fade: 0.5, mods: [route('lfo2>pitch', 0.18)], fx: { warm: 0.25, echo: 0.28, echoTime: '1/4', room: 0.28, roomType: 'placa', roomSize: 2.4 } });
add('clProg', 'lead', 'Capitán del espacio', 'synthwave · cálido · expresivo', 'Solista monofónico gordo, con el filtro cantando encima.',
  { wave: 'sawtooth', wave2: 'square', osc2Semi: 0, osc2Fine: 9, oscMix: 0.5, detune: 0, width: 0, cutoff: 1500, resonance: 4.5, envAmount: 0.35, filterDecay: 0.45, attack: 0.008, decay: 0.4, sustain: 0.8, release: 0.12 },
  { filter: 'escalera', push: 0.45, drift: 0.5, solo: true, glide: 0.05, lfo2Rate: 5.8, mods: [route('lfo2>pitch', 0.28, 'rueda'), route('presion>cutoff', 0.5)], fx: { warm: 0.4, warmType: 'valvula', echo: 0.3, echoTime: '1/8.', room: 0.16, roomType: 'placa' } });
add('clSintonia', 'lead', 'Sincronía rota', 'darksynth · agresivo · sucio', 'Dos cuadradas que pelean a una quinta, saturadas.',
  { wave: 'square', wave2: 'sawtooth', osc2Semi: 7, osc2Fine: -6, oscMix: 0.5, detune: 9, width: 0.3, cutoff: 3600, resonance: 3, envAmount: 0.3, filterDecay: 0.2, drive: 0.5, attack: 0.003, decay: 0.3, sustain: 0.75, release: 0.1 },
  { filter: 'escalera', push: 0.7, drift: 0.5, solo: true, glide: 0.03, velTone: 0.7, lfo2Sync: '1/16', lfo2Wave: 'square', mods: [route('lfo2>level', 0.7, 'rueda')], fx: { warm: 0.6, warmType: 'duro', room: 0.18, roomType: 'placa' } });
add('clJuguete', 'pluck', 'Consola de ocho bits', 'house · pop · corto · limpio', 'Cuadrada de videojuego con arpegio de eco.',
  { wave: 'square', wave2: 'square', osc2Semi: 12, osc2Fine: 0, oscMix: 0.3, detune: 0, width: 0, cutoff: 9000, envAmount: 0, attack: 0.003, decay: 0.16, sustain: 0.1, release: 0.05 },
  { velTone: 0.4, envA: 0.002, envD: 0.03, mods: [route('env>pitch', 0.5)], fx: { echo: 0.3, echoTime: '1/8', echoBack: 0.35, echoTone: 0.8 } });
add('clCuerdasPlastico', 'pad', 'Cuerdas de plástico', 'synthwave · blackgaze · cálido · ancho', 'La máquina de cuerdas de los setenta con sus tres coros.',
  { wave: 'sawtooth', wave2: 'square', osc2Semi: 12, osc2Fine: 7, oscMix: 0.7, detune: 12, width: 0.8, filterType: 'bandpass', cutoff: 2600, envAmount: 0, attack: 0.28, decay: 0.5, sustain: 1, release: 0.9 },
  { drift: 0.6, uni: 2, uniWide: 0.7, fx: { wide: 0.85, wideRate: 0.7, warm: 0.2, room: 0.3, roomType: 'placa', roomSize: 2.6 } });
add('clBarrido', 'pad', 'Barrido polar', 'ambient · cine · con movimiento · largo', 'Fases que cruzan el estéreo muy despacio.',
  { wave: 'sawtooth', wave2: 'triangle', osc2Semi: -12, osc2Fine: 6, oscMix: 0.5, detune: 12, width: 1, cutoff: 1300, resonance: 5, envAmount: 0, attack: 0.9, decay: 0.8, sustain: 0.95, release: 2.2 },
  { filter: 'fase', drift: 0.6, lfo2Rate: 0.08, lfo2Wave: 'triangle', mods: [route('lfo2>cutoff', 0.7), route('lfo2>pan', 0.3)], fx: { wide: 0.3, room: 0.5, roomType: 'abismo', roomSize: 6 } });
add('clClavicorde', 'keys', 'Clave de goma', 'house · pop · corto · cálido', 'Tecla corta y nasal con mucho dedo.',
  { wave: 'square', wave2: 'sawtooth', osc2Semi: 0, osc2Fine: 3, oscMix: 0.4, detune: 0, width: 0.15, cutoff: 1300, resonance: 4, envAmount: 0.5, filterDecay: 0.09, attack: 0.003, decay: 0.35, sustain: 0.2, release: 0.05 },
  { filter: 'vocal', velTone: 1, drift: 0.3, fx: { warm: 0.45, warmType: 'valvula', room: 0.1, roomType: 'sala', roomSize: 0.6 } });
add('clFanfarria', 'brass', 'Fanfarria analógica', 'synthwave · cine · cálido · expresivo', 'Metal de dos sierras: la fuerza decide si es trompa o trompeta.',
  { wave: 'sawtooth', wave2: 'sawtooth', osc2Semi: 0, osc2Fine: 8, oscMix: 0.5, detune: 6, width: 0.4, cutoff: 900, resonance: 1.4, envAmount: 0.5, filterDecay: 0.6, attack: 0.045, decay: 0.6, sustain: 0.7, release: 0.22 },
  { filter: 'escalera', push: 0.2, drift: 0.5, velTone: 1, mods: [route('presion>cutoff', 0.4)], fx: { warm: 0.3, wide: 0.3, room: 0.3, roomType: 'placa', roomSize: 2.2 } });
add('clLaser', 'hits', 'Rayo que cae', 'darksynth · house · corto · con movimiento', 'Tres octavas en una décima: disparo, tom o caída, según la nota.',
  { wave: 'sawtooth', wave2: 'square', osc2Semi: 7, osc2Fine: 0, oscMix: 0.35, detune: 4, width: 0.4, cutoff: 7000, resonance: 6, envAmount: 0.3, filterDecay: 0.2, drive: 0.3, attack: 0.003, decay: 0.45, sustain: 0, release: 0.3, noise: 0.08 },
  { filter: 'acido', push: 0.3, envA: 0.002, envD: 0.22, mods: [route('env>pitch', 1), route('env>cutoff', 0.6)], fx: { warm: 0.4, echo: 0.35, echoTime: '1/8.', room: 0.3, roomType: 'placa', roomSize: 2.4 } });
