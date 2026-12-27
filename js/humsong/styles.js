// The bands that can grow around a sung line. Rhythms are written one character per 16th, as in the rest of the studio:
// X accent, x normal, o soft, - keeps the note ringing, . silence. Basses use R root, 5 fifth, 8 octave, 3 third and
// a (a step towards the next root). Chords may use digits: which note of the chord to play alone, from the bottom.
const EIGHT = 'x.o.x.o.x.o.x.o.';
const SIXTEEN = 'xoooxoooxoooxooo';
const BACK = '....X.......X...';
const HALF = '........X.......';
const FOUR = 'X...X...X...X...';
const LONG = 'x---------------';
const TWO = 'x-------x-------';
const ROLL = '0-1-2-3-4-3-2-1-';

export const LAYERS = {
  bajo: { name: 'Bajo', icon: 'bass', color: '#7b8cff', what: 'La raíz de cada acorde y el paso entre ellos.' },
  armonia: { name: 'Piano o guitarra', icon: 'keys', color: '#5cc8ff', what: 'Los acordes, con el ritmo del estilo.' },
  cuerdas: { name: 'Cuerdas y orquesta', icon: 'strings', color: '#c79bff', what: 'Violines, chelos, trompas y arpa alrededor de tu voz.' },
  bateria: { name: 'Batería', icon: 'kick', color: '#ff5d7a', what: 'El ritmo del estilo, o el tuyo si hiciste beatbox.' },
  contra: { name: 'Segunda voz', icon: 'voice', color: '#7dffa8', what: 'Tu melodía a dos voces, en terceras y sextas.' },
  colchon: { name: 'Colchón', icon: 'pad', color: '#b18cff', what: 'Una nota larga y suave que lo une todo.' },
};
export const LAYER_IDS = Object.keys(LAYERS);

export const STYLES = [
  { id: 'balada', name: 'Balada', art: 'ballad', color: '#f3a6c8', desc: 'Piano cerca, cuerdas que llegan despacio.', lead: 'violin', swing: 0,
    drums: { kit: 'bateria-estudio', verse: { rim: BACK, hat: 'x...o...x...o...' , kick: 'x.........o.....' }, chorus: { kick: 'X.......x.x.....', snare: BACK, hat: EIGHT, crash: 'first' } },
    bass: { preset: 'lib:bajo-clasico', verse: ['R---------------'], chorus: ['R-------5---R---', 'R-------5-----a-'] },
    piano: { preset: 'lib:piano', verse: ['0---2---3---2---'], chorus: ['X---o---x---o---'] }, guitarra: { preset: 'lib-gtr-caja', verse: [ROLL], chorus: ['X--x--x-X--x-xo-'] }, harmony: 'piano',
    strings: 'amplia', counter: 'lib-violin-ligado', pad: 'nieblaCuerdas', on: { bajo: 0.7, armonia: 0.8, cuerdas: 0.6, bateria: 0.5, contra: 0.5, colchon: 0.4 } },
  { id: 'pop', name: 'Pop', art: 'pop', color: '#ff7ab8', desc: 'Directo y brillante, con palmas y bajo que baila.', lead: 'saxo-alto', swing: 0,
    drums: { kit: 'bateria-estudio', verse: { kick: 'X.....x.X.......', snare: BACK, hat: EIGHT }, chorus: { kick: 'X.....x.X.x.....', snare: BACK, clap: BACK, hat: SIXTEEN, crash: 'first' } },
    bass: { preset: 'lib:bajo-moderno', verse: ['R--R----R-R---a-'], chorus: ['R-R.R-8-R-R.8-a-'] },
    piano: { preset: 'lib-piano-pop', verse: ['x-----x---x-----'], chorus: ['X-x-o-x-X-x-o-x-'] }, guitarra: { preset: 'lib-gtr-cristal', verse: ['0-2-1-3-2-1-3-2-'], chorus: ['x..x..x.x..x..x.'] }, harmony: 'piano',
    strings: 'pop', counter: 'lib:flauta', pad: 'padWarm', on: { bajo: 0.8, armonia: 0.8, cuerdas: 0.4, bateria: 0.75, contra: 0.5, colchon: 0.35 } },
  { id: 'altrock', name: 'Rock alternativo', art: 'altrock', color: '#ff8a5c', desc: 'Estrofa contenida y un coro con dos muros de guitarra.', lead: 'solida', grit: 0.75, swing: 0,
    drums: { kit: 'bateria-oxido', verse: { kick: 'X......xX.......', snare: BACK, hat: EIGHT }, chorus: { kick: 'X.....xxX.x.....', snare: BACK, ride: 'X.x.X.x.X.x.X.x.', crash: 'first' } },
    bass: { preset: 'lib:bajo-pua', verse: ['R-R-R-R-R-R-R-R-'], chorus: ['R-R-R-R-R-R-5-a-'] },
    piano: { preset: 'lib:piano', verse: [TWO], chorus: ['X-x-X-x-X-x-X-x-'] }, guitarra: { preset: 'lib-gtr-cristal', verse: ['0-2-3-2-4-3-2-3-'], chorusPreset: 'lib-gtr-muro', power: true, chorus: ['X---X-X-X---X-X-'] }, harmony: 'guitarra',
    strings: 'amplia', counter: 'lib-gtr-cristal', pad: 'padWarm', on: { bajo: 0.8, armonia: 0.85, cuerdas: 0.2, bateria: 0.85, contra: 0.3, colchon: 0.25 }, off: ['cuerdas'] },
  { id: 'metal', name: 'Metal', art: 'metalcore', color: '#ff5d5d', desc: 'Doble bombo, riffs apagados y una melodía que corta.', lead: 'solida', grit: 1, swing: 0,
    drums: { kit: 'bateria-salvaje', trim: { kick: 0.55, ride: 0.6 }, verse: { kick: 'X..xX..xX..xX...', snare: HALF, hat: 'X...X...X...X...' }, chorus: { kick: 'XxXxXxXxXxXxXxXx', snare: BACK, ride: 'X.x.X.x.X.x.X.x.', crash: 'first' } },
    bass: { preset: 'lib-bajo-metal', verse: ['R..RR..RR..RR...'], chorus: ['R-R-R-R-R-R-R-R-'] },
    piano: { preset: 'lib:piano', verse: [LONG], chorus: [TWO] }, guitarra: { preset: 'lib-gtr-muro', power: true, verse: ['x..xx..xx..xx---'], chorus: ['X-------X---X---'] }, harmony: 'guitarra',
    strings: 'epica', stringsGain: 0.6, counter: 'lib-gtr-solista', pad: 'nieblaCoro', on: { bajo: 0.75, armonia: 0.85, cuerdas: 0.45, bateria: 0.85, contra: 0.45, colchon: 0.3 }, off: ['cuerdas'] },
  { id: 'synthwave', name: 'Synthwave', art: 'synthwave', color: '#3ef0ff', desc: 'Carretera de noche, caja enorme y bajo en corcheas.', lead: 'saxo', swing: 0,
    drums: { model: 'retro80', verse: { kick: FOUR, snare: BACK, hat: '..x...x...x...x.' }, chorus: { kick: FOUR, snare: BACK, clap: BACK, hat: EIGHT, crash: 'first' } },
    bass: { preset: 'bassSynthwave', verse: ['R.R.R.R.R.R.R.R.'], chorus: ['R.8.R.8.R.8.R.8.'] },
    piano: { preset: 'keys', verse: [TWO], chorus: ['x..x..x-....x-x-'] }, guitarra: { preset: 'pluck', verse: ['0.2.3.2.4.3.2.3.'], chorus: ['0123432101234321'] }, harmony: 'guitarra', names: { guitarra: 'Arpegio' },
    strings: 'amplia', counter: 'squareLead', pad: 'padWarm', on: { bajo: 0.8, armonia: 0.6, cuerdas: 0.2, bateria: 0.8, contra: 0.35, colchon: 0.55 }, off: ['cuerdas'] },
  { id: 'reggaeton', name: 'Reggaetón', art: 'reggaeton', color: '#ffd166', desc: 'Dembow, sub redondo y acordes cortos.', lead: 'kalimba', swing: 0,
    drums: { model: 'urbano', trim: { snare: 0.75 }, verse: { kick: FOUR, snare: '...x..x....x..x.' }, chorus: { kick: FOUR, snare: '...X..X....X..X.', hat: '..x...x...x...x.', perc: 'o.ooo.ooo.ooo.oo' } },
    bass: { preset: 'graveDembow', verse: ['R-----R-----R---'], chorus: ['R--R--R-R--R--5-'] },
    piano: { preset: 'lib-piano-fieltro', verse: [TWO], chorus: ['x..x..x.x..x..x.'] }, guitarra: { preset: 'nylon', verse: ['0--2--3-1--2--3-'], chorus: ['0--2--3-1--2--3-'] }, harmony: 'piano',
    strings: 'pop', counter: 'lib:marimba', pad: 'nieblaAire', on: { bajo: 0.85, armonia: 0.7, cuerdas: 0.3, bateria: 0.85, contra: 0.35, colchon: 0.35 }, off: ['cuerdas'] },
  { id: 'trap', name: 'Trap', art: 'trap', color: '#b18cff', desc: '808 largo, charles que ruedan y mucho aire.', lead: 'flauta', swing: 0,
    drums: { model: 'trap', verse: { kick: 'X.....x...x.....', snare: HALF, hat: EIGHT }, chorus: { kick: 'X.....x...x..x..', snare: HALF, clap: HALF, hat: 'xoxoxoxoxoxXxXxX' } },
    bass: { preset: 'graveLargo', verse: ['R-----R---R-----'], chorus: ['R-----R---R--8--'] },
    piano: { preset: 'lib-piano-fieltro', verse: ['x-------x-------'], chorus: ['0-2-3-2-4-3-2-3-'] }, guitarra: { preset: 'nylon', verse: ['0-2-3-2-4-3-2-3-'], chorus: ['0-2-3-2-4-3-2-3-'] }, harmony: 'piano',
    strings: 'misterio', counter: 'lib-caja-musica', pad: 'nieblaAbismo', on: { bajo: 0.85, armonia: 0.7, cuerdas: 0.35, bateria: 0.8, contra: 0.3, colchon: 0.4 }, off: ['cuerdas'] },
  { id: 'epica', name: 'Épica orquestal', art: 'epica', color: '#ffb347', desc: 'Galope de chelos, trompas y tambores de guerra.', lead: 'trompa', swing: 0,
    drums: { kit: 'bateria-marcha', verse: { tom: 'X.....x.X.....x.' }, chorus: { kick: 'X.......X.......', tom: 'X..x..x.X..x..x.', snare: '....x..x....x.xx', crash: 'first' } },
    bass: { preset: 'lib:contrabajo', verse: [LONG], chorus: ['R-----R-R-----R-'] },
    piano: { preset: 'lib:piano', verse: [LONG], chorus: ['X-----x-X---x---'] }, guitarra: { preset: 'lib:arpa', verse: [ROLL], chorus: ['0123432101234321'] }, harmony: 'piano', names: { guitarra: 'Arpa' },
    strings: 'epica', stringsGain: 0.5, counter: 'lib:violines', pad: 'nieblaCoro', on: { bajo: 0.6, armonia: 0.45, cuerdas: 0.95, bateria: 0.7, contra: 0.45, colchon: 0.4 } },
  { id: 'camara', name: 'Cámara', art: 'camara', color: '#d9b38c', desc: 'Un grupo pequeño de madera y cuerda, sin batería.', lead: 'oboe', swing: 0,
    drums: { kit: 'percusion-latina', verse: {}, chorus: { triangulo: 'x...............' } },
    bass: { preset: 'lib:chelos', verse: ['R-------5-------'], chorus: ['R---5---8---5-a-'] },
    piano: { preset: 'lib:piano', verse: ['0-2-3-2-0-2-3-2-'], chorus: ['0-2-3-4-3-2-3-2-'] }, guitarra: { preset: 'lib:arpa', verse: [ROLL], chorus: [ROLL] }, harmony: 'guitarra', names: { guitarra: 'Arpa' },
    strings: 'amplia', counter: 'lib:clarinete', pad: 'lib:violas', on: { bajo: 0.65, armonia: 0.6, cuerdas: 0.6, bateria: 0.3, contra: 0.6, colchon: 0.35 }, off: ['bateria'] },
  { id: 'jazz', name: 'Jazz', art: 'jazznoche', color: '#e8a37a', desc: 'Contrabajo que camina, ride y acordes al aire.', lead: 'saxo', swing: 0.3,
    drums: { kit: 'bateria-estudio', trim: { ride: 2, 'hat-pie': 1.8, rim: 1.4 }, verse: { ride: 'x...x..ox...x..o', 'hat-pie': '....x.......x...', kick: 'o.......o.......' }, chorus: { ride: 'X...x..xX...x..x', 'hat-pie': '....x.......x...', kick: 'o.......o.....x.', rim: '......o......o..' } },
    bass: { preset: 'lib:contrabajo-jazz', walk: true, verse: ['R-------5-------'], chorus: ['walk'] },
    piano: { preset: 'lib:piano', verse: ['x-----o.........', '......x-......o-'], chorus: ['x-....x-....x-..', '..x-......x-..o-'] }, guitarra: { preset: 'lib:hueca-oscura', verse: ['x-......x-......'], chorus: ['x-..x-..x-..x-..'] }, harmony: 'piano', rich: true,
    strings: 'misterio', counter: 'lib:trompeta', pad: 'lib:vibrafono', on: { bajo: 0.8, armonia: 0.65, cuerdas: 0.2, bateria: 0.6, contra: 0.4, colchon: 0.25 }, off: ['cuerdas', 'colchon'] },
  { id: 'folk', name: 'Folk', art: 'folkpop', color: '#9dcf7a', desc: 'Guitarra de cocina, palmas y coro de amigos.', lead: 'violin', swing: 0,
    drums: { kit: 'bateria-estudio', verse: { kick: 'x.......x.......' }, chorus: { kick: FOUR, clap: BACK, 'perc:pandereta': EIGHT } },
    bass: { preset: 'lib:bajo-clasico', verse: ['R-------5-------'], chorus: ['R---5---R---5-a-'] },
    piano: { preset: 'lib:piano-vertical', verse: [TWO], chorus: ['x---x---x---x---'] }, guitarra: { preset: 'lib-gtr-caja', gain: 0.65, verse: [ROLL], chorus: ['X---x-xo--x-x-xo'] }, harmony: 'guitarra',
    strings: 'pop', counter: 'lib:flauta', pad: 'lib:violas', on: { bajo: 0.7, armonia: 0.85, cuerdas: 0.3, bateria: 0.6, contra: 0.55, colchon: 0.3 }, off: ['cuerdas'] },
  { id: 'bossa', name: 'Bossa nova', art: 'bossa', color: '#5fd3bc', desc: 'Nylon, aro suave y la melodía casi en un susurro.', lead: 'flauta', swing: 0,
    drums: { kit: 'bateria-estudio', verse: { rim: 'x..x..x...x..x..', hat: 'o.o.o.o.o.o.o.o.' }, chorus: { rim: 'x..x..x...x..x..', hat: 'xoxoxoxoxoxoxoxo', kick: 'x..xx..xx..xx..x' } },
    bass: { preset: 'lib:contrabajo-jazz', verse: ['R-----5-R-----5-'], chorus: ['R--R5--5R--R5--a'] },
    piano: { preset: 'lib:piano', verse: ['x--x--x---x--x--'], chorus: ['x--x--x---x--x--'] }, guitarra: { preset: 'nylon', gain: 0.6, verse: ['x--x--x---x--x--'], chorus: ['x-xx--x-x-x--x--'] }, harmony: 'guitarra', rich: true,
    strings: 'amplia', counter: 'lib:vibrafono', pad: 'lib:violas', on: { bajo: 0.75, armonia: 0.85, cuerdas: 0.3, bateria: 0.55, contra: 0.4, colchon: 0.3 }, off: ['cuerdas'] },
];
export const styleOf = (id) => STYLES.find((s) => s.id === id) ?? STYLES[0];

/** Shapes a song can take: sections with how much of the band plays. */
export const FORMS = {
  melodia: { name: 'Solo mi melodía', desc: 'Una vuelta con toda la banda.', parts: [['Melodía', 0.8]] },
  corta: { name: 'Canción corta', desc: 'Melodía casi sola, estrofa y coro.', parts: [['Intro', 0.15], ['Estrofa', 0.5], ['Coro', 1]] },
  completa: { name: 'Canción completa', desc: 'Entrada, dos estrofas, coros, un respiro y final.', parts: [['Intro', 0.15], ['Estrofa', 0.5], ['Coro', 1], ['Estrofa', 0.5], ['Coro', 1], ['Puente', 0.35], ['Coro', 1], ['Outro', 0.15]] },
};
