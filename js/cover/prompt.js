// What the local image model is asked for: the scene of the song, in plain English, with nobody in it and nobody's style.
// This kind of model has no list of things to avoid, and naming letters tends to bring them in: the order says what is there
// (bare surfaces, an empty place) and never the title, the artist or a word of the song.
import { named } from './names.js';
import { readTitle, SAID } from './scene-words.js';
import { THEMES } from './themes.js';
import { placeSaid, saidBy, topicsOf } from './mix.js';

const PLACE = {
  noche: 'a quiet street under a deep night sky', luna: 'a huge moon low over still water', estrellas: 'a sky crowded with stars above a dark plain', sol: 'a blazing sun over an empty horizon', amanecer: 'first light behind distant hills', atardecer: 'a long orange dusk over the coast', lluvia: 'rain on a window, city lights melting behind it', tormenta: 'a storm front with lightning over open fields', niebla: 'a pine forest dissolving in fog', frio: 'a frozen lake with cracked ice', verano: 'an empty beach at noon with one parasol', mar: 'a single great wave about to break', rio: 'a calm lake with something glowing beneath the surface', fuego: 'a lone bonfire on black sand', montana: 'a sharp mountain above the clouds', desierto: 'endless dunes with one line of footprints', bosque: 'an ancient tree with exposed roots', flor: 'one enormous flower growing indoors', ciudad: 'wet neon streets between tall buildings', casa: 'a small lit house alone in a field', puerta: 'a door standing by itself in the open', camino: 'an empty road running to the horizon', tren: 'a train crossing shallow water', adios: 'an empty platform and one suitcase', amor: 'two chairs close together facing the sea', beso: 'two red petals touching', desamor: 'a cracked mirror on a table', soledad: 'one chair in a vast empty room', memoria: 'a room full of old picture frames turned to the wall', tiempo: 'a clock half buried in sand', infancia: 'a paper boat in a puddle that reflects the sky', sueno: 'a bed floating above the clouds', mirada: 'an eye-shaped lake seen from above', espejo: 'a mirror in a forest that reflects another season', mente: 'a labyrinth seen from above at dusk', muerte: 'a candle just blown out, smoke rising', rabia: 'a volcano under a red sky', libertad: 'an open cage and a sky full of birds', encierro: 'light through a barred window on a bare wall', secreto: 'a key on dark velvet', mensaje: 'a bottle on the shore with a rolled sheet inside', fiesta: 'an empty dance floor full of coloured light', musica: 'an old instrument with light coming out of it', maquina: 'an abandoned control room, one lamp still on', espacio: 'a small astronaut-like suit left on a red planet', poder: 'an empty throne in the desert', azar: 'dice rolling on black glass', fe: 'a shaft of light in an empty stone chapel', subida: 'a staircase that climbs into the sky', animal: 'a wolf-shaped cloud over a plain', historia: 'ruined columns half sunk in the sea',
};
const LOOK = {
  metal: 'dark oil painting, heavy texture, low light', rock: 'grainy analogue photograph, hard contrast', synthwave: 'retro-futuristic airbrush illustration, glowing edges', pop: 'clean studio photograph, bold flat colours', hiphop: 'cinematic photograph, wide lens, strong shadows', latin: 'warm screen-print grain, saturated colours', reggae: 'sun-bleached photograph, warm haze', house: 'minimal still life, soft coloured light', techno: 'stark monochrome architectural photograph', dnb: 'fast motion-blurred photograph, cold light', soul: 'soft film photograph, amber light', mundo: 'gouache painting on rough paper', ambient: 'very soft long-exposure photograph, pale haze', orquesta: 'classical landscape painting, dramatic light',
};
/** Every drawing of the app, said for the model. People become the things they leave behind. */
const THINGS = {
  sol: 'a huge sun', luna: 'a crescent moon', lunallena: 'an enormous full moon', fases: 'a row of moons in every phase',
  estrella: 'one bright star', destello: 'a burst of light', cometa: 'a comet with a long tail', planeta: 'a ringed planet',
  constelacion: 'a sky of linked stars', rayo: 'a bolt of lightning', nube: 'one heavy cloud', lluvia: 'falling rain',
  copo: 'giant snow crystals', gota: 'a single drop of water', llama: 'a tall flame', montana: 'a sharp mountain',
  volcan: 'a smoking volcano', ola: 'a towering wave', isla: 'a tiny island', arbol: 'a great old tree',
  arbolseco: 'a bare dead tree', pino: 'a tall pine', hoja: 'a fallen leaf', rosa: 'a dark rose',
  tulipan: 'a tulip', girasol: 'a sunflower', amapola: 'red poppies', seta: 'a cluster of mushrooms',
  trigo: 'ears of wheat', cactus: 'a cactus', dunas: 'sand dunes', mano: 'a stone hand',
  manoojo: 'a stone hand with a painted eye', ojo: 'a carved stone eye', labios: 'lips made of glass', corazon: 'a glass heart',
  corazonroto: 'a cracked glass heart', calavera: 'a weathered skull', perfil: 'a marble bust turned away', caminante: 'footprints leading away',
  pareja: 'two empty coats side by side', huella: 'a line of footprints', mascara: 'a porcelain mask', golondrina: 'swallows in flight',
  cuervo: 'a black raven', paloma: 'a white dove', buho: 'an owl', lobo: 'a wolf',
  ciervo: 'a stag', gato: 'a cat', serpiente: 'a coiled snake', pez: 'a shining fish',
  ballena: 'a whale', medusa: 'a glowing jellyfish', mariposa: 'a butterfly', polilla: 'a pale moth',
  abeja: 'bees', puerta: 'a door standing alone', arco: 'a stone archway', ventana: 'a lit window',
  escalera: 'a staircase leading nowhere', escalerahilo: 'a ladder reaching up', espejo: 'a tall mirror', reloj: 'an old clock',
  arena: 'an hourglass', casa: 'a lonely house', edificio: 'old apartment blocks', faro: 'a lighthouse',
  puente: 'a long bridge', carretera: 'an empty road', vias: 'railway tracks', farola: 'a street lamp',
  columna: 'a broken marble column', noria: 'a ferris wheel', tienda: 'a lit tent', cristalroto: 'shattered glass',
  raices: 'a tree with its roots exposed', perro: 'a dog', caballo: 'a horse', zorro: 'a fox',
  oso: 'a bear', conejo: 'a hare', tortuga: 'a giant turtle', leon: 'a lion',
  cisne: 'a swan', arana: 'a spider on its web', caracol: 'a snail', delfin: 'a leaping dolphin',
  aguila: 'an eagle', dragon: 'a paper dragon', fantasma: 'a white sheet floating like a ghost', alas: 'a pair of feathered wings',
  cerebro: 'a brain made of coral', diente: 'a golden tooth', hueso: 'pale bones', manoluz: 'a stone hand holding light',
  sombrero: 'a hat left behind', zapato: 'worn ballet shoes', vestido: 'a dress floating in the air', anillo: 'a gold ring',
  lavadora: 'a washing machine', manzana: 'a red apple', cereza: 'cherries', naranja: 'oranges',
  sandia: 'a cut watermelon', helado: 'a melting ice cream', bombilla: 'a glowing light bulb', cometapapel: 'a paper kite',
  avion: 'a small aeroplane', barco: 'a sailing boat', moto: 'a motorcycle', autobus: 'an empty bus',
  castillo: 'a ruined castle', capilla: 'a small chapel', muro: 'a long wall', roca: 'a floating boulder',
  espada: 'a sword in the ground', moneda: 'a gold coin', mapa: 'an unfolded map', balon: 'a football',
  sofa: 'an abandoned sofa', hilo: 'a ball of red thread', jaula: 'an open birdcage', bandera: 'a torn plain flag',
  semilla: 'a green sprout', antena: 'a radio tower', montanarusa: 'a roller coaster', llave: 'an old key',
  candado: 'a rusted padlock', vela: 'a burning candle', farol: 'a paper lantern', cerilla: 'a burning match',
  paraguas: 'an open umbrella', silla: 'an empty chair', taza: 'a steaming cup', copa: 'a crystal goblet',
  botella: 'a bottle washed ashore', maleta: 'a leather suitcase', carta: 'a sealed envelope', telefono: 'an old telephone off the hook',
  radio: 'a vintage radio', casete: 'a cassette tape', vinilo: 'a vinyl record', microfono: 'a vintage microphone',
  guitarra: 'a guitar', violin: 'a violin', tambor: 'a drum', teclas: 'piano keys',
  corona: 'a tarnished crown', daga: 'a dagger', ancla: 'a rusted anchor', barcopapel: 'a paper boat',
  avionpapel: 'a paper plane', globo: 'a red balloon', brujula: 'a brass compass', coche: 'an old car',
  tren: 'a passing train', bicicleta: 'a bicycle', cohete: 'a rocket', satelite: 'a drifting satellite',
  robot: 'a rusted robot', engranaje: 'huge brass gears', cadena: 'a heavy chain', dado: 'a pair of dice',
  naipe: 'a house of cards', diamante: 'a rough diamond', vasija: 'a clay jar', granada: 'a split pomegranate',
  limon: 'lemons', semaforo: 'a traffic light', cama: 'an unmade bed', television: 'an old television glowing',
  camara: 'an old camera', libro: 'an open book with blank pages', campana: 'a bronze bell', tijeras: 'a pair of scissors',
  pluma: 'a drifting feather', espiral: 'a stone spiral', laberinto: 'a hedge maze', imposible: 'an impossible triangular building',
  infinito: 'a ribbon looped endlessly', ondas: 'ripples on still water', circulos: 'two overlapping rings of light', piramide: 'a pyramid',
  cubo: 'a glass cube', prisma: 'a grid of glass spheres', agujero: 'a round black opening',
};
/** The places a title or the words can name. */
const WHERE = {
  marea: 'on open water', dunas: 'among endless sand dunes', calle: 'in a narrow city street', espesura: 'deep in a forest', cordillera: 'below a mountain range', sobrenubes: 'above a sea of clouds', abismo: 'at the bottom of the sea', limbo: 'on the curve of a silent planet', pradera: 'in a field of tall grass', cuarto: 'in an empty room with light from one window', temporal: 'under a violent storm', plaza: 'in a deserted square with long arcades',
};
const HOUR = { noche: 'at night', dia: 'in daylight', alba: 'at dawn', tarde: 'at dusk', '': '' };
const near = ([r, g, b]) => {
  const [hi, lo] = [Math.max(r, g, b), Math.min(r, g, b)];
  if (hi - lo < 28) return hi < 70 ? 'black' : hi > 190 ? 'off-white' : 'grey';
  const h = (hi === r ? ((g - b) / (hi - lo) + 6) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4) * 60;
  const name = [[18, 'red'], [45, 'orange'], [68, 'yellow'], [160, 'green'], [200, 'teal'], [255, 'blue'], [290, 'violet'], [335, 'magenta'], [361, 'red']].find(([a]) => h < a)[1];
  return `${hi < 90 ? 'deep ' : hi > 215 && lo > 120 ? 'pale ' : ''}${name}`;
};

/** More than one of them. The rest already are several, or are only one in the world. */
const PLURAL = {
  estrella: 'bright stars', nube: 'heavy clouds', gota: 'drops of water', llama: 'tall flames', montana: 'sharp mountains', ola: 'towering waves', isla: 'tiny islands',
  arbol: 'great old trees', arbolseco: 'bare dead trees', pino: 'tall pines', hoja: 'fallen leaves', rosa: 'dark roses', tulipan: 'tulips', girasol: 'sunflowers', cactus: 'cacti',
  ojo: 'carved stone eyes', corazon: 'glass hearts', calavera: 'weathered skulls', mascara: 'porcelain masks', cuervo: 'black ravens', paloma: 'white doves', buho: 'owls', lobo: 'wolves', ciervo: 'stags',
  gato: 'cats', perro: 'dogs', caballo: 'horses', zorro: 'foxes', serpiente: 'coiled snakes', pez: 'shining fish', ballena: 'whales', medusa: 'glowing jellyfish', mariposa: 'butterflies', polilla: 'pale moths',
  puerta: 'doors standing in a row', ventana: 'lit windows', espejo: 'tall mirrors', reloj: 'old clocks', casa: 'lonely houses', faro: 'lighthouses', puente: 'long bridges',
  farola: 'street lamps', columna: 'broken marble columns', bombilla: 'glowing light bulbs', cometapapel: 'paper kites', avion: 'small aeroplanes', barco: 'sailing boats', castillo: 'ruined castles',
  espada: 'swords in the ground', moneda: 'gold coins', bandera: 'torn plain flags', llave: 'old keys', vela: 'burning candles', farol: 'paper lanterns', paraguas: 'open umbrellas', silla: 'empty chairs',
  botella: 'bottles washed ashore', maleta: 'leather suitcases', carta: 'sealed envelopes', guitarra: 'guitars', corona: 'tarnished crowns', barcopapel: 'paper boats', avionpapel: 'paper planes', globo: 'red balloons',
  coche: 'old cars', tren: 'passing trains', bicicleta: 'bicycles', satelite: 'drifting satellites', robot: 'rusted robots', cadena: 'heavy chains', diente: 'golden teeth', diamante: 'rough diamonds', semaforo: 'traffic lights',
  luna: 'crescent moons', sol: 'huge suns', pluma: 'drifting feathers', libro: 'open books with blank pages', campana: 'bronze bells', arana: 'spiders on their webs', leon: 'lions', oso: 'bears', pajaro: 'birds',
};
const PLURAL_WORD = /(?:[a-zñáéíóú]{2}s|ים|ות)$/iu;
/** Words with these are drawn by the season or the weather, not by a thing apart. */
const INSTEAD = { winter: ['copo'], snow: ['copo'], rain: ['lluvia'], ice: ['copo'], fog: ['nube'], shootingstars: ['estrella', 'cometa'] };
const own = (map, id) => typeof id === 'string' && Object.hasOwn(map, id);

/**
 * What the title or the words name, as ids, ready to travel: { things, place, said, many, tones }.
 * `said` is what only the model is told (a harbour, winter, rain); `tones` are pairs [thing, tone].
 */
export function pictureOf(traits, title = '') {
  const { list, rest } = readTitle(title);
  const of = (kind) => list.filter(([k]) => k === kind);
  const text = spokenAt(title);
  let drawn = named(rest).filter(([id]) => own(THINGS, id));
  if (!drawn.length && !of('idiom').length && !of('thing').length) drawn = list.length ? [] : saidBy(traits, title).filter(([id]) => own(THINGS, id));
  const gone = new Set(list.flatMap(([, id]) => INSTEAD[id] ?? []));
  // A word that is said better with its own order is not drawn again: ashes are not a flame, a laundry is not only a machine.
  const within = (word, kinds) => { const at = text.indexOf(word); return list.some(([k, , from, long]) => kinds.includes(k) && at >= 0 && at < from + long && from < at + word.length); };
  drawn = drawn.filter(([id, word]) => !gone.has(id) && !within(word, ['thing']));
  if (drawn.some(([, word]) => !within(word, ['tone']))) drawn = drawn.filter(([, word]) => !within(word, ['tone']));
  const things = [...drawn.map(([id, word]) => [id, Math.max(0, text.indexOf(word)), word]), ...[...of('idiom'), ...of('thing')].map(([, id, at]) => [id, at, ''])].sort((a, b) => a[1] - b[1]).slice(0, 3);
  const many = [...new Set(things.filter(([id, , word]) => PLURAL_WORD.test(word) && own(PLURAL, id)).map(([id]) => id))];
  // Each colour goes with the nearest thing.
  const tones = [];
  for (const [kind, tone, at] of [...of('many'), ...of('tone')]) {
    const near = things.filter(([id]) => own(THINGS, id) || (kind === 'tone' && SAID[id][0] === 'thing')).sort((a, b) => Math.abs(a[1] - at) - Math.abs(b[1] - at))[0];
    if (near) tones.push([near[0], tone]); else if (!things.length && kind === 'tone') tones.push(['', tone]);
  }
  // The backgrounds of the app stay out when their word is already told: a storm is a storm once, and a roller coaster is no mountain.
  const [spot = '', word = '', from] = placeSaid(traits, title) ?? [];
  const told = from === 'title' ? within(word, ['idiom', 'place', 'weather', 'season']) || things.some((x) => x[2] !== word && x[2].includes(word)) : of('place').length > 0;
  const place = told || (spot === 'cordillera' && things.some(([id]) => id === 'montana')) ? '' : spot;
  return { things: things.map(([id]) => id), place, said: ['place', 'season', 'hour', 'weather'].flatMap((k) => of(k).slice(0, k === 'place' ? 2 : 1).map(([, id]) => id)), many, tones };
}
const spokenAt = (title) => title.normalize('NFC');

const COLOURED = /\b(?:red|golden|gold|dark|white|black|pale|silver|brass|bronze|glass|carved stone|leather|clear|old|great old|worn|torn|tarnished|rusted)\s/;
const REPLACES = new Set('red blue green yellow black white pink violet grey gold silver glass paper plastic wooden steel rusty new'.split(' '));
/** One thing in words, with its number, its colour and its state. */
function thingSaid(id, many, tones) {
  if (own(SAID, id)) { const say = SAID[id][1]; return tones.length && SAID[id][0] === 'thing' ? dress(say, tones) : say; }
  const count = tones.map((x) => SAID[x]).find((x) => x?.[0] === 'many')?.[1];
  const plural = own(PLURAL, id) && (many || count);
  let say = plural ? PLURAL[id] : THINGS[id];
  say = dress(say, tones.filter((x) => SAID[x]?.[0] === 'tone'));
  return count && plural ? `${count} ${say}` : say;
}
function dress(say, tones) {
  for (const id of tones) {
    const word = SAID[id]?.[1];
    if (!word || say.includes(word) || (id === 'broken' && /cracked|shattered/.test(say)) || (id === 'long' && !/road|bridge|track|wall|train|snake|ladder|shadow|river/.test(say))) continue;
    if (REPLACES.has(id)) say = say.replace(COLOURED, '');
    if (['tiny', 'huge'].includes(id)) say = say.replace(/\b(?:tall|great old|huge|small|giant|tiny)\s/, '');
    if (id === 'broken') say = say.replace('lit ', '');
    say = say.replace(/^(?:(an?|one|the)\s)?/, (_, article) => (article ? `${article === 'an' || article === 'a' ? (/^[aeiou]/.test(word) ? 'an' : 'a') : article} ${word} ` : `${word} `));
  }
  return say;
}
const listed = (x) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0]);
/** Only what the app knows survives: this comes from a request. */
function clean(p) {
  const arr = (x) => (Array.isArray(x) ? x : []);
  const thing = (id) => own(THINGS, id) || (own(SAID, id) && ['idiom', 'thing'].includes(SAID[id][0]));
  return {
    place: own(WHERE, p?.place) ? p.place : '',
    things: arr(p?.things).filter(thing).slice(0, 3),
    said: arr(p?.said).filter((id) => own(SAID, id) && ['place', 'season', 'hour', 'weather'].includes(SAID[id][0])).slice(0, 5),
    many: arr(p?.many).filter((id) => own(PLURAL, id)),
    tones: arr(p?.tones).filter((x) => Array.isArray(x) && (x[0] === '' || thing(x[0])) && own(SAID, x[1]) && ['tone', 'many'].includes(SAID[x[1]][0])).slice(0, 6),
  };
}

/** The scene of the order in one sentence, or null when nothing was named. */
function sceneOf(traits, picture) {
  const { place, things: all, said, many, tones } = clean(picture);
  const theme = THEMES[topicsOf(traits)[0][0]];
  const of = (kind) => said.filter((id) => SAID[id][0] === kind).map((id) => SAID[id][1]);
  const things = all.filter((x) => x !== place); // dunes among dunes say nothing: the place already is that thing
  if (!things.length && !place && !said.length) return null;
  const spots = of('place');
  // A place said with its own words goes before the backgrounds of the app; the two of them together only when both were named.
  const where = spots.length ? [...spots, ...(place ? [WHERE[place]] : [])].join(', ') : place ? WHERE[place] : of('weather').length || of('season').length || theme.hour ? 'in a wide open landscape' : 'in a wide, bare space';
  const flat = tones.filter(([id]) => id === '').map(([, t]) => SAID[t][1]);
  if (!things.length && !place && !spots.length) return [PLACE[topicsOf(traits)[0][0]], ...of('season'), ...of('weather'), ...of('hour')].join(' ');
  const what = things.length ? listed(things.map((id) => thingSaid(id, many.includes(id), tones.filter((x) => x[0] === id).map((x) => x[1])))) : `a vast${flat.length ? ` ${flat.join(', ')}` : ''} empty view`;
  return [`${spots.length ? what.replace(' leading nowhere', '') : what}${what.includes(',') ? ',' : ''}`, where, ...of('season'), ...of('weather'), ...of('hour')].join(' ').replace(/ (in|on) (deep winter|spring,|high summer|autumn,|a (?:cold|frozen|burning|rainy|grey|slow|quiet|Friday))/, ', $1 $2');
}

/** The order for the image model. `colors` are the five inks of the cover; `picture` comes from pictureOf. */
export function imagePrompt(traits, colors = [], picture = null) {
  const [id] = topicsOf(traits)[0];
  const theme = THEMES[id];
  const inks = [...new Set(colors.map((c) => near([1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)))))].slice(0, 4);
  const scene = sceneOf(traits, picture) ?? PLACE[id];
  const look = LOOK[traits.family] ?? LOOK.pop;
  const hour = theme.hour && !/night|dawn|dusk|noon|light|storm|sea$|midnight|morning|evening|rain|snow|fog/.test(scene) ? ` ${HOUR[theme.hour]}` : '';
  return [
    `${scene[0].toUpperCase()}${scene.slice(1)}${hour}.`,
    `${look[0].toUpperCase()}${look.slice(1)}, ${traits.bpm < 90 ? 'still and spacious' : traits.bpm > 135 ? 'tense, full of movement' : 'balanced composition'}, ${traits.minor ? 'melancholic' : 'hopeful'} mood.`,
    inks.length ? `Colour palette of ${inks.join(', ')}.` : '',
    `${(clean(picture).things.length > 1 ? 'Everything gathered' : 'One clear subject')} in the middle, calm and open space above and below it, the picture fills the whole square to its edges. A deserted place with bare, unmarked surfaces.`,
  ].filter(Boolean).join(' ');
}
export const THINGS_OF_SYMBOLS = THINGS;
export const PLACES_OF_WORDS = WHERE;
export const PLACES_OF_THEMES = PLACE;
