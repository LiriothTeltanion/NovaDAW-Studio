// Sound library of the app's own synthesizers, and the generator of new sounds.
import { engineDefaults, ENGINE_ENUMS, ENGINE_SPEC, SYNTHS } from './engines.js';
import { horizonteSounds, inventLayers } from './sounds-horizonte.js';
import { inventPatch, OPERADOR_PRESETS } from './sounds-operador.js';

/** Shorthand: a preset of one engine. `fx` and `mix` are optional insert effects and sends. */
const sound = (engine, cat, name, synth, extra = {}) => ({ name, cat, synth: { engine, ...synth }, ...extra });

export const NOVA_PRESETS = {
  // Neón
  neonHimno: sound('neon', 'lead', 'Himno de estadio', { voices: 7, spread: 0.55, cutoff: 6200, resonance: 0.8, envAmount: 0.25, filterDecay: 0.4, attack: 0.008, decay: 0.3, sustain: 0.8, release: 0.35, width: 0.95, sub: 0.15 }),
  neonAcorde: sound('neon', 'keys', 'Acordes de festival', { voices: 7, spread: 0.7, cutoff: 3600, resonance: 0.9, envAmount: 0.45, filterDecay: 0.22, attack: 0.004, decay: 0.28, sustain: 0.45, release: 0.22, width: 1 }),
  neonPluck: sound('neon', 'pluck', 'Pulso trance', { voices: 5, spread: 0.4, cutoff: 900, resonance: 2.4, envAmount: 0.65, filterDecay: 0.16, attack: 0.003, decay: 0.16, sustain: 0.12, release: 0.16, width: 0.85 }),
  neonCielo: sound('neon', 'pad', 'Cielo abierto', { voices: 7, spread: 0.85, cutoff: 1900, resonance: 0.7, envAmount: 0.12, filterDecay: 1.4, attack: 0.5, decay: 1, sustain: 0.85, release: 1.6, width: 1, lfoTarget: 'cutoff', lfoRate: 0.2, lfoDepth: 0.18 }),
  neonSucio: sound('neon', 'lead', 'Sirena sucia', { voices: 5, spread: 0.35, wave: 'square', cutoff: 2600, resonance: 3.5, envAmount: 0.35, drive: 0.55, attack: 0.004, decay: 0.2, sustain: 0.75, release: 0.12, width: 0.7, lfoTarget: 'pitch', lfoRate: 5.8, lfoDepth: 0.1 }),
  neonMetal: sound('neon', 'keys', 'Metales de sinte', { voices: 5, spread: 0.3, cutoff: 1100, resonance: 0.9, envAmount: 0.5, filterDecay: 0.5, attack: 0.03, decay: 0.4, sustain: 0.7, release: 0.18, width: 0.6 }),
  neonBajo: sound('neon', 'bass', 'Bajo ancho', { voices: 3, spread: 0.3, cutoff: 700, resonance: 2, envAmount: 0.4, filterDecay: 0.18, drive: 0.35, attack: 0.004, decay: 0.22, sustain: 0.6, release: 0.09, width: 0.35, sub: 0.6 }),
  // Grave
  graveLargo: sound('grave', 'bass', '808 largo', { punch: 0.55, punchTime: 0.045, glide: 0, grit: 0.25, drive: 0.25, cutoff: 2600, envAmount: 0, attack: 0.003, decay: 1.8, sustain: 0.35, release: 0.35, width: 0 }),
  graveDesliza: sound('grave', 'bass', '808 que desliza', { punch: 0.5, glide: 110, grit: 0.35, drive: 0.35, cutoff: 3200, envAmount: 0, attack: 0.003, decay: 1.4, sustain: 0.55, release: 0.12, width: 0 }),
  graveRoto: sound('grave', 'bass', '808 roto', { punch: 0.7, punchTime: 0.03, glide: 0, grit: 0.8, drive: 0.85, cutoff: 4200, envAmount: 0.05, attack: 0.002, decay: 0.9, sustain: 0.5, release: 0.12, width: 0 }),
  graveDembow: sound('grave', 'bass', 'Sub dembow', { punch: 0.3, punchTime: 0.03, glide: 40, grit: 0.2, drive: 0.2, cutoff: 1500, envAmount: 0, attack: 0.004, decay: 0.5, sustain: 0.6, release: 0.08, width: 0 }),
  graveDedos: sound('grave', 'bass', 'Bajo redondo', { punch: 0.12, punchTime: 0.015, glide: 0, grit: 0.75, drive: 0.15, cutoff: 900, resonance: 1.1, envAmount: 0.3, filterDecay: 0.2, attack: 0.004, decay: 0.7, sustain: 0.45, release: 0.08, width: 0 }),
  // Prisma
  prismaTeclas: sound('prisma', 'keys', 'Piano de cristal', { ratio: 1, index: 0.16, indexDecay: 0.9, indexHold: 0.25, ratio2: 14, mix2: 0.3, cutoff: 9000, envAmount: 0, attack: 0.002, decay: 1.6, sustain: 0.15, release: 0.35, width: 0.4, detune: 4, lfoTarget: 'pan', lfoRate: 3.8, lfoDepth: 0.18 }),
  prismaCampana: sound('prisma', 'bells', 'Campana digital', { ratio: 3.5, index: 0.22, indexDecay: 1.2, indexHold: 0.1, ratio2: 7, mix2: 0.25, cutoff: 12000, envAmount: 0, attack: 0.002, decay: 1.6, sustain: 0, release: 1.2, detune: 6, width: 0.5 }),
  prismaBajo: sound('prisma', 'bass', 'Bajo con mordida', { ratio: 1, index: 0.5, indexDecay: 0.18, indexHold: 0.25, ratio2: 2, mix2: 0.2, cutoff: 4200, envAmount: 0, drive: 0.25, attack: 0.002, decay: 0.3, sustain: 0.55, release: 0.07, detune: 0, width: 0, sub: 0.35 }),
  prismaTrompa: sound('prisma', 'lead', 'Trompeta de neón', { ratio: 1, index: 0.34, indexDecay: 0.12, indexHold: 0.8, ratio2: 1, mix2: 0, cutoff: 5200, envAmount: 0, attack: 0.035, decay: 0.2, sustain: 0.85, release: 0.1, detune: 7, width: 0.2, lfoTarget: 'pitch', lfoRate: 5.4, lfoDepth: 0.08 }),
  prismaFlauta: sound('prisma', 'lead', 'Flauta de aire', { ratio: 2, index: 0.05, indexDecay: 0.2, indexHold: 0.5, ratio2: 3, mix2: 0.06, noise: 0.06, cutoff: 5200, envAmount: 0, attack: 0.06, decay: 0.2, sustain: 0.9, release: 0.16, detune: 0, width: 0.1, lfoTarget: 'pitch', lfoRate: 5, lfoDepth: 0.12 }),
  prismaGota: sound('prisma', 'pluck', 'Gota', { ratio: 2, index: 0.3, indexDecay: 0.08, indexHold: 0, ratio2: 5, mix2: 0.2, cutoff: 8000, envAmount: 0, attack: 0.002, decay: 0.2, sustain: 0, release: 0.2, detune: 3, width: 0.5 }),
  // Pliegue
  pliegueVocal: sound('pliegue', 'lead', 'Voz que se abre', { table: 'voz', voices: 3, spread: 0.3, morph: 0.75, morphEnv: -0.7, morphTime: 0.35, cutoff: 7000, envAmount: 0, attack: 0.012, decay: 0.3, sustain: 0.8, release: 0.2, width: 0.6 }),
  pliegueNube: sound('pliegue', 'pad', 'Seda que gira', { table: 'hueco', voices: 5, spread: 0.5, morph: 0.25, morphEnv: 0.6, morphTime: 3, cutoff: 3200, envAmount: 0.05, attack: 0.6, decay: 1, sustain: 0.85, release: 1.8, width: 1, lfoTarget: 'cutoff', lfoRate: 0.15, lfoDepth: 0.2 }),
  pliegueSierra: sound('pliegue', 'bass', 'Sierra de metal', { table: 'metal', voices: 3, spread: 0.2, morph: 0.35, morphEnv: 0.6, morphTime: 0.15, cutoff: 2600, resonance: 1.5, envAmount: 0.2, drive: 0.6, attack: 0.003, decay: 0.2, sustain: 0.7, release: 0.06, width: 0.3, sub: 0.4 }),
  pliegueDigital: sound('pliegue', 'pluck', 'Arpegio digital', { table: 'digital', voices: 3, spread: 0.25, morph: 0.2, morphEnv: 0.7, morphTime: 0.14, cutoff: 6000, envAmount: 0.2, filterDecay: 0.1, attack: 0.002, decay: 0.18, sustain: 0.1, release: 0.16, width: 0.8 }),
  pliegueOrgano: sound('pliegue', 'keys', 'Órgano de medianoche', { table: 'tubos', voices: 1, spread: 0, morph: 0.7, morphEnv: 0.1, cutoff: 7000, envAmount: 0, attack: 0.006, decay: 0.1, sustain: 1, release: 0.07, width: 0.2, lfoTarget: 'amp', lfoRate: 6.4, lfoDepth: 0.16 }),
  // Madera
  maderaMarimba: sound('madera', 'pluck', 'Marimba', { material: 'marimba', hardness: 0.45, ring: 1.1, cutoff: 12000, envAmount: 0, attack: 0.003, decay: 1, sustain: 1, release: 0.4, width: 0.5 }),
  maderaVibrafono: sound('madera', 'bells', 'Vibráfono', { material: 'vibrafono', hardness: 0.35, ring: 0.9, tremRate: 4.6, cutoff: 12000, envAmount: 0, attack: 0.003, decay: 1, sustain: 1, release: 0.7, width: 0.5 }),
  maderaKalimba: sound('madera', 'pluck', 'Kalimba', { material: 'kalimba', hardness: 0.55, ring: 1.2, cutoff: 9000, envAmount: 0, attack: 0.003, decay: 1, sustain: 1, release: 0.6, width: 0.45 }),
  maderaPailas: sound('madera', 'pluck', 'Pailas de playa', { material: 'pailas', hardness: 0.5, ring: 0.9, cutoff: 9000, envAmount: 0, attack: 0.003, decay: 1, sustain: 1, release: 0.35, width: 0.5 }),
  maderaVidrio: sound('madera', 'bells', 'Copas de vidrio', { material: 'vidrio', hardness: 0.6, ring: 1.3, cutoff: 13000, envAmount: 0, attack: 0.003, decay: 1, sustain: 1, release: 1.2, width: 0.7 }),
  maderaCampana: sound('madera', 'bells', 'Campanas tubulares', { material: 'campana', hardness: 0.6, ring: 1, cutoff: 11000, envAmount: 0, attack: 0.003, decay: 1, sustain: 1, release: 1.6, width: 0.4 }),
  maderaBalafon: sound('madera', 'pluck', 'Balafón', { material: 'balafon', hardness: 0.75, ring: 1, cutoff: 9000, envAmount: 0, drive: 0.12, attack: 0.003, decay: 1, sustain: 1, release: 0.25, width: 0.5 }),
  // Niebla
  nieblaCoro: sound('niebla', 'pad', 'Coro lejano', { cloud: 'coro', blur: 0.35, color: 0.5, cutoff: 6000, envAmount: 0, attack: 0.35, decay: 0.5, sustain: 0.95, release: 1.4 }),
  nieblaCuerdas: sound('niebla', 'pad', 'Cuerdas de cine', { cloud: 'cuerdas', blur: 0.28, color: 0.45, cutoff: 7000, envAmount: 0.05, attack: 0.22, decay: 0.5, sustain: 0.95, release: 0.9 }),
  nieblaCristal: sound('niebla', 'pad', 'Aurora', { cloud: 'cristal', blur: 0.25, color: 0.55, cutoff: 9000, envAmount: 0, attack: 0.8, decay: 0.5, sustain: 0.95, release: 2.4 }),
  nieblaAbismo: sound('niebla', 'pad', 'Abismo', { cloud: 'abismo', blur: 0.6, color: 0.25, cutoff: 1800, envAmount: 0, drive: 0.2, attack: 1, decay: 0.5, sustain: 1, release: 2.6, lfoTarget: 'cutoff', lfoRate: 0.12, lfoDepth: 0.3 }),
  nieblaAire: sound('niebla', 'pad', 'Aire de amanecer', { cloud: 'aire', blur: 0.75, color: 0.6, cutoff: 9000, envAmount: 0, attack: 1.2, decay: 0.5, sustain: 1, release: 3 }),
  ...OPERADOR_PRESETS,
};
Object.assign(NOVA_PRESETS, horizonteSounds(NOVA_PRESETS));

/** Family of the sounds that already existed, for the browser. */
export const CLASSIC_CATS = {
  bassSynthwave: 'bass', bassDark: 'bass', bass808: 'bass', reese: 'bass', acid: 'bass', subPluck: 'bass', chug: 'bass', pluck: 'pluck', supersaw: 'lead', squareLead: 'lead', bells: 'bells', tremolo: 'guitar',
  keys: 'keys', padWarm: 'pad', padDark: 'pad', padGlass: 'pad', strings: 'pad', nylon: 'guitar', steel: 'guitar', guitarHigh: 'guitar', guitarLead: 'guitar', piano: 'keys', whistle: 'lead', toy: 'keys', organ: 'keys',
};
export const CATS = { bass: 'Bajos', lead: 'Leads', keys: 'Teclas y acordes', pluck: 'Plucks y arpegios', bells: 'Campanas', guitar: 'Guitarras', pad: 'Colchones y atmósferas', brass: 'Metales', hits: 'Golpes y texturas' };
/** Family that suits each kind of track. */
export const CAT_OF_KIND = { bass: 'bass', guitar: 'guitar', acoustic: 'guitar', keys: 'keys', arp: 'pluck', lead: 'lead', pad: 'pad', strings: 'pad', bells: 'bells' };

// ---------- generator ----------

/** Musical limits per family: [engines, { parameter: [from, to] }]. Everything else keeps its default. */
const RECIPES = {
  bass: [['grave', 'grave', 'prisma', 'pliegue', 'neon', 'operador'], { cutoff: [450, 3200], resonance: [0.7, 4], envAmount: [0.05, 0.5], filterDecay: [0.08, 0.3], drive: [0.1, 0.8], attack: [0.002, 0.008], decay: [0.2, 1.4], sustain: [0.35, 0.8], release: [0.05, 0.2], sub: [0.2, 0.6], width: [0, 0.25], ratio: [1, 2], index: [0.2, 0.6], spread: [0.05, 0.35] }],
  lead: [['neon', 'pliegue', 'prisma', 'neon', 'operador'], { cutoff: [2200, 9000], resonance: [0.6, 3], envAmount: [0.05, 0.4], filterDecay: [0.1, 0.5], drive: [0, 0.4], attack: [0.004, 0.05], decay: [0.15, 0.5], sustain: [0.6, 0.9], release: [0.1, 0.4], width: [0.3, 1], spread: [0.15, 0.65], ratio: [1, 3], index: [0.08, 0.4] }],
  keys: [['prisma', 'neon', 'pliegue', 'operador', 'operador'], { cutoff: [1800, 9000], resonance: [0.5, 1.6], envAmount: [0.05, 0.45], filterDecay: [0.15, 0.6], attack: [0.002, 0.02], decay: [0.4, 1.8], sustain: [0.1, 0.6], release: [0.15, 0.5], width: [0.3, 0.9], spread: [0.1, 0.6], ratio: [1, 4], index: [0.08, 0.35], mix2: [0, 0.4] }],
  pluck: [['madera', 'prisma', 'neon', 'pliegue', 'madera', 'operador'], { cutoff: [1200, 10000], resonance: [0.7, 3], envAmount: [0.2, 0.7], filterDecay: [0.06, 0.25], attack: [0.002, 0.004], decay: [0.1, 0.4], sustain: [0, 0.15], release: [0.12, 0.6], width: [0.4, 0.9], spread: [0.1, 0.5], ratio: [1, 6], index: [0.1, 0.4], hardness: [0.3, 0.8], ring: [0.6, 1.8] }],
  bells: [['madera', 'prisma', 'operador'], { cutoff: [7000, 13000], envAmount: [0, 0.1], attack: [0.002, 0.004], decay: [0.8, 2], sustain: [0, 0.05], release: [0.6, 2], width: [0.3, 0.8], ratio: [1.4, 7], index: [0.1, 0.3], mix2: [0, 0.4], hardness: [0.3, 0.8], ring: [0.8, 2], tremRate: [0, 6] }],
  pad: [['niebla', 'neon', 'pliegue', 'niebla', 'operador', 'horizonte', 'horizonte'], { cutoff: [900, 7000], resonance: [0.5, 1.4], envAmount: [0, 0.15], attack: [0.3, 1.5], decay: [0.6, 1.4], sustain: [0.8, 1], release: [1, 3], width: [0.8, 1], spread: [0.4, 0.9], blur: [0.15, 0.8], color: [0.2, 0.75], lfoRate: [0.08, 0.5], lfoDepth: [0, 0.3], morphTime: [1, 4] }],
  brass: [['operador', 'neon', 'operador'], { cutoff: [1800, 7000], resonance: [0.6, 1.6], envAmount: [0.15, 0.5], filterDecay: [0.3, 1], drive: [0, 0.25], attack: [0.02, 0.09], decay: [0.3, 0.7], sustain: [0.75, 0.95], release: [0.1, 0.3], width: [0.3, 0.8], spread: [0.15, 0.5] }],
  hits: [['operador', 'operador', 'horizonte'], { cutoff: [2500, 12000], resonance: [0.6, 2], envAmount: [0, 0.3], filterDecay: [0.2, 1.2], drive: [0.1, 0.6], attack: [0.002, 0.004], decay: [0.8, 2], sustain: [0, 0.1], release: [0.6, 2.5], sub: [0, 0.5], width: [0.5, 1] }],
};
RECIPES.guitar = RECIPES.pluck;
const FREE = { morph: 1, morphEnv: 1, punch: 1, grit: 1, ratio2: 1, indexDecay: 1, indexHold: 1, voices: 1 };

/** New sound of a family. `random` returns 0…1; the caller balances its loudness afterwards. */
export function inventSound(cat, random = Math.random, only = null) {
  const [engines, limits] = RECIPES[cat] ?? RECIPES.lead;
  const engine = only ?? engines[Math.floor(random() * engines.length)];
  const s = { engine, ...engineDefaults(engine) };
  for (const [key, [a, b]] of Object.entries(limits)) {
    const x = random();
    // Times and frequencies are spread evenly to the ear, not to the number.
    s[key] = a > 0 && b / a > 4 ? a * (b / a) ** x : a + (b - a) * x;
  }
  for (const [key, [min, max]] of Object.entries(ENGINE_SPEC[engine] ?? {})) if (FREE[key] && !limits[key]) s[key] = min + (max - min) * random();
  for (const [key, values] of Object.entries(ENGINE_ENUMS[engine] ?? {})) s[key] = values[Math.floor(random() * values.length)];
  if (engine === 'prisma') {
    // Whole and half ratios sound in tune; only bells want the odd ones.
    const grid = cat === 'bells' ? 10 : 1;
    s.ratio = Math.max(0.5, Math.round(s.ratio * grid) / grid);
    s.ratio2 = Math.round(s.ratio2);
  }
  if (engine === 'operador') Object.assign(s, { fm: inventPatch(cat, random), sub: cat === 'bass' ? s.sub : 0, voices: cat === 'pad' ? 3 : 1, spread: 0.3, fmRate: 5, fmDelay: 0.4, fmVib: ['lead', 'brass'].includes(cat) ? random() * 14 : 0, fmTrem: 0 });
  if (engine === 'horizonte') Object.assign(s, { hz: inventLayers(cat, NOVA_PRESETS, random), orbitSize: random() * 0.7, orbitRate: 0.04 + random() * 0.2, motion: 1, entry: 1 });
  if (engine === 'madera') Object.assign(s, { sustain: 1, tremRate: random() < 0.3 ? 3 + random() * 3 : 0 });
  if (cat === 'bass') { s.glide = random() < 0.35 ? 40 + random() * 120 : 0; s.punch = 0.1 + random() * 0.6; }
  if (['lead', 'pad'].includes(cat)) Object.assign(s, { lfoTarget: cat === 'lead' ? 'pitch' : 'cutoff', lfoRate: cat === 'lead' ? 4.8 + random() * 1.4 : s.lfoRate, lfoDepth: cat === 'lead' ? random() * 0.12 : s.lfoDepth });
  return s;
}

const FIRST = { bass: ['Sub', 'Bajo', 'Motor', 'Raíz'], lead: ['Rayo', 'Grito', 'Señal', 'Faro'], keys: ['Teclas', 'Acorde', 'Techo', 'Ventana'], pluck: ['Chispa', 'Gota', 'Pulso', 'Paso'], bells: ['Campana', 'Eco', 'Estrella', 'Copa'], pad: ['Marea', 'Bruma', 'Horizonte', 'Desierto'], brass: ['Fanfarria', 'Viento', 'Desfile', 'Trompa'], hits: ['Golpe', 'Trueno', 'Portazo', 'Derrumbe'] };
const SECOND = ['de sal', 'de cobre', 'de noche', 'del Néguev', 'sin sueño', 'de papel', 'con óxido', 'de abril', 'a contraluz', 'de tormenta', 'de imán', 'de otra vida', 'en azul', 'de medianoche', 'con fiebre', 'de satélite'];
export function inventName(cat, random = Math.random) {
  const first = FIRST[cat === 'guitar' ? 'pluck' : cat] ?? FIRST.lead;
  return `${first[Math.floor(random() * first.length)]} ${SECOND[Math.floor(random() * SECOND.length)]}`;
}

/** Name of the synthesizer behind a preset, for lists. */
export const makerOf = (preset) => Object.values(SYNTHS).find((s) => s.engine === (preset.synth.engine ?? 'subtractive'))?.name ?? '';
