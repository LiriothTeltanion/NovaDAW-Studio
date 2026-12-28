// Neón: stacked waves for choruses, chords and basses.
import { bank, route } from './kit.js';

const [sounds, add] = bank('neon');
export default sounds;

add('neAutopista', 'lead', 'Autopista 84', 'synthwave · brillante · ancho · expresivo', 'Lead de estribillo con cinta y eco. La rueda abre el vibrato.',
  { voices: 5, spread: 0.38, wave2: 'square', osc2Semi: -12, oscMix: 0.3, cutoff: 3400, resonance: 1.6, envAmount: 0.3, filterDecay: 0.45, attack: 0.012, decay: 0.5, sustain: 0.75, release: 0.35, width: 0.8, lfoRate: 5.4 },
  { filter: 'escalera', glide: 0.05, drift: 0.35, mods: [route('lfo1>pitch', 0.22, 'rueda'), route('presion>cutoff', 0.35)], fx: { warm: 0.3, echo: 0.3, echoTime: '1/8.', room: 0.22, roomType: 'placa', roomSize: 2.2 } });
add('neMetropoli', 'brass', 'Metales de metrópoli', 'synthwave · cine · cálido · largo', 'Sección de metales analógica que se abre despacio. Para la primera nota de una película.',
  { voices: 5, spread: 0.3, oscMix: 0.4, osc2Semi: -12, osc2Fine: 5, cutoff: 620, resonance: 1.2, envAmount: 0.22, filterDecay: 1.5, attack: 0.16, decay: 1.2, sustain: 0.85, release: 0.9, width: 0.75, lfoRate: 0.4 },
  { filter: 'escalera', push: 0.25, drift: 0.6, velTone: 0.8, envA: 0.7, envD: 2.5, envS: 0.6, mods: [route('env>cutoff', 0.42), route('lfo1>cutoff', 0.06)], fx: { wide: 0.45, room: 0.35, roomType: 'catedral', roomSize: 4, roomTone: 0.4 } });
add('neSierraNegra', 'bass', 'Sierra negra', 'darksynth · metalcore · agresivo · sucio', 'Bajo de sierra mordido por la válvula, en una sola voz. Cruza cualquier pared de guitarras.',
  { voices: 5, spread: 0.24, wave2: 'square', osc2Semi: -12, oscMix: 0.55, cutoff: 900, resonance: 5, envAmount: 0.42, filterDecay: 0.16, drive: 0.35, attack: 0.003, decay: 0.3, sustain: 0.7, release: 0.09, width: 0.25, sub: 0.5 },
  { filter: 'escalera', push: 0.6, solo: true, glide: 0.035, velTone: 0.7, mods: [route('rueda>cutoff', 0.5)], fx: { warm: 0.35, warmType: 'valvula' } });
add('neMuroGaze', 'pad', 'Muro de aurora', 'blackgaze · ancho · largo · brillante', 'Siete sierras fundidas en una catedral. Se toca en quintas, debajo de los trémolos.',
  { voices: 7, spread: 0.9, osc2Semi: 12, oscMix: 0.35, cutoff: 4200, resonance: 0.6, envAmount: 0.05, filterDecay: 1, attack: 0.35, decay: 1, sustain: 0.95, release: 2, width: 1, noise: 0.05 },
  { drift: 0.55, lfo2Wave: 'random', lfo2Rate: 0.35, mods: [route('lfo2>cutoff', 0.18), route('lfo2>pan', 0.15)], fx: { warm: 0.35, warmTone: 0.55, wide: 0.5, room: 0.62, roomType: 'catedral', roomSize: 6, roomTone: 0.55 } });
add('neFestival', 'keys', 'Manos arriba', 'house · pop · brillante · ancho', 'Acordes de festival que respiran a corcheas con la rueda.',
  { voices: 7, spread: 0.62, osc2Semi: 12, oscMix: 0.4, cutoff: 5200, resonance: 0.9, envAmount: 0.35, filterDecay: 0.25, attack: 0.004, decay: 0.4, sustain: 0.6, release: 0.18, width: 1 },
  { lfo2Wave: 'sawtooth', lfo2Sync: '1/4', mods: [route('lfo2>level', 0.85, 'rueda'), route('fuerza>shape', 0.4)], fx: { room: 0.28, roomType: 'placa', roomSize: 1.8, roomTone: 0.7 } });
add('neDescarga', 'pluck', 'Descarga', 'synthwave · house · corto · brillante', 'Pluck de filtro resonante con eco de cinta a negras con puntillo.',
  { voices: 5, spread: 0.35, osc2Semi: 12, oscMix: 0.25, cutoff: 480, resonance: 5.5, envAmount: 0.62, filterDecay: 0.13, attack: 0.003, decay: 0.2, sustain: 0.05, release: 0.22, width: 0.8 },
  { filter: 'escalera', velTone: 0.9, drift: 0.3, mods: [route('azar>pan', 0.35)], fx: { warm: 0.3, echo: 0.38, echoTime: '1/8.', echoBack: 0.45, room: 0.2, roomType: 'placa' } });
add('neCoroElectrico', 'lead', 'Garganta eléctrica', 'pop · cine · expresivo · con movimiento', 'Las ondas pasan por una boca: la fuerza y la rueda dicen la vocal.',
  { voices: 3, spread: 0.3, oscMix: 0, cutoff: 1100, resonance: 5, envAmount: 0.1, filterDecay: 0.3, attack: 0.03, decay: 0.4, sustain: 0.85, release: 0.25, width: 0.5, lfoRate: 5.2 },
  { filter: 'vocal', solo: true, glide: 0.07, lfo2Fade: 0.6, lfo2Rate: 5.3, mods: [route('rueda>cutoff', 0.6), route('lfo2>pitch', 0.15), route('fuerza>cutoff', 0.2)], fx: { wide: 0.25, echo: 0.2, echoTime: '1/4', room: 0.25, roomType: 'placa' } });
add('neNeonRoto', 'lead', 'Neón roto', 'darksynth · agresivo · sucio · con movimiento', 'Lead distorsionado con trémolo a semicorcheas en la rueda.',
  { voices: 5, spread: 0.45, wave: 'square', osc2Semi: 7, oscMix: 0.3, cutoff: 2300, resonance: 3.6, envAmount: 0.3, filterDecay: 0.2, drive: 0.62, attack: 0.004, decay: 0.3, sustain: 0.8, release: 0.12, width: 0.7 },
  { filter: 'escalera', push: 0.45, glide: 0.04, lfo2Wave: 'square', lfo2Sync: '1/16', mods: [route('lfo2>level', 0.9, 'rueda'), route('presion>pitch', 0.12)], fx: { warm: 0.45, warmType: 'duro', echo: 0.18, room: 0.2 } });
add('neMaquinaDembow', 'keys', 'Órgano de barrio', 'reggaetón · pop · corto · cálido', 'Golpe de acorde seco y redondo para el contratiempo.',
  { voices: 3, spread: 0.2, wave: 'square', wave2: 'sawtooth', osc2Semi: 12, oscMix: 0.3, cutoff: 1500, resonance: 1.4, envAmount: 0.38, filterDecay: 0.09, attack: 0.003, decay: 0.22, sustain: 0.25, release: 0.08, width: 0.55 },
  { filter: 'escalera', drift: 0.25, fx: { warm: 0.3, room: 0.16, roomType: 'sala', roomSize: 0.8 } });
add('neMareaTrap', 'pad', 'Techo de humo', 'trap · lo-fi · oscuro · cálido', 'Colchón apagado con cinta gastada que sube y baja de afinación.',
  { voices: 5, spread: 0.55, wave2: 'triangle', osc2Semi: -12, oscMix: 0.45, cutoff: 850, resonance: 1, envAmount: 0.06, filterDecay: 1, attack: 0.25, decay: 1, sustain: 0.85, release: 1.1, width: 0.9, noise: 0.06, lfoRate: 0.6 },
  { filter: 'escalera', drift: 0.9, lfo2Wave: 'random', lfo2Rate: 0.5, mods: [route('lfo2>pitch', 0.13), route('lfo1>cutoff', 0.08)], fx: { warm: 0.55, warmTone: 0.3, room: 0.32, roomSize: 2.5, roomTone: 0.3 } });
add('neFaseLunar', 'pad', 'Cara oculta', 'ambient · cine · con movimiento · largo', 'Un barrido de fase muy lento da la vuelta entera al acorde.',
  { voices: 7, spread: 0.7, osc2Semi: 7, oscMix: 0.3, cutoff: 900, resonance: 6, envAmount: 0, attack: 0.9, decay: 1, sustain: 1, release: 2.6, width: 1 },
  { filter: 'fase', drift: 0.6, lfo2Rate: 0.06, mods: [route('lfo2>cutoff', 0.55), route('nota>pan', 0.3)], fx: { wide: 0.3, echo: 0.22, echoTime: '1/4.', room: 0.5, roomType: 'abismo', roomSize: 7 } });
add('neArpegioCromo', 'pluck', 'Tren de cromo', 'synthwave · darksynth · corto · limpio', 'Semicorcheas de máquina: cada nota cae en otro sitio y con otro brillo.',
  { voices: 3, spread: 0.18, wave: 'sawtooth', wave2: 'square', osc2Semi: -12, oscMix: 0.4, cutoff: 760, resonance: 3.4, envAmount: 0.4, filterDecay: 0.1, attack: 0.003, decay: 0.14, sustain: 0.18, release: 0.07, width: 0.4 },
  { filter: 'escalera', push: 0.2, velTone: 0.9, mods: [route('azar>cutoff', 0.12), route('azar>pan', 0.5)], fx: { warm: 0.3, echo: 0.24, echoTime: '1/8', echoBack: 0.3 } });
