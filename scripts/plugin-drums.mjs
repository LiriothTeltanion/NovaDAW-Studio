// Writes the kits, styles and grooves of the app in the plain format that the VST3 «Nova Batería» reads.
import { KIT_STYLES } from '../js/drumkit.js';
import { buildGroove, GROOVES } from '../js/grooves.js';

/** Kits that the plugin carries, in the order of its list: file, name, description. */
export const KITS = [
  ['bateria-estudio', 'Estudio'], ['bateria-oxido', 'Óxido'], ['bateria-salvaje', 'Salvaje'], ['bateria-marcha', 'Marcha'], ['bateria-forja', 'Forja'], ['bateria-cripta', 'Cripta'],
];
/** [id, name, description, settings of every piece, what changes in some] — the same models as js/audio/instruments.js. */
export const MACHINES = [
  ['urbana', 'Urbana', 'Dembow y perreo: bombo redondo con fondo extra y caja seca.', { model: 'urbano' }, { kick: { fondo: 0.35, ataque: 0.2 }, snare: { ataque: 0.25 } }],
  ['trap808', 'Trap 808', 'Bombo largo, caja con chasquido y charles diminutos.', { model: 'trap' }, { kick: { decay: 1.35 } }],
  ['neon80', 'Neón 80', 'La máquina de los ochenta, con la caja cortada en seco.', { model: 'retro80' }, {}],
  ['almacen', 'Almacén', 'Bombo de club empujado y platos metálicos.', { model: 'club' }, { kick: { drive: 0.25 } }],
  ['circuito', 'Circuito', 'Caja de ritmos analógica, dulce y simple.', { model: 'analog' }, { kick: { decay: 1.3 } }],
  ['cinta', 'Cinta', 'Muestras viejas pasadas por cinta: opacas y con grano.', { model: 'lofi' }, {}],
];
const MACHINE = { urbano: 'Urbana', trap: 'Trap 808', retro80: 'Neón 80', club: 'Almacén', analog: 'Circuito', lofi: 'Cinta' };
const FAMILY = {
  'Metal extremo': ['death', 'blast', 'ventisca', 'grindcore', 'deathcore', 'cripta', 'aurora', 'losa'], Metal: ['metal', 'derrumbe', 'forja', 'precision', 'thrash', 'sinfonico', 'industrial'],
  'Post-metal y niebla': ['niebla', 'cordillera', 'shoegaze'], Rock: ['natural', 'arena', 'noventas', 'emo', 'garage', 'indie', 'seca', 'calida'], Pop: ['popradio', 'altpop', 'kpop', 'synthpop', 'autopista', 'disco', 'funk', 'rnb'],
  Urbano: ['perreo', 'reggaeton', 'dembow', 'trap', 'drill', 'phonk', 'afro'], 'Jazz y cine': ['jazz', 'lofi', 'orquestal', 'marcial'], Club: ['techno', 'hardclub', 'ochentas', 'maquina'],
};
const CHANNELS = ['kick', 'snare', 'hat', 'tom', 'crash', 'perc'];
const clean = (v) => String(Math.round(v * 1e4) / 1e4);
const limit = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** One style as a line of the plugin: id|name|family|tags|settings|picture,color. */
export function styleLine(style, trims = {}) {
  const family = Object.entries(FAMILY).find(([, ids]) => ids.includes(style.id))?.[0];
  if (!family) return null; // all latin percussion: its pieces are the hand percussion of every kit
  const { all, pieces = {} } = style;
  const kit = KITS.find(([id]) => id === all.kit && style.rest !== 'trap')?.[1] ?? MACHINE[style.rest ?? all.model];
  const of = (kind) => ({ ...all, ...pieces[kind] });
  const wet = Math.max(all.reverb ?? 0, ...CHANNELS.map((k) => of(k).reverb ?? 0));
  const out = { cerca: all.cerca ?? 1, aire: all.aire ?? 0.75, sala: all.simulada ?? all.sala ?? 0.35, aplaste: (all.aplaste ?? 0) * 0.55, corte: all.corte ?? 0, glue: all.comp ?? 0, drive: limit((all.drive ?? 0) + (all.crush ?? 0) * 0.5, 0, 1), reverb: wet, human: limit(0.35 + (all.vivo ?? 0) * 0.35 + (all.force ?? 0), 0, 1), adjust: trims[style.id] ?? 0 };
  if (wet) out.size = wet > 0.35 ? 2.6 : 1.5;
  CHANNELS.forEach((kind, i) => {
    const x = of(kind);
    const n = i + 1;
    if (x.tune) out[`tune${n}`] = limit(x.tune, -12, 12);
    if ((x.decay ?? 1) !== 1) out[`decay${n}`] = limit(x.decay, 0.1, 1.6);
    if ((x.tone ?? 0.5) !== 0.5) out[`tone${n}`] = limit((x.tone - 0.5) * 2, -1, 1);
    if (x.ataque) out[`hit${n}`] = limit(x.ataque, 0, 1);
    if (x.fondo) out[`body${n}`] = limit(x.fondo, 0, 1);
    const space = wet ? (x.reverb ?? 0) / wet : (x.simulada ?? x.sala ?? 0.35) / Math.max(0.05, all.simulada ?? all.sala ?? 0.35);
    if (Math.abs(space - 1) > 0.05) out[`send${n}`] = limit(space, 0, 2);
  });
  return [style.id, style.name, family, style.desc.replace(/[|\n]/g, ' '), [`kit=${kit}`, ...Object.entries(out).map(([k, v]) => `${k}=${clean(v)}`)].join(';'), `${style.art},${style.color}`].join('|');
}
export function allStyles(trims) {
  const order = Object.values(FAMILY).flat();
  return [...KIT_STYLES].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map((s) => styleLine(s, trims)).filter(Boolean);
}

const KEYS = { kick: 36, snare: 38, clap: 39, rim: 37, hat: 42, openhat: 46, ride: 51, crash: 49, tom: 45, perc: 70, cowbell: 56 };
const TOMS = { 4: 48, 0: 45, '-5': 43 };
/** Hits of a groove as «quarter,key,strength;…». Bass drums that come too close are shared between both feet. */
export function grooveHits(id, options) {
  const { lanes } = buildGroove(id, { bars: 2, intensity: 0.8, ...options });
  const hits = [];
  for (const [kind, list] of Object.entries(lanes)) for (const h of list) for (let r = 0; r < h.roll; r++) hits.push([(h.step + h.shift + r / h.roll) / 4, kind === 'tom' ? TOMS[h.tune] ?? 45 : KEYS[kind], h.v * (r ? 0.86 : 1), kind]);
  hits.sort((a, b) => a[0] - b[0]);
  let last = -9;
  let left = false;
  for (const h of hits) if (h[3] === 'kick') { left = h[0] - last < 0.3 && !left; if (left) h[1] = 35; last = h[0]; }
  return hits.map(([t, key, v]) => `${clean(Math.max(0, t))},${key},${clean(limit(v, 0.05, 1))}`).join(';');
}
/** id|name|family|description|from bpm|to bpm|quarters|plain|varied|busy|with a fill */
export const allGrooves = () => GROOVES.map((g) => [g.id, g.name, g.family, g.desc.replace(/[|\n]/g, ' '), ...g.bpm, 8, grooveHits(g.id, { complexity: 0.3 }), grooveHits(g.id, { complexity: 0.55 }), grooveHits(g.id, { complexity: 0.85 }), grooveHits(g.id, { complexity: 0.55, fill: true })].join('|'));
