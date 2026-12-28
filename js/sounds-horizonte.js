// Factory sounds of «Horizonte»: each one stacks sounds of the other synths and says how they move.
import { NOVA_LEVELS } from './sound-levels.js';
import { defaultMove } from './horizonte.js';

const OPEN = { cutoff: 14000, envAmount: 0, attack: 0.003, decay: 0.3, sustain: 1, release: 1.5, velSens: 0.2 };
export const circle = (orbitSize, orbitRate, over = {}) => ({ orbitShape: 'circulo', orbitSize, orbitRate, ...over });
export const move = (target, shape, rate, depth, over = {}) => defaultMove({ target, shape, rate, depth, ...over });

/** Layer from a factory sound: how it sits in the mix, and what changes in the sound itself. */
export const layerOf = (presets, id, place = {}, change = {}) => {
  const { synth } = presets[id];
  // Four layers are already thick: two or three stacked voices in each are enough, at less than half the work.
  const voices = synth.voices ? { voices: Math.min(synth.engine === 'operador' ? 2 : 3, synth.voices) } : {};
  return { on: true, level: 0.8, ...place, sound: { ...synth, ...voices, level: NOVA_LEVELS[id] ?? 1, ...change } };
};

/** @param {Record<string, {synth: object}>} presets sounds the layers can start from */
export function horizonteSounds(presets) {
  const layer = (...args) => layerOf(presets, ...args);
  const sound = (cat, name, layers, moves = [], synth = {}) => ({ name, cat, synth: { engine: 'horizonte', ...OPEN, ...synth, hz: { layers, moves } } });
  return {
    // Cinema pads
    hzAmanecer: sound('pad', 'Amanecer en el Néguev', [
      layer('nieblaCuerdas', { level: 0.85, pan: -0.2 }), layer('neonCielo', { level: 0.6, pan: 0.25, delay: 0.4 }), layer('nieblaCristal', { level: 0.6, octave: 1, delay: 0.8 }), layer('opVoces', { level: 0.55 }),
    ], [move('filter', 'sine', 0.12, 0.3), move('pan', 'random', 0.2, 0.25)], circle(0.45, 0.06, { release: 2.6 })),
    hzMarNegro: sound('pad', 'Mar de noche', [
      layer('nieblaAbismo', { level: 0.9 }), layer('opMareaAlta', { level: 0.7, delay: 0.3 }), layer('nieblaCoro', { level: 0.55, octave: -1, cut: -1 }), layer('nieblaAire', { level: 0.4, delay: 1.2 }),
    ], [move('level', 'sine', 0.15, 0.6), move('filter', 'random', 0.25, 0.35)], circle(0.5, 0.05, { release: 3 })),
    hzAurora: sound('pad', 'Aurora de satélite', [
      layer('opDeshielo', { level: 0.8 }), layer('nieblaCristal', { level: 0.7, octave: 1 }), layer('pliegueNube', { level: 0.6, delay: 0.5 }), layer('opNiquel', { level: 0.55, tune: 7, cut: -1 }),
    ], [move('filter', 'sine', 0.2, 0.4), move('pan', 'triangle', 0.1, 0.5)], circle(0.6, 0.08, { orbitShape: 'ocho', release: 2.8 })),
    hzCatedral: sound('pad', 'Catedral de sal', [
      layer('opOrganoCatedral', { level: 0.7 }), layer('nieblaCoro', { level: 0.8 }), layer('nieblaCoro', { level: 0.4, octave: 1, delay: 0.7 }), layer('opTemplo', { level: 0.45, octave: 1 }),
    ], [move('level', 'sine', 0.1, 0.35)], circle(0.3, 0.05, { release: 3.2 })),
    hzUltimaLuz: sound('pad', 'Última luz', [
      layer('nieblaCuerdas', { level: 0.8, octave: -1 }), layer('nieblaCuerdas', { level: 0.75, tune: 0.06, pan: 0.4, delay: 0.25 }), layer('opTrompas', { level: 0.5, delay: 0.6 }), layer('nieblaAire', { level: 0.35, octave: 1 }),
    ], [move('filter', 'triangle', 0.08, 0.35)], circle(0.25, 0.04, { release: 2.4 })),
    hzCordillera: sound('pad', 'Cordillera', [
      layer('neonCielo', { level: 0.75, octave: -1, cut: -0.5 }), layer('opTrompas', { level: 0.7 }), layer('nieblaCuerdas', { level: 0.75, delay: 0.3 }), layer('neonHimno', { level: 0.35, delay: 1, cut: -1.5 }),
    ], [move('filter', 'sine', 0.1, 0.3)], circle(0.35, 0.07, { release: 1.8 })),
    hzRespira: sound('pad', 'Ciudad que respira', [
      layer('pliegueNube', { level: 0.8 }), layer('neonCielo', { level: 0.55, pan: -0.4 }), layer('opOrbita', { level: 0.6, pan: 0.4 }), layer('nieblaAbismo', { level: 0.6, octave: -1 }),
    ], [move('level', 'triangle', 0.5, 0.7, { sync: '1/2' }), move('filter', 'sine', 0.25, 0.4, { sync: '2/1' })], circle(0.4, 0.1, { orbitSync: '4/1', release: 1.6 })),
    hzSueno: sound('pad', 'Sueño lúcido', [
      layer('nieblaCristal', { level: 0.8 }), layer('opEstrella', { level: 0.5, octave: 1, delay: 0.3 }), layer('opVoces', { level: 0.7 }), layer('nieblaCoro', { level: 0.6, tune: 0.08 }),
    ], [move('pitch', 'random', 0.4, 0.12), move('pan', 'sine', 0.13, 0.5)], circle(0.5, 0.09, { orbitShape: 'azar', release: 3 })),
    // Textures
    hzCueva: sound('pad', 'Cueva con eco', [
      layer('nieblaAbismo', { level: 0.8, octave: -1 }), layer('opOrbita', { level: 0.7, tune: 5 }), layer('opCaja', { level: 0.4, octave: 1, delay: 0.9 }), layer('nieblaAire', { level: 0.5 }),
    ], [move('filter', 'steps', 0.8, 0.5), move('level', 'random', 0.6, 0.5)], circle(0.6, 0.12, { orbitShape: 'azar', release: 2.8 })),
    hzEnjambre: sound('pad', 'Enjambre', [
      layer('opReptil', { level: 0.5, octave: 1, cut: 0.5 }), layer('neonCielo', { level: 0.6, tune: 0.12 }), layer('opNiquel', { level: 0.7 }), layer('pliegueNube', { level: 0.6, tune: -0.1 }),
    ], [move('pitch', 'random', 3, 0.35), move('filter', 'random', 2, 0.55)], circle(0.7, 0.2, { orbitShape: 'azar', attack: 0.4, release: 1.8 })),
    hzRadio: sound('pad', 'Radio de onda corta', [
      layer('opOrganoAlba', { level: 0.5, cut: -1 }), layer('nieblaCoro', { level: 0.6 }), layer('opChatarra', { level: 0.35, octave: 1, delay: 0.5 }), layer('nieblaAire', { level: 0.55, octave: 1 }),
    ], [move('level', 'steps', 1.4, 0.8), move('filter', 'steps', 1, 0.6)], circle(0.5, 0.15, { orbitShape: 'azar', attack: 0.2, release: 1.4, drive: 0.15 })),
    hzLluvia: sound('pad', 'Lluvia sobre metal', [
      layer('opGotaCobre', { level: 0.6, octave: 1 }), layer('opCaja', { level: 0.55, octave: 1, delay: 0.18, pan: -0.6 }), layer('maderaKalimba', { level: 0.55, delay: 0.37, pan: 0.6 }), layer('nieblaCristal', { level: 0.6 }),
    ], [move('pan', 'steps', 2, 0.6)], circle(0.2, 0.1, { release: 2 })),
    hzReloj: sound('pad', 'Reloj de arena', [
      layer('opNiquel', { level: 0.8 }), layer('opVoces', { level: 0.7 }), layer('nieblaCristal', { level: 0.6 }), layer('neonCielo', { level: 0.6 }),
    ], [move('level', 'sawtooth', 2, 0.9, { sync: '1/8', cross: false }), move('filter', 'sine', 0.25, 0.4, { sync: '1/1' })], circle(0.8, 0.12, { orbitSync: '2/1', release: 0.8 })),
    hzRuedas: sound('pad', 'Ruedas de vagón', [
      layer('opSecuencia', { level: 0.4 }), layer('pliegueNube', { level: 0.75 }), layer('neonCielo', { level: 0.65 }), layer('opDeshielo', { level: 0.6 }),
    ], [move('level', 'triangle', 2, 1, { sync: '1/4', cross: true }), move('pan', 'triangle', 1, 0.6, { sync: '1/2' })], circle(0.5, 0.2, { orbitSync: '1/1', release: 0.9 })),
    // Hybrid keys
    hzPianoNiebla: sound('keys', 'Piano entre la niebla', [
      layer('opSuitcase', { level: 0.9 }), layer('nieblaCuerdas', { level: 0.4, delay: 0.15 }), layer('opCristalino', { level: 0.45, octave: 1 }), layer('nieblaAire', { level: 0.3 }),
    ], [move('filter', 'sine', 0.2, 0.2)], { orbitX: -0.2, orbitY: -0.4, release: 0.9 }),
    hzTeclasCoro: sound('keys', 'Teclas con coro', [
      layer('opBalada', { level: 0.9 }), layer('nieblaCoro', { level: 0.5, delay: 0.1 }), layer('neonAcorde', { level: 0.25, cut: -1 }), layer('opVoces', { level: 0.35, octave: 1 }),
    ], [move('pan', 'sine', 0.3, 0.3)], { orbitX: -0.3, orbitY: -0.3, release: 0.8 }),
    hzMarfil: sound('keys', 'Marfil eléctrico', [
      layer('opHibrida', { level: 0.85 }), layer('prismaTeclas', { level: 0.7, pan: 0.3 }), layer('maderaVibrafono', { level: 0.4, octave: 1, pan: -0.3 }), layer('nieblaCristal', { level: 0.35, delay: 0.2 }),
    ], [], { orbitY: -0.2, release: 0.8 }),
    hzCuerdaPulsada: sound('keys', 'Clave y cuerdas', [
      layer('opClavinete', { level: 0.8 }), layer('opCuarteto', { level: 0.6 }), layer('nieblaCuerdas', { level: 0.45, octave: -1 }), layer('opArpaDigital', { level: 0.5, octave: 1 }),
    ], [], { orbitX: -0.1, release: 0.5 }),
    hzVitral: sound('keys', 'Vitral', [
      layer('opCristalino', { level: 0.85 }), layer('opTubular', { level: 0.45, octave: 1 }), layer('opOrganoAlba', { level: 0.35 }), layer('opVoces', { level: 0.45, delay: 0.25 }),
    ], [move('level', 'sine', 0.25, 0.3)], circle(0.25, 0.1, { orbitY: -0.3, release: 1.1 })),
    // Plucks, leads and basses
    hzArpaTormenta: sound('pluck', 'Arpa de tormenta', [
      layer('opArpaDigital', { level: 0.85 }), layer('neonPluck', { level: 0.5, pan: 0.4 }), layer('maderaKalimba', { level: 0.6, pan: -0.4, octave: 1 }), layer('nieblaCristal', { level: 0.3, delay: 0.1 }),
    ], [move('filter', 'steps', 4, 0.35, { sync: '1/8' })], { release: 0.7 }),
    hzMecanismo: sound('pluck', 'Mecanismo', [
      layer('opSecuencia', { level: 0.8 }), layer('opMarimbaLunar', { level: 0.7, octave: 1 }), layer('pliegueDigital', { level: 0.5 }), layer('opMetralla', { level: 0.3 }),
    ], [move('pan', 'steps', 4, 0.5, { sync: '1/16' })], { release: 0.4 }),
    hzHeroe: sound('lead', 'Señal del héroe', [
      layer('neonHimno', { level: 0.75 }), layer('opFanfarria', { level: 0.7 }), layer('opLaser', { level: 0.45 }), layer('nieblaCuerdas', { level: 0.45 }),
    ], [], { release: 0.45 }),
    hzNomada: sound('lead', 'Voz nómada', [
      layer('opSaxoNoche', { level: 0.8 }), layer('pliegueVocal', { level: 0.6 }), layer('opSilbador', { level: 0.5, octave: 1 }), layer('nieblaCoro', { level: 0.4 }),
    ], [move('filter', 'sine', 0.4, 0.2)], circle(0.35, 0.15, { release: 0.4 })),
    hzPlaca: sound('bass', 'Placa tectónica', [
      layer('graveLargo', { level: 0.8 }), layer('opGrunido', { level: 0.6 }), layer('neonBajo', { level: 0.55 }), layer('nieblaAbismo', { level: 0.4 }),
    ], [move('filter', 'random', 2, 0.3)], { release: 0.25 }),
    hzMotor: sound('bass', 'Motor de nave', [
      layer('opBajoSub', { level: 0.9 }), layer('opReptil', { level: 0.6 }), layer('pliegueSierra', { level: 0.5 }), layer('opTaladro', { level: 0.35 }),
    ], [move('level', 'sawtooth', 4, 0.6, { sync: '1/8' })], circle(0.6, 0.5, { orbitSync: '1/2', release: 0.15 })),
    // Impacts
    hzImpacto: sound('hits', 'Impacto de tráiler', [
      layer('graveRoto', { level: 0.95, octave: -1 }), layer('opLatido', { level: 0.8, octave: -1 }), layer('opChatarra', { level: 0.55 }), layer('nieblaAbismo', { level: 0.6 }, { attack: 0.02 }),
    ], [], { drive: 0.3, decay: 2, sustain: 0.1, release: 2.5 }),
    hzPuerta: sound('hits', 'Puerta de hangar', [
      layer('opGolpeAnillo', { level: 0.7, octave: -1 }), layer('opChatarra', { level: 0.75, octave: -1, delay: 0.05 }), layer('opTambor', { level: 0.6, octave: -1 }), layer('nieblaAire', { level: 0.5 }, { attack: 0.05 }),
    ], [move('filter', 'random', 1, 0.3)], { drive: 0.35, decay: 1.8, sustain: 0.3, release: 2.2 }),
    hzTrueno: sound('hits', 'Trueno lejano', [
      layer('opTambor', { level: 0.9, octave: -1 }), layer('nieblaAbismo', { level: 0.95 }, { attack: 0.03 }), layer('graveDembow', { level: 0.4 }, { voices: 3 }), layer('nieblaAire', { level: 0.5, octave: -1, cut: -1.5 }, { attack: 0.08, release: 2.6 }),
    ], [move('level', 'random', 3, 0.7)], { cutoff: 4200, drive: 0.5, decay: 2, sustain: 0.35, release: 3 }),
    hzCampanazo: sound('hits', 'Campanazo final', [
      layer('opTemplo', { level: 0.9, octave: -1 }), layer('maderaCampana', { level: 0.7 }), layer('opLatido', { level: 0.35, octave: -1 }), layer('nieblaCoro', { level: 0.5, delay: 0.1 }),
    ], [], { drive: 0.25, release: 3 }),
    hzSubida: sound('hits', 'Subida de tensión', [
      layer('neonCielo', { level: 0.8, octave: 1 }, { attack: 2, envAmount: 0 }), layer('opReptil', { level: 0.5, octave: 1, delay: 0.5 }, { attack: 2 }), layer('nieblaAire', { level: 0.7, octave: 1, delay: 0.3 }), layer('opNiquel', { level: 0.6, delay: 0.8 }),
    ], [move('level', 'sawtooth', 8, 0.8, { sync: '1/16', cross: false }), move('pitch', 'triangle', 6, 0.3)], circle(0.7, 0.4, { attack: 1.1, drive: 0.35, release: 0.8 })),
  };
}

/** Which sounds an invented stack takes for each of its layers. */
const STACKS = {
  pad: [['nieblaCuerdas', 'nieblaCoro', 'nieblaAbismo'], ['neonCielo', 'opCuerdasVidrio', 'opMareaAlta', 'pliegueNube'], ['opDeshielo', 'opNiquel', 'opVoces', 'opOrbita'], ['nieblaCristal', 'nieblaAire', 'opEstrella', 'opTemplo']],
  hits: [['opTambor', 'opLatido', 'graveRoto'], ['opChatarra', 'opGolpeAnillo', 'opMetralla'], ['nieblaAbismo', 'opTemplo'], ['nieblaAire', 'opOrbita']],
};
/** Four layers that fit together, with two movements. */
export function inventLayers(cat, presets, random = Math.random) {
  const among = (list) => list[Math.floor(random() * list.length)];
  const low = cat === 'hits' ? -1 : 0;
  const layers = (STACKS[cat] ?? STACKS.pad).map((list, i) => layerOf(presets, among(list), { level: 0.9 - i * 0.12, pan: i ? (random() * 2 - 1) * 0.5 : 0, octave: i === 3 && !low ? 1 : low, delay: i && !low ? random() * 0.8 : 0 }));
  return { layers, moves: [move(among(['filter', 'level']), among(['sine', 'triangle', 'random']), 0.08 + random() * 0.5, 0.2 + random() * 0.35), move('pan', among(['sine', 'random', 'steps']), 0.1 + random() * 0.6, random() * 0.5)] };
}
