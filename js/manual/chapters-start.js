// Part 1 of the manual: the first song, the screen, saving and the options.
export const START = [
  {
    id: 'primera-cancion', part: 'primeros', title: 'Tu primera canción en diez minutos', icon: 'spark', words: 'empezar tutorial inicio principiante getting started new project',
    what: 'Un paseo guiado: eliges un estilo, cambias dos o tres cosas, añades tu letra y te llevas un archivo de audio. No necesitas saber nada antes.',
    when: 'Hazlo entero la primera vez, con el programa abierto. Después usa el índice para ir solo a lo que te haga falta.',
    sections: [
      { t: 'Elige un punto de partida', pic: 'estilos', steps: [
        'Abre el menú **Archivo** y pulsa «Empezar: estilos y mis canciones». La primera vez se abre solo.',
        'Mira la pestaña «Estilos». Las canciones de «Completas» ya traen estructura, batería, bajo y melodía.',
        'Haz un clic en una portada y pulsa «Escuchar». Suena un trozo del coro. Pulsa «Parar» y prueba otra.',
        'Cuando una te mueva, pulsa «Empezar». Se abre como canción nueva y la que tenías sigue guardada en «Mis canciones».',
      ], tip: 'Antes de pulsar «Empezar» puedes cambiar ahí mismo el tempo y la tónica. Es útil si ya sabes en qué tono cantas cómodo.', go: 'empezar' },
      { t: 'O abre la canción de demostración', p: '«Donde termina la noche» es una canción original hecha solo con esta app: piano, guitarras, orquesta y batería grabados. Ábrela desde «Empezar» o desde el menú **Ayuda** y mírala por dentro: las chinchetas de la regla explican cada parte.', tip: 'Pulsa **S** en una pista de cuerdas y escucha cómo está escrita. Aprender de una canción terminada es más rápido que de cualquier manual.', go: 'demo' },
      { t: 'Escúchala y quita lo que sobre', pic: 'pantalla-canciones', steps: [
        'Pulsa la barra `Espacio`. La canción suena desde la línea vertical.',
        'Cada fila es una pista. Pulsa su botón **M** para callarla y **S** para oírla sola.',
        'Haz doble clic en una fila para abrir la ventana de su instrumento.',
      ], tip: 'Empieza quitando. Una base con cinco pistas claras suena mejor que una con quince que se pelean.' },
      { t: 'Cámbiale el ritmo', steps: [
        'Elige una pista de batería y pulsa `1` para abrir «Canales».',
        'Cada cuadro es un paso. Pulsa los vacíos para poner golpes y los encendidos para quitarlos.',
        'Si quieres que la app proponga, pulsa `9` para ir a «Generar», deja marcada solo **Batería** y pulsa «Escuchar antes». Si te gusta, «Usar la que sonó».',
      ], go: 'canales' },
      { t: 'Ponle un sonido tuyo', steps: [
        'Elige una pista de melodía o de acordes y pulsa `4` para abrir «Sonido».',
        'Prueba nombres de la lista: cada clic cambia el sonido y te deja oírlo.',
        'O pulsa «Inventar un sonido» hasta que salga uno que quieras. Con «Guardar como mío» lo tendrás en todas tus canciones.',
      ], go: 'sonido' },
      { t: 'Escribe y graba', steps: [
        'Pulsa `5` y escribe el coro, una línea por verso. A la izquierda verás las sílabas y las rimas.',
        'Ponte auriculares, pulsa `7` y luego «Activar el micrófono». El navegador te pedirá permiso.',
        'Canta fuerte un momento para comprobar el nivel y pulsa «Grabar desde el compás». Para terminar, `Espacio`.',
      ], oops: 'Grabar sin auriculares. La música de los altavoces entra en el micrófono y ya no se puede separar de tu voz.', go: 'grabar' },
      { t: 'Llévatela', steps: [
        'Pulsa `Ctrl + E`.',
        'En «Mezcla final» pulsa «Exportar WAV».',
        'El archivo aparece en tu carpeta de descargas, con su medida de volumen y un consejo.',
      ], tip: 'El anillo de la barra de arriba te dice siempre cuál es el siguiente paso para terminar la canción.', go: 'exportar' },
    ],
  },
  {
    id: 'canciones-nova', part: 'primeros', title: 'Las canciones de Nova', icon: 'play', words: 'demo ejemplos canciones hechas voz cantadas remix abrir por defecto stems pistas',
    what: 'Canciones enteras, cantadas y con sus pistas separadas, para escucharlas, desmontarlas y hacerlas tuyas.',
    when: 'Para ver cómo está hecha una canción terminada, o para empezar desde algo que ya suena.',
    sections: [
      { t: 'Abrir una', pic: 'canciones-nova', steps: [
        'Abre el menú **Archivo**. Las canciones están ahí, con su carátula. «Canciones de Nova: todas» abre la galería.',
        'Pulsa «Escuchar un trozo» para oír el coro sin abrir nada.',
        'Pulsa «Abrir». La primera vez se descargan sus pistas, unos diez megas; luego quedan en tu equipo.',
        'Silencia la voz, cambia la batería o canta encima.',
      ], tip: 'Prueba a ponerle otro baterista desde [[ventana-bateria|la batería completa]]: la melodía y la voz siguen igual.', oops: 'Miedo a estropearla. «Abrir como canción nueva» te da una copia aparte, y la original siempre se puede volver a abrir.', go: 'cancionesNova' },
    ],
  },
  {
    id: 'pantalla', part: 'primeros', title: 'La pantalla y sus partes', icon: 'grid', words: 'interfaz ventana zonas interface layout playlist browser',
    what: 'Todo cabe en una sola pantalla. Arriba mandas, en el centro ordenas la canción y abajo trabajas el detalle.',
    when: 'Léelo una vez con el programa delante. Diez minutos aquí te ahorran horas de buscar botones.',
    sections: [
      { t: 'Las seis zonas', pic: 'pantalla', p: 'El arreglo del centro es la canción entera, de izquierda a derecha. Lo que elijas ahí aparece en la ficha y en el panel de abajo.', table: { head: ['Zona', 'Para qué sirve', 'Mostrar u ocultar'], rows: [
        ['Barra de menú', 'Todas las órdenes, con su nombre. A la derecha, los espacios de trabajo.', 'Siempre está'],
        ['Barra de transporte', 'Reproducir, grabar, tempo, tonalidad, deshacer y exportar.', 'Siempre está'],
        ['Ficha de la pista', 'Nombre, color, volumen y efectos de la pista elegida, y los datos del clip.', '`I`'],
        ['Arreglo', 'Las pistas y sus clips a lo largo del tiempo.', 'Siempre está'],
        ['Explorador', 'Instrumentos y samples para oír y arrastrar.', 'Menú **Ver**'],
        ['Panel de abajo', 'Nueve pestañas: de «Canales» a «Generar».', '`1` a `9`'],
      ] } },
      { t: 'Tres ideas que lo explican todo', list: [
        '**Pista**: una fila. Toca un instrumento, una pieza de la batería o guarda audio.',
        '**Patrón**: un trozo de música con letra (A, B, C…) que puedes repetir. Lo que cambias en el patrón cambia en todos los sitios donde suena.',
        '**Clip**: un bloque del arreglo. Dice qué patrón suena, dónde empieza y cuánto dura. También puede llevar una grabación.',
      ], tip: 'Si algo cambia en tres coros a la vez y no querías, es porque los tres usan el mismo patrón. Elige el clip, clic derecho y «Hacer único».' },
      { t: 'Si no encuentras algo', steps: [
        'Pulsa `Ctrl + K` para abrir «Dónde está todo».',
        'Escribe lo que buscas con tus palabras: «violín», «vibrato», «exportar».',
        'Pulsa el resultado. La app te lleva y el control brilla un momento.',
      ], go: 'buscar' },
    ],
  },
  {
    id: 'guardar', part: 'primeros', title: 'Guardar sin perder nada', icon: 'save', words: 'autosave copia seguridad backup novadaw archivo save project',
    what: 'La canción se guarda sola en este navegador con cada cambio. Además puedes sacar una copia en un archivo.',
    when: 'No hace falta que pulses nada mientras trabajas. Saca un archivo al terminar una sesión, antes de cambiar de equipo o antes de limpiar el navegador.',
    sections: [
      { t: 'Dónde está cada cosa', table: { head: ['Qué', 'Dónde vive', 'Cuándo se crea'], rows: [
        ['Tu canción', 'En este navegador', 'Con cada cambio'],
        ['Versiones', 'En este navegador', 'Cada pocos minutos, y cuando tú quieras'],
        ['Archivo .novadaw', 'En tu carpeta de descargas, con las grabaciones dentro', 'Al pulsar `Ctrl + S`'],
      ] }, p: 'Junto al nombre de la canción verás «Guardada» y la hora. Si pulsas ahí se abren las versiones.' },
      { t: 'Sacar una copia', steps: [
        'Pulsa `Ctrl + S`.',
        'Busca el archivo `.novadaw` en tus descargas y guárdalo donde tengas tus copias.',
        'Para abrirlo: menú **Archivo**, «Empezar: estilos y mis canciones», pestaña «Mis canciones», y elige el archivo.',
      ], go: 'opGuardado' },
      { t: 'Que el navegador no lo borre', p: 'Si el disco se llena, un navegador puede borrar datos de páginas. En «Opciones», «Guardado y espacio», pulsa «Pedir que no se borren».', oops: 'Trabajar en una ventana privada o de incógnito. Al cerrarla se borra todo, también tus canciones. Usa una ventana normal o saca el archivo antes de cerrar.', tip: 'Si abres la app en dos pestañas, solo la primera guarda. La segunda te lo avisa arriba.' },
    ],
  },
  {
    id: 'deshacer', part: 'primeros', title: 'Equivocarse sin miedo', icon: 'undo', words: 'undo redo history historial atras',
    what: 'Cada cambio se puede deshacer, uno a uno, hasta 150 pasos. Abrir otra canción también es un paso.',
    when: 'Siempre que algo suene peor que antes. Prueba cosas grandes: volver cuesta dos teclas.',
    sections: [
      { t: 'Volver y avanzar', steps: [
        'Pulsa `Ctrl + Z` para deshacer. Abajo sale qué has deshecho.',
        'Pulsa `Ctrl + Mayús + Z` para rehacerlo.',
        'Deja el ratón quieto sobre la flecha de la barra de arriba para ver qué vas a deshacer.',
      ], tip: 'Antes de una idea arriesgada guarda una versión con nombre. Deshacer sirve para minutos; las [[versiones]] sirven para días.' },
      { t: 'Lo que hace Escape', p: '`Escape` para la música si está sonando. Si está parada, suelta lo que tengas elegido.' },
    ],
  },
  {
    id: 'espacios', part: 'primeros', title: 'Espacios de trabajo', icon: 'grid', words: 'workspace layout componer mezclar grabar paneles distribucion vista',
    what: 'Un espacio coloca los paneles para una tarea. Con un clic pasas de componer a mezclar sin mover nada a mano.',
    when: 'Al cambiar de tarea. Los nombres están arriba a la derecha, en la barra de menú.',
    sections: [
      { t: 'Los cinco que vienen', pic: 'opciones-paneles', table: { head: ['Espacio', 'Qué abre'], rows: [
        ['Componer', 'Piano roll grande, acordes y explorador de instrumentos.'],
        ['Hacer ritmos', 'Canales y explorador de samples.'],
        ['Grabar voz', 'Panel Grabar con la letra a la vista y sin distracciones.'],
        ['Mezclar', 'Mezclador alto, ficha de la pista y curvas.'],
        ['Ver la canción', 'Solo el arreglo.'],
      ] } },
      { t: 'Guardar el tuyo', steps: [
        'Coloca los paneles a tu gusto: arrastra el borde del panel de abajo y abre lo que uses.',
        'Abre «Opciones», «Paneles y espacios».',
        'En «Guardar el de ahora» escribe un nombre y pulsa «Guardar». Aparece junto a los demás.',
      ], tip: 'Un buen primer espacio propio: explorador cerrado, piano roll alto y ficha abierta para tocar volumen y reverb sin cambiar de pestaña.', go: 'opPaneles' },
    ],
  },
  {
    id: 'donde-opciones', part: 'primeros', title: 'Dónde están las Opciones', icon: 'gear', words: 'preferencias ajustes configuracion settings preferences donde encontrar abrir coma engranaje opciones menu',
    what: 'La ventana donde cambias cómo se ve y cómo se comporta la app. Hay tres puertas y todas llevan al mismo sitio.',
    when: 'Cuando algo te moleste: letra pequeña, colores, cortes de sonido, la entrada del micrófono, un atajo.',
    sections: [
      { t: 'Las tres puertas', pic: 'donde-opciones', table: { head: ['Puerta', 'Dónde está', 'Cuándo usarla'], rows: [
        ['Menú **Opciones**', 'En la barra de menú, arriba del todo, entre «Ver» y «Ayuda».', 'Si ya sabes qué página quieres: cada línea abre la suya.'],
        ['Botón «Opciones»', 'Arriba a la derecha, con un engranaje, al lado de «Exportar».', 'Con el ratón, desde cualquier sitio.'],
        ['Tecla `,`', 'La coma del teclado.', 'La más rápida. Funciona si no estás escribiendo en una casilla.'],
      ] }, go: 'opciones' },
      { t: 'Qué verás al abrirla', pic: 'opciones-aspecto', steps: [
        'A la izquierda, la lista de once páginas.',
        'Arriba, «Buscar una opción». Escribe una palabra y salen las opciones de todas las páginas.',
        'A la derecha, los controles. Los cambios se aplican al momento: no hay botón de guardar.',
        'Ciérrala con la cruz, con `Escape` o pulsando fuera.',
      ], tip: 'Si no recuerdas cómo se llama algo, pulsa `Ctrl + K` y descríbelo. «Dónde está todo» también encuentra opciones.' },
      { t: 'Lo que la gente busca primero', table: { head: ['Quiero…', 'Página'], rows: [
        ['Letra más grande', 'Aspecto y colores, «Tamaño del texto»'],
        ['Fondo claro', 'Aspecto y colores, «Tema»'],
        ['Menos transparencia', 'Aspecto y colores, «Efecto cristal»'],
        ['Notas como Do, Re, Mi', 'Aspecto y colores'],
        ['Que nada se mueva', 'Animaciones'],
        ['Que no se corte el sonido', 'Audio y calidad, «Prioridad del audio»'],
        ['Cambiar un atajo', 'Teclado o instrumento MIDI, «Cambiar atajos»'],
        ['Mover el explorador al otro lado', 'Paneles y espacios, «Lado del explorador»'],
        ['Sacar una copia', 'Guardado y espacio'],
      ] } },
      { t: 'Si la coma no abre nada', p: 'Las teclas sueltas no funcionan mientras escribes en una casilla, y puedes haberla cambiado por otra. Haz clic en un hueco del arreglo y prueba otra vez. Tu tecla actual está en `F1`.', oops: 'Buscar ahí el volumen de una pista o su reverb. Las opciones son de la app; lo de cada pista está en su [[pantalla|ficha]] y en el [[mezclador]].' },
    ],
  },
  {
    id: 'opciones', part: 'primeros', title: 'Opciones, página por página', icon: 'gear', words: 'preferencias configuracion ajustes settings preferences setup',
    what: 'Una sola ventana con todas las preferencias, repartidas en once páginas y con buscador.',
    when: 'Una visita al principio para poner tu tamaño de letra y tus colores. Después, solo cuando algo te moleste.',
    sections: [
      { t: 'Qué hay en cada página', pic: 'opciones-aspecto', table: { head: ['Página', 'Lo más útil'], rows: [
        ['Aspecto y colores', 'Tema, tamaño, imagen de fondo, transparencia y nombre de las notas (letras o Do Re Mi).'],
        ['Paneles y espacios', 'Espacios guardados, lado del explorador y altura de las pistas.'],
        ['Animaciones', 'Movimiento completo, suave o quieto.'],
        ['Audio y calidad', 'Rápida para tocar o estable para mezclar, y calidad de los instrumentos grabados.'],
        ['Grabación', 'Cuenta previa, entrada de la interfaz y compensación del retraso.'],
        ['Edición y piano roll', 'Rejillas y ayudas al escribir.'],
        ['Tu perfil', 'Nombre artístico, qué tocas, tu música y el idioma de tus letras.'],
        ['Teclado o instrumento MIDI', 'Conexión, octava y atajos.'],
        ['Sonidos, samples y VST', 'Librerías propias y samples.'],
        ['Exportar', 'Calidad del WAV.'],
        ['IA en tu equipo', 'Qué generadores locales responden.'],
        ['Guardado y espacio', 'Versiones, copia en archivo y llevar tus opciones a otro equipo.'],
      ] }, tip: 'Escribe en «Buscar una opción» una palabra suelta, como «rejilla» o «desenfoque». Salen las opciones de todas las páginas.', go: 'opciones' },
      { t: 'Si oyes cortes', steps: [
        'Abre la página «Audio y calidad».',
        'En «Prioridad del audio» elige «Estable (mezclar)».',
        'Pulsa «Volver a abrir». La página se recarga y tu canción sigue ahí.',
      ], oops: 'Dejar la opción estable mientras grabas o tocas. Los cortes desaparecen, pero las notas llegan un poco tarde. Vuelve a «Rápida (tocar)» para tocar.', go: 'opAudio' },
    ],
  },
];
