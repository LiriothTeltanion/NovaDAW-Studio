// Creative cards: short pushes for when a song gets stuck. All of them were written for this studio.
// `edit` changes the notes of the selected track, `want` opens the composer with a wish and `open` points to a tool of the studio.
import { MODES } from '../theory.js';

export const CARD_GROUPS = {
  melodia: { name: 'Melodía', color: '#ffb46b' }, ritmo: { name: 'Ritmo', color: '#ff7d6b' }, armonia: { name: 'Armonía', color: '#b58bff' },
  sonido: { name: 'Sonido', color: '#5fc8ff' }, forma: { name: 'Forma', color: '#59e3a0' }, letra: { name: 'Letra', color: '#ff8fc7' },
  mundo: { name: 'Mundo', color: '#ffd166' }, cabeza: { name: 'Cabeza', color: '#8fb0ff' },
};
// id | group | text | how to do it here and now | action
const ROWS = `
espejo|melodia|Mira tu melodía en un espejo.|Lo que subía, ahora baja. Quédate con los dos compases que mejor suenen.|edit:espejo
reves|melodia|Empieza por el final.|Lee la frase de atrás hacia delante. El oído la reconoce sin saber por qué.|edit:reves
huecos|melodia|Quita la mitad de las notas.|Deja solo las que cantarías de memoria. El hueco también es melodía.|edit:huecos
octava|melodia|Cambia de piso.|Sube la frase una octava solo en el último estribillo.|edit:octava
despacio|melodia|Canta lo mismo el doble de lento.|Tu melodía estirada puede ser la segunda voz de la original.|edit:despacio
respuesta|melodia|Contéstate.|Copia la primera mitad en la segunda, un grado más abajo.|edit:respuesta
unapunta|melodia|Una sola cima.|Busca la nota más alta. Si aparece dos veces, baja una de ellas.|
tresnotas|melodia|Tres notas y nada más.|Escribe ocho compases con tres alturas. Solo puedes jugar con el ritmo.|want:limite
hablada|melodia|Di la frase en voz alta y copia cómo sube y baja tu voz.|Grábala tarareando y deja que la app la escriba.|open:humSong
notaajena|melodia|Pon una nota que no es de la escala.|Que dure poco y resuelva a medio tono.|
largacorta|melodia|Una nota larga donde había cuatro cortas.|Elige la palabra o el momento más importante.|
primera|melodia|Quita la primera nota.|Entrar tarde llama la atención más que entrar fuerte.|edit:tarde
silbala|melodia|Sílbala mañana.|Si no la recuerdas al despertar, cámbiala por lo que sí recuerdes.|
empuje|ritmo|Adelántalo todo una pizca.|Un paso antes del pulso y la frase empuja.|edit:empuje
unobombo|ritmo|Un bombo por compás.|Mira qué instrumento ocupa el sitio que has dejado.|
siete|ritmo|Quita un pulso al compás.|Siete donde había ocho. Repite hasta que deje de cojear.|want:compasraro
palmas|ritmo|Da el ritmo con las palmas antes de programarlo.|Si las manos se cansan, sobra algo.|open:humSong
sinbateria|ritmo|Ocho compases sin batería.|Haz que se note el pulso con otra cosa.|want:restar
euclides|ritmo|Reparte cinco golpes en dieciséis pasos.|Lo más separados que puedas. Luego gira la rueda.|want:euclides
tardeplato|ritmo|Retrasa solo el platillo.|Unos milisegundos bastan para que el resto se relaje.|
otraclave|ritmo|Cambia la mitad fuerte por la floja.|Empieza la clave por su segunda parte.|want:son23
cruce|ritmo|Tres contra cuatro.|Un instrumento cuenta de tres en tres mientras los demás siguen en cuatro.|want:polirritmia
silencio|ritmo|Un compás de silencio total.|Justo antes de lo más grande. No lo rellenes.|want:ruptura
latido|ritmo|Pon la canción al ritmo de tus pasos.|Camina un minuto, cuenta y usa ese número.|
prestado|armonia|Pide un acorde prestado.|En mayor, prueba el cuarto grado en menor.|want:prestamo
unacorde|armonia|Quédate en un solo acorde un minuto.|Que cambien el ritmo, el timbre y el volumen.|want:modal
bajoquieto|armonia|Deja el bajo quieto y mueve lo de arriba.|La misma nota abajo cambia de sentido con cada acorde.|want:bordon
alreves|armonia|Toca los acordes en orden contrario.|A veces la salida era la entrada.|
sinterceras|armonia|Quita las terceras.|Sin mayor ni menor, decide la melodía.|want:power
finalabierto|armonia|No resuelvas.|Termina en el acorde anterior al último.|
otracadena|armonia|La misma melodía sobre otros acordes.|Cambia uno cada vez por un primo que comparta dos notas.|want:rearmonizar
subetodo|armonia|Sube un tono el último estribillo.|O bájalo: casi nadie lo hace.|
notacomun|armonia|Busca una nota que quepa en todos tus acordes.|Déjala sonando de principio a fin.|
barro|sonido|Apaga la pista que más te gusta.|Si la canción se sostiene, vuelve a traerla más tarde.|
habitacion|sonido|¿En qué habitación suena?|Elige un solo espacio para toda la banda.|
pequeno|sonido|Haz el estribillo más grande encogiendo la estrofa.|Quítale graves, anchura o músicos antes.|
tresinstrumentos|sonido|Solo tres instrumentos.|Lo que falte, que lo toque uno de los tres.|want:limite
feo|sonido|Pon un sonido feo a propósito.|Bajito y siempre en el mismo sitio.|
mano|sonido|Cambia el instrumento, no las notas.|Dale tu piano a un arpa, tu bajo a una tuba.|want:banda
objeto|sonido|Graba un objeto de tu mesa.|Úsalo como si fuera una caja.|
lejos|sonido|Aleja una pista.|Menos agudos, más sala, menos volumen.|
unavez|sonido|Un sonido que aparece una sola vez.|Que nadie lo espere y que nadie lo olvide.|
resta|forma|Quita antes de añadir.|Borra una pista de la estrofa. Escucha. Borra otra.|want:restar
empiezafinal|forma|Empieza por el estribillo.|Lo que viene después ya no tiene que prometer nada.|
capas|forma|Una capa cada ocho compases.|No quites ninguna hasta el final.|want:crescendo
corta|forma|Hazla durar la mitad.|Si solo tuvieras un minuto, ¿qué se queda?|
puente|forma|Un puente que no se parezca a nada.|Otra densidad, otro registro y otro acorde de partida.|want:aaba
vuelve|forma|Trae de vuelta algo del principio.|Al final y cambiado de instrumento.|want:rondo
dosveces|forma|Repite lo que te dio vergüenza.|Una vez parece error; dos, estilo.|
minutocero|forma|¿Qué pasa en el segundo diez?|Si no pasa nada, adelanta algo.|
sincoro|forma|Una canción sin estribillo.|Que lo memorable sea un sonido o un ritmo.|want:proceso
carta|letra|Escríbesela a alguien que no la va a oír.|Quita su nombre al final.|
objetoletra|letra|Cuenta la historia desde un objeto.|La llave, la taza, el último autobús.|
preguntaletra|letra|Estribillo en forma de pregunta.|No la contestes en la estrofa.|
sinadjetivos|letra|Quita los adjetivos.|Si la frase se cae, era el adjetivo quien la sostenía.|
hora|letra|Pon una hora exacta.|Las tres y diez dice más que «de madrugada».|
idioma|letra|Un verso en otra de tus lenguas.|El que más te cueste decir en la primera.|
detalle|letra|Cambia un sentimiento por un detalle que se pueda ver.|En vez de «estaba triste», qué hacían sus manos.|
silabas|letra|Cuenta las sílabas.|Dos versos iguales y el tercero más corto.|
prohibida|letra|Prohíbe tu palabra favorita.|Busca lo que intentabas decir con ella.|
otrolugar|mundo|Lleva tu canción a otro lugar.|El mapa elige; tú decides qué se queda.|want:sorpresa
bordon|mundo|Una nota que no se apaga.|Media música del mundo descansa sobre un bordón. Prueba el tuyo.|want:bordon
encaje|mundo|Reparte una melodía entre dos instrumentos.|Uno toca las notas que el otro se calla, como en Bali o en los Andes.|want:entrelazado
llamada|mundo|Uno pregunta y todos contestan.|La forma de reunión más extendida que hay.|want:llamada
variasvoces|mundo|Todos la misma melodía, cada uno a su manera.|Un poco antes, un poco después, un adorno más.|want:hetero
ciclolargo|mundo|Un ciclo más largo de lo cómodo.|Nueve, once, diecisiete. Agrúpalo en doses y treses.|want:aksak
microtono|mundo|Usa una nota que el piano no tiene.|Elige una escala con cuartos de tono en el atlas.|want:maqam
gongs|mundo|Lo grave, despacio; lo agudo, deprisa.|Cada capa toca el doble que la de abajo.|want:colotomia
peor|cabeza|Haz a propósito la peor versión.|Tienes cinco minutos. Suele aparecer una idea buena.|
reloj|cabeza|Quince minutos y se exporta.|Terminar también se entrena.|
desdeabajo|cabeza|Escúchala desde otra habitación.|Con la puerta cerrada solo llega lo que importa.|
regalo|cabeza|¿Para quién es?|Imagina su cara en el segundo treinta.|
guardar|cabeza|Guarda una copia y rómpela.|Con la copia a salvo puedes ser valiente.|
azar|cabeza|Deja que decida el azar.|Acepta el primer resultado durante diez minutos.|want:azar
contrario|cabeza|Haz justo lo contrario.|Si es lenta, rápida. Si es densa, vacía.|want:contrario
manos|cabeza|Aléjate del ratón.|Toca encima con el teclado o canta. Corrige después.|open:humSong
pausa|cabeza|Levántate y bebe algo.|Vuelve y escribe lo primero que notes al darle a reproducir.|
menosmejor|cabeza|¿Qué quitaría alguien que no te conoce?|Quítalo hasta mañana.|
nombre|cabeza|Ponle un título antes de terminarla.|Ahora borra lo que no se parezca al título.|
error|cabeza|Ese error, ¿y si fuera la idea?|Repítelo cada cuatro compases.|
`.trim();

/** Wishes that are not a method: they send the composer somewhere. */
const WISHES = {
  sorpresa: { surprise: true }, banda: { surprise: true }, maqam: { style: 'takht' }, hetero: { style: 'andalusi' }, aksak: { style: 'balcanica' }, colotomia: { style: 'gamelanjava' }, son23: { rhythm: 'son23', style: 'salsa' }, power: { style: 'rock' },
};
export const CARDS = ROWS.split('\n').map((line) => {
  const [id, group, text, how, action = ''] = line.split('|');
  const [kind, value] = action.split(':');
  return { id, group, text, how, ...(kind === 'edit' && { edit: value }), ...(kind === 'want' && { wish: value }), ...(kind === 'open' && { open: value }) };
});
export const cardById = (id) => CARDS.find((c) => c.id === id);
/** What the composer receives from a card. `methods` are the ones it can really apply. */
export function wishOf(card, methods) {
  if (!card.wish) return null;
  if (WISHES[card.wish]) return { ...WISHES[card.wish] };
  const m = methods.find((x) => x.hook === card.wish || x.id === card.wish);
  return m ? { method: m.id } : null;
}

// ---------- changes on the notes of a track ----------

const pc = (n) => ((n % 12) + 12) % 12;
/** Degree of a pitch on an endless scale, and back. Notes outside the scale keep their distance to the degree below. */
function ladder(p) {
  const steps = MODES[p.mode].steps;
  const degree = (pitch) => { const rel = pitch - p.key; const o = Math.floor(rel / 12); const inside = pc(rel); let i = steps.length - 1; while (steps[i] > inside) i--; return { d: o * steps.length + i, off: inside - steps[i] }; };
  const pitch = (d, off = 0) => p.key + 12 * Math.floor(d / steps.length) + steps[((d % steps.length) + steps.length) % steps.length] + off;
  return { degree, pitch };
}
const inRange = (n) => { let q = n; while (q > 108) q -= 12; while (q < 21) q += 12; return q; };

export const EDITS = {
  espejo: { name: 'Darle la vuelta', do(notes, { p }) { const l = ladder(p); const axis = l.degree(notes[0].pitch).d; return notes.map((n) => ({ ...n, pitch: inRange(l.pitch(2 * axis - l.degree(n.pitch).d)) })); } },
  reves: { name: 'Leerla al revés', do(notes) { const end = Math.max(...notes.map((n) => n.step + n.length)); const start = notes[0].step; return notes.map((n) => ({ ...n, step: start + end - (n.step + n.length) })); } },
  huecos: { name: 'Quitar la mitad', do(notes) { const w = (s) => (s % 16 === 0 ? 5 : s % 8 === 0 ? 4 : s % 4 === 0 ? 3 : s % 2 === 0 ? 2 : 1); const order = [...notes].sort((a, b) => w(b.step) - w(a.step) || b.length - a.length || a.step - b.step); const keep = new Set(order.slice(0, Math.max(1, Math.ceil(notes.length / 2)))); return notes.filter((n) => keep.has(n)); } },
  octava: { name: 'Subirla una octava', do(notes) { return notes.map((n) => ({ ...n, pitch: n.pitch + 12 > 108 ? n.pitch : n.pitch + 12 })); } },
  despacio: { name: 'Estirarla al doble', do(notes, { size }) { return notes.map((n) => ({ ...n, step: n.step * 2, length: n.length * 2 })).filter((n) => n.step < size).map((n) => ({ ...n, length: Math.min(n.length, size - n.step) })); } },
  respuesta: { name: 'Contestar en la segunda mitad', do(notes, { p, size }) { const l = ladder(p); const half = size / 2; const first = notes.filter((n) => n.step < half).map((n) => ({ ...n, length: Math.min(n.length, half - n.step) })); return [...first, ...first.map((n) => { const { d } = l.degree(n.pitch); return { ...n, step: n.step + half, pitch: inRange(l.pitch(d - 1)) }; })]; } },
  empuje: { name: 'Adelantarla un paso', do(notes) { return notes.map((n) => (n.step >= 1 ? { ...n, step: n.step - 1 } : n)); } },
  tarde: { name: 'Quitar la primera nota', do(notes) { const at = notes[0].step; const rest = notes.filter((n) => n.step > at); return rest.length ? rest : notes; } },
};

/** Apply one change to the notes of a track in a pattern. Returns how many notes it had; 0 means nothing to change. */
export function applyEdit(p, id, { track, pattern }) {
  const sheet = p.patterns[pattern];
  const notes = [...(sheet?.notes[track] ?? [])].sort((a, b) => a.step - b.step || a.pitch - b.pitch);
  if (!notes.length) return 0;
  sheet.notes[track] = EDITS[id].do(notes, { p, size: sheet.bars * 16 }).sort((a, b) => a.step - b.step || a.pitch - b.pitch);
  return notes.length;
}
