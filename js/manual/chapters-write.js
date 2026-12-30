// Part 2 of the manual: writing music. Menus, transport, arrangement, chords, steps, piano roll and lyrics.
export const WRITE = [
  {
    id: 'menu', part: 'escribir', title: 'La barra de menú', icon: 'down', words: 'menus archivo editar ver ayuda menu bar file edit',
    what: 'Ocho menús con todas las órdenes por su nombre: Archivo, Editar, Pista, Sonidos, Generar, Ver, Opciones y Ayuda.',
    when: 'Cuando no recuerdes un atajo o quieras ver qué se puede hacer. Cada línea enseña su tecla a la derecha.',
    sections: [
      { t: 'Qué hay dentro', pic: 'menu', table: { head: ['Menú', 'Sirve para'], rows: [
        ['Archivo', 'Empezar, abrir proyectos y MIDI, guardar, versiones y exportar.'],
        ['Editar', 'Deshacer, copiar, pegar, duplicar, pasar un tarareo a notas y recuperar lo que tocaste.'],
        ['Pista', 'Añadir, silenciar, abrir el instrumento.'],
        ['Sonidos', 'Explorador, samples y librerías tuyas.'],
        ['Generar', 'Ritmos, bajos, melodías, orquesta, letra e ideas.'],
        ['Ver', 'Paneles, carriles y zoom.'],
        ['Opciones', 'Una línea por cada página de opciones.'],
        ['Ayuda', 'Este manual, dónde está todo, la guía corta, los atajos y las novedades.'],
      ] }, tip: 'Con un menú abierto, pasa el ratón por encima de los demás para verlos sin volver a pulsar.', go: 'menuArchivo' },
      { t: 'El dibujo de las frecuencias', p: 'A la derecha del menú baila el [[espectro]] de la mezcla: graves a la izquierda, agudos a la derecha. Si no lo quieres, se apaga en «Opciones», «Animaciones».' },
    ],
  },
  {
    id: 'transporte', part: 'escribir', title: 'Reproducir, bucle y metrónomo', icon: 'play', words: 'transport play stop loop bucle metronomo posicion song pattern mode',
    what: 'La barra de arriba manda sobre lo que suena: reproducir, grabar, repetir y ver en qué compás vas.',
    when: 'Todo el rato. Aprende `Espacio`, `Q` y `Tab` y casi no volverás a tocarla con el ratón.',
    sections: [
      { t: 'Los botones', pic: 'transporte', table: { head: ['Control', 'Tecla', 'Qué hace'], rows: [
        ['Volver al principio', '`Inicio`', 'Lleva la línea al compás 1.'],
        ['Reproducir o parar', '`Espacio`', 'Empieza donde esté la línea.'],
        ['Grabar', '`R`', 'En una pista de audio graba el micrófono. En un instrumento escribe lo que toques.'],
        ['Grabar mandos', '`Mayús + C`', 'Guarda cómo mueves volúmenes y mandos mientras suena.'],
        ['Bucle', '`Q`', 'Repite los compases marcados en la regla.'],
        ['Metrónomo', '`C`', 'Un clic en cada negra.'],
        ['Patrón o Canción', '`Tab`', 'Oír solo el patrón que editas, o la canción entera.'],
      ] }, go: 'reproducir' },
      { t: 'Repetir un trozo', steps: [
        'Arrastra sobre la regla numerada del arreglo para marcar los compases.',
        'Pulsa `Q` para encender el bucle.',
        'Pulsa `Espacio`. Sonará ese trozo sin parar mientras trabajas.',
      ], tip: 'Trabaja siempre en bucle de cuatro u ocho compases. Decidir sobre un trozo corto es mucho más fácil que sobre la canción entera.' },
      { t: 'Patrón o canción', p: 'En modo **Patrón** solo suena el patrón que tienes abierto abajo, una y otra vez. En modo **Canción** suena el arreglo.', oops: 'Pulsar `Espacio` y no oír la canción. Casi siempre es que estás en modo Patrón. Pulsa `Tab`.' },
    ],
  },
  {
    id: 'tempo-tono', part: 'escribir', title: 'Tempo, swing y tonalidad', icon: 'metronome', words: 'bpm velocidad tap tempo key signature escala modo groove shuffle',
    what: 'El tempo es la velocidad, en pulsos por minuto. La tonalidad dice qué notas son de casa en tu canción.',
    when: 'Fíjalos al empezar. Puedes cambiarlos después: las notas se adaptan, las grabaciones no lo hacen solas.',
    sections: [
      { t: 'Poner el tempo', pic: 'tempo', steps: [
        'Pulsa el número de BPM de la barra de arriba.',
        'Mueve «Tempo» entre 40 y 220, o pulsa «Marcar el pulso» al ritmo que tienes en la cabeza, cuatro veces o más.',
        'Sube «Swing» si quieres que las semicorcheas se balanceen. Un 10–20 % ya se nota.',
      ], tip: 'Para saber el tempo de una canción que te gusta, ponla en otro aparato y marca el pulso aquí.', go: 'tempo' },
      { t: 'Poner la tonalidad', pic: 'tonalidad', steps: [
        'Pulsa el botón de la tonalidad, junto al tempo.',
        'Elige la «Tónica» (la nota donde descansa la canción) y el modo o escala. Cada modo lleva una frase sobre su carácter.',
        'Deja marcada «Mover también las notas ya escritas» si quieres subir o bajar toda la canción.',
        'Pulsa «Aplicar tonalidad».',
      ], tip: 'Si no sabes cuál elegir, empieza por La en Eólico (menor natural) para algo melancólico o Do en Jónico (mayor) para algo luminoso: solo usan las teclas blancas.', oops: 'Cambiar la tónica con voces ya grabadas. Las notas se mueven y tu voz no. Mueve también el audio con «Tono (misma velocidad)», en la ficha del clip.', go: 'tono' },
      { t: 'Las escalas que puedes usar', table: { head: ['Modo o escala', 'Cómo suena'], rows: [
        ['Jónico (mayor)', 'Luminoso y estable: pop, himnos.'], ['Eólico (menor natural)', 'Melancólico: synthwave, pop oscuro, trap.'], ['Dórico', 'Menor con esperanza: funk, lo-fi.'], ['Frigio', 'Oscuro y tenso: metal, techno.'],
        ['Lidio', 'Soñador: cine, ambient.'], ['Mixolidio', 'Rockero y abierto.'], ['Locrio', 'Inestable e inquietante.'], ['Menor armónica', 'Dramático.'], ['Frigio dominante', 'De aire oriental.'], ['Pentatónicas y Blues', 'Pocas notas y casi ningún choque: perfectas para melodías.'],
      ] } },
    ],
  },
  {
    id: 'arreglo', part: 'escribir', title: 'El arreglo: tu canción de izquierda a derecha', icon: 'route', words: 'playlist timeline linea de tiempo arrange pistas tracks song view',
    what: 'Una tabla donde cada fila es una pista y cada bloque es música puesta en un momento. Aquí decides cuándo entra y sale cada cosa.',
    when: 'Cuando ya tienes dos o tres patrones que te gustan y quieres convertirlos en canción.',
    sections: [
      { t: 'Las herramientas', pic: 'arreglo', table: { head: ['Herramienta', 'Tecla', 'Qué hace'], rows: [
        ['Seleccionar', '`V`', 'Elegir, mover y estirar clips.'],
        ['Pincel', '`B`', 'Un clic pone el patrón elegido. Clic derecho borra.'],
        ['Cortar', '`N`', 'Un clic parte el clip en dos.'],
        ['Rejilla', '', 'A qué se ajusta todo: compás, negra o semicorchea.'],
        ['Zoom', '`+` y `−`', '`0` enseña la canción entera. También `Ctrl` con la rueda.'],
      ] }, go: 'arreglo' },
      { t: 'La cabecera de cada pista', list: [
        '**M** calla la pista y **S** deja sonar solo esa. Puedes poner varias en S.',
        'Los tres puntos abren su menú: instrumento, mezcla, duplicar, subir, bajar, pasar a audio y quitar.',
        'Arrastra la cabecera para cambiarla de sitio, o usa `Alt + ↑` y `Alt + ↓`.',
        'Doble clic abre la ventana de su instrumento.',
      ] },
      { t: 'Añadir una pista', steps: [
        'Pulsa «Añadir pista» debajo de la última, o `Ctrl + Mayús + A`.',
        'Elige qué va a tocar: una pieza de batería, un instrumento o audio.',
        'Una canción admite hasta 48 pistas.',
      ], tip: 'Más rápido aún: arrastra un instrumento desde el [[explorador]] y suéltalo en el arreglo.', go: 'pista' },
      { t: 'Anotar ideas', p: 'Clic derecho en la regla numerada para dejar una nota en ese compás: «subir la voz», «aquí falta un relleno». Las notas no suenan y viajan con la canción.' },
    ],
  },
  {
    id: 'clips', part: 'escribir', title: 'Mover, copiar y cortar clips', icon: 'copy', words: 'bloques regiones clip region duplicate cut split paste unique make unique',
    what: 'Un clip es un bloque del arreglo. Muévelo, cópialo, estíralo o pártelo sin tocar las notas que lleva dentro.',
    when: 'Para repetir un verso, dejar un silencio antes del coro o hacer que un instrumento entre más tarde.',
    sections: [
      { t: 'Con el ratón', pic: 'clip-menu', table: { head: ['Quiero…', 'Hago…'], rows: [
        ['Moverlo', 'Lo arrastro.'], ['Copiarlo', 'Lo arrastro con `Ctrl` pulsado.'], ['Alargarlo o acortarlo', 'Arrastro uno de sus bordes. Un patrón se repite solo hasta llenar el clip.'],
        ['Elegir varios', '`Mayús` o `Ctrl` y clic, o arrastro un marco desde un hueco vacío.'], ['Abrir sus notas', 'Doble clic.'], ['Ver todo lo demás', 'Clic derecho.'],
      ] } },
      { t: 'Con el teclado', p: '`Ctrl + C`, `Ctrl + X` y `Ctrl + V` copian, cortan y pegan en la línea vertical. `Ctrl + D` duplica justo detrás. `Supr` borra. Las flechas mueven el clip elegido y `Mayús` con las flechas lo estira.' },
      { t: 'Que un coro sea distinto de los demás', steps: [
        'Haz clic derecho en el clip del último coro.',
        'Pulsa «Hacer único (no cambia los demás)». El clip pasa a usar una copia del patrón con otra letra.',
        'Ábrelo con doble clic y cambia lo que quieras. Los otros coros siguen igual.',
      ], oops: 'Editar las notas de un clip creyendo que solo cambia ese. Mientras compartan patrón, cambian todos.', tip: 'Silenciar un clip es mejor que borrarlo cuando dudas: clic derecho, «Silenciar».' },
    ],
  },
  {
    id: 'patrones', part: 'escribir', title: 'Patrones: escribir una vez, usar muchas', icon: 'grid', words: 'pattern patron abc variacion loop bloque duplicar',
    what: 'Un patrón es un trozo de música de uno a ocho compases con una letra. Guarda lo que tocan todas las pistas en ese trozo.',
    when: 'Uno por cada parte distinta: verso, coro, puente. Hay sitio para 26, de la A a la Z.',
    sections: [
      { t: 'La barra de patrones', steps: [
        'Está justo encima de «Canales» y del «Piano roll». Pulsa una letra para abrir ese patrón.',
        'Pulsa **+** para crear uno nuevo y vacío.',
        'Con sus tres puntos le cambias el nombre y la duración, lo duplicas, lo vacías o lo borras.',
        'Pulsa «Colocar en la canción» para ponerlo en el arreglo.',
      ], tip: 'Duplica el patrón del coro, cambia dos cosas y llámalo «Coro 2». El segundo coro siempre agradece algo nuevo.', go: 'patron' },
      { t: 'Vaciar no es borrar', p: '«Vaciar» quita las notas y deja el patrón. «Borrar patrón y sus clips» lo quita también de la canción. Las dos cosas se deshacen con `Ctrl + Z`.' },
    ],
  },
  {
    id: 'secciones', part: 'escribir', title: 'Secciones: intro, verso, coro…', icon: 'route', words: 'estructura partes section marker marcadores intro verso puente structure',
    what: 'La fila de arriba del arreglo pone nombre a las partes. Mover una sección mueve toda la música que lleva debajo.',
    when: 'En cuanto tengas dos partes distintas. Ver la estructura escrita ayuda a terminar la canción.',
    sections: [
      { t: 'Crear y ordenar', steps: [
        'Pulsa **+** al final de la fila de secciones y elige con qué patrón empieza, o déjala vacía.',
        'Haz clic en una sección para elegirla. `Ctrl + D` la duplica con toda su música.',
        'Haz doble clic, o clic derecho, para cambiarle el nombre, moverla antes o después, repetirla en bucle o grabar encima.',
      ], oops: 'Pulsar «Quitar sección y su música» para borrar solo el nombre. Se va también la música de esos compases. Si te pasa, `Ctrl + Z`.', go: 'seccion' },
      { t: 'El dibujo de la energía', p: 'Detrás de las secciones se ve una silueta que sube y baja según cuánta música suena. Si es plana de principio a fin, la canción cansa: quita pistas en los versos para que el coro crezca.' },
      { t: 'Estructuras que funcionan', table: { head: ['Estilo', 'Orden'], rows: [
        ['Pop y rock', 'Intro, verso, precoro, coro, verso, precoro, coro, puente, coro, final'],
        ['Trap', 'Intro, coro, verso, coro, verso, puente, coro, final'],
        ['House', 'Intro, ritmo, subida, drop, respiro, subida, drop, final'],
      ] }, tip: 'Un verso y un coro de ocho compases a 100 BPM duran unos 20 segundos cada uno.' },
    ],
  },
  {
    id: 'acordes', part: 'escribir', title: 'El carril de acordes', icon: 'keys', words: 'chord track armonia progresion harmony chords sugerir',
    what: 'Una fila encima de las pistas donde escribes los acordes de la canción. No suena por sí misma: sirve para que las pistas la sigan.',
    when: 'Cuando quieras cambiar la armonía sin reescribir cada pista, o cuando no sepas qué acordes poner.',
    sections: [
      { t: 'Poner acordes a mano', pic: 'acordes', steps: [
        'Haz doble clic en la fila «Acordes». Aparece un acorde de tu tonalidad y se abre su menú.',
        'Pulsa uno de los siete acordes de la tonalidad, o elige la fundamental, el tipo y la nota del bajo.',
        'Arrástralo para moverlo y estira sus bordes para cambiar cuánto dura.',
        'Un clic lo hace sonar con un instrumento de tu canción.',
      ], go: 'acordes' },
      { t: 'Pedir una progresión', pic: 'sugerir', steps: [
        'Pulsa la estrella de la fila «Acordes».',
        'Pulsa cada propuesta para escucharla.',
        'Elige dónde ponerla y cuánto dura cada acorde, y pulsa «Poner en el carril».',
      ], go: 'sugerir' },
      { t: 'Acordes para una melodía tuya', pic: 'armonizar', steps: [
        'Escribe o graba antes la melodía en una pista de instrumento y colócala en el arreglo.',
        'Pulsa la nota de la fila «Acordes».',
        'Compara las tres propuestas con «Escuchar con mi melodía». Cada una dice qué parte de tu melodía cae en notas del acorde.',
        'Pulsa «Poner en el carril».',
      ], go: 'armonizar' },
      { t: 'Que las pistas los sigan', p: 'En los tres puntos de la fila «Acordes» hay dos puentes: «Escribir los acordes en una pista», que crea las notas, y «Seguir los acordes», que ajusta las que ya tenías.', oops: 'Poner acordes y esperar que suenen solos al reproducir. El carril es un plano: escríbelos en una pista para oírlos en la canción.', tip: 'Si un acorde sale con otro color, tiene notas fuera de tu tonalidad. No está mal: es sabor. Úsalo con intención.' },
    ],
  },
  {
    id: 'canales', part: 'escribir', title: 'Canales: el ritmo por pasos', icon: 'grid', words: 'channel rack step sequencer secuenciador pasos beat bateria drum',
    what: 'Una fila por instrumento y dieciséis cuadros por compás. Cuadro encendido, golpe que suena.',
    when: 'Para la batería y para ver de un vistazo qué toca cada pista en el patrón.',
    sections: [
      { t: 'Tu primer ritmo', pic: 'canales', steps: [
        'Abre «Canales» con `1` y pulsa `Tab` hasta que suene solo el patrón.',
        'En **Bombo** enciende los cuadros 1, 5, 9 y 13: un golpe por negra.',
        'En **Caja** enciende el 5 y el 13.',
        'En **Charles** enciende uno sí y uno no.',
        'Pulsa `Espacio`. Eso ya es un ritmo.',
      ], tip: 'Arrastra el ratón sobre los cuadros para pintar varios seguidos. Con `Mayús` salen más suaves.', go: 'canales' },
      { t: 'Rellenar deprisa', p: 'Los tres puntos de cada fila la llenan por ti: «Cada negra», «Cada corchea», «Cada semicorchea», «A contratiempo» o un «Reparto parejo» de 3, 5, 7, 9 u 11 golpes. También mueven toda la fila un paso.' },
      { t: 'El detalle de cada golpe', pic: 'canales-detalle', p: 'Abre la flecha de una fila para ver su carril. Cada pestaña dibuja una cosa por paso:', table: { head: ['Carril', 'Qué cambia'], rows: [
        ['Fuerza', 'Lo fuerte que suena.'], ['Azar', 'La probabilidad de que suene cada vuelta.'], ['Tiempo', 'Un poco antes o un poco después.'], ['Tono', 'Más agudo o más grave.'], ['Pan', 'Más a la izquierda o a la derecha.'],
      ] }, steps: ['Arrastra dentro del carril para dibujar.', 'Clic derecho en un paso para devolverlo a lo normal.'] },
      { t: 'Redobles', steps: ['Haz clic derecho en un cuadro encendido.', 'En «Repeticiones en este paso» elige de 2 a 6 golpes.'], tip: 'Tres golpes en un solo charles, cada dos compases, es medio secreto del trap.', oops: 'Poner todos los golpes con la misma fuerza. Suena a máquina. Baja los charles pares o usa «Variar la fuerza» en el menú de la fila.' },
      { t: 'Instrumentos en Canales', p: 'Las pistas con notas no enseñan cuadros, sino una miniatura de su melodía. Púlsala para abrirla en el [[piano-roll|piano roll]].' },
    ],
  },
  {
    id: 'piano-roll', part: 'escribir', title: 'Piano roll: dibujar notas', icon: 'keys', words: 'pianoroll editor de notas midi key editor melodia ghost notes notas fantasma',
    what: 'Un papel donde el tiempo va a la derecha y la altura hacia arriba. Cada barra es una nota.',
    when: 'Para melodías, bajos y acordes, y para corregir lo que grabaste tocando.',
    sections: [
      { t: 'Lo básico', pic: 'piano-roll', table: { head: ['Quiero…', 'Hago…'], rows: [
        ['Poner una nota', 'Clic en un hueco.'], ['Alargarla', 'Arrastro su borde derecho.'], ['Moverla', 'La arrastro, o uso las flechas.'], ['Borrarla', 'Clic derecho. Arrastrando se borran varias.'], ['Copiarla', 'La arrastro con `Alt`.'],
        ['Elegir varias', 'Arrastro con `Mayús` o `Ctrl`.'], ['Subir una octava', '`Mayús + ↑`.'], ['Cambiar la duración', '`Mayús + →` y `Mayús + ←`.'],
      ] }, go: 'roll' },
      { t: 'Las ayudas de la barra', list: [
        '**Rejilla**: la nota más corta que puedes pintar. Hay tresillos y también «Libre».',
        '**Al pintar**: con un clic salen una quinta, una tríada, una séptima o un acorde con novena.',
        '**Ver › Solo notas de la escala**: no deja escribir notas fuera de tu tonalidad. Apágalo para notas de paso.',
        '**Ver › Las notas de las otras pistas**: las notas de las demás salen en gris por detrás, para que el bajo y la melodía se entiendan.',
      ], tip: 'Escribe primero el ritmo de la melodía en una sola altura. Cuando te guste cómo camina, mueve las notas arriba y abajo.' },
      { t: 'Fuerza y expresión', p: 'La franja de abajo dibuja una cosa por nota: «Fuerza», «Entrada», «Caída», «Vibrato», «Brillo» o «Lugar». Arrastra por encima para dar forma a toda la frase. Más en [[caracter|carácter por nota]].' },
      { t: 'Recuperar lo que tocaste', steps: [
        'Toca con las teclas `A` a `P` o con tu teclado MIDI, sin grabar.',
        'Si salió algo bueno, pulsa «Lo que acabo de tocar» o `Mayús + R`.',
        'La última frase aparece escrita en un patrón, ajustada a la rejilla.',
      ], tip: 'La app recuerda el último minuto. Improvisa sin presión y pesca después.', oops: 'Buscar la nota S para poner una pista en solo. En esta app la tecla `S` toca una nota; el solo es `Mayús + M`.', go: 'recuperar' },
    ],
  },
  {
    id: 'caracter', part: 'escribir', title: 'Carácter por nota', icon: 'curve', words: 'expresion slide glide portamento bend vibrato per note expression articulacion',
    what: 'Cada nota puede entrar resbalando, caer al final, temblar, brillar más, moverse a un lado o tocarse de otra forma.',
    when: 'Cuando una melodía está bien escrita pero suena plana. Dos o tres notas con carácter bastan.',
    sections: [
      { t: 'Dar carácter a una nota', pic: 'caracter', steps: [
        'En el [[piano-roll|piano roll]] abre «Ver» y enciende «Carácter por nota».',
        'Elige una nota, o varias con `Mayús` y arrastrar.',
        'Mueve los mandos que aparecen encima y pulsa «Oír».',
        'Con «Quitar todo» vuelve a ser una nota normal.',
      ], table: { head: ['Mando', 'Qué hace'], rows: [
        ['Entrada', 'La nota llega resbalando desde más abajo o más arriba.'], ['Caída', 'Se desliza al soltarla.'], ['Vibrato', 'Tiembla de afinación, como una voz.'], ['Brillo', 'Más abierta o más apagada que el resto.'], ['Lugar', 'Más a la izquierda o a la derecha.'],
        ['Forma de tocar', 'Pizzicato, sordina o staccato solo en esa nota. Sale con instrumentos grabados que tienen varias.'],
      ] }, go: 'caracter' },
      { t: 'Dónde ponerlo', tip: 'Vibrato en las notas largas del final de cada frase. Entrada en la nota más importante. Todo lo demás, limpio.', oops: 'Poner vibrato en todas las notas. Deja de significar algo y la melodía se marea.' },
    ],
  },
  {
    id: 'retocar', part: 'escribir', title: 'Retocar: ajustar, arpegiar, rasguear', icon: 'magnet', words: 'quantize cuantizar humanize humanizar strum arpeggiate chop tools riff',
    what: 'Herramientas que cambian muchas notas de una vez. Trabajan sobre las elegidas, o sobre todas si no hay ninguna.',
    when: 'Para ordenar lo que grabaste tocando, para dar vida a lo que escribiste con el ratón o para sacar ideas de unos acordes.',
    sections: [
      { t: 'Cómo se usan', pic: 'retocar', steps: [
        'En el piano roll, pulsa «Retocar» y elige una herramienta.',
        'Mueve sus mandos. Las notas nuevas se ven como borrador y puedes oírlas con «Escuchar».',
        'Pulsa «Aplicar» para quedártelas o «Cancelar» para dejarlo como estaba.',
      ], go: 'retocar' },
      { t: 'Qué hace cada una', table: { head: ['Herramienta', 'Para qué'], rows: [
        ['Ajustar a la rejilla', 'Lleva cada nota a su sitio. Con «Cuánto se ajustan» al 60 % conserva tu toque.'],
        ['Arpegiar', 'Convierte un acorde en notas seguidas: subiendo, bajando o al azar.'],
        ['Trocear', 'Parte notas largas en repeticiones con acento.'],
        ['Rasguear', 'Separa las notas de un acorde como una mano sobre la guitarra.'],
        ['Variar la fuerza', 'Reparte fuerzas distintas entre dos límites.'],
        ['Ajustar a la escala', 'Mueve las notas de fuera a la más cercana de tu tonalidad.'],
        ['Ligar hasta la siguiente', 'Alarga cada nota hasta tocar la que viene.'],
        ['Invertir en el tiempo', 'La frase, del final al principio.'],
      ] } },
      { t: 'Humanizar de verdad', p: 'Dentro de «Ajustar a la rejilla» están «Soltura de tiempo» y «Soltura de fuerza». Con 8 ms y un 10 % una parte escrita con ratón empieza a respirar.', tip: 'Primero ajusta y luego suelta. Al revés estarías soltando errores.', oops: 'Ajustar al 100 % algo que tocaste con ganas. Queda correcto y muerto. Prueba con 50–70 %.' },
    ],
  },
  {
    id: 'letra', part: 'escribir', title: 'Letra, sílabas y rimas', icon: 'lyrics', words: 'lyrics versos rima verse rhyme teleprompter escribir hebreo ingles',
    what: 'Un cuaderno con una página por sección. Cuenta las sílabas, marca las rimas y te sugiere otras mientras escribes.',
    when: 'Al escribir y también al cantar: la letra sale en grande mientras suena la canción.',
    sections: [
      { t: 'Escribir', pic: 'letra', steps: [
        'Abre «Letra» con `5` y pulsa «Añadir página». Elige una sección de tu canción.',
        'Escribe un verso por línea. A la izquierda sale el número de sílabas y una letra de color si rima.',
        'Pon el cursor tras una palabra para ver rimas. Pulsa una para añadirla.',
        'Arriba a la derecha cambias el idioma: español, inglés o hebreo, que se escribe de derecha a izquierda.',
      ], tip: 'Si dos versos que van con la misma melodía tienen más de dos sílabas de diferencia, uno costará cantarlo. Recorta el largo.', go: 'letra' },
      { t: 'Leer mientras cantas', p: 'Pulsa «Leer mientras suena». La página sigue la canción y cambia sola al llegar a cada sección. En «Grabar» también aparece.', oops: 'Llamar a la página de otra forma que a la sección. La letra se une al arreglo por el nombre: «Coro» con «Coro».' },
      { t: 'Que la app la cante', p: 'Si tu canción tiene una pista **Voz guía**, pulsa «Repartir en la voz guía» y pondrá una sílaba en cada nota. Mira [[garganta|Garganta]].' },
    ],
  },
  {
    id: 'pulso', part: 'escribir', title: 'Pulso: que cada pista respire', icon: 'metronome', words: 'groove pool swing pocket track delay shuffle humanize feel atraso adelanto laid back',
    what: 'Cada pista puede llevar su propio balanceo y caer un pelín antes o después que las demás. Son milésimas, y es lo que separa una máquina de una banda.',
    when: 'Cuando el ritmo es correcto pero no te mueve.',
    sections: [
      { t: 'Darle pulso', pic: 'pulso', steps: [
        'Pulsa `Mayús + P`. Cada punto es un golpe de esa pista sobre la rejilla.',
        'Prueba una de las sensaciones de arriba y escúchala en bucle.',
        'Para afinar una sola, mueve su «Swing» y su «Atraso».',
        'La flecha de cada fila la devuelve a la canción.',
      ], tip: 'Atrasa la caja 8 o 10 ms y deja el bombo quieto. El ritmo se recuesta y no sabes por qué te gusta más.', oops: 'Mover todas las pistas lo mismo. Si todas van tarde, ninguna va tarde.', go: 'pulso' },
      { t: 'Qué sensación elegir', table: { head: ['Sensación', 'Para qué'], rows: [['Charles que respira', 'Casi todo: el charles se mece y el bombo sigue recto.'], ['Caja perezosa', 'Rock y baladas: la caja se apoya.'], ['Todo hacia atrás', 'Lo-fi, neo soul, rap lento.'], ['Empuje', 'Punk, metal, house: tira hacia delante.']] } },
    ],
  },
  {
    id: 'automatizacion', part: 'escribir', title: 'Automatización: mandos que se mueven solos', icon: 'curve', words: 'automation clip envelope curva lfo filtro subida volumen read write',
    what: 'Una línea que mueve un mando mientras suena la música: el volumen que sube, el filtro que se abre, la reverb que crece.',
    when: 'Para subidas, finales, y para que un sonido largo no sea siempre igual.',
    sections: [
      { t: 'Dos maneras', table: { head: ['', 'Dentro de un patrón', 'A lo largo de la canción'], rows: [
        ['Se dibuja en', 'La pestaña «Automatización»', 'Las curvas bajo cada pista, en el arreglo'], ['Se repite', 'Cada vez que suena el patrón', 'No, solo pasa una vez'], ['Buena para', 'Filtros rítmicos y pulsos', 'Subidas, fundidos y cambios entre partes'],
      ] }, p: 'Donde un patrón lleva su propia línea, manda la del patrón. La curva lo avisa con un letrero.' },
      { t: 'Dibujar en un patrón', pic: 'automatizacion', steps: [
        'Pulsa `6` y elige «Qué se mueve»: el corte del filtro es el más agradecido.',
        'Arrastra sobre el dibujo, o usa una forma hecha: «Subida», «Bajada», «Colina», «Pulso por negra» u «Onda por compás».',
        'La línea discontinua es el valor del mezclador. «Quitar» lo deja como estaba.',
      ], go: 'auto' },
      { t: 'Dibujar en la canción', pic: 'curvas', steps: [
        'En los tres puntos de la pista pulsa «Curvas de automatización» y elige qué mover.',
        'Haz clic en la fila nueva para poner puntos y arrástralos.',
        'Doble clic en un punto para escribir su valor exacto o cambiar la forma del tramo: recta, suave o escalón.',
        'Con el pincel (`B`) dibujas la línea a mano alzada.',
      ], go: 'curvas' },
      { t: 'Retocar una curva entera', steps: [
        'Pulsa los tres puntos de la curva y elige «Retocar entera».',
        '«Subir o bajar» la mueve sin cambiar su forma. «Recorrido» la aplana o la exagera. «Adelantar o atrasar» la mueve en el tiempo.',
        'Elige si vale para toda la canción o solo para el bucle.',
      ], tip: 'Es la forma rápida de decir «todo ese volumen, 2 dB más abajo» sin volver a dibujarlo.' },
      { t: 'Grabar tus movimientos', steps: [
        'Pulsa «Grabar mandos» o `Mayús + C`.',
        'Reproduce y mueve faders y mandos en pantalla o en tu teclado.',
        'Al parar, tus gestos quedan escritos como curvas.',
      ], tip: 'Un filtro que se abre durante ocho compases hace más por una subida que diez efectos.', oops: 'Mover el fader de una pista con curva de volumen y ver que vuelve a su sitio. La curva manda: cambia la curva.', go: 'mandos' },
    ],
  },
  {
    id: 'movimiento', part: 'escribir', title: 'Movimiento: que algo respire a ritmo', icon: 'route', words: 'modulator modulation lfo modulador moduladores envelope follower step sequencer trance gate tremolo autopan random wobble vaiven',
    what: 'Hasta cuatro motores por pista que mueven sus mandos sin que dibujes nada: una onda, dieciséis pasos, un azar controlado u otra pista que manda.',
    when: 'Si un sonido largo se queda quieto, o quieres un corte a ritmo.',
    sections: [
      { t: 'Poner el primero', pic: 'movimiento', steps: [
        'Elige la pista y pulsa `Mayús + V`, o «Movimiento» en su ficha.',
        'Pulsa una de las ideas: «Respirar», «Pasear», «Puerta»…',
        'Dale a «Oírlo». El punto del dibujo te dice por dónde va.',
        'Mueve la cantidad de cada mando en «Mueve». Hacia la izquierda, al revés.',
      ], go: 'movimiento' },
      { t: 'Los cuatro motores', table: { head: ['Motor', 'Qué hace', 'Para'], rows: [
        ['Onda', 'Va y viene con la forma que elijas.', 'Filtros que se abren, paneo que pasea.'], ['Pasos', 'Dieciséis alturas que dibujas.', 'Cortar un colchón a ritmo.'], ['Azar', 'Cambia solo, despacio o a saltos.', 'Que un bucle no canse.'], ['Escucha', 'Sigue los golpes o notas de otra pista.', 'Dejar sitio al bombo o a la voz guía.'],
      ] }, p: 'El azar sale igual cada vez que reproduces y al exportar. Si no te gusta, pulsa el dado.' },
      { t: 'Conectar más', p: 'Un motor mueve hasta cuatro mandos. Elige otro en «Conectar a…». El arco de color de cada mando es el recorrido, y la aguja, dónde está ahora.', tip: 'Dos ondas lentas de distinta duración sobre el brillo y el paneo suenan vivas durante minutos.', oops: 'Mover tres cosas a la vez y mucho. Con un 20 % ya se nota.' },
      { t: 'Con tus curvas', p: 'Se suma a lo que ya haga la [[automatizacion|automatización]]: la curva pone el sitio y el movimiento tiembla alrededor. «Escucha» funciona aunque la otra pista esté callada, pero no con pistas de audio.' },
    ],
  },
];
