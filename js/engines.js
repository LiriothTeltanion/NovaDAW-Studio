// The app's own synthesizers: what each one is, which controls it has and what its macros do.
// Pure data, shared by the project model, the audio engine and the sound panel.
import { ORBIT_SHAPES, SYNC_IDS } from './horizonte.js';
import { LFO_SHAPES } from './operador.js';

export const TABLES = ['sierra', 'hueco', 'voz', 'metal', 'digital', 'tubos'];
export const MATERIALS = ['marimba', 'vibrafono', 'kalimba', 'pailas', 'vidrio', 'campana', 'balafon'];
export const CLOUDS = ['coro', 'cuerdas', 'cristal', 'abismo', 'aire'];

/** Controls that only exist on one engine: [min, max, default]. */
export const ENGINE_SPEC = {
  neon: { voices: [1, 7, 7], spread: [0, 1, 0.5] },
  pliegue: { voices: [1, 5, 3], spread: [0, 1, 0.35], morph: [0, 1, 0.3], morphEnv: [-1, 1, 0.4], morphTime: [0.02, 4, 0.6] },
  grave: { punch: [0, 1, 0.5], punchTime: [0.01, 0.2, 0.045], glide: [0, 400, 0], grit: [0, 1, 0.3] },
  prisma: { ratio: [0.25, 14, 2], index: [0, 1, 0.35], indexDecay: [0.02, 4, 0.5], indexHold: [0, 1, 0.3], ratio2: [0.25, 16, 7], mix2: [0, 1, 0] },
  madera: { hardness: [0, 1, 0.5], ring: [0.2, 3, 1], tremRate: [0, 9, 0] },
  niebla: { blur: [0, 1, 0.4], color: [0, 1, 0.5] },
  // The operators of «Operador» and the layers of «Horizonte» are structured: operador.js, horizonte.js.
  operador: { fmIndex: [0, 2, 1], fmFeedback: [0, 2, 1], fmMetal: [0, 1, 0], fmTime: [0.1, 4, 1], voices: [1, 5, 1], spread: [0, 1, 0], fmRate: [0.05, 40, 5], fmDelay: [0, 4, 0], fmVib: [0, 400, 0], fmTrem: [0, 1, 0] },
  horizonte: { orbitX: [-1, 1, 0], orbitY: [-1, 1, 0], orbitSize: [0, 1, 0], orbitRate: [0.01, 8, 0.1], motion: [0, 2, 1], entry: [0, 2, 1] },
  // Recorded instruments. body and air in dB, start in seconds, drift in cents.
  library: { double: [0, 1, 0], seccion: [0, 1, 0], legato: [0, 1, 0], fraseo: [0, 1, 0], start: [0, 0.3, 0], body: [-15, 15, 0], air: [-15, 15, 0], drift: [0, 30, 3] },
};
export const ENGINE_ENUMS = { pliegue: { table: TABLES }, madera: { material: MATERIALS }, niebla: { cloud: CLOUDS }, operador: { fmWave: LFO_SHAPES }, horizonte: { orbitShape: ORBIT_SHAPES, orbitSync: SYNC_IDS } };

export const engineDefaults = (engine) => ({
  ...Object.fromEntries(Object.entries(ENGINE_SPEC[engine] ?? {}).map(([k, v]) => [k, v[2]])),
  ...Object.fromEntries(Object.entries(ENGINE_ENUMS[engine] ?? {}).map(([k, v]) => [k, v[0]])),
});

/**
 * Instruments shown in the sound browser. `macros` are the four big controls:
 * [label, [parameter, value at 0, value at 1, curve]…]
 */
export const SYNTHS = {
  operador: { name: 'Operador', art: 'operador', color: '#ff9f5a', first: 'opSuitcase', desc: 'Seis operadores FM que se empujan entre sí: pianos eléctricos, bajos, metales y campanas.' },
  horizonte: { name: 'Horizonte', art: 'horizonte', color: '#8fb4ff', first: 'hzAmanecer', desc: 'Cuatro sonidos en capas que giran y se funden. Para paisajes de cine y teclas híbridas.' },
  sonoteca: { name: 'Sonoteca', art: 'sonoteca', color: '#ffd37a', first: 'lib:violines', engine: 'library', desc: 'Instrumentos grabados nota a nota: orquesta, guitarras, bajos, pianos y percusión.' },
  neon: { name: 'Neón', art: 'neon', color: '#3ef0ff', first: 'neonHimno', desc: 'Hasta siete ondas abiertas en estéreo. Leads de estadio, acordes trance y colchones anchos.' },
  grave: { name: 'Grave', art: 'grave', color: '#a06bff', first: 'graveLargo', desc: '808 con golpe, saturación y deslizamiento entre notas.' },
  prisma: { name: 'Prisma', art: 'prisma', color: '#7fd4ff', first: 'prismaTeclas', desc: 'Síntesis FM: pianos eléctricos, cristal, metales y bajos con mordida.' },
  pliegue: { name: 'Pliegue', art: 'pliegue', color: '#48e5c2', first: 'pliegueVocal', desc: 'Tablas de onda que se transforman mientras suena la nota.' },
  madera: { name: 'Madera', art: 'madera', color: '#ffb35c', first: 'maderaMarimba', desc: 'Láminas, pailas, kalimba y campanas por modelado físico.' },
  valvula: { name: 'Válvula', art: 'valvula', color: '#ff7ab8', first: 'guitarHigh', engine: 'guitar', desc: 'Guitarra eléctrica con palm mute y amplificador.' },
  cuerda: { name: 'Cuerda', art: 'cuerda', color: '#e8a37a', first: 'steel', engine: 'pluck', desc: 'Guitarras acústicas de acero y nailon, cuerda a cuerda.' },
  niebla: { name: 'Niebla', art: 'niebla', color: '#c79bff', first: 'nieblaCoro', desc: 'Nubes de armónicos: coros, cuerdas de cine y atmósferas sin fin.' },
  clasico: { name: 'Clásico', art: 'clasico', color: '#7b8cff', first: 'squareLead', engine: 'subtractive', desc: 'Dos osciladores, subgrave, ruido y filtro. El de siempre.' },
  garganta: { name: 'Garganta', art: 'garganta', color: '#7dffa8', first: null, engine: 'vocal', desc: 'La voz guía que canta tus sílabas.' },
  muestra: { name: 'Tu sonido', art: null, color: '#a8c4d9', first: null, engine: 'sampler', desc: 'Cualquier audio tuyo convertido en instrumento.' },
};
for (const [id, s] of Object.entries(SYNTHS)) s.engine ??= id;
export const synthOfEngine = (engine = 'subtractive') => Object.keys(SYNTHS).find((id) => SYNTHS[id].engine === engine) ?? 'clasico';
