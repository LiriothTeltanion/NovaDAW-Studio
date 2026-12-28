// The layered engine: reads what the song says and how it moves, picks one option for every layer that gets along with the others,
// and paints them. Composition × place × drawings × print × ground × light × wear × frame × title shape × colours × letters.
import { keyLabel } from '../theory.js';
import { rngFrom } from '../rand.js';
import { clamp } from '../util.js';
import { LAYOUT_IDS, LAYOUTS } from './layouts.js';
import { FRAMES, LIGHT_BLEND, LIGHTS, SCENES, STYLES, TEXTURES } from './mix-paint.js';
import { mixHex, TAU } from './paint.js';
import { contrast, luminance, PALETTES, palettesFor, rgbOf, toOklch } from './palette.js';
import { named, placeNamed } from './names.js';
import { MATERIALS } from './solid.js';
import { symbolGroups, SYMBOLS } from './symbols.js';
import { FEELINGS, THEMES, themesFor } from './themes.js';

export const GROUNDS = { oscuro: 'Fondo oscuro', claro: 'Fondo claro', color: 'Fondo de color' };
export const SENSES = { literal: 'Literal', metafora: 'Metáfora', abstracta: 'Abstracta' };
export const SHAPES = { recto: 'Recto', arco: 'En arco', onda: 'En onda', corte: 'Cortado', eco: 'Con ecos', escalera: 'En escalera', lado: 'De lado', tejido: 'Entre el dibujo' };
/** Layers a person can change, lock or draw by lot, in the order they are chosen. */
export const LAYERS = { sense: 'Sentido', layout: 'Composición', symbols: 'Dibujos', scene: 'Lugar', ground: 'Fondo', style: 'Impresión', light: 'Luz', texture: 'Textura', frame: 'Marco', shape: 'Forma del título' };
/** Options of a layer for a menu: [[id, name]]. */
export const optionsOf = (layer) => Object.entries(FIELDS[layer]).map(([id, x]) => [id, typeof x === 'string' ? x : x[0]]);
const LETTER = { literal: 'l', metafora: 'm', abstracta: 'a' };
const FIELDS = { layout: LAYOUTS, scene: SCENES, style: STYLES, ground: GROUNDS, light: LIGHTS, texture: TEXTURES, frame: FRAMES, shape: SHAPES, sense: SENSES };

/** Reads the layers of a cover; anything unknown goes back to a plain option. */
export function normalizeMix(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const x = {};
  for (const [k, map] of Object.entries(FIELDS)) x[k] = Object.hasOwn(map, raw[k]) ? raw[k] : Object.keys(map)[0];
  x.symbols = (Array.isArray(raw.symbols) ? raw.symbols : []).filter((id) => Object.hasOwn(SYMBOLS, id)).slice(0, 6);
  if (!x.symbols.length) x.symbols = ['luna'];
  return x;
}

// ---------- what each kind of music wears ----------

/** style of music → [prints, wear, frames, light, grounds, typefaces]. Earlier options are likelier. */
const WEAR = {
  metal: ['grabado linograbado puntillismo relieve cortes trama', 'rozado polvo fotocopia ninguna', 'sin arcos fino doble', 'foco plana halo', 'oscuro oscuro claro', 'gastada gotica romana gruesa gala'],
  rock: ['linograbado trama plano sobreimpreso grabado cortes relieve', 'pliegues rozado fotocopia polvo', 'sin grueso fino', 'plana lateral foco', 'claro oscuro color', 'gruesa bloque estrecha gastada cartel maquina'],
  synthwave: ['neon linea relieve plano eco pixel', 'barrido polvo ninguna', 'sin redondo fino esquinas', 'halo fuga plana', 'oscuro oscuro color', 'tubos ancha fina galeria pixel'],
  pop: ['plano eco papel relieve sobreimpreso trama', 'ninguna tramado lienzo', 'sin redondo grueso', 'plana alto lateral', 'color claro color', 'redonda gruesa galeria pincel ancha'],
  hiphop: ['plano linograbado cortes relieve trama eco', 'pliegues rozado ninguna', 'sin grueso doble', 'plana foco persiana', 'color oscuro claro', 'gruesa estrecha gotica cartel galeria'],
  latin: ['plano papel linograbado eco sobreimpreso mosaico', 'tramado pliegues ninguna', 'sin grueso arcos', 'plana alto persiana', 'color claro color', 'bloque pincel gruesa estrecha gala'],
  reggae: ['linograbado plano eco sobreimpreso', 'tramado rozado pliegues', 'sin grueso doble', 'alto plana', 'color claro', 'bloque cartel gruesa redonda pincel'],
  house: ['plano eco mosaico trama sobreimpreso', 'ninguna tramado', 'sin redondo fino', 'plana fuga', 'color claro oscuro', 'recta galeria gruesa ancha fina'],
  techno: ['linea trama pixel cortes plano puntillismo', 'ninguna fotocopia barrido', 'sin esquinas fino', 'plana foco', 'oscuro claro oscuro', 'maquina rota recta pixel fina'],
  dnb: ['cortes pixel linea linograbado trama', 'fotocopia barrido polvo', 'sin esquinas', 'plana foco fuga', 'oscuro color claro', 'rota ancha estrecha maquina pixel'],
  soul: ['sobreimpreso trama plano papel grabado', 'rozado tramado pliegues', 'sin grueso fino', 'lateral plana alto', 'claro color oscuro', 'gala bloque pincel cursiva recta'],
  mundo: ['linograbado grabado mosaico papel plano', 'lienzo pliegues rozado', 'sin arcos doble sello', 'alto plana lateral', 'claro color oscuro', 'solitreo libro romana mano cartel'],
  ambient: ['desenfocado puntillismo linea relieve papel grabado', 'lienzo polvo ninguna', 'sin fino grueso', 'halo fuga alto', 'claro oscuro oscuro', 'fina romana cursiva maquina libro'],
  orquesta: ['grabado puntillismo relieve linograbado linea', 'lienzo rozado ninguna', 'fino sin doble arcos', 'lateral foco halo', 'oscuro claro', 'romana gala libro cursiva'],
};
/** style of music → what its drawings are made of in a deep place, and how often it goes to one (0–1). */
const BUILT = {
  metal: ['piedra contraluz cromo', 0.6], rock: ['volumen contraluz piedra', 0.5], synthwave: ['cromo contraluz cristal volumen', 0.68], pop: ['volumen cristal cromo', 0.45], hiphop: ['cromo volumen piedra', 0.42], latin: ['volumen piedra contraluz', 0.42], reggae: ['volumen contraluz piedra', 0.4],
  house: ['cristal cromo volumen', 0.4], techno: ['cromo piedra cristal', 0.45], dnb: ['cromo contraluz cristal', 0.45], soul: ['volumen piedra contraluz', 0.5], mundo: ['piedra volumen contraluz', 0.5], ambient: ['cristal contraluz piedra volumen', 0.7], orquesta: ['piedra volumen contraluz', 0.62],
};
const wearOf = (family) => (WEAR[family] ?? WEAR.pop).map((s) => s.split(' '));

/** theme → places that show it. */
const PLACE = { noche: 'estrellas ciudad', luna: 'estrellas', estrellas: 'estrellas', sol: 'dunas llanura', amanecer: 'sierra mar nubes', atardecer: 'dunas mar', lluvia: 'manchas degradado', tormenta: 'nubes mar', niebla: 'bosque manchas sierra', frio: 'sierra', verano: 'mar', mar: 'mar', rio: 'mar', fuego: 'dunas rayos', montana: 'sierra', desierto: 'dunas', bosque: 'bosque', flor: 'papeltapiz puntos', ciudad: 'ciudad', casa: 'papeltapiz ajedrez', puerta: 'ajedrez', camino: 'dunas llanura', tren: 'llanura', sueno: 'nubes estrellas', espacio: 'estrellas', libertad: 'nubes', fiesta: 'rayos puntos', maquina: 'liso', secreto: 'ajedrez', infancia: 'nubes puntos' };
/** theme → colours it asks for (tags of the ramps). */
const TINT = { noche: 'noche', luna: 'noche', estrellas: 'noche', sueno: 'noche', espacio: 'noche', sol: 'sol', verano: 'sol', amanecer: 'sol', atardecer: 'sol', desierto: 'sol', camino: 'sol', lluvia: 'lluvia', tormenta: 'lluvia', niebla: 'lluvia', frio: 'lluvia', mar: 'mar', rio: 'mar', fuego: 'fuego', rabia: 'fuego', montana: 'bosque', bosque: 'bosque', flor: 'amor', amor: 'amor', beso: 'amor', desamor: 'amor', ciudad: 'ciudad', maquina: 'ciudad' };
/** Compositions that break a drawing up: beautiful, but nobody could name what the title names. */
const BROKEN = 'gigante diminuto caleidoscopio interferencia relievelineas tunel muro vidriera diagonal suizo cunas cuartoscirculo';
/** Things that people know in one colour. */
const HUED = Object.fromEntries(Object.entries({ sol: 'limon naranja girasol trigo arena dunas sol abeja leon corona moneda', fuego: 'llama cerilla volcan dragon vela farol', mar: 'ola barco barcopapel ballena pez delfin medusa ancla faro tortuga', bosque: 'hoja arbol pino cactus raices semilla sandia oso ciervo', amor: 'rosa corazon cereza labios corazonroto manzana granada tulipan', noche: 'luna lunallena fases estrella constelacion polilla buho' }).flatMap(([tag, list]) => list.split(' ').map((id) => [id, tag])));
const STRANGE = { layout: 'caleidoscopio fueradelugar mundodentro coloso dentro interferencia relievelineas flotando tunel carta', style: 'cortes sobreimpreso eco desenfocado pixel mosaico puntillismo', shape: 'corte onda eco escalera lado tejido' };
const CLEAN = { layout: 'silencio diminuto suizo sombra minimo medalla cartelera columna', style: 'plano linea linograbado relieve', shape: 'recto' };
/** Never together: [layer, options, other layer, options]. */
const CLASH = [
  ['style', 'neon', 'ground', 'claro color'], ['style', 'neon', 'light', 'alto lateral persiana'], ['style', 'neon', 'texture', 'pliegues lienzo tramado'],
  ['style', 'desenfocado', 'texture', 'tramado fotocopia'], ['style', 'pixel', 'texture', 'lienzo pliegues'],
  ['style', 'desenfocado linea puntillismo trama sobreimpreso', 'scene', 'bosque ciudad ajedrez franjas ondas rayos'],
  ['style', 'grabado puntillismo linea', 'scene', 'dunas contornos puntos'], ['style', 'neon', 'scene', 'dunas ajedrez franjas papeltapiz puntos'],
  ['style', 'grabado puntillismo linea', 'layout', 'reticula cuartos diagonal estampado desfile creciente'], ['style', 'desenfocado', 'layout', 'medalla arcada reticula cuartos postal mitades baldosas estampado totem minimo dentro partitura lamina sistema'],
  ['ground', 'claro color', 'scene', 'estrellas'], ['ground', 'claro color', 'layout', 'halo teatro constelado coloso'],
  ['frame', 'grueso sello redondo', 'layout', 'cuartoscirculo baldosas muro cartelera mitades diagonal franjas'], ['frame', 'arcos doble fino esquinas', 'layout', 'postal gigante plano estampado columna cartelera arcano'],
  // A title goes behind a drawing only where there is one, alone and large.
  ['shape', 'eco', 'layout', 'estampado nido lamina'], ['shape', 'tejido lado eco', 'layout', Object.keys(LAYOUTS).filter((id) => LAYOUTS[id][2].deep).join(' ')],
  ['shape', 'tejido', 'layout', 'gigante diminuto horizonte medalla arcada reticula baldosas estampado gemelos caleidoscopio reflejo diagonal mitades cuartos cartelera columna postal carta arcano halo pulsos tunel sistema totem recorte plano lamina suizo cunas cuartoscirculo relievelineas sombra teatro fueradelugar flotando coloso constelado dentro mundodentro muro zocalo partitura vidriera deslumbre minimo desfile creciente interferencia nido'],
  ['shape', 'lado', 'layout', 'estampado carta gemelos mitades columna muro relievelineas vidriera medalla arcano'], ['shape', 'eco', 'layout', 'mitades cuartos baldosas muro vidriera nido'],
  ['texture', 'barrido', 'layout', 'relievelineas estampado'], ['light', 'persiana foco', 'layout', 'teatro halo relievelineas'],
];
/** Combinations that would look like a well-known sleeve, whatever the song. */
const TOO_CLOSE = [
  (m) => m.symbols?.includes('calavera') && m.symbols.includes('rosa'),
  (m) => m.layout === 'relievelineas' && m.ground === 'oscuro',
  (m) => ['silencio', 'gigante', 'minimo'].includes(m.layout) && m.ground === 'claro' && m.scene === 'liso' && ['limon', 'granada'].includes(m.symbols?.[0]),
  (m, palette) => ['minimo', 'muro'].includes(m.layout) && m.ground === 'color' && ['acido', 'azufre', 'lima'].includes(palette),
  (m) => ['flotando', 'coloso'].includes(m.layout) && /ballena|lobo|ciervo|gato|elefante|leon/.test(m.symbols?.[0] ?? '') && (m.scene === 'ciudad' || m.layout === 'coloso'),
];
export const tooClose = (mix, palette = '') => TOO_CLOSE.some((test) => test(mix, palette));
const has = (list, x) => list.split(' ').includes(x);
/** Does an option get along with what is already chosen? */
export const agrees = (mix, layer, option) => CLASH.every(([a, x, b, y]) => !((layer === a && has(x, option) && has(y, mix[b] ?? '')) || (layer === b && has(y, option) && has(x, mix[a] ?? ''))));

const pick = (r, list, weight) => {
  const w = list.map((x, i) => Math.max(0, weight(x, i)));
  let at = r() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { at -= w[i]; if (at < 0) return list[i]; }
  return list[0];
};
/** Likelier the earlier it stands. */
const first = (r, list, extra = () => 1) => pick(r, list, (x, i) => (1 / (i + 1.4)) * extra(x));

/** What the song is about: found in its words, or what its style usually sings about. */
export const topicsOf = (traits) => (traits.themes?.length ? traits.themes.filter(([id]) => THEMES[id]) : []).concat(traits.themes?.length ? [] : themesFor(traits.family).map((id, i) => [id, 3 - i]));

/** What the title names or, if it names nothing of its own, what the words repeat: [[drawing, word, 'title' or 'lyric']]. */
export function saidBy(traits, title = '') {
  const list = named(title).map(([id, word]) => [id, word, 'title']);
  return list.length ? list : (traits.told?.things ?? []).filter((x) => x[2] >= 1).map(([id, word]) => [id, word, 'lyric']);
}
/** The place where it happens: [composition, word, 'title' or 'lyric'] or null. */
export function placeSaid(traits, title = '') {
  const place = placeNamed(title);
  if (place) return [...place, 'title'];
  const told = traits.told?.place;
  return told && told[2] >= 2 ? [told[0], told[1], 'lyric'] : null;
}

/** Drawings for a song in one sense, the best first and without repeats. */
const BOXY = new Set('carta puerta ventana libro espejo cubo maleta cama telefono television radio cassette vinilo billete cuadro reja jaula tren persiana'.split(' '));
export function symbolsFor(traits, sense, r, title = '') {
  const kind = { literal: 'literal', metafora: 'metaphor', abstracta: 'abstract' }[sense];
  const topics = topicsOf(traits);
  // What the title names goes first when the cover says things as they are, and half of the times when it tells them sideways.
  const said = saidBy(traits, title).map(([id]) => id);
  const out = sense === 'literal' || (sense === 'metafora' && said.length && r() < 0.5) ? said : [];
  const lead = pick(r, topics, (x) => x[1] ** 1.6);
  const order = [lead, ...topics.filter((x) => x !== lead)];
  const shuffled = (list) => list.map((x, i) => [x, r() + i * 0.18]).sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  for (const [id] of order) out.push(...shuffled(THEMES[id][kind]));
  // Company for the compositions that use several drawings.
  for (const [id] of order) out.push(...shuffled([...THEMES[id].literal, ...THEMES[id].metaphor]));
  for (const id of themesFor(traits.family)) out.push(...THEMES[id].literal);
  return { theme: lead[0], said: said.length > 0 && out[0] === said[0], list: [...new Set(out)].filter((id) => SYMBOLS[id]) };
}

/**
 * Chooses every layer. `keep` fixes some of them, `avoid` is a list of layers already used in the same round,
 * `bias` leans the choice: strange, light and literal, from −1 to 1.
 */
export function mixFor(traits, options = {}) {
  const seed = options.seed ?? 1;
  let mix;
  for (let i = 0; i < 8; i++) { mix = chosen(traits, { ...options, seed: seed + i * 65537 }); if (!tooClose(mix)) break; }
  return mix;
}
function chosen(traits, { sense = 'literal', seed = 1, title = '', keep = {}, avoid = [], bias = {} } = {}) {
  // Two songs with other words must not share a throw, not even when the picture is only shapes.
  const salt = traits.told?.things.length ? [...topicsOf(traits).map(([id]) => id).join()].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 99991, 0) : 0;
  const r = rngFrom(seed * 104729 + 7 + salt * 131);
  const { strange = 0, light = 0 } = bias;
  const [styles, textures, frames, lights, grounds] = wearOf(traits.family);
  const lean = (layer, x) => (strange > 0 && has(STRANGE[layer] ?? '', x) ? 1 + strange * 5 : 1) * (strange < 0 && has(CLEAN[layer] ?? '', x) ? 1 - strange * 6 : 1);
  const fresh = (layer, x, k = 0.06) => k ** avoid.filter((m) => m[layer] === x).length;
  const mix = { sense, ...keep };
  const drawn = symbolsFor(traits, sense, r, title);
  const theme = THEMES[drawn.theme];
  const has1 = (layer) => mix[layer] !== undefined;
  // Ground first: hour of the words, mode of the song and habits of the style.
  if (!has1('ground')) mix.ground = first(r, [...new Set(grounds)], (x) => (x === 'oscuro' ? 1 + (traits.mood.dark - 45) / 40 + (theme.hour === 'noche' ? 1.4 : 0) - light * 1.6 : 1 + (theme.hour === 'dia' || theme.weather === 'sol' ? 1 : 0) + (theme.hour === 'noche' ? -0.5 : 0) + light * 1.6) * fresh('ground', x, 0.65));
  const subject = mix.symbols?.[0] ?? drawn.list[0];
  // Two things in one title become one picture, once in each round; after that the others are free to look elsewhere.
  const where = sense === 'literal' && !avoid.some((m) => m.layout === placeSaid(traits, title)?.[0]) ? placeSaid(traits, title)?.[0] : null;
  if (where && LAYOUTS[where][2].dark && keep.ground === undefined) mix.ground = 'oscuro';
  const around = new Set([...symbolGroups(subject), ...topicsOf(traits).map(([id]) => id)]);
  const at = (id) => { const { own = '', kin = '' } = LAYOUTS[id][2]; if (has(own, subject)) return 40; const n = Math.min(3, kin.split(' ').filter((x) => around.has(x)).length);
    // Told as it is, a boat needs water and a cat does not stand on a planet; the studio is good for anything.
    if (sense === 'literal' && id !== 'plato') { const home = symbolGroups(subject).includes('mar'); if (!n || (home && !['marea', 'abismo', 'sobrenubes'].includes(id)) || (id === 'abismo' && !home && symbolGroups(subject).includes('animal'))) return 0; }
    return id === 'plato' ? 0.9 : 0.25 + 1.3 * n; };
  const depth = r() < BUILT[traits.family]?.[1] - strange * 0.15 || !!where;
  const weigh = (id) => {
    const rules = LAYOUTS[id][2];
    if (where) return id === where && (!rules.dark || mix.ground === 'oscuro') ? 1 : 0;
    if (!rules.sense.includes(LETTER[sense]) || !agrees(mix, 'layout', id) || (rules.scenes && mix.scene && !has(rules.scenes, mix.scene))) return 0;
    if (sense === 'literal' && has(BROKEN, id)) return 0;
    return (has(rules.likes, traits.family) ? 1 : 0.16) * fresh('layout', id, rules.deep ? 0.12 : 0) * lean('layout', id) * (rules.dark && mix.ground !== 'oscuro' ? 0 : 1) * (rules.deep ? at(id) : 1);
  };
  if (!has1('layout')) {
    // Half of the covers are places with depth and half are printed sheets; within each, what fits the song.
    const some = LAYOUT_IDS.filter((id) => !!LAYOUTS[id][2].deep === depth && weigh(id) > 0);
    mix.layout = pick(r, some.length ? some : LAYOUT_IDS, weigh);
  }
  const rules = LAYOUTS[mix.layout][2];
  if (!has1('scene')) {
    const allowed = rules.scenes ? rules.scenes.split(' ') : ['liso'];
    const wanted = (topicsOf(traits).map(([id]) => PLACE[id] ?? '').join(' ')).split(' ');
    mix.scene = pick(r, allowed, (x) => (agrees(mix, 'scene', x) ? 1 : 0) * (wanted.includes(x) ? 5 - wanted.indexOf(x) * 0.6 : 0.7) * fresh('scene', x, 0.5));
  }
  if (!has1('style')) {
    const made = rules.deep ? BUILT[traits.family]?.[0].split(' ') ?? MATERIALS : styles;
    const all = rules.deep ? made : rules.style && r() < 0.6 ? [rules.style] : Object.keys(STYLES);
    mix.style = pick(r, all, (x) => { const at = made.indexOf(x); return (agrees(mix, 'style', x) || all.length === 1 ? 1 : 0) * (at < 0 ? 0.05 : 1 / (at + 1.6)) * fresh('style', x, 0.3) * lean('style', x) * (drawn.said && has('cortes desenfocado pixel mosaico', x) ? (has('cristalroto raices arana hilo constelacion satelite bicicleta espejo jaula', subject) ? 0 : 0.3) : 1); });
  }
  // A place already has its light and its air: little wear, no second lamp.
  const quiet = (x, plain) => (rules.deep && x !== plain ? 0.07 : 1);
  if (!has1('texture')) mix.texture = first(r, rules.deep ? ['ninguna', 'polvo', 'rozado'] : textures, (x) => (agrees(mix, 'texture', x) ? quiet(x, 'ninguna') : 0) * fresh('texture', x, 0.5));
  if (!has1('light')) mix.light = first(r, rules.deep ? ['plana', 'fuga'] : lights, (x) => (agrees(mix, 'light', x) ? quiet(x, 'plana') : 0) * fresh('light', x, 0.6));
  if (!has1('frame')) mix.frame = first(r, rules.deep ? ['sin', ...frames.filter((x) => x !== 'sin')] : frames, (x) => (agrees(mix, 'frame', x) ? quiet(x, 'sin') * (rules.deep && x !== 'sin' ? 2 : 1) : 0) * fresh('frame', x, 0.5));
  if (!has1('shape')) mix.shape = first(r, Object.keys(SHAPES), (x) => (agrees(mix, 'shape', x) ? 1 : 0) * (x === 'recto' ? 2.2 : 0.5) * fresh('shape', x, 0.6) * lean('shape', x));
  if (!has1('symbols')) {
    const used = new Set(avoid.map((m) => m.symbols[0]));
    // What the title names stays in front even if another cover already shows it.
    let list = drawn.said ? [...drawn.list] : [...drawn.list].sort((a, b) => used.has(a) - used.has(b));
    // A shape that works as a window needs an outline people can name.
    if (['dentro', 'mundodentro'].includes(mix.layout)) list = [...list.filter((x) => !BOXY.has(x)), ...list.filter((x) => BOXY.has(x))];
    mix.symbols = list.slice(0, Math.max(drawn.said ? 2 : 3, rules.n ?? 1));
  }
  return normalizeMix(mix);
}

/** Letters and colours that suit the layers. */
export function dressFor(traits, mix, { seed = 1, avoid = [], bias = {} } = {}) {
  const r = rngFrom(seed * 7717 + 3);
  const faces = wearOf(traits.family)[5];
  const land = { dunas: 'sol', marea: 'mar', abismo: 'mar', espesura: 'bosque' }[mix.layout];
  const own = HUED[mix.symbols[0]] ?? (mix.sense === 'literal' ? land : undefined);
  const tints = [...topicsOf(traits).map(([id]) => TINT[id])].filter(Boolean);
  const good = palettesFor(traits).map((x) => x.id);
  const lightOf = (x) => x.colors.reduce((s, c) => s + toOklch(rgbOf(c))[0], 0) / 5;
  const palette = pick(r, PALETTES, (x) => (tooClose(mix, x.id) ? 0 : 1) * (1 / (good.indexOf(x.id) / 5 + 1)) * (1 + tints.reduce((s, t, i) => s + (x.tags.includes(t) ? 2.4 / (i + 1) : 0), own && x.tags.includes(own) ? 9 : 0)) * (own && !x.tags.includes(own) ? 0.35 : 1) * 0.12 ** avoid.filter((a) => a.palette === x.id).length * Math.exp((bias.light ?? 0) * (lightOf(x) - 0.55) * 9)).id;
  const places = LAYOUTS[mix.layout][2].place.split(' ');
  return { palette, face: first(r, faces, (x) => 0.35 ** avoid.filter((a) => a.face === x).length), place: first(r, places, (x) => 0.6 ** avoid.filter((a) => a.place === x).length), hue: Math.round((r() - 0.5) * 24), size: LAYOUTS[mix.layout][2].big ? 1 : pick(r, [1, 0.8, 0.62, 0.5], (_, i) => [3, 3, 2.4, 1.4][i]), align: first(r, ['auto', 'centro', 'fin'], (x) => (x === 'fin' ? 0.5 : 1)) };
}

/** Changes some layers of a mix and chooses again only those that no longer get along with them. */
export function settle(traits, mix, changes, { seed = 1, title = '', bias = {} } = {}) {
  const next = { ...mix, ...changes };
  const mine = new Set(Object.keys(changes));
  const rules = LAYOUTS[next.layout][2];
  const loose = Object.keys(LAYERS).filter((k) => !mine.has(k) && (!agrees({ ...next, [k]: undefined }, k, next[k]) || (k === 'scene' && rules.scenes && !has(rules.scenes, next.scene)) || (k === 'ground' && rules.dark && next.ground !== 'oscuro') || (k === 'symbols' && mine.has('sense'))));
  // Neon only glows in the dark: the ground follows it, it is not drawn again.
  const night = mine.has('style') && next.style === 'neon' && !mine.has('ground');
  if (night) next.ground = 'oscuro';
  const keep = Object.fromEntries(Object.entries(next).filter(([k]) => !loose.includes(k) || (k === 'ground' && (rules.dark || night))));
  if (rules.dark && !mine.has('ground')) keep.ground = 'oscuro';
  const made = mixFor(traits, { sense: next.sense, seed, title, bias, keep });
  // A composition with more drawings than before gets some company.
  if ((rules.n ?? 1) > made.symbols.length) made.symbols = [...new Set([...made.symbols, ...symbolsFor(traits, next.sense, rngFrom(seed), title).list])].slice(0, rules.n);
  return made;
}

// ---------- painting ----------

const lum = (c) => luminance(rgbOf(c));
const ratio = (a, b) => contrast(lum(a), lum(b));

/** Colours by role instead of by number. */
export function rolesOf([deep, dark, mid, hot, light], ground, flip = false) {
  const bg = ground === 'claro' ? mixHex(light, '#ffffff', 0.12) : ground === 'color' ? hot : deep;
  const bright = lum(bg) > 0.3;
  const soft = [light, deep].sort((a, b) => ratio(b, bg) - ratio(a, bg))[0];
  const reads = (list, on, least = 3) => list.find((c) => ratio(c, on) >= least) ?? [...list].sort((a, b) => ratio(b, on) - ratio(a, on))[0];
  const inks = bright
    ? { b: reads(flip ? [dark, mid, deep] : [deep, dark], bg), d: mixHex(deep, '#000000', 0.35), l: bg === hot ? light : mixHex(light, hot, 0.18), a: reads(ground === 'color' ? [light, mid] : [hot, mid], bg, 1.5) }
    : { b: reads(flip ? [hot, light] : [light, hot], bg), d: mixHex(dark, mid, 0.35), l: flip ? light : mixHex(hot, light, 0.35), a: flip ? light : hot };
  if (inks.b === inks.d) inks.d = mid;
  if (inks.a === inks.l) inks.a = inks.b === mid ? dark : mid;
  const panel = [hot, light, mid, deep].filter((c) => c !== bg).sort((a, b) => Math.min(4, ratio(b, bg)) - Math.min(4, ratio(a, bg)))[flip ? 1 : 0];
  const panelInk = reads([deep, light, '#ffffff'], panel);
  return {
    c: { deep, dark, mid, hot: ground === 'color' ? mixHex(hot, light, 0.45) : hot, light, bg, soft, panel, panelInk, paper: ground === 'oscuro' ? light : ground === 'claro' ? mixHex(light, '#ffffff', 0.35) : hot },
    inks, light: bright, onPanel: { b: panelInk, d: panel, l: panel, a: [hot, light, mid, deep].filter((c) => c !== panel && ratio(c, panel) > 1.6)[0] ?? panelInk },
    over: (q, prefer) => (prefer && ratio(prefer, q) >= 3 ? prefer : [deep, light, '#ffffff', '#0b0a10'].sort((a, b) => ratio(b, q) - ratio(a, q))[0]),
  };
}

/** The largest place without letters. */
export function roomOf(W, H, boxes, margin = 64) {
  const whole = { x: margin, y: margin, w: W - margin * 2, h: H - margin * 2 };
  if (!boxes.length) return whole;
  const gap = 40;
  const rows = [...boxes].sort((a, b) => a[1] - b[1]);
  const options = [];
  let from = margin;
  for (const b of rows) { options.push({ ...whole, y: from, h: b[1] - gap - from }); from = Math.max(from, b[1] + b[3] + gap); }
  options.push({ ...whole, y: from, h: H - margin - from });
  const [left, right] = [Math.min(...boxes.map((b) => b[0])), Math.max(...boxes.map((b) => b[0] + b[2]))];
  options.push({ ...whole, w: left - gap - margin }, { ...whole, x: right + gap, w: W - margin - right - gap });
  const best = options.filter((o) => o.w > 0 && o.h > 0).sort((a, b) => Math.min(b.w, b.h) - Math.min(a.w, a.h) || b.w * b.h - a.w * a.h)[0];
  // Letters in the middle of everything: the drawing goes behind and the veil keeps them readable.
  return best && Math.min(best.w, best.h) > Math.min(W, H) * 0.36 ? best : whole;
}

function draw(s) {
  const { W, H } = s;
  const mix = s.mix;
  const flip = s.r() < 0.4;
  const roles = rolesOf(s.c, mix.ground, flip);
  const room = roomOf(W, H, s.boxes);
  const e = {
    W, H, k: s.k, n: s.n, r: s.r, t: s.t, mix, ...roles, ground: roles.c.bg, room, ids: mix.symbols, text: s.text, stamps: s.stamps,
    wide: { x: room.w > W * 0.6 ? 0 : room.x - 64, y: room.y <= 65 ? 0 : room.y, w: room.w > W * 0.6 ? W : room.w + 128, h: 0 },
    phase: s.r() * TAU, side: s.r() < 0.5 ? -1 : 1, rep: Math.round(clamp((s.t.bpm - 55) / 13, 1, 10, 4)),
    weave: mix.shape === 'tejido' && s.boxes.length ? { foot: Math.max(...s.boxes.map((b) => b[1] + b[3])), tall: s.boxes.at(-1)[3] } : null,
    align: s.centred ? 'centro' : 'inicio', rtl: s.rtl,
    hits: (x, y, w, h) => s.boxes.some((b) => x < b[0] + b[2] + 14 && x + w > b[0] - 14 && y < b[1] + b[3] + 14 && y + h > b[1] - 14),
  };
  e.wide.h = (room.y + room.h >= H - 65 ? H : room.y + room.h) - e.wide.y;
  e.horizon = clamp(room.y + room.h * 0.7, H * 0.4, H * 0.8, H * 0.6);
  e.at = { x: room.x + room.w / 2, y: room.y + room.h / 2 };
  LAYOUTS[mix.layout][3](s, e);
  const over = (paint, opts = { z: 0 }) => s.layer(opts, (g) => { g.save(); paint(g); g.restore(); });
  if (mix.light !== 'plana') s.layer({ z: 0, pulse: 0.4, blend: LIGHT_BLEND[mix.light] }, (g) => LIGHTS[mix.light][1](g, W, H, s.c, s.r));
  if (mix.texture !== 'ninguna') s.layer({ z: 0, blend: 'soft-light' }, (g) => TEXTURES[mix.texture][1](g, W, H, s.r));
  if (mix.texture !== 'ninguna') over((g) => { g.globalAlpha = 0.32; TEXTURES[mix.texture][1](g, W, H, s.r); });
  if (mix.frame !== 'sin') over((g) => FRAMES[mix.frame][1](g, W, H, mix.frame === 'grueso' || mix.frame === 'redondo' || mix.frame === 'sello' ? (roles.light ? mixHex(s.c[4], '#ffffff', 0.4) : s.c[4]) : roles.c.soft, s.c[0]));
}
export const MIX = { id: 'mix', name: 'A capas', desc: 'Una imagen compuesta a partir de lo que dice y cómo se mueve la canción.', fits: '', mood: '', draw, place: 'abajo', face: 'recta', finish: 'limpio', grain: 0.3 };

// ---------- in words ----------

const listed = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list.at(-1)}`);
/** One sentence that tells why the cover came out like this. */
export function whyOf(traits, mix, title = '') {
  const topics = topicsOf(traits).slice(0, 2);
  const words = saidBy(traits, title);
  const place = placeSaid(traits, title);
  const about = !traits.themes?.length && words.length ? `${words[0][2] === 'lyric' ? 'La letra' : 'El título'} habla de «${words[0][1]}»` : traits.themes?.length ? `Habla de ${listed(topics.map(([id]) => THEMES[id].name.replace(/^el /, 'EL ')))}`.replace('de EL ', 'del ').replace('EL ', 'el ') : 'La canción aún no tiene palabras que leer, así que parte de su estilo';
  const speed = traits.bpm < 85 ? 'va despacio' : traits.bpm > 135 ? 'corre' : 'camina a buen paso';
  const symbol = SYMBOLS[mix.symbols[0]][0].toLocaleLowerCase('es');
  const [, word, from] = words.find(([id]) => id === mix.symbols[0]) ?? [];
  const spot = place && place[0] === mix.layout && place[1] !== word ? ` y lo lleva a «${place[1]}», que también ${place[2] === 'lyric' ? 'sale en la letra' : 'está en el título'}` : '';
  const how = mix.sense === 'abstracta' ? 'la deja en formas y ritmo' : word ? `dibuja «${symbol}» porque ${from === 'lyric' ? 'la letra repite' : 'el título dice'} «${word}»${spot}` : mix.sense === 'literal' ? `la muestra con «${symbol}»` : `la cuenta de lado, con «${symbol}»`;
  return `${about}, ${speed} (${traits.bpm} pulsos) y suena en ${keyLabel(traits.key)} ${traits.minor ? 'menor' : 'mayor'}. ${how[0].toLocaleUpperCase('es')}${how.slice(1)}, con la idea «${LAYOUTS[mix.layout][1].toLocaleLowerCase('es')}» y un aire de ${FEELINGS[THEMES[topics[0][0]].feeling]}.`;
}
