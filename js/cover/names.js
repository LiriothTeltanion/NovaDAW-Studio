// Things a title can name and the drawing that shows each one. Spanish, English and Hebrew, without leaving the computer.
// Words are stems, as in themes.js: they match the beginning of a word, and with $ the whole word. «_» joins words that go together.
import { finder, spokenTitle } from './themes.js';

const N = {
  arena: 'reloj_de_arena hourglass hour_glass שעון_חול', barcopapel: 'barco$_de_papel barcos_de_papel barquito paper_boat paper_ship סירת_נייר סירות_נייר', avionpapel: 'avion_de_papel avión_de_papel aviones_de_papel paper_plane paper_airplane מטוס_נייר מטוסי_נייר',
  corazonroto: 'corazon_roto corazón_roto corazones_rotos broken_heart heartbreak לב_שבור', cometapapel: 'cometa_de_papel papalote barrilete kite$ kites עפיפון', lunallena: 'luna_llena full_moon ירח_מלא', luna: 'luna$ lunas lunar moon$ moons moonlight ירח', montanarusa: 'montaña_rusa roller_coaster rollercoaster רכבת_הרים',
  satelite: 'satelit satélit satellite לוויין', escalerahilo: 'escalera_de_mano ladder סולם$', arbolseco: 'arbol_seco árbol_seco dead_tree עץ_יבש',
  // animals
  perro: 'perro$ perros perra$ perrit dog$ dogs puppy hound כלב', gato: 'gato$ gatos gata$ gatas gatit cat$ cats kitten חתול', caballo: 'caballo yegua potro horse$ horses stallion mustang סוס', zorro: 'zorr fox$ foxes שועל', oso: 'oso$ osos osa$ bear$ bears דוב$ דובים', conejo: 'conej liebre rabbit bunny hare$ ארנב', tortuga: 'tortug turtle tortoise צב$ צבים',
  leon: 'leon$ león leones leona lion אריה אריות לביא', lobo: 'lobo$ lobos loba$ aullid wolf wolves howl זאב', ciervo: 'ciervo venado deer$ stag$ antler אייל איילה צבי$', cisne: 'cisne swan ברבור', arana: 'araña telaraña spider cobweb עכביש', caracol: 'caracol snail חילזון חלזון', delfin: 'delfin delfín dolphin דולפין', aguila: 'aguila águila halcon halcón condor cóndor eagle hawk$ falcon נשר$ נשרים',
  dragon: 'dragon dragón דרקון', ballena: 'ballena whale לוויתן לווייתן', pez: 'pez$ peces pescad fish דג$ דגים', medusa: 'medusa jellyfish מדוזה', mariposa: 'maripos butterfl פרפר', polilla: 'polilla moth$ moths עש$', abeja: 'abeja colmena bee$ bees honeybee דבורה דבורים', serpiente: 'serpient vibora víbora culebra snake serpent viper נחש', golondrina: 'golondrin swallow$ swallows gorrion gorrión pajar pájar ave$ aves bird$ birds sparrow ציפור ציפורים סנונית', cuervo: 'cuervo raven crow$ crows עורב', paloma: 'paloma dove$ doves pigeon יונה$ יונים', buho: 'buho$ búho lechuza owl$ owls ינשוף',
  // sky, land and weather
  sol: 'sol$ soles girasol_no sun$ suns sunshine שמש', estrella: 'estrella star$ stars כוכב', cometa: 'cometa$ cometas comet$ comets fugaz שביט', planeta: 'planet marte$ saturno mars$ saturn כוכב_לכת פלנטה', constelacion: 'constelaci constellation zodiac', rayo: 'rayo$ rayos relampag relámpag electric eléctric trueno lightning thunder electric ברק$ ברקים חשמל', nube: 'nube$ nubes nublad cloud ענן$ עננים', lluvia: 'lluvi llov lluev aguacero rain$ rains rainy raining גשם$ גשמים', copo: 'nieve$ nevad copo$ copos hielo$ helad$ snow frost ice$ icy שלג קרח', gota: 'gota$ gotas lagrim lágrim llant drop$ drops tear$ tears דמעה דמעות טיפה', llama: 'llama$ llamas fuego$ fuegos hoguer incendi ceniz brasa fire$ fires flame ember ashes אש$ להבה אפר$', montana: 'montañ cumbre$ sierra$ cordiller mountain summit peak$ הר$ הרים', volcan: 'volcan volcán volcano הר_געש', ola: 'ola$ olas marea$ mareas oleaj wave$ waves tide$ tides גל$ גלים', isla: 'isla$ islas palmera island palm_tree אי$ איים דקל', dunas: 'duna desierto arena$ arenas dune desert sand$ sands מדבר חול$ דיונ', cactus: 'cactus nopal קקטוס צבר$',
  raices: 'raiz$ raíz raices raíces root$ roots שורש שורשים', cristalroto: 'cristal_roto cristales_rotos vidrio_roto vidrios_rotos broken_glass shattered זכוכית_שבורה',
  arbol: 'arbol$ árbol arboles árboles tree$ trees עץ$ עצים', pino: 'pino$ pinos abeto bosque pine$ pines forest woods$ אורן$ יער', hoja: 'hoja$ hojas otoño leaf$ leaves autumn עלה$ עלים סתיו', seta: 'seta$ setas hongo mushroom פטרייה פטריות', trigo: 'trigo trigal espiga wheat חיטה', semilla: 'semill brote germin seed$ seeds sprout זרע$ זרעים נבט', roca: 'roca$ rocas piedra stone$ stones boulder אבן$ אבנים סלע',
  rosa: 'rosa$ rosas rosal rose$ roses ורד$ ורדים', tulipan: 'tulip צבעוני', girasol: 'girasol sunflower חמנייה חמניות', amapola: 'amapol poppy poppies פרג$ כלנית flor$ flores flower פרח$ פרחים',
  // body
  mano: 'mano$ manos hand$ hands יד$ ידיים', ojo: 'ojo$ ojos mirada eye$ eyes עין$ עיניים', labios: 'labio beso$ besos lips$ kiss נשיקה שפתיים', corazon: 'corazon corazón corazones heart$ hearts לב$ לבבות', calavera: 'calavera craneo cráneo skull גולגולת', diente: 'diente colmillo teeth$ tooth fang שן$ שיניים', hueso: 'hueso esquelet bone$ bones skeleton עצם$ עצמות', cerebro: 'cerebr brain מוח$', huella: 'huella descalz pisada footprint footstep barefoot יחף יחפים עקבות', alas: 'ala$ alas angel ángel wing$ wings כנף כנפיים מלאך', fantasma: 'fantasm espectro ghost phantom רוח_רפאים רפאים', mascara: 'mascar máscar antifaz disfraz mask$ masks מסכה מסכות', pareja: 'pareja$ amantes nosotros_dos couple lovers bailar$ bailamos dance$ dancing לרקוד ריקוד זוג$', caminante: 'caminante caminar$ peregrin walker wanderer walking הולך$ נווד', perfil: 'sombra$ silueta shadow$ shadows צל$ צללים',
  // home
  casa: 'casa$ casas hogar$ house$ houses home$ בית$ הביתה בתים', puerta: 'puerta portal$ door$ doors דלת$ דלתות', ventana: 'ventana window חלון חלונות', escalera: 'escalera stair מדרגות', espejo: 'espej cristal$ cristales mirror מראה$ מראות', reloj: 'reloj clock$ clocks watch$ שעון$ שעונים', llave: 'llave$ llaves key$ keys מפתח$ מפתחות', candado: 'candado cerradura padlock lock$ locks מנעול', vela: 'vela$ velas candle נר$ נרות', farol: 'farol$ faroles linterna lantern פנס$', bombilla: 'bombilla foco$ bulb נורה$ מנורה', paraguas: 'paragua umbrella מטרייה', silla: 'silla$ sillas chair כיסא כסא', sofa: 'sofa$ sofá sillon sillón couch ספה$', taza: 'taza$ tazas cafe$ café té$ coffee tea$ cup$ קפה תה$', cama: 'cama$ camas almohada soñar$ dormir bed$ beds pillow bedroom sleep מיטה לישון', jaula: 'jaula cage$ cages caged כלוב', lavadora: 'lavadora lavander$ lavandería colada$ laundry washing_machine כביסה', hilo: 'hilo$ hilos ovillo lana$ thread yarn string$ חוט$ חוטים', muro: 'muro$ muros pared$ paredes ladrillo wall$ walls brick קיר$ קירות חומה', tijeras: 'tijera scissors מספריים', vasija: 'vasija jarron jarrón anfora ánfora vase$ כד$ אגרטל', libro: 'libro$ libros pagina página novela$ book$ books page$ pages ספר$ ספרים', television: 'televis tele$ pantalla tv$ screen$ טלוויזיה', camara: 'camara cámara foto$ fotos fotograf camera photo picture$ מצלמה תמונה תמונות',
  // city and travel
  edificio: 'edificio barrio ciudad rascacielos city$ cities downtown skyline building tower$ towers עיר$ שכונה מגדל', faro: 'faro$ faros lighthouse מגדלור', puente: 'puente bridge גשר$ גשרים', carretera: 'carreter camino$ caminos autopista ruta$ highway road$ roads כביש דרך$', tren: 'tren$ trenes estacion estación anden andén train$ trains station railway רכבת תחנה', coche: 'coche$ coches carro$ auto$ taxi car$ cars מכונית אוטו$', moto: 'moto$ motos motorcycle motorbike אופנוע', autobus: 'autobus autobús colectivo$ bus$ buses אוטובוס', bicicleta: 'bicicleta bici$ bicycle bike$ אופניים', avion: 'avion$ avión aviones aeropuerto plane$ planes airplane airport מטוס$ מטוסים', barco: 'barco$ barcos velero puerto$ naufrag navio navío boat$ boats ship$ ships shipwreck harbor harbour sail ספינה סירה נמל$ מפרש', cohete: 'cohete astronaut rocket חללית טיל$', ancla: 'ancla$ anclas anchor עוגן', brujula: 'brujula brújula norte$ compass north$ מצפן צפון', mapa: 'mapa$ mapas map$ maps מפה$ מפות', maleta: 'maleta equipaje suitcase luggage baggage מזוודה', semaforo: 'semaforo semáforo traffic_light רמזור', farola: 'farola streetlight street_light street_lamp', castillo: 'castillo castle טירה', capilla: 'capilla iglesia chapel church כנסייה', noria: 'noria feria$ ferris carnival גלגל_ענק', tienda: 'campament acampar camping tent$ tents אוהל', antena: 'antena antenna אנטנה', columna: 'columna ruina columns ruins עמוד$ עמודים חורבות',
  // things
  carta: 'carta$ cartas sobre$_cerrado letter$ letters envelope מכתב', telefono: 'telefon teléfon llamada phone$ telephone calling טלפון שיחה', radio: 'radio$ radios רדיו', casete: 'casete cassette mixtape קסטה', vinilo: 'vinilo vinyl תקליט', microfono: 'microfon micrófon microphone מיקרופון', guitarra: 'guitarr guitar גיטרה', violin: 'violin violín כינור', tambor: 'tambor drum$ drums תוף$ תופים', teclas: 'piano$ pianos teclas$ פסנתר', corona: 'corona$ coronas rey$ reina$ reyes crown king$ queen$ כתר מלך$ מלכה', daga: 'daga$ puñal cuchillo$ dagger knife$ knives סכין', espada: 'espada hierro$ acero$ sword iron$ steel$ חרב$ ברזל', cadena: 'cadena esposas handcuff shackle אזיקים eslabon eslabón chain שרשרת שלשלאות', engranaje: 'engranaj maquina máquina machine gear$ gears מכונה מכונות', robot: 'robot android androide רובוט', dado: 'dado$ dados dice$ קובייה קוביות', naipe: 'naipe baraja joker$ playing_card קלפים', moneda: 'moneda dinero coin$ coins money מטבע כסף$', diamante: 'diamante joya$ joyas diamond jewel יהלום', anillo: 'anillo ring$ rings טבעת', botella: 'botella bottle בקבוק', globo: 'globo$ globos balloon בלון בלונים', balon: 'balon$ balón pelota$ football soccer ball$ כדור$ כדורגל', bandera: 'bandera flag$ flags דגל', campana: 'campana bell$ bells פעמון', pluma: 'pluma$ plumas feather נוצה נוצות', sombrero: 'sombrero hat$ hats כובע', zapato: 'zapat bailarina tacon tacón tacones shoe ballerina נעל$ נעליים', vestido: 'vestido dress$ dresses gown שמלה', cerilla: 'cerilla fosforo fósforo cerillo matchstick matches גפרור',
  // food
  limon: 'limon limón lemon לימון', granada: 'granada$ granadas pomegranate רימון', manzana: 'manzana apple$ apples תפוח$ תפוחים', cereza: 'cerez cherry cherries דובדבן', naranja: 'naranja$ naranjas mandarina orange$ oranges תפוז', sandia: 'sandia sandía watermelon אבטיח', helado: 'helado$ helados ice_cream גלידה',
  // ideas with a shape
  espiral: 'espiral remolino spiral whirlpool ספירלה', laberinto: 'laberint labyrinth maze$ מבוך', piramide: 'piramid pirámid pyramid פירמידה', agujero: 'agujero_negro vacio$ vacío$ black_hole void$ חור_שחור', infinito: 'infinito eterno infinite forever infinity אינסוף לנצח', ondas: 'eco$ ecos echo$ echoes הד$',
};
/** Words without a shape of their own, and what stands for them when the title names nothing else. */
const LOOSE = {
  luna: 'noche$ noches medianoche nocturn night$ nights midnight nocturne לילה$ לילות חצות', sol: 'verano mañana$ mañanas amanecer alba$ atardecer ocaso crepuscul crepúscul summer morning dawn sunrise sunset daylight קיץ בוקר$ זריחה שקיעה', copo: 'invierno frio$ frío frozen cold$ winter חורף קר$', amapola: 'primavera jardin jardín spring$ garden אביב גן$ גינה',
  silla: 'sin_ti$ sin_vos ausencia without_you gone$ absence בלעדייך בלעדיך', corazon: 'amor$ amores enamorad te_quiero love$ lover אהבה', reloj: 'tiempo hora$ horas minuto segundo$ time$ hour hours זמן שעה$', calavera: 'muerte muert morir death dead$ die$ dying מוות', mano: 'adios$ adiós despedida goodbye farewell פרידה להתראות', cama: 'sueño$ sueños dream$ dreams dreaming dreamer insomni חלום חלומות', estrella: 'cielo$ cielos sky$ skies heaven שמיים שמים', trigo: 'campo$ campos field$ fields שדה$ שדות',
  barco: 'rio$ río$ ríos navegar river$ נהר$', ola: 'mar$ mares oceano océano sea$ seas ocean playa beach ים$ חוף$', globo: 'fiesta cumpleaños party$ birthday celebra מסיבה חגיגה', vinilo: 'musica música cancion canción song$ songs music melody שיר$ שירים מוזיקה', microfono: 'voz$ voces grito voice$ scream קול$', moneda: 'oro$ dorad gold$ golden זהב', fantasma: 'miedo$ fear$ haunted פחד', mascara: 'mentira lie$ lies liar שקר$ שקרים', bandera: 'libertad$ freedom revolucion revolución חופש', maleta: 'viaje$ viajes journey travel מסע$', espejo: 'vidrio glass$ זכוכית', diamante: 'brillar shine$ shining', labios: 'boca$ mouth פה$', perfil: 'soledad solo$ sola$ alone lonely lonel בדידות', gota: 'triste$ tristeza sad$ sadness עצוב עצב$', antena: 'señal señales signal אות$', semilla: 'empezar comienzo beginning התחלה', montana: 'subir$ climb', satelite: 'orbita órbita orbit',
};
/** Words that name a place, and the deep composition that shows it. */
const WHERE = {
  marea: 'mar$ mares marea océano oceano ocean sea$ seas playa beach orilla shore puerto harbor harbour tide ים$ חוף$ נמל גלים', dunas: 'arena$ arenas desierto sand$ sands desert dune duna מדבר חול$ חולות',
  calle: 'calle ciudad barrio avenida asfalto neón neon street city$ cities town$ downtown רחוב רחובות עיר$ שכונה', espesura: 'bosque selva forest woods$ jungle יער', cordillera: 'montaña sierra$ cumbre valle$ nieve mountain valley snow$ הר$ הרים שלג',
  sobrenubes: 'nube$ nubes cielo$ cielos cloud sky$ skies heaven ענן עננים שמיים', abismo: 'bajo_el_agua bajo_el_mar fondo_del_mar submarin underwater under_the_sea מתחת_למים מצולות', limbo: 'espacio galaxia marte$ órbita orbita space galaxy mars$ orbit חלל גלקסיה מאדים',
  pradera: 'campo$ campos prado trigal pradera niebla field meadow fog$ mist$ שדה שדות ערפל', cuarto: 'habitación habitacion cuarto$ dormitorio cocina bedroom kitchen room$ rooms חדר$ מטבח', temporal: 'tormenta tempestad storm thunder סערה', plaza: 'plaza ruina templo ruins temple כיכר מקדש',
};
export const NAMED_IDS = Object.keys(N);
export const WHERE_IDS = Object.keys(WHERE);
const findersOf = (map) => Object.keys(map).flatMap((id) => map[id].split(' ').map((w) => [id, w])).sort((a, b) => b[1].length - a[1].length).map(([id, w]) => [id, finder([w])]);
const [things, moods, places] = [findersOf(N), findersOf(LOOSE), findersOf(WHERE)];
/** So common in songs that they say little about this one. */
const COMMON = new Set('corazon ojo mano labios pie perfil reloj vinilo'.split(' '));

/** Drawings of the things named in a title: [[id, the word as it is written]]. Things come first, in their order; then what has no shape. */
export function named(name) {
  const title = spokenTitle(name);
  const list = [...search(title, things), ...search(title, moods)];
  return list.filter(([id], i) => list.findIndex((x) => x[0] === id) === i);
}
/**
 * The place a title names. When another word already gives the drawing, a place told by a different word is preferred:
 * «Barrio de arena» is a building standing in the dunes. [composition, word] or null.
 */
export function placeNamed(name) {
  const title = spokenTitle(name);
  const list = search(title, places);
  const [first] = named(title);
  return list.find(([, word]) => word !== first?.[1]) ?? list[0] ?? null;
}
/** What the words of a song name, by how often: { things: [[id, word, times]], place: [composition, word, times] or null }. */
export function toldBy(words) {
  const tally = (finders, share) => { const m = new Map(); for (const [id, word] of search(words, finders, true)) { const x = m.get(id) ?? [id, word, 0]; x[2] += share(id); m.set(id, x); } return m; };
  const all = tally(things, (id) => (COMMON.has(id) ? 0.4 : 1));
  for (const [id, x] of tally(moods, () => 0.35)) all.has(id) ? (all.get(id)[2] += x[2]) : all.set(id, x);
  const most = (m) => [...m.values()].sort((a, b) => b[2] - a[2]);
  return { things: most(all).slice(0, 6), place: most(tally(places, () => 1))[0] ?? null };
}
function search(title, finders, every = false) {
  let rest = title.normalize('NFC');
  const out = [];
  for (const [id, re] of finders) {
    rest = rest.replace(re, (word, ...a) => { const at = a.find((x) => typeof x === 'number'); out.push([id, at, wordAt(title.normalize('NFC'), at, word)]); return '\u0001'.repeat(word.length); });
  }
  const seen = new Set();
  return out.sort((a, b) => a[1] - b[1]).filter(([id]) => every || (!seen.has(id) && seen.add(id))).map(([id, , word]) => [id, word]);
}
/** The whole word that begins at a place, not only its stem. */
const wordAt = (text, at, stem) => stem + (text.slice(at + stem.length).match(/^[\p{L}\p{M}]*/u)?.[0] ?? '');
