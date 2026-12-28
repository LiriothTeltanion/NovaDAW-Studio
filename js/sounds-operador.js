// Factory sounds of «Operador». Levels are on the decibel scale of the synth: a modulator at 0.8
// swings its carrier about 2.4 radians, at 0.9 about 5.5, at 0.7 about 1.
import { algorithmMatrix, ALGORITHMS, defaultOp } from './operador.js';

/** One operator: tuning, level, envelope [attack, decay, level, decay, sustain level, release] and extras. */
export const op = (ratio, level, [a, d1, l2, d2, l3, r], extra = {}) => defaultOp({ ratio, level, env: { t: [a, d1, d2, r], l: [1, l2, l3, 0] }, ...extra });
export const hz = (freq, level, env, extra = {}) => op(1, level, env, { fixed: true, hz: freq, ...extra });
const off = defaultOp();
/** A patch on a classic algorithm. `links` adds or changes connections: [[from, to, amount]…]. */
export function patch(algorithm, feedback, ops, { pitch, links = [] } = {}) {
  const mat = algorithmMatrix(algorithm, feedback);
  for (const [a, b, amount] of links) mat[a - 1][b - 1] = amount;
  const { carriers } = ALGORITHMS[algorithm - 1];
  return {
    ops: Array.from({ length: 6 }, (_, i) => ({ ...(ops[i] ?? off), out: carriers.includes(i) ? (ops[i]?.out || 1) : 0 })),
    mat, pitch: pitch ?? { t: [0, 0, 0, 0], l: [0, 0, 0, 0] },
  };
}
const OPEN = { cutoff: 14000, envAmount: 0, attack: 0.003, decay: 0.3, sustain: 1, release: 0.4, velSens: 0.35, width: 0.6 };
const sound = (cat, name, fm, synth = {}) => ({ name, cat, synth: { engine: 'operador', ...OPEN, ...synth, fm } });

// Envelopes used by several sounds.
export const ring = (d, r = 0.3) => [0.001, d * 0.35, 0.86, d, 0, r];
export const tick = (d) => [0.001, d * 0.4, 0.7, d, 0, d];
export const hold = (a = 0.005, r = 0.2) => [a, 0.4, 0.97, 1, 0.95, r];

export const OPERADOR_PRESETS = {
  // Electric pianos and keys
  opSuitcase: sound('keys', 'Piano de maleta', patch(5, 0.42, [
    op(1, 1, ring(3.2, 0.25)), op(14, 0.66, tick(0.5), { vel: 0.7, kr: -0.35 }), op(1, 0.97, ring(3.6, 0.25), { fine: -3 }), op(1, 0.72, ring(1.6), { vel: 0.8, kr: -0.2 }), op(1, 0.9, ring(3, 0.25), { fine: 4 }), op(1, 0.68, ring(1.1), { vel: 0.8 }),
  ]), { lfoTarget: 'pan', lfoRate: 4.2, lfoDepth: 0.22 }),
  opAterciopelado: sound('keys', 'Teclas de terciopelo', patch(5, 0.2, [
    op(1, 1, ring(4, 0.35)), op(2, 0.58, ring(1.2), { vel: 0.6 }), op(1, 0.95, ring(4.4, 0.35), { fine: 5 }), op(1, 0.66, ring(2.2), { vel: 0.7 }), op(0.5, 0.88, ring(3, 0.35)), op(3, 0.45, tick(0.4), { vel: 0.5 }),
  ]), { cutoff: 5200, lfoTarget: 'amp', lfoRate: 4.8, lfoDepth: 0.12 }),
  opCristalino: sound('keys', 'Piano de cuarzo', patch(5, 0.3, [
    op(1, 1, ring(4.5, 0.5)), op(11, 0.6, tick(0.8), { vel: 0.6, kr: -0.3 }), op(2, 0.86, ring(3, 0.5), { fine: 3 }), op(7, 0.62, ring(0.9), { vel: 0.6, kr: -0.3 }), op(1, 0.92, ring(5, 0.5), { fine: -6 }), op(1, 0.6, ring(2)),
  ]), { voices: 2, spread: 0.12 }),
  opBalada: sound('keys', 'Balada de los 80', patch(5, 0.5, [
    op(1, 1, ring(5, 0.4), { fine: 3 }), op(14, 0.7, tick(0.7), { vel: 0.8, kr: -0.4 }), op(1, 0.98, ring(5.5, 0.4), { fine: -4 }), op(1, 0.76, ring(2.4), { vel: 0.6, kr: -0.2 }), op(1, 0.93, ring(5, 0.4)), op(1, 0.74, ring(1.8), { vel: 0.7 }),
  ]), { voices: 2, spread: 0.25, width: 0.9 }),
  opClavinete: sound('keys', 'Clave eléctrica', patch(3, 0.6, [
    op(1, 1, ring(1.4, 0.06)), op(3, 0.79, ring(0.9, 0.06), { vel: 0.5 }), op(6, 0.6, tick(0.25), { vel: 0.6 }), op(1, 0.92, ring(1.1, 0.06)), op(4, 0.8, ring(0.6, 0.06), { vel: 0.5 }), op(1, 0.72, tick(0.4)),
  ]), { cutoff: 7000, release: 0.08, resonance: 1.2, envAmount: 0.1 }),
  opHibrida: sound('keys', 'Teclas y vidrio', patch(22, 0.35, [
    op(1, 1, ring(3.5, 0.6)), op(1, 0.74, ring(1.4), { vel: 0.6 }), op(4, 0.8, ring(1.8, 0.8)), op(2, 0.82, ring(2.4, 0.8), { fine: 6 }), op(7, 0.7, ring(1, 0.8)), op(3.01, 0.6, ring(0.8), { vel: 0.6 }),
  ]), { release: 0.8 }),
  // Organs
  opOrganoAlba: sound('keys', 'Órgano del alba', patch(32, 0.15, [
    op(0.5, 0.95, hold()), op(1, 1, hold()), op(1.5, 0.93, hold()), op(2, 0.94, hold()), op(3, 0.9, hold()), op(4, 0.88, [0.001, 0.12, 0.6, 0.2, 0, 0.1]),
  ]), { release: 0.08, lfoTarget: 'amp', lfoRate: 6.6, lfoDepth: 0.12 }),
  opOrganoRock: sound('keys', 'Órgano con rabia', patch(29, 0.45, [
    op(1, 1, hold()), op(2, 0.95, hold()), op(3, 0.9, hold()), op(1, 0.7, hold()), op(0.5, 0.96, hold()), op(1, 0.76, hold()),
  ]), { drive: 0.45, cutoff: 6500, release: 0.07, lfoTarget: 'pitch', lfoRate: 6.8, lfoDepth: 0.08 }),
  opOrganoCatedral: sound('pad', 'Órgano de catedral', patch(32, 0.1, [
    op(0.5, 1, hold(0.08, 1), { fine: -2 }), op(1, 0.98, hold(0.06, 1)), op(2, 0.94, hold(0.05, 1), { fine: 3 }), op(3, 0.88, hold(0.04, 1)), op(4, 0.9, hold(0.04, 1), { fine: -3 }), op(8, 0.82, hold(0.03, 1)),
  ]), { release: 1.3, attack: 0.04, voices: 2, spread: 0.15, width: 1 }),
  // Basses
  opBajoSolido: sound('bass', 'Bajo de acero', patch(16, 0.55, [
    op(1, 1, [0.001, 0.5, 0.95, 1.6, 0.75, 0.08]), op(0.5, 0.78, ring(0.8, 0.1), { vel: 0.4 }), op(1, 0.8, ring(0.5, 0.1), { vel: 0.5 }), op(5, 0.62, tick(0.12)), op(1, 0.72, ring(0.4, 0.1)), op(1, 0.8, tick(0.3)),
  ]), { release: 0.09, width: 0 }),
  opBajoDedo: sound('bass', 'Bajo de madera y dedo', patch(5, 0.3, [
    op(1, 1, [0.002, 0.4, 0.94, 1.8, 0.7, 0.1]), op(1, 0.76, ring(0.55, 0.1), { vel: 0.6 }), op(1, 0.88, ring(1.2, 0.1)), op(3, 0.64, tick(0.1), { vel: 0.7 }), op(0.5, 0.9, ring(1.5, 0.1)), op(2, 0.5, tick(0.2)),
  ]), { cutoff: 3600, release: 0.1, width: 0 }),
  opBajoPlastico: sound('bass', 'Bajo de goma', patch(1, 0.4, [
    op(1, 1, [0.001, 0.25, 0.92, 0.8, 0.6, 0.06]), op(2, 0.83, [0.001, 0.12, 0.8, 0.25, 0.5, 0.1], { vel: 0.5 }), op(0.5, 0.92, [0.001, 0.5, 0.95, 1, 0.8, 0.08]), op(1, 0.68, tick(0.25)),
  ]), { release: 0.07, width: 0 }),
  opBajoSub: sound('bass', 'Sub con cuerpo', patch(5, 0.2, [
    op(0.5, 1, [0.003, 0.5, 0.97, 2, 0.9, 0.1]), op(1, 0.56, ring(0.6, 0.1)), op(1, 0.9, [0.002, 0.4, 0.92, 1.5, 0.75, 0.1]), op(1, 0.7, ring(0.9, 0.1), { vel: 0.4 }),
  ]), { cutoff: 2200, release: 0.1, width: 0 }),
  opBajoNeon: sound('bass', 'Bajo de autopista', patch(6, 0.5, [
    op(1, 1, [0.001, 0.2, 0.9, 0.5, 0.7, 0.05]), op(1, 0.84, [0.001, 0.15, 0.78, 0.3, 0.55, 0.08]), op(2, 0.86, [0.001, 0.2, 0.85, 0.4, 0.5, 0.05]), op(1, 0.78, tick(0.3)), op(0.5, 0.94, hold(0.002, 0.06)), op(1, 0.6, hold(0.002, 0.06)),
  ]), { drive: 0.25, cutoff: 5000, envAmount: 0.1, release: 0.06, voices: 2, spread: 0.06, width: 0.3 }),
  // Growls for bass music: the movement lives inside the modulation
  opGrunido: sound('bass', 'Gruñido', patch(18, 0.62, [
    op(1, 1, hold(0.003, 0.06)), op(1, 0.88, [0.02, 0.18, 0.78, 0.3, 0.9, 0.1], { ams: 0.8 }), op(2, 0.78, hold(0.003, 0.06), { ams: 0.5 }), op(3, 0.76, [0.08, 0.2, 0.8, 0.4, 0.95, 0.1], { ams: 0.6 }), op(1, 0.74, hold(0.003, 0.06)), op(0.5, 0.72, hold(0.003, 0.06)),
  ]), { fmWave: 'triangle', fmRate: 6, fmTrem: 0.55, drive: 0.5, cutoff: 5200, resonance: 2, release: 0.07, sub: 0.35, width: 0.2 }),
  opMandibula: sound('bass', 'Mandíbula', patch(1, 0.66, [
    op(1, 1, hold(0.002, 0.05)), op(1, 0.92, [0.06, 0.14, 0.7, 0.18, 0.88, 0.1], { ams: 1 }), op(0.5, 0.9, hold(0.002, 0.05)), op(3, 0.83, [0.1, 0.12, 0.72, 0.2, 0.9, 0.1], { ams: 0.9 }), op(1, 0.7, hold(0.002, 0.05)), op(7, 0.5, hold(0.002, 0.05)),
  ]), { fmWave: 'sine', fmRate: 4, fmTrem: 0.8, drive: 0.6, filterType: 'lowpass', cutoff: 3400, resonance: 3.5, envAmount: 0.15, filterDecay: 0.2, release: 0.06, sub: 0.4, width: 0.2 }),
  opTaladro: sound('bass', 'Taladro', patch(17, 0.7, [
    op(1, 1, hold(0.002, 0.05)), op(0.5, 0.84, hold(0.002, 0.05)), op(4, 0.8, [0.001, 0.1, 0.7, 0.1, 0.92, 0.1], { ams: 1 }), op(1.5, 0.72, hold(0.002, 0.05), { ams: 0.6 }), op(5, 0.78, [0.15, 0.2, 0.8, 0.3, 0.8, 0.1], { ams: 0.8 }), op(1, 0.7, hold(0.002, 0.05)),
  ]), { fmWave: 'square', fmRate: 12, fmTrem: 0.6, drive: 0.65, cutoff: 6000, release: 0.05, sub: 0.4, width: 0.25 }),
  opReptil: sound('bass', 'Reptil', patch(2, 0.6, [
    op(1, 1, hold(0.003, 0.06)), op(1.01, 0.86, [0.25, 0.3, 0.75, 0.5, 0.92, 0.1]), op(1, 0.95, hold(0.003, 0.06), { fine: 6 }), op(2, 0.84, [0.4, 0.3, 0.7, 0.5, 0.9, 0.1]), op(1, 0.7, hold(0.003, 0.06)), op(0.99, 0.74, hold(0.003, 0.06)),
  ]), { drive: 0.45, cutoff: 4200, resonance: 1.6, release: 0.07, voices: 3, spread: 0.12, width: 0.5, sub: 0.4, fmWave: 'random', fmRate: 8, fmTrem: 0.3 }),
  // Bells
  opCampanaria: sound('bells', 'Campanario', patch(5, 0.2, [
    op(1, 1, ring(7, 1.6)), op(3.5, 0.78, ring(4, 1.6), { vel: 0.4, kr: -0.2 }), op(0.5, 0.9, ring(8, 1.6)), op(2.76, 0.76, ring(3.4, 1.6), { kr: -0.2 }), op(2, 0.84, ring(4, 1.6), { fine: 7 }), op(5.4, 0.66, ring(1.4, 1.2), { kr: -0.3 }),
  ]), { release: 1.8, width: 0.7 }),
  opCaja: sound('bells', 'Caja de música', patch(32, 0, [
    op(1, 1, ring(2.4, 0.9)), op(2, 0.86, ring(1.8, 0.9), { fine: 3 }), op(4, 0.88, ring(1.4, 0.8)), op(7.02, 0.76, tick(0.6)), op(11.1, 0.68, tick(0.3)), hz(2400, 0.7, tick(0.03)),
  ]), { release: 1, velSens: 0.5 }),
  opTemplo: sound('bells', 'Templo sumergido', patch(3, 0.25, [
    op(1, 1, [0.004, 1.5, 0.92, 8, 0, 2.5]), op(1.41, 0.78, ring(5, 2)), op(2.83, 0.6, ring(2, 2)), op(0.5, 0.95, [0.01, 2, 0.93, 9, 0, 2.5]), op(2.41, 0.74, ring(4, 2)), op(1.07, 0.55, ring(2, 2)),
  ]), { release: 3, voices: 2, spread: 0.2, width: 0.9 }),
  opTubular: sound('bells', 'Tubos de plata', patch(7, 0.15, [
    op(1, 1, ring(5.5, 1.3)), op(2.76, 0.74, ring(3, 1.3), { vel: 0.4 }), op(2, 0.9, ring(4, 1.3), { fine: -4 }), op(5.4, 0.68, ring(1.6, 1)), op(3.76, 0.66, ring(2, 1)), op(8.93, 0.55, tick(0.5)),
  ]), { release: 1.5 }),
  opEstrella: sound('bells', 'Polvo de estrella', patch(25, 0.1, [
    op(1, 0.98, ring(3, 1.4)), op(3, 0.84, ring(2.2, 1.4), { fine: 5 }), op(6, 0.8, ring(1.6, 1.4)), op(4, 0.86, ring(2.6, 1.4), { fine: -7 }), op(9, 0.76, ring(1.2, 1.2)), op(1.5, 0.66, ring(1.8, 1)),
  ]), { release: 1.8, voices: 3, spread: 0.3, width: 1 }),
  // Brass
  opFanfarria: sound('brass', 'Fanfarria', patch(22, 0.52, [
    op(1, 1, [0.045, 0.3, 0.96, 1, 0.92, 0.12]), op(1, 0.8, [0.07, 0.35, 0.92, 1, 0.88, 0.15], { vel: 0.5 }), op(1, 0.95, [0.05, 0.3, 0.96, 1, 0.92, 0.12], { fine: 5 }), op(1, 0.95, [0.055, 0.3, 0.96, 1, 0.92, 0.12], { fine: -6 }), op(2, 0.86, [0.06, 0.3, 0.94, 1, 0.9, 0.12]), op(1, 0.8, [0.06, 0.4, 0.94, 1, 0.9, 0.15], { vel: 0.5 }),
  ], { pitch: { t: [0.06, 0.01, 0.01, 0.1], l: [0, 0, 0, -0.4] } }), { release: 0.16, cutoff: 9000 }),
  opSordina: sound('brass', 'Trompeta con sordina', patch(16, 0.45, [
    op(1, 1, [0.03, 0.2, 0.96, 1, 0.92, 0.1]), op(1, 0.78, [0.05, 0.25, 0.92, 1, 0.9, 0.1], { vel: 0.6 }), op(3, 0.76, hold(0.05, 0.1)), op(6, 0.55, hold(0.05, 0.1)), op(5, 0.68, hold(0.06, 0.1)), op(1, 0.62, hold(0.05, 0.1)),
  ]), { release: 0.12, fmVib: 14, fmRate: 5.4, fmDelay: 0.45, cutoff: 8000 }),
  opTrompas: sound('brass', 'Trompas lejanas', patch(3, 0.3, [
    op(1, 1, [0.09, 0.4, 0.96, 1.5, 0.93, 0.25]), op(1, 0.77, [0.12, 0.5, 0.9, 1.5, 0.86, 0.3], { vel: 0.5 }), op(1, 0.6, hold(0.1, 0.3)), op(0.5, 0.93, [0.1, 0.4, 0.96, 1.5, 0.93, 0.25], { fine: 4 }), op(0.5, 0.75, [0.14, 0.5, 0.9, 1.5, 0.86, 0.3], { vel: 0.5 }), op(1, 0.5, hold(0.1, 0.3)),
  ]), { release: 0.35, cutoff: 3800, voices: 2, spread: 0.12, width: 0.7 }),
  opBrassPop: sound('brass', 'Metales de verano', patch(22, 0.55, [
    op(1, 1, [0.012, 0.18, 0.93, 0.5, 0.85, 0.08]), op(1, 0.84, [0.02, 0.2, 0.86, 0.5, 0.78, 0.1], { vel: 0.5 }), op(2, 0.9, [0.015, 0.2, 0.92, 0.5, 0.84, 0.08], { fine: 7 }), op(1, 0.96, [0.012, 0.2, 0.93, 0.5, 0.85, 0.08], { fine: -8 }), op(4, 0.78, [0.02, 0.15, 0.85, 0.4, 0.7, 0.08]), op(1, 0.82, [0.02, 0.22, 0.86, 0.5, 0.8, 0.1], { vel: 0.5 }),
  ]), { release: 0.12, voices: 2, spread: 0.18, width: 0.8 }),
  opSaxoNoche: sound('brass', 'Caña de medianoche', patch(18, 0.5, [
    op(1, 1, [0.03, 0.3, 0.96, 1, 0.94, 0.1]), op(1, 0.74, hold(0.05, 0.1), { vel: 0.5 }), op(2, 0.72, hold(0.04, 0.1)), op(3, 0.7, hold(0.05, 0.1), { vel: 0.4 }), op(1, 0.66, hold(0.05, 0.1)), op(7, 0.5, [0.02, 0.1, 0.8, 0.2, 0.6, 0.1]),
  ]), { release: 0.13, fmVib: 18, fmRate: 5.1, fmDelay: 0.5, noise: 0.03, cutoff: 5200 }),
  // Strings and voices
  opCuerdasVidrio: sound('pad', 'Cuerdas de vidrio', patch(5, 0.45, [
    op(1, 1, [0.35, 0.6, 0.97, 2, 0.95, 0.8]), op(1, 0.76, [0.5, 1, 0.94, 2, 0.9, 0.8]), op(2, 0.88, [0.3, 0.6, 0.97, 2, 0.95, 0.8], { fine: 6 }), op(2, 0.68, hold(0.4, 0.8)), op(1, 0.95, [0.4, 0.6, 0.97, 2, 0.95, 0.8], { fine: -7 }), op(3, 0.66, hold(0.6, 0.8)),
  ]), { release: 1, attack: 0.1, voices: 3, spread: 0.35, width: 1, fmVib: 7, fmRate: 5.2, fmDelay: 0.6 }),
  opCuarteto: sound('pad', 'Cuarteto', patch(3, 0.5, [
    op(1, 1, [0.12, 0.3, 0.97, 2, 0.94, 0.3]), op(1, 0.78, [0.12, 0.4, 0.95, 2, 0.92, 0.3], { vel: 0.4 }), op(3, 0.62, hold(0.1, 0.3)), op(1, 0.95, [0.16, 0.3, 0.97, 2, 0.94, 0.3], { fine: 5 }), op(1, 0.8, [0.14, 0.4, 0.95, 2, 0.92, 0.3]), op(2, 0.72, hold(0.12, 0.3)),
  ]), { release: 0.4, cutoff: 6500, fmVib: 16, fmRate: 5.6, fmDelay: 0.35, voices: 2, spread: 0.15, width: 0.7 }),
  opVoces: sound('pad', 'Voces de cristal', patch(24, 0.2, [
    op(1, 1, hold(0.25, 0.9)), op(2, 0.86, hold(0.3, 0.9), { fine: 4 }), op(3, 0.84, hold(0.35, 0.9)), op(4, 0.82, hold(0.4, 0.9), { fine: -5 }), op(7, 0.7, hold(0.5, 0.9)), op(1, 0.64, [0.8, 1, 0.8, 3, 0.95, 0.9], { ams: 0.4 }),
  ]), { release: 1.2, attack: 0.06, voices: 3, spread: 0.3, width: 1, fmRate: 0.3, fmTrem: 0.5, fmVib: 5 }),
  // Evolving pads
  opDeshielo: sound('pad', 'Deshielo', patch(1, 0.35, [
    op(1, 1, hold(0.9, 2)), op(1, 0.84, [3, 2, 0.75, 4, 0.92, 2]), op(1, 0.96, hold(1.2, 2), { fine: 8 }), op(2, 0.78, [5, 3, 0.7, 4, 0.9, 2]), op(1, 0.62, hold(2, 2)), op(3, 0.55, hold(3, 2)),
  ]), { release: 2.4, attack: 0.2, voices: 3, spread: 0.4, width: 1 }),
  opMareaAlta: sound('pad', 'Marea alta', patch(18, 0.4, [
    op(1, 1, hold(0.7, 1.8)), op(0.5, 0.78, [2, 2, 0.8, 3, 0.95, 2], { ams: 0.7 }), op(2, 0.76, hold(1.5, 2), { ams: 0.4 }), op(1, 0.74, [4, 3, 0.75, 4, 0.95, 2], { ams: 0.8 }), op(3, 0.62, hold(2, 2)), op(1, 0.5, hold(2, 2)),
  ]), { release: 2, attack: 0.25, voices: 3, spread: 0.45, width: 1, fmRate: 0.18, fmTrem: 0.7, cutoff: 7000 }),
  opOrbita: sound('pad', 'Satélite dormido', patch(32, 0, [
    op(1, 1, hold(1, 2), { pan: -0.3 }), op(1.5, 0.88, [2, 2, 0.8, 3, 0.95, 2], { pan: 0.5, ams: 0.6 }), op(2, 0.9, [3, 2, 0.75, 3, 0.95, 2], { pan: -0.7 }), op(3, 0.84, [4, 3, 0.7, 4, 0.9, 2], { pan: 0.8, ams: 0.8 }), op(0.5, 0.96, hold(0.8, 2)), op(5, 0.74, [6, 3, 0.7, 4, 0.9, 2], { ams: 1 }),
  ], { links: [[1, 2, 0.12], [2, 3, 0.14], [3, 4, 0.12], [5, 1, 0.1]] }), { release: 2.4, attack: 0.3, voices: 2, spread: 0.3, width: 1, fmRate: 0.12, fmTrem: 0.6 }),
  opNiquel: sound('pad', 'Bruma de níquel', patch(24, 0.3, [
    op(1, 1, hold(0.8, 2)), op(1, 0.96, hold(1, 2), { fine: 9 }), op(2, 0.84, hold(1.2, 2), { fine: -8 }), op(1.5, 0.84, hold(1.4, 2)), op(3, 0.76, hold(2, 2)), op(1.41, 0.72, [4, 3, 0.78, 5, 0.94, 2], { ams: 0.5 }),
  ]), { release: 2.2, attack: 0.2, voices: 2, spread: 0.4, width: 1, fmRate: 0.25, fmTrem: 0.6, cutoff: 9000 }),
  // Plucks and mallets
  opGotaCobre: sound('pluck', 'Gota de cobre', patch(5, 0.2, [
    op(1, 1, ring(0.9, 0.3)), op(3, 0.76, tick(0.3), { vel: 0.6 }), op(2, 0.86, ring(0.6, 0.3), { fine: 4 }), op(5, 0.7, tick(0.18), { vel: 0.5 }), op(1, 0.88, ring(0.8, 0.3), { fine: -5 }), op(1, 0.7, tick(0.4)),
  ]), { release: 0.35 }),
  opArpaDigital: sound('pluck', 'Arpa de fibra', patch(3, 0.55, [
    op(1, 1, ring(2, 0.5)), op(1, 0.8, ring(0.7, 0.4), { vel: 0.5 }), op(4, 0.62, tick(0.15)), op(2, 0.86, ring(1.4, 0.5), { fine: 4 }), op(2, 0.74, ring(0.5, 0.4)), op(1, 0.7, tick(0.3)),
  ]), { release: 0.6, voices: 2, spread: 0.15, width: 0.8 }),
  opKotoNube: sound('pluck', 'Koto en la nube', patch(1, 0.62, [
    op(1, 1, ring(1.6, 0.35)), op(3, 0.79, ring(0.4, 0.3), { vel: 0.6 }), op(1, 0.92, ring(1.8, 0.35), { fine: 5 }), op(1, 0.8, ring(0.5, 0.3), { vel: 0.5 }), op(2, 0.66, tick(0.15)), op(7, 0.55, tick(0.05)),
  ], { pitch: { t: [0, 0.05, 0.01, 0], l: [0.35, 0, 0, 0] } }), { release: 0.4 }),
  opSecuencia: sound('pluck', 'Secuencia de noche', patch(6, 0.5, [
    op(1, 1, ring(0.35, 0.12)), op(2, 0.82, tick(0.2), { vel: 0.6 }), op(1, 0.94, ring(0.3, 0.12), { fine: 8 }), op(1, 0.83, tick(0.16), { vel: 0.6 }), op(0.5, 0.88, ring(0.4, 0.12)), op(1, 0.76, tick(0.2)),
  ]), { release: 0.16, voices: 2, spread: 0.2, width: 0.9 }),
  opMarimbaLunar: sound('pluck', 'Marimba lunar', patch(5, 0, [
    op(1, 1, ring(1.1, 0.4)), op(3.93, 0.66, tick(0.12), { vel: 0.7 }), op(4, 0.72, ring(0.35, 0.3)), op(1, 0.6, tick(0.2)), hz(320, 0.82, tick(0.05)), op(6.3, 0.75, tick(0.03), { vel: 0.6 }),
  ]), { release: 0.5, width: 0.7 }),
  // Leads
  opFaro: sound('lead', 'Faro', patch(1, 0.45, [
    op(1, 1, hold(0.01, 0.15)), op(2, 0.77, [0.02, 0.4, 0.9, 1, 0.85, 0.15], { vel: 0.5 }), op(1, 0.96, hold(0.01, 0.15), { fine: 8 }), op(1, 0.76, hold(0.03, 0.15)), op(3, 0.55, hold(0.05, 0.15)), op(1, 0.6, hold(0.05, 0.15)),
  ]), { release: 0.2, voices: 2, spread: 0.18, width: 0.6, fmVib: 12, fmRate: 5.6, fmDelay: 0.3 }),
  opSilbador: sound('lead', 'Ocarina de sal', patch(5, 0, [
    op(1, 1, [0.04, 0.2, 0.97, 1, 0.95, 0.12]), op(1, 0.52, hold(0.05, 0.12)), op(2, 0.72, hold(0.05, 0.12)), op(1, 0.5, hold(0.05, 0.12)), op(1, 0.66, [0.01, 0.06, 0.6, 0.1, 0.4, 0.05], { wave: 'ruido' }), off,
  ]), { release: 0.16, fmVib: 16, fmRate: 5.2, fmDelay: 0.35, noise: 0.02 }),
  opLaser: sound('lead', 'Filo de neón', patch(2, 0.6, [
    op(1, 1, hold(0.004, 0.1)), op(1, 0.8, hold(0.004, 0.1), { vel: 0.4 }), op(1, 0.95, hold(0.004, 0.1), { fine: 11 }), op(3, 0.8, [0.004, 0.3, 0.88, 0.6, 0.8, 0.1], { vel: 0.5 }), op(1, 0.66, hold(0.004, 0.1)), op(2, 0.6, hold(0.004, 0.1)),
  ]), { release: 0.14, drive: 0.2, voices: 3, spread: 0.2, width: 0.8, cutoff: 9000 }),
  // Percussion and metallic hits
  opTambor: sound('hits', 'Tambor de arena', patch(5, 0.3, [
    op(1, 1, ring(0.5, 0.2)), op(1.5, 0.76, tick(0.08), { vel: 0.7 }), op(1.6, 0.85, ring(0.3, 0.2)), op(2.3, 0.7, tick(0.06)), hz(900, 0.7, tick(0.02), { wave: 'ruido' }), off,
  ], { pitch: { t: [0, 0.09, 0.01, 0], l: [9, 0, 0, 0] } }), { release: 0.25, width: 0.2, velSens: 0.6 }),
  opLatido: sound('hits', 'Latido de hierro', patch(1, 0.5, [
    op(0.5, 1, ring(0.7, 0.3)), op(0.71, 0.86, tick(0.2), { vel: 0.6 }), op(1.41, 0.88, ring(0.35, 0.3)), op(2.77, 0.84, tick(0.15)), op(5.1, 0.7, tick(0.08)), op(1, 0.7, tick(0.05)),
  ], { pitch: { t: [0, 0.12, 0.01, 0], l: [12, 0, 0, 0] } }), { release: 0.35, drive: 0.35, width: 0.3 }),
  opChatarra: sound('hits', 'Chatarra afinada', patch(18, 0.6, [
    op(1, 1, ring(1.6, 0.6)), op(3.73, 0.84, ring(0.8, 0.5)), op(5.19, 0.8, ring(0.5, 0.5)), op(1.87, 0.82, ring(1, 0.5)), op(7.31, 0.7, tick(0.3)), op(2.63, 0.68, tick(0.2)),
  ]), { release: 0.8, width: 0.6 }),
  opGolpeAnillo: sound('hits', 'Anillo de acero', patch(25, 0.2, [
    op(1, 0.98, ring(2.6, 1)), op(2.32, 0.9, ring(2, 1)), op(4.25, 0.86, ring(1.4, 1)), op(3.17, 0.84, ring(1.2, 1)), op(6.63, 0.8, ring(0.7, 0.8)), op(1.53, 0.78, ring(0.6, 0.6), { vel: 0.5 }),
  ]), { release: 1.2, width: 0.8, voices: 2, spread: 0.25 }),
  opMetralla: sound('hits', 'Chispa industrial', patch(16, 0.75, [
    op(1, 1, ring(0.4, 0.15)), op(1.5, 0.88, tick(0.2)), op(3.3, 0.86, tick(0.15)), op(9, 0.75, tick(0.1), { wave: 'ruido' }), op(2.1, 0.84, tick(0.12)), op(4.7, 0.9, tick(0.08)),
  ], { pitch: { t: [0, 0.06, 0.01, 0], l: [7, 0, 0, 0] } }), { release: 0.2, drive: 0.3, width: 0.4 }),
};

// ---------- invented patches ----------

const SHAPES = {
  // family: [algorithms, ratios of the heard operators, ratios of the modulators, length of the modulators]
  bass: [[1, 2, 5, 16, 18], [1, 1, 0.5], [1, 1, 2, 3], [0.1, 0.9]],
  lead: [[2, 4, 7, 18, 22], [1, 1, 2], [1, 1, 2, 3], [0.3, 3]],
  brass: [[1, 3, 18, 22], [1, 1], [1, 1, 1, 2], [0.4, 3]],
  keys: [[5, 6, 5, 12], [1, 1, 1, 2], [1, 2, 3, 7, 14], [0.15, 1.6]],
  pluck: [[5, 7, 14, 21], [1, 1, 2, 3], [1, 2, 3, 5, 9], [0.04, 0.3]],
  bells: [[5, 19, 23, 28], [1, 2, 3.5, 1], [1.41, 2.76, 3.5, 5.4, 7.07], [0.5, 4]],
  pad: [[4, 11, 19, 24, 29], [1, 1, 2, 0.5], [1, 1, 2, 3], [2, 8]],
  hits: [[1, 9, 17, 18], [0.5, 1, 1], [0.71, 1.41, 2.3, 3.7, 6.1], [0.05, 1.2]],
};
/** Random patch of a family: tuned like its instruments, never a random matrix. */
export function inventPatch(cat, random = Math.random) {
  const [algorithms, heard, pushing, [short, long]] = SHAPES[cat] ?? SHAPES.lead;
  const among = (list) => list[Math.floor(random() * list.length)];
  const n = among(algorithms);
  const { carriers } = ALGORITHMS[n - 1];
  const sustained = ['bass', 'lead', 'brass', 'pad'].includes(cat);
  const slow = { pad: 0.6, brass: 0.05, lead: 0.02 }[cat] ?? 0.001;
  const ops = Array.from({ length: 6 }, (_, i) => {
    const fine = (random() * 2 - 1) * (cat === 'pad' ? 9 : 4);
    if (carriers.includes(i)) return op(among(heard), 0.9 + random() * 0.1, sustained ? hold(slow * (0.5 + random()), 0.3) : ring(cat === 'bells' ? 3 + random() * 5 : cat === 'keys' ? 2 + random() * 3 : 0.5 + random()), { fine, vel: 0.3, pan: carriers.length > 2 ? (random() * 2 - 1) * 0.6 : 0 });
    const d = short * (long / short) ** random();
    const stay = sustained ? 0.72 + random() * 0.2 : 0;
    return op(among(pushing), 0.62 + random() * 0.24, [slow * random() + 0.001, d * 0.4, Math.max(stay, 0.7), d, stay, 0.3], { fine, vel: 0.3 + random() * 0.5, rate: 0.3 });
  });
  return patch(n, random() * 0.55, ops);
}
