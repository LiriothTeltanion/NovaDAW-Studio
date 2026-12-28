// Every bank of the second engine, with its measured levels.
import { BANK_LEVELS } from './levels.js';
import grave from './grave.js';
import neon from './neon.js';

export const BANKS = { ...neon, ...grave };
for (const [id, sound] of Object.entries(BANKS)) sound.synth.level = BANK_LEVELS[id] ?? 1;
