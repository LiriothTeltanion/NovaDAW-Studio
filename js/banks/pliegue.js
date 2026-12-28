// Pliegue: wavetables that travel while the note sounds.
import { bank, route } from './kit.js';

const [sounds, add] = bank('pliegue');
export default sounds;

add('plMandibula', 'bass', 'Mandíbula', 'darksynth · metalcore · agresivo · con movimiento', 'La tabla mastica a corcheas; la rueda abre la boca del todo.',
  { table: 'metal', voices: 3, spread: 0.18, morph: 0.3, morphEnv: 0.2, morphTime: 0.2, cutoff: 1500, resonance: 3.5, envAmount: 0.25, filterDecay: 0.15, drive: 0.5, attack: 0.003, decay: 0.3, sustain: 0.85, release: 0.06, width: 0.3, sub: 0.45 },
  { filter: 'escalera', push: 0.45, solo: true, lfo2Sync: '1/8', lfo2Wave: 'triangle', mods: [route('lfo2>shape', 0.7), route('rueda>cutoff', 0.6)], fx: { warm: 0.45, warmType: 'valvula' } });
add('plElastico', 'bass', 'Goma', 'house · pop · corto · con movimiento', 'Bajo elástico: la onda se dobla en el ataque y vuelve.',
  { table: 'hueco', voices: 1, spread: 0, morph: 0.55, morphEnv: -0.6, morphTime: 0.1, cutoff: 1700, resonance: 1.8, envAmount: 0.35, filterDecay: 0.1, attack: 0.002, decay: 0.22, sustain: 0.45, release: 0.06, width: 0, sub: 0.5 },
  { filter: 'escalera', solo: true, velTone: 0.8, fx: { warm: 0.3 } });
add('plHorizonteRojo', 'lead', 'Horizonte rojo', 'darksynth · synthwave · agresivo · ancho', 'Lead de tabla que se afila con la presión hasta gritar.',
  { table: 'sierra', voices: 5, spread: 0.35, morph: 0.2, morphEnv: 0.35, morphTime: 0.6, cutoff: 4200, resonance: 2, envAmount: 0.2, drive: 0.35, attack: 0.006, decay: 0.4, sustain: 0.8, release: 0.18, width: 0.8 },
  { filter: 'escalera', solo: true, glide: 0.045, lfo2Rate: 5.6, mods: [route('lfo2>pitch', 0.2, 'rueda'), route('presion>shape', 0.7)], fx: { warm: 0.4, warmType: 'valvula', echo: 0.24, room: 0.2, roomType: 'placa' } });
add('plVocoder', 'lead', 'Boca de máquina', 'pop · trap · expresivo · limpio', 'Vocales sintéticas que cambian con la fuerza de cada nota.',
  { table: 'voz', voices: 3, spread: 0.2, morph: 0.4, morphEnv: 0.15, morphTime: 0.4, cutoff: 6000, envAmount: 0, attack: 0.02, decay: 0.3, sustain: 0.85, release: 0.16, width: 0.6 },
  { solo: true, glide: 0.06, lfo2Rate: 5.2, lfo2Fade: 0.5, mods: [route('fuerza>shape', 0.7), route('lfo2>pitch', 0.12), route('rueda>shape', -0.5)], fx: { wide: 0.35, echo: 0.2, room: 0.22, roomType: 'placa' } });
add('plTelar', 'pluck', 'Telar', 'house · ambient · corto · con movimiento', 'Cada nota sale de otro punto de la tabla: un arpegio nunca se repite.',
  { table: 'digital', voices: 3, spread: 0.25, morph: 0.5, morphEnv: 0.4, morphTime: 0.18, cutoff: 3600, resonance: 1.6, envAmount: 0.35, filterDecay: 0.12, attack: 0.002, decay: 0.22, sustain: 0.05, release: 0.25, width: 0.7 },
  { filter: 'escalera', mods: [route('azar>shape', 0.9), route('azar>pan', 0.45)], fx: { warm: 0.2, echo: 0.36, echoTime: '1/8.', echoBack: 0.5, room: 0.25 } });
add('plVidriera', 'bells', 'Vidriera', 'cine · pop · brillante · largo', 'Campana de tabla metálica que se apaga cambiando de color.',
  { table: 'metal', voices: 1, spread: 0, morph: 0.75, morphEnv: -0.8, morphTime: 1.6, cutoff: 9000, envAmount: 0.2, filterDecay: 1, attack: 0.002, decay: 1.6, sustain: 0, release: 1.6, width: 0.5 },
  { velTone: 0.7, fx: { wide: 0.3, room: 0.42, roomType: 'catedral', roomSize: 4.5, roomTone: 0.7 } });
add('plCinta', 'keys', 'Órgano gastado', 'lo-fi · blackgaze · cálido · con movimiento', 'Tubos grabados en una cinta vieja que nadie rebobinó.',
  { table: 'tubos', voices: 3, spread: 0.15, morph: 0.45, morphEnv: 0, cutoff: 2600, envAmount: 0, attack: 0.02, decay: 0.3, sustain: 1, release: 0.2, width: 0.5, noise: 0.03 },
  { drift: 0.9, lfo2Wave: 'random', lfo2Rate: 0.7, mods: [route('lfo2>pitch', 0.1), route('lfo2>shape', 0.3)], fx: { warm: 0.6, warmTone: 0.35, wide: 0.25, room: 0.3, roomType: 'sala', roomSize: 2.2, roomTone: 0.3 } });
add('plAcordeClub', 'keys', 'Humo de club', 'house · cálido · corto', 'Acorde apagado de techno profundo con eco que se come los agudos.',
  { table: 'hueco', voices: 3, spread: 0.3, morph: 0.3, morphEnv: 0.35, morphTime: 0.12, cutoff: 900, resonance: 3, envAmount: 0.4, filterDecay: 0.12, attack: 0.003, decay: 0.25, sustain: 0.1, release: 0.2, width: 0.8 },
  { filter: 'escalera', drift: 0.4, velTone: 0.9, mods: [route('azar>cutoff', 0.12)], fx: { warm: 0.35, echo: 0.5, echoTime: '1/8.', echoBack: 0.62, echoTone: 0.25, room: 0.3, roomType: 'placa', roomSize: 3, roomTone: 0.3 } });
add('plNebulosa', 'pad', 'Nebulosa', 'ambient · cine · ancho · largo', 'La tabla da la vuelta en veinte segundos: mantén el acorde y espera.',
  { table: 'digital', voices: 5, spread: 0.6, morph: 0.5, morphEnv: 0, cutoff: 2400, resonance: 0.8, envAmount: 0, attack: 1.2, decay: 1, sustain: 1, release: 3, width: 1 },
  { drift: 0.5, lfo2Rate: 0.05, lfo2Wave: 'triangle', mods: [route('lfo2>shape', 0.9), route('lfo2>pan', 0.2)], fx: { wide: 0.35, echo: 0.2, echoTime: '1/2', room: 0.55, roomType: 'abismo', roomSize: 7 } });
add('plCoroGris', 'pad', 'Coro gris', 'blackgaze · cine · largo · oscuro', 'Voces de tabla sin cara, detrás de un muro de guitarras.',
  { table: 'voz', voices: 5, spread: 0.55, morph: 0.15, morphEnv: 0.3, morphTime: 3, cutoff: 1900, envAmount: 0.05, attack: 0.55, decay: 1, sustain: 0.95, release: 2.2, width: 1, noise: 0.04 },
  { drift: 0.6, lfo2Wave: 'random', lfo2Rate: 0.25, mods: [route('lfo2>shape', 0.35)], fx: { warm: 0.2, room: 0.6, roomType: 'catedral', roomSize: 6, roomTone: 0.35 } });
add('plMotorJet', 'hits', 'Despegue', 'house · cine · largo · con movimiento', 'Subida de dos compases: mantén una nota antes del estribillo.',
  { table: 'sierra', voices: 5, spread: 0.7, morph: 0, morphEnv: 0, cutoff: 300, resonance: 4, envAmount: 0, attack: 0.4, decay: 0.5, sustain: 1, release: 0.4, width: 1, noise: 0.25 },
  { filter: 'escalera', envA: 4, envD: 8, envS: 1, lfo2Sync: '1/16', lfo2Wave: 'square', mods: [route('env>cutoff', 0.95), route('env>pitch', 0.7), route('lfo2>level', 0.6, 'env'), route('env>shape', 0.8)], fx: { warm: 0.3, room: 0.35, roomType: 'catedral', roomSize: 3.5 } });
add('plMetalUrbano', 'brass', 'Metales de azotea', 'reggaetón · trap · agresivo · corto', 'Golpe de metales sintéticos para el contratiempo.',
  { table: 'sierra', voices: 3, spread: 0.25, morph: 0.35, morphEnv: 0.5, morphTime: 0.2, cutoff: 1800, resonance: 1.3, envAmount: 0.5, filterDecay: 0.25, drive: 0.2, attack: 0.012, decay: 0.35, sustain: 0.55, release: 0.1, width: 0.6 },
  { filter: 'escalera', velTone: 0.9, envA: 0.002, envD: 0.08, mods: [route('env>pitch', -0.12)], fx: { warm: 0.4, warmType: 'valvula', room: 0.18, roomType: 'placa', roomSize: 1.2 } });
