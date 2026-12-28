// What a song talks about, found in its title and its words without leaving the computer. Spanish, English and Hebrew.
// Each theme: [name for people, words, literal symbols, metaphors, abstract ideas, hour, weather, feeling].
// Words are stems: they match the beginning of a word. A word ending in $ must match whole.
const T = {
  noche: ['la noche', 'noche anochec madrugad medianoche oscur trasnoch insomni night midnight dark$ darkness ליל לילה חושך', 'luna lunallena buho farola estrella', 'ventana vela polilla cama', 'agujero fases ondas', 'noche', '', 'misterio'],
  luna: ['la luna', 'luna$ lunas lunar moon ירח', 'luna lunallena fases', 'lobo polilla espejo', 'circulos ondas', 'noche', '', 'misterio'],
  estrellas: ['las estrellas', 'estrella constelaci cometa galaxi cosmos cosmic universo star$ stars starlight galaxy universe כוכב גלקסי יקום', 'estrella constelacion cometa planeta', 'escalerahilo faro cohete', 'prisma agujero', 'noche', '', 'asombro'],
  sol: ['el sol', 'sol$ soles soleado sunlight sunshine sun$ sunny שמש', 'sol girasol', 'limon ventana', 'ondas circulos', 'dia', 'sol', 'alegria'],
  amanecer: ['el amanecer', 'amanec alba$ aurora mañana$ despert dawn sunrise morning wake woke זריחה שחר בוקר', 'sol montana', 'puerta taza ventana', 'circulos ondas', 'alba', '', 'esperanza'],
  atardecer: ['el atardecer', 'atardec ocaso poniente sunset dusk twilight שקיעה', 'sol dunas isla', 'silla carretera', 'ondas', 'tarde', '', 'nostalgia'],
  lluvia: ['la lluvia', 'lluvi llov lluev llueve aguacer rain$ rains rainy raining downpour גשם טיפות', 'lluvia paraguas gota', 'ventana silla', 'ondas prisma', '', 'lluvia', 'tristeza'],
  tormenta: ['la tormenta', 'torment rayo trueno relampag relámpag tempest huracan huracán storm thunder lightning hurricane סערה ברק רעם', 'rayo ola nube', 'barcopapel cuervo faro', 'espiral', '', 'tormenta', 'rabia'],
  niebla: ['la niebla', 'niebla brum$ bruma neblina humo$ fog foggy mist haze smoke ערפל עשן', 'nube pino', 'caminante faro mano', 'ondas prisma', '', 'niebla', 'misterio'],
  frio: ['el invierno', 'inviern nieve hielo helad frio$ frío$ congel winter snow ice$ frozen cold$ חורף שלג קרח קור', 'copo pino arbolseco', 'taza silla', 'prisma cubo', '', 'nieve', 'soledad'],
  verano: ['el verano', 'veran playa arena$ palmera vacacion limonad azotea piscina helado$ sandia lemonade rooftop pool$ summer beach sand$ palm קיץ חוף חול', 'isla sol ola', 'limon bicicleta', 'circulos', 'dia', 'sol', 'alegria'],
  mar: ['el mar', 'mar$ mares marea barco$ barcos veler marinero boat$ boats sailor ocean océan olas ola$ orilla puerto naufrag sea$ seas wave waves tide shore harbor harbour sail ים גל$ גלים אוקיינוס נמל', 'ola ancla barcopapel ballena', 'faro botella pez', 'ondas infinito', '', '', 'calma'],
  rio: ['el agua', 'rio$ río$ rios ríos agua lago fuente hundi ahog nadar river water lake drown swim deep$ נהר מים אגם לטבוע', 'gota pez ola', 'botella medusa', 'ondas', '', '', 'calma'],
  fuego: ['el fuego', 'fuego arde arder ardi llama$ llamas ceniza quem incendi hoguer brasa fire$ burn flame ash$ ashes ember אש$ להב אפר בוער שריפה', 'llama cerilla volcan', 'polilla rosa carta', 'espiral', 'noche', '', 'rabia'],
  montana: ['la montaña', 'montañ cumbre cima$ sierra mountain summit peak$ climb הר$ הרים פסגה', 'montana pino', 'escalera tienda', 'piramide', '', '', 'asombro'],
  desierto: ['el desierto', 'desiert duna sequia sequía sed$ desert dune thirst נגב מדבר צמא', 'dunas cactus', 'puerta piramide escalera', 'infinito', 'dia', 'sol', 'soledad'],
  bosque: ['el bosque', 'bosque arbol árbol raiz raíz raic raíc hojas$ rama selva forest tree$ trees root roots leaves woods jungle יער עץ$ עצים שורש עלים', 'arbol pino hoja', 'ciervo puerta seta', 'espiral', '', '', 'calma'],
  flor: ['las flores', 'flor$ flores floreci rosa$ rosas jardin jardín pétalo petalo primaver flower rose$ roses garden bloom spring$ פרח פרחים שושנ ורד גן$ אביב', 'rosa tulipan girasol amapola', 'mano calavera', 'circulos', 'dia', '', 'ternura'],
  ciudad: ['la ciudad', 'ciudad calle barrio asfalto edifici semafor semáfor neón neon metro$ city street town downtown skyline traffic subway עיר רחוב רחובות שכונה', 'edificio farola semaforo puente', 'laberinto ventana gato', 'cubo prisma', 'noche', '', 'prisa'],
  casa: ['la casa', 'casa$ casas hogar cocina techo pared vuelvo volver regres home$ house kitchen roof wall$ walls בית$ הביתה קירות', 'casa puerta ventana', 'llave silla taza', 'cubo', '', '', 'nostalgia'],
  puerta: ['una puerta', 'puerta umbral cruzar entrar salida cerradura door doors gate exit enter threshold דלת שער יציאה', 'puerta arco llave', 'espejo escalera', 'imposible', '', '', 'misterio'],
  camino: ['el camino', 'camin carretera viaj autopist kilometr kilómetr rumbo irme marcha highway road$ roads journey travel miles drive drivin walk walking wander דרך$ דרכים כביש מסע נסיעה ללכת', 'carretera caminante coche brujula', 'maleta golondrina escalera', 'infinito', '', '', 'libertad'],
  tren: ['un tren', 'tren$ trenes estacion$ estación vagon vagón andén anden rieles train station railway רכבת תחנה', 'tren vias', 'maleta reloj', 'infinito', '', '', 'nostalgia'],
  adios: ['una despedida', 'adios adiós despedi marchar abandon dejaste dejast goodbye farewell leave leaving left$ gone$ שלום$ להתראות פרידה עזבת הלכת', 'mano maleta', 'silla globo tren', 'circulos agujero', 'tarde', '', 'tristeza'],
  amor: ['el amor', 'amor amar amad quier querer querid enamor cariño love lover loving darling honey baby אהבה אהוב אוהב', 'corazon carta rosa', 'polilla granada llama', 'circulos infinito', '', '', 'ternura'],
  beso: ['un beso', 'beso besar labio boca$ piel$ abrazo caricia kiss lips mouth skin$ touch hug$ נשיק שפתיים עור$ חיבוק', 'labios pareja', 'limon rosa', 'circulos', 'noche', '', 'deseo'],
  desamor: ['un corazón roto', 'desamor roto$ rota$ romper rompi rompí herida cicatriz duel$ traicion traición mentira broken$ break$ heartbreak wound scar betray lies$ liar שבור פצע צלקת שקר בגיד', 'corazonroto daga', 'tijeras espejo carta', 'circulos', '', '', 'tristeza'],
  soledad: ['la soledad', 'sol[oa]$ soledad ausenc vaci vací nadie extrañ falta$ alone lonely loneliness empty nobody miss$ missing without$ לבד בדידות ריק חסר בלעדיך', 'silla caminante', 'arbolseco luna ventana', 'agujero', '', '', 'soledad'],
  memoria: ['la memoria', 'record recuer memori olvid ayer pasado fotografi foto$ fotos remember memory memories forget yesterday past$ photograph זכרון זיכרון זוכר שכח אתמול עבר$ תמונה', 'camara casete libro', 'silla espejo amapola', 'espiral infinito', 'tarde', '', 'nostalgia'],
  tiempo: ['el tiempo', 'tiempo reloj hora$ horas minuto segundo siempre eterno etern tarde$ time$ clock hour hours minute second$ seconds forever eternal late$ זמן שעון שעה שעות דקה לנצח נצח', 'reloj arena', 'vela arbolseco fases', 'infinito espiral', '', '', 'nostalgia'],
  infancia: ['la infancia', 'niñ infanc jugar jugab juguet abuel mamá mama$ papá papa$ child kid$ kids childhood toy play$ mother father ילד ילדות אמא אבא סבתא סבא', 'globo noria bicicleta', 'barcopapel avionpapel', 'circulos', 'dia', '', 'nostalgia'],
  sueno: ['un sueño', 'sueñ soñ dormir dormid pesadill dream sleep asleep nightmare חלום חולם לישון שינה סיוט', 'cama luna nube', 'escalerahilo medusa puerta', 'imposible espiral', 'noche', '', 'misterio'],
  mirada: ['una mirada', 'ojo$ ojos mirada mirar miras mirando ver$ lágrima lagrima llor eye$ eyes look$ looking stare tear$ tears cry$ crying עין עיניים מבט דמע לבכות בוכה', 'ojo gota', 'espejo camara mascara', 'circulos ondas', '', '', 'deseo'],
  espejo: ['un espejo', 'espejo reflej identidad quien$ quién$ mascara máscara mirror reflection myself mask$ מראה$ השתקפות מסכה', 'espejo mascara perfil', 'gato puerta', 'imposible', '', '', 'misterio'],
  mente: ['la cabeza', 'mente cabeza pienso pensar pensamient locur loco$ loca$ ansied mind$ head$ think thought thinking crazy mad$ anxiety מחשב ראש$ חושב משוגע חרדה', 'perfil', 'laberinto espiral serpiente', 'imposible laberinto', '', '', 'inquietud'],
  muerte: ['la muerte', 'muert morir muero tumba fantasma alma$ almas espiritu espíritu death dead die$ dying grave ghost soul$ souls spirit מוות מת$ למות קבר רוח נשמה', 'calavera cuervo', 'vela amapola polilla', 'agujero', 'noche', '', 'misterio'],
  rabia: ['la rabia', 'rabia furia odio$ odiar grit guerra sangre pelea golpe rage fury hate scream war$ blood fight$ punch זעם שנאה צעק מלחמה דם$ קרב', 'rayo daga lobo', 'volcan cerilla serpiente', 'espiral', '', 'tormenta', 'rabia'],
  libertad: ['la libertad', 'libertad libre$ libres volar vuelo alas$ pajaro pájaro free$ freedom fly$ flying wings bird$ birds חופש חופשי לעוף כנפיים ציפור', 'golondrina paloma', 'avionpapel globo tijeras', 'infinito', 'dia', '', 'libertad'],
  encierro: ['un encierro', 'jaula encerr prision prisión cadena atrap cage prison locked chain trapped כלא כלוב נעול שרשר', 'candado cadena', 'ventana laberinto', 'cubo', '', '', 'inquietud'],
  secreto: ['un secreto', 'secret callar silenc escond ocult silence quiet$ hidden hide$ whisper סוד שקט$ שתיקה להסתיר לחיש', 'llave candado', 'labios gato carta', 'agujero laberinto', 'noche', '', 'misterio'],
  mensaje: ['un mensaje', 'carta$ cartas mensaj llamad telefon teléfon palabra escrib letter letters message call$ calling phone word$ words write מכתב הודעה טלפון מילה מילים לכתוב', 'carta telefono botella', 'avionpapel paloma pluma', 'ondas', '', '', 'nostalgia'],
  fiesta: ['la fiesta', 'fiesta bail danza cumbia celebr brind party dance dancing club$ drink celebrate מסיבה לרקוד ריקוד לחגוג', 'pareja globo noria', 'corona limon', 'prisma ondas', 'noche', '', 'alegria'],
  musica: ['la música', 'music músic cancion canción cantar canto$ guitarra radio$ melod song$ songs sing$ singing guitar melody sound$ שיר$ שירים לשיר מוזיקה גיטרה מנגינה', 'vinilo guitarra radio microfono', 'campana golondrina teclas', 'ondas prisma', '', '', 'alegria'],
  maquina: ['una máquina', 'maquina máquina robot electric eléctric codigo código pantalla sistema machine electric digital code$ screen system circuit cyber מכונה רובוט חשמל דיגיטל מסך', 'robot engranaje television', 'mano ojo', 'cubo prisma', 'noche', '', 'inquietud'],
  espacio: ['el espacio', 'espacio orbita órbita planeta astronaut marte$ saturno satelit satélit cohete space orbit planet mars$ saturn rocket gravity חלל מאדים כוכב לכת מסלול', 'planeta cohete satelite', 'caminante medusa puerta', 'agujero', 'noche', '', 'asombro'],
  poder: ['el poder', 'poder$ rey$ reina corona trono imperio oro$ dinero king$ queen crown throne empire gold$ money מלך מלכה כתר זהב כסף', 'corona diamante columna', 'serpiente dado', 'piramide', '', '', 'orgullo'],
  azar: ['la suerte', 'suerte azar apuest dado$ dados luck$ lucky gamble dice chance fate destiny destino מזל גורל הימור', 'dado naipe', 'mano tijeras', 'prisma', '', '', 'inquietud'],
  fe: ['la fe', 'dios cielo$ rezar oracion oración ángel angel$ iglesia milagro god$ heaven pray angel church miracle אלוהים שמיים תפילה מלאך', 'manoojo campana vela', 'escalera paloma', 'circulos', 'alba', '', 'esperanza'],
  subida: ['una subida', 'subir levant crecer luchar seguir resist rise rising stand$ strong survive grow לעלות לקום להמשיך חזק', 'escalera montana', 'pino trigo arbol', 'piramide', 'alba', '', 'esperanza'],
  animal: ['un animal', 'lobo gato$ perro caballo serpiente ballena mariposa tigre león leon$ wolf cat$ snake whale butterfly tiger lion animal beast זאב חתול נחש פרפר אריה חיה', 'lobo gato serpiente ballena mariposa', 'mascara', 'espiral', '', '', 'asombro'],
  historia: ['la historia', 'historia antigu ruina templo reino$ leyenda ancient ruin temple kingdom legend history עתיק מקדש ממלכה אגדה היסטוריה', 'columna vasija piramide', 'libro arbolseco', 'infinito', '', '', 'asombro'],
};
export const THEMES = Object.fromEntries(Object.entries(T).map(([id, [name, words, literal, metaphor, abstract, hour, weather, feeling]]) => [id, { name, words: words.split(' '), literal: literal.split(' '), metaphor: metaphor.split(' '), abstract: abstract.split(' '), hour, weather, feeling }]));
export const THEME_IDS = Object.keys(THEMES);

const HE = /[\u05d0-\u05ea]/;
const LETTER = '[\\p{L}\\p{M}]';
const finals = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
/** Pattern that finds words by their stems, in any of the three languages. «_» stands for a space. */
export const finder = (words) => new RegExp(words.map((x) => {
  const w = x.replaceAll('_', '\\s+');
  const whole = w.endsWith('$');
  const body = whole ? w.slice(0, -1) : w;
  // Hebrew glues short words to the front, and changes the last letter when an ending follows.
  if (HE.test(body)) return `(?<!${LETTER})[והבלכמש]{0,2}${whole || !finals[body.at(-1)] ? body : `${body.slice(0, -1)}(?:${body.at(-1)}|${finals[body.at(-1)]})`}${whole ? `(?!${LETTER})` : ''}`;
  return `(?<!${LETTER})${body}${whole ? `(?!${LETTER})` : ''}`;
}).join('|'), 'giu');
const patterns = Object.fromEntries(THEME_IDS.map((id) => [id, finder(THEMES[id].words)]));

/** A title that only says that this is a song («Canción 4», «Untitled», «Demo 2») names nothing. */
const BLANK = /^(?:(?:mi|my|nueva?|new) )?(?:canción|cancion|tema|pista|proyecto|maqueta|sin título|sin titulo|untitled|song|track|project|demo|beat|idea|שיר|ללא שם)(?: (?:sin título|sin titulo|nueva?|untitled))?(?:[ #_-]*\d+)?$/iu;
export const spokenTitle = (title) => (BLANK.test(title.normalize('NFC').trim()) ? '' : title);

/** Themes of a song, the strongest first: [[id, weight]]. The title counts four times. */
export function themesOf(title, words = '') {
  const count = (text, re) => (text.normalize('NFC').match(re) ?? []).length;
  // An hourglass is not a beach.
  const told = spokenTitle(title).normalize('NFC').replace(/(reloj(?:es)?) de arena|hourglass|שעון חול/giu, (_, es) => es ?? 'clock');
  const found = [];
  for (const id of THEME_IDS) {
    const lyric = count(words, patterns[id]);
    const n = count(told, patterns[id]) * 4 + Math.min(6, lyric) + Math.max(0, lyric - 6) * 0.2;
    if (n) found.push([id, Math.round(n * 10) / 10]);
  }
  return found.sort((a, b) => b[1] - a[1]).slice(0, 5);
}

/** Themes that suit a style when the song has no words yet. */
const OF_STYLE = { metal: ['rabia', 'muerte', 'tormenta'], rock: ['camino', 'ciudad', 'libertad'], synthwave: ['noche', 'ciudad', 'espacio'], pop: ['amor', 'verano', 'fiesta'], hiphop: ['ciudad', 'poder', 'noche'], latin: ['fiesta', 'verano', 'beso'], reggae: ['verano', 'libertad', 'mar'], house: ['fiesta', 'noche', 'musica'], techno: ['maquina', 'noche', 'espacio'], dnb: ['maquina', 'tormenta', 'ciudad'], soul: ['amor', 'noche', 'musica'], mundo: ['desierto', 'historia', 'camino'], ambient: ['niebla', 'mar', 'sueno'], orquesta: ['historia', 'montana', 'memoria'] };
export const themesFor = (family) => OF_STYLE[family] ?? OF_STYLE.pop;
export const FEELINGS = { misterio: 'misterio', asombro: 'asombro', alegria: 'alegría', esperanza: 'esperanza', nostalgia: 'nostalgia', tristeza: 'tristeza', rabia: 'rabia', soledad: 'soledad', calma: 'calma', ternura: 'ternura', prisa: 'prisa', libertad: 'libertad', deseo: 'deseo', inquietud: 'inquietud', orgullo: 'orgullo' };
