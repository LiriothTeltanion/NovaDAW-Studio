// What belongs to what. Every rhythm, scale and instrument a style uses is either of its own tradition, common ground,
// or a loan that says why it is there. Nothing from elsewhere is ever presented as if it were local.
import { instrumentById } from './instruments.js';
import { PLACES } from './places.js';
import { rhythmById } from './rhythms.js';
import { scaleById } from './scales.js';
import { styleById } from './styles.js';

/** herencia: a documented passage from one tradition to the other. mezcla: the style is a mixture itself. aprox: a stand-in for something the app lacks. */
export const TIES = { propio: 'De su tradición', comun: 'De uso común', herencia: 'Compartido', mezcla: 'Mezcla', aprox: 'Aproximación' };

// Places that share a tradition for these purposes.
const CIRCLES = [
  ['egipto', 'levante', 'arabia'], ['mali', 'guinea', 'senegambia'], ['indianorte', 'punjab', 'bengala'], ['irlanda', 'escocia'],
  ['balcanes', 'bulgaria'], ['rio', 'bahia'], ['colombia', 'pacifico'], ['andes', 'argentina'],
  ['nuevaorleans', 'misisipi', 'tennessee', 'apalaches', 'chicago', 'detroit', 'nuevayork', 'california', 'atlanta'],
];
const WEST = new Set(['neurope', 'seurope', 'eeurope', 'namerica', 'caribe', 'samerica']);
// Scales that many musics share under different names, and the players of any orchestra, band or studio.
const COMMON_SCALES = new Set(['occidental', 'modal', 'pentatonica', 'siglo20', 'afinacion']);
const COMMON_PLAYERS = new Set('voz violin viola chelo contrabajo arpa flauta flautadulce oboe clarinete saxo trompeta trompa trombon tuba piano clave organo acordeon guitarra laud gamba electrica acusticaacero bajoelectrico hammond rhodes clavinet mellotron vibrafono marimba campanas theremin sinte fm sampler armonica'.split(' '));
const COMMON_RHYTHMS = new Set(['popular', 'siglo20']);

const regionOf = (place) => PLACES[place]?.[3];
/** Styles that grew up with records, bands and studios, wherever they are. */
const modern = (style) => (WEST.has(regionOf(style.place)) && style.from >= 1880) || style.roots.some((id) => modern(styleById(id)));
const western = (style) => WEST.has(regionOf(style.place)) || modern(style);

// style: { item: [tie, reason] }. Reasons are read aloud after the name of the style, so they are whole sentences.
const LOANS = {
  mesopotamia: { mayor: ['aprox', 'Cómo sonaban las afinaciones de las tablillas se sigue discutiendo: esta escala es una de las lecturas posibles.'], frigia: ['aprox', 'Cómo sonaban las afinaciones de las tablillas se sigue discutiendo: esta escala es una de las lecturas posibles.'] },
  andalusi: {
    maqsum: ['aprox', 'La app no tiene los ritmos propios de la nuba (bsit, btayhi, darch, quddam) y toma prestados los de Egipto y Oriente Próximo.'],
    wahda: ['aprox', 'La app no tiene los ritmos propios de la nuba (bsit, btayhi, darch, quddam) y toma prestados los de Egipto y Oriente Próximo.'],
    dorica: ['aprox', 'Los modos de la nuba se llaman tubu’ y la app no los tiene. El dórico y el mixolidio son parientes cercanos, no los mismos.'],
    mixolidia: ['aprox', 'Los modos de la nuba se llaman tubu’ y la app no los tiene. El dórico y el mixolidio son parientes cercanos, no los mismos.'],
    hijaz: ['aprox', 'El hijaz de la app sigue la afinación oriental; el del Magreb se entona de otra manera.'],
    rabab: ['aprox', 'El rabel magrebí es otro instrumento: la app solo tiene el rabab de Oriente Próximo.'],
    ud: ['herencia', 'El ud se toca en todo el mundo árabe, también en estas orquestas.'],
  },
  takht: { ney: ['herencia', 'El ney se comparte desde Egipto hasta Irán.'], violin: ['herencia', 'El violín europeo entró en el takht y se quedó, afinado a su manera.'] },
  otomana: { samai: ['herencia', 'El samai es un ciclo común a la música otomana y a la árabe.'], ney: ['herencia', 'El ney se comparte desde Egipto hasta Irán.'], kamancheh: ['aprox', 'El violín otomano era la kemençe: la app usa su pariente de Irán, el kamancheh.'] },
  barroco: { jig: ['herencia', 'La giga de las suites barrocas viene de la jig de las islas británicas.'], zarabanda: ['herencia', 'La zarabanda llegó de España y se volvió lenta en las suites.'] },
  carnatica: { violin: ['herencia', 'El violín europeo se adoptó en el sur de la India hace unos dos siglos y se toca sentado.'], tanpura: ['herencia', 'La tanpura da el bordón en el norte y en el sur de la India.'] },
  bhangrapop: { ektara: ['aprox', 'La app no tiene el tumbi, el laúd de una cuerda del bhangra. La ektara, de Bengala, hace su papel.'] },
  gamelanbali: { gender: ['aprox', 'El kebyar usa metalófonos balineses de su propia forja. La app los imita con el gendèr de Java.'], gongageng: ['aprox', 'Los gongs balineses son de otra forja y otra afinación. La app los imita con el gong grande de Java.'] },
  ewe: { pentamayor: ['aprox', 'La app no tiene la afinación propia de estos conjuntos: usa una escala de cinco notas parecida.'] },
  griot: { mayor: ['aprox', 'La kora tiene varias afinaciones. Esta escala es la más parecida a una de ellas.'] },
  gnawam: { pentamenor: ['herencia', 'La escala de cinco notas llegó con la gente del Sahel de la que nace el gnawa.'] },
  etiope: { shuffle: ['mezcla', 'El ethio-jazz mezcla a propósito los modos etíopes con ritmos de jazz.'], afrobeat: ['mezcla', 'El ethio-jazz mezcla a propósito los modos etíopes con el funk africano de su tiempo.'] },
  highlife: { mayor: ['herencia', 'El highlife tomó la armonía de las bandas de metales y los himnos.'], electrica: ['herencia', 'La guitarra eléctrica es la voz del highlife desde los años cincuenta.'], trompeta: ['herencia', 'Los metales vienen de las bandas militares y de baile.'], bajoelectrico: ['herencia', 'El bajo eléctrico entró con las bandas de guitarras.'] },
  soukous: { son: ['herencia', 'La rumba congoleña nació de los discos de son cubano que se oían en Kinsasa y Brazzaville.'] },
  flamencoes: { frigiadominante: ['herencia', 'Es la misma escala con otro nombre: en el flamenco aparece cuando el acorde de reposo es mayor.'] },
  fado: { vals: ['herencia', 'Parte del repertorio del fado se canta en tres, con aire de vals.'] },
  balcanica: { aksak9: ['herencia', 'Los compases cojos de nueve se comparten entre Turquía y los Balcanes.'], frigiadominante: ['herencia', 'Es la misma escala que en los Balcanes se llama hicaz.'], misheberakh: ['herencia', 'Es la misma escala que en Rumanía y Bulgaria tiene otros nombres.'], hungara: ['herencia', 'Esta escala circula entre las bandas romaníes de Hungría y los Balcanes.'] },
  klezmer: { hora: ['herencia', 'La hora pasó de Rumanía y Moldavia a la música judía.'] },
  voces: { misheberakh: ['herencia', 'Es la misma escala que en Bulgaria tiene otros nombres.'] },
  tango: { habanera: ['herencia', 'La habanera cubana es una de las raíces del tango.'] },
  salsa: { montuno: ['herencia', 'La salsa creció en Nueva York sobre el son de Cuba.'], son23: ['herencia', 'La salsa creció en Nueva York sobre la clave cubana.'] },
  currulaopac: { equipenta: ['aprox', 'La marimba de chonta se afina a su manera en cada taller y la app no tiene esa afinación. Usa la de cinco notas casi iguales de los xilófonos de Uganda.'] },
  sambario: { cavaquinho: ['herencia', 'El cavaquinho llegó de Portugal y se hizo brasileño en el samba.'] },
  mariachi: { vals: ['herencia', 'El mariachi hizo suyos los valses europeos.'], polca: ['herencia', 'El mariachi hizo suyas las polcas europeas.'] },
  ragtime: { polca: ['aprox', 'La mano izquierda del ragtime alterna bajo y acorde, como una marcha. La polca es lo más parecido que tiene la app.'] },
  country: { polca: ['aprox', 'El country alterna bajo y acorde con un paso muy parecido al de la polca.'], lapsteel: ['herencia', 'La guitarra tumbada vino de Hawái y se quedó en el country.'] },
  progresivo: { kopanitsa: ['aprox', 'El rock progresivo juega con compases de siete y de once. La app los toma de danzas búlgaras.'], ruchenitsa: ['aprox', 'El rock progresivo juega con compases de siete y de once. La app los toma de danzas búlgaras.'] },
  israeliv: { maqsum: ['mezcla', 'La música mizrají mezcla a propósito ritmos árabes y canción occidental.'], malfuf: ['mezcla', 'La música mizrají mezcla a propósito ritmos árabes y canción occidental.'], hijaz: ['mezcla', 'El hijaz y el ud llegaron con las familias judías de los países árabes.'], frigiadominante: ['herencia', 'Es la escala de la música judía de Europa del este.'], buzuki: ['mezcla', 'El buzuki llegó de Grecia y se hizo muy popular en Israel.'], ud: ['mezcla', 'El hijaz y el ud llegaron con las familias judías de los países árabes.'] },
  rebetiko: { hijaz: ['herencia', 'El rebético trajo de Asia Menor sus modos; el hiyaz es el más conocido.'] },
};

/** Styles that go without a rhythm of the atlas because it has none of theirs. */
export const NO_RHYTHM = {
  mesopotamia: 'Nadie sabe con qué ritmo se cantaban estos himnos, así que van sin percusión.',
  gagaku: 'La app no tiene un ritmo propio de la corte japonesa, así que esta música va sin percusión.',
};

const PARTS = { rhythm: ['el ritmo', rhythmById], scale: ['la escala', scaleById], instrument: ['el instrumento', instrumentById] };
const near = (a, b) => a === b || CIRCLES.some((c) => c.includes(a) && c.includes(b));

/**
 * How something reached a style.
 * @param {object} style a style of the atlas
 * @param {'rhythm'|'scale'|'instrument'} kind
 * @returns {{ tie: keyof TIES, text: string, declared: boolean }} `declared` is false when nobody wrote down the reason
 */
export function tieOf(style, kind, id) {
  const [word, find] = PARTS[kind];
  const x = find(id);
  // Everybody sings.
  if (id === 'voz') return { tie: 'propio', text: '', declared: true };
  const loan = LOANS[style.id]?.[id];
  if (loan) return { tie: loan[0], text: loan[1], declared: true };
  const shared = kind === 'scale' ? COMMON_SCALES.has(x.family) : kind === 'rhythm' ? COMMON_RHYTHMS.has(x.family) : COMMON_PLAYERS.has(id);
  if (shared && (kind === 'rhythm' ? modern(style) : western(style))) return { tie: 'comun', text: '', declared: true };
  if (!(shared && kind === 'scale') && near(x.place, style.place)) return { tie: 'propio', text: '', declared: true };
  // Common ground has no single home, so only its absence from the style is said.
  const text = shared && kind !== 'rhythm' ? `${word} «${x.name}» no es de la tradición de «${style.name}».` : `${word} «${x.name}» (${PLACES[x.place][0]}) y el estilo «${style.name}» (${PLACES[style.place][0]}) son de tradiciones distintas.`;
  return { tie: 'mezcla', text: `Es una mezcla: ${text}`, declared: false };
}

/** Whatever a song has to say about its origins: mixtures and stand-ins, each reason once. */
export function originNotes(plan) {
  const { style } = plan;
  const items = [plan.rhythm && ['rhythm', plan.rhythm.id], ['scale', plan.scale.id], ...[plan.lead, plan.second, plan.comp, plan.bass, ...(plan.percussion ?? [])].filter(Boolean).map((x) => ['instrument', x.id])].filter(Boolean);
  const notes = items.map(([kind, id]) => ({ kind, id, ...tieOf(style, kind, id) })).filter((n) => n.tie === 'mezcla' || n.tie === 'aprox');
  if (!plan.rhythm && NO_RHYTHM[style.id]) notes.push({ kind: 'rhythm', id: null, tie: 'aprox', text: NO_RHYTHM[style.id], declared: true });
  return notes.filter((n, i) => notes.findIndex((m) => m.text === n.text) === i);
}

/** The same for the card of a style, with every loan it can use. */
export function loansOf(style) {
  const all = [...style.rhythms.map((id) => ['rhythm', id]), ...style.scales.map((id) => ['scale', id]), ...[...new Set([...style.lead, ...style.comp, ...style.bass])].map((id) => ['instrument', id])];
  const list = all.map(([kind, id]) => ({ kind, id, ...tieOf(style, kind, id) })).filter((n) => n.text);
  if (NO_RHYTHM[style.id]) list.push({ kind: 'rhythm', id: null, tie: 'aprox', text: NO_RHYTHM[style.id], declared: true });
  return list.filter((n, i) => list.findIndex((m) => m.text === n.text) === i);
}
