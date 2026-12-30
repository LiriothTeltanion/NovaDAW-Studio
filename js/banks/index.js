// Every bank of the second engine, with its measured levels.
import clasico from './clasico.js';
import cuerda from './cuerda.js';
import garganta from './garganta.js';
import generos from './generos.js';
import grave from './grave.js';
import horizonte from './horizonte.js';
import { BANK_LEVELS, BANK_OUT } from './levels.js';
import madera from './madera.js';
import neon from './neon.js';
import niebla from './niebla.js';
import operador from './operador.js';
import pliegue from './pliegue.js';
import prisma from './prisma.js';
import valvula from './valvula.js';

export const BANKS = { ...neon, ...grave, ...prisma, ...pliegue, ...madera, ...valvula, ...cuerda, ...niebla, ...clasico, ...operador, ...horizonte, ...generos };
for (const [id, sound] of Object.entries(BANKS)) {
  sound.synth.level = BANK_LEVELS[id] ?? 1;
  if (BANK_OUT[id]) (sound.synth.craft.fx ??= {}).out = BANK_OUT[id];
}
/** Voices only sing on voice tracks, so they are listed apart. */
export const VOICES = garganta;
for (const [id, sound] of Object.entries(VOICES)) sound.synth.level = BANK_LEVELS[id] ?? 1;
