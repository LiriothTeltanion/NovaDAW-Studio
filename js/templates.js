// Song starters: two dozen original arrangements written for this app. Each one describes a style
// (tempo, structure, instruments, typical rhythms) and leaves the voice and the words to the author.
import { writePart } from './compose.js';
import { setTrackPreset } from './genres.js';
import { createEmptyProject, editSteps, emptyPattern, layoutSong, makeTrack, MAX_STEPS, normalizeProject, STEPS_PER_BAR } from './project.js';
import { uid } from './util.js';
import { MORE_TEMPLATES } from './templates-more.js';
import { LIVE_TEMPLATES } from './templates-live.js';
import { CATALOG } from './library/bank.js';
import { TEMPLATE_LEVELS } from './template-levels.js';
import { wearTemplate } from './template-wear.js';

const VEL = { X: 1, x: 0.8, o: 0.5, 2: 0.7, 3: 0.7, 4: 0.65, 6: 0.6 };

// Common drum bars, one character per 16th. Digits are rolls: 3 = three hits in one step.
const FOUR = 'X...x...X...x...';
const BACK = '....X.......X...';
const HALF = '........X.......';
const EIGHTHS = 'x.o.x.o.x.o.x.o.';
const OFFBEAT = '..x...x...x...x.';
const SIXTEENTHS = 'xoxoxoxoxoxoxoxo';
const CRASH1 = `X...............${'.'.repeat(48)}`;
const RUN = 'xxxxxxxxxxxxxxxx';

/** Same part for all four bars except the last, which gets a fill. */
const fill = (bar, last) => `${bar}${bar}${bar}${last}`;

export const TEMPLATES = [
  {
    id: 'altpop', name: 'Alt-pop con rap', icon: 'keys', color: '#ff8a5c',
    desc: 'Piano nervioso y batería de banda. Las estrofas se rapean casi a solas con el bajo y el coro se abre para cantar a pleno pulmón.',
    bpm: 98, key: 5, mode: 'aeolian', swing: 0.06,
    tracks: [
      ['kick', 'kick', { drumParams: { model: 'acoustic', drive: 0.15 } }], ['snare', 'snare', { drumParams: { model: 'acoustic' }, mixer: { reverb: 0.12 } }], ['clap', 'clap', { mixer: { reverb: 0.2 } }],
      ['hat', 'hat', { drumParams: { model: 'acoustic', humanVel: 0.25, humanTime: 5 } }], ['crash', 'crash'], ['tom', 'tom'],
      ['bass', 'bass', { preset: 'subPluck', mixer: { duck: 0.35 }, fx: { drive: 0.25 } }], ['piano', 'keys', { name: 'Piano', preset: 'piano', mixer: { reverb: 0.18 } }],
      ['uke', 'acoustic', { name: 'Ukelele', preset: 'nylon', synth: { octave: 1 }, mixer: { pan: 0.3 } }], ['lead', 'lead', { preset: 'pliegueVocal', mixer: { reverb: 0.2, delay: 0.15 } }], ['pad', 'pad', { preset: 'nieblaCoro', mixer: { duck: 0.3 } }],
      ['vox', 'mic', { name: 'Voz principal' }], ['vox2', 'mic', { name: 'Coros' }],
    ],
    levels: { kick: 0.63, snare: 0.68, clap: 0.46, hat: 0.73, crash: 0.32, tom: 0.58, bass: 0.31, piano: 0.34, uke: 0.19, lead: 0.45, pad: 0.25 },
    patterns: {
      Intro: { prog: [0, 5, 2, 6], parts: { piano: [{ r: 'X..x..x.x..x..x.', v: 'triad', o: 48 }], uke: { r: '....x.x.....x.x.', v: 'triad', o: 48, vel: 0.7 } } },
      Verso: { prog: [0, 5, 2, 6], drums: { kick: 'X.....x...x.....', snare: BACK, hat: EIGHTHS }, parts: { bass: { r: 'X--...x-..x-....', o: 24 }, piano: { r: 'x...x...x...x...', v: 'triad', o: 48, vel: 0.75 } } },
      Pre: { prog: [3, 5, 6, 6], drums: { kick: FOUR, snare: '................................x...x...x...x...x.x.x.x.xxxxxxxx' }, parts: { bass: { r: 'x.x.x.x.x.x.x.x.', o: 24 }, piano: { r: 'X-------x-------', v: 'add9', o: 48 }, pad: { r: 'x---------------', v: 'triad', o: 48 } } },
      Coro: { prog: [5, 2, 6, 0], drums: { kick: fill('X..x..x.X..x....', 'X..x..x.X.......'), snare: fill(BACK, '....X.......X.xx'), clap: BACK, hat: SIXTEENTHS, crash: CRASH1, tom: fill('................', '..........x.x...') }, parts: { bass: { r: 'X-.x-.x-X-.x-.x-', o: 24 }, piano: { r: 'X..x..x.X..x..x.', v: 'triad', o: 60 }, lead: { r: 'x--x--x-x-----x-', d: [4, 3, 2, 1, 2, 0], o: 60 }, pad: { r: 'x---------------', v: 'seventh', o: 48 }, uke: { r: 'x.xxx.xxx.xxx.xx', v: 'triad', o: 48, vel: 0.6 } } },
      Puente: { prog: [3, 0, 6, 5], drums: { kick: 'X...............', clap: '............x...' }, parts: { piano: { r: 'x-------x-------', v: 'open', o: 48, vel: 0.7 }, pad: { r: 'x---------------', v: 'add9', o: 48 } } },
      Final: { prog: [0, 5, 0, 0], parts: { piano: { r: 'x---------------', v: 'open', o: 48, vel: 0.7 } } },
    },
    song: ['Intro', 'Verso', 'Verso', 'Pre', 'Coro', 'Verso', 'Pre', 'Coro', 'Puente', 'Coro', 'Final'],
    words: { Verso: 'Rapea bajito, como contándoselo a alguien en el autobús. Frases cortas con la rima al final del compás.', Pre: 'Dos frases que suban: la duda antes de saltar.', Coro: 'Una idea sola, con vocales abiertas (a, o) en las notas largas.', Puente: 'La verdad sin adornos. Casi hablado.' },
    record: 'Graba el rap seco y cerca del micro. En el coro dobla la voz dos veces y abre una a cada lado.',
  },
  {
    id: 'surreal', name: 'Indie surreal', icon: 'whistle', color: '#ffd166',
    desc: 'Bajo saltarín, órgano barato y silbidos. Suena a broma hasta que la letra se pone seria.',
    bpm: 122, key: 2, mode: 'mixolydian', swing: 0.1,
    tracks: [
      ['kick', 'kick', { drumParams: { model: 'acoustic' } }], ['snare', 'snare', { drumParams: { model: 'acoustic', tune: 2 } }], ['clap', 'clap', { mixer: { pan: -0.2, reverb: 0.15 } }], ['perc', 'perc', { mixer: { pan: 0.35 } }], ['cowbell', 'cowbell', { mixer: { pan: -0.35 } }], ['crash', 'crash'],
      ['bass', 'bass', { preset: 'subPluck', fx: { drive: 0.4 } }], ['gtr', 'acoustic', { name: 'Guitarra rasgada', preset: 'steel', mixer: { pan: -0.35 } }],
      ['organ', 'keys', { name: 'Órgano barato', preset: 'organ', mixer: { pan: 0.3 }, fx: { chorus: 0.5 } }], ['toy', 'lead', { name: 'Teclado de juguete', preset: 'toy', fx: { crush: 0.35 } }], ['whistle', 'lead', { name: 'Silbido', preset: 'whistle', icon: 'whistle', mixer: { reverb: 0.35 } }],
      ['vox', 'mic', { name: 'Voz principal', fx: { drive: 0.12 } }], ['vox2', 'mic', { name: 'Gritos y ruidos' }],
    ],
    levels: { kick: 0.9, snare: 0.67, clap: 0.51, perc: 0.46, cowbell: 0.38, crash: 0.32, bass: 0.26, gtr: 0.14, organ: 0.3, toy: 0.42, whistle: 0.44 },
    patterns: {
      Intro: { prog: [0, 0, 6, 3], drums: { cowbell: 'x..x..x...x.x...' }, parts: { whistle: { r: 'x-x-x---..x-x---', d: [4, 5, 4, 2, 1, 0, 2, 4], abs: true, o: 60 }, bass: { r: 'x..x..x.x...x...', o: 36 } } },
      Verso: { prog: [0, 0, 6, 3], drums: { kick: 'X.....x.X.......', snare: BACK, perc: SIXTEENTHS }, parts: { bass: { r: 'X.xx..x.X.x.x.x.', d: [0, 0, 4, 7, 0, 4, 6, 7, 4], o: 24, resetBar: true }, gtr: { r: '..x...x...x...xx', v: 'triad', o: 48 } } },
      Coro: { prog: [3, 0, 6, 0], drums: { kick: FOUR, snare: BACK, clap: 'x..x..x.....x...', cowbell: '..x...x...x...x.', perc: SIXTEENTHS, crash: CRASH1 }, parts: { bass: { r: 'X.x.X.x.X.x.X.x.', d: [0, 7], o: 24 }, gtr: { r: 'X.xxX.xxX.xxX.xx', v: 'triad', o: 48 }, organ: { r: 'x-------x-------', v: 'triad', o: 60 }, toy: { r: 'x.x.x-x...x.x---', d: [4, 4, 5, 4, 2, 1], o: 60 } } },
      Parón: { bars: 2, prog: [0, 6], drums: { kick: 'X...............................', cowbell: '................x...x...x...x...' }, parts: { organ: { r: 'x-----------....', v: 'seventh', o: 48 } } },
      Puente: { prog: [6, 3, 6, 4], drums: { perc: EIGHTHS, clap: '....x..x....x...' }, parts: { organ: { r: 'x---------------', v: 'add9', o: 48 }, whistle: { r: '....x-x-x-------', d: [2, 3, 4], o: 60 }, bass: { r: 'x-------....x-x-', o: 24 } } },
      Final: { prog: [0, 0, 0, 0], drums: { kick: 'X...............................................................' }, parts: { whistle: { r: 'x-x-x---..x-x-------------------................................', d: [4, 5, 4, 2, 0], abs: true, o: 60 } } },
    },
    song: ['Intro', 'Verso', 'Coro', 'Parón', 'Verso', 'Coro', 'Puente', 'Parón', 'Coro', 'Final'],
    words: { Verso: 'Cuenta algo absurdo con la cara muy seria: un objeto que habla, un trabajo imposible.', Coro: 'La frase más tonta que sea verdad. Repítela hasta que duela.', Puente: 'Aquí se cae el disfraz: una línea honesta.' },
    record: 'Prueba tomas exageradas, casi de dibujos. Quédate con la segunda más rara.',
  },
  {
    id: 'emorap', name: 'Emo-rap melódico', icon: 'acoustic', color: '#7b8cff',
    desc: 'Guitarra limpia en bucle, 808 largo y charles que tiemblan. Mucho hueco para una voz pegada al oído.',
    bpm: 144, key: 8, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', { drumParams: { model: 'trap', drive: 0.2 } }], ['snare', 'snare', { drumParams: { model: 'trap' }, mixer: { reverb: 0.15 } }], ['clap', 'clap', { mixer: { reverb: 0.25 } }], ['hat', 'hat', { drumParams: { model: 'trap', humanVel: 0.15 } }], ['openhat', 'openhat', { drumParams: { model: 'trap' } }], ['perc', 'perc', { mixer: { pan: 0.4 } }],
      ['bass', 'bass', { name: '808', preset: 'graveLargo', mixer: { duck: 0.5 } }], ['gtr', 'acoustic', { name: 'Guitarra limpia', preset: 'steel', fx: { chorus: 0.35, filterType: 'highpass', filterFreq: 160 }, mixer: { reverb: 0.35 } }],
      ['bells', 'bells', { preset: 'prismaCampana', mixer: { pan: -0.3 } }], ['pad', 'pad', { preset: 'padGlass', mixer: { duck: 0.25 } }],
      ['vox', 'mic', { name: 'Voz principal', fx: { comp: 0.4 } }], ['vox2', 'mic', { name: 'Dobles y coros' }],
    ],
    levels: { kick: 0.52, snare: 0.66, clap: 0.43, hat: 0.42, openhat: 0.28, perc: 0.62, bass: 1.02, gtr: 0.55, bells: 0.41, pad: 0.22 },
    patterns: {
      Intro: { prog: [5, 6, 0, 0], parts: { gtr: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true }, pad: { r: 'x---------------', v: 'add9', o: 48, vel: 0.7 } } },
      Verso: { prog: [5, 6, 0, 0], drums: { kick: 'X.........x.....X..x............', snare: HALF, hat: 'x.x.x.x.x.x.x.x.x.x.x3x.x.x.x.4.' }, parts: { bass: { r: 'X---------x-----X--x------------', o: 24 }, gtr: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true } } },
      Coro: { prog: [5, 6, 0, 2], drums: { kick: 'X.....x...x.....X..x..x.........', snare: HALF, clap: HALF, hat: 'xoxoxoxox3xoxoxoxoxoxoxox.4.xo6.', openhat: '..............x.................', perc: '...x......x.....' }, parts: { bass: { r: 'X-----x---x-----X--x--x---------', o: 24 }, gtr: { r: 'x..x..x.x..x..x.', d: [0, 4, 7, 9, 7, 4], o: 48, hold: true, resetBar: true }, bells: { r: 'x-----x-----x---', d: [4, 2, 1, 4, 5, 4], o: 60 }, pad: { r: 'x---------------', v: 'add9', o: 48 } } },
      Puente: { prog: [3, 5, 0, 0], drums: { clap: `${'.'.repeat(56)}x.x.xxxx` }, parts: { gtr: { r: 'x-------x-------', v: 'triad', o: 48 }, pad: { r: 'x---------------', v: 'seventh', o: 48 } } },
      Final: { prog: [5, 6, 0, 0], parts: { gtr: { r: 'x..x..x.x.......', d: [0, 4, 7, 9], o: 48, hold: true, resetBar: true } } },
    },
    song: ['Intro', 'Coro', 'Verso', 'Verso', 'Coro', 'Verso', 'Puente', 'Coro', 'Final'],
    words: { Coro: 'Lo que le dirías si contestara. Melodía corta que se repite con un cambio al final.', Verso: 'Detalles pequeños y concretos: la hora, la calle, el mensaje sin abrir.', Puente: 'Solo guitarra y tú.' },
    record: 'Micro a un palmo y voz floja. Dobla solo los finales de frase.',
  },
  {
    id: 'electronicore', name: 'Electronicore', icon: 'lead', color: '#3ef0ff',
    desc: 'Fiesta trance que choca contra un muro de guitarras. Estrofa de baile, coro enorme y un breakdown sin piedad.',
    bpm: 150, key: 4, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', { drumParams: { model: 'metal', drive: 0.35 } }], ['snare', 'snare', { drumParams: { model: 'metal' }, mixer: { reverb: 0.1 } }], ['clap', 'clap'], ['hat', 'hat', { drumParams: { model: 'metal' } }], ['openhat', 'openhat', { drumParams: { model: 'metal' } }], ['crash', 'crash'],
      ['bass', 'bass', { preset: 'chug' }], ['gtrL', 'guitar', { name: 'Guitarra izquierda', preset: 'guitarHigh', mixer: { pan: -0.85 } }], ['gtrR', 'guitar', { name: 'Guitarra derecha', preset: 'guitarHigh', synth: { detune: 9 }, mixer: { pan: 0.85 } }],
      ['lead', 'lead', { name: 'Lead trance', preset: 'neonHimno', mixer: { duck: 0.45, delay: 0.25 } }], ['arp', 'arp', { preset: 'neonPluck', mixer: { duck: 0.4 } }], ['pad', 'pad', { preset: 'strings', mixer: { duck: 0.3 } }],
      ['vox', 'mic', { name: 'Voz limpia', fx: { comp: 0.45 } }], ['vox2', 'mic', { name: 'Voz rasgada', fx: { comp: 0.6, drive: 0.15 } }],
    ],
    levels: { kick: 0.43, snare: 0.62, openhat: 0.27, crash: 0.32, bass: 1.04, gtrL: 0.54, gtrR: 0.55, lead: 0.57, pad: 0.28, clap: 0.41, arp: 0.24, hat: 0.62 },
    patterns: {
      Intro: { prog: [0, 5, 2, 6], drums: { kick: `${'.'.repeat(48)}x...x...x.x.xxxx`, snare: `${'.'.repeat(48)}x...x...x.x.xxxx` }, parts: { lead: { r: 'x..x..x.x.x..x..', d: [0, 2, 4, 7, 6, 4, 2], o: 60, resetBar: true }, pad: { r: 'x---------------', v: 'triad', o: 48 } } },
      Riff: { prog: [0, 0, 5, 6], drums: { kick: 'XxxX..xxX.xxX..x', snare: BACK, hat: 'x...x...x...x...', crash: CRASH1 }, parts: { gtrL: { r: 'XmmX..mmX.mmX--.', v: 'power', o: 36 }, gtrR: { r: 'XmmX..mmX.mmX--.', v: 'power', o: 36 }, bass: { r: 'XxxX..xxX.xxX--.', o: 24 }, lead: { r: 'x..x..x.x.x..x..', d: [0, 2, 4, 7, 6, 4, 2], o: 60, resetBar: true } } },
      Verso: { prog: [0, 5, 2, 6], drums: { kick: FOUR, clap: BACK, openhat: OFFBEAT, hat: SIXTEENTHS }, parts: { bass: { r: '..x...x...x...x.', o: 24 }, arp: { r: 'x.xx.xx.x.xx.xx.', d: [0, 2, 4, 7, 4, 2], o: 60 } } },
      Coro: { prog: [5, 2, 6, 0], drums: { kick: 'X.x.X.xxX.x.X.xx', snare: BACK, openhat: 'x...x...x...x...', crash: CRASH1 }, parts: { gtrL: { r: 'X-------X-------', v: 'power', o: 36 }, gtrR: { r: 'X-------X-------', v: 'power', o: 36 }, bass: { r: 'x.x.x.x.x.x.x.x.', o: 24 }, lead: { r: 'x--x--x-x---x-x-', d: [4, 4, 5, 4, 2, 1], o: 60 }, pad: { r: 'x---------------', v: 'triad', o: 60 } } },
      Breakdown: { prog: [0, 0, 0, 1], drums: { kick: 'X..x..X...x.X...', snare: HALF, crash: 'X.......x.......' }, parts: { gtrL: { r: 'X..m..X...m.X--.', v: 'power', o: 24 }, gtrR: { r: 'X..m..X...m.X--.', v: 'power', o: 24 }, bass: { r: 'X..x..X...x.X--.', o: 24 }, lead: { r: 'x...............x.......x.x.....', d: [7, 8, 7], abs: true, o: 60, vel: 0.7 } } },
      Final: { bars: 2, prog: [0, 0], drums: { kick: 'X...............................', crash: 'X...............................' }, parts: { gtrL: { r: 'X-------------------------------', v: 'power', o: 36 }, gtrR: { r: 'X-------------------------------', v: 'power', o: 36 }, bass: { r: 'X-------------------------------', o: 24 } } },
    },
    song: ['Intro', 'Riff', 'Verso', 'Coro', 'Riff', 'Verso', 'Coro', 'Breakdown', 'Coro', 'Final'],
    words: { Verso: 'Frases de discoteca con doble fondo. Ritmo antes que significado.', Coro: 'Himno: seis u ocho sílabas que pueda gritar un estadio.', Breakdown: 'Una sola frase gritada justo antes del golpe.' },
    record: 'La voz limpia en el coro va doblada. Para la rasgada, pocas tomas y con descanso: si pica, para.',
  },
  {
    id: 'djent', name: 'Metalcore y djent', icon: 'guitar', color: '#ff5d7a',
    desc: 'Riffs rotos sobre un charles que no se inmuta, coro melódico y silencio usado como un instrumento más.',
    bpm: 132, key: 1, mode: 'phrygian', swing: 0,
    tracks: [
      ['kick', 'kick', { drumParams: { model: 'metal', drive: 0.4 } }], ['snare', 'snare', { drumParams: { model: 'metal' }, mixer: { reverb: 0.14 } }], ['hat', 'hat', { drumParams: { model: 'metal' } }], ['ride', 'ride'], ['crash', 'crash'], ['tom', 'tom', { drumParams: { tune: -3 } }],
      ['bass', 'bass', { preset: 'chug' }], ['gtrL', 'guitar', { name: 'Guitarra izquierda', preset: 'guitarHigh', fx: { amp: 0.78 }, mixer: { pan: -0.9 } }], ['gtrR', 'guitar', { name: 'Guitarra derecha', preset: 'guitarHigh', synth: { detune: 8 }, fx: { amp: 0.78 }, mixer: { pan: 0.9 } }],
      ['clean', 'acoustic', { name: 'Guitarra limpia', preset: 'steel', fx: { chorus: 0.4 }, mixer: { reverb: 0.45, delay: 0.35 } }], ['solo', 'guitar', { name: 'Melodía', preset: 'guitarLead', mixer: { reverb: 0.35, delay: 0.3 } }], ['pad', 'pad', { preset: 'padDark' }],
      ['vox', 'mic', { name: 'Voz limpia', fx: { comp: 0.45 } }], ['vox2', 'mic', { name: 'Voz rasgada', fx: { comp: 0.6 } }],
    ],
    levels: { kick: 0.49, snare: 0.73, crash: 0.25, bass: 0.97, gtrL: 0.52, gtrR: 0.54, solo: 0.43, pad: 0.22, hat: 0.82, ride: 0.5, tom: 0.55, clean: 0.44 },
    patterns: {
      Intro: { prog: [0, 0, 5, 1], parts: { clean: { r: 'x..x..x..x..x.x.', d: [0, 4, 7, 8, 7, 4], o: 48, hold: true, resetBar: true }, pad: { r: 'x---------------', v: 'open', o: 36 } } },
      Riff: { prog: [0, 0, 0, 1], drums: { kick: 'X..x..X.x..X..x.X.x..X..x..X.x..', snare: HALF, ride: 'x...x...x...x...', crash: CRASH1 }, parts: { gtrL: { r: 'X..m..X.m..X..m.X.m..X..m..X.m..', v: 'power', o: 36 }, gtrR: { r: 'X..m..X.m..X..m.X.m..X..m..X.m..', v: 'power', o: 36 }, bass: { r: 'X..x..X.x..X..x.X.x..X..x..X.x..', o: 24 } } },
      Verso: { prog: [0, 0, 1, 0], drums: { kick: 'X.xx..x...x.X...', snare: HALF, hat: 'x...x...x...x...' }, parts: { gtrL: { r: 'X.mm..m...m.X-..', v: 'power', o: 36 }, bass: { r: 'X.xx..x...x.X-..', o: 24 }, clean: { r: '....x.......x.x.', d: [7, 8, 7, 5], o: 48, hold: true } } },
      Coro: { prog: [5, 2, 6, 0], drums: { kick: 'X.x.X.x.X.x.X.xx', snare: BACK, crash: 'x...x...x...x...' }, parts: { gtrL: { r: 'X-------X---X---', v: 'power', o: 36 }, gtrR: { r: 'X-------X---X---', v: 'power', o: 36 }, bass: { r: 'x-x-x-x-x-x-x-x-', o: 24 }, solo: { r: 'x-----x-x---x---', d: [4, 5, 4, 2, 4, 2, 1, 0], o: 48 }, pad: { r: 'x---------------', v: 'triad', o: 48 } } },
      Breakdown: { prog: [0, 0, 0, 0], drums: { kick: 'X.....X..x......X..x..X.........', snare: HALF, crash: 'X.......x.......', tom: `${'.'.repeat(56)}x.x.x.x.` }, parts: { gtrL: { r: 'X--...X--m......X--m..X---------', d: [0, 0, 0, 1, 0, 0], v: 'power', o: 24 }, gtrR: { r: 'X--...X--m......X--m..X---------', d: [0, 0, 0, 1, 0, 0], v: 'power', o: 24 }, bass: { r: 'X--...X--x......X--x..X---------', d: [0, 0, 0, 1, 0, 0], o: 24 } } },
      Final: { prog: [0, 0, 5, 1], parts: { clean: { r: 'x..x..x..x..x.x.', d: [0, 4, 7, 8, 7, 4], o: 48, hold: true, resetBar: true } } },
    },
    song: ['Intro', 'Riff', 'Verso', 'Coro', 'Riff', 'Verso', 'Coro', 'Breakdown', 'Coro', 'Final'],
    words: { Verso: 'Palabras cortas y duras que caigan con los golpes del bombo.', Coro: 'La herida, cantada limpia y sostenida.', Breakdown: 'Una palabra. El silencio hace el resto.' },
    record: 'Puedes cambiar las guitarras por las tuyas: graba en «Guitarra» con tu interfaz de audio y silencia las sintéticas.',
  },
  {
    id: 'blackgaze', name: 'Blackgaze', icon: 'pad', color: '#b18cff',
    desc: 'Del rugido a la luz. Trémolos y ráfagas de batería que se deshacen en un claro de guitarras limpias.',
    bpm: 164, key: 6, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', { drumParams: { model: 'metal', drive: 0.2 } }], ['snare', 'snare', { drumParams: { model: 'acoustic' }, mixer: { reverb: 0.3 } }], ['ride', 'ride', { mixer: { reverb: 0.15 } }], ['crash', 'crash', { mixer: { reverb: 0.2 } }], ['tom', 'tom', { mixer: { reverb: 0.25 } }],
      ['bass', 'bass', { preset: 'reese', fx: { drive: 0.3 } }], ['gtrL', 'guitar', { name: 'Trémolo izquierda', preset: 'guitarHigh', fx: { amp: 0.6, chorus: 0.3 }, mixer: { pan: -0.8, reverb: 0.45 } }], ['gtrR', 'guitar', { name: 'Trémolo derecha', preset: 'guitarHigh', synth: { detune: 11 }, fx: { amp: 0.6, chorus: 0.3 }, mixer: { pan: 0.8, reverb: 0.45 } }],
      ['clean', 'acoustic', { name: 'Guitarra limpia', preset: 'steel', fx: { chorus: 0.5 }, mixer: { reverb: 0.6, delay: 0.4 } }], ['solo', 'guitar', { name: 'Melodía alta', preset: 'guitarLead', mixer: { reverb: 0.6, delay: 0.35 } }], ['pad', 'pad', { name: 'Niebla', preset: 'nieblaAire', mixer: { reverb: 0.7 } }],
      ['vox', 'mic', { name: 'Voz lejana', mixer: { reverb: 0.6 }, fx: { comp: 0.5 } }],
    ],
    master: { reverbSize: 4.5, reverbDecay: 2.2 },
    levels: { kick: 0.22, snare: 0.58, ride: 0.32, crash: 0.31, bass: 0.18, gtrL: 0.5, gtrR: 0.58, solo: 0.5, pad: 0.28, tom: 0.53, clean: 0.58 },
    patterns: {
      Amanecer: { prog: [5, 2, 0, 6], parts: { clean: { r: 'x..x..x..x..x...', d: [0, 4, 7, 9, 7], o: 48, hold: true, resetBar: true }, pad: { r: 'x---------------', v: 'add9', o: 48 } } },
      Tormenta: { prog: [0, 5, 2, 6], drums: { kick: 'X.x.X.x.X.x.X.x.', snare: '.x.x.x.x.x.x.x.x', ride: 'x.x.x.x.x.x.x.x.', crash: CRASH1 }, parts: { gtrL: { r: RUN, v: 'octave', o: 48 }, gtrR: { r: RUN, d: [4], o: 48 }, bass: { r: 'x---x---x---x---', o: 24 }, solo: { r: 'x-------x---x---', d: [4, 2, 1, 0, 2, 4], o: 60 } } },
      Verso: { prog: [0, 0, 5, 6], drums: { kick: 'X.......X.x.....', snare: BACK, ride: EIGHTHS }, parts: { gtrL: { r: 'X-------X-------', v: 'power', o: 36 }, gtrR: { r: 'X-------X-------', v: 'power', o: 36 }, bass: { r: 'x-------x-------', o: 24 }, clean: { r: 'x..x..x..x..x...', d: [7, 9, 11, 9, 7], o: 48, hold: true, resetBar: true } } },
      Claro: { prog: [5, 2, 6, 0], drums: { ride: 'x...x...x...x...', kick: 'x...............', tom: `${'.'.repeat(48)}..x...x...x.x.x.` }, parts: { clean: { r: 'x-------x-------', v: 'add9', o: 48 }, pad: { r: 'x---------------', v: 'seventh', o: 48 }, bass: { r: 'x---------------', o: 24 } } },
      Luz: { prog: [5, 2, 6, 0], drums: { kick: 'XxxxXxxxXxxxXxxx', snare: BACK, crash: 'x.......x.......', ride: 'x.x.x.x.x.x.x.x.' }, parts: { gtrL: { r: RUN, v: 'octave', o: 48 }, gtrR: { r: RUN, d: [2], o: 60 }, bass: { r: 'x---x---x---x---', o: 24 }, solo: { r: 'x---x---x-------', d: [4, 5, 7, 7, 5, 4], o: 60 }, pad: { r: 'x---------------', v: 'triad', o: 60 } } },
      Niebla: { prog: [5, 2, 0, 0], parts: { clean: { r: 'x..x..x..x..x...', d: [0, 4, 7, 9, 7], o: 48, hold: true, resetBar: true }, pad: { r: 'x---------------', v: 'add9', o: 48 } } },
    },
    song: ['Amanecer', 'Tormenta', 'Tormenta', 'Verso', 'Tormenta', 'Claro', 'Claro', 'Luz', 'Luz', 'Niebla'],
    words: { Tormenta: 'Versos largos que apenas se entienden. La voz es un instrumento más.', Verso: 'Paisajes: niebla, carretera, una casa vacía.', Claro: 'Susurro o silencio.', Luz: 'Una línea que mire hacia arriba.' },
    record: 'Graba la voz lejos del micro o baja su volumen: debe salir de dentro del muro.',
  },
  {
    id: 'synthwave', name: 'Synthwave', icon: 'arp', color: '#ff7ab8',
    desc: 'Autopista de noche: bajo en semicorcheas, caja con eco de estadio y un lead que canta.',
    bpm: 104, key: 0, mode: 'aeolian', swing: 0,
    tracks: [
      ['kick', 'kick', { drumParams: { model: 'retro80' } }], ['snare', 'snare', { drumParams: { model: 'retro80' }, mixer: { reverb: 0.25 } }], ['hat', 'hat', { mixer: { pan: 0.15 } }], ['openhat', 'openhat'], ['tom', 'tom', { drumParams: { model: 'retro80' }, mixer: { reverb: 0.3 } }], ['crash', 'crash'],
      ['bass', 'bass', { preset: 'bassSynthwave', mixer: { duck: 0.45 } }], ['arp', 'arp', { preset: 'pluck', mixer: { duck: 0.25 } }], ['keys', 'keys', { name: 'Acordes', preset: 'neonAcorde', mixer: { duck: 0.4 } }], ['lead', 'lead', { preset: 'squareLead', mixer: { delay: 0.35, reverb: 0.3 } }], ['pad', 'pad', { preset: 'padWarm', mixer: { duck: 0.35 } }],
      ['vox', 'mic', { name: 'Voz principal', mixer: { reverb: 0.35, delay: 0.15 } }], ['vox2', 'mic', { name: 'Coros' }],
    ],
    levels: { kick: 0.91, snare: 0.66, hat: 0.61, openhat: 0.37, crash: 0.32, bass: 0.72, arp: 0.27, keys: 0.22, lead: 0.48, pad: 0.26, tom: 0.52 },
    patterns: {
      Intro: { prog: [0, 5, 2, 6], drums: { hat: OFFBEAT }, parts: { pad: { r: 'x---------------', v: 'triad', o: 48 }, arp: { r: 'x.x.x.x.x.x.x.x.', d: [0, 2, 4, 7, 4, 2, 4, 2], o: 60, resetBar: true } } },
      Verso: { prog: [0, 5, 2, 6], drums: { kick: FOUR, snare: BACK, hat: SIXTEENTHS }, parts: { bass: { r: 'XoxoXoxoXoxoXoxo', o: 24 }, pad: { r: 'x---------------', v: 'triad', o: 48 } } },
      Pre: { prog: [3, 4, 5, 6], drums: { kick: FOUR, hat: EIGHTHS, tom: `${'.'.repeat(48)}x..x..x.x.x.xxxx` }, parts: { bass: { r: 'x-------x-x-x-x-', o: 24 }, keys: { r: 'x-------x-------', v: 'triad', o: 60 }, arp: { r: SIXTEENTHS, d: [0, 2, 4, 7], o: 60 } } },
      Coro: { prog: [5, 6, 0, 2], drums: { kick: FOUR, snare: fill(BACK, '....X.......X.x.'), openhat: OFFBEAT, hat: SIXTEENTHS, crash: CRASH1 }, parts: { bass: { r: 'XxXxXxXxXxXxXxXx', d: [0, 7], o: 24 }, keys: { r: 'x--x--x---x-x---', v: 'triad', o: 60 }, arp: { r: SIXTEENTHS, d: [0, 2, 4, 7, 9, 7, 4, 2], o: 60 }, lead: { r: 'x-----x-x---x---x-------....x-x-', d: [4, 4, 5, 4, 2, 1, 2], o: 60 }, pad: { r: 'x---------------', v: 'seventh', o: 48 } } },
      Solo: { prog: [0, 6, 5, 4], drums: { kick: 'X.......X.......', snare: BACK, hat: EIGHTHS }, parts: { bass: { r: 'x---------------', o: 24 }, pad: { r: 'x---------------', v: 'add9', o: 48 }, lead: { r: 'x---x-x-x-----x-x---x---x-------', d: [7, 6, 4, 5, 4, 2, 4, 1], o: 60 } } },
      Final: { prog: [0, 5, 0, 0], parts: { pad: { r: 'x---------------', v: 'triad', o: 48 }, arp: { r: 'x...x...x...x...', d: [7, 4, 2, 0], o: 60, resetBar: true } } },
    },
    song: ['Intro', 'Verso', 'Pre', 'Coro', 'Verso', 'Pre', 'Coro', 'Solo', 'Coro', 'Final'],
    words: { Verso: 'Una escena de película: luces, retrovisor, alguien que no está.', Pre: 'Acelera: ¿qué está a punto de pasar?', Coro: 'El título de la canción, en la nota más alta.' },
    record: 'Canta relajado y deja que el eco rellene. Los coros, una octava por encima o por debajo.',
  },
  ...MORE_TEMPLATES,
  ...(CATALOG.length ? LIVE_TEMPLATES : []), // the single-file edition travels without the recordings
];

export const templateById = (id) => TEMPLATES.find((t) => t.id === id) ?? null;

function drumLine(p, trackId, line, bars) {
  const chars = line.replace(/[\s|]/g, '');
  const steps = editSteps(p, trackId);
  for (let i = 0; i < Math.min(MAX_STEPS, bars * STEPS_PER_BAR); i++) {
    const c = chars[i % chars.length];
    steps[i] = VEL[c] ?? 0;
    if (/\d/.test(c)) (p.rolls[trackId] ??= {})[i] = Number(c);
  }
}

/** Build a ready-to-play project from a template. */
export function createFromTemplate(templateId, { bpm, key, mode, name, levels } = {}) {
  const tpl = templateById(templateId);
  if (!tpl) throw new Error('Esa plantilla no existe.');
  const p = createEmptyProject();
  Object.assign(p, { name: name || `${tpl.name}: idea nueva`, bpm: bpm ?? tpl.bpm, key: key ?? tpl.key, mode: mode ?? tpl.mode, swing: tpl.swing, genre: tpl.id, subgenre: '', playMode: 'song', patterns: {} });
  p.master = { ...p.master, push: 3, ...tpl.master };
  p.tracks = tpl.tracks.map(([id, kind, { preset, synth, fx, icon = null, ...rest } = {}]) => {
    const t = makeTrack({ id, kind, ...rest });
    if (preset) setTrackPreset(t, preset);
    Object.assign(t.synth ?? {}, synth);
    Object.assign(t.fx, fx);
    t.icon = icon;
    return t;
  });
  for (const [id, volume] of Object.entries({ ...tpl.levels, ...TEMPLATE_LEVELS[tpl.id] })) p.tracks.find((t) => t.id === id).mixer.volume = volume;
  const ids = {};
  Object.entries(tpl.patterns).forEach(([label, def], i) => {
    const id = String.fromCharCode(65 + i);
    ids[label] = id;
    const bars = def.bars ?? 4;
    const pattern = emptyPattern(bars, label);
    for (const [track, line] of Object.entries(def.drums ?? {})) drumLine(pattern, track, line, bars);
    for (const [track, parts] of Object.entries(def.parts ?? {})) {
      pattern.notes[track] = [parts].flat().flatMap((part) => writePart(part, { key: p.key, mode: p.mode, prog: def.prog, bars }));
    }
    p.patterns[id] = pattern;
  });
  wearTemplate(p, tpl.id, levels);
  layoutSong(p, tpl.song.map((label) => ids[label]));
  p.currentPattern = ids.Coro ?? ids[tpl.song[0]];
  p.lyricBook = Object.entries(tpl.words).map(([label, note]) => ({ id: uid('l'), label, lang: 'es', text: '', note }));
  p.notes = [{ id: uid('n'), step: p.sections[1].start, text: tpl.record, done: false }];
  return normalizeProject(p);
}
