// Scales of the atlas as cents above the tonic. Measured traditions vary between makers, places and players:
// `sure` tells how firm the numbers are and `note` says what they stand for.
// Row: id | name | family | place | cents (or 12-tone steps with "=") | nearest app mode | colour | sure | source | note
const ROWS = `
mayor|Mayor (jónico)|occidental|alemania|=0 2 4 5 7 9 11|ionian|luminosa, estable|a|teoria|La escala que ordenó la música europea desde el siglo XVII.
menor|Menor natural (eólico)|occidental|alemania|=0 2 3 5 7 8 10|aeolian|triste, íntima|a|teoria|Comparte notas con la mayor que empieza tres semitonos más arriba.
armonica|Menor armónica|occidental|alemania|=0 2 3 5 7 8 11|harmonicMinor|dramática|a|teoria|El séptimo grado sube para que el acorde de dominante empuje.
melodica|Menor melódica|occidental|alemania|=0 2 3 5 7 9 11|dorian|noble, inquieta|a|teoria|En la música clásica sube así y baja como la natural; en el jazz se usa igual en las dos direcciones.
dorica|Dórico|modal|irlanda|=0 2 3 5 7 9 10|dorian|menor con esperanza|a|teoria|Vive en el folk de las islas británicas, el jazz modal y el funk.
frigia|Frigio|modal|andalucia|=0 1 3 5 7 8 10|phrygian|oscura, española|a|teoria|Su segundo grado bajo pesa hacia la tónica.
lidia|Lidio|modal|polonia|=0 2 4 6 7 9 11|lydian|flotante, maravillada|a|teoria|Muy usado en cine para el asombro; también en danzas de Polonia.
mixolidia|Mixolidio|modal|escocia|=0 2 4 5 7 9 10|mixolydian|abierta, festiva|a|teoria|Mayor sin urgencia por resolver: rock, gaitas y blues.
locria|Locrio|modal|alemania|=0 1 3 5 6 8 10|locrian|inestable|a|teoria|Su quinta disminuida la deja sin suelo: casi nunca es escala principal.
pentamayor|Pentatónica mayor|pentatonica|china|=0 2 4 7 9|majorPentatonic|clara, sencilla|a|teoria|Aparece en China, Escocia, África occidental o los Andes sin que una venga de la otra.
pentamenor|Pentatónica menor|pentatonica|mali|=0 3 5 7 10|minorPentatonic|directa, terrenal|a|teoria|Base del blues, el rock y mucha música del Sahel.
blues|Escala de blues|afroamericana|misisipi|=0 3 5 6 7 10|blues|quejido y orgullo|m|blues|En la voz, la tercera, la quinta y la séptima se mueven entre teclas: la escala escrita es un resumen.
bluesneutra|Blues con notas neutras|afroamericana|misisipi|0 350 500 600 700 1050|blues|quejido entre teclas|m|blues|Tercera y séptima a medio camino, como suelen cantarse. Es una media, no una regla.
tonos|Escala de tonos enteros|siglo20|francia|=0 2 4 6 8 10|lydian|sueño sin centro|a|teoria|Todas las distancias iguales: nada pide volver a casa.
octatonica|Octatónica (tono-semitono)|siglo20|rusia|=0 2 3 5 6 8 9 11|dorian|tensa, mágica|a|teoria|Alterna tono y semitono. La usaron compositores rusos del XIX y el jazz.
aumentada|Hexatónica aumentada|siglo20|hungria|=0 3 4 7 8 11|harmonicMinor|cristal roto|a|teoria|Dos acordes aumentados entrelazados.
messiaen3|Modo de transposición limitada n.º 3|siglo20|francia|=0 2 3 4 6 7 8 10 11|lydian|vidriera de colores|a|messiaen|Uno de los siete modos que Messiaen describió en 1944: se agotan tras pocas transposiciones.
cromatica|Cromática (total)|siglo20|austria|=0 1 2 3 4 5 6 7 8 9 10 11|aeolian|todas las notas valen igual|a|teoria|El material del dodecafonismo: ninguna nota manda.
prometeo|Acorde de Prometeo (Scriabin)|siglo20|rusia|=0 2 4 6 9 10|mixolydian|éxtasis suspendido|m|teoria|Seis notas que Scriabin usó a la vez como acorde y como escala.
hungara|Menor húngara|romani|hungria|=0 2 3 6 7 8 11|harmonicMinor|ardiente|m|teoria|Dos saltos de segunda aumentada. Se asocia a las orquestas romaníes de Hungría.
doblearmonica|Doble armónica|oriental|turquia|=0 1 4 5 7 8 11|phrygianDominant|teatral|a|teoria|En doce notas se parece a Hiyaz Kar y al raga Bhairav, pero cada tradición la afina y la recorre a su manera.
frigiadominante|Frigia dominante (freygish)|judia|ucrania|=0 1 4 5 7 8 10|phrygianDominant|baile con nudo en la garganta|a|klezmer|En la música judía de Europa oriental se llama freygish o Ahava rabbah.
misheberakh|Mi sheberakh (dórico ucraniano)|judia|ucrania|=0 2 3 6 7 9 10|dorian|súplica que baila|a|klezmer|Menor con la cuarta subida, muy usada en klezmer, Ucrania y Rumanía.
andaluza|Modo flamenco|flamenco|andalucia|=0 1 3 4 5 7 8 10|phrygian|jondo|a|flamenco|El acorde de reposo es mayor aunque la escala sea frigia: por eso conviven las dos terceras.
napolitana|Napolitana menor|occidental|italiasur|=0 1 3 5 7 8 11|harmonicMinor|serenata oscura|m|teoria|Menor armónica con el segundo grado bajo.
rast|Maqam Rast|maqam|egipto|0 200 350 500 700 900 1050|mixolydian|digna, luminosa|m|maqam|Tercera y séptima neutras. En Alepo suenan algo más altas que en El Cairo.
bayati|Maqam Bayati|maqam|egipto|0 150 300 500 700 800 1000|phrygian|cercana, sentida|m|maqam|El segundo grado queda entre dos teclas: es el maqam más usado en la canción popular.
hijaz|Maqam Hijaz|maqam|arabia|0 100 400 500 700 850 1000|phrygianDominant|añoranza del desierto|m|maqam|Su segunda aumentada suele tocarse algo más estrecha que en el piano.
sikah|Maqam Sikah|maqam|egipto|0 150 350 550 700 850 1050|dorian|devota|m|maqam|Empieza en una nota neutra: toda la escala queda desplazada del piano.
huzam|Maqam Huzam|maqam|levante|0 150 350 450 750 850 1050|dorian|tierna y grave|m|maqam|Hermano de Sikah con un Hijaz encima. Muy presente en el canto religioso.
saba|Maqam Saba|maqam|egipto|0 150 300 400 700 800 1000|aeolian|dolor|m|maqam|La cuarta baja encoge la escala: es el maqam del llanto.
nahawand|Maqam Nahawand|maqam|levante|0 200 300 500 700 800 1100|harmonicMinor|romántica|m|maqam|Muy cerca de la menor europea; cambia de séptima según el camino.
kurd|Maqam Kurd|maqam|levante|0 100 300 500 700 800 1000|phrygian|melancolía moderna|m|maqam|Frecuente en el pop árabe porque cabe en un teclado.
ajam|Maqam Ajam|maqam|levante|0 200 400 500 700 900 1100|ionian|alegre, solemne|m|maqam|El equivalente cercano a la escala mayor; sus terceras pueden bajar un poco.
nikriz|Maqam Nikriz|maqam|egipto|0 200 300 600 700 900 1000|dorian|elegante|m|maqam|Menor con cuarta aumentada.
nawaathar|Maqam Nawa Athar|maqam|levante|0 200 300 600 700 800 1100|harmonicMinor|majestuosa|m|maqam|Dos segundas aumentadas y mucha ceremonia.
ussak|Makam Uşşak|makam|turquia|0 135 294 498 702 792 996|phrygian|amorosa|m|makam|En la práctica turca el segundo grado baja más que en la teoría escrita.
rastturco|Makam Rast|makam|turquia|0 204 384 498 702 906 1088|ionian|serena|m|makam|En Turquía la tercera de Rast es más alta que en El Cairo: casi una tercera mayor pura.
shur|Dastgah Shur|dastgah|iran|0 150 300 500 700 800 1000|phrygian|contemplativa|m|persa|La madre de varios modos persas. Los cuartos de tono persas no son la mitad exacta de un tono.
segah|Dastgah Segah|dastgah|iran|0 170 370 540 710 870 1070|dorian|melancolía dulce|b|persa|Cifras aproximadas: cada maestro coloca sus koron y sori.
chahargah|Dastgah Chahargah|dastgah|iran|0 135 400 500 700 835 1100|phrygianDominant|heroica|m|persa|Dos tetracordos iguales con el segundo grado neutro.
bhairav|Raga Bhairav|raga|indianorte|=0 1 4 5 7 8 11|phrygianDominant|amanecer, recogimiento|m|raga|Un raga no es solo su escala: tiene frases, notas que se mecen y una hora del día.
yaman|Raga Yaman|raga|indianorte|=0 2 4 6 7 9 11|lydian|primera noche, serena|m|raga|Al subir suele evitar la tónica y la quinta. Es uno de los primeros que se aprenden.
bhairavi|Raga Bhairavi|raga|indianorte|=0 1 3 5 7 8 10|phrygian|despedida|m|raga|Tradicionalmente cierra el concierto.
todi|Raga Todi|raga|indianorte|=0 1 3 6 7 8 11|phrygian|súplica intensa|m|raga|Raga de la mañana avanzada, con segundas muy bajas.
malkauns|Raga Malkauns|raga|indianorte|=0 3 5 8 10|aeolian|medianoche, hondura|m|raga|Cinco notas sin segunda ni quinta.
bhupali|Raga Bhupali|raga|indianorte|=0 2 4 7 9|majorPentatonic|paz|m|raga|Las mismas cinco notas que otras pentatónicas, con otro centro de gravedad: la tercera y la sexta.
charukesi|Charukesi|raga|indiasur|=0 2 4 5 7 8 10|mixolydian|dulce y herida|m|raga|Uno de los 72 melakarta del sistema carnático.
kalyani|Kalyani|raga|indiasur|=0 2 4 6 7 9 11|lydian|auspiciosa|m|raga|El hermano carnático de Yaman, con otros adornos.
shruti|Escala natural (justa)|afinacion|grecia|0 204 386 498 702 884 1088|ionian|pura, sin batidos|a|justa|Razones de números pequeños: 9/8, 5/4, 4/3, 3/2, 5/3 y 15/8.
pitagorica|Pitagórica|afinacion|grecia|0 204 408 498 702 906 1110|ionian|tensa y brillante|a|justa|Todo sale de quintas 3/2 encadenadas. Las terceras quedan altas.
mesotonica|Mesotónica de cuarto de coma|afinacion|italia|0 193 386 503 697 890 1083|ionian|terceras dulces|a|justa|El Renacimiento sacrificó un poco las quintas para tener terceras puras.
armonicos|Serie de armónicos 8–16|afinacion|suiza|0 204 386 551 702 841 969 1088|lydian|trompa de montaña|a|justa|Las notas que da un tubo sin agujeros. El undécimo armónico cae entre dos teclas.
slendro|Sléndro|gamelan|java|0 231 474 717 955|majorPentatonic|abierta, sin peso|b|ellis|Cinco pasos casi iguales. Media de instrumentos medidos por Ellis en 1885: cada gamelán tiene la suya.
pelog|Pélog|gamelan|java|0 137 446 575 687 820 1098|phrygian|misteriosa|b|ellis|Siete notas desiguales, de las que cada pieza usa cinco. También es una media de mediciones.
pelogbem|Pélog de cinco notas|gamelan|bali|0 137 446 687 820|phrygian|brillo nocturno|b|ellis|La selección de cinco notas que más se oye fuera de Java.
thai7|Siete notas iguales (tailandesa)|sudeste|tailandia|0 171 343 514 686 857 1029|mixolydian|suspendida|m|ellis|El ideal teórico es siete pasos iguales de unos 171 cents; los instrumentos se acercan.
mbirazim|Mbira nyamaropa|africana|zimbabue|0 180 350 520 700 870 1040|mixolydian|cíclica|b|mbira|Orientativa: cada juego de mbira lleva su propia afinación, y eso es parte de su voz.
equipenta|Pentatónica casi igual|africana|uganda|0 240 480 720 960|majorPentatonic|girando sin fin|b|uganda|Los xilófonos baganda se acercan a cinco pasos parecidos de unos 240 cents.
tizita|Qenet Tizita|etiope|etiopia|=0 2 4 7 9|majorPentatonic|nostalgia|m|qenet|Da nombre a todo un género: tizita es recuerdo. Existe también en menor.
bati|Qenet Bati|etiope|etiopia|=0 4 5 7 11|ionian|orgullosa|m|qenet|Cinco notas con saltos grandes; tiene también forma menor.
ambassel|Qenet Ambassel|etiope|etiopia|=0 1 5 7 8|phrygian|grave, narrativa|m|qenet|Ligada a cantos históricos.
anchihoye|Qenet Anchihoye|etiope|etiopia|=0 1 5 6 9|phrygian|inquietante|m|qenet|Muy cromática, frecuente en cantos de boda.
hirajoshi|Hirajōshi|japonesa|japon|=0 2 3 7 8|aeolian|luna de otoño|a|japon|Una afinación del koto. Desde ella se llega a las demás moviendo puentes.
in|Miyako-bushi (in)|japonesa|japon|=0 1 5 7 8|phrygian|melancolía urbana|a|japon|La escala de la canción de ciudad y del shamisen.
yo|Yō (min'yō)|japonesa|japon|=0 2 5 7 9|majorPentatonic|campo y trabajo|a|japon|Sin semitonos: la oyes en cantos de trabajo y de fiesta.
ryukyu|Ryukyu|japonesa|okinawa|=0 4 5 7 11|ionian|isla al sol|a|japon|El color de Okinawa: mayor sin segunda ni sexta.
gong|Modo gong|china|china|=0 2 4 7 9|majorPentatonic|centrada|a|china|Los cinco modos chinos usan las mismas notas y cambian el centro. Este descansa en gong.
yu|Modo yu|china|china|=0 3 5 7 10|minorPentatonic|contemplativa|a|china|La misma familia con el reposo en yu.
pyeongjo|Pyeongjo|coreana|corea|=0 2 5 7 9|majorPentatonic|serena|m|corea|Uno de los dos grandes modos coreanos. El vibrato y el quiebro importan tanto como las notas.
gyemyeonjo|Gyemyeonjo|coreana|corea|=0 3 5 7 10|minorPentatonic|pena honda|m|corea|El otro gran modo: en el pansori lleva el dolor.
sauta|Sauta (kora)|africana|senegambia|0 200 390 590 700 900 1090|lydian|clara y alta|b|kora|Una de las afinaciones de la kora, con la cuarta alta. Las cifras cambian con cada músico.
nordeste|Nordestina (lidia con séptima menor)|brasilena|nordeste|=0 2 4 6 7 9 10|mixolydian|sertón brillante|a|brasil|Une cuarta alta y séptima baja. Suena en el baião y en la rabeca.
acustica|Acústica (lidia dominante)|siglo20|hungria|=0 2 4 6 7 9 10|mixolydian|naturaleza extraña|a|teoria|Se parece a los armónicos 8 a 14. Bartók la usó mucho.
insen|Insen|japonesa|japon|=0 1 5 7 10|phrygian|suspendida|m|japon|Atribuida al koto moderno; muy usada en jazz y cine.
bohlenpierce|Bohlen-Pierce (sin octava)|siglo20|alemania|0 146 293 439 585 732 878 1024 1170|aeolian|otro planeta|m|bp|Divide la duodécima en trece partes. Aquí se oyen sus primeras notas dentro de una octava.
carnatica15|Mayamalavagowla|raga|indiasur|=0 1 4 5 7 8 11|phrygianDominant|disciplina y luz|m|raga|La primera escala que se practica en la enseñanza carnática.
sudanesa|Pentatónica sudanesa|africana|sudan|=0 2 3 7 9|dorian|dulce sahel|b|sudan|Las pentatónicas del Sudán y el Sahel cambian con cada pueblo; esta es una de ellas.
`;
export const SCALE_FAMILIES = { occidental: 'Mayor y menor', modal: 'Modos', pentatonica: 'Pentatónicas', afroamericana: 'Blues', siglo20: 'Siglo XX', romani: 'Romaní', oriental: 'Mediterráneo oriental', judia: 'Judía de Europa oriental', flamenco: 'Flamenco', maqam: 'Maqam árabe', makam: 'Makam turco', dastgah: 'Dastgah persa', raga: 'Raga', afinacion: 'Afinaciones históricas', gamelan: 'Gamelán', sudeste: 'Sudeste asiático', africana: 'África', etiope: 'Qenet etíope', japonesa: 'Japón', china: 'China', coreana: 'Corea', brasilena: 'Brasil' };
export const SCALES = ROWS.trim().split('\n').map((line) => {
  const [id, name, family, place, raw, mode, mood, sure, src, note] = line.split('|');
  const cents = raw.startsWith('=') ? raw.slice(1).split(' ').map((s) => s * 100) : raw.split(' ').map(Number);
  return { id, name, family, place, cents, mode, mood, sure, src, note, micro: cents.some((c) => c % 100 !== 0) };
});
export const scaleById = (id) => SCALES.find((s) => s.id === id);
