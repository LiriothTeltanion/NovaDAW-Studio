// Where each card of the atlas comes from and how far it was checked. Links only: every text was written for the app.
export const WIKI = 'https://en.wikipedia.org/wiki/';
const UNESCO = 'https://ich.unesco.org/en/';
const MIMO = 'https://vocabulary.mimo-international.com/InstrumentsKeywords/en/page/';

/** Sources shared by many cards. */
const SHARED = {
  toussaint: ['Toussaint: El algoritmo de Euclides genera ritmos tradicionales (Universidad McGill)', 'http://cgm.cs.mcgill.ca/~godfried/publications/banff.pdf'],
  iqaa: ['MaqamWorld: los iqa’at', 'https://www.maqamworld.com/en/iqaa.php'],
  maqam: ['MaqamWorld: los maqamat', 'https://www.maqamworld.com/en/maqam.php'],
};
const ARTICLES = {
  "scale": {
    "mayor": "Major scale",
    "menor": "Minor scale",
    "cromatica": "Chromatic scale",
    "armonica": "Minor scale",
    "melodica": "Minor scale",
    "dorica": "Dorian mode",
    "frigia": "Phrygian mode",
    "lidia": "Lydian mode",
    "mixolidia": "Mixolydian mode",
    "locria": "Locrian mode",
    "misheberakh": "Ukrainian Dorian scale",
    "frigiadominante": "Phrygian dominant scale",
    "hungara": "Hungarian minor scale",
    "blues": "Blues scale",
    "bluesneutra": "Blues scale",
    "messiaen3": "Mode of limited transposition",
    "prometeo": "Mystic chord",
    "octatonica": "Octatonic scale",
    "tonos": "Whole-tone scale",
    "acustica": "Acoustic scale",
    "napolitana": "Neapolitan scale",
    "doblearmonica": "Double harmonic scale",
    "slendro": "Slendro",
    "pelog": "Pelog",
    "pelogbem": "Pelog",
    "ussak": "Turkish makam",
    "rastturco": "Turkish makam",
    "shur": "Dastgah",
    "segah": "Dastgah",
    "chahargah": "Dastgah",
    "bhairav": "Bhairav (raga)",
    "yaman": "Yaman (raga)",
    "bhairavi": "Bhairavi (Hindustani)",
    "malkauns": "Malkauns",
    "bhupali": "Bhoopali",
    "charukesi": "Charukesi",
    "kalyani": "Kalyani (raga)",
    "todi": "Todi (raga)",
    "carnatica15": "Mayamalavagowla",
    "shruti": "Just intonation",
    "pitagorica": "Pythagorean tuning",
    "mesotonica": "Meantone temperament",
    "armonicos": "Harmonic series (music)",
    "tizita": "Qenet",
    "bati": "Qenet",
    "ambassel": "Qenet",
    "anchihoye": "Qenet",
    "hirajoshi": "Hirajōshi scale",
    "in": "In scale",
    "yo": "Yo scale",
    "insen": "Insen scale",
    "bohlenpierce": "Bohlen–Pierce scale",
    "pentamayor": "Pentatonic scale",
    "pentamenor": "Pentatonic scale",
    "gong": "Pentatonic scale",
    "yu": "Pentatonic scale",
    "pyeongjo": "Traditional music of Korea",
    "gyemyeonjo": "Traditional music of Korea",
    "mbirazim": "Mbira",
    "equipenta": "Baganda music",
    "sauta": "Kora (instrument)",
    "andaluza": "Flamenco"
  },
  "rhythm": {
    "habanera": "Contradanza",
    "chachacha": "Cha-cha-chá (music)",
    "merengue": "Merengue (dance)",
    "bomba": "Bomba (Puerto Rico)",
    "plena": "Plena",
    "reggaeton": "Dembow beat",
    "onedrop": "One drop rhythm",
    "peonico": "Delphic Hymns",
    "modoprimero": "Rhythmic mode",
    "zarabanda": "Sarabande",
    "fadocorrido": "Fado",
    "runo": "Quintuple meter",
    "yuanban": "Peking opera",
    "ching": "Ching (instrument)",
    "reng": "Persian traditional music",
    "hosho": "Hosho (instrument)",
    "amadindaseis": "Xylophone",
    "kpanlogo": "Kpanlogo",
    "bolero": "Bolero",
    "merenguevallenato": "Vallenato",
    "huayno": "Huayno",
    "sonjalisco": "Son jalisciense",
    "soca": "Soca music",
    "zouk": "Zouk",
    "baiao": "Baião (music)",
    "maracatu": "Maracatu",
    "ijexa": "Ijexá",
    "candombe": "Candombe",
    "chacarera": "Chacarera",
    "festejo": "Festejo",
    "kopanitsa": "Kopanitsa",
    "paidushko": "Paydushko horo",
    "kalamatianos": "Kalamatianos",
    "zeibekiko": "Zeibekiko",
    "hora": "Hora (dance)",
    "bhangra": "Bhangra (dance)",
    "kotekan": "Kotekan",
    "polca": "Polka",
    "mazurca": "Mazurka",
    "vals": "Waltz",
    "jig": "Jig",
    "reel": "Reel (dance)",
    "swing": "Swing time",
    "secondline": "Second line (parades)",
    "shuffle": "Swing time",
    "backbeat": "Beat (music)",
    "amen": "Amen break",
    "fourfloor": "Four on the floor (music)",
    "motorik": "Motorik",
    "blast": "Blast beat",
    "twostep": "2-step garage",
    "fase": "Clapping Music",
    "isorritmo": "Isorhythm",
    "teental": "Teental",
    "jhaptal": "Jhaptal",
    "rupak": "Rupak Tala",
    "keherwa": "Keherwa",
    "aditala": "Adi tala",
    "jungmori": "Jangdan",
    "gutgeori": "Jangdan",
    "buleria": "Bulerías",
    "solea": "Soleá",
    "tangoflam": "Palo (flamenco)",
    "aksak9": "Aksak",
    "bachata": "Bachata (music)",
    "afrobeat": "Afrobeat",
    "amapiano": "Amapiano",
    "trap": "Trap music",
    "funk": "Funk",
    "montuno": "Salsa music",
    "cumbia": "Cumbia (Colombia)",
    "joropo": "Joropo",
    "gnawa": "Gnawa music",
    "steppers": "Reggae",
    "lancaran": "Gamelan"
  }
};
const HERITAGE = {
  "style": {
    "gagaku": "RL/gagaku-00265",
    "pansori": "RL/pansori-epic-chant-00070",
    "opera": "RL/peking-opera-00418",
    "gamelanjava": "RL/gamelan-01607",
    "gamelanbali": "RL/gamelan-01607",
    "mbirashona": "RL/art-of-crafting-and-playing-mbira-sansi-the-finger-plucking-traditional-musical-instrument-in-malawi-and-zimbabwe-01541",
    "flamencoes": "RL/flamenco-00363",
    "fado": "RL/fado-urban-popular-song-of-portugal-00563",
    "tango": "RL/tango-00258",
    "soncubano": "RL/the-practice-of-cuban-son-02299",
    "merenguerd": "RL/music-and-dance-of-the-merengue-in-the-dominican-republic-01162",
    "bachatard": "RL/music-and-dance-of-dominican-bachata-01514",
    "bolero": "RL/bolero-identity-emotion-and-poetry-turned-into-song-01990",
    "vallenato": "USL/traditional-vallenato-music-of-the-greater-magdalena-region-01095",
    "joropove": "RL/joropo-in-venezuela-02092",
    "mariachi": "RL/mariachi-string-music-song-and-trumpet-00575",
    "currulaopac": "RL/marimba-music-traditional-chants-and-dances-from-the-colombia-south-pacific-region-and-esmeraldas-province-of-ecuador-01099",
    "sambario": "RL/samba-de-roda-of-the-reconcavo-of-bahia-00101",
    "gnawam": "RL/gnawa-01170",
    "griot": "RL/cultural-practices-and-expressions-linked-to-balafon-and-kolintang-in-mali-burkina-faso-cote-d-ivoire-and-indonesia-02131",
    "guqinlit": "RL/guqin-and-its-music-00061",
    "persa": "RL/radif-of-iranian-music-00279",
    "reggae": "RL/reggae-music-of-jamaica-01398",
    "soukous": "RL/congolese-rumba-01711",
    "highlife": "RL/highlife-music-and-dance-02141",
    "rebetiko": "RL/rebetiko-01291",
    "celta": "RL/uilleann-piping-01264",
    "voces": "RL/bistritsa-babi-archaic-polyphony-dances-and-rituals-from-the-shoplouk-region-00095",
    "candombe": "RL/candombe-and-its-socio-cultural-space-a-community-practice-00182"
  },
  "rhythm": {
    "candombe": "RL/candombe-and-its-socio-cultural-space-a-community-practice-00182",
    "son": "RL/the-practice-of-cuban-son-02299",
    "rumba": "RL/rumba-in-cuba-a-festive-combination-of-music-and-dances-and-all-the-practices-associated-01185",
    "merengue": "RL/music-and-dance-of-the-merengue-in-the-dominican-republic-01162",
    "bachata": "RL/music-and-dance-of-dominican-bachata-01514",
    "samba": "RL/samba-de-roda-of-the-reconcavo-of-bahia-00101",
    "joropo": "RL/joropo-in-venezuela-02092",
    "maracatu": "RL/musicality-devotional-practices-and-artistic-ritual-performances-of-the-maracatu-nacao-in-pernambuco-brazil-02445",
    "buleria": "RL/flamenco-00363",
    "solea": "RL/flamenco-00363",
    "tangoflam": "RL/flamenco-00363",
    "currulao": "RL/marimba-music-traditional-chants-and-dances-from-the-colombia-south-pacific-region-and-esmeraldas-province-of-ecuador-01099",
    "gnawa": "RL/gnawa-01170",
    "onedrop": "RL/reggae-music-of-jamaica-01398",
    "steppers": "RL/reggae-music-of-jamaica-01398",
    "jungmori": "RL/pansori-epic-chant-00070",
    "gutgeori": "RL/nongak-community-band-music-dance-and-rituals-in-the-republic-of-korea-00717",
    "lancaran": "RL/gamelan-01607",
    "kotekan": "RL/gamelan-01607",
    "aka": "RL/polyphonic-singing-of-the-aka-pygmies-of-central-africa-00082"
  },
  "scale": {
    "shur": "RL/radif-of-iranian-music-00279",
    "segah": "RL/radif-of-iranian-music-00279",
    "chahargah": "RL/radif-of-iranian-music-00279",
    "slendro": "RL/gamelan-01607",
    "pelog": "RL/gamelan-01607",
    "pelogbem": "RL/gamelan-01607",
    "andaluza": "RL/flamenco-00363",
    "gyemyeonjo": "RL/pansori-epic-chant-00070"
  }
};

// Notes, beats or groups of these cards were read one by one in their source.
const READ = {
  rhythm: 'tresillo cinquillo son son23 rumba samba bossa campana12 mpre aka venda bendirtuareg aksak9 ruchenitsa maqsum baladi saidi malfuf ayyub fallahi wahda nawakht awis dharafat thurayya jurjina katakufti buleria kopanitsa kalamatianos zeibekiko peonico modoprimero kpanlogo huayno'.split(' '),
  scale: 'hirajoshi todi charukesi shruti pitagorica tonos cromatica mayor menor'.split(' '),
};
// Styles whose first date is a rounded guess: their article gives no year.
const LOOSE = new Set('mesopotamia grecia guqinlit renacimiento takht persa carnatica minyo pansori ewe griot mbirashona baganda gnawam flamencoes balcanica habaneraes currulaopac joropove andinam'.split(' '));
export const isLoose = (style) => LOOSE.has(style.id);

export const LEVELS = {
  leida: { name: 'Comprobado', text: 'Los datos que suenan se leyeron uno a uno en la fuente.' },
  parcial: { name: 'Comprobado en parte', text: 'El lugar y los años salen en la fuente. Aquí ves qué más se ha comparado y qué no.' },
  enlazada: { name: 'Con fuente, sin contrastar', text: 'Hay una fuente donde ampliar, pero estos datos no se han comparado con ella.' },
  pendiente: { name: 'Sin contrastar', text: 'Escrito de conocimiento general. Tómalo como orientación.' },
};

const article = (title) => title && { title: `Wikipedia: ${title}`, url: WIKI + encodeURIComponent(title.replaceAll(' ', '_')) };

/** @param {'instrument'|'style'|'rhythm'|'scale'|'method'} kind @returns {{title:string,url:string}[]} */
export function sourcesOf(kind, x) {
  const shared = SHARED[x.src];
  const heritage = kind === 'instrument' ? x.unesco : HERITAGE[kind]?.[x.id];
  return [
    shared && { title: shared[0], url: shared[1] },
    kind === 'instrument' && x.mimo && { title: 'MIMO: museos de instrumentos', url: MIMO + x.mimo },
    heritage && { title: 'UNESCO: patrimonio inmaterial', url: UNESCO + heritage },
    article(x.article ?? ARTICLES[kind]?.[x.id]),
  ].filter(Boolean);
}

/** How far a card was checked: a key of LEVELS. */
export function levelOf(kind, x) {
  if (READ[kind]?.includes(x.id)) return 'leida';
  if (kind === 'instrument') return x.check.includes('p') ? 'parcial' : x.article ? 'enlazada' : 'pendiente';
  if (kind === 'style') return !x.article ? 'pendiente' : isLoose(x) ? 'enlazada' : 'parcial';
  return sourcesOf(kind, x).length ? 'enlazada' : 'pendiente';
}

/** What the article of a style names: I all its instruments, i some; R all the music it comes from, r some. */
const STYLE_SEEN = { gagaku: 'i', gregoriano: 'I', organum: 'I', arsnova: 'i', andalusi: 'I', otomana: 'i', barroco: 'IR', clasicismo: 'IR', romanticismo: 'i', impresionismo: 'i', serial: 'i', aleatorio: 'i', concreta: 'i', minimalismo: 'ir', indostani: 'IR', bhangrapop: 'ir', gamelanjava: 'I', gamelanbali: 'IR', piphat: 'I', opera: 'I', etiope: 'ir', highlife: 'i', afrobeatng: 'iR', soukous: 'Ir', mbaqanga: 'IR', amapianosa: 'ir', fado: 'i', celta: 'i', runico: 'I', klezmer: 'I', voces: 'i', tango: 'I', soncubano: 'IR', salsa: 'Ir', merenguerd: 'I', bachatard: 'iR', bolero: 'i', cumbiaco: 'i', sambario: 'I', bossanova: 'iR', forro: 'I', vallenato: 'IR', mariachi: 'i', blues: 'I', ragtime: 'i', jazz: 'iR', bebop: 'IR', modal: 'Ir', gospel: 'IR', country: 'ir', rhythmblues: 'IR', soul: 'iR', funkus: 'IR', ska: 'i', reggae: 'iR', rock: 'Ir', metal: 'IR', progresivo: 'ir', punk: 'IR', shoegaze: 'iR', postrock: 'iR', ambiental: 'iR', motorikde: 'iR', disco: 'iR', hiphop: 'iR', trapus: 'iR', house: 'iR', techno: 'iR', jungle: 'ir', garageuk: 'iR', trance: 'IR', synthwave: 'ir', pop: 'iR', kpopc: 'IR', reggaetonpr: 'iR', hyperpop: 'IR', cine: 'iR', israeliv: 'ir', rebetiko: 'i' };

/**
 * What was compared with a source and what was not, in the words of the card.
 * @returns {[string, 'si'|'no'|'parte'][]}
 */
export function claimsOf(kind, x) {
  const read = levelOf(kind, x);
  const yes = (ok) => (ok ? 'si' : 'no');
  const seen = (all, some) => (STYLE_SEEN[x.id]?.includes(all) ? 'si' : STYLE_SEEN[x.id]?.includes(some) ? 'parte' : 'no');
  if (kind === 'instrument') return [
    ['De dónde es', yes(x.check.includes('p'))],
    ...(/[yn]/.test(x.check) ? [['Los años que cita el texto', x.check.includes('n') ? (x.check.includes('y') ? 'parte' : 'no') : 'si']] : []),
    ['Forma de tocar', x.check.includes('t') ? 'parte' : 'no'],
    ['Afinación', x.check.includes('a') ? 'si' : x.check.includes('i') ? 'parte' : 'no'],
    ['Alcance de notas', yes(x.check.includes('r'))], ['Su papel', 'no'],
  ];
  if (kind === 'style') return [['Lugar y fechas', yes(read === 'parcial')], ['Instrumentos', seen('I', 'i')], ['De qué música viene', x.roots?.length ? seen('R', 'r') : 'no'], ['Escalas, ritmos y acordes', 'no']];
  if (kind === 'rhythm') return [['Dónde van los golpes', yes(read === 'leida')], ['Acentos y voces de adorno', 'no'], ['Velocidad', 'no']];
  if (kind === 'scale') return [['Distancias entre notas', yes(read === 'leida')], ['Carácter', 'no']];
  return [['Qué es y cómo se usa', 'no'], ['Desde cuándo', 'no']];
}
