// Parts 4 and 5 of the manual: recording, generating, bringing in other projects, mixing and finishing.
export const RECORD = [
  {
    id: 'grabar', part: 'grabar', title: 'Grabar voz, guitarra o lo que quieras', icon: 'mic', words: 'recording microfono audio interface interfaz entrada vocals record arm',
    what: 'Graba un micrófono o una guitarra encima de tu canción. Cada intento se guarda aparte y luego eliges lo mejor.',
    when: 'Cuando la base ya te hace cantar. No esperes a que esté perfecta: la voz decide qué le sobra.',
    sections: [
      { t: 'Prepararlo', pic: 'grabar', steps: [
        'Ponte auriculares.',
        'Pulsa `7` y luego «Activar el micrófono». El navegador pedirá permiso: acepta.',
        'Elige el «Dispositivo». Si usas una interfaz, elige también la entrada en «Canal de la interfaz».',
        'Canta la parte más fuerte y mira la barra. Lo ideal es que se mueva por el centro y nunca llegue arriba del todo.',
      ], tip: 'Ajusta el nivel con la rueda de tu interfaz, no con «Ganancia digital». Lo que se rompe al entrar ya no se arregla.', oops: 'Grabar «alto por si acaso». Deja margen: subir después no cuesta nada.', go: 'grabar' },
      { t: 'Grabar', steps: [
        'Elige «En la pista» dónde va a caer.',
        'Pon «Cuenta antes de empezar» en 1 o 2 compases para tener tiempo de respirar.',
        'Pulsa «Grabar desde el compás», o «Solo» y el nombre de una sección para que pare al terminarla.',
        'Para acabar, `Espacio`. La toma aparece en el arreglo.',
      ] },
      { t: 'Si se te olvidó pulsar grabar', p: 'Con el micrófono abierto y «Guardar siempre el último minuto» marcado, pulsa «Rescatar lo que acabo de cantar». Solo vive en la memoria y se borra al cerrar el micrófono.' },
      { t: 'Oírte con efectos', p: '«Oírme con los efectos» te devuelve tu voz con reverb y compresión mientras cantas. Úsalo solo con auriculares: por los altavoces se crea un pitido que crece.', table: { head: ['Cadena de voz', 'Para'], rows: [
        ['Voz al frente', 'Pop y casi todo.'], ['Íntima y seca', 'Versos susurrados.'], ['Rap directo', 'Voz dura y cercana.'], ['Grito', 'Metal y hardcore.'], ['Lejana y flotante', 'Coros y ambientes.'], ['Teléfono', 'Una frase con efecto.'], ['Sin efectos', 'Empezar de cero.'],
      ] } },
    ],
  },
  {
    id: 'tomas', part: 'grabar', title: 'Grabar en vueltas y combinar tomas', icon: 'loop', words: 'takes comp comping lanes tomas vueltas loop recording punch',
    what: 'Repite un trozo mientras cantas y guarda cada vuelta. Después montas la toma perfecta con lo mejor de cada una.',
    when: 'Siempre que grabes algo importante. Nadie canta un verso entero redondo a la primera.',
    sections: [
      { t: 'Grabar en vueltas', steps: [
        'Marca los compases arrastrando en la regla.',
        'En «Grabar» pulsa «En vueltas».',
        'Canta tres o cuatro pasadas. Cada una queda como una toma.',
        'Pulsa «Terminar y guardar».',
      ], go: 'vueltas' },
      { t: 'Montar la mejor', pic: 'tomas', steps: [
        'Elige el clip grabado. En «Grabar» salen sus tomas, una debajo de otra.',
        'Pulsa sobre una toma para oírla.',
        'Arrastra sobre el trozo bueno: ese tramo pasa a sonar.',
        'Repite con las demás. Las uniones se funden solas.',
        '«Entera» devuelve una toma completa.',
      ], tip: 'Elige por emoción, no por afinación. Una frase viva y un pelo desafinada gana a una correcta y fría.', oops: 'Cortar en mitad de una palabra. Une en los silencios o en las respiraciones.' },
    ],
  },
  {
    id: 'latencia', part: 'grabar', title: 'Latencia y auriculares', icon: 'clock', words: 'latency retraso delay asio buffer tarde adelantar compensar monitor',
    what: 'La latencia es el tiempo que tarda tu voz en entrar, pasar por el ordenador y quedar grabada. La app lo mide y lo descuenta.',
    when: 'Si al escuchar la toma suena un poco tarde o un poco pronto aunque cantaste bien.',
    sections: [
      { t: 'Corregirla', steps: [
        'Graba palmadas sobre el metrónomo.',
        'Acerca el zoom y mira si caen en las líneas.',
        'En «Grabar» mueve «Compensar retraso»: más si suena tarde, menos si suena pronto.',
        'Para arreglar una toma ya grabada, usa «Adelantar o atrasar» en la ficha del clip.',
      ], tip: 'Los auriculares Bluetooth añaden mucho retraso. Para grabar, siempre con cable.', oops: 'Apagar el metrónomo para «sentirlo mejor» y descubrir después que no encaja con nada.', go: 'grabar' },
      { t: 'Oírte sin retraso', p: 'Si tu interfaz tiene escucha directa, enciéndela y deja apagado «Oírme con los efectos». Te oirás antes de que el sonido pase por el ordenador.' },
    ],
  },
  {
    id: 'clip-audio', part: 'grabar', title: 'Ajustar una grabación', icon: 'wave', words: 'audio clip time stretch pitch transponer fade recorte warp elastic fundido tempo tono',
    what: 'Cada clip de audio tiene su ficha: volumen, recorte, fundidos, tempo y tono. Nada de esto cambia el archivo grabado.',
    when: 'Para quitar una respiración, encajar un bucle de otro tempo o subir un coro un par de semitonos.',
    sections: [
      { t: 'La ficha del clip', pic: 'clip-audio', table: { head: ['Mando', 'Para qué'], rows: [
        ['Ganancia', 'Igualar una toma baja con las demás.'], ['Adelantar o atrasar', 'Mover milésimas de segundo.'], ['Recorte al inicio', 'Quitar el silencio del principio.'], ['Fundido de entrada y de salida', 'Evitar clics.'], ['Al revés', 'Efecto de aspiración antes de una frase.'],
        ['Afinar y encajar', 'Corregir la voz nota a nota. Mira [[afinar|Afinar y encajar la voz]].'], ['Seguir el tempo de la canción', 'Estira el audio sin cambiar su nota.'], ['Tono (misma velocidad)', 'Sube o baja la nota sin cambiar la duración.'], ['Afinación (cambia la velocidad)', 'Como un disco más rápido o más lento.'],
      ] }, go: 'ficha' },
      { t: 'Encajar un bucle de otro tempo', steps: [
        'Elige el clip y busca «Tempo y tono» en la ficha.',
        'Pulsa «Detectar». Si sale el doble o la mitad, corrige con «÷2» o «×2».',
        'Marca «Seguir el tempo de la canción».',
      ], tip: 'Entre 80 y 120 % del tempo original casi no se nota. Más allá, busca otro bucle o úsalo como efecto.', oops: 'Subir una voz cinco semitonos y esperar que siga siendo tú. Hasta dos semitonos suele pasar.' },
    ],
  },
  {
    id: 'afinar', part: 'grabar', title: 'Afinar y encajar la voz', icon: 'mic', words: 'autotune pitch correction vocal tuning melodia notas desafinado warp quantize cuantizar audio armonia coros segunda voz harmony',
    what: 'Tu voz dibujada nota a nota: cada una se puede llevar a su tecla, y cada sílaba, a su sitio en el compás. La grabación original no cambia.',
    when: 'Cuando la toma tiene la emoción que querías, pero un par de notas se van. Antes de repetirla veinte veces, prueba aquí.',
    sections: [
      { t: 'Arreglar un par de notas', pic: 'afinar', steps: [
        'Haz clic derecho sobre la grabación y elige «Afinar y encajar la voz».',
        'Mira las notas naranjas: caen entre dos teclas o fuera de la tonalidad. La línea blanca es lo que cantaste.',
        'Arrastra una arriba o abajo. Con `Mayús` pulsado se mueve libre, sin saltar de tecla en tecla.',
        'Pulsa «Oír» y cambia entre «Antes» y «Ahora».',
      ], tip: 'Arregla solo lo que te moleste al oírlo, no lo que veas torcido. Un poco de temblor es lo que hace que suene a ti.', go: 'afinar' },
      { t: 'Toda la voz de una vez', steps: [
        'Comprueba arriba que la tonalidad es la de tu canción.',
        'Pon «Cuánto afina» cerca del 70 %.',
        'Pulsa «Afinar todo» y repasa las que hayan ido a la tecla equivocada.',
      ], tip: '«Cuánto afina» y «Quitar temblor» al 100 % dan el efecto robot del pop y del trap.', oops: 'Afinar todo con la tonalidad mal puesta: cada nota va a la tecla que no es. Cámbiala primero en [[tempo-tono|Tempo y tonalidad]].' },
      { t: 'Encajar las sílabas en el compás', steps: [
        'En la banda de arriba, cada triángulo es el comienzo de un sonido.',
        'Arrastra uno: se convierte en un rombo y se pega a las líneas del compás.',
        'Doble clic pone o quita una marca. Lo que hay entre dos marcas se estira o se encoge.',
        'Para hacerlo todo, elige la rejilla y pulsa «Encajar todo». Con «Cuánto encaja» a la mitad queda más natural.',
      ], p: 'Sirve también para una guitarra o una batería grabada: ahí no busques notas, usa solo la banda.' },
      { t: 'Una segunda voz sin volver a cantar', pic: 'segunda-voz', steps: [
        'Afina antes la voz principal.',
        'Pulsa «Tercera arriba», «Tercera abajo», «Quinta arriba» u «Octava abajo».',
        'Aparece una pista nueva, más suave y a un lado. Ajusta su volumen en el mezclador.',
      ], tip: 'Ponla solo en el estribillo. Si está siempre, deja de ser especial.', oops: 'Esperar milagros con mucho eco o con música de fondo en la grabación. La app necesita oír una sola voz, seca.' },
      { t: 'Con el teclado', table: { head: ['Tecla', 'Qué hace'], rows: [['Izquierda y derecha', 'Pasar de nota en nota'], ['Arriba y abajo', 'Moverla medio tono'], ['Mayús + arriba o abajo', 'Moverla 10 cents'], ['Supr', 'Dejarla como se cantó'], ['Espacio', 'Oír'], ['+ y −', 'Acercar y alejar']] } },
    ],
  },
  {
    id: 'teclado-midi', part: 'grabar', title: 'Teclado o instrumento MIDI', icon: 'keyboard', words: 'midi controller controlador keylab mkii pads faders learn asignar arturia mapping',
    what: 'Toca con un teclado de verdad y mueve la mezcla con sus mandos. Sirve cualquier marca: la app lee su nombre al conectarlo y recuerda sus mandos.',
    when: 'Si tienes un teclado MIDI. Si no, las teclas del ordenador también tocan.',
    sections: [
      { t: 'Conectarlo', pic: 'teclado', steps: [
        'Conecta el teclado por USB y abre la app en Chrome o Edge.',
        'Pulsa `8` y luego «Activar el teclado». Acepta el permiso.',
        'Elige una pista de instrumento y toca.',
        'Para escribir lo que tocas, pulsa `R` antes. Si se te olvida, `Mayús + R` después.',
      ], go: 'teclado' },
      { t: 'Repartir los mandos', steps: [
        'Con el teclado conectado, pulsa «Repartir los mandos».',
        'Gira cada mando de izquierda a derecha, y luego haz lo mismo con los faders.',
        'Si tienes menos, pulsa «No tengo más» y pasa a lo siguiente.',
        'Pulsa los botones que quieras para reproducir, parar y grabar.',
      ], tip: 'Cada instrumento recuerda lo suyo: puedes tener dos teclados con repartos distintos.' },
      { t: 'Si es un Arturia KeyLab MkII', table: { head: ['Parte', 'Qué mueve'], rows: [
        ['Nueve ruedas', 'La pista elegida: volumen, brillo, efectos.'], ['Nueve faders', 'Volúmenes de ocho pistas y el máster.'], ['Dieciséis pads', 'Las piezas de la batería.'], ['Botones de transporte', 'Reproducir, parar y grabar.'],
      ] }, p: 'Este ya viene repartido. Se probó con uno simulado. Si un mando de tu unidad no responde, asígnalo a mano en un momento.' },
      { t: 'Asignar otro mando', steps: [
        'En «Quiero mover» elige el control de la app.',
        'Pulsa «Asignar» y mueve la rueda o el fader que quieras.',
        '«Volver a los de fábrica» deshace todas tus asignaciones.',
      ], tip: 'Con «Grabar mandos» encendido, tus movimientos en los faders quedan escritos como automatización.' },
      { t: 'Tocar sin teclado MIDI', p: 'Las teclas de la fila central del ordenador son las blancas y las de la fila de arriba, las negras. `Z` y `X` cambian de octava.' , oops: 'Tener abierto otro programa de música que ya usa el teclado. En Windows, a veces solo uno puede recibir sus notas: cierra el otro.' },
    ],
  },
  {
    id: 'escenas', part: 'grabar', title: 'Escenas: tocar la canción por partes', icon: 'route', words: 'session view clip launcher lanzador de clips escenas directo live performance launch loops improvisar',
    what: 'Una mesa de luces. Cada columna es una parte de la canción y cada fila una pista: las pulsas en el orden que quieras y todo entra a tiempo.',
    when: 'Cuando tienes buenos trozos y no sabes en qué orden van. También para tocar en directo.',
    sections: [
      { t: 'Empezar', pic: 'escenas', steps: [
        'Pulsa `Mayús + E`, o la pestaña «Escenas» del panel de abajo.',
        'Pulsa «Montar escenas con mi canción». Sale una por cada parte distinta de tu arreglo.',
        'Pulsa el botón redondo de una escena. Empieza a sonar.',
        'Pulsa otra: parpadea hasta que llega su momento y entonces entra.',
      ], go: 'escenas' },
      { t: 'Celdas sueltas', table: { head: ['Pulsas…', 'Y pasa'], rows: [
        ['Una celda apagada', 'Esa pista cambia a esa parte. Las demás siguen.'], ['La que está sonando', 'Se calla.'], ['Una que parpadea', 'Se arrepiente: ya no entra.'], ['Un hueco vacío', 'La pista calla. Con todo parado, eliges qué suena ahí.'],
      ] }, p: 'Con el botón derecho eliges otro patrón o «Seguir con lo que suene», para que un cambio de escena no toque esa pista.' },
      { t: 'Cuándo entra', p: '«Entra» decide la espera: «Ya», «Al tiempo», «Al compás», cada dos o cada cuatro compases. «Al compás» es la que mejor suena casi siempre.' },
      { t: 'Que avance sola', steps: [
        'Pulsa el engranaje de una escena.',
        'En «Dura» pon sus compases.',
        'En «Y después» elige: pasar a la siguiente, saltar a otra al azar, volver a la primera o callar todo.',
      ], p: '«Avance solo» lo hace con todas de una vez. Si pulsas tú, mandas tú.' },
      { t: 'Convertirlo en el arreglo', steps: [
        'Toca. Todo se va apuntando, no hay que grabar nada.',
        'Pulsa «Parar». Aparece tu interpretación dibujada.',
        '«Oírla» para escucharla entera.',
        '«Añadir al final del arreglo» la pone detrás de lo que ya tienes. «Que sea el arreglo» la pone en su lugar y guarda antes una versión.',
      ], tip: 'Haz tres pasadas sin pensar y quédate con la mejor. El orden que sale tocando suele ser mejor que el que sale dibujando.', oops: 'Lanzar todo a la vez desde el principio. Empieza con una sola celda y ve sumando.' },
      { t: 'Teclas', p: 'Dentro de la mesa: las flechas te mueven, `Intro` lanza y del `1` al `9` lanzas una escena entera.' },
      { t: 'Tus VST en la mesa', p: 'También suenan. La app prepara sus celdas en cuanto abres las escenas; un engranaje junto al nombre de la pista te avisa mientras tanto. Si lanzas una que aún no está, entra al empezar su siguiente vuelta. Si el plugin falta en este PC, la pista calla y te dice cuál es.' },
    ],
  },
];

export const CREATE = [
  {
    id: 'generar', part: 'crear', title: 'Generar: que la app proponga', icon: 'spark', words: 'generate ia inteligencia ideas automatico algoritmo beat maker composer',
    what: 'Escribe por ti baterías, bajos, acordes y melodías de más de cien estilos, en tu tono y a tu tempo. Salen notas normales que puedes cambiar.',
    when: 'Ante la página en blanco, o cuando una sección necesita otra idea.',
    sections: [
      { t: 'Partes que puedes editar', pic: 'generar', steps: [
        'Abre el patrón donde quieras escribir y pulsa `9`.',
        'Elige el «Estilo» y el «Momento»: verso, coro, puente o intro.',
        'Marca solo lo que quieras cambiar: **Batería**, **Bajo**, **Acordes** o **Melodía**.',
        'Pulsa «Escuchar antes». Si te gusta, «Usar la que sonó». Si no, «Escuchar otra».',
      ], tip: 'Mezcla estilos: batería de reggaetón y acordes de synthwave. De los cruces salen las canciones con personalidad.', oops: 'Dejar marcadas las cuatro partes cuando solo querías otra batería. Las marcadas se sustituyen. `Ctrl + Z` lo devuelve.', go: 'generar' },
      { t: 'Canciones desde una frase', pic: 'ideas', p: 'En el menú **Archivo**, «Ideas para una canción», escribe algo como «balada triste de piano que crece hasta un coro enorme» y pulsa «Crear la canción». «Otra variación» da otra con la misma frase.', go: 'ideas' },
    ],
  },
  {
    id: 'orquesta', part: 'crear', title: 'Orquesta y banda grabada', icon: 'strings', words: 'orchestra strings orchestration banda real musicos cuerdas metales arreglo',
    what: 'La orquesta lee tus acordes y escribe cuerdas, vientos, arpa y timbales alrededor. La banda cambia tus sintes por músicos grabados.',
    when: 'Cuando el coro pide altura, o cuando una maqueta de sintes debería sonar a grupo.',
    sections: [
      { t: 'Poner una orquesta', steps: [
        'En «Generar» busca «Orquesta alrededor de tu canción».',
        'Elige el carácter: Amplia y emotiva, Épica, Pop con cuerdas o Misterio.',
        'Pulsa «Escuchar antes» y luego «Orquestar».',
        'Marca «En toda la canción» para que se llene más en los coros y menos en los versos.',
      ], tip: 'Después baja las cuerdas hasta que casi no las oigas. En el coro, súbelas un poco. Eso es orquestar pop.', oops: 'Orquestar una canción sin acordes. Primero los acordes; la orquesta los necesita para saber qué tocar.', go: 'orquesta' },
      { t: 'Tocada de verdad', steps: ['Elige una «Batería» en la tarjeta «Tocada de verdad».', 'Pulsa «Toda la canción» o «Solo la batería».', 'Tus notas y tu mezcla se quedan. Solo cambia quién las toca.'], go: 'banda' },
    ],
  },
  {
    id: 'ia-local', part: 'crear', title: 'Letra y audio con generadores de tu equipo', icon: 'robot', words: 'ia ai ollama local stems separar letra generada boceto modelo',
    what: 'Si tienes generadores instalados en tu PC, la app los usa para escribir borradores de letra y bocetos de audio. Nada sale de tu equipo.',
    when: 'Para desatascarte. Son borradores: lo que cuenta es lo que cambies después.',
    sections: [
      { t: 'Letra', steps: ['Necesitas Ollama con un modelo instalado. Si no responde, el botón «Escribir» queda apagado.', 'Elige sección, idioma, número de versos y su longitud.', 'En «De qué va» escribe una imagen concreta, mejor que un tema.', 'Pulsa «Escribir». Si te sirve, se añade debajo de lo que ya tenías: no borra nada.'], go: 'ia' },
      { t: 'Audio', p: 'Con un generador de música local en marcha, «Componer» crea un boceto a tu tempo, «Poner en la canción» lo coloca y «Separar en pistas» lo parte en voz, batería, bajo y resto.', tip: 'Usa el boceto como mapa: escucha qué hace el bajo y escribe el tuyo.', oops: 'Cantar en hebreo y quedarse con la primera toma: unas salen mucho más claras que otras. Y publicar un audio generado sin mirar la licencia del modelo. Compruébala antes.' },
    ],
  },
  {
    id: 'motor-nova', part: 'crear', title: 'Motor Nova: letra, canción cantada y pistas', icon: 'spark', words: 'motor nova ia ai cancion completa letra cantada tomas stems pistas cola turno grafica instalar',
    what: 'De una idea a una canción cantada, en tu PC: escribe la letra contigo, la canta en varias tomas y las pasa a pistas del arreglo. Está en «Generar», botón «Abrir el motor».',
    when: 'Cuando tienes algo que contar y quieres oír hacia dónde puede ir. La última palabra siempre es tuya.',
    sections: [
      { t: 'Letra', steps: ['Cuenta de qué va con cosas concretas: qué pasa, dónde y qué se ve. «Volver a casa» da frases hechas; «la panadería es un banco y hay que sacar número» da una canción.', 'Elige idioma y secciones, y pulsa «Escribir la letra».', 'Cada verso dice si es de la máquina o tuyo. Escribe encima para cambiarlo.', 'En hebreo, debajo de cada verso pone en español lo que dice.', 'El dado de cada verso pide otras maneras de decirlo. También hay rimas comprobadas por su sonido.', '«Usar en mi canción» lo añade a tu cuaderno sin borrar nada.'], tip: 'La nota mide sílabas, rimas, acentos y frases gastadas. No sabe si emociona.', oops: 'Dar por buena una letra en hebreo sin leerla. Está en pruebas: la app señala las palabras que no existen, pero una frase con palabras reales también puede no decir nada.' },
      { t: 'Canción y tomas', steps: ['En «Canción» verás tus secciones, tu tempo y tu tono. Marca «Cantar mi letra».', 'Pide dos o tres tomas y espera. Una canción de dos minutos y medio tarda varios minutos.', 'En «Tomas» suenan todas al mismo volumen y, al cambiar, sigues en el mismo segundo.', 'Mira «Letra» en las medidas: dice cuántas palabras se entienden al escucharla. Debajo salen los versos poco claros y «Cantar otra vez ese tramo» lo deja preparado.', 'Puedes variar una toma, alargarla o rehacer solo un tramo.'], tip: 'Los acordes exactos no se piden por escrito. Si quieres los tuyos, usa «Con mi canción como guía».', oops: 'Publicar un audio generado sin mirar la licencia del modelo. Compruébala antes.' },
      { t: 'A pistas', steps: ['En una toma, pulsa «Separar en pistas».', '«Pasar todo al arreglo» pone batería, bajo, voz y el resto, cada una con su nombre y color.', 'Lo que se pudo leer como notas llega también en pistas en silencio, para que lo toquen tus instrumentos.'] },
      { t: 'Si algo no arranca', table: { head: ['Pasa', 'Qué hace la app'], rows: [['Falta el motor', 'La app muestra la orden que lo instala. Antes de descargar dice nombre, licencia y tamaño, y espera tu sí. Sin motor siguen el cuaderno de letras y el compositor de notas.'], ['La gráfica la usa otro programa', 'Tu pedido espera en «Turno» y empieza solo. Puedes cerrar la página. Si el otro programa llega con tu trabajo a medias, la app te avisa de que irá más lento.'], ['Falta memoria', 'También espera. Cierra otro programa pesado o pestañas del navegador.']] } },
    ],
  },
  {
    id: 'tarareo', part: 'crear', title: 'Pasar un tarareo a notas', icon: 'whistle', words: 'hum humming audio to midi voz a midi silbido cantar melodia newtone',
    what: 'Graba una melodía con la boca y conviértela en notas que toca cualquier instrumento.',
    when: 'Cuando la idea está en tu cabeza y los dedos no llegan.',
    sections: [
      { t: 'Hacerlo', pic: 'tarareo', steps: [
        'Graba la melodía cantando «la» o «du», con las notas bien separadas.',
        'Haz clic derecho sobre el clip y pulsa «Pasar a notas». También está en el menú **Editar**.',
        'Elige qué instrumento lo toca y cuánto se ajusta a la rejilla: desde «Como lo canté» hasta corcheas.',
        'Deja marcado que lleve cada nota a tu escala si no quieres notas raras.',
        'Escucha y pulsa «Crear pista».',
      ], tip: 'Silba en lugar de cantar si tu voz es grave o tiembla. El silbido es una nota limpia y se lee mejor.', oops: 'Cantar con la base sonando por los altavoces. La app oye las dos cosas y duda. Con auriculares sale a la primera.', go: 'tarareo' },
    ],
  },
  {
    id: 'cantar-notas', part: 'crear', title: 'Cantar dentro del piano roll', icon: 'mic', words: 'sing humming voz a midi en directo cantar encima base grabar melodia microfono silbar',
    what: 'Cantas encima de tu base y las notas quedan escritas en la pista elegida, en su compás.',
    when: 'Cuando ya tienes acordes o batería y la melodía te sale cantando.',
    sections: [
      { t: 'Hacerlo', pic: 'cantar-notas', steps: [
        'Elige una pista con notas y abre el [[piano-roll|piano roll]]. Pulsa «Cantar».',
        'Elige si quieres oír tu base o solo el clic. Ponte auriculares.',
        'Pulsa «Empezar» y espera la cuenta. La línea rosa es tu voz mientras cantas.',
        'Pulsa «Parar». Las notas aparecen solas, y puedes cambiar el ritmo, la octava o la escala sin volver a cantar.',
      ], tip: 'Una red neuronal pequeña escucha tu voz dentro del navegador. Entiende «la», «mmm», palabras y silbidos, y nada sale de tu equipo.', oops: 'Cantar con la base por los altavoces: el micrófono la oye también. Con auriculares, cada nota es tuya.', go: 'cantarNotas' },
    ],
  },
  {
    id: 'tarareo-cancion', part: 'crear', title: 'De un tarareo a una canción', icon: 'spark', words: 'hum to song beatbox cantar crear canción harmonize ritmo con la boca tararear musica',
    what: 'Tarareas y la app encuentra el tempo, la tonalidad y las notas. Luego propone acordes y arma la canción con músicos grabados.',
    when: 'Cuando se te ocurre algo caminando y quieres oírlo vestido antes de que se te olvide.',
    sections: [
      { t: '1 · Tu voz', pic: 'tararear', steps: [
        'Abre el menú **Generar** y «Tararear y crear música».',
        'Elige «Una melodía» o «Un ritmo» con la boca: «pum» para el bombo, «ka» para la caja, «ts» para el charles. Puedes hacer los dos.',
        'Pulsa el botón redondo, tararea y púlsalo otra vez al terminar.',
        'También vale «Elegir un archivo» con una voz sola, de hasta noventa segundos, o una toma de la canción.',
      ], p: 'Mientras cantas ves la nota que oye. «Con cuenta» marca el tempo y las notas caen en su sitio casi siempre; ponte auriculares. Con «Libre» la app lo busca sola y a veces oye el doble o la mitad.', go: 'humSong' },
      { t: 'Que aprenda tu boca', steps: [
        'Elige «Un ritmo» y pulsa «Enséñame tus sonidos».',
        'Haz tu bombo unas cuantas veces, y luego tu caja, tu charles y los que uses.',
        'Desde ese momento distingue tus golpes por cómo suenan en ti. Se queda guardado en este navegador.',
        'Si alguno sale cambiado, arrástralo a otra fila. Los que suenan igual cambian con él.',
      ], tip: 'Deja un poco de aire entre golpe y golpe.' },
      { t: '2 · Tu melodía', pic: 'tararear-notas', steps: [
        'Mira el tempo. Si va al doble o a la mitad, pulsa **½** o **×2**, o marca el ritmo con «Marcar».',
        'Revisa el tono. Todo lo demás cuelga de ahí.',
        'La luz naranja es tu voz. Si una nota no la sigue, tócala y usa «Subir» o «Bajar», o arrástrala.',
        'Compara con «Mi voz», «Las notas» y «Las dos juntas».',
      ] },
      { t: '3 · Quién la toca', steps: [
        'Elige una familia y un instrumento. La app dice en qué notas suena mejor.',
        'Decide cuánto sigue a tu voz: el tiempo, la fuerza, el vibrato y los deslizamientos.',
        'Si queda muy grave o muy agudo, pulsa «Mejor registro».',
        'Elige cómo tocarlo: nota a nota o en acordes. «Guardar la mía» recuerda tus ajustes con el nombre que quieras.',
      ] },
      { t: '4 · La banda', pic: 'tararear-banda', steps: [
        'Elige uno de los doce estilos.',
        'Escucha las tres armonizaciones: sencilla, emotiva y sorprendente. Pulsa un acorde para cambiarlo.',
        'Enciende o apaga bajo, piano, cuerdas, batería y las demás capas.',
        'Decide si quieres solo la melodía, una canción corta o una completa.',
        'Pulsa «Crear canción nueva» o «Añadir a esta canción».',
      ], tip: 'Tararea cuatro u ocho compases con un final claro. Un estribillo corto da mejor canción que un minuto de ideas.', oops: 'Aceptar una tonalidad equivocada. Si los acordes suenan raros, vuelve a «Tu melodía» y corrígela.' },
    ],
  },
];

export const BRING = [
  {
    id: 'fl-cubase', part: 'traer', title: 'Abrir proyectos de otros programas', icon: 'folder', words: 'flp cpr als rpp ableton live reaper bitwig studio one dawproject musicxml logic pro tools import fruity loops steinberg abrir proyecto migrar convertir',
    what: 'Lee proyectos de FL Studio, Cubase, Ableton Live y REAPER, archivos DAWproject y partituras. Los convierte en una canción de aquí: notas, arreglo, nombres, colores y el audio que encuentre.',
    when: 'Para seguir una idea antigua o trabajar con alguien que usa otro programa.',
    sections: [
      { t: 'Abrir uno', pic: 'abrir-proyecto', steps: [
        'Menú **Archivo**, «Abrir un proyecto de otro programa», o suelta el archivo en cualquier parte de la ventana. También vale un `.zip` con el proyecto y sus audios.',
        'Mira la tabla: a la izquierda, con qué sonaba cada pista; a la derecha, con qué va a sonar aquí. Cambia lo que quieras.',
        'Si avisa de que el archivo oculta el tempo, escríbelo tú.',
        'Si faltan audios, pulsa «Elegir archivos» o «Buscar en una carpeta».',
        'Lee el informe, que dice qué entra, qué cambia y qué falta, y pulsa «Abrir la canción».',
      ], tip: 'Guarda el informe. Es la lista perfecta de lo que tienes que repasar.', go: 'importar' },
      { t: 'Qué archivo de cada programa', table: { head: ['Programa', 'Archivo'], rows: [
        ['FL Studio', '`.flp`'], ['Cubase', '`.cpr`, o DAWproject'], ['Ableton Live', '`.als`'], ['REAPER', '`.rpp`'], ['Bitwig y Studio One', 'DAWproject: se guarda desde su menú de exportar.'], ['MuseScore, Sibelius, Dorico, Guitar Pro', 'MusicXML: `.musicxml`, `.xml` o `.mxl`'], ['Logic, Pro Tools, GarageBand', 'Sus proyectos solo los abren ellos. Exporta MIDI y las pistas de audio; si sueltas uno aquí, la app te dice cómo.'],
      ] } },
      { t: 'Lo que no pasa', list: [
        'El sonido de los plugins: se sustituyen por el instrumento de aquí más parecido.',
        'Los efectos del mezclador del otro programa.',
        'Cambios de tempo dentro de la canción y compases que no sean de 4/4.',
        'Lo que pase de 48 pistas, 26 patrones o 400 compases.',
        'Proyectos guardados con un FL Studio sin registrar: ocultan el tempo, los colores y el mezclador.',
      ], oops: 'Esperar que suene idéntico. Entran las notas y la estructura, que es lo que cuesta rehacer. Para el sonido exacto, exporta también las pistas de audio del original.' },
    ],
  },
  {
    id: 'midi-archivo', part: 'traer', title: 'Traer un archivo MIDI', icon: 'keys', words: 'mid kar rmi smf import midi partitura karaoke letra',
    what: 'Un archivo `.mid` lleva notas, no sonido. Aquí se convierte en pistas con instrumentos de verdad.',
    when: 'Para estudiar una canción, partir de una progresión o recibir una parte de otro músico.',
    sections: [
      { t: 'Traerlo', pic: 'traer-midi', steps: [
        'Menú **Archivo**, «Traer un archivo MIDI», o suéltalo en la ventana. Los de karaoke traen también su letra.',
        'Elige si va en una «Canción nueva» o si se añade a esta, y desde qué compás.',
        'Marca las pistas que quieras y el instrumento de cada una.',
        'Decide si usas su tempo y si sus marcadores se vuelven secciones.',
      ], tip: 'Los MIDI de internet suelen traer quince pistas. Quédate con tres: melodía, acordes y bajo.', oops: 'Buscar MIDI de una canción conocida y publicar el resultado. Las notas también tienen autor.', go: 'midi' },
    ],
  },
  {
    id: 'traer-pistas', part: 'traer', title: 'Traer pistas de otra canción', icon: 'route', words: 'merge import tracks colaborar compartir amigo juntar canciones session data unir remoto',
    what: 'Coge las pistas que quieras de otra canción tuya, o del archivo que alguien te devuelve, y ponlas en la que tienes abierta.',
    when: 'Para usar aquel bajo de la semana pasada, o para trabajar con otra persona a distancia.',
    sections: [
      { t: 'Hacer una canción entre dos', steps: [
        'En **Archivo** guarda la canción como archivo `.novadaw` y mándasela.',
        'La otra persona lo abre en su Nova DAW, graba encima y te devuelve el suyo.',
        'Tú abres **Archivo**, «Traer pistas de otra canción», y eliges ese archivo.',
        'Las grabaciones ya vienen marcadas. Quita o añade las que quieras.',
        'Pulsa «Oír la canción», cambia a «Con lo nuevo» y, si te gusta, «Traer».',
      ], tip: 'Tus pistas no se tocan. `Ctrl + Z` quita lo que has traído.', go: 'traerPistas' },
      { t: 'Reutilizar algo tuyo', pic: 'traer-pistas', p: 'La misma ventana enseña tus otras canciones guardadas. Vienen las notas, el sonido, los clips, las curvas y el movimiento de cada pista. Si la tonalidad es otra, puede pasarlas a la tuya. Las grabaciones se estiran hasta tu tempo.',
        oops: 'Traer una pista con un VST que este ordenador no tiene: no sonará. Pide que te la manden congelada como audio.' },
    ],
  },
  {
    id: 'bounce', part: 'traer', title: 'Pasar una pista a audio', icon: 'voice', words: 'bounce freeze congelar render resample convertir consolidar',
    what: 'Convierte una pista de notas en una grabación, para cortarla, darle la vuelta o ahorrar trabajo al ordenador.',
    when: 'Cuando la canción se ahoga, o cuando quieres tratar un sinte como si fuera un sample.',
    sections: [
      { t: 'Hacerlo y deshacerlo', steps: [
        'En los tres puntos de la pista pulsa «Pasar a audio».',
        'Elige toda la pista, una sección o el bucle, y si va con sus efectos.',
        'La pista original se queda callada y guardada.',
        'Con «Volver a las notas» recuperas todo como estaba.',
      ], tip: 'Pasa un acorde a audio, ponlo al revés y colócalo justo antes del coro. Transición instantánea.', oops: 'Pasarlo con efectos y luego añadir los mismos efectos encima. Todo sale doble.', go: 'pista' },
    ],
  },
];

export const FINISH = [
  {
    id: 'mezclador', part: 'terminar', title: 'El mezclador', icon: 'faders', words: 'mixer mezcla volumen paneo pan fader channel strip buses sends envios',
    what: 'Una tira por pista con su volumen, su lugar entre izquierda y derecha, su tono y su cantidad de efecto.',
    when: 'Cuando las partes ya funcionan juntas. Mezclar no arregla un mal arreglo.',
    sections: [
      { t: 'La tira de una pista', pic: 'mezclador', table: { head: ['Control', 'Qué hace'], rows: [
        ['Fader', 'El volumen. Lo más importante de toda la mezcla.'], ['Medidor', 'Cuánto suena. Si se pone rojo, baja el fader.'], ['Pan', 'Izquierda o derecha.'], ['Graves, Medios, Agudos', 'Tono rápido.'], ['Reverb y Eco', 'Cuánto de la pista va al espacio común.'], ['EQ', 'Abre el ecualizador y el compresor de la pista.'], ['M y S', 'Callar y oír sola.'],
      ] }, go: 'mezclador' },
      { t: 'Un orden que funciona', steps: [
        'Baja todos los faders.',
        'Sube el bombo hasta la mitad del medidor.',
        'Sube el bajo hasta que se sienta sin taparlo.',
        'Sube la voz o la melodía principal hasta que se entienda todo.',
        'Añade lo demás, de una en una, y para cuando moleste.',
        'Abre a los lados: bombo, bajo y voz al centro; guitarras, coros y percusión, hacia fuera.',
      ], tip: 'Mezcla bajito. Si a volumen de conversación se entiende la voz y se siente el ritmo, a todo volumen también.', oops: 'Subir lo que no se oye. Casi siempre es mejor bajar lo que lo tapa.' },
      { t: 'Escuchar de otra manera', p: 'La barra de arriba del mezclador tiene tres pruebas: «Mono», para saber si algo desaparece en un móvil; «−15 dB», para mezclar en voz baja; y «Solo graves», para oír la pelea entre bombo y bajo. Con «Solo suave», al pulsar S las demás pistas no se callan: se quedan de fondo, para juzgar una sin perder el sitio que ocupa.' },
    ],
  },
  {
    id: 'ecualizador', part: 'terminar', title: 'Ecualizar y comprimir una pista', icon: 'curve', words: 'eq equalizer ecualizacion compressor compresion filtro paso alto parametric q',
    what: 'El ecualizador sube o baja zonas del sonido, de graves a agudos. El compresor acerca lo flojo a lo fuerte.',
    when: 'El ecualizador, cuando dos pistas se tapan. El compresor, cuando unas palabras se pierden y otras gritan.',
    sections: [
      { t: 'Ecualizar', pic: 'ecualizador', steps: [
        'Pulsa «EQ» en la tira de la pista. Reproduce para ver su dibujo en vivo.',
        'Arrastra los puntos: arriba sube, abajo baja.',
        'El punto amarillo de la izquierda corta graves. En voces, súbelo hasta 80–100 Hz.',
        'Para encontrar lo que molesta, sube un punto mucho, paséalo hasta que suene feo y ahí bájalo un poco.',
      ], tip: 'Quita con decisión y suma con cuidado. Tres decibelios ya son muchos.', go: 'eq' },
      { t: 'Mapa rápido', table: { head: ['Zona', 'Qué vive ahí', 'Si sobra…'], rows: [
        ['20–60 Hz', 'El temblor del sub', 'Retumba y roba volumen'], ['60–200 Hz', 'Cuerpo del bombo y del bajo', 'Suena gordo y lento'], ['200–500 Hz', 'Calor, caja de guitarra', 'Barro'], ['500 Hz–2 kHz', 'La voz y los instrumentos', 'Suena a teléfono'], ['2–5 kHz', 'Claridad y ataque', 'Cansa y pincha'], ['5–12 kHz', 'Brillo y eses', 'Sisea'],
      ] } },
      { t: 'Comprimir', steps: [
        'Más abajo, en «Compresor», sube «Compresión» hasta que el medidor «Reducción» marque entre 3 y 6 dB en lo más fuerte.',
        'Si quieres afinar, marca «Control completo». Aparecen umbral, proporción, ataque, relajación, codo y ganancia.',
        'Ataque lento deja pasar el golpe. Ataque rápido lo aplasta.',
      ], tip: 'Compara siempre al mismo volumen. Lo que suena más fuerte parece mejor aunque no lo sea.', oops: 'Comprimir todas las pistas porque sí. Si una ya es estable, déjala en paz.', go: 'compresor' },
    ],
  },
  {
    id: 'cadenas', part: 'terminar', title: 'Cadenas de efectos y mezclas guardadas', icon: 'spark', words: 'rack effect chain fx chain channel strip preset mix template plantilla de mezcla recall pedalera pedales',
    what: 'Efectos ya combinados que pruebas de un clic, los tuyos para usarlos en cualquier canción, y mezclas enteras que viajan de una a otra.',
    when: 'Para partir de algo que ya suena, y para que tus canciones se parezcan entre sí.',
    sections: [
      { t: 'Probar una', pic: 'cadenas', steps: [
        'Elige una pista y pulsa `Mayús + F`.',
        'Arriba salen las pensadas para ese tipo de pista. Pulsa una y dale a «Oírlo».',
        'Mueve «Cantidad» hasta que se note sin molestar.',
        'Pasa de «Antes» a «Ahora» con los ojos cerrados.',
        '«Quedármela», o cierra y todo queda como estaba.',
      ], tip: 'Prueba al 40 % antes que al 100 %. Casi siempre basta.', go: 'cadenas' },
      { t: 'Guardar la tuya', steps: ['Deja la pista como te gusta.', 'Escribe un nombre y pulsa «Guardar la de esta pista».', 'La tendrás en «Tuyas», en todas tus canciones.'], p: 'Lleva efectos, tono, compresor, reverb y eco. No toca el volumen ni el sitio de la pista. Los efectos VST tampoco.' },
      { t: 'Llevar una mezcla entera a otra canción', pic: 'mezclas', steps: [
        'En la canción que suena bien, abre «Mezclas enteras», ponle nombre y guárdala.',
        'Abre la otra canción y elige esa mezcla.',
        'Mira las parejas: qué pista recibe la mezcla de cuál.',
        'Marca qué quieres traer y compara «Tu mezcla» con la guardada.',
        'Pulsa «Ponerla». `Ctrl + Z` la quita.',
      ], oops: 'Traer también el máster a una canción más suave. Viene apagado por eso: enciéndelo solo si las dos piden lo mismo.', go: 'mezclas' },
    ],
  },
  {
    id: 'hueco', part: 'terminar', title: 'Hueco al bombo (sidechain)', icon: 'kick', words: 'sidechain side chain ducking duck agache pumping bombeo',
    what: 'Una pista se aparta un instante cada vez que suena otra. Lo típico: el bajo se agacha cuando golpea el bombo.',
    when: 'En house, trap y pop, o siempre que bombo y bajo se conviertan en una sola masa.',
    sections: [
      { t: 'El caso típico', steps: [
        'Elige la pista del bajo.',
        'En su ficha, sube «Hueco al bombo» hasta la mitad.',
        'Escucha el bajo y el bombo solos, con **S** en las dos.',
      ], tip: 'Un poco ordena. Mucho hace bombear toda la canción, y en house eso es justo lo que se busca.', go: 'ficha' },
      { t: 'Que se aparte ante la voz', steps: [
        'Abre el «EQ» de la pista de acordes.',
        'En «Enrutamiento», cambia «Hacer hueco a» de «Todos los bombos» a tu pista de voz.',
        'Sube «Agache» un 20 o 30 %.',
      ], p: 'La música baja un poco solo mientras se canta, y vuelve sola en los silencios.', oops: 'Pedir hueco a una pista callada. Si el origen no suena, no hay agache.', go: 'hueco' },
    ],
  },
  {
    id: 'grupos', part: 'terminar', title: 'Grupos: tratar varias pistas como una', icon: 'folder', words: 'bus buses group submix subgrupo enviar routing',
    what: 'Un grupo junta pistas en un solo fader, con su propio ecualizador, compresor y efectos.',
    when: 'Cuando quieras subir toda la batería a la vez, o que cinco coros suenen a un solo coro.',
    sections: [
      { t: 'Crear uno', steps: [
        'En el mezclador pulsa «Grupos».',
        'Elige una propuesta (Batería, Bajo, Música o Voces) o «Grupo personalizado».',
        'En su ventana marca qué pistas entran, y ajusta tono, compresor y saturación.',
      ], tip: 'Un compresor suave en el grupo de batería, con 2 o 3 dB de reducción, la pega como si la tocara una sola persona.', oops: 'Pensar que disolver un grupo borra pistas. «Disolver grupo» las devuelve al máster con sus ajustes.', go: 'grupos' },
    ],
  },
  {
    id: 'master', part: 'terminar', title: 'El máster y el volumen final', icon: 'bolt', words: 'mastering master limiter limitador lufs loudness volumen final maximizer',
    what: 'La última tira: lo que hagas ahí afecta a toda la canción.',
    when: 'Al final, con la mezcla ya equilibrada. Si algo solo se arregla aquí, el problema está en una pista.',
    sections: [
      { t: 'Qué hay', pic: 'master', table: { head: ['Parte', 'Para qué'], rows: [
        ['Fuerza', 'Compresión y empuje de toda la mezcla.'], ['Tono', 'Un poco más de graves, medios o agudos en general.'], ['Reverb', 'Tamaño y caída del espacio que comparten las pistas.'], ['Eco', 'Repetición, tono y tiempo del eco común.'], ['Limitador', 'Evita que la mezcla pase de −1 dB.'],
      ] }, go: 'master' },
      { t: 'Más volumen sin aplastar', steps: [
        'Deja encendido «Limitador».',
        'Sube «Empuje» poco a poco, de dB en dB.',
        'Para cuando el bombo pierda pegada, y retrocede un paso.',
        'Exporta y mira la medida en LUFS. Entre −14 y −9 es lo habitual según el estilo.',
      ], tip: 'Las plataformas igualan el volumen. Una mezcla con golpe a −12 suele sonar más grande que una aplastada a −7.', oops: 'Subir el máster para que «suene profesional». Lo profesional es el equilibrio; el volumen viene después.' },
      { t: 'Comparar con una canción que admiras', steps: ['En el mezclador, carga una canción de referencia.', 'Pulsa «Igualar volumen» para que la comparación sea justa.', 'Pasa de una a otra y escucha solo una cosa cada vez: el bajo, la voz, el brillo.'], p: 'La referencia no se guarda en la canción ni sale al exportar.', go: 'referencia' },
    ],
  },
  {
    id: 'sonoridad', part: 'terminar', title: 'Sonoridad: cómo sonará en cada plataforma', icon: 'wave', words: 'loudness lufs spotify youtube apple music tidal deezer amazon normalizacion true peak dbtp streaming loudness meter',
    what: 'Mide tu mezcla sin exportarla y te dice qué hará con ella cada plataforma: si la baja, si la sube y cuánto.',
    when: 'Con la mezcla terminada y antes de subirla.',
    sections: [
      { t: 'Medir', pic: 'sonoridad', steps: [
        'Pulsa `Mayús + L`, o «Sonoridad» en el mezclador.',
        'Espera: mezcla la canción entera en silencio. Tarda más cuanto más larga es.',
        'Mira el número grande: es la sonoridad media, en LUFS.',
        'Pulsa una plataforma para ver qué hará, y «Oír lo más fuerte» para escucharla a ese volumen.',
      ], go: 'sonoridad' },
      { t: 'Qué dice cada cosa', table: { head: ['Dato', 'Cómo leerlo'], rows: [
        ['Media', 'Más cerca de cero, más fuerte. −14 es la cifra que usan varias plataformas.'], ['Pico real', 'El punto más alto, contando lo que aparece entre muestra y muestra. Mejor por debajo de −1, o de −2 si la mezcla va fuerte.'], ['Variación', 'La distancia entre lo suave y lo fuerte. Menos de 4 es muy pareja.'], ['El dibujo', 'Cómo sube y baja por secciones. El coro debería asomar.'],
      ] } },
      { t: 'Acercarla', p: '«Acercarla a…» mueve solo el empuje y el volumen del máster, midiendo cada prueba. Es un paso de deshacer.', tip: 'Una balada puede quedarse en −18. Si la subes a la fuerza pierdes justo lo que la hace íntima.', oops: 'Aplastarla para ganar volumen. La plataforma la bajará igual y solo quedará aplastada.' },
      { t: 'De dónde salen las cifras', p: 'Spotify publica las suyas. Las de Apple Music y Tidal vienen de una guía de masterización de 2025. Las de YouTube, Amazon y Deezer son aproximadas, y la ventana lo dice.' },
    ],
  },
  {
    id: 'exportar', part: 'terminar', title: 'Exportar', icon: 'share', words: 'export render wav flac aiff mp3 m4a aac whatsapp ligero stems pistas dawproject reaper rpp partitura musicxml musescore midi bounce compartir cubase enviar',
    what: 'Saca tu canción de la app: como audio, por pistas separadas, como MIDI, como partitura o como proyecto para otro programa.',
    when: 'Para escucharla en el coche, subirla o seguir en otro estudio.',
    sections: [
      { t: 'Qué elegir', pic: 'exportar', table: { head: ['Quiero…', 'Elijo'], rows: [
        ['Escucharla o publicarla', '«Mezcla final», en WAV. Trae su medida de volumen y un consejo.'], ['Que suene en cualquier aparato', '«Mezcla final», en MP3. A 320 kbps cuesta distinguirlo del original.'], ['Mandarla por WhatsApp', '«Mezcla final», en Ligero. Pesa siete veces menos.'], ['Guardarla sin perder nada', '«Mezcla final», en FLAC. Suena idéntica al WAV y ocupa cerca de la mitad.'], ['Mandarla a quien la mezcle', '«Una pista por archivo». Todas empiezan en el mismo punto y sin el máster.'], ['Seguir en Cubase u otro DAW', '«DAWproject». Lleva notas, clips y audio.'], ['Seguir en FL Studio', 'El paquete para FL Studio.'], ['Seguir en REAPER', '«Abrir en REAPER». Descomprime el zip y abre el `.rpp`.'], ['Solo las notas', '«Solo MIDI», entero o «Un MIDI por pista».'], ['Leerla o repartirla a músicos', '«Partitura». Se abre en MuseScore, Sibelius, Dorico o Guitar Pro.'], ['La letra', 'El archivo de texto de la letra.'],
      ] }, go: 'exportar' },
      { t: 'Antes de pulsar', list: ['Elige qué sale: la canción entera, el bucle o el patrón.', 'Para trabajar, 24 bits. Para entregar donde te lo pidan, 16.', 'Revisa que no haya pistas calladas por error, ni la voz guía sonando.'], tip: 'Escucha el archivo entero, sin mirar la pantalla, antes de mandarlo. Siempre aparece algo.', oops: 'Exportar en modo Patrón y obtener ocho segundos. Mira qué rango está elegido.' },
      { t: 'Convertir audio suelto', steps: ['En «Exportar», pulsa «Convertir audio suelto». También está en el menú **Archivo**.', 'Elige uno o varios archivos: música, notas de voz o el sonido de un vídeo.', 'Elige el formato, el tamaño y la frecuencia, y pulsa «Convertir».'], p: 'Todo pasa en tu equipo. Al MP3 no le vuelve lo que ya perdió: si tienes el WAV, parte de él.' },
      { t: 'Abrirlo en Cubase', steps: ['Crea en Cubase un proyecto vacío con el mismo tempo.', 'Menú Archivo, Importar, DAWproject.', 'Elige el archivo exportado.'] },
    ],
  },
  {
    id: 'versiones', part: 'terminar', title: 'Versiones: volver a ayer', icon: 'clock', words: 'version history backup snapshot copia historial comparar revert',
    what: 'Fotos de tu canción en distintos momentos. Puedes compararlas de oído y recuperar cualquiera.',
    when: 'Antes de un cambio grande y al final de cada día.',
    sections: [
      { t: 'Guardar, comparar y volver', pic: 'versiones', steps: [
        'Menú **Archivo**, «Versiones guardadas».',
        'Escribe un nombre que te diga algo («antes de quitar el piano») y pulsa «Guardar versión ahora».',
        'Pulsa «Comparar» en una antigua: te dice en palabras qué cambió y te deja oír las dos al mismo volumen.',
        '«Recuperar» la abre. Lo que tenías también queda guardado.',
      ], tip: 'La mayoría de las canciones se estropean en las últimas dos horas. Compara siempre con la versión del día anterior.', oops: 'Fiarse solo de las versiones si vas a limpiar el navegador. Viven en él: saca antes el archivo con `Ctrl + S`.', go: 'versiones' },
    ],
  },
  {
    id: 'historial', part: 'terminar', title: 'Historial: cada paso y los caminos que dejaste', icon: 'undo', words: 'undo history redo deshacer rehacer pasos ramas caminos visual history',
    what: 'La lista de todo lo que has hecho desde que abriste la canción. Pulsas un paso y vuelves ahí.',
    when: 'Cuando hace veinte minutos sonaba mejor y no sabes qué cambió.',
    sections: [
      { t: 'Volver a un punto', pic: 'historial', steps: [
        'Pulsa `Ctrl + H`, o menú **Editar**, «Historial».',
        'Elige un paso. Ves el dibujo de cómo estaba la canción y qué ha cambiado, en palabras.',
        'Pulsa el botón para volver ahí. Lo de después sigue en la lista hasta que hagas otra cosa.',
      ], go: 'historial' },
      { t: 'Los caminos que dejaste', p: 'Si deshaces y sigues por otro lado, lo anterior no se pierde: queda como un camino aparte. «Tomar este camino» te lo devuelve, y lo de ahora queda a un `Ctrl + Z`.', tip: 'Prueba dos coros distintos sin duplicar nada: haz uno, deshaz, haz el otro y salta entre los dos.', oops: 'Contar con él para mañana. El historial se borra al cerrar la app: lo que quieras conservar, guárdalo en [[versiones|Versiones]].' },
    ],
  },
  {
    id: 'atajos', part: 'terminar', title: 'Atajos de teclado', icon: 'keyboard', words: 'shortcuts hotkeys teclas rapidas keyboard key bindings',
    what: 'Las teclas que más tiempo ahorran. Todas se pueden cambiar.',
    when: 'Aprende tres por semana. Más, se olvidan.',
    sections: [
      { t: 'Los imprescindibles', table: { head: ['Tecla', 'Qué hace'], rows: [
        ['`Espacio`', 'Reproducir y parar'], ['`Tab`', 'Patrón o canción'], ['`Q`', 'Bucle'], ['`R`', 'Grabar'], ['`Mayús + R`', 'Recuperar lo que acabas de tocar'], ['`1` a `9`', 'Paneles de abajo'], ['`Ctrl + Z`', 'Deshacer'], ['`Ctrl + D`', 'Duplicar'], ['`V` `B` `N`', 'Seleccionar, pincel y cortar'], ['`M` y `Mayús + M`', 'Silenciar y solo'], ['`Intro`', 'Ventana del instrumento'], ['`0`', 'Ver la canción entera'], ['`Ctrl + K`', 'Dónde está todo'], ['`F2`', 'Este manual'],
      ] } },
      { t: 'Cambiar uno', pic: 'atajos', steps: ['Pulsa `F1`.', 'Busca la orden y pulsa su tecla actual.', 'Pulsa la combinación nueva.', '«Volver a los de fábrica» los deja como al principio.'], oops: 'Olvidar que las teclas de letra también tocan notas. Si pones una orden en la `A`, esa nota deja de sonar.', go: 'atajos' },
    ],
  },
  {
    id: 'personalizar', part: 'terminar', title: 'Hacerlo tuyo', icon: 'heart', words: 'tema color skin theme personalizar fondo transparencia vidrio glass aspecto',
    what: 'Colores, tamaño, fondo, transparencia, disposición, atajos y sonidos propios. Dos minutos bien gastados.',
    when: 'Cuando ya sepas qué paneles usas.',
    sections: [
      { t: 'Por dónde empezar', pic: 'tema-claro', steps: [
        'En «Opciones», «Aspecto y colores», elige un tema. «Papel» es claro, para trabajar de día.',
        'Ajusta el tamaño hasta leer sin acercarte a la pantalla.',
        'Cambia la imagen de fondo y cuánto se transparenta el vidrio de los paneles. Si te cuesta leer, súbelo o quita la transparencia.',
        'Elige si las notas se llaman C, D, E o Do, Re, Mi.',
      ], go: 'opAspecto' },
      { t: 'Cada pista con su cara', p: 'En la ficha, pulsa el dibujo de la pista para cambiar su icono y su color. Una regla sencilla: batería en rojos, bajos en azules, voces en verdes. Encontrarás todo de un vistazo.', go: 'ficha' },
      { t: 'Llevarlo a otro equipo', p: 'En «Guardado y espacio» puedes guardar tus opciones en un archivo y traerlas en otro ordenador. Las canciones van aparte, con `Ctrl + S`.', tip: 'Si te mareas con el movimiento, en «Animaciones» elige que todo esté quieto.', oops: 'Poner texto pequeño para que quepa más. Forzar la vista cansa antes que cualquier mezcla.', go: 'opGuardado' },
    ],
  },
  {
    id: 'terminar', part: 'terminar', title: 'Terminar la canción', icon: 'check', words: 'finish finalizar checklist lista progreso camino ruta bloqueo',
    what: 'La app sigue ocho señales de que una canción está lista y te dice cuál toca ahora.',
    when: 'Cuando llevas tres días dando vueltas a la misma sección.',
    sections: [
      { t: 'El anillo del siguiente paso', pic: 'ruta', steps: [
        'Pulsa el anillo de la barra de arriba.',
        'Lee el paso marcado y haz solo ese.',
        'Dos pasos los marcas tú: que la mezcla está repasada y que la escuchaste entera.',
      ], list: ['Base con ritmo y armonía.', 'Estructura completa: cinco secciones o más y al menos minuto y medio.', 'Contraste entre partes.', 'Letra de dos secciones.', 'Una voz o un instrumento grabado.', 'Mezcla repasada.', 'Escucha de principio a fin.', 'Exportada.'], tip: 'Una canción terminada y regular enseña más que diez bucles perfectos.', oops: 'Volver a empezar cuando queda el 20 %. Ese tramo siempre se siente feo. Es el normal.', go: 'ruta' },
    ],
  },
  {
    id: 'problemas', part: 'terminar', title: 'Cuando algo no va', icon: 'warn', words: 'ayuda error problema troubleshooting no suena sin sonido cortes crackle glitch',
    what: 'Lo que falla más a menudo y cómo se arregla.',
    when: 'Antes de cerrar la app con rabia.',
    sections: [
      { t: 'Soluciones rápidas', table: { head: ['Pasa esto', 'Prueba esto'], rows: [
        ['No suena nada', 'Mira si hay alguna pista en **S**. Mira el volumen del máster y el de tu sistema.'],
        ['Suena solo un trozo', 'Estás en modo Patrón (`Tab`) o con el bucle encendido (`Q`).'],
        ['Una pista no suena', 'Puede estar callada (**M**), tener el clip silenciado o el filtro cerrado.'],
        ['Se oyen cortes', 'Opciones, Audio y calidad, «Estable (mezclar)». O pasa a audio las pistas más pesadas.'],
        ['El micrófono no aparece', 'Revisa el permiso en el candado de la barra del navegador y vuelve a activar.'],
        ['Mi voz suena tarde', 'Mueve «Compensar retraso» y usa auriculares con cable.'],
        ['El teclado MIDI no responde', 'Usa Chrome o Edge y cierra otros programas de música.'],
        ['Cambié un coro y cambiaron todos', 'Comparten patrón. Clic derecho, «Hacer único (no cambia los demás)».'],
        ['Una tecla toca una nota en vez de su orden', 'Las letras de la fila central son un piano. Mira [[atajos]].'],
      ] }, go: 'buscar' },
      { t: 'Si se cierra de golpe', p: 'Al volver a abrir, la app te enseña lo último que se guardó. Si algo no está como esperabas, mira las [[versiones]]: suele haber una de hace unos minutos.' },
    ],
  },
];
