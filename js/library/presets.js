// Sounds made with the recorded instruments: one per instrument, plus finished settings for common jobs.
import { CATALOG, FAMILIES } from './bank.js';
import { LIBRARY_LEVELS } from './levels.js';

/** What every recorded instrument starts from: open filter, natural decay, clear response to strength. */
const BASE = { engine: 'library', cutoff: 14000, resonance: 0.7, envAmount: 0, drive: 0, attack: 0.003, decay: 0.5, sustain: 1, release: 0.2, velSens: 0.8, lfoDepth: 0, level: 1 };

export const libraryPreset = (entry) => ({ name: entry.name, cat: entry.family, synth: { ...BASE, lib: entry.id, art: entry.arts[0]?.id ?? 'normal', ...entry.set } });

/** [id, name, family, instrument, articulation, settings, amplifier] */
const MADE = [
  ['cuerdas-epicas', 'Violines épicos', 'cuerdas', 'violines', 'largo', { double: 0.9, body: 3, air: 2, attack: 0.05, release: 0.6 }],
  ['cuerdas-lejanas', 'Violines lejanos', 'cuerdas', 'violines', 'largo', { double: 0.7, attack: 0.7, cutoff: 3200, release: 1.6, velSens: 0.4 }],
  ['cuerdas-misterio', 'Trémolo de misterio', 'cuerdas', 'violines', 'tremolo', { double: 0.6, attack: 0.25, cutoff: 5200, release: 0.9 }],
  ['violines-seccion', 'Violines de sección', 'cuerdas', 'violines', 'largo', { seccion: 0.7, fraseo: 0.8, attack: 0.045, release: 0.45, air: 1 }],
  ['violas-seccion', 'Violas de terciopelo', 'cuerdas', 'violas', 'largo', { seccion: 0.6, fraseo: 0.8, attack: 0.06, release: 0.5, body: 2 }],
  ['chelos-seccion', 'Chelos que respiran', 'cuerdas', 'chelos', 'largo', { seccion: 0.6, fraseo: 0.9, attack: 0.05, release: 0.5, body: 2 }],
  ['violin-solista', 'Violín solista', 'cuerdas', 'violin', 'largo', { fraseo: 1, attack: 0.035, release: 0.3 }],
  ['trompas-seccion', 'Trompas de horizonte', 'metales', 'trompa', 'largo', { seccion: 0.5, fraseo: 0.7, attack: 0.03, body: 2, release: 0.35 }],
  ['trombones-seccion', 'Coro de trombones', 'metales', 'trombon', 'largo', { seccion: 0.5, fraseo: 0.7, attack: 0.03, release: 0.3 }],
  ['clarinete-frase', 'Clarinete que canta', 'maderas', 'clarinete', 'largo', { fraseo: 1, attack: 0.03, release: 0.22 }],
  ['erhu-frase', 'Erhu de la bruma', 'mundo', 'erhu', 'largo', { fraseo: 1, attack: 0.04, release: 0.5, cutoff: 9000 }],
  ['pizz-travieso', 'Pizzicato travieso', 'cuerdas', 'violines', 'pizz', { double: 0.35, air: 3 }],
  ['ostinato', 'Ostinato de chelos', 'cuerdas', 'chelos', 'corto', { double: 0.6, body: 3, air: 2, release: 0.15 }],
  ['chelo-ligado', 'Chelo ligado', 'cuerdas', 'chelo', 'largo', { legato: 0.7, attack: 0.04 }],
  ['violin-ligado', 'Violín ligado', 'cuerdas', 'violin', 'largo', { legato: 0.7, lfoTarget: 'pitch', lfoRate: 5.3, lfoDepth: 0.15 }],
  ['metales-anchos', 'Trompas de estadio', 'metales', 'trompa', 'largo', { double: 0.9, body: 3, attack: 0.03 }],
  ['metales-golpe', 'Golpe de metales', 'metales', 'trompeta', 'corto', { double: 0.8, air: 3, drive: 0.12 }],
  ['trompeta-noche', 'Trompeta de madrugada', 'metales', 'trompeta', 'harmon', { legato: 0.4, cutoff: 6000 }],
  ['sax-noche', 'Saxo de noche', 'maderas', 'saxo', 'largo', { legato: 0.6, cutoff: 7500, body: 2 }],
  ['sax-gancho', 'Saxo de estribillo', 'maderas', 'saxo-alto', 'largo', { double: 0.5, air: 4, drive: 0.15 }],
  ['flauta-lofi', 'Flauta de cinta', 'maderas', 'flauta', 'largo', { cutoff: 2800, drive: 0.2, lfoTarget: 'pitch', lfoRate: 0.8, lfoDepth: 0.25, lfoWave: 'sine' }],
  ['piano-fieltro', 'Piano de fieltro', 'teclas', 'piano-vertical', 'normal', { cutoff: 1700, body: 3, velSens: 0.6, release: 0.6 }],
  ['piano-pop', 'Piano pop brillante', 'teclas', 'piano', 'normal', { air: 5, body: -2, velSens: 0.6 }],
  ['piano-cinta', 'Piano en cinta', 'teclas', 'piano', 'normal', { cutoff: 3000, drive: 0.25, lfoTarget: 'pitch', lfoRate: 0.7, lfoDepth: 0.22, lfoWave: 'sine', body: 2 }],
  ['gtr-limpia-doble', 'Limpia doblada', 'guitarras', 'solida', 'abierta', { double: 0.85, air: 4, body: -2 }],
  ['gtr-cristal', 'Arpegio de cristal', 'guitarras', 'semihueca-brillante', 'abierta', { double: 0.5, air: 6, body: -3, release: 0.4 }],
  ['gtr-crujido', 'Rock crujiente', 'guitarras', 'semihueca-brillante', 'abierta', { double: 0.6, release: 0.08 }, 0.4],
  ['gtr-muro', 'Muro de metal', 'guitarras', 'solida', 'abierta', { double: 1, body: -4, release: 0.05, velSens: 0.35 }, 0.85],
  ['gtr-solista', 'Solista que canta', 'guitarras', 'solida', 'abierta', { legato: 0.7, velSens: 0.3, release: 0.15, lfoTarget: 'pitch', lfoRate: 5.4, lfoDepth: 0.18 }, 0.75],
  ['gtr-tremolo', 'Trémolo de desierto', 'guitarras', 'semihueca-brillante', 'abierta', { lfoTarget: 'amp', lfoRate: 6, lfoDepth: 0.8, release: 0.5, air: 2 }],
  ['gtr-lofi', 'Guitarra de cuarto', 'guitarras', 'hueca-oscura', 'abierta', { cutoff: 2600, drive: 0.15, body: 2, release: 0.3 }],
  ['gtr-apagada', 'Pulso apagado', 'guitarras', 'solida', 'abierta', { release: 0.03, decay: 0.12, sustain: 0.05, cutoff: 4200, double: 0.6 }],
  ['gtr-caja', 'Acústica íntima', 'guitarras', 'arpa-jazz', 'microfono', { air: 3, body: 1, release: 0.35 }],
  ['bajo-metal', 'Bajo de acero', 'bajos', 'bajo-rugido', 'sucio', { body: 2, air: 3, drive: 0.25, velSens: 0.4 }, 0.2],
  ['bajo-slap', 'Bajo saltarín', 'bajos', 'bajo-moderno', 'dedos', { air: 6, body: 2, decay: 0.3, sustain: 0.4 }],
  ['bajo-dub', 'Bajo dub', 'bajos', 'bajo-clasico', 'dedos', { cutoff: 700, body: 5, release: 0.15 }],
  ['vibes-sueno', 'Vibráfono de sueño', 'laminas', 'vibrafono', 'blanda', { lfoTarget: 'amp', lfoRate: 4.5, lfoDepth: 0.6, release: 2.2 }],
  ['caja-musica', 'Caja de música', 'laminas', 'glockenspiel', 'normal', { cutoff: 7000, body: -6, release: 1.8, velSens: 0.4 }],
];

export const LIBRARY_PRESETS = Object.fromEntries(CATALOG.filter((x) => x.kind !== 'drum').map((x) => [`lib:${x.id}`, libraryPreset(x)]));
for (const [id, name, cat, lib, art, set, amp] of MADE) {
  const entry = CATALOG.find((x) => x.id === lib);
  if (entry) LIBRARY_PRESETS[`lib-${id}`] = { name, cat, made: true, synth: { ...libraryPreset(entry).synth, art, ...set }, ...(amp ? { fx: { amp } } : {}) };
}
for (const [id, preset] of Object.entries(LIBRARY_PRESETS)) preset.synth.level = LIBRARY_LEVELS[id] ?? 1;
export { FAMILIES };
