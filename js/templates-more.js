// Nine more song starters. Same notation as templates.js: original parts, no quotes from any song.
const FOUR = 'X...x...X...x...';
const BACK = '....X.......X...';
const HALF = '........X.......';
const EIGHTHS = 'x.o.x.o.x.o.x.o.';
const OFFBEAT = '..x...x...x...x.';
const SIXTEENTHS = 'xoxoxoxoxoxoxoxo';
const DEMBOW = '...x..x....x..x.';
const CRASH1 = `X...............${'.'.repeat(48)}`;
const fill = (bar, last) => `${bar}${bar}${bar}${last}`;
const kit = (model, extra = {}) => ({ drumParams: { model, ...extra } });

export const MORE_TEMPLATES = [
  {
    id: 'altrock', name: 'Rock alternativo', icon: 'guitar', color: '#ff9b54',
    desc: 'Estrofa contenida con bajo y guitarra limpia. El coro abre dos guitarras saturadas y la batería entera.',
    bpm: 116, key: 4, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', kit('rock', { drive: 0.2, humanTime: 4, humanVel: 0.12 })], ['snare', 'snare', { ...kit('rock', { humanTime: 4, humanVel: 0.12 }), mixer: { reverb: 0.14 } }], ['hat', 'hat', kit('rock', { humanVel: 0.25, humanTime: 6 })], ['openhat', 'openhat', kit('rock')], ['crash', 'crash', kit('rock')], ['tom', 'tom', { ...kit('rock'), mixer: { reverb: 0.15 } }],
      ['bass', 'bass', { preset: 'graveDedos', fx: { drive: 0.35 } }], ['gtrL', 'guitar', { name: 'Guitarra izquierda', preset: 'guitarHigh', fx: { amp: 0.55 }, mixer: { pan: -0.85 } }], ['gtrR', 'guitar', { name: 'Guitarra derecha', preset: 'guitarHigh', synth: { detune: 9 }, fx: { amp: 0.55 }, mixer: { pan: 0.85 } }],
      ['clean', 'acoustic', { name: 'Guitarra limpia', preset: 'steel', fx: { chorus: 0.35 }, mixer: { reverb: 0.3, delay: 0.2 } }], ['solo', 'guitar', { name: 'Melodía', preset: 'guitarLead', mixer: { reverb: 0.3, delay: 0.25 } }], ['organ', 'keys', { name: 'Órgano', preset: 'pliegueOrgano', mixer: { pan: 0.2 } }],
      ['vox', 'mic', { name: 'Voz principal', fx: { comp: 0.45, drive: 0.08 } }], ['vox2', 'mic', { name: 'Coros' }],
    ],
    patterns: {
      Intro: { prog: [0, 5, 2, 6], drums: { hat: 'x...x...x...x...' }, parts: { clean: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true } } },
      Verso: { prog: [0, 5, 2, 6], drums: { kick: 'X......xX.......', snare: BACK, hat: EIGHTHS }, parts: { bass: { r: 'x.x.x.x.x.x.x.x.', o: 24 }, clean: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true } } },
      Pre: { prog: [3, 3, 6, 6], drums: { kick: 'X.......X.......', tom: 'x.x.x.x.x.x.x.x.', snare: `${'.'.repeat(48)}x...x...x.x.xxxx` }, parts: { bass: { r: 'x.x.x.x.x.x.x.x.', o: 24 }, gtrL: { r: 'mmmmmmmmmmmmmmmm', v: 'power', o: 36 }, gtrR: { r: 'mmmmmmmmmmmmmmmm', v: 'power', o: 36 }, organ: { r: 'x---------------', v: 'triad', o: 48 } } },
      Coro: { prog: [5, 2, 6, 0], drums: { kick: fill('X..x..x.X..x....', 'X..x..x.X.......'), snare: fill(BACK, '....X.......X.xx'), openhat: 'x...x...x...x...', crash: CRASH1, tom: fill('................', '..........x.x...') }, parts: { bass: { r: 'X.xxx.xxX.xxx.xx', o: 24 }, gtrL: { r: 'X-X-X--X-X-X-X--', v: 'power', o: 36 }, gtrR: { r: 'X-X-X--X-X-X-X--', v: 'power', o: 36 }, solo: { r: 'x-----x-x-----x-', d: [4, 5, 4, 2, 4, 2, 1, 2], o: 48 }, organ: { r: 'x---------------', v: 'open', o: 48 } } },
      Puente: { prog: [3, 0, 3, 6], drums: { kick: 'X...............', hat: 'x...x...x...x...', tom: `${'.'.repeat(56)}x.x.xxxx` }, parts: { clean: { r: 'x-------x-------', v: 'triad', o: 48 }, bass: { r: 'x---------------', o: 24 }, organ: { r: 'x---------------', v: 'add9', o: 48 } } },
      Final: { bars: 2, prog: [0, 0], drums: { kick: 'X...............................', crash: 'X...............................' }, parts: { gtrL: { r: 'X-------------------------------', v: 'power', o: 36 }, gtrR: { r: 'X-------------------------------', v: 'power', o: 36 }, bass: { r: 'X-------------------------------', o: 24 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Pre', 'Coro', 'Verso', 'Pre', 'Coro', 'Puente', 'Coro', 'Coro', 'Final'],
    words: { Verso: 'Algo concreto que ves desde la ventana. Voz cansada, casi sin vibrato.', Pre: 'Dos frases que aprieten los dientes.', Coro: 'Lo que no te atreves a decir en voz baja. Notas largas.', Puente: 'Todo se calla. Una pregunta.' },
    record: 'Si tienes la guitarra a mano, graba la tuya en estéreo: una toma a cada lado, sin copiar y pegar.',
  },
  {
    id: 'trap', name: 'Trap', icon: 'sub', color: '#a06bff',
    desc: '808 que desliza, charles nerviosos y una melodía fría en bucle. Mucho aire para la voz.',
    bpm: 142, key: 1, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', kit('trap', { drive: 0.25 })], ['snare', 'snare', { ...kit('trap'), mixer: { reverb: 0.12 } }], ['clap', 'clap', { ...kit('trap'), mixer: { reverb: 0.18 } }], ['hat', 'hat', kit('trap', { humanVel: 0.12 })], ['openhat', 'openhat', kit('trap')], ['rim', 'rim', { ...kit('trap'), mixer: { pan: 0.35, reverb: 0.2 } }],
      ['bass', 'bass', { name: '808', icon: 'sub', preset: 'graveDesliza', mixer: { duck: 0.4 } }], ['bells', 'bells', { name: 'Melodía fría', preset: 'prismaCampana', mixer: { reverb: 0.35, delay: 0.25 } }], ['flute', 'lead', { name: 'Flauta', icon: 'flute', preset: 'prismaFlauta', mixer: { reverb: 0.4, delay: 0.2 } }], ['pad', 'pad', { name: 'Coro lejano', icon: 'choir', preset: 'nieblaCoro', mixer: { duck: 0.3, reverb: 0.25 } }],
      ['vox', 'mic', { name: 'Voz principal', fx: { comp: 0.5 } }], ['vox2', 'mic', { name: 'Dobles y gritos' }],
    ],
    patterns: {
      Intro: { prog: [0, 0, 5, 4], parts: { bells: { r: 'x..x..x...x.x...', d: [0, 2, 4, 7, 4], o: 60, resetBar: true }, pad: { r: 'x---------------', v: 'triad', o: 48 } } },
      Coro: { prog: [0, 0, 5, 4], drums: { kick: 'X......x..x.....X..x......x.....', snare: HALF, clap: HALF, hat: 'x.x.x.x.x.x3x.x.x.x.x.x.x4x.x.6.', openhat: '..............x.................', rim: '.....x........x......x..........' }, parts: { bass: { r: 'X------x--x-----X--x------x-----', d: [0, 0, 7, 0, 0, 4], o: 24, hold: true }, bells: { r: 'x..x..x...x.x...', d: [0, 2, 4, 7, 4], o: 60, resetBar: true }, flute: { r: '....x-----x-----', d: [7, 6, 4, 5, 4, 2], abs: true, o: 60 }, pad: { r: 'x---------------', v: 'triad', o: 48 } } },
      Verso: { prog: [0, 0, 5, 4], drums: { kick: 'X.........x.....X......x........', snare: HALF, hat: 'x.x.x.x.x.x.x.3.x.x.x.x.x.x.4.x.' }, parts: { bass: { r: 'X---------x-----X------x--------', o: 24, hold: true }, bells: { r: 'x.....x.....x...', d: [0, 4, 2], o: 60, resetBar: true } } },
      Puente: { prog: [5, 4, 3, 4], drums: { rim: 'x..x..x...x.....', clap: `${'.'.repeat(56)}x.x.xxxx` }, parts: { pad: { r: 'x---------------', v: 'seventh', o: 48 }, flute: { r: 'x-----x---x-----', d: [4, 5, 7, 4, 2, 4], abs: true, o: 60 } } },
      Final: { prog: [0, 0, 5, 4], drums: { hat: 'x...x...x...x...' }, parts: { bells: { r: 'x..x..x...x.x...', d: [0, 2, 4, 7, 4], o: 60, resetBar: true } } },
    },
    song: ['Intro', 'Coro', 'Verso', 'Verso', 'Coro', 'Verso', 'Puente', 'Coro', 'Final'],
    words: { Coro: 'Cuatro palabras que se repitan. El hueco también es ritmo.', Verso: 'Barras cortas con la rima al final y un detalle de tu barrio.', Puente: 'Baja la guardia dos líneas.' },
    record: 'Graba una pista principal seca y otra de gritos sueltos solo en los finales de barra.',
  },
  {
    id: 'reggaeton', name: 'Reguetón', icon: 'conga', color: '#ffc14d',
    desc: 'Dembow bien marcado, sub que empuja y pailas de playa. Coro para corear a la primera.',
    bpm: 94, key: 9, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', kit('urbano', { drive: 0.2 })], ['snare', 'snare', kit('urbano')], ['clap', 'clap', { ...kit('urbano'), mixer: { reverb: 0.12 } }], ['hat', 'hat', kit('urbano')], ['perc', 'perc', { ...kit('urbano'), mixer: { pan: 0.3 } }], ['rim', 'rim', { ...kit('urbano'), mixer: { pan: -0.3 } }],
      ['bass', 'bass', { name: 'Sub', icon: 'sub', preset: 'graveDembow', mixer: { duck: 0.45 } }], ['pailas', 'arp', { name: 'Pailas', icon: 'steelpan', preset: 'maderaPailas', mixer: { reverb: 0.2, delay: 0.18 } }], ['keys', 'keys', { name: 'Acordes', preset: 'neonAcorde', mixer: { duck: 0.4 } }], ['gtr', 'acoustic', { name: 'Guitarra de nailon', preset: 'nylon', mixer: { reverb: 0.2 } }], ['lead', 'lead', { name: 'Gancho', preset: 'pliegueVocal', mixer: { delay: 0.25, reverb: 0.2 } }],
      ['vox', 'mic', { name: 'Voz principal', fx: { comp: 0.5 } }], ['vox2', 'mic', { name: 'Coros y respuestas' }],
    ],
    patterns: {
      Intro: { prog: [0, 5, 2, 6], parts: { gtr: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true }, pailas: { r: '........x.x.x...', d: [4, 2, 0], o: 60 } } },
      Verso: { prog: [0, 5, 2, 6], drums: { kick: FOUR, snare: DEMBOW, hat: EIGHTHS }, parts: { bass: { r: 'X-----x-X---x---', d: [0, 0, 0, 4], o: 24 }, gtr: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true } } },
      Pre: { prog: [3, 4, 5, 6], drums: { clap: 'x...x...x...x...', perc: SIXTEENTHS, snare: `${'.'.repeat(48)}x..x..x.x.x.xxxx` }, parts: { keys: { r: 'x-------x-------', v: 'triad', o: 48 }, gtr: { r: 'x-------x-------', v: 'triad', o: 48 } } },
      Coro: { prog: [5, 6, 0, 0], drums: { kick: FOUR, snare: DEMBOW, clap: '....x.......x...', hat: EIGHTHS, perc: SIXTEENTHS, rim: '..x..x....x..x..' }, parts: { bass: { r: 'X-----x-X---x---', d: [0, 0, 0, 4], o: 24 }, pailas: { r: 'x..x..x.x..x.x..', d: [4, 2, 4, 5, 4, 2, 0], o: 60 }, keys: { r: 'x..x..x...x..x..', v: 'triad', o: 48 }, lead: { r: 'x--x--x-........', d: [4, 5, 4, 2, 4, 2], o: 60 } } },
      Puente: { prog: [3, 5, 0, 4], drums: { rim: 'x..x..x...x..x..' }, parts: { gtr: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true }, bass: { r: 'x---------------', o: 24 } } },
      Final: { prog: [0, 5, 0, 0], drums: { snare: DEMBOW }, parts: { pailas: { r: 'x..x..x.x.......', d: [4, 2, 4, 0], o: 60 }, bass: { r: 'x---------------', o: 24 } } },
    },
    song: ['Intro', 'Verso', 'Pre', 'Coro', 'Verso', 'Pre', 'Coro', 'Puente', 'Coro', 'Coro', 'Final'],
    words: { Verso: 'Una escena de noche con calor: quién, dónde, qué suena de fondo.', Pre: 'Frases que se acortan. La última se queda colgada.', Coro: 'Seis u ocho sílabas por línea, con el acento en el dembow.', Puente: 'Solo guitarra y voz cerca.' },
    record: 'Canta relajado, un pelo por detrás del ritmo. Deja huecos para que contesten los coros.',
  },
  {
    id: 'poprock', name: 'Pop rock', icon: 'acoustic', color: '#ff8fab',
    desc: 'Acústica que empuja, piano y un coro luminoso con guitarras abiertas. Para cantar en grupo.',
    bpm: 124, key: 7, mode: 'ionian', swing: 0,
    tracks: [
      ['kick', 'kick', kit('rock', { humanTime: 3 })], ['snare', 'snare', { ...kit('rock', { humanTime: 3 }), mixer: { reverb: 0.16 } }], ['clap', 'clap', { mixer: { reverb: 0.2 } }], ['hat', 'hat', kit('rock', { humanVel: 0.22 })], ['openhat', 'openhat', kit('rock')], ['crash', 'crash', kit('rock')], ['tambourine', 'perc', { name: 'Pandereta', icon: 'tambourine', mixer: { pan: 0.25 } }],
      ['bass', 'bass', { preset: 'graveDedos' }], ['ac', 'acoustic', { name: 'Acústica', preset: 'steel', mixer: { pan: -0.3 } }], ['piano', 'keys', { name: 'Piano', icon: 'piano', preset: 'piano', mixer: { reverb: 0.15, pan: 0.2 } }], ['gtr', 'guitar', { name: 'Guitarra eléctrica', preset: 'guitarHigh', fx: { amp: 0.42 }, mixer: { pan: 0.55 } }], ['strings', 'strings', { name: 'Cuerdas', preset: 'nieblaCuerdas', mixer: { reverb: 0.2 } }], ['lead', 'lead', { name: 'Gancho', preset: 'neonHimno', mixer: { delay: 0.2, reverb: 0.2 } }],
      ['vox', 'mic', { name: 'Voz principal', fx: { comp: 0.45 } }], ['vox2', 'mic', { name: 'Coros en grupo' }],
    ],
    patterns: {
      Intro: { prog: [0, 4, 5, 3], drums: { tambourine: EIGHTHS }, parts: { ac: { r: 'X.xxX.xxX.xxX.xx', v: 'triad', o: 48, vel: 0.85 } } },
      Verso: { prog: [0, 4, 5, 3], drums: { kick: 'X.......X.x.....', snare: BACK, hat: EIGHTHS }, parts: { bass: { r: 'x---x---x---x-x-', o: 24 }, ac: { r: 'x..xx.x.x..xx.x.', v: 'triad', o: 48, vel: 0.8 }, piano: { r: 'x-------x-------', v: 'add9', o: 48, vel: 0.75 } } },
      Pre: { prog: [1, 3, 4, 4], drums: { kick: FOUR, clap: BACK, snare: `${'.'.repeat(48)}x.x.x.x.xxxxxxxx` }, parts: { bass: { r: 'x.x.x.x.x.x.x.x.', o: 24 }, piano: { r: 'x...x...x...x...', v: 'triad', o: 60 }, strings: { r: 'x---------------', v: 'triad', o: 48 } } },
      Coro: { prog: [3, 4, 5, 0], drums: { kick: 'X.....x.X.x.....', snare: fill(BACK, '....X.......X.xx'), clap: BACK, openhat: 'x...x...x...x...', crash: CRASH1, tambourine: SIXTEENTHS }, parts: { bass: { r: 'X-x-x-x-X-x-x-x-', o: 24 }, ac: { r: 'X.xxX.xxX.xxX.xx', v: 'triad', o: 48, vel: 0.85 }, gtr: { r: 'X-------X---X---', v: 'power', o: 36 }, piano: { r: 'x..x..x.x..x..x.', v: 'triad', o: 60 }, strings: { r: 'x---------------', v: 'open', o: 48 }, lead: { r: 'x---x-x-x-------', d: [4, 4, 5, 4, 2, 4, 5, 7], o: 60 } } },
      Puente: { prog: [5, 3, 0, 4], drums: { kick: 'X...............', clap: '....x.......x...' }, parts: { piano: { r: 'x-------x-------', v: 'open', o: 48 }, strings: { r: 'x---------------', v: 'add9', o: 48 }, bass: { r: 'x---------------', o: 24 } } },
      Final: { prog: [0, 4, 3, 0], parts: { ac: { r: 'x-------x-------', v: 'triad', o: 48, vel: 0.8 }, piano: { r: 'x---------------', v: 'open', o: 48 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Pre', 'Coro', 'Verso', 'Pre', 'Coro', 'Puente', 'Coro', 'Coro', 'Final'],
    words: { Verso: 'Cuéntalo como a un amigo: un sitio, una hora, una decisión.', Pre: 'La pregunta que lo cambia todo.', Coro: 'Una frase que se pueda gritar con los brazos en alto.', Puente: 'Qué aprendiste, en una línea.' },
    record: 'En el coro graba tres veces la misma línea desde distintos puntos de la habitación: suena a grupo.',
  },
  {
    id: 'pop', name: 'Pop', icon: 'synth', color: '#8fd3ff',
    desc: 'Limpio y directo: bajo que baila, acordes brillantes y un gancho que se queda.',
    bpm: 112, key: 2, mode: 'ionian', swing: 0,
    tracks: [
      ['kick', 'kick', kit('club')], ['snare', 'snare', { ...kit('club'), mixer: { reverb: 0.12 } }], ['clap', 'clap', { ...kit('club'), mixer: { reverb: 0.15 } }], ['hat', 'hat', kit('club')], ['openhat', 'openhat', kit('club')], ['snap', 'rim', { name: 'Chasquido', icon: 'snap', mixer: { reverb: 0.2 } }],
      ['bass', 'bass', { preset: 'prismaBajo', mixer: { duck: 0.4 } }], ['keys', 'keys', { name: 'Acordes', icon: 'synth', preset: 'neonAcorde', mixer: { duck: 0.45 } }], ['ep', 'keys', { name: 'Piano de cristal', preset: 'prismaTeclas', mixer: { reverb: 0.2 } }], ['pluck', 'arp', { preset: 'pliegueDigital', mixer: { delay: 0.3, reverb: 0.15 } }], ['lead', 'lead', { name: 'Gancho', preset: 'pliegueVocal', mixer: { delay: 0.2, reverb: 0.25 } }], ['pad', 'pad', { preset: 'neonCielo', mixer: { duck: 0.45 } }],
      ['vox', 'mic', { name: 'Voz principal', fx: { comp: 0.5 } }], ['vox2', 'mic', { name: 'Armonías' }],
    ],
    patterns: {
      Intro: { prog: [5, 3, 0, 4], drums: { snap: BACK }, parts: { ep: { r: 'x--x--x---x-----', v: 'triad', o: 60 } } },
      Verso: { prog: [5, 3, 0, 4], drums: { kick: 'X.....x.X.......', snap: BACK, hat: EIGHTHS }, parts: { bass: { r: 'X--x--x-....x-x-', o: 24 }, ep: { r: 'x--x--x---x-----', v: 'triad', o: 60, vel: 0.85 } } },
      Pre: { prog: [1, 3, 5, 4], drums: { clap: BACK, hat: SIXTEENTHS, snare: `${'.'.repeat(48)}x...x...x.x.xxxx` }, parts: { pad: { r: 'x---------------', v: 'triad', o: 48 }, ep: { r: 'x---x---x---x---', v: 'add9', o: 60 }, bass: { r: 'x---------------', o: 24 } } },
      Coro: { prog: [3, 4, 5, 0], drums: { kick: FOUR, snare: BACK, clap: BACK, openhat: OFFBEAT, hat: SIXTEENTHS }, parts: { bass: { r: 'X.xx.xx.X.xx.xxx', d: [0, 0, 7, 0, 7], o: 24 }, keys: { r: 'x..x..x...x..x..', v: 'triad', o: 60 }, pluck: { r: SIXTEENTHS, d: [0, 2, 4, 7, 4, 2], o: 60 }, lead: { r: 'x-x-x---x-x---x-', d: [4, 5, 4, 2, 4, 1, 2, 4], o: 60 }, pad: { r: 'x---------------', v: 'seventh', o: 48 } } },
      Puente: { prog: [1, 5, 3, 4], drums: { snap: BACK, kick: 'X...............' }, parts: { ep: { r: 'x-------x-------', v: 'seventh', o: 48 }, lead: { r: '....x-x-x-------', d: [4, 2, 1, 2, 0, 1], o: 60 }, pad: { r: 'x---------------', v: 'add9', o: 48 } } },
      Final: { prog: [5, 3, 0, 0], drums: { snap: BACK }, parts: { ep: { r: 'x--x--x---x-----', v: 'triad', o: 60 } } },
    },
    song: ['Intro', 'Verso', 'Pre', 'Coro', 'Verso', 'Pre', 'Coro', 'Puente', 'Coro', 'Coro', 'Final'],
    words: { Verso: 'Un detalle pequeño que lo diga todo: una llamada, unas llaves, un ascensor.', Pre: 'Sube medio tono de emoción en cada línea.', Coro: 'El título al principio y al final. Que quepa en un mensaje.', Puente: 'Dale la vuelta a la historia.' },
    record: 'Dobla el coro y añade una armonía una tercera por encima, más baja de volumen.',
  },
  {
    id: 'house', name: 'House y techno', icon: 'drummachine', color: '#5dffb0',
    desc: 'Bombo sin descanso, bajo en contratiempo y un acorde que respira. Todo entra y sale por capas.',
    bpm: 125, key: 5, mode: 'dorian', swing: 0.06,
    tracks: [
      ['kick', 'kick', kit('club', { drive: 0.15 })], ['clap', 'clap', { ...kit('club'), mixer: { reverb: 0.18 } }], ['hat', 'hat', kit('club')], ['openhat', 'openhat', kit('club')], ['perc', 'perc', { ...kit('club'), mixer: { pan: 0.35 } }], ['conga', 'tom', { name: 'Congas', icon: 'conga', drumParams: { model: 'club', tune: 7, decay: 0.6 }, mixer: { pan: -0.3, reverb: 0.12 } }], ['ride', 'ride'],
      ['bass', 'bass', { preset: 'neonBajo', mixer: { duck: 0.6 } }], ['organ', 'keys', { name: 'Órgano', icon: 'organ', preset: 'pliegueOrgano', mixer: { duck: 0.35, delay: 0.2 } }], ['stab', 'lead', { name: 'Golpes de acorde', preset: 'neonPluck', mixer: { delay: 0.35, reverb: 0.25 } }], ['pad', 'pad', { preset: 'pliegueNube', mixer: { duck: 0.6 } }],
      ['vox', 'mic', { name: 'Voz', mixer: { delay: 0.25, reverb: 0.2 } }],
    ],
    patterns: {
      Intro: { bars: 8, prog: [0, 3, 0, 4], drums: { kick: FOUR, perc: SIXTEENTHS, hat: `${'.'.repeat(64)}${'..x...x...x...x.'.repeat(4)}` } },
      Groove: { bars: 8, prog: [0, 3, 0, 4], drums: { kick: FOUR, clap: BACK, openhat: OFFBEAT, perc: SIXTEENTHS, conga: '...x..x....x..xx' }, parts: { bass: { r: '..x.x.x...x.x.xx', d: [0, 0, 4, 0, 6], o: 24 }, organ: { r: '...x..x.....x...', v: 'seventh', o: 48 } } },
      Subida: { prog: [3, 3, 4, 4], drums: { clap: `${BACK}${BACK}x...x...x...x...x.x.x.x.xxxxxxxx`, hat: SIXTEENTHS }, parts: { pad: { r: 'x---------------', v: 'seventh', o: 48 }, stab: { r: 'x..x..x..x..x.x.', v: 'triad', o: 60 } } },
      Drop: { bars: 8, prog: [0, 3, 0, 4], drums: { kick: FOUR, clap: BACK, openhat: OFFBEAT, hat: SIXTEENTHS, ride: 'x...x...x...x...', conga: '...x..x....x..xx' }, parts: { bass: { r: '..x.x.x...x.x.xx', d: [0, 0, 4, 0, 6], o: 24 }, stab: { r: 'x..x..x...x..x..', v: 'triad', o: 60 }, organ: { r: '...x..x.....x...', v: 'seventh', o: 48 }, pad: { r: 'x---------------', v: 'seventh', o: 48 } } },
      Respiro: { bars: 8, prog: [0, 3, 0, 4], drums: { perc: SIXTEENTHS }, parts: { pad: { r: 'x---------------', v: 'add9', o: 48 }, organ: { r: 'x-------x-------', v: 'seventh', o: 48 } } },
      Final: { bars: 8, prog: [0, 0, 0, 0], drums: { kick: FOUR, perc: SIXTEENTHS } },
    },
    song: ['Intro', 'Groove', 'Subida', 'Drop', 'Respiro', 'Subida', 'Drop', 'Final'],
    words: { Groove: 'Una frase suelta, dicha más que cantada. Repítela y cámbiale una palabra.', Respiro: 'Aquí la voz puede quedarse sola.' },
    record: 'Una sola frase buena vale por diez. Grábala con eco y córtala en trozos.',
  },
  {
    id: 'dnb', name: 'Drum & bass', icon: 'bolt', color: '#ffe14d',
    desc: 'Batería a 174 que corre y acordes que flotan a la mitad. Bajo grave con movimiento.',
    bpm: 174, key: 10, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', kit('club', { drive: 0.25 })], ['snare', 'snare', { ...kit('club', { tune: 2 }), mixer: { reverb: 0.1 } }], ['hat', 'hat', kit('club', { humanVel: 0.2 })], ['ride', 'ride'], ['crash', 'crash'], ['ghost', 'snare', { name: 'Caja fantasma', drumParams: { model: 'lofi', tune: 3 } }],
      ['bass', 'bass', { preset: 'reese', mixer: { duck: 0.45 } }], ['sub', 'bass', { name: 'Sub', icon: 'sub', preset: 'graveDembow', mixer: { duck: 0.5 } }], ['ep', 'keys', { name: 'Piano de cristal', preset: 'prismaTeclas', mixer: { reverb: 0.35, delay: 0.2 } }], ['pad', 'pad', { preset: 'nieblaCristal', mixer: { duck: 0.35 } }], ['lead', 'lead', { name: 'Señal', preset: 'neonSucio', mixer: { delay: 0.3 } }],
      ['vox', 'mic', { name: 'Voz', mixer: { reverb: 0.3, delay: 0.2 } }],
    ],
    patterns: {
      Intro: { prog: [0, 5, 2, 6], drums: { hat: 'x...x...x...x...' }, parts: { ep: { r: 'x-----x---x-----', v: 'seventh', o: 48 }, pad: { r: 'x---------------', v: 'triad', o: 48 } } },
      Verso: { prog: [0, 5, 2, 6], drums: { kick: 'X.........x.....', snare: BACK, hat: EIGHTHS, ghost: '.......o.o.....o' }, parts: { sub: { r: 'x---------x-----', o: 24 }, ep: { r: 'x-----x---x-----', v: 'seventh', o: 48 } } },
      Subida: { prog: [3, 3, 4, 4], drums: { snare: `${'x...............'.repeat(2)}x...x...x...x...x.x.x.x.xxxxxxxx` }, parts: { pad: { r: 'x---------------', v: 'triad', o: 48 }, lead: { r: 'x.x.x.x.x.x.x.x.', o: 60 } } },
      Drop: { prog: [0, 0, 5, 6], drums: { kick: 'X.........x.....X..x......x.....', snare: BACK, hat: SIXTEENTHS, ride: 'x...x...x...x...', crash: CRASH1, ghost: '.......o.o.....o' }, parts: { bass: { r: 'X--x--x-..x--x--', d: [0, 0, 4, 0, 6], o: 24 }, sub: { r: 'x-------x-------', o: 24 }, lead: { r: '....x..x..x.....', d: [4, 7, 6], o: 60 }, pad: { r: 'x---------------', v: 'triad', o: 48 } } },
      Respiro: { prog: [5, 2, 6, 0], parts: { ep: { r: 'x-----x---x-----', v: 'add9', o: 48 }, pad: { r: 'x---------------', v: 'open', o: 48 } } },
      Final: { prog: [0, 5, 0, 0], drums: { hat: 'x...x...x...x...' }, parts: { ep: { r: 'x---------------', v: 'seventh', o: 48 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Subida', 'Drop', 'Drop', 'Respiro', 'Subida', 'Drop', 'Drop', 'Final'],
    words: { Verso: 'Canta a la mitad de la velocidad de la batería: notas largas.', Respiro: 'La única frase que quieres que recuerden.' },
    record: 'Canta como si fuera una balada a 87. El contraste con la batería hace el trabajo.',
  },
  {
    id: 'lofi', name: 'Lo-fi', icon: 'cassette', color: '#e8b98a',
    desc: 'Piano de madrugada, batería gastada y ruido de cinta. Perfecto para hablar bajito.',
    bpm: 80, key: 5, mode: 'dorian', swing: 0.28,
    tracks: [
      ['kick', 'kick', kit('lofi', { humanTime: 8 })], ['snare', 'snare', kit('lofi', { humanTime: 10 })], ['hat', 'hat', { ...kit('lofi', { humanTime: 8, humanVel: 0.3, tone: 0.25 }) }], ['rim', 'rim', { mixer: { pan: 0.3, reverb: 0.2 } }],
      ['bass', 'bass', { preset: 'graveDedos', mixer: { duck: 0.25 } }], ['ep', 'keys', { name: 'Piano de cinta', icon: 'cassette', preset: 'prismaTeclas', fx: { crush: 0.18, filterType: 'lowpass', filterFreq: 3200, chorus: 0.35 }, mixer: { reverb: 0.2 } }], ['vibes', 'bells', { name: 'Vibráfono', icon: 'marimba', preset: 'maderaVibrafono', mixer: { reverb: 0.35, delay: 0.25, pan: 0.25 } }], ['gtr', 'acoustic', { name: 'Guitarra', preset: 'nylon', fx: { filterType: 'lowpass', filterFreq: 3800 }, mixer: { reverb: 0.25, pan: -0.25 } }], ['pad', 'pad', { name: 'Aire', preset: 'nieblaAire' }],
      ['vox', 'mic', { name: 'Voz baja', fx: { comp: 0.4 }, mixer: { reverb: 0.15 } }],
    ],
    patterns: {
      Intro: { prog: [1, 4, 0, 5], parts: { ep: { r: 'x-----x---x-----', v: 'seventh', o: 48, vel: 0.8 }, pad: { r: 'x---------------', v: 'triad', o: 60 } } },
      Verso: { prog: [1, 4, 0, 5], drums: { kick: 'X......x..x.....', snare: BACK, hat: EIGHTHS, rim: '..............x.' }, parts: { bass: { r: 'x-----x-..x-x---', d: [0, 0, 4, 0], o: 24 }, ep: { r: 'x-----x---x-----', v: 'seventh', o: 48, vel: 0.8 } } },
      Coro: { prog: [3, 4, 0, 0], drums: { kick: 'X......x..x.....', snare: BACK, hat: EIGHTHS, rim: '...x..........x.' }, parts: { bass: { r: 'x-----x-..x-x---', d: [0, 0, 4, 0], o: 24 }, ep: { r: 'x-----x---x-----', v: 'seventh', o: 48, vel: 0.8 }, vibes: { r: '..x-x---x-....x-', d: [4, 6, 4, 2, 1, 2, 4], o: 60 }, gtr: { r: 'x..x..x.x..x..x.', d: [0, 4, 6, 9, 6, 4], o: 48, hold: true, resetBar: true }, pad: { r: 'x---------------', v: 'triad', o: 60 } } },
      Puente: { prog: [2, 1, 3, 4], parts: { ep: { r: 'x-------x-------', v: 'seventh', o: 48 }, vibes: { r: 'x---x---x-------', d: [2, 4, 6], o: 60 } } },
      Final: { prog: [1, 4, 0, 0], parts: { ep: { r: 'x-----x---x-----', v: 'seventh', o: 48, vel: 0.7 }, pad: { r: 'x---------------', v: 'triad', o: 60 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Coro', 'Verso', 'Coro', 'Puente', 'Coro', 'Final'],
    words: { Verso: 'Habla, no cantes. Como un mensaje de voz a las dos de la mañana.', Coro: 'Dos notas bastan. Tarareadas también valen.', Puente: 'Silencio, o una frase leída.' },
    record: 'Graba cerca y flojo, sin quitar los ruidos de la habitación: aquí suman.',
  },
  {
    id: 'ambient', name: 'Ambient y cine', icon: 'choir', color: '#7ff0e0',
    desc: 'Sin prisa ni batería al principio. Capas que amanecen, campanas lejanas y un final que se abre.',
    bpm: 72, key: 2, mode: 'lydian', swing: 0,
    tracks: [
      ['tom', 'tom', { name: 'Tambor grave', drumParams: { model: 'acoustic', tune: -7, decay: 1.8 }, mixer: { reverb: 0.5 } }], ['crash', 'crash', { mixer: { reverb: 0.5 } }], ['perc', 'perc', { mixer: { reverb: 0.4, pan: 0.4 } }],
      ['bass', 'bass', { name: 'Fondo', preset: 'graveLargo', synth: { punch: 0, attack: 0.2 }, mixer: { reverb: 0.15 } }], ['air', 'pad', { name: 'Aire', preset: 'nieblaAire', mixer: { reverb: 0.4 } }], ['strings', 'strings', { name: 'Cuerdas de cine', preset: 'nieblaCuerdas', mixer: { reverb: 0.35 } }], ['glass', 'pad', { name: 'Aurora', preset: 'nieblaCristal', mixer: { reverb: 0.5 } }], ['bells', 'bells', { name: 'Copas de vidrio', preset: 'maderaVidrio', mixer: { reverb: 0.55, delay: 0.4 } }], ['piano', 'keys', { name: 'Piano', icon: 'piano', preset: 'piano', mixer: { reverb: 0.5, delay: 0.2 } }],
      ['vox', 'mic', { name: 'Voz lejana', mixer: { reverb: 0.7, delay: 0.3 } }],
    ],
    master: { reverbSize: 5, reverbDecay: 2 },
    patterns: {
      Alba: { prog: [0, 1, 0, 4], parts: { air: { r: 'x---------------', v: 'triad', o: 60 }, bells: { r: 'x.......x.......', d: [4, 7, 2, 9, 4, 1, 7, 2], o: 60, hold: true } } },
      Camino: { prog: [0, 1, 5, 4], drums: { perc: 'x...x...x...x...' }, parts: { glass: { r: 'x---------------', v: 'add9', o: 48 }, piano: { r: 'x..x..x.x.......', d: [0, 4, 7, 9], o: 48, hold: true, resetBar: true }, bass: { r: 'x---------------', o: 24 } } },
      Luz: { prog: [5, 3, 0, 4], drums: { tom: 'X.......x.x.....', crash: CRASH1, perc: EIGHTHS }, parts: { strings: { r: 'x---------------', v: 'open', o: 48 }, glass: { r: 'x---------------', v: 'triad', o: 60 }, piano: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true }, bells: { r: 'x-----x---x-----', d: [7, 6, 4, 5, 4, 2], o: 60 }, bass: { r: 'x---------------', o: 24 } } },
      Noche: { prog: [0, 1, 0, 1], parts: { air: { r: 'x---------------', v: 'open', o: 48 }, piano: { r: 'x-------x-------', v: 'open', o: 48, vel: 0.7 } } },
    },
    song: ['Alba', 'Alba', 'Camino', 'Camino', 'Luz', 'Noche', 'Camino', 'Luz', 'Luz', 'Alba'],
    words: { Camino: 'Una línea por acorde. Deja que la reverb termine la frase.', Luz: 'Vocales largas, sin palabras si hace falta.' },
    record: 'Graba susurros y tarareos, estíralos y ponlos al revés: se convierten en paisaje.',
  },
];
