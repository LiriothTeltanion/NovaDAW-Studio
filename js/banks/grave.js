// Grave: subs and 808s, from the clean one to the one that breaks the speaker.
import { bank, route } from './kit.js';

const [sounds, add] = bank('grave');
export default sounds;

add('grCimiento', 'bass', 'Cimiento', 'pop · house · limpio · cálido', 'Sub puro con apenas un armónico. Se siente más de lo que se oye.',
  { punch: 0.1, punchTime: 0.02, grit: 0.12, cutoff: 700, resonance: 0.6, envAmount: 0, attack: 0.006, decay: 0.8, sustain: 0.9, release: 0.12 },
  { velTone: 0.3, solo: true, fx: { warm: 0.15 } });
add('grMediaNoche', 'bass', '808 de medianoche', 'trap · largo · oscuro', 'La cola llega entera al compás siguiente, con cinta para que se oiga en el móvil.',
  { punch: 0.6, punchTime: 0.05, grit: 0.35, drive: 0.15, cutoff: 1900, envAmount: 0.1, filterDecay: 0.4, attack: 0.003, decay: 2, sustain: 0.3, release: 0.5 },
  { solo: true, velTone: 0.6, mods: [route('rueda>pitch', 0.5)], fx: { warm: 0.35 } });
add('grPatinaje', 'bass', 'Patinaje', 'trap · expresivo · largo', '808 que patina entre notas ligadas. Pisa una nota con otra y escucha la curva.',
  { punch: 0.4, glide: 190, grit: 0.45, drive: 0.3, cutoff: 2600, envAmount: 0, attack: 0.003, decay: 1.7, sustain: 0.6, release: 0.16 },
  { velTone: 0.5, mods: [route('presion>shape', 0.5)], fx: { warm: 0.3, warmType: 'valvula' } });
add('grCristalRoto', 'bass', 'Parabrisas', 'trap · metalcore · agresivo · sucio', '808 reventado que cruza cualquier altavoz pequeño.',
  { punch: 0.8, punchTime: 0.028, grit: 1, drive: 0.7, cutoff: 5200, resonance: 1.6, envAmount: 0.2, filterDecay: 0.3, attack: 0.003, decay: 1, sustain: 0.55, release: 0.14 },
  { filter: 'escalera', push: 0.6, solo: true, velTone: 0.7, fx: { warm: 0.75, warmType: 'duro', warmTone: 0.55 } });
add('grCaderas', 'bass', 'Cadera', 'reggaetón · corto · cálido', 'Sub seco que deja sitio al bombo del dembow.',
  { punch: 0.35, punchTime: 0.022, glide: 30, grit: 0.3, drive: 0.1, cutoff: 1100, resonance: 1.2, envAmount: 0.18, filterDecay: 0.12, attack: 0.003, decay: 0.32, sustain: 0.35, release: 0.06 },
  { filter: 'escalera', solo: true, velTone: 0.6, fx: { warm: 0.3 } });
add('grCaidaLibre', 'hits', 'Caída libre', 'metalcore · cine · oscuro · largo', 'El golpe grave que abre un breakdown: cae una octava y se queda temblando.',
  { punch: 1, punchTime: 0.2, grit: 0.4, drive: 0.35, cutoff: 2400, envAmount: 0.3, filterDecay: 1.4, attack: 0.003, decay: 2, sustain: 0, release: 1.6, noise: 0.05 },
  { envA: 0.002, envD: 3.2, mods: [route('env>pitch', 0.7), route('env>shape', 0.4)], fx: { warm: 0.5, room: 0.22, roomType: 'abismo', roomSize: 4, roomTone: 0.2 } });
add('grLatido', 'bass', 'Latido', 'ambient · cine · suave · con movimiento', 'Sub que late despacio, como un corazón detrás de una pared.',
  { punch: 0, grit: 0.2, cutoff: 480, resonance: 0.8, envAmount: 0, attack: 0.09, decay: 1, sustain: 0.95, release: 0.9 },
  { drift: 0.5, lfo2Sync: '1/4', lfo2Wave: 'sine', mods: [route('lfo2>level', 0.6), route('lfo2>shape', 0.25)], fx: { room: 0.15, roomType: 'sala', roomTone: 0.2 } });
add('grOxido', 'bass', 'Óxido', 'darksynth · agresivo · sucio', 'Sub con sierra de válvula y filtro que muerde con la fuerza.',
  { punch: 0.25, punchTime: 0.02, grit: 0.95, drive: 0.5, cutoff: 850, resonance: 5, envAmount: 0.45, filterDecay: 0.18, attack: 0.003, decay: 0.4, sustain: 0.65, release: 0.08 },
  { filter: 'acido', push: 0.5, solo: true, velTone: 0.9, mods: [route('rueda>cutoff', 0.5)], fx: { warm: 0.45, warmType: 'valvula' } });
add('grHabla', 'bass', 'Bajo que habla', 'house · con movimiento · expresivo', 'Pasa por una boca: la rueda cambia la vocal y el LFO la repite a corcheas.',
  { punch: 0.15, grit: 1, drive: 0.3, cutoff: 500, resonance: 6, envAmount: 0.1, attack: 0.004, decay: 0.4, sustain: 0.85, release: 0.09 },
  { filter: 'vocal', solo: true, lfo2Sync: '1/8', lfo2Wave: 'triangle', mods: [route('lfo2>cutoff', 0.3), route('rueda>cutoff', 0.6)], fx: { warm: 0.4 } });
add('grPulgar', 'bass', 'Pulgar', 'lo-fi · pop · cálido · corto', 'Bajo de dedo con cuerpo de cinta y un poco de mugre.',
  { punch: 0.18, punchTime: 0.012, grit: 0.7, cutoff: 750, resonance: 1.4, envAmount: 0.4, filterDecay: 0.16, attack: 0.004, decay: 0.6, sustain: 0.3, release: 0.09, noise: 0.03 },
  { filter: 'escalera', drift: 0.6, velTone: 0.85, mods: [route('azar>cutoff', 0.1)], fx: { warm: 0.55, warmTone: 0.35 } });
add('grPedal', 'bass', 'Pedal de órgano', 'blackgaze · cine · largo · suave', 'Nota pedal de iglesia que sostiene los trémolos sin taparlos.',
  { punch: 0, grit: 0.55, cutoff: 1200, envAmount: 0, attack: 0.12, decay: 1, sustain: 1, release: 1.1, sub: 0.25 },
  { drift: 0.4, uni: 2, uniWide: 0.3, fx: { warm: 0.25, room: 0.35, roomType: 'catedral', roomSize: 4.5, roomTone: 0.25 } });
add('grEmbestida', 'bass', 'Embestida', 'metalcore · darksynth · agresivo · corto', 'Doble la guitarra una octava abajo: ataque de uña y cuerpo que no se mueve.',
  { punch: 0.5, punchTime: 0.012, grit: 0.85, drive: 0.65, cutoff: 3200, resonance: 2, envAmount: 0.35, filterDecay: 0.05, attack: 0.003, decay: 0.2, sustain: 0.7, release: 0.04 },
  { filter: 'escalera', push: 0.35, solo: true, velTone: 0.5, fx: { warm: 0.6, warmType: 'valvula', warmTone: 0.6 } });
