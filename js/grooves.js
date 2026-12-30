// Library of drum grooves written for this studio, and the drummer that plays them softer, harder, plainer or busier.
// Straight grooves have 16 places per bar. Ternary ones have 12 (three per beat) and reach the grid of the song
// with the micro timing every step already has, so a shuffle or a 6/8 is exact and not rounded to sixteenths.
import { GENRE_GROOVES } from './grooves-genres.js';
import { LENDERS, pieceFor, putSettings, roomRecorded } from './drumkit.js';
import { libraryEntry } from './library/bank.js';
import { drumTracks, editSteps, makeTrack, MAX_STEPS, MAX_TRACKS, STEPS_PER_BAR } from './project.js';
import { dropDetail, setDetail } from './stepdetail.js';
import { KINDS } from './tracks.js';
import { clamp, uid } from './util.js';

/** X accent · x hit · o soft · g ghost · 2 3 4 6 a roll inside the step · . silence */
const FORCE = { X: 1, x: 0.82, o: 0.55, g: 0.27 };

/**
 * lanes: what is always played · more: from half complexity up · busy: only near the top · ghosts: soft snare notes.
 * swing pushes the even sixteenths of straight grooves; late delays one drum, both in fractions of a step.
 */
const g = (id, family, name, desc, bpm, lanes, extra = {}) => ({ id, family, name, desc, bpm, lanes, ...extra });

export const GROOVES = [
  g('rock-recto', 'Rock', 'Rock al frente', 'Corcheas firmes y caja en el dos y el cuatro.', [110, 140],
    { kick: 'X.......x.x.....X.......x.x...x.', snare: '....X.......X.......X.......X...', hat: 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.' },
    { more: { kick: '......x...............x.........', openhat: '..............................x.' }, busy: { kick: '...............o...............o' }, ghosts: '.......g.g.....g.......g.g......', fill: 'rock', crash: true }),
  g('rock-medio', 'Rock', 'Medio tiempo enorme', 'La caja cae una sola vez por compás y deja sitio a las guitarras.', [120, 160],
    { kick: 'X.....x.....x...X..x......x.....', snare: '........X...............X.......', ride: 'x...x...x...x...x...x...x...x...' },
    { more: { kick: '..............o...............x.', ride: '......o.......o.......o.......o.' }, busy: { tom: '..............................x.' }, ghosts: '......g...g...........g...g...g.', fill: 'toms', crash: true }),
  g('alternativo', 'Rock', 'Alternativo inquieto', 'Bombo a contratiempo y charles que se abre antes de cada caja.', [100, 135],
    { kick: 'X..x......xx....X..x..x...x.....', snare: '....X.......X.......X.......X..x', hat: 'xoxox.xoxoxox.xoxoxox.xoxoxox.xo' },
    { more: { openhat: '.....x.......x.......x.......x..', kick: '..............x................o' }, busy: { snare: '..............o...............o.' }, ghosts: '..g....g..g....g..g....g..g....g', fill: 'rock', crash: true }),
  g('shuffle', 'Rock', 'Shuffle de carretera', 'Tresillos con la nota del medio callada: el paso de un camión contento.', [105, 135],
    { kick: 'X....xx.....X....xx..x..', snare: '...X.....X.....X.....X..', hat: 'x.ox.ox.ox.ox.ox.ox.ox.o' },
    { ternary: true, more: { kick: '..o...........o.........' }, busy: { openhat: '.......................x' }, ghosts: '.g....g....g.g....g....g', fill: 'ternary', crash: true }),
  g('balada-seis', 'Baladas', 'Balada en seis por ocho', 'Dos pulsos anchos por compás y corcheas en grupos de tres.', [50, 75],
    { kick: 'X.....o..x..X....oo.....', snare: '...X.....X.....X.....X..', hat: 'xooxooxooxooxooxooxooxoo' },
    { ternary: true, more: { kick: '........x..........x....', openhat: '.......................x' }, busy: { perc: 'oggoggoggoggoggoggoggogg' }, ghosts: '......g....g......g....g', fill: 'ternary' }),
  g('balada-aro', 'Baladas', 'Balada con aro cruzado', 'Susurro de aro y charles: para que la voz esté sola delante.', [60, 90],
    { kick: 'X.........x.....X......ox.......', rim: '....x.......x.......x.......x...', hat: 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.' },
    { more: { kick: '.......o........................', hat: '...............o.......o........' }, busy: { openhat: '..............................o.' }, ghosts: '.........g...............g......', fill: 'soft' }),
  g('pop-palmas', 'Pop', 'Pop de palmas', 'Bombo que empuja y palmas con la caja.', [100, 128],
    { kick: 'X.......x.x.....X.....x.x.......', snare: '....x.......x.......x.......x...', clap: '....X.......X.......X.......X...', hat: 'o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.' },
    { more: { perc: 'ogxgogxgogxgogxgogxgogxgogxgogxg', kick: '......x.......x.................' }, busy: { openhat: '..............x...............x.' }, ghosts: '.......g...............g........', fill: 'claps', crash: true }),
  g('pop-estadio', 'Pop', 'Himno de estadio', 'Toms y bombo juntos, palmas de todo el mundo en el cuatro.', [90, 125],
    { kick: 'X..x..x.........X..x..x...x.....', tom: '......o...x...........o...x.x...', clap: '............X...............X...', snare: '............x...............x...' },
    { more: { tom: 'o..o............o..o............', perc: '..x...x...x...x...x...x...x...x.' }, busy: { openhat: '..............o...............o.' }, fill: 'toms', crash: true }),
  g('punk', 'Punk y metal', 'Punk a dos manos', 'Rápido, sin adornos y siempre hacia delante.', [160, 200],
    { kick: 'X.....x.x.......X.....x.x.....x.', snare: '....X.......X.......X.......X...', hat: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.' },
    { more: { kick: '..........x...............x.....' }, busy: { openhat: 'x...x...x...x...x...x...x...x...' }, fill: 'rock', crash: true }),
  g('punk-d', 'Punk y metal', 'Punk de bombo cojo', 'El bombo tropieza antes de cada caja y todo corre.', [170, 210],
    { kick: 'X...x.x...x.x...X...x.x...x.x...', snare: '..X...X...X...X...X...X...X...X.', ride: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' },
    { more: { kick: '...............x...............x' }, busy: { crash: '................x...............' }, fill: 'metal', crash: true }),
  g('metal-galope', 'Punk y metal', 'Galope metálico', 'Una larga y dos cortas en los pies, caja recta encima.', [130, 180],
    { kick: 'X.xxX.xxX.xxX.xxX.xxX.xxX.xxX.xx', snare: '....X.......X.......X.......X...', ride: 'X...x...X...x...X...x...X...x...' },
    { more: { ride: '..o...o...o...o...o...o...o...o.' }, busy: { snare: '..............x...............xx' }, fill: 'metal', crash: true }),
  g('metal-doble', 'Punk y metal', 'Doble bombo continuo', 'Semicorcheas de pies de principio a fin.', [110, 160],
    { kick: 'XxxxXxxxXxxxXxxxXxxxXxxxXxxxXxxx', snare: '....X.......X.......X.......X...', crash: 'x.......x.......x.......x.......' },
    { more: { ride: '....x...x...x.......x...x...x...' }, busy: { snare: '..............x.............x.x.' }, fill: 'metal' }),
  g('metal-blast', 'Punk y metal', 'Muro de blast', 'Pies y manos alternan a toda velocidad.', [150, 230],
    { kick: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.', snare: '.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x', ride: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.' },
    { more: { crash: 'x...............x...............' }, busy: { kick: '.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x' }, fill: 'metal', crash: true }),
  g('metal-caida', 'Punk y metal', 'Caída a medio tiempo', 'Huecos, bombo irregular pegado a la guitarra y una caja que pesa.', [110, 150],
    { kick: 'X..x..x....x....X.xx.....x.x....', snare: '........X...............X.......', crash: 'x...x...x...x...x...x...x...x...' },
    { more: { kick: '..........x...x.......x.......xx' }, busy: { tom: '.............................xxx' }, fill: 'toms' }),
  g('neblina', 'Punk y metal', 'Neblina luminosa', 'Platos que no se apagan sobre un pulso lento: bruma y furia a la vez.', [70, 110],
    { kick: 'X.......x..x....X.....x.x.......', snare: '....X.......X.......X.......X...', crash: 'x...o...x...o...x...o...x...o...', ride: '..o...o...o...o...o...o...o...o.' },
    { more: { kick: '..xx......xx......xx......xx..xx' }, busy: { kick: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' }, ghosts: '.......g.......g.......g.......g', fill: 'toms' }),
  g('funk', 'Funk y soul', 'Funk en el uno', 'Todo cae en el primer golpe y lo demás conversa.', [90, 115],
    { kick: 'X.x.......x..x..X.x....x..x.....', snare: '....X..o....X.......X..o....X..x', hat: 'xxxxxxx.xxxxxxxxxxxxxxx.xxxxxx.x' },
    { swing: 0.06, more: { openhat: '.......x...............x......x.' }, busy: { kick: '......................x......x..' }, ghosts: '.g.....g.g.g...g.g.....g.g.g...g', fill: 'funk' }),
  g('funk-lineal', 'Funk y soul', 'Funk lineal', 'Ninguna pieza coincide con otra: una sola línea repartida entre manos y pies.', [85, 110],
    { kick: 'X....x....x...x.X..x......x..x..', snare: '....X.......X.......X.......X...', hat: '.xx...xx.x.x.x...x...xxx.x.x..xx' },
    { more: { rim: '........x..............x........' }, busy: { openhat: '...............x................' }, ghosts: '...g............g.g......g......', fill: 'funk' }),
  g('soul', 'Funk y soul', 'Soul de los cuatro golpes', 'Caja en cada negra, pandereta y un bajo que baila.', [100, 130],
    { kick: 'X.....x.x.......X.....x.x.x.....', snare: 'x...x...x...x...x...x...x...x...', perc: '..x...x...x...x...x...x...x...x.' },
    { more: { hat: 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.' }, busy: { kick: '...............x...............x' }, ghosts: '.......g.......g.......g.......g', fill: 'soft' }),
  g('disco', 'Baile', 'Disco de bola', 'Bombo en cada negra y charles que abre entre ellas.', [112, 126],
    { kick: 'X...X...X...X...X...X...X...X...', snare: '....x.......x.......x.......x...', openhat: '..x...x...x...x...x...x...x...x.', hat: 'xo.oxo.oxo.oxo.oxo.oxo.oxo.oxo.o' },
    { more: { clap: '....x.......x.......x.......x...', cowbell: '......................x..x......' }, busy: { tom: '............................x.xx' }, fill: 'claps', crash: true }),
  g('house', 'Baile', 'House de sótano', 'Cuatro bombos, palmas y un shaker que no deja de respirar.', [118, 128],
    { kick: 'X...X...X...X...X...X...X...X...', clap: '....X.......X.......X.......X...', openhat: '..x...x...x...x...x...x...x...x.', perc: 'gogogogogogogogogogogogogogogogo' },
    { swing: 0.1, more: { rim: '...x..x....x.......x..x....x..x.' }, busy: { hat: 'o..oo..oo..oo..oo..oo..oo..oo..o' }, fill: 'club' }),
  g('techno', 'Baile', 'Techno hipnótico', 'Un motor: el bombo manda y los detalles giran alrededor.', [126, 140],
    { kick: 'X...X...X...X...X...X...X...X...', hat: '..x...x...x...x...x...x...x...x.', rim: '...o..o....o..o....o..o....o..o.' },
    { more: { perc: 'x..x..x..x..x..xx..x..x..x..x..x', clap: '............x...............x...' }, busy: { openhat: '..........x...............x.....', cowbell: '.......o.........o.....o........' }, fill: 'club' }),
  g('garage', 'Baile', 'Garage a dos pasos', 'Bombos que faltan justo donde el cuerpo los espera.', [128, 138],
    { kick: 'X.........x.....X......x..x.....', snare: '....X.......X.......X.......X...', hat: 'x.ox.xo.x.ox.xo.x.ox.xo.x.ox.xox' },
    { swing: 0.22, more: { rim: '.......x..x............x.....x..', openhat: '..............x...............x.' }, busy: { kick: '.............x..................' }, ghosts: '...g...g...g...g...g...g...g...g', fill: 'club' }),
  g('dnb', 'Baile', 'Drum and bass de madrugada', 'Dos cajas quietas y todo lo demás corriendo.', [168, 178],
    { kick: 'X.........x.....X.........x.....', snare: '....X.......X.......X.......X...', hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' },
    { more: { kick: '.......................x........', ride: 'x...x...x...x...x...x...x...x...' }, busy: { snare: '.......o.o.............o.o.....o' }, ghosts: '.......g.g.....g.......g.g...g.g', fill: 'jungle' }),
  g('jungla', 'Baile', 'Jungla cortada', 'Un ritmo de funk acelerado, con la caja que salta de sitio.', [155, 172],
    { kick: 'X.x.......xx....X.x.......x.....', snare: '....X..x.x..X..x....X..x.x....X.', ride: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' },
    { more: { hat: '.o.o.o.o.o.o.o.o.o.o.o.o.o.o.o.o', kick: '......................x.........' }, busy: { snare: '..............2.............2...' }, ghosts: '.g....g....g.g...g....g....g.g.g', fill: 'jungle' }),
  g('trap', 'Urbano', 'Trap nocturno', 'Bombo que habla poco y charles que redobla cuando quiere.', [130, 160],
    { kick: 'X......x..x.....X..x......x...x.', snare: '........X...............X.......', clap: '........x...............x.......', hat: 'x.x.x.x.x.x.x.3.x.x.x.x.x.4.x.x.' },
    { more: { hat: '.....x........................2.', openhat: '..............................x.' }, busy: { hat: '...3.......2.......3.......6....', rim: '...........x................x...' }, fill: 'trap' }),
  g('trap-tresillo', 'Urbano', 'Trap a tresillos', 'El charles cuenta de tres en tres sobre un bombo muy suelto.', [120, 150],
    { kick: 'X.......x...X.....x.....', snare: '......X...........X.....', hat: 'xooxooxooxooxooxooxooxoo' },
    { ternary: true, more: { kick: '.....x..............x..x', clap: '......x...........x.....' }, busy: { hat: '..........2............3', openhat: '.........x..............' }, fill: 'ternary' }),
  g('drill', 'Urbano', 'Drill de callejón', 'La caja llega tarde a propósito y el charles tropieza en tres.', [138, 146],
    { kick: 'X.....x....x....X..x......x.....', snare: '......X.......X.......X.....X...', hat: 'x..x..x.x..x..x.x..x..x.x..x..xx' },
    { more: { kick: '.............x...............x..', rim: '...x...............x............' }, busy: { hat: '..............3...............4.' }, fill: 'trap' }),
  g('boombap', 'Urbano', 'Boom bap de barrio', 'Bombo y caja con polvo, un poco por detrás del pulso.', [84, 96],
    { kick: 'X......x..x.....X.x....x..x.....', snare: '....X.......X.......X.......X...', hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' },
    { swing: 0.2, late: { snare: 0.08 }, more: { hat: '.......o.......o.......o.......o', openhat: '..............x.................' }, busy: { kick: '...........x..................x.' }, ghosts: '.......g.g.............g.g.....g', fill: 'funk' }),
  g('lofi', 'Urbano', 'Lo-fi de lluvia', 'Golpes blandos que llegan tarde, como tocados con sueño.', [68, 88],
    { kick: 'x......o..x.....x......o..x..o..', snare: '....x.......x.......x.......x...', hat: 'o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.' },
    { swing: 0.26, late: { snare: 0.14, hat: 0.05 }, more: { rim: '..............o........o........' }, busy: { perc: '.o...o...o...o...o...o...o...o..' }, ghosts: '.......g.......g.......g.......g', fill: 'soft' }),
  g('dembow', 'Latino', 'Dembow', 'Tres, tres, dos: la caja que mueve todo un barrio.', [88, 102],
    { kick: 'X...X...X...X...X...X...X...X...', snare: '...x..x....x..x....x..x....x..x.', hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' },
    { more: { rim: '...o..o....o..o....o..o....o..o.', perc: '..o...o...o...o...o...o...o...o.' }, busy: { tom: '...........................x..x.', clap: '......x.......x.......x.......x.' }, fill: 'latin' }),
  g('cumbia', 'Latino', 'Cumbia de patio', 'El raspado de la percusión en galope y el bombo tranquilo debajo.', [85, 105],
    { kick: 'X.......X.......X.......X.......', perc: 'x.ggx.ggx.ggx.ggx.ggx.ggx.ggx.gg', rim: '....x.......x.......x.......x...', cowbell: 'x...x...x...x...x...x...x...x...' },
    { more: { tom: '......x...x...........x...x.x...' }, busy: { snare: '..............o.............o.o.', hat: '..x...x...x...x...x...x...x...x.' }, fill: 'latin' }),
  g('clave', 'Latino', 'Salón de clave', 'Clave de dos y tres, cencerro y toms que contestan.', [90, 110],
    { rim: '....x...x.......x.....x.....x...', cowbell: 'x...x.x...x.x.x.x...x.x...x.x.x.', kick: '......x.....x.........x.....x...', perc: 'x.xxx.xxx.xxx.xxx.xxx.xxx.xxx.xx' },
    { more: { tom: '....o.........xx....o.........xx' }, busy: { snare: '......o...............o......o..' }, fill: 'latin' }),
  g('bossa', 'Latino', 'Bossa de balcón', 'Aro cruzado que nunca cae donde crees y un bombo de latido.', [110, 140],
    { kick: 'x..ox..ox..ox..ox..ox..ox..ox..o', rim: 'x..x..x...x..x....x..x...x..x...', hat: 'xoxoxoxoxoxoxoxoxoxoxoxoxoxoxoxo' },
    { more: { openhat: '..............................o.' }, busy: { perc: 'ggxgggxgggxgggxgggxgggxgggxgggxg' }, fill: 'soft' }),
  g('afro', 'Latino', 'Afrobeat largo', 'Muchas manos, ningún golpe fuerte y no se acaba nunca.', [98, 118],
    { kick: 'X.....x...x.....X..x......x.....', snare: '....o..x....x.......o..x....x.x.', hat: 'x.xxx.xxx.xxx.xxx.xxx.xxx.xxx.xx' },
    { swing: 0.08, more: { perc: 'x..x..x...x.x...x..x..x...x.x...', openhat: '......x...............x.........' }, busy: { cowbell: 'x.x.xx.x.x.xx.x.x.x.xx.x.x.xx.x.' }, ghosts: '.g...g...g...g...g...g...g...g..', fill: 'latin' }),
  g('reggae', 'Latino', 'Reggae de una gota', 'El uno se queda vacío: bombo y aro caen juntos en el tres.', [68, 84],
    { kick: '........X...............X.......', rim: '........x...............x.......', hat: 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.' },
    { swing: 0.18, more: { openhat: '..............x.................', kick: '......................o.........' }, busy: { snare: '...........................oox..' }, fill: 'toms' }),
  g('synthwave', 'Electrónica', 'Autopista de neón', 'Recto, ancho y con la caja como un flash.', [84, 118],
    { kick: 'X.......X.......X.......X.x.....', snare: '....X.......X.......X.......X...', hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' },
    { more: { hat: '.o.o.o.o.o.o.o.o.o.o.o.o.o.o.o.o', clap: '....x.......x.......x.......x...' }, busy: { tom: '............................xxxx' }, fill: 'toms', crash: true }),
  g('electro', 'Electrónica', 'Electro de robots', 'Bombo partido y cencerro: baile de bisagras.', [115, 132],
    { kick: 'X.....x...x.....X.x...x...x.....', snare: '....X.......X.......X.......X...', hat: 'x.xxx.xxx.xxx.xxx.xxx.xxx.xxx.xx', cowbell: '..x..x.....x......x..x.....x..x.' },
    { more: { clap: '....x.......x.......x.......x...', openhat: '..............x...............x.' }, busy: { rim: '.......x..............x.x.......' }, fill: 'club' }),
  g('swing', 'Jazz y cine', 'Swing de club', 'El ride cuenta la historia, el pie marca dos y cuatro.', [110, 200],
    { ride: 'x..x.ox..x.ox..x.ox..x.o', hat: '...x.....x.....x.....x..', kick: 'o..o..o..o..o..o..o..o..' },
    { ternary: true, more: { snare: '.....o........o.........' }, busy: { snare: '..o.....o........o...o..', kick: '...........x............' }, ghosts: '........g....g.......g..', fill: 'ternary' }),
  g('marcha', 'Jazz y cine', 'Desfile', 'Caja con redobles y bombo a dos pasos.', [96, 120],
    { kick: 'X.......X.......X.......X.......', snare: 'x..xx.xxx..xx.4.x..xx.xxx.4.x...' },
    { more: { crash: '........x...............x.......', snare: '......................x...x...xx' }, busy: { tom: '..x...x...x...x...x...x...x...x.' }, ghosts: '.gg..g...gg....g.gg..g...g.g.ggg', fill: 'march' }),
  g('batalla', 'Jazz y cine', 'Tambores de batalla', 'Toms graves en primera línea y bombo como un portazo.', [80, 130],
    { tom: 'X..x..x.X..x..x.X..x..x.X.xxX.x.', kick: 'X.......X.......X.......X...x...' },
    { more: { snare: '............X...............X...', perc: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' }, busy: { tom: '.o..o..o.o..o..o.o..o..o.o....oo' }, fill: 'march', crash: true }),
  g('blast-helado', 'Metal negro y niebla', 'Blast helado', 'Bombo y caja se alternan sin respirar mientras el ride aguanta encima.', [180, 230],
    { kick: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', snare: '.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x', ride: 'X.x.x.x.X.x.x.x.X.x.x.x.X.x.x.x.' },
    { more: { crash: 'X...............X...............' }, busy: { kick: '.o.o.o.o.o.o.o.o.o.o.o.o.o.o.o.o' }, fill: 'metal', crash: true }),
  g('blast-bomba', 'Metal negro y niebla', 'Blast de bomba', 'Doble bombo continuo, caja en cada corchea y platos a negras: el muro entero.', [170, 220],
    { kick: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx', snare: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.', crash: 'X...x...x...x...X...x...x...x...' },
    { more: { hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' }, busy: { tom: '............................xxxx' }, fill: 'metal', crash: true }),
  g('bosque', 'Metal negro y niebla', 'Medio tiempo del bosque', 'Paso lento y pesado del black metal noruego, con el ride en corcheas.', [96, 140],
    { kick: 'X.....x.X.....x.X.....x.X.x...x.', snare: '....X.......X.......X.......X...', ride: 'X.x.x.x.X.x.x.x.X.x.x.x.X.x.x.x.' },
    { more: { kick: '..x.......x.......x.......x.....' }, busy: { kick: '.x.x...x.x.x...x.x.x...x.x.x...x' }, ghosts: '.......g.......g.......g.......g', fill: 'metal', crash: true }),
  g('ritual', 'Metal negro y niebla', 'Ritual a seis', 'Seis por ocho de toms y bombo, como pasos dentro de una cueva.', [100, 150],
    { kick: 'X.....x...x.X.....x...x.', snare: '......X...........X.....', tom: '...x.x...x.....x.x...x.x' },
    { ternary: true, more: { crash: 'X...........X...........' }, busy: { kick: '..x.x...x.....x.x...x...' }, ghosts: '....g...g.....g...g...g.', fill: 'ternary', crash: true }),
  g('muro-abierto', 'Metal negro y niebla', 'Muro abierto', 'La parte luminosa del blackgaze: caja una vez por compás y platos que no se cierran.', [120, 170],
    { kick: 'X..x..x...x.x...X..x..x...x.xxxx', snare: '........X...............X.......', crash: 'X...x...x...x...X...x...x...x...' },
    { more: { ride: '..x...x...x...x...x...x...x...x.' }, busy: { snare: '..............................xx', kick: '.......x...............x........' }, ghosts: '.....g.....g.........g.....g....', fill: 'toms', crash: true }),
  g('cordillera', 'Post-metal y shoegaze', 'Cordillera', 'Toms que empujan en círculo y una sola caja, muy lejos.', [60, 92],
    { tom: 'X..x..x...x.x...X..x..x...x.x.xx', kick: 'X.......x.x.....X.......x.x.....', snare: '............X...............X...' },
    { more: { crash: 'X...............X...............', kick: '......x...............x.........' }, busy: { snare: '..............o.o.............oo' }, ghosts: '....g.g.....g.......g.g.....g...', fill: 'toms', crash: true }),
  g('marea', 'Post-metal y shoegaze', 'Marea que sube', 'Empieza casi en nada. Sube la complejidad y la fuerza para llegar al estallido.', [66, 100],
    { kick: 'X...........x...X.......x...x...', snare: '........X...............X.......', ride: 'x...o...x...o...x...o...x...o...' },
    { more: { crash: 'X...x...x...x...X...x...x...x...', kick: '......x...............x.........' }, busy: { kick: '..x...x...x...x...x...x...x...xx', tom: '..........................x.x.xx' }, ghosts: '...g...g..g...g....g...g..g...g.', fill: 'toms', crash: true }),
  g('muro-rosa', 'Post-metal y shoegaze', 'Muro rosa', 'Batería de shoegaze: recta, con platos abiertos todo el tiempo y redobles que tropiezan.', [88, 130],
    { kick: 'X..x....x.x.....X..x....x.x...x.', snare: '....X.......X.......X.......X..x', openhat: 'x...x...x...x...x...x...x...x...' },
    { more: { crash: 'x.......x.......x.......x.......', kick: '.......x...............x........' }, busy: { snare: '..............xx..............xx', tom: '..........x...............x.....' }, ghosts: '.......g.g.....g.......g.g......', fill: 'rock', crash: true }),
  g('terciopelo', 'Post-metal y shoegaze', 'Terciopelo que gira', 'El ritmo bailable de los noventa debajo de una nube de guitarras.', [92, 112],
    { kick: 'X.....x...x..x..X.....x..xx.....', snare: '....X..o....X.......X..o....X...', hat: 'x.xxx.xxx.xxx.xxx.xxx.xxx.xxx.xx' },
    { swing: 0.12, more: { openhat: '..............x...............x.', perc: 'g.g.g.g.g.g.g.g.g.g.g.g.g.g.g.g.' }, busy: { snare: '.........o.....o.........o.....o' }, ghosts: '.g.......g...g...g.......g...g..', fill: 'funk' }),
  g('losa', 'Post-metal y shoegaze', 'Losa', 'Doom: cada golpe tarda una vida en caer.', [50, 76],
    { kick: 'X.......x.......X.....x.x.......', snare: '........X...............X.......', crash: 'X...x...x...x...X...x...x...x...' },
    { more: { kick: '..............x...............x.' }, busy: { tom: '..........................x.x.xx', kick: '...x...............x............' }, ghosts: '..............g...............g.', fill: 'toms', crash: true }),
  g('susurro-grito', 'Rock', 'Susurro y grito', 'Alternativo de los noventa: verso apretado y listo para reventar en el estribillo.', [104, 128],
    { kick: 'X.....x.x.......X.....x.x.x.....', snare: '....X.......X.......X.......X...', hat: 'X.o.X.o.X.o.X.o.X.o.X.o.X.o.X.o.' },
    { more: { crash: 'X...x...x...x...X...x...x...x...', kick: '...x...............x............' }, busy: { snare: '..............o.x.............xx' }, ghosts: '.......g.g.....g.......g.g.....g', fill: 'rock', crash: true }),
  g('mitad-vacia', 'Pop', 'Mitad vacía', 'Pop alternativo a media velocidad: mucho hueco, palmada seca y un charles nervioso.', [130, 168],
    { kick: 'X.....x.......x.X.....x...x.....', clap: '........X...............X.......', hat: 'x.x.x.x.x.x.x.2.x.x.x.x.x.3.x.x.' },
    { more: { perc: '...x......x........x......x.....', openhat: '..............................x.' }, busy: { rim: '..x........x......x........x..x.', kick: '...........x...............x....' }, fill: 'trap' }),
  g('cristal-roto', 'Pop', 'Cristal roto', 'Bombo partido, aro y chasquidos: pop oscuro de auriculares.', [90, 120],
    { kick: 'X..x......x.....X..x......x..x..', rim: '....x.......x.......x.......x...', perc: '..o...o...o...o...o...o...o...o.' },
    { swing: 0.08, more: { clap: '............x...............x...', hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' }, busy: { hat: '.......2.......3.......2......4.', openhat: '......x...............x.........' }, fill: 'club' }),
  g('perreo-lento', 'Latino', 'Perreo lento', 'Dembow bajo de tempo, con el bombo largo y el aro pegado a la oreja.', [78, 92],
    { kick: 'X.......X.......X.......X.....x.', snare: '...x..x....x..x....x..x....x..x.', rim: '......x.......x.......x.......x.' },
    { more: { hat: '..x...x...x...x...x...x...x...x.', perc: 'x..x..x.x..x..x.x..x..x.x..x..x.' }, busy: { tom: '..........................x.x.x.', hat: '.......2.......2.......2.......3' }, fill: 'latin' }),
  g('romantico', 'Latino', 'Reguetón romántico', 'El mismo tres, tres, dos, con conga, palmada suave y aire para cantar.', [86, 98],
    { kick: 'X...x...X...x...X...x...X...x...', snare: '...o..x....o..x....o..x....o..x.', perc: 'x.gox.go..gox.gox.gox.go..gox.go' },
    { more: { clap: '......x.......x.......x.......x.', hat: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.x.' }, busy: { openhat: '..............x...............x.', rim: '...x..x....x..x....x..x....x..x.' }, fill: 'latin' }),
  g('neoperreo', 'Latino', 'Neoperreo', 'Rápido, metálico y distorsionado, con redobles que se cuelan.', [98, 112],
    { kick: 'X...X...X...X...X...X...X...X...', snare: '...X..X....X..X....X..X....X..X.', hat: 'xoxxxoxxxoxxxoxxxoxxxoxxxoxxxoxx' },
    { more: { cowbell: 'x.....x.....x...x.....x.....x...', clap: '...x..x....x..x....x..x....x..x.' }, busy: { snare: '..............2..............4..', openhat: '..x.......x.......x.......x.....' }, fill: 'club' }),
  ...GENRE_GROOVES,
];
export const grooveById = (id) => GROOVES.find((x) => x.id === id) ?? null;
export const GROOVE_FAMILIES = [...new Set(GROOVES.map((x) => x.family))];

/** Last half bar of a phrase. A letter for the tom says how high it is: a high, b middle, c low. */
const FILLS = {
  rock: { snare: 'x.xxx...', tom: '....abbc', kick: 'x.......' },
  toms: { tom: 'a.ab.bcc', kick: 'x...x...', snare: '..x.....' },
  metal: { snare: 'xxxx....', tom: '....abcc', kick: 'xxxxxxxx' },
  funk: { snare: 'x..x.xgx', kick: '..x....x', openhat: '......x.' },
  soft: { snare: '....o.ox', tom: '......b.' },
  claps: { clap: 'x..x..xx', snare: '....x.xx' },
  club: { snare: 'x.x.xxxx', clap: '....x.x.' },
  trap: { snare: 'x...x.24', hat: '3.3.6...' },
  jungle: { snare: 'x.xx.x2x', kick: '.x..x...' },
  latin: { tom: 'a.aab.cc', snare: '...x..x.', cowbell: 'x...x...' },
  march: { snare: '3.3.4444', kick: 'x...x...' },
  ternary: { snare: 'xxx...', tom: '...abc', kick: 'x.....' },
};
const TOM_PITCH = { a: 4, b: 0, c: -5 };

const strong = (i, ternary) => (ternary ? i % 3 === 0 : i % 4 === 0);

/**
 * Hits of a groove. @returns {{ steps: number, lanes: Record<string, { step, v, roll, shift, tune }[]> }}
 * intensity 0–1 is how hard it is played, complexity 0–1 how much, songSwing what the song already pushes by itself.
 */
export function buildGroove(id, { bars = 2, intensity = 0.7, complexity = 0.5, ghosts = true, fill = false, songSwing = 0 } = {}) {
  const x = grooveById(id);
  if (!x) return null;
  const total = Math.min(bars * STEPS_PER_BAR, MAX_STEPS);
  const per = x.ternary ? 12 : 16;
  const cells = (total / STEPS_PER_BAR) * per;
  const grid = {}; // kind → cell → { v, roll, tune }
  const lay = (text, kind, from = 0, soft = 1) => {
    for (let i = from; i < cells; i++) {
      const c = text[(i - from) % text.length];
      if (c === '.' || (from && i - from >= text.length)) continue;
      const tune = TOM_PITCH[c];
      const roll = '2346'.includes(c) ? Number(c) : 1;
      const v = (tune === undefined ? FORCE[c] ?? 0.72 : 0.85) * soft;
      const own = (grid[kind] ??= {});
      if (!(own[i]?.v > v) || roll > 1) own[i] = { v, roll, tune: tune ?? 0 };
    }
  };
  for (const [kind, text] of Object.entries(x.lanes)) lay(text, kind);
  if (complexity >= 0.4) for (const [kind, text] of Object.entries(x.more ?? {})) lay(text, kind, 0, 0.92);
  if (complexity >= 0.75) for (const [kind, text] of Object.entries(x.busy ?? {})) lay(text, kind, 0, 0.88);
  // Playing less: first the soft decorations go, then everything that is not on a beat, except the bass drum and its answer.
  if (complexity < 0.25) {
    for (const [kind, own] of Object.entries(grid)) {
      for (const [i, hit] of Object.entries(own)) {
        const keep = strong(Number(i), x.ternary) || (['kick', 'snare', 'rim', 'clap'].includes(kind) ? hit.v > 0.6 : complexity >= 0.1 && hit.v > 0.6);
        if (!keep) delete own[i];
        else hit.roll = 1;
      }
    }
  }
  if (ghosts && x.ghosts) lay(x.ghosts, 'snare'); // a written hit is always stronger, so it stays
  if (fill && x.fill) {
    const from = cells - per / 2;
    for (const own of Object.values(grid)) for (const i of Object.keys(own)) if (Number(i) >= from) delete own[i];
    for (const [kind, text] of Object.entries(FILLS[x.fill])) lay(text, kind, from);
  }
  if (x.crash && intensity >= 0.5 && complexity >= 0.25) lay('X'.padEnd(cells, '.'), 'crash');

  const drive = 0.5 + 0.62 * clamp(intensity, 0, 1, 0.7);
  const own = Math.max(0, (x.swing ?? 0) - songSwing);
  const lanes = {};
  for (const [kind, cellsOf] of Object.entries(grid)) {
    const list = Object.entries(cellsOf).map(([i, hit]) => {
      const n = Number(i);
      const at = x.ternary ? (n * 4) / 3 : n;
      const step = Math.round(at);
      const odd = step % 2 === 1;
      // The swing of the song also moves odd steps: a ternary place takes it back to stay exactly on its third.
      const shift = (x.ternary ? at - step - (odd ? songSwing : 0) : odd ? own : 0) + (x.late?.[kind] ?? 0);
      // A gentle rise and fall inside the bar keeps equal letters from sounding like a machine.
      const breath = strong(n, x.ternary) ? 1.04 : n % 2 ? 0.93 : 1;
      return { step, v: Math.round(clamp(hit.v * drive * (hit.v < 0.95 ? breath : 1), 0.05, 1, 0.8) * 100) / 100, roll: hit.roll, shift: clamp(shift, -0.5, 0.5, 0), tune: hit.tune };
    }).filter((h) => h.step < total);
    if (list.length) lanes[kind] = list.sort((a, b) => a.step - b.step);
  }
  return { steps: total, lanes };
}

/** A new drum track that sounds like the ones the song has. `piece` and `tune` say which of several drums of a kind it is;
 * `kit` asks for a recorded piece the song's own kit may not have. */
export function addDrum(p, kind, { piece = null, tune = 0, kit = null } = {}) {
  if (p.tracks.length >= MAX_TRACKS) return null;
  const drums = drumTracks(p);
  const like = drums.find((t) => t.drumParams.kit) ?? drums[0];
  const t = makeTrack({ kind });
  if (libraryEntry(kit)?.pieces[piece]) {
    putSettings(t, { drum: { ...t.drumParams, kit, piece, sample: null, tune: 0 }, reverb: like?.mixer.reverb ?? 0, fx: {} });
    t.group = like?.group ?? null;
  } else if (like) {
    const d = like.drumParams;
    const from = d.kit ? [d.kit, ...LENDERS].find((kit) => pieceFor(kit, kind)) : null;
    const own = from && libraryEntry(from).pieces[piece] ? piece : null;
    const play = from ? own ?? pieceFor(from, kind) : null;
    const plain = { ...d, simulada: from && !roomRecorded(from, play) ? d.simulada ?? d.sala : 0, kit: from ?? null, piece: play, sample: null, tune: from ? 0 : tune, decay: 1, tone: 0.5, drive: 0 };
    putSettings(t, { drum: plain, reverb: 0, fx: {} });
    t.group = like.group ?? null;
  }
  const same = p.tracks.filter((x) => x.name === t.name || x.name.startsWith(`${t.name} `)).length;
  if (same) t.name = `${t.name} ${same + 1}`;
  const at = p.tracks.findLastIndex((x) => x.type === 'drum');
  p.tracks.splice(at + 1, 0, t);
  return t;
}

/** Give a drum that never sounded in this pattern a clip wherever the other drums of the song play it. */
function placeLike(p, t, patternId) {
  if (p.clips.some((c) => c.track === t.id && c.pattern === patternId)) return;
  const model = drumTracks(p).find((x) => x.id !== t.id && p.clips.some((c) => c.track === x.id && c.pattern === patternId));
  if (!model) return;
  for (const c of p.clips.filter((c) => c.track === model.id && c.pattern === patternId)) p.clips.push({ ...c, id: uid('c'), track: t.id });
}

/**
 * Write a groove into a pattern, repeated until it is full. Mutates `p`.
 * mode 'replace' empties the other drums of the pattern, 'keep' leaves the ones the groove does not use.
 * @returns {{ added: string[], missing: string[] }} names of new tracks, and drums that did not fit
 */
export function writeGroove(p, patternId, id, { mode = 'replace', ...options } = {}) {
  const pattern = p.patterns[patternId];
  const built = buildGroove(id, { ...options, bars: pattern.bars, songSwing: p.swing });
  const added = [];
  const missing = [];
  const used = new Set();
  for (const [kind, hits] of Object.entries(built.lanes)) {
    let t = p.tracks.find((x) => x.type === 'drum' && x.kind === kind);
    if (!t) {
      t = addDrum(p, kind);
      if (!t) { missing.push(KINDS[kind].name); continue; }
      added.push(t.name);
    }
    used.add(t.id);
    placeLike(p, t, patternId);
    const steps = editSteps(pattern, t.id);
    steps.fill(0);
    delete pattern.rolls[t.id];
    dropDetail(pattern, t.id);
    for (const h of hits) {
      steps[h.step] = h.v;
      if (h.roll > 1) (pattern.rolls[t.id] ??= {})[h.step] = h.roll;
      if (Math.abs(h.shift) > 0.005) setDetail(pattern, t.id, h.step, 'shift', h.shift);
      if (h.tune) setDetail(pattern, t.id, h.step, 'tune', h.tune);
    }
  }
  for (const t of drumTracks(p)) {
    if (used.has(t.id) || (mode === 'keep' && !p.tracks.some((x) => used.has(x.id) && x.kind === t.kind))) continue;
    delete pattern.drums[t.id];
    delete pattern.rolls[t.id];
    dropDetail(pattern, t.id);
  }
  return { added, missing };
}
