// Ways of making music. `hook` names what the composer does with the method; without one it is a guide to follow by hand.
// Row: id | name | family | when | hook | sure | article | what | try
const ROWS = `
motivo|Desarrollo de un motivo|melodia|desde 1700|motivo|a|Motif (music)|Una idea de tres a seis notas que se repite, se estira, se gira o se trocea. El oído la reconoce y nota el cambio.|Escribe cuatro notas. Úsalas en cada frase, cambiando una sola cosa cada vez.
secuencia|Secuencia|melodia|desde 1600|secuencia|a|Sequence (music)|La misma frase repetida más arriba o más abajo. Crea dirección sin material nuevo.|Repite tu frase dos veces, un grado más arriba cada una, y rompe la tercera.
pregunta|Pregunta y respuesta|melodia|desde 1750|pregunta|a|Period (music)|Una frase queda abierta y la siguiente la cierra con el mismo principio y otro final.|Termina la primera frase en el segundo grado y la segunda en la tónica.
arco|Curva de la melodía|melodia|siempre|arco|a|Melody|Una frase con un solo punto más alto se recuerda mejor que una con cinco.|Dibuja la curva antes de escribir notas. Guarda la nota más alta para el estribillo.
pasosaltos|Pasos y saltos|melodia|siglo XVI|contrapunto|a|Species counterpoint|Moverse por pasos y compensar cada salto grande volviendo hacia atrás.|Después de un salto de sexta, baja por pasos.
pentamelodia|Primero cinco notas|melodia|siempre|pentatonica|a|Pentatonic scale|Quitar los semitonos hace que casi todo encaje con casi todo.|Escribe la melodía solo con la pentatónica y añade una nota de fuera en el momento clave.
topline|Topline|cancion|desde 1990|topline|m|Topline|Melodía y letra escritas sobre una base ya hecha, cantando sin palabras hasta que algo se pega.|Pon ocho compases en bucle y graba tres tomas tarareando. Quédate con lo que recuerdes mañana.
gancho|Gancho|cancion|desde 1960|gancho|a|Hook (music)|Un trozo corto que se queda: puede ser melódico, rítmico o un sonido.|Haz que aparezca en los primeros diez segundos y al menos cuatro veces más.
coescritura|Co-escritura|cancion|desde 1900||m|Songwriter|Dos personas con papeles distintos: una propone sin freno, la otra elige.|Pon un reloj: diez minutos de ideas sin críticas y cinco para escoger.
prosodia|Prosodia|cancion|siempre||m|Prosody (music)|Que la música diga lo mismo que la letra: acento con acento y emoción con emoción.|Lee la letra en voz alta. Marca las sílabas fuertes y ponlas en tiempos fuertes.
contraste|Contraste entre secciones|cancion|siempre|contraste|a|Song structure|El estribillo parece grande porque la estrofa es pequeña: registro, densidad, ritmo y largo de las notas.|Cambia al menos tres cosas entre estrofa y estribillo.
letraantes|La letra primero|cancion|siempre||m|Lyrics|El ritmo de las palabras decide la melodía.|Escribe ocho versos con el mismo número de sílabas y dilos con palmas.
aaba|Forma de 32 compases|forma|desde 1910|aaba|a|Thirty-two-bar form|Una idea dos veces, un puente que se va lejos y la idea de vuelta.|Empieza el puente en el cuarto grado.
sonata|Forma sonata|forma|desde 1750|sonata|a|Sonata form|Dos temas en tonalidades distintas, un desarrollo que los pone en crisis y un regreso.|En el desarrollo usa solo trozos de tus temas.
variaciones|Tema y variaciones|forma|desde 1500|variaciones|a|Variation (music)|La estructura se queda y cambia todo lo demás.|Mantén los acordes y cambia cada vez una cosa: ritmo, registro, modo, instrumento.
rondo|Rondó|forma|desde 1650|rondo|a|Rondo|Un estribillo que vuelve entre episodios nuevos: A B A C A.|Haz los episodios más cortos cada vez.
crescendo|Forma de una sola curva|forma|desde 1990|crescendo|m|Post-rock|Una idea que crece desde casi nada hasta llenarlo todo.|Añade una capa cada ocho compases y no quites ninguna hasta el final.
puente|Ruptura y regreso|forma|desde 1980|ruptura|a|Break (music)|Quitar casi todo justo antes del momento grande.|Deja dos compases sin bombo ni bajo antes del último estribillo.
contrapunto|Contrapunto|voces|desde 1100|contrapunto|a|Counterpoint|Varias melodías que tienen sentido solas y juntas.|Cuando una voz suba, haz que la otra baje o se quede.
canon|Canon|voces|desde 1200|canon|a|Canon (music)|Una voz imita a otra, igual, un poco después.|Prueba a entrar dos tiempos más tarde y una octava más abajo.
fuga|Fuga|voces|desde 1650|canon|a|Fugue|Un sujeto entra voz por voz y luego se transforma entre episodios.|Escribe un sujeto con un salto claro al principio: se tiene que reconocer debajo de otras voces.
llamada|Llamada y respuesta|voces|siempre|llamada|a|Call and response|Una voz dice, otra contesta. Está en África, en el góspel, en la salsa y en el blues.|Deja la mitad del compás vacía y contesta con otro instrumento.
heterofonia|Heterofonía|voces|siempre|heterofonia|a|Heterophony|Todos tocan la misma melodía, cada uno con sus adornos.|Duplica tu melodía en otro instrumento y adorna solo las notas largas.
entrelazado|Entrelazado|ritmo|siempre|entrelazado|a|Hocket|Dos partes incompletas que suman una. Existe en Bali, en África central y en la Europa del siglo XIII.|Reparte tu arpegio entre dos instrumentos, nota a nota, uno a cada lado.
ostinato|Ostinato|ritmo|siempre|ostinato|a|Ostinato|Una figura que no cambia mientras todo cambia encima.|Escoge cuatro notas y no las toques en toda la canción. Cambia los acordes debajo.
polirritmia|Polirritmia|ritmo|siempre|polirritmia|a|Polyrhythm|Dos repartos del mismo tiempo a la vez: tres contra dos, cuatro contra tres.|Toca un golpe cada tres semicorcheas sobre un compás de cuatro y mira cuándo coinciden.
euclides|Ritmos repartidos|ritmo|2005|euclides|a|Euclidean rhythm|Repartir golpes lo más parejo posible genera muchos ritmos tradicionales.|Elige cuántos golpes y cuántos pulsos: 3 en 8, 5 en 16, 7 en 12.
compasraro|Compás impar|ritmo|siempre|impar|a|Time signature|Cinco, siete u once pulsos que se sienten como pasos cortos y largos.|No cuentes siete: camina corto, corto, largo.
isorritmo|Isorritmia|ritmo|siglo XIV|isorritmo|a|Isorhythm|Un ritmo de un largo y una serie de notas de otro. Tardan mucho en coincidir.|Un ritmo de cinco golpes con una serie de siete notas.
fase|Desfase|ritmo|desde 1965|fase|a|Phase music|Dos copias iguales, una un poco más rápida o desplazada.|Duplica el patrón y mueve la copia una semicorchea cada ocho compases.
aditivo|Proceso aditivo|ritmo|desde 1968|aditivo|a|Additive rhythm|Añadir o quitar una nota en cada vuelta.|Toca una nota; luego dos; luego tres, hasta tener la frase completa.
funcional|Armonía funcional|armonia|desde 1650|funcional|a|Function (music)|Casa, camino y tensión: los acordes empujan hacia la tónica.|Cambia un acorde de la cadena por otro que comparta dos notas.
prestamo|Acordes prestados|armonia|desde 1800|prestamo|a|Borrowed chord|Tomar un acorde del modo paralelo.|En mayor, cambia el IV por un iv justo antes de volver a casa.
modalismo|Armonía modal|armonia|desde 1890|modal|a|Mode (music)|Un centro sin empuje: el color sale de la nota característica.|Usa dos acordes y asegúrate de tocar la nota que distingue el modo.
bordon|Bordón|armonia|siempre|bordon|a|Drone (music)|Una nota o quinta fija que da sentido a todo lo demás.|Deja la tónica sonando y prueba cada grado encima: escucha cuánto tira.
conduccion|Conducción de voces|armonia|desde 1500|conduccion|a|Voice leading|Mover cada voz lo menos posible de un acorde a otro.|Mantén las notas comunes en el mismo dedo.
reharmonizar|Rearmonizar|armonia|desde 1940|rearmonizar|a|Reharmonization|La misma melodía con otros acordes cuenta otra cosa.|Pon debajo de tu nota larga un acorde donde sea tercera, luego quinta, luego séptima.
serie|Serie de doce notas|sistema|1921|serie|a|Twelve-tone technique|Una fila con las doce notas, su espejo, su retrógrado y su inversión.|Escribe la fila y úsala también para los volúmenes.
azar|Azar con reglas|sistema|desde 1951|azar|a|Aleatoric music|Un dado, una moneda o una baraja deciden dentro de límites que pones tú.|Escribe seis opciones buenas y tira un dado. No vale repetir la tirada.
proceso|Proceso|sistema|desde 1968|aditivo|a|Process music|Decides las reglas y dejas que la pieza las cumpla hasta el final.|Escribe la regla en una frase. Si no cabe, es demasiado complicada.
espectral|Mirar dentro del sonido|sistema|desde 1975|armonicos|a|Spectral music|Los armónicos de un sonido se convierten en acordes.|Toma los armónicos 5 a 11 de tu nota más grave y haz con ellos un colchón.
grafica|Partitura gráfica|sistema|desde 1950|dibujo|a|Graphic notation (music)|Dibujos en lugar de notas: la forma se decide con la vista.|Dibuja la canción como un paisaje y luego tradúcelo a altura y densidad.
limite|Límites|creativo|siempre|limite|m|Constrained writing|Menos opciones, más decisiones: cinco notas, tres pistas, veinte minutos.|Tapa todos los instrumentos menos tres.
contrario|Haz lo contrario|creativo|siempre|contrario|b||Escribe lo que el estilo nunca haría y quédate con un detalle.|Si es rápido, ponlo a la mitad. Si es fuerte, tócalo susurrado.
cartas|Cartas de la baraja|creativo|siempre|cartas|m|Oblique Strategies|Una instrucción sacada al azar te mueve del sitio donde estás atascado. Las de Nova son propias.|Saca una y cúmplela diez minutos aunque parezca absurda.
collage|Collage y muestreo|creativo|desde 1948|collage|a|Sampling (music)|Cortar, girar y repetir un sonido hasta que diga otra cosa.|Graba un ruido de tu casa y conviértelo en la caja.
copiacambia|Copiar y cambiar|creativo|siempre||m|Imitation (music)|Los músicos siempre han aprendido copiando la estructura y cambiando el material.|Copia solo la forma de una canción que te guste: duración de partes y cuándo entra cada cosa.
restar|Restar|creativo|siempre|restar|m|Arrangement|La mejor versión suele ser la que ya tienes con dos pistas menos.|Silencia cada pista durante el estribillo. Si no la echas de menos, fuera.
descanso|Dejar reposar|creativo|siempre||b||El oído se acostumbra a lo que repite. La distancia devuelve el juicio.|Exporta, cierra y escúchala mañana en otro altavoz antes de tocar nada.
`;
export const METHOD_FAMILIES = { melodia: 'Melodía', cancion: 'Canción', forma: 'Forma', voces: 'Voces', ritmo: 'Ritmo', armonia: 'Armonía', sistema: 'Sistemas', creativo: 'Desatascar' };
export const METHODS = ROWS.trim().split('\n').map((line) => {
  const [id, name, family, when, hook, sure, article, what, tip] = line.split('|');
  return { id, name, family, when, hook, sure, article, what, tip };
});
export const methodById = (id) => METHODS.find((m) => m.id === id);

// Song shapes: label, share of the band 0-1 and which chord cycle plays. A lower case letter is a shorter section.
const F = (name, text) => ({ name, parts: text.split(' ').map((x) => { const [label, power, chords, bars] = x.split(':'); return { label: label.replaceAll('_', ' '), power: +power, chords, bars: +bars }; }) });
export const FORMS = {
  estribillo: F('Estrofa y estribillo', 'Intro:.25:a:4 Estrofa:.5:a:8 Pre:.65:b:4 Coro:.95:b:8 Estrofa:.6:a:8 Coro:1:b:8 Puente:.35:a:4 Coro:1:b:8 Outro:.2:a:4'),
  capas: F('Capas que entran', 'Intro:.3:a:8 Tema:.6:a:8 Drop:.95:b:8 Pausa:.25:b:8 Subida:.55:a:4 Drop:1:b:8 Tema:.7:a:8 Outro:.25:a:4'),
  bucle: F('Bucle con cambios', 'Intro:.3:a:4 Estrofa:.65:a:8 Coro:.9:b:8 Estrofa:.6:a:8 Coro:1:b:8 Outro:.3:a:4'),
  crescendo: F('Una sola subida', 'Intro:.12:a:8 Tema:.35:a:8 Crece:.6:a:8 Clímax:1:b:16 Outro:.15:a:4'),
  aaba: F('32 compases (AABA)', 'Intro:.25:a:4 A:.55:a:8 A:.7:a:8 B:.85:b:8 A:.8:a:8 Outro:.25:a:4'),
  aabb: F('Dos partes que se repiten', 'Intro:.3:a:2 A:.55:a:8 A:.7:a:8 B:.85:b:8 B:1:b:8 A:.9:a:8 Final:.4:a:2'),
  ab: F('Dos caras (A B)', 'Intro:.3:a:4 A:.7:a:8 B:.5:b:8 A:.9:a:8 B:.7:b:8 A:1:a:8'),
  aba: F('Ida y vuelta (A B A)', 'A:.45:a:8 B:.75:b:8 Clímax:1:b:8 A:.5:a:8 Coda:.15:a:4'),
  rondo: F('Rondó', 'A:.6:a:8 B:.75:b:8 A:.65:a:8 C:.9:b:8 A:.8:a:8 Coda:.25:a:4'),
  sonata: F('Sonata pequeña', 'Tema_1:.6:a:8 Tema_2:.45:b:8 Desarrollo:.8:b:8 Clímax:1:b:4 Tema_1:.75:a:8 Coda:.4:a:4'),
  ritornelo: F('Ritornelo', 'Ritornelo:.85:a:8 Solo:.4:b:8 Ritornelo:.9:a:4 Solo:.5:b:8 Ritornelo:1:a:8'),
  variaciones: F('Tema y variaciones', 'Tema:.35:a:8 Variación_1:.5:a:8 Variación_2:.7:b:8 Variación_3:.4:a:8 Final:.95:a:8'),
  estrofica: F('Estrofas', 'Intro:.25:a:4 Estrofa:.5:a:8 Estrofa:.65:a:8 Respuesta:.8:b:8 Estrofa:.75:a:8 Final:.3:a:4'),
  blues12: F('Blues de doce', 'Intro:.35:a:4 Vuelta_1:.55:a:12 Vuelta_2:.75:a:12 Solo:.95:a:12 Vuelta_4:.8:a:12'),
  cabeza: F('Tema, solos y tema', 'Intro:.3:a:4 Tema:.6:a:8 Solo:.75:b:8 Solo:.95:a:8 Tema:.7:a:8 Coda:.25:a:4'),
  montuno: F('Tema y montuno', 'Intro:.5:a:4 Tema:.6:a:8 Tema:.7:b:8 Montuno:.9:a:8 Mambo:1:b:8 Montuno:1:a:8 Coda:.6:a:2'),
  llamada: F('Llamada y respuesta', 'Llamada:.3:a:4 Coro:.7:a:8 Solo:.55:a:8 Coro:.85:b:8 Baile:1:a:8 Cierre:.4:a:2'),
  ciclica: F('Ciclos que se llenan', 'Entrada:.25:a:4 Ciclo:.5:a:8 Ciclo:.7:a:8 Adornos:.9:b:8 Ciclo:.6:a:8 Salida:.2:a:4'),
  alap: F('Alap, gat y jhala', 'Alap:.12:a:8 Jor:.35:a:4 Gat:.65:a:8 Improvisación:.8:a:8 Jhala:1:a:8 Tihai:.5:a:2'),
  colotomia: F('Ciclos de gong', 'Entrada:.25:a:2 Ciclo:.5:a:8 Adornado:.7:a:8 Denso:.9:a:8 Final:.35:a:4'),
  proceso: F('Proceso gradual', 'Célula:.2:a:8 Crece:.45:a:8 Lleno:.75:b:8 Cambio:.85:b:8 Se_vacía:.3:a:8'),
  libre: F('Tiempo libre', 'Apertura:.12:a:8 Idea:.35:a:8 Encuentro:.6:a:8 Eco:.2:a:8'),
  contrastes: F('Contrastes bruscos', 'Golpe:.9:a:4 Estrofa:.45:a:8 Pre:.65:b:4 Coro:1:b:8 Rap:.55:a:8 Puente:.25:b:4 Coro:1:b:8 Final:.7:a:4'),
  suite: F('Suite breve', 'Entrada:.25:a:4 Primera:.5:a:8 Segunda:.7:b:8 Rápida:.95:a:8 Salida:.35:b:4'),
};
for (const [id, twin] of Object.entries({ jo: 'proceso', kriti: 'alap', relato: 'estrofica', sebene: 'montuno', compas: 'ab', jaleo: 'montuno', golpe: 'ab', vamp: 'capas' })) FORMS[id] = FORMS[twin];
FORMS.jo = { name: 'Jo-ha-kyū: despacio, se abre, se precipita', parts: F('', 'Jo:.2:a:8 Ha:.5:a:12 Kyū:.95:a:8 Reposo:.15:a:4').parts };
