// The rest of what a title says, for the image model: where, when, in what weather, how many, of what colour, and the
// phrases whose words mean another thing together. The drawings of the app are in names.js; here is what has no drawing.
// Words as in names.js: stems, with $ for a whole word and «_» between words that go together.
import { finder, spokenTitle } from './themes.js';

/** Several words that are one thing. They hide their words from the rest: a dandelion is neither a tooth nor a lion. */
const IDIOM = {
  dandelion: ['diente_de_león dientes_de_león diente_de_leon dientes_de_leon dandelion', 'a dandelion losing its seeds to the wind'],
  cardhouse: ['castillo_de_naipes casa_de_naipes house_of_cards מגדל_קלפים', 'a fragile house of playing cards'],
  fireescape: ['escalera_de_incendios fire_escape', 'an iron fire escape on a brick wall'],
  ghosttown: ['pueblo_fantasma ciudad_fantasma ghost_town עיר_רפאים', 'an abandoned town of wooden houses, dust in its only street'],
  glasscastle: ['castillo_de_cristal castillo_de_vidrio glass_castle ארמון_זכוכית', 'a castle made of clear glass'],
  sandcastle: ['castillo_de_arena castillos_de_arena sand_castle sandcastle ארמון_חול ארמונות_בחול', 'a sand castle near the tide'],
  thorncrown: ['corona_de_espinas crown_of_thorns כתר_קוצים', 'a crown woven of long thorns'],
  stoneheart: ['corazón_de_piedra corazon_de_piedra heart_of_stone stone_heart לב_אבן לב_של_אבן', 'a heart carved in grey stone'],
  goldheart: ['corazón_de_oro corazon_de_oro heart_of_gold לב_זהב לב_של_זהב', 'a heart of solid gold'],
  clockheart: ['corazón_de_reloj corazon_mecánico corazón_mecánico clockwork_heart mechanical_heart', 'a brass heart full of clockwork gears'],
  cateyes: ['ojos_de_gato cat_eyes cat’s_eyes עיני_חתול', 'a cat with bright eyes in the shadow'],
  fishout: ['pez_fuera_del_agua fish_out_of_water דג_מחוץ_למים', 'a shining fish lying on dry cracked ground'],
  markedcards: ['cartas_marcadas marked_cards baraja', 'worn playing cards spread on a dark table, seen from their back'],
  cherrybomb: ['cherry_bomb', 'two cherries with a burning fuse for a stem'],
  bonedance: ['skeleton_dance danza_de_huesos baile_de_esqueletos', 'pale bones hanging from strings like a dancing puppet'],
  deadphone: ['dead_phone teléfono_muerto telefono_muerto', 'an old telephone with its cable cut'],
  nostrings: ['guitarra_sin_cuerdas stringless_guitar', 'an old guitar with bare pegs, its broken strings on the floor'],
  shootingstars: ['estrella_fugaz estrellas_fugaces lluvia_de_estrellas shooting_star falling_star כוכב_נופל כוכבים_נופלים', 'shooting stars crossing the sky'],
  silk: ['spider_silk tela_de_araña', 'a spider web of silver silk with drops of dew'],
  lemontree: ['limonero lemon_tree עץ_לימון', 'a lemon tree heavy with fruit'],
  waterlily: ['nenúfar nenufar water_lil', 'a water lily'],
  lighthousekeeper: ['farero', 'a lighthouse with one lit window'],
};
/** Things a title can name that the app has no drawing for. */
const THING = {
  sheep: ['oveja cordero rebaño sheep$ lamb$ כבשה כבשים', 'a flock of sheep'],
  mermaid: ['sirenas$ sirena$ mermaid בת_ים בנות_ים', 'the silver tail of a mermaid above the waves'],
  poison: ['veneno poison venom רעל', 'a small glass vial of glowing green poison'],
  treasure: ['tesoro treasure אוצר', 'an open treasure chest'],
  thorns: ['espina thorn קוץ קוצים', 'long thorns'],
  honey: ['miel$ honey$ דבש', 'a jar of golden honey'],
  cuffs: ['esposas$ grilletes handcuff shackle אזיקים', 'steel handcuffs, open'],
  kingdom: ['reino$ reinos kingdom ממלכה', 'the towers of a kingdom far away'],
  neighbour: ['vecin neighbour neighbor שכן שכנה שכנים', 'the lit windows of the house next door'],
  gate: ['portón verja$ gates$ gate$ שער$', 'a tall iron gate'],
  elevator: ['ascensor elevator מעלית', 'the open doors of an old elevator'],
  lemonade: ['limonada lemonade לימונדה', 'a glass jug of lemonade'],
  statue: ['estatua statue פסל', 'an old statue covered in moss'],
  fountain: ['fuente$ fountain מזרקה', 'a stone fountain'],
  bench: ['banco_del_parque bench ספסל', 'an empty bench'],
  smoke: ['humo smoke עשן', 'a thin column of smoke'],
  ashes: ['ceniza ashes$ ash$ אפר', 'grey ashes still glowing'],
  iron: ['hierro$ iron$ ברזל', 'a heavy iron anvil'],
  shadow: ['sombra shadow צל$ צללים', 'a very long shadow on the ground'],
  curtain: ['cortina telón curtain וילון', 'a heavy velvet curtain'],
  swing: ['columpio swing$ נדנדה', 'an empty swing'],
  toys: ['juguete toy$ toys צעצוע', 'old wooden toys'],
  shell: ['concha$ caracola seashell shell$ צדף', 'a sea shell'],
  signal: ['señal$ signal אות$', 'a blinking signal light'],
  blackbird: ['mirlo blackbird קיכלי', 'a blackbird'],
  bird: ['pájaro pajaro bird$ birds ציפור ציפורים', 'a small bird'],
  machine: ['máquina maquina machine מכונה', 'a strange old machine of brass and glass'],
};
/** Where it happens. It says more than the backgrounds of the app, and goes before them. */
const PLACE = {
  harbour: ['puerto$ puertos muelle embarcadero harbour harbor$ port$ dock$ docks pier$ נמל', 'in a small harbour with stone quays and moored boats'],
  station: ['estación$ estacion$ estaciones_de_tren andén anden$ train_station platform$ station$ תחנה תחנת', 'on the platform of an old railway station'],
  airport: ['aeropuerto airport שדה_תעופה', 'on the runway of an empty airport'],
  rooftop: ['azotea tejado terraza roof גג$ גגות', 'on a rooftop above the city'],
  cellar: ['sótano sotano bodega$ basement cellar מרתף', 'going down into a dark cellar'],
  attic: ['ático atico desván desvan attic עליית_גג', 'in a dusty attic'],
  beach: ['playa orilla costa$ beach shore$ seaside coast$ חוף', 'on a wide empty beach'],
  river: ['río$ rio$ ríos river ribera נהר', 'beside a slow river'],
  lake: ['lago$ laguna lake$ אגם', 'by a still lake'],
  island: ['isla$ islas island אי$', 'on a small island'],
  garden: ['jardín jardin garden גן$ גינה', 'in an overgrown garden'],
  kitchen: ['cocina$ kitchen מטבח', 'in an old kitchen'],
  bedroom: ['habitación habitacion cuarto$ dormitorio bedroom חדר$', 'in a quiet bedroom'],
  corridor: ['pasillo corredor$ hallway corridor מסדרון', 'at the end of a long corridor'],
  balcony: ['balcón balcon balcony מרפסת', 'on a small balcony'],
  hotel: ['hotel motel מלון', 'outside a lonely roadside hotel'],
  school: ['escuela colegio school$ בית_ספר', 'in an empty classroom'],
  church: ['iglesia catedral church cathedral כנסייה', 'inside a silent cathedral'],
  market: ['mercado$ market$ שוק$', 'in a market at closing time'],
  factory: ['fábrica fabrica$ factory בית_חרושת', 'inside a huge abandoned factory'],
  theatre: ['teatro cine$ escenario theatre theater cinema stage$ תיאטרון קולנוע במה', 'on the stage of an old theatre'],
  dancefloor: ['bailar baila$ baile$ bailando pista_de_baile dance$ dancing dancefloor ריקוד לרקוד', 'on an empty dance floor under a mirror ball'],
  tunnel: ['túnel tunel tunnel מנהרה', 'inside a long tunnel'],
  subway: ['metro$ subway underground$ רכבת_תחתית', 'in an empty subway station'],
  park: ['parque$ park$ פארק', 'in an empty park'],
  village: ['pueblo$ aldea village town$ כפר', 'in a small village of white houses'],
  suburb: ['barrio$ barrios vecindario suburb neighborhood neighbourhood שכונה', 'in a quiet neighbourhood'],
  laundry: ['lavandería lavanderia laundry laundromat מכבסה', 'in a laundromat with all its lights on'],
  lane: ['callejón callejon alley$ lane$ סמטה', 'in a narrow lane'],
  highway: ['autopista highway motorway freeway כביש_מהיר', 'on a straight highway to the horizon'],
  doorstep: ['at_the_door a_la_puerta en_la_puerta על_הסף', 'at the threshold of a dark house'],
  hill: ['colina cerro$ loma$ hill$ hills גבעה', 'on top of a round hill'],
  cave: ['cueva caverna cave$ מערה', 'inside a deep cave'],
  field: ['pradera trigal field$ fields meadow שדה', 'in a wide field'],
  graveyard: ['cementerio graveyard cemetery בית_קברות', 'among old gravestones'],
  desert: ['desierto desert מדבר', 'in an endless desert'],
  nowhere: ['ninguna_parte to_nowhere שום_מקום', 'in the middle of an empty plain'],
  north: ['norte$ north$ צפון', 'in the far icy north'],
  south: ['sur$ south$ דרום', 'in a warm southern land'],
};
const SEASON = {
  winter: ['invierno invernal winter חורף', 'in deep winter, snow on the ground'],
  spring: ['primavera spring$ אביב', 'in spring, everything in blossom'],
  summer: ['verano summer קיץ', 'in high summer'],
  autumn: ['otoño otoñal autumn סתיו', 'in autumn, the ground covered in dry leaves'],
  december: ['diciembre december דצמבר', 'on a cold December day'],
  january: ['enero january ינואר', 'on a frozen January day'],
  august: ['agosto august אוגוסט', 'on a burning August day'],
  april: ['abril april אפריל', 'on a rainy April day'],
  november: ['noviembre november נובמבר', 'on a grey November day'],
  sunday: ['domingo sunday יום_ראשון', 'on a slow Sunday'],
  saturday: ['sábado sabado saturday שבת$', 'on a quiet Saturday'],
  monday: ['lunes$ monday יום_שני', 'on a grey Monday'],
  friday: ['viernes friday יום_שישי', 'on a Friday evening'],
};
const HOUR = {
  midnight: ['medianoche midnight חצות', 'at midnight'],
  night: ['noche$ noches nocturn night$ nights nocturn לילה$ לילות', 'at night'],
  dawn: ['amanecer alba$ madrugada dawn$ sunrise זריחה שחר$', 'at dawn'],
  morning: ['mañana$ mañanas morning בוקר', 'in soft morning light'],
  noon: ['mediodía mediodia noon$ צהריים', 'at noon'],
  six: ['a_las_seis at_six בשש', 'at six in the morning'],
  dusk: ['atardecer ocaso crepúsculo crepusculo tarde$ sunset dusk$ evening שקיעה ערב$', 'at dusk'],
};
const WEATHER = {
  rain: ['lluvia lluvios llueve llover rain גשם', 'in falling rain, with wet reflections'],
  snow: ['nieve nevada nevando snow שלג', 'in thick falling snow'],
  storm: ['tormenta tempestad storm סערה', 'under a violent storm'],
  fog: ['niebla bruma neblina fog$ mist$ misty ערפל', 'wrapped in thick fog'],
  wind: ['viento wind$ windy רוח$', 'in a strong wind'],
  ice: ['hielo helado$ congelad ice$ frozen קרח קפוא', 'covered in ice'],
  heat: ['calor$ heat$ חום$', 'in trembling heat'],
  underwater: ['bajo_el_agua bajo_el_mar underwater under_the_sea מתחת_למים', 'under clear water'],
};
/** Said of a thing: colour, matter and state. */
const TONE = {
  red: ['rojo$ roja$ rojos rojas colorad red$ scarlet אדום אדומה אדומים אדומות', 'red'],
  blue: ['azul$ azules blue$ כחול כחולה כחולים כחולות', 'blue'],
  green: ['verde$ verdes green$ ירוק ירוקה', 'green'],
  yellow: ['amarill yellow צהוב צהובה', 'yellow'],
  black: ['negro$ negra$ negros negras black$ שחור שחורה שחורים', 'black'],
  white: ['blanco$ blanca$ blancos blancas white$ לבן לבנה לבנים', 'white'],
  pink: ['rosad pink$ ורוד ורודה', 'pink'],
  violet: ['violeta morad púrpura purpura purple violet$ סגול', 'violet'],
  grey: ['gris$ grises gray$ grey$ אפור', 'grey'],
  gold: ['dorad de_oro golden gold$ זהב מוזהב', 'golden'],
  silver: ['platead de_plata silver כסף$', 'silver'],
  glass: ['de_cristal de_vidrio glass$ זכוכית', 'glass'],
  paper: ['de_papel paper$ נייר', 'paper'],
  plastic: ['de_plástico de_plastico plastic פלסטיק', 'shiny plastic'],
  wooden: ['de_madera wooden עץ$', 'wooden'],
  steel: ['de_acero de_metal de_hierro steel$ metal$', 'steel'],
  electric: ['eléctric electric$ electric חשמלי', 'electric, sparkling'],
  broken: ['roto$ rota$ rotos rotas quebrad broken shattered שבור שבורה', 'broken'],
  old: ['viejo$ vieja$ viejos viejas antigu old$ ancient ישן ישנה', 'very old'],
  new: ['nuevo$ nueva$ nuevos nuevas new$ חדש חדשה חדשות', 'brand new'],
  tiny: ['pequeñ diminut little$ small$ tiny$ קטן קטנה', 'tiny'],
  huge: ['gigante enorme inmens giant huge$ ענק', 'enormous'],
  long: ['largo$ larga$ long$ ארוך ארוכה', 'very long'],
  open: ['abiert open$ פתוח פתוחה', 'wide open'],
  closed: ['cerrad closed$ shut$ סגור סגורה עצומות עצומים', 'closed'],
  empty: ['vacío$ vacía$ vacio$ vacia$ empty$ ריק ריקה', 'empty'],
  rusty: ['oxidad rusty$ rusted חלוד', 'rusted'],
  burning: ['ardiendo en_llamas quemad burning$ בוער בוערת', 'burning'],
  sleeping: ['dormid sleeping dormant ישן$', 'sleeping'],
  lost: ['perdid lost$ אבוד אבודה', 'lost, half buried'],
  lit: ['encendid lit$ דולק', 'glowing'],
};
const MANY = {
  two: ['dos$ two$ שני$ שתי$', 'two'], three: ['tres$ three$ שלושה שלוש$', 'three'], seven: ['siete$ seven$ שבע$ שבעה', 'seven'],
  hundred: ['cien$ cientos hundred מאה$ מאות', 'hundreds of'], thousand: ['mil$ miles thousand אלף$ אלפי', 'thousands of'],
  all: ['todas_las todos_los all_the כל_ה', 'many'],
};
const KINDS = { idiom: IDIOM, thing: THING, place: PLACE, season: SEASON, hour: HOUR, weather: WEATHER, tone: TONE, many: MANY };
/** id → [kind, what is said to the model]. */
export const SAID = Object.fromEntries(Object.entries(KINDS).flatMap(([kind, map]) => Object.entries(map).map(([id, [, say]]) => [id, [kind, say]])));
const finders = Object.entries(KINDS).flatMap(([kind, map]) => Object.entries(map).flatMap(([id, [words]]) => words.split(' ').map((w) => [kind, id, w])))
  .sort((a, b) => (b[0] === 'idiom') - (a[0] === 'idiom') || b[2].length - a[2].length).map(([kind, id, w]) => [kind, id, finder([w])]);

/**
 * What the title says besides its drawings, in its order: { list: [[kind, id, at, length]], rest }. `rest` is the title with
 * the words of its phrases hidden, so that they are not read again one by one.
 */
export function readTitle(name) {
  const title = spokenTitle(name).normalize('NFC');
  let [open, rest] = [title, title];
  const list = [];
  for (const [kind, id, re] of finders) {
    open = open.replace(re, (word, ...a) => {
      const at = a.find((x) => typeof x === 'number');
      if (!list.some((x) => x[1] === id)) list.push([kind, id, at, word.length]);
      if (kind === 'idiom') rest = rest.slice(0, at) + '\u0001'.repeat(word.length) + rest.slice(at + word.length);
      return '\u0001'.repeat(word.length);
    });
  }
  return { list: list.sort((a, b) => a[2] - b[2]), rest };
}
