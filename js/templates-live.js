// Song starters played by recorded instruments: orchestra, chamber, film and live bands.
// Same notation as templates.js: original parts, no quotes from any song.
const BACK = '....X.......X...';
const CRASH1 = `X...............${'.'.repeat(48)}`;
const LONG = 'x---------------';
const fill = (bar, last) => `${bar}${bar}${bar}${last}`;

/** Recorded drum: kit, piece when it is not the one of the track, and microphones. */
const rec = (kit, piece, extra = {}) => ({ drumParams: { kit, ...(piece ? { piece } : {}), humanTime: 4, humanVel: 0.1, ...extra } });
const HALL = { reverb: 0.34 };
/** Seats of the orchestra seen from the conductor. */
const seat = (pan, reverb = 0.34) => ({ mixer: { pan, reverb } });

export const LIVE_TEMPLATES = [
  {
    id: 'epica', name: 'Orquesta épica', icon: 'strings', color: '#ffb35c',
    desc: 'La orquesta entera: chelos que galopan, trompas con el tema y tambores de guerra. De un susurro a un himno.',
    bpm: 132, key: 2, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', { name: 'Gran tambor', ...rec('bateria-marcha', null, { sala: 1.2, tune: -5 }), mixer: HALL }], ['tom', 'tom', { name: 'Tambores', ...rec('bateria-marcha', 'tom-suelo', { sala: 1.3, tune: -3 }), mixer: HALL }],
      ['snare', 'snare', { name: 'Caja de marcha', ...rec('bateria-marcha', null, { sala: 1 }), mixer: HALL }], ['crash', 'crash', { name: 'Platos', ...rec('bateria-marcha'), mixer: HALL }],
      ['timp', 'lead', { name: 'Timbales', icon: 'tom', preset: 'lib:timbales', ...seat(0.1) }],
      ['vln1', 'strings', { name: 'Violines I', preset: 'lib-cuerdas-epicas', ...seat(-0.45) }], ['vln2', 'strings', { name: 'Violines II', preset: 'lib:violines', synth: { art: 'corto' }, ...seat(-0.25) }],
      ['vla', 'strings', { name: 'Violas', preset: 'lib:violas', synth: { art: 'corto' }, ...seat(0.15) }], ['vc', 'strings', { name: 'Chelos', preset: 'lib-ostinato', ...seat(0.35) }],
      ['cb', 'bass', { name: 'Contrabajos', icon: 'strings', preset: 'lib:contrabajo', ...seat(0.5) }],
      ['hn', 'lead', { name: 'Trompas', icon: 'lead', preset: 'lib-metales-anchos', ...seat(-0.2, 0.4) }], ['tpt', 'lead', { name: 'Trompetas', preset: 'lib:trompeta', ...seat(0.2, 0.36) }],
      ['tbn', 'lead', { name: 'Trombones', preset: 'lib:trombon', ...seat(0.35) }], ['tuba', 'bass', { name: 'Tuba', preset: 'lib:tuba', ...seat(0.4) }],
      ['harp', 'keys', { name: 'Arpa', preset: 'lib:arpa', ...seat(-0.6, 0.4) }], ['choir', 'pad', { name: 'Coro lejano', preset: 'nieblaCoro', mixer: { reverb: 0.5 } }], ['vox', 'mic', { name: 'Voz' }],
    ],
    patterns: {
      Intro: { prog: [0, 5, 3, 4], parts: { harp: { r: 'x-x-x-x-x-x-x-x-', d: [0, 4, 7, 9, 11, 9, 7, 4], o: 48, vel: 0.7, resetBar: true }, cb: { r: LONG, o: 24, vel: 0.7 }, vln1: { r: 'x-----------x---', d: [4, 3], o: 60, vel: 0.6 } } },
      Verso: { prog: [0, 0, 5, 6], drums: { kick: 'X.......x.......', tom: '......x.......x.' }, parts: { vc: { r: 'X.xxX.x.X.xxX.x.', d: [0, 0, 0, 4, 0, 0, 0, 0, 4, 2], o: 36, resetBar: true }, vla: { r: 'o.x.o.x.o.x.o.x.', d: [4, 2], o: 48 }, cb: { r: 'X-------x-------', o: 24 }, hn: { r: '........x---x---', d: [0, 2], o: 48, vel: 0.8 }, timp: { r: 'X...............', o: 36 } } },
      Pre: { prog: [3, 3, 4, 4], drums: { kick: 'X.......X.......', tom: 'x.x.x.x.x.x.x.x.', snare: `${'.'.repeat(32)}x...x...x...x...x.x.x.x.xxxxxxxx` }, parts: { vln2: { r: 'xoxoxoxoxoxoxoxo', d: [0, 4, 7, 4], o: 60 }, vc: { r: 'X.x.X.x.X.x.X.x.', o: 36 }, cb: { r: LONG, o: 24 }, tbn: { r: LONG, v: 'octave', o: 36, vel: 0.8 }, tpt: { r: '............x---', d: [2], o: 60, vel: 0.8 }, timp: { r: 'x.......x...x.x.', o: 36 } } },
      Coro: { prog: [0, 5, 2, 6], drums: { kick: 'X..x..x.X..x..x.', tom: fill('..x..x..x..x..x.', 'x.xxx.xxx.xxxxxx'), snare: fill('....x..x....x.xx', '....x..xxxxxxxxx'), crash: CRASH1 }, parts: { vln1: { r: 'X-----x-X---x-x-', d: [4, 5, 7, 5, 4], o: 60, resetBar: true }, vln2: { r: 'XoxoXoxoXoxoXoxo', d: [0, 2, 4, 2], o: 60 }, vla: { r: 'XoxoXoxoXoxoXoxo', d: [0, 4], o: 48 }, vc: { r: 'X.xxX.xxX.xxX.xx', d: [0, 0, 4], o: 36 }, cb: { r: 'X-------X-------', o: 24 }, hn: { r: 'X-----x-X---x-x-', d: [4, 5, 7, 5, 4], o: 48, resetBar: true }, tpt: { r: 'X-------X-------', v: 'triad', o: 60, vel: 0.9 }, tbn: { r: LONG, v: 'power', o: 36 }, tuba: { r: 'X-------X-------', o: 24 }, timp: { r: 'X.....x.X.....xx', o: 36 }, choir: { r: LONG, v: 'triad', o: 60 }, harp: { r: 'x-x-x-x-x-x-x-x-', d: [0, 2, 4, 7], o: 60, vel: 0.6 } } },
      Puente: { prog: [5, 3, 0, 4], parts: { vln1: { r: 'x-------x-----x-', d: [7, 6, 4], o: 60, vel: 0.65, resetBar: true }, vc: { r: LONG, d: [0], o: 36, vel: 0.6 }, harp: { r: 'x---x---x---x---', d: [0, 4, 9, 7], o: 48, vel: 0.7 }, choir: { r: LONG, v: 'add9', o: 48 } } },
      Final: { bars: 2, prog: [0, 0], drums: { kick: 'X...............................', crash: 'X...............................', tom: 'X...............................' }, parts: { tbn: { r: 'X-----------------------........', v: 'power', o: 36 }, hn: { r: 'X-----------------------........', v: 'triad', o: 48 }, tuba: { r: 'X-----------------------........', o: 24 }, vln1: { r: 'X-----------------------........', v: 'octave', o: 60 }, cb: { r: 'X-----------------------........', o: 24 }, timp: { r: 'X...............................', o: 36 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Pre', 'Coro', 'Verso', 'Pre', 'Coro', 'Puente', 'Pre', 'Coro', 'Coro', 'Final'],
    words: { Coro: 'Si quieres voz: una sola palabra larga encima de las trompas.', Puente: 'Alguien se queda solo antes de la batalla. Casi hablado.' },
    record: 'El tema está en violines y trompas a la vez. Cambia esas dos pistas y la pieza ya es tuya.',
  },
  {
    id: 'camara', name: 'Cuarteto íntimo', icon: 'strings', color: '#e8b98a',
    desc: 'Dos violines, viola y chelo alrededor de un piano. Sin batería: respira contigo.',
    bpm: 72, key: 9, mode: 'aeolian', swing: 0,
    tracks: [
      ['vln1', 'strings', { name: 'Violín solista', preset: 'lib-violin-ligado', ...seat(-0.4, 0.28) }], ['vln2', 'strings', { name: 'Violín segundo', preset: 'lib:violin', ...seat(-0.15, 0.28) }], ['vla', 'strings', { name: 'Viola', preset: 'lib:violas', ...seat(0.2, 0.28) }], ['vc', 'strings', { name: 'Chelo', preset: 'lib-chelo-ligado', ...seat(0.45, 0.28) }],
      ['pizz', 'strings', { name: 'Pizzicato', preset: 'lib-pizz-travieso', ...seat(0.1, 0.25) }], ['piano', 'keys', { name: 'Piano de fieltro', preset: 'lib-piano-fieltro', mixer: { reverb: 0.25 } }], ['vox', 'mic', { name: 'Voz' }],
    ],
    patterns: {
      Intro: { prog: [0, 5, 3, 4], parts: { piano: { r: 'x--x--x--x--x-x-', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true, vel: 0.8 } } },
      Verso: { prog: [0, 5, 3, 4], parts: { piano: { r: 'x--x--x--x--x-x-', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true, vel: 0.75 }, vc: { r: LONG, o: 36, vel: 0.7 }, vla: { r: 'x-------x-------', d: [4, 2], o: 48, vel: 0.6 } } },
      Coro: { prog: [5, 2, 3, 0], parts: { vln1: { r: 'x-----x-x---x---', d: [4, 5, 7, 4], o: 60, resetBar: true }, vln2: { r: 'x-------x-------', d: [2, 0], o: 60, vel: 0.7 }, vla: { r: 'x-------x-------', d: [4, 4], o: 48, vel: 0.7 }, vc: { r: 'x---x---x---x---', d: [0, 4, 7, 4], o: 36, resetBar: true }, piano: { r: 'X-------x-------', v: 'open', o: 36 } } },
      Puente: { prog: [3, 4, 0, 0], parts: { pizz: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 4, 2, 4], o: 48, resetBar: true }, vc: { r: 'x-----------x---', d: [7, 4], o: 36 } } },
      Final: { prog: [5, 4, 0, 0], parts: { vln1: { r: LONG, d: [4], o: 60, vel: 0.6 }, vc: { r: LONG, o: 36, vel: 0.6 }, piano: { r: 'x-----------x---', v: 'open', o: 48, vel: 0.6 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Coro', 'Verso', 'Coro', 'Puente', 'Coro', 'Final'],
    words: { Verso: 'Una carta que nunca mandaste. Frases enteras, sin rimar a la fuerza.', Coro: 'La única frase que de verdad querías decir.' },
    record: 'Toca la línea del violín solista con tu teclado y añade vibrato nota a nota en el piano roll.',
  },
  {
    id: 'misterio', name: 'Misterio y terror', icon: 'ghost', color: '#9a7bff',
    desc: 'Caja de música, trémolos que se acercan y golpes que no esperas. Para historias que se cuentan a oscuras.',
    bpm: 84, key: 4, mode: 'harmonicMinor', swing: 0,
    tracks: [
      ['kick', 'kick', { name: 'Latido', ...rec('bateria-marcha', null, { sala: 1.4, tune: -8 }), mixer: HALL }], ['tom', 'tom', { name: 'Golpe lejano', ...rec('bateria-marcha', 'tom-suelo', { sala: 1.5, tune: -8 }), mixer: { reverb: 0.5 } }],
      ['box', 'bells', { name: 'Caja de música', preset: 'lib-caja-musica', mixer: { reverb: 0.4, delay: 0.2, pan: 0.2 } }], ['bow', 'bells', { name: 'Vibráfono con arco', preset: 'lib:vibrafono', synth: { art: 'arco' }, mixer: { reverb: 0.5 } }],
      ['trem', 'strings', { name: 'Trémolo', preset: 'lib-cuerdas-misterio', ...seat(-0.3, 0.45) }], ['pizz', 'strings', { name: 'Pizzicato', preset: 'lib:chelos', synth: { art: 'pizz' }, ...seat(0.3, 0.3) }], ['cb', 'bass', { name: 'Contrabajo', preset: 'lib:contrabajo', ...seat(0.4) }],
      ['bsn', 'lead', { name: 'Fagot', preset: 'lib:fagot', ...seat(0.2, 0.35) }], ['cl', 'lead', { name: 'Clarinete', preset: 'lib:clarinete', ...seat(-0.2, 0.35) }], ['piano', 'keys', { name: 'Piano grave', preset: 'lib:piano', mixer: { reverb: 0.4 } }], ['fog', 'pad', { name: 'Niebla', preset: 'nieblaAbismo', mixer: { reverb: 0.5 } }], ['vox', 'mic', { name: 'Narrador' }],
    ],
    patterns: {
      Intro: { prog: [0, 0, 5, 4], parts: { box: { r: 'x...x...x...x.x.', d: [0, 2, 4, 1, 2], o: 72, resetBar: true, vel: 0.8 }, fog: { r: LONG, o: 36 } } },
      Verso: { prog: [0, 5, 0, 4], drums: { kick: 'x..x............' }, parts: { pizz: { r: 'x.....x...x.....', d: [0, 4, 2], o: 36, resetBar: true }, bsn: { r: '....x-x-x---....', d: [0, 1, 2], o: 36, vel: 0.8, resetBar: true }, box: { r: 'x.......x.......', d: [4, 2], o: 72, vel: 0.6 }, trem: { r: LONG, d: [2], o: 60, vel: 0.45 } } },
      Pre: { prog: [1, 1, 4, 4], drums: { kick: 'x..x....x..x....', tom: `${'.'.repeat(56)}x...x...` }, parts: { trem: { r: LONG, v: 'triad', o: 60 }, cl: { r: 'x-x-x-x-x-x-x-x-', d: [0, 1], o: 48, vel: 0.6 }, cb: { r: LONG, o: 24 } } },
      Coro: { prog: [0, 5, 3, 4], drums: { kick: 'X.......X..x....', tom: 'X...............' }, parts: { piano: { r: 'X-----------x---', v: 'octave', o: 24 }, trem: { r: LONG, v: 'triad', o: 60 }, bow: { r: 'x-------x-------', d: [4, 6], o: 60 }, cb: { r: 'X-------X-------', o: 24 }, bsn: { r: 'x---x---x---x---', d: [0, 2, 1, 0], o: 36, resetBar: true }, box: { r: 'x.x.x.x.x.x.x.x.', d: [0, 2, 4, 7, 6, 4, 2, 1], o: 72, resetBar: true }, fog: { r: LONG, v: 'power', o: 36 } } },
      Puente: { prog: [0, 0, 0, 0], parts: { fog: { r: LONG, o: 36 }, bow: { r: '........x-------', d: [1], o: 72, vel: 0.6 } } },
      Final: { prog: [0, 0, 4, 0], drums: { tom: `${'.'.repeat(48)}X...............` }, parts: { box: { r: 'x.....x.....x...', d: [4, 2, 0], o: 72, vel: 0.6 }, piano: { r: `${'.'.repeat(48)}X---------------`, v: 'octave', o: 24 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Pre', 'Coro', 'Puente', 'Verso', 'Pre', 'Coro', 'Final'],
    words: { Intro: 'Primera frase del relato: algo cotidiano que está un poco mal.', Verso: 'Cuenta lo que pasó en orden, sin adelantar nada.', Puente: 'Silencio. Una sola frase.' },
    record: 'Graba la narración en «Narrador»: cerca del micro, despacio. La música baja si usas «Hacer hueco a».',
  },
  {
    id: 'aventura', name: 'Aventura fantástica', icon: 'star', color: '#7dd36f',
    desc: 'Flauta que explora, arpa, trompas heroicas y tambor de camino. Para mapas enormes y castillos lejanos.',
    bpm: 112, key: 7, mode: 'mixolydian', swing: 0,
    tracks: [
      ['snare', 'snare', { name: 'Tambor de camino', ...rec('bateria-marcha', null, { sala: 0.8 }), mixer: HALL }], ['kick', 'kick', { name: 'Bombo', ...rec('bateria-marcha', null, { sala: 1 }), mixer: HALL }], ['perc', 'perc', { name: 'Pandereta', ...rec('percusion-latina', 'pandereta'), mixer: { pan: 0.35, reverb: 0.2 } }], ['crash', 'crash', { name: 'Platos', ...rec('bateria-marcha'), mixer: HALL }],
      ['fl', 'lead', { name: 'Flauta', icon: 'flute', preset: 'lib:flauta', ...seat(-0.15, 0.36) }], ['oca', 'lead', { name: 'Ocarina', icon: 'flute', preset: 'lib:ocarina', ...seat(0.15, 0.4) }], ['ob', 'lead', { name: 'Oboe', preset: 'lib:oboe', ...seat(0.1) }], ['hn', 'lead', { name: 'Trompas', preset: 'lib-metales-anchos', ...seat(-0.25, 0.4) }], ['tpt', 'lead', { name: 'Trompetas', preset: 'lib:trompeta', ...seat(0.25) }],
      ['harp', 'keys', { name: 'Arpa', preset: 'lib:arpa', ...seat(-0.5, 0.36) }], ['glock', 'bells', { name: 'Glockenspiel', preset: 'lib:glockenspiel', ...seat(0.4, 0.36) }], ['pizz', 'strings', { name: 'Pizzicato', preset: 'lib:violas', synth: { art: 'pizz' }, ...seat(0.2, 0.28) }], ['str', 'strings', { name: 'Cuerdas', preset: 'lib-cuerdas-epicas', ...seat(-0.1) }], ['vc', 'strings', { name: 'Chelos', preset: 'lib:chelos', ...seat(0.4) }], ['cb', 'bass', { name: 'Contrabajos', preset: 'lib:contrabajo', ...seat(0.5) }], ['vox', 'mic', { name: 'Voz' }],
    ],
    patterns: {
      Intro: { prog: [0, 6, 3, 0], parts: { harp: { r: 'x-x-x-x-x-x-x-x-', d: [0, 2, 4, 7, 9, 7, 4, 2], o: 60, resetBar: true, vel: 0.7 }, oca: { r: '........x---x-x-', d: [4, 5, 6], o: 60, vel: 0.8 } } },
      Verso: { prog: [0, 6, 3, 0], drums: { snare: 'o..oo.o.o..oo.oo', perc: 'x.o.x.o.x.o.x.o.' }, parts: { fl: { r: 'x---x-x-x-----x-', d: [4, 5, 7, 6, 4], o: 72, resetBar: true }, pizz: { r: 'x...x...x...x...', v: 'triad', o: 48 }, vc: { r: 'x-------x-------', d: [0, 4], o: 36, vel: 0.7 }, harp: { r: 'x.......x.......', v: 'triad', o: 60, vel: 0.6 } } },
      Coro: { prog: [0, 3, 6, 0], drums: { kick: 'X.......X.....x.', snare: fill('X..xx.x.X..xx.xx', 'X..xx.x.xxxxxxxx'), perc: 'x.o.x.o.x.o.x.o.', crash: CRASH1 }, parts: { hn: { r: 'X-----x-X-----x-', d: [0, 4, 7, 6], o: 48, resetBar: true }, str: { r: 'x---x---x---x---', d: [4, 2, 4, 5], o: 60, resetBar: true }, tpt: { r: '........X-x-X---', d: [4, 5, 7], o: 60, resetBar: true }, vc: { r: 'X.x.X.x.X.x.X.x.', o: 36 }, cb: { r: 'X-------X-------', o: 24 }, glock: { r: 'x...x...x...x...', d: [7, 9, 11, 9], o: 72, vel: 0.7 }, fl: { r: 'x---x-x-x-----x-', d: [4, 5, 7, 6, 4], o: 72, resetBar: true } } },
      Puente: { prog: [5, 3, 1, 4], parts: { ob: { r: 'x-----x-x---x---', d: [4, 3, 2, 0], o: 60, resetBar: true }, str: { r: LONG, v: 'triad', o: 48, vel: 0.6 }, harp: { r: 'x-x-x-x-x-x-x-x-', d: [0, 4, 7, 9], o: 48, vel: 0.6 } } },
      Final: { prog: [0, 6, 3, 0], drums: { crash: `${'.'.repeat(48)}X...............` }, parts: { oca: { r: 'x---x-x-x-------', d: [4, 5, 7, 4], o: 60, resetBar: true }, harp: { r: 'x---x---x---x---', d: [0, 4, 7, 9], o: 48 }, str: { r: LONG, v: 'triad', o: 48, vel: 0.6 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Coro', 'Verso', 'Coro', 'Puente', 'Coro', 'Coro', 'Final'],
    words: { Verso: 'Describe el lugar como si nunca hubiera existido.', Coro: 'El nombre del sitio, o de quien lo busca.' },
    record: 'Prueba otra melodía de flauta con el teclado del ordenador: A S D F G son notas de la escala.',
  },
  {
    id: 'directo', name: 'Banda en directo', icon: 'guitar', color: '#ff7a59',
    desc: 'Batería de sala, bajo con púa, dos guitarras y órgano, todo grabado de verdad. Listo para cantar encima.',
    bpm: 126, key: 4, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', rec('bateria-oxido')], ['snare', 'snare', { ...rec('bateria-oxido', null, { sala: 0.6 }), mixer: { reverb: 0.08 } }], ['ghost', 'snare', { name: 'Notas fantasma', ...rec('bateria-oxido', null, { humanVel: 0.2 }) }], ['hat', 'hat', { ...rec('bateria-oxido', null, { humanVel: 0.2 }), mixer: { pan: -0.25 } }], ['openhat', 'openhat', { ...rec('bateria-oxido'), mixer: { pan: -0.25 } }], ['ride', 'ride', { ...rec('bateria-oxido'), mixer: { pan: 0.3 } }], ['crash', 'crash', rec('bateria-oxido')], ['tom', 'tom', { ...rec('bateria-oxido', 'tom-suelo'), mixer: { pan: 0.25 } }],
      ['bass', 'bass', { name: 'Bajo con púa', preset: 'lib:bajo-pua', fx: { drive: 0.2, comp: 0.3 } }], ['gtrL', 'guitar', { name: 'Guitarra izquierda', preset: 'lib-gtr-crujido', mixer: { pan: -0.8 } }], ['gtrR', 'guitar', { name: 'Guitarra derecha', preset: 'lib-gtr-crujido', synth: { lib: 'hueca-oscura' }, mixer: { pan: 0.8 } }], ['clean', 'guitar', { name: 'Guitarra limpia', preset: 'lib-gtr-cristal', mixer: { reverb: 0.25, delay: 0.18, pan: 0.25 } }], ['solo', 'guitar', { name: 'Solista', preset: 'lib-gtr-solista', mixer: { reverb: 0.25, delay: 0.25 } }], ['org', 'keys', { name: 'Órgano', preset: 'lib:organo', synth: { art: 'suave' }, mixer: { reverb: 0.15 } }],
      ['vox', 'mic', { name: 'Voz principal', fx: { comp: 0.45 } }], ['vox2', 'mic', { name: 'Coros' }],
    ],
    patterns: {
      Intro: { prog: [0, 5, 2, 6], drums: { hat: 'x.o.x.o.x.o.x.o.', kick: `${'.'.repeat(48)}....x...x.x.x.x.` }, parts: { clean: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true } } },
      Verso: { prog: [0, 5, 2, 6], drums: { kick: 'X.....x.x.......', snare: BACK, ghost: '.......o.o.....o', hat: 'X.o.x.o.X.o.x.o.' }, parts: { bass: { r: 'X-..x-x-x-..x-x-', d: [0, 0, 4, 0, 0, 2], o: 24, resetBar: true }, clean: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true } } },
      Pre: { prog: [3, 3, 6, 6], drums: { kick: 'X.......X.......', tom: 'x.x.x.x.x.x.x.x.', snare: `${'.'.repeat(48)}x...x...x.x.xxxx` }, parts: { bass: { r: 'x.x.x.x.x.x.x.x.', o: 24 }, gtrL: { r: LONG, v: 'power', o: 36 }, gtrR: { r: LONG, v: 'power', o: 48 }, org: { r: LONG, v: 'triad', o: 48 } } },
      Coro: { prog: [5, 2, 6, 0], drums: { kick: fill('X..x..x.X..x....', 'X..x..x.X.......'), snare: fill(BACK, '....X.......X.xx'), ride: 'x...x...x...x...', openhat: '..x...x...x...x.', crash: CRASH1, tom: fill('................', '..........x.x...') }, parts: { bass: { r: 'X.x.X.x.X.x.X.x.', o: 24 }, gtrL: { r: 'X--x--x-X--x--x-', v: 'power', o: 36 }, gtrR: { r: 'X--x--x-X--x--x-', v: 'power', o: 48 }, org: { r: LONG, v: 'triad', o: 48 } } },
      Puente: { prog: [3, 0, 3, 6], drums: { ride: 'x...x...x...x...', kick: 'X.........x.....' }, parts: { bass: { r: LONG, o: 24 }, solo: { r: 'x---x-x-x-----x-', d: [4, 5, 7, 6, 4], o: 60, resetBar: true }, org: { r: LONG, v: 'seventh', o: 48 } } },
      Final: { bars: 2, prog: [0, 0], drums: { kick: 'X...............................', crash: 'X...............................' }, parts: { gtrL: { r: 'X-----------------------........', v: 'power', o: 36 }, gtrR: { r: 'X-----------------------........', v: 'power', o: 48 }, bass: { r: 'X-----------------------........', o: 24 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Pre', 'Coro', 'Verso', 'Pre', 'Coro', 'Puente', 'Pre', 'Coro', 'Coro', 'Final'],
    words: { Verso: 'Algo concreto que pasó esta semana. Voz cercana.', Pre: 'Dos frases que aprieten.', Coro: 'Lo que gritarías desde un coche con las ventanillas bajadas.', Puente: 'La pregunta que nadie contesta.' },
    record: 'Quita las dos guitarras y graba la tuya: una toma a cada lado, sin copiar y pegar.',
  },
  {
    id: 'jazznoche', name: 'Jazz de madrugada', icon: 'lead', color: '#e8a37a',
    desc: 'Contrabajo que camina, escobillas, piano y un saxo que llega tarde a propósito.',
    bpm: 108, key: 10, mode: 'ionian', swing: 0.3,
    tracks: [
      ['ride', 'ride', { ...rec('bateria-estudio', null, { humanVel: 0.2, sala: 0.6 }), mixer: { pan: 0.3, reverb: 0.1 } }], ['hat', 'hat', { name: 'Charles con el pie', ...rec('bateria-estudio', 'hat-pie'), mixer: { pan: -0.25 } }], ['snare', 'snare', { name: 'Caja suave', ...rec('bateria-estudio', 'caja-apagada', { humanVel: 0.25 }) }], ['kick', 'kick', rec('bateria-estudio', null, { sala: 0.6 })],
      ['bass', 'bass', { name: 'Contrabajo', preset: 'lib:contrabajo-jazz' }], ['piano', 'keys', { name: 'Piano', preset: 'lib:piano', mixer: { pan: -0.25, reverb: 0.14 } }], ['gtr', 'guitar', { name: 'Guitarra de jazz', preset: 'lib:arpa-jazz', mixer: { pan: 0.35, reverb: 0.12 } }], ['sax', 'lead', { name: 'Saxo tenor', preset: 'lib-sax-noche', mixer: { reverb: 0.22, delay: 0.08 } }], ['tpt', 'lead', { name: 'Trompeta con sordina', preset: 'lib-trompeta-noche', mixer: { reverb: 0.28, pan: 0.15 } }], ['vibes', 'bells', { name: 'Vibráfono', preset: 'lib-vibes-sueno', mixer: { reverb: 0.25, pan: -0.35 } }], ['vox', 'mic', { name: 'Voz' }],
    ],
    patterns: {
      Intro: { prog: [1, 4, 0, 5], drums: { ride: 'x...x.x.x...x.x.', hat: '....x.......x...' }, parts: { bass: { r: 'x---x---x---x---', d: [0, 2, 4, 5], o: 24, resetBar: true }, piano: { r: '..x-....x--.....', v: 'seventh', o: 48, vel: 0.7 } } },
      Verso: { prog: [1, 4, 0, 5], drums: { ride: 'x...x.x.x...x.x.', hat: '....x.......x...', snare: '......o......o..', kick: 'o.......o.......' }, parts: { bass: { r: 'x---x---x---x---', d: [0, 2, 4, 6, 7, 4, 2, 1], o: 24 }, piano: { r: '..x-....x--...x-', v: 'seventh', o: 48, vel: 0.65 }, sax: { r: '..x-x---..x-x-x-', d: [4, 6, 5, 4, 2], o: 48, vel: 0.85 } } },
      Coro: { prog: [3, 4, 2, 5], drums: { ride: 'X...x.x.X...x.x.', hat: '....x.......x...', snare: '......x...o..x..', kick: 'x.....o.x.......' }, parts: { bass: { r: 'x---x---x---x---', d: [0, 2, 4, 5], o: 24, resetBar: true }, piano: { r: 'x--...x-..x-....', v: 'seventh', o: 48 }, sax: { r: 'x-----x-x---x---', d: [6, 7, 8, 4], o: 48, resetBar: true }, tpt: { r: 'x-----x-x---x---', d: [4, 5, 6, 2], o: 60, resetBar: true, vel: 0.75 } } },
      Puente: { prog: [5, 1, 4, 0], drums: { ride: 'x...x...x...x...', hat: '....x.......x...' }, parts: { bass: { r: 'x-------x-------', d: [0, 4], o: 24 }, vibes: { r: 'x..x..x.x..x..x.', d: [0, 2, 4, 6, 8, 6], o: 60, hold: true, resetBar: true }, gtr: { r: '....x-......x-..', v: 'seventh', o: 48, vel: 0.6 } } },
      Final: { prog: [1, 4, 0, 0], parts: { bass: { r: 'x-------x-------', d: [0, 4], o: 24 }, piano: { r: LONG, v: 'seventh', o: 48, vel: 0.6 }, sax: { r: 'x---x---x-------', d: [4, 2, 0], o: 48, resetBar: true, vel: 0.7 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Coro', 'Verso', 'Puente', 'Coro', 'Verso', 'Final'],
    words: { Verso: 'Un bar, alguien que ya no está y una excusa mala.', Coro: 'Cuatro notas largas con el mismo final.' },
    record: 'Improvisa sobre la rueda con el saxo: graba en vueltas y quédate con lo mejor de cada una.',
  },
  {
    id: 'sinfometal', name: 'Metal sinfónico', icon: 'flame', color: '#ff4d6d',
    desc: 'Muro de guitarras y orquesta en la misma habitación: doble bombo, violines furiosos, trompas y coro.',
    bpm: 148, key: 2, mode: 'harmonicMinor', swing: 0,
    tracks: [
      ['kick', 'kick', rec('bateria-salvaje', null, { humanTime: 2, drive: 0.2 })], ['snare', 'snare', { ...rec('bateria-salvaje', null, { humanTime: 2 }), mixer: { reverb: 0.1 } }], ['hat', 'hat', rec('bateria-salvaje')], ['ride', 'ride', { ...rec('bateria-salvaje', 'campana-ride'), mixer: { pan: 0.3 } }], ['crash', 'crash', rec('bateria-salvaje')], ['tom', 'tom', rec('bateria-salvaje', 'tom-suelo')],
      ['bass', 'bass', { name: 'Bajo de acero', preset: 'lib-bajo-metal', mixer: { duck: 0.15 } }], ['gtrL', 'guitar', { name: 'Muro izquierdo', preset: 'lib-gtr-muro', synth: { double: 0 }, mixer: { pan: -0.95 } }], ['gtrR', 'guitar', { name: 'Muro derecho', preset: 'lib-gtr-muro', synth: { double: 0, body: -2 }, mixer: { pan: 0.95 } }], ['solo', 'guitar', { name: 'Solista', preset: 'lib-gtr-solista', mixer: { reverb: 0.25, delay: 0.22 } }],
      ['vln', 'strings', { name: 'Violines', preset: 'lib-cuerdas-epicas', synth: { art: 'corto' }, ...seat(-0.35, 0.25) }], ['str', 'strings', { name: 'Cuerdas largas', preset: 'lib-cuerdas-epicas', ...seat(0.2, 0.3) }], ['hn', 'lead', { name: 'Trompas', preset: 'lib-metales-anchos', ...seat(0.1, 0.3) }], ['timp', 'lead', { name: 'Timbales', icon: 'tom', preset: 'lib:timbales', ...seat(0) }], ['choir', 'pad', { name: 'Coro', preset: 'nieblaCoro', mixer: { reverb: 0.4 } }], ['piano', 'keys', { name: 'Piano', preset: 'lib:piano', mixer: { reverb: 0.25 } }],
      ['vox', 'mic', { name: 'Voz limpia', fx: { comp: 0.5 } }], ['vox2', 'mic', { name: 'Gritos', fx: { comp: 0.6, drive: 0.2 } }],
    ],
    patterns: {
      Intro: { prog: [0, 5, 3, 4], parts: { piano: { r: 'x..x..x.x..x..x.', d: [0, 2, 4, 7, 4, 2], o: 48, resetBar: true, vel: 0.8 }, str: { r: LONG, v: 'triad', o: 48, vel: 0.6 } } },
      Verso: { prog: [0, 0, 5, 4], drums: { kick: 'X.xxX.xxX.xxX.xx', snare: BACK, hat: 'x...x...x...x...' }, parts: { bass: { r: 'X.xxX.xxX.xxX.xx', o: 24 }, gtrL: { r: 'X.xxX.xxX.xxX.X.', v: 'power', o: 36 }, gtrR: { r: 'X.xxX.xxX.xxX.X.', v: 'power', o: 36 }, vln: { r: 'x.x.x.x.x.x.x.x.', d: [7, 6, 4, 2], o: 60 } } },
      Pre: { prog: [5, 5, 4, 4], drums: { kick: 'X.......X.......', tom: 'x.x.x.x.x.x.x.x.', snare: `${'.'.repeat(48)}x.x.x.x.xxxxxxxx` }, parts: { bass: { r: LONG, o: 24 }, gtrL: { r: LONG, v: 'power', o: 36 }, gtrR: { r: LONG, v: 'power', o: 36 }, hn: { r: 'x-------x---x---', d: [0, 2, 4], o: 48 }, choir: { r: LONG, v: 'triad', o: 60 }, timp: { r: 'x...x...x.x.x.x.', o: 36 } } },
      Coro: { prog: [0, 5, 2, 4], drums: { kick: 'XxxxXxxxXxxxXxxx', snare: fill(BACK, '....X...X.X.XXXX'), ride: 'x.x.x.x.x.x.x.x.', crash: CRASH1 }, parts: { bass: { r: 'X.x.X.x.X.x.X.x.', o: 24 }, gtrL: { r: 'X-------X-------', v: 'power', o: 36 }, gtrR: { r: 'X-------X-------', v: 'power', o: 36 }, vln: { r: 'XoxoXoxoXoxoXoxo', d: [0, 2, 4, 7], o: 60 }, str: { r: 'X-----x-X---x---', d: [4, 5, 7, 4], o: 60, resetBar: true }, hn: { r: 'X-----x-X---x---', d: [4, 5, 7, 4], o: 48, resetBar: true }, choir: { r: LONG, v: 'triad', o: 60 }, timp: { r: 'X.......X.....x.', o: 36 } } },
      Puente: { prog: [3, 0, 3, 4], drums: { kick: 'X.........X.....', snare: '........X.......', crash: CRASH1 }, parts: { bass: { r: LONG, o: 24 }, gtrL: { r: LONG, v: 'power', o: 36 }, gtrR: { r: LONG, v: 'power', o: 36 }, solo: { r: 'x-x-x---x-x-x---', d: [7, 6, 4, 5, 4, 2], o: 60, resetBar: true }, str: { r: LONG, v: 'triad', o: 60 } } },
      Final: { bars: 2, prog: [0, 0], drums: { kick: 'X...............................', crash: 'X...............................' }, parts: { gtrL: { r: 'X-----------------------........', v: 'power', o: 36 }, gtrR: { r: 'X-----------------------........', v: 'power', o: 36 }, bass: { r: 'X-----------------------........', o: 24 }, hn: { r: 'X-----------------------........', v: 'triad', o: 48 }, str: { r: 'X-----------------------........', v: 'octave', o: 60 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Pre', 'Coro', 'Verso', 'Pre', 'Coro', 'Puente', 'Pre', 'Coro', 'Coro', 'Final'],
    words: { Verso: 'Imágenes grandes: tormenta, hierro, ceniza. Gritado o susurrado.', Coro: 'Voz limpia y notas largas sobre el coro.', Puente: 'Una promesa.' },
    record: 'Graba tu guitarra real en los dos muros y deja la orquesta como está: ahí cambia todo.',
  },
  {
    id: 'cinehibrido', name: 'Cine híbrido', icon: 'bolt', color: '#48e5c2',
    desc: 'Sintetizadores que laten debajo de una orquesta. Tráiler, ciencia ficción o la escena antes del final.',
    bpm: 100, key: 0, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', { name: 'Impacto', ...rec('bateria-marcha', null, { sala: 1.4, tune: -7, drive: 0.25 }), mixer: HALL }], ['tom', 'tom', { name: 'Tambores', ...rec('bateria-marcha', 'tom-suelo', { sala: 1.3 }), mixer: HALL }], ['hat', 'hat', { name: 'Reloj', ...rec('percusion-latina', 'bloque-alto'), mixer: { pan: 0.3, reverb: 0.2 } }], ['crash', 'crash', { ...rec('bateria-marcha'), mixer: HALL }],
      ['bass', 'bass', { name: 'Bajo que late', preset: 'graveRoto', mixer: { duck: 0.4 } }], ['pulse', 'arp', { name: 'Pulso', preset: 'neonPluck', mixer: { pan: -0.3, delay: 0.25, reverb: 0.2 } }], ['pad', 'pad', { name: 'Horizonte', preset: 'neonCielo', mixer: { reverb: 0.4 } }],
      ['vc', 'strings', { name: 'Chelos', preset: 'lib-ostinato', ...seat(0.3) }], ['str', 'strings', { name: 'Violines', preset: 'lib-cuerdas-epicas', ...seat(-0.25) }], ['cb', 'bass', { name: 'Contrabajos', preset: 'lib:contrabajo', ...seat(0.45) }], ['hn', 'lead', { name: 'Trompas', preset: 'lib-metales-anchos', ...seat(0, 0.4) }], ['tbn', 'lead', { name: 'Trombones', preset: 'lib:trombon', synth: { double: 0.8 }, ...seat(0.2) }], ['piano', 'keys', { name: 'Piano', preset: 'lib-piano-fieltro', mixer: { reverb: 0.4 } }], ['vox', 'mic', { name: 'Voz' }],
    ],
    patterns: {
      Intro: { prog: [0, 5, 2, 6], drums: { hat: 'x...x...x...x...' }, parts: { piano: { r: 'x-------x---x---', d: [4, 2, 0], o: 60, resetBar: true }, pad: { r: LONG, v: 'triad', o: 48, vel: 0.7 } } },
      Verso: { prog: [0, 5, 2, 6], drums: { hat: 'x...x...x...x...', kick: 'X...............' }, parts: { pulse: { r: 'x.x.x.x.x.x.x.x.', d: [0, 4, 7, 4], o: 48 }, bass: { r: LONG, o: 24 }, vc: { r: 'x..x..x.x..x..x.', d: [0, 0, 4], o: 36 }, piano: { r: 'x-------x---x---', d: [4, 2, 0], o: 60, resetBar: true } } },
      Pre: { prog: [3, 3, 6, 6], drums: { kick: 'X.......X.......', tom: `${'.'.repeat(32)}x...x...x...x...x.x.x.x.xxxxxxxx` }, parts: { pulse: { r: 'xxxxxxxxxxxxxxxx', d: [0, 4, 7, 4], o: 48 }, vc: { r: 'X.xxX.xxX.xxX.xx', o: 36 }, str: { r: LONG, v: 'octave', o: 60 }, bass: { r: 'X.x.X.x.X.x.X.x.', o: 24 } } },
      Coro: { prog: [0, 5, 2, 6], drums: { kick: 'X.....x.X.......', tom: '..x.x...x.x.x.x.', crash: CRASH1, hat: 'x.x.x.x.x.x.x.x.' }, parts: { hn: { r: 'X-------X---x---', d: [4, 7, 5], o: 48, resetBar: true }, tbn: { r: 'X-------........', v: 'power', o: 36 }, str: { r: 'x-------x---x---', d: [4, 7, 5], o: 60, resetBar: true }, vc: { r: 'X.xxX.xxX.xxX.xx', o: 36 }, cb: { r: LONG, o: 24 }, bass: { r: 'X.x.X.x.X.x.X.x.', o: 24 }, pulse: { r: 'xxxxxxxxxxxxxxxx', d: [0, 4, 7, 9], o: 60 }, pad: { r: LONG, v: 'triad', o: 60 } } },
      Puente: { prog: [5, 6, 0, 0], parts: { piano: { r: 'x-------x-------', v: 'open', o: 48 }, pad: { r: LONG, v: 'add9', o: 48 }, str: { r: LONG, d: [4], o: 72, vel: 0.5 } } },
      Final: { bars: 2, prog: [0, 0], drums: { kick: 'X...............................', crash: 'X...............................' }, parts: { tbn: { r: 'X-----------------------........', v: 'power', o: 36 }, cb: { r: 'X-----------------------........', o: 24 }, pad: { r: 'X-----------------------........', v: 'triad', o: 48 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Pre', 'Coro', 'Puente', 'Verso', 'Pre', 'Coro', 'Coro', 'Final'],
    words: { Verso: 'Una cuenta atrás. Frases de tres palabras.', Coro: 'Una vocal larga encima de las trompas.' },
    record: 'Deja solo piano y pulso, y decide tú en qué compás entra cada instrumento.',
  },
];
