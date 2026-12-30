// More families and variants for the song generator. Every entry is a production recipe (tempo, scale,
// rhythm, sounds) described in general terms; nothing here quotes a song or names an artist.
const FOUR = 'x...x...x...x...';
const BACK = '....x.......x...';
const HALF = '........x.......';
const EIGHT = 'x.x.x.x.x.x.x.x.';
const OFF = '..x...x...x...x.';
const SIXTEEN = 'xoxoxoxoxoxoxoxo';
const RUN = 'xxxxxxxxxxxxxxxx';
const DEMBOW = '...x..x....x..x.';
const CLAVE = 'x..x..x...x.x...';

/**
 * v(id, name, desc, 'bpm key mode swing', progressions, drums, { bass, arp, lead, pad }, { sounds }, extras)
 * Melodic parts are pairs «style:preset»; progressions are «verse|chorus» as scale degrees.
 */
function v(id, name, desc, [bpm, key, mode, swing = 0], progs, drums, parts, extra = {}) {
  const [prog, progB] = progs.split('|').map((x) => [...x].map(Number));
  const sub = { id, name, desc, bpm, key, mode, swing, prog, progB, drums, sound: {}, ...extra };
  for (const role of ['bass', 'arp', 'lead', 'pad']) {
    const [style, preset] = (parts[role] ?? 'none').split(':');
    sub[role] = style;
    if (preset) sub.sound[role] = preset;
  }
  return sub;
}

/** Added to the families that already existed (same ids, so old songs keep opening). */
export const MORE_VARIANTS = {
  synthwave: [
    v('chillwave', 'Chillwave', 'Verano en una foto vieja: tempo flojo, acordes lavados y cinta gastada.', [92, 5, 'dorian', 0.08], '0354|3400', { kick: 'x.....x...x.....', snare: BACK, hat: EIGHT }, { bass: 'root4:subPluck', arp: 'half:pliegueNube', lead: 'hook:prismaFlauta', pad: 'sustain:padWarm' }, { kit: 'lofi' }),
    v('vaporwave', 'Vaporwave', 'Centro comercial soñado: todo lento, brillante y un poco borroso.', [78, 3, 'lydian', 0.04], '0140|3140', { kick: 'x.......x..x....', snare: BACK, hat: EIGHT }, { bass: 'root4:graveDedos', arp: 'charleston:prismaTeclas', lead: 'sparse:prismaCampana', pad: 'sustain:nieblaCristal' }, { kit: 'retro80' }),
    v('chiptune', 'Chiptune', 'Consola de bolsillo: ondas cuadradas, arpegios imposibles y ritmo de plataforma.', [150, 0, 'ionian'], '0453|5340', { kick: 'x...x...x...x.x.', snare: BACK, hat: EIGHT }, { bass: 'octave8:squareLead', arp: 'up16:toy', lead: 'hook:squareLead' }, { kit: 'retro80' }),
  ],
  metal: [
    v('deathcore', 'Deathcore', 'Ráfagas, voces de cueva y un parón que abre el suelo.', [128, 9, 'phrygian'], '0010|0510', { kick: 'x.x.x.xxx.x.x.xx', snare: HALF, crash: 'x...............' }, { bass: 'followKick:chug', arp: 'riff16:guitarHigh', pad: 'sustain:nieblaAbismo' }, { kit: 'metal' }),
    v('postmetal', 'Post-metal', 'Crece durante minutos: del susurro a una montaña que se cae despacio.', [74, 2, 'aeolian'], '0052|5263', { kick: 'x.........x.....', snare: HALF, ride: 'x...x...x...x...' }, { bass: 'root4:graveLargo', arp: 'updown8:steel', lead: 'tremolo:guitarLead', pad: 'sustain:nieblaAire' }, { kit: 'metal', master: { reverbSize: 4, reverbDecay: 2 } }),
    v('melodeath', 'Death melódico', 'Melodías a dos guitarras sobre doble bombo. Triste y veloz.', [172, 2, 'aeolian'], '0526|0563', { kick: RUN, snare: BACK, ride: EIGHT }, { bass: 'root8:chug', arp: 'gallopRiff:guitarHigh', lead: 'hook:guitarLead', pad: 'sustain:nieblaCuerdas' }, { kit: 'metal' }),
    v('metalalt', 'Metal alternativo', 'Verso íntimo con electrónica y un coro para cantar con los ojos cerrados.', [98, 1, 'aeolian'], '0526|5260', { kick: 'x..x....x.x.....', snare: BACK, hat: EIGHT }, { bass: 'root8:chug', arp: 'updown8:steel', lead: 'powerLong:guitarHigh', pad: 'sustain:padDark' }, { kit: 'metal' }),
    v('electronicore', 'Electronicore', 'Riff cortado y sintes de estadio: fiesta y choque en la misma canción.', [150, 4, 'aeolian'], '0526|5260', { kick: 'x..xx..xx..x.x..', snare: BACK, hat: EIGHT, openhat: OFF }, { bass: 'followKick:chug', arp: 'riff:guitarHigh', lead: 'hook:neonHimno', pad: 'sustain:strings' }, { kit: 'metal', drumsB: { kick: 'x.x.x.xxx.x.x.xx', snare: BACK, crash: FOUR } }),
    v('thrash', 'Thrash', 'Galope rapidísimo, caja en contratiempo y palm mute sin respiro.', [184, 4, 'phrygian'], '0010|0510', { kick: 'x.x.x.x.x.x.x.x.', snare: '..x...x...x...x.', hat: EIGHT }, { bass: 'gallop:chug', arp: 'gallopRiff:guitarHigh' }, { kit: 'metal', drumsB: { kick: RUN, snare: BACK, crash: 'x.......x.......' } }),
    v('death', 'Death metal', 'Doble bombo continuo, afinación hundida y escalas que incomodan.', [176, 11, 'locrian'], '0010|0140', { kick: RUN, snare: '..x...x...x...x.', ride: EIGHT }, { bass: 'root8:chug', arp: 'riff16:guitarHigh', pad: 'sustain:nieblaAbismo' }, { kit: 'metal' }),
    v('black', 'Black metal', 'Ráfagas, trémolo helado y un coro lejano detrás de la tormenta.', [186, 9, 'harmonicMinor'], '0505|0365', { kick: EIGHT, snare: '.x.x.x.x.x.x.x.x', ride: EIGHT }, { bass: 'root8:reese', arp: 'tremolo:guitarHigh', pad: 'sustain:nieblaCoro' }, { kit: 'metal', drumsB: { kick: RUN, snare: BACK, crash: 'x.......x.......' } }),
    v('doom', 'Doom', 'Un acorde pesa una tonelada. Lento, grave y con mucho aire entre golpes.', [66, 2, 'aeolian'], '0010|0506', { kick: 'x.........x.....', snare: HALF, ride: 'x...x...x...x...' }, { bass: 'reese:chug', arp: 'powerLong:guitarHigh', pad: 'sustain:nieblaAbismo' }, { kit: 'rock' }),
    v('numetal', 'Nu metal', 'Groove de hip hop con guitarras graves: rebote en la estrofa, muro en el coro.', [98, 1, 'phrygian', 0.06], '0010|5605', { kick: 'x..x..x...x.....', snare: BACK, hat: EIGHT }, { bass: 'followKick:chug', arp: 'riff:guitarHigh', lead: 'sparse:pliegueDigital' }, { kit: 'metal', arpB: 'powerLong', drumsB: { kick: 'x.x...x.x.x...x.', snare: BACK, crash: FOUR } }),
    v('power', 'Power metal', 'Épica a toda velocidad: galope, teclados heroicos y coro de espada en alto.', [160, 4, 'aeolian'], '0562|5623', { kick: 'x.xxx.xxx.xxx.xx', snare: BACK, ride: EIGHT }, { bass: 'gallop:chug', arp: 'gallopRiff:guitarHigh', lead: 'hook:neonMetal', pad: 'sustain:nieblaCuerdas' }, { kit: 'metal', arpB: 'powerLong' }),
    v('industrialmetal', 'Metal industrial', 'Máquina a negras, riff cuadrado y sinte que chirría.', [118, 0, 'phrygian'], '0000|0510', { kick: FOUR, snare: BACK, clap: BACK, hat: SIXTEEN }, { bass: 'root8:bassDark', arp: 'riff:guitarHigh', lead: 'random16:pliegueSierra' }, { kit: 'club' }),
    v('gothic', 'Metal gótico', 'Terciopelo negro: guitarras largas, órgano y melodía de medianoche.', [92, 2, 'harmonicMinor'], '0534|5340', { kick: 'x.....x.x.......', snare: BACK, hat: EIGHT }, { bass: 'root8:chug', arp: 'powerLong:guitarHigh', lead: 'hook:guitarLead', pad: 'sustain:pliegueOrgano' }, { kit: 'rock' }),
  ],
  hiphop: [
    v('rage', 'Rage', 'Sintes que chillan, 808 enorme y energía de primera fila.', [154, 6, 'phrygian'], '0051|0510', { kick: 'x.....x...x..x..', snare: HALF, hat: SIXTEEN }, { bass: 'sub808:bass808', arp: 'up16:supersaw', lead: 'hook:squareLead' }, { kit: 'trap' }),
    v('drill', 'Drill', '808 que resbala entre notas, caja que llega tarde y charles en tresillo.', [142, 6, 'harmonicMinor'], '0050|0540', { kick: 'x.....x...x.....x..x......x.....', snare: '......x.......x.', hat: 'x..x..x.x..x..x.', rim: '..........x.....' }, { bass: 'slide808:graveDesliza', arp: 'sparse:piano', pad: 'sustain:nieblaCuerdas' }, { kit: 'trap' }),
    v('phonk', 'Phonk', 'Cencerro en primer plano, 808 roto y sensación de derrape nocturno.', [130, 5, 'phrygian'], '0000|0100', { kick: 'x..x..x.x..x..x.', clap: BACK, hat: SIXTEEN }, { bass: 'followKick:graveRoto', arp: 'cowbell:maderaVidrio', pad: 'none' }, { kit: 'trap', names: { arp: ['Cencerro afinado', 'cowbell'] } }),
    v('gfunk', 'G-funk', 'Bajo redondo que camina, silbido de sinte agudo y coche despacio.', [94, 0, 'dorian', 0.12], '0030|0434', { kick: 'x......x..x.....', snare: BACK, clap: BACK, hat: EIGHT }, { bass: 'funk:graveDedos', arp: 'charleston:prismaTeclas', lead: 'hook:whistle', pad: 'none' }, { kit: 'lofi' }),
    v('trapmetal', 'Trap metal', '808 saturado, guitarra afilada y una caja que parece un portazo.', [150, 1, 'phrygian'], '0010|0010', { kick: 'x.....x.x..x....', snare: HALF, clap: HALF, hat: 'xxxxxxxxxxxxXxXx' }, { bass: 'sub808:graveRoto', arp: 'riff:guitarHigh', pad: 'sustain:nieblaAbismo' }, { kit: 'trap' }),
  ],
  house: [
    v('disco', 'Disco', 'Bombo a negras, bajo en octavas, cuerdas y guitarra que rasca.', [118, 9, 'dorian'], '0362|3625', { kick: FOUR, snare: BACK, openhat: OFF, hat: SIXTEEN, perc: SIXTEEN }, { bass: 'octave8:graveDedos', arp: 'chank:steel', lead: 'hook:nieblaCuerdas', pad: 'half:strings' }, { kit: 'acoustic' }),
    v('garage', 'UK garage', 'Ritmo que cojea con elegancia, bajo elástico y acordes de órgano.', [132, 7, 'aeolian', 0.22], '0536|5630', { kick: 'x.........x.....', clap: BACK, hat: '..x..xx...x..xx.', rim: '.......x.....x..' }, { bass: 'garage:prismaBajo', arp: 'charleston:pliegueOrgano', lead: 'sparse:pliegueVocal' }, { kit: 'club' }),
    v('amapiano', 'Amapiano', 'Sin prisa: shaker constante, bajo de tronco que conversa y piano suave.', [112, 5, 'aeolian', 0.1], '0364|3640', { kick: FOUR, perc: SIXTEEN, rim: '...x..x....x....', clap: '............x...' }, { bass: 'log:maderaBalafon', arp: 'charleston:piano', pad: 'sustain:padWarm' }, { kit: 'club', names: { bass: ['Bajo de tronco', 'marimba'] } }),
  ],
  techno: [
    v('trance', 'Trance', 'Arpegio que sube al cielo, bajo a contratiempo y coro para levantar los brazos.', [138, 9, 'aeolian'], '0526|5602', { kick: FOUR, clap: BACK, openhat: OFF, hat: SIXTEEN }, { bass: 'rolling:neonBajo', arp: 'up16:neonPluck', lead: 'hook:neonHimno', pad: 'sustain:neonCielo' }, { kit: 'club' }),
    v('hardstyle', 'Hardstyle', 'Bombo distorsionado que manda, melodía de himno y energía de festival.', [150, 6, 'aeolian'], '0526|5623', { kick: FOUR, clap: BACK, openhat: OFF }, { bass: 'offbeat:graveRoto', arp: 'stabs:neonAcorde', lead: 'hook:neonHimno' }, { kit: 'club', kickDrive: 0.7 }),
    v('electro', 'Electro', 'Caja de ritmos seca, bajo mordido y robots con buen gusto.', [126, 4, 'phrygian'], '0010|0510', { kick: 'x..x......x.....', snare: BACK, hat: SIXTEEN, cowbell: '..x...x....x....' }, { bass: 'funk:prismaBajo', arp: 'random16:pliegueDigital', pad: 'none' }, { kit: 'retro80' }),
  ],
  dnb: [
    v('dubstep', 'Dubstep', 'Medio tiempo, silencio y un bajo que habla.', [140, 5, 'phrygian'], '0000|0100', { kick: 'x.........x.....', snare: HALF, hat: 'x..x..x.x..x..x.' }, { bass: 'reese:graveLargo', arp: 'wobble:pliegueSierra', pad: 'sustain:nieblaAbismo' }, { kit: 'club' }),
  ],
  pop: [
    v('darkpop', 'Dark pop', 'Bajo que susurra, chasquidos y una voz muy cerca del oído.', [88, 0, 'aeolian'], '0053|5264', { kick: 'x.....x.x.......', clap: HALF, hat: 'x..x..x.x..x..x.' }, { bass: 'sub808:bass808', arp: 'pianoBallad:piano', pad: 'sustain:padDark' }, { kit: 'trap' }),
    v('popvariant', 'Pop de radio', 'Directo y brillante: gancho corto, bajo que baila y palmas.', [112, 2, 'ionian'], '5304|3450', { kick: FOUR, snare: BACK, clap: BACK, hat: SIXTEEN }, { bass: 'funk:prismaBajo', arp: 'stabs:neonAcorde', lead: 'hook:pliegueVocal', pad: 'sustain:neonCielo' }, { kit: 'club' }),
    v('ballad', 'Balada', 'Piano y voz primero; la batería entra cuando ya duele.', [70, 7, 'ionian'], '0453|5340', {}, { bass: 'root4:graveDedos', arp: 'pianoBallad:piano', pad: 'sustain:nieblaCuerdas' }, { kit: 'acoustic', drumsB: { kick: 'x.......x.x.....', snare: BACK, hat: EIGHT, crash: 'x...............' } }),
    v('kpop', 'Pop coreano', 'Cambios constantes: estrofa seca, precoro enorme y estribillo de baile.', [124, 1, 'aeolian'], '0526|5601', { kick: 'x..x..x...x.....', snare: BACK, clap: BACK, hat: SIXTEEN }, { bass: 'garage:prismaBajo', arp: 'stabs:neonMetal', lead: 'hook:neonHimno', pad: 'sustain:pliegueNube' }, { kit: 'trap', drumsB: { kick: FOUR, clap: BACK, openhat: OFF, hat: SIXTEEN } }),
    v('hyperpop', 'Hyperpop', 'Azúcar y chispas: todo agudo, saturado y a punto de romperse.', [160, 3, 'ionian'], '3450|5340', { kick: 'x..x..x.x..x..x.', snare: BACK, clap: BACK, hat: RUN }, { bass: 'sub808:graveRoto', arp: 'up16:pliegueDigital', lead: 'hook:neonHimno' }, { kit: 'trap' }),
    v('folkpop', 'Folk pop', 'Guitarra de cocina, palmas y coro de amigos.', [104, 7, 'ionian'], '0530|3450', { kick: FOUR, perc: EIGHT }, { bass: 'root4:graveDedos', arp: 'strumFolk:steel', lead: 'sparse:maderaKalimba', pad: 'none' }, { kit: 'acoustic', drumsB: { kick: FOUR, clap: BACK, perc: SIXTEEN } }),
    v('surreal', 'Pop surrealista', 'Bajo saltarín, silbido y un teclado de juguete muy serio.', [122, 2, 'mixolydian', 0.1], '0063|3060', { kick: 'x.....x.x.......', snare: BACK, perc: SIXTEEN, cowbell: 'x..x..x...x.x...' }, { bass: 'octave8:subPluck', arp: 'stabs:organ', lead: 'hook:whistle' }, { kit: 'acoustic' }),
  ],
  ambient: [
    v('newage', 'New age', 'Jardín al amanecer: kalimba, flauta de aire y nada que corra.', [64, 7, 'lydian'], '0304|3040', {}, { bass: 'reese:graveLargo', arp: 'updown8:maderaKalimba', lead: 'sparse:prismaFlauta', pad: 'sustain:nieblaAire' }),
  ],
  latin: [
    v('neoperreo', 'Neoperreo', 'Dembow oscuro con sintes de otro planeta.', [102, 5, 'phrygian'], '0051|0510', { kick: FOUR, snare: DEMBOW, hat: EIGHT }, { bass: 'dembow:bass808', arp: 'stabs:pluck', lead: 'hook:squareLead', pad: 'sustain:padDark' }, { kit: 'urbano' }),
    v('dembow', 'Dembow', 'Rápido, repetido y pegajoso: la calle a las cuatro de la tarde.', [118, 7, 'aeolian'], '0000|0050', { kick: FOUR, snare: DEMBOW, hat: SIXTEEN }, { bass: 'dembow:bass808', arp: 'stabs:pluck', lead: 'sparse:whistle' }, { kit: 'urbano' }),
    v('salsa', 'Salsa', 'Clave, tumbao y piano montuno; los metales contestan en el coro.', [96, 2, 'dorian'], '0340|0344', { rim: CLAVE, cowbell: 'x...x.x.x...x.x.', tom: '......x.......xx', perc: SIXTEEN }, { bass: 'tumbao:graveDedos', arp: 'montuno:piano', lead: 'brass:neonMetal' }, { kit: 'acoustic', names: { tom: ['Congas', 'conga'], rim: ['Clave', 'rim'], lead: ['Metales', 'trumpet'] }, tune: { tom: 7 } }),
    v('bachata', 'Bachata', 'Requinto que llora en corcheas, bongó y bajo con tres golpes.', [126, 9, 'aeolian'], '0564|3064', { rim: 'x.x.x.x.x.x.x.xx', perc: SIXTEEN, kick: 'x.......x...x...' }, { bass: 'bachata:graveDedos', arp: 'requinto:nylon', pad: 'none' }, { kit: 'acoustic', names: { rim: ['Bongó', 'conga'], perc: ['Güira', 'perc'], arp: ['Requinto', 'acoustic'] } }),
    v('merengue', 'Merengue', 'Tambora a mil, güira sin descanso y metales de carnaval.', [148, 7, 'ionian'], '0440|0340', { kick: FOUR, tom: '....x.x.....xxxx', perc: RUN }, { bass: 'cumbia:graveDedos', arp: 'montuno:pliegueOrgano', lead: 'brass:neonMetal' }, { kit: 'acoustic', names: { tom: ['Tambora', 'tom'], perc: ['Güira', 'perc'], lead: ['Metales', 'trumpet'] } }),
    v('bossa', 'Bossa nova', 'Guitarra de nylon, aro suave y la voz casi en un susurro.', [124, 5, 'ionian'], '0141|3520', { rim: CLAVE, hat: SIXTEEN, kick: 'x..xx..xx..xx..x' }, { bass: 'bossa:graveDedos', arp: 'bossa:nylon', lead: 'sparse:prismaFlauta' }, { kit: 'lofi' }),
    v('tango', 'Tango', 'Marcato de cuatro golpes, cuerdas dramáticas y silencios con intención.', [116, 9, 'harmonicMinor'], '0340|3504', { rim: '............x.xx' }, { bass: 'root4:graveDedos', arp: 'marcato:piano', lead: 'hook:pliegueOrgano', pad: 'half:nieblaCuerdas' }, { kit: 'acoustic', names: { lead: ['Bandoneón', 'accordion'] } }),
  ],
};

/** Families that did not exist before 0.3.0. */
export const NEW_FAMILIES = [
  { id: 'rock', name: 'Rock', subgenres: [
    v('shoegaze', 'Shoegaze', 'Un muro rosa de guitarras y la voz escondida detrás.', [104, 4, 'ionian'], '0302|3045', { kick: 'x..x..x.x..x....', snare: BACK, hat: EIGHT }, { bass: 'root8:graveDedos', arp: 'chank:steel', lead: 'powerLong:guitarHigh', pad: 'sustain:nieblaAire' }, { kit: 'rock', master: { reverbSize: 4.5, reverbDecay: 1.8 } }),
    v('dreampop', 'Dream pop', 'Guitarras con brillo de agua, batería lejana y mucha nostalgia.', [92, 9, 'ionian'], '0354|3052', { kick: 'x.......x.x.....', snare: BACK, hat: EIGHT }, { bass: 'root4:graveDedos', arp: 'updown8:steel', lead: 'sparse:prismaCampana', pad: 'sustain:padGlass' }, { kit: 'rock', master: { reverbSize: 3.6 } }),
    v('emo', 'Emo', 'Arpegios que tiemblan, caja abierta y un estribillo a gritos.', [150, 2, 'ionian'], '0453|5304', { kick: 'x..x..x.x.x.....', snare: BACK, hat: EIGHT }, { bass: 'root8:graveDedos', arp: 'updown8:steel', lead: 'powerLong:guitarHigh' }, { kit: 'rock' }),
    v('altrock', 'Rock alternativo', 'Estrofa contenida, coro con dos muros de guitarra.', [116, 4, 'aeolian'], '0526|5260', { kick: 'x......xx.......', snare: BACK, hat: EIGHT }, { bass: 'root8:graveDedos', arp: 'updown8:steel', lead: 'powerLong:guitarHigh' }, { arpB: 'strumFolk', drumsB: { kick: 'x..x..x.x..x....', snare: BACK, openhat: FOUR, crash: 'x...............' } }),
    v('classicrock', 'Rock clásico', 'Riff de carretera, órgano y batería grande.', [122, 9, 'mixolydian'], '0063|3060', { kick: 'x.....x.x.......', snare: BACK, hat: EIGHT }, { bass: 'root8:graveDedos', arp: 'riff:guitarHigh', lead: 'hook:guitarLead', pad: 'half:pliegueOrgano' }),
    v('punk', 'Punk', 'Tres acordes, cero paciencia.', [182, 9, 'ionian'], '0340|3400', { kick: 'x...x.x.x...x.x.', snare: BACK, hat: EIGHT }, { bass: 'root8:chug', arp: 'down8:guitarHigh' }, { drumsB: { kick: 'x...x.x.x...x.x.', snare: BACK, crash: FOUR } }),
    v('poppunk', 'Pop punk', 'Palm mute en la estrofa, coro de saltar en la habitación.', [168, 2, 'ionian'], '0453|3405', { kick: 'x.....x.x.x.....', snare: BACK, hat: EIGHT }, { bass: 'root8:graveDedos', arp: 'down8:guitarHigh', lead: 'hook:guitarLead' }, { drumsB: { kick: 'x..x..x.x..x..x.', snare: BACK, crash: FOUR } }),
    v('grunge', 'Grunge', 'Suave, fuerte, suave: guitarra sucia y desgana bien afinada.', [112, 1, 'aeolian'], '0352|0563', { kick: 'x..x....x.x.....', snare: BACK, hat: EIGHT }, { bass: 'root8:graveDedos', arp: 'chank:guitarHigh' }, { arpB: 'down8', drumsB: { kick: 'x..x..x.x.x.....', snare: BACK, openhat: FOUR, crash: 'x...............' } }),
    v('indie', 'Indie', 'Guitarras limpias que bailan y un ritmo que no se despeina.', [128, 4, 'ionian'], '0532|3504', { kick: FOUR, snare: BACK, openhat: OFF, hat: SIXTEEN }, { bass: 'root8:graveDedos', arp: 'chank:steel', lead: 'hook:toy' }),
    v('postrock', 'Post-rock', 'Una idea pequeña que crece hasta llenar el horizonte.', [84, 2, 'ionian'], '0530|3504', { ride: EIGHT, kick: 'x...............' }, { bass: 'reese:graveLargo', arp: 'updown8:steel', lead: 'tremolo:guitarLead', pad: 'sustain:nieblaAire' }, { drumsB: { kick: 'x.....x.x.......', snare: BACK, ride: EIGHT, crash: 'x.......x.......' } }),
    v('bluesrock', 'Blues rock', 'Tres acordes con barro en las botas y una guitarra que contesta.', [96, 9, 'mixolydian', 0.3], '0300|3040', { kick: 'x.....x.x.......', snare: BACK, hat: EIGHT }, { bass: 'walking:graveDedos', arp: 'charleston:organ', lead: 'hook:guitarLead' }),
    v('surfrock', 'Surf rock', 'Trémolo con reverb de muelle y toms que rompen como olas.', [160, 4, 'phrygianDominant'], '0010|0610', { kick: FOUR, snare: '..xx..x...xx..x.', ride: EIGHT }, { bass: 'root8:graveDedos', arp: 'chank:steel', lead: 'tremolo:guitarLead' }),
    v('israelirock', 'Rock israelí', 'Emoción de fogata con guitarras grandes. Pide letra en hebreo.', [106, 4, 'aeolian'], '0364|5602', { kick: 'x.....x.x.......', snare: BACK, hat: EIGHT }, { bass: 'root8:graveDedos', arp: 'strumFolk:steel', lead: 'hook:guitarLead', pad: 'half:strings' }),
  ] },
  { id: 'reggae', name: 'Reggae y dub', subgenres: [
    v('roots', 'Roots reggae', 'Golpe en el tres, guitarra al aire y un bajo que cuenta la historia.', [74, 9, 'aeolian', 0.08], '0303|5630', { kick: HALF, rim: HALF, hat: EIGHT }, { bass: 'onedrop:graveDedos', arp: 'skank:steel', pad: 'bubble:organ' }, { names: { arp: ['Guitarra a contratiempo', 'acoustic'], pad: ['Órgano', 'organ'] } }),
    v('dub', 'Dub', 'Quita casi todo y deja que el eco toque el resto.', [70, 2, 'aeolian', 0.06], '0000|0300', { kick: HALF, snare: HALF, hat: OFF }, { bass: 'onedrop:graveLargo', arp: 'skank:pliegueOrgano', lead: 'sparse:whistle' }, { mix: { arp: { mixer: { delay: 0.55, reverb: 0.4 } }, lead: { mixer: { delay: 0.6, reverb: 0.5 } }, snare: { mixer: { delay: 0.25, reverb: 0.3 } } } }),
    v('ska', 'Ska', 'Contratiempo a la carrera, metales y zapatos a cuadros.', [156, 0, 'ionian'], '0534|3450', { kick: FOUR, snare: BACK, hat: EIGHT }, { bass: 'walking:graveDedos', arp: 'skank:steel', lead: 'brass:neonMetal' }, { names: { lead: ['Metales', 'trumpet'] } }),
    v('dancehall', 'Dancehall', 'Ritmo de patio: bombo 3-3-2, sub gordo y gancho corto.', [100, 6, 'aeolian'], '0050|0560', { kick: 'x..x..x...x.....', snare: '......x.......x.', hat: EIGHT, rim: '...x.......x....' }, { bass: 'dembow:graveDembow', arp: 'stabs:maderaPailas', lead: 'hook:prismaTrompa' }, { kit: 'urbano' }),
  ] },
  { id: 'soul', name: 'Soul, funk y jazz', subgenres: [
    v('funk', 'Funk', 'Todo cae en el uno. Bajo que habla y guitarra que rasca.', [104, 4, 'mixolydian', 0.06], '0000|3300', { kick: 'x.....x...x..x..', snare: '....x..o.o..x..o', hat: SIXTEEN }, { bass: 'funk:graveDedos', arp: 'chank:steel', lead: 'brass:neonMetal' }, { names: { lead: ['Metales', 'trumpet'] } }),
    v('soulvariant', 'Soul', 'Batería calentita, órgano y un coro que abraza.', [84, 5, 'ionian', 0.12], '0514|3425', { kick: 'x.....x.x.......', snare: BACK, hat: EIGHT, perc: BACK }, { bass: 'walking:graveDedos', arp: 'charleston:prismaTeclas', pad: 'half:organ', lead: 'sparse:steel' }, { kit: 'lofi' }),
    v('rnb', 'R&B', 'Acordes de terciopelo, chasquidos y mucho espacio para la voz.', [72, 3, 'dorian', 0.1], '1405|3214', { kick: 'x......x..x.....', snare: BACK, hat: 'x.x.x.xxx.x.x.x.', rim: '.............x..' }, { bass: 'sub808:graveDembow', arp: 'charleston:prismaTeclas', pad: 'sustain:pliegueNube' }, { kit: 'trap' }),
    v('jazz', 'Jazz', 'Contrabajo que camina, ride con swing y acordes con séptima.', [132, 10, 'dorian', 0.33], '1404|1405', { ride: 'x...x.x.x...x.x.', hat: BACK, kick: 'o.........o.....' }, { bass: 'walking:graveDedos', arp: 'charleston:piano', lead: 'hook:prismaTrompa' }, { kit: 'lofi' }),
    v('gospel', 'Góspel', 'Órgano, palmas y un coro que levanta el techo.', [92, 8, 'ionian', 0.18], '0345|3450', { kick: 'x.....x.x.......', clap: BACK, perc: EIGHT, snare: BACK }, { bass: 'walking:graveDedos', arp: 'pianoBallad:piano', pad: 'half:pliegueOrgano', lead: 'sparse:nieblaCoro' }),
  ] },
  { id: 'mundo', name: 'Raíces del mundo', subgenres: [
    v('afrobeat', 'Afrobeats', 'Percusión que conversa, bajo suave y melodía pegajosa.', [104, 6, 'aeolian', 0.05], '5304|3560', { kick: 'x..x..x...x.....', rim: '..x..x....x..x..', perc: SIXTEEN, hat: OFF }, { bass: 'garage:graveDembow', arp: 'charleston:maderaMarimba', lead: 'hook:prismaFlauta' }, { kit: 'urbano' }),
    v('mizrahi', 'Pop mizrají', 'Escala del desierto, darbuka y cuerdas que adornan.', [100, 2, 'phrygianDominant'], '0010|0610', { tom: 'x.xx..x.x...x.xx', perc: SIXTEEN, clap: BACK }, { bass: 'dembow:graveDembow', arp: 'requinto:nylon', lead: 'hook:nieblaCuerdas' }, { kit: 'urbano', names: { tom: ['Darbuka', 'conga'], arp: ['Laúd', 'acoustic'], lead: ['Cuerdas', 'strings'] }, tune: { tom: 6 } }),
    v('flamenco', 'Flamenco pop', 'Palmas, cajón y guitarra española con aire frigio.', [110, 4, 'phrygianDominant'], '3210|0121', { kick: 'x.....x...x.....', clap: '..x.x..x..x.x..x', perc: EIGHT }, { bass: 'root4:graveDedos', arp: 'guitar:nylon', lead: 'sparse:nylon' }, { names: { kick: ['Cajón', 'tom'], clap: ['Palmas', 'clap'] } }),
    v('country', 'Country', 'Tren de escobillas, acústica alegre y una historia con principio y fin.', [112, 7, 'ionian'], '0340|3040', { kick: FOUR, snare: 'oxoxoxoxoxoxoxox' }, { bass: 'cumbia:graveDedos', arp: 'strumFolk:steel', lead: 'hook:steel' }),
  ] },
];

/** Order of the families in the start screen. */
export const FAMILY_ORDER = ['metal', 'rock', 'synthwave', 'pop', 'hiphop', 'latin', 'reggae', 'house', 'techno', 'dnb', 'soul', 'mundo', 'ambient'];

/** Picture of a variant when its file is not simply «id.webp». */
export const VARIANT_ART = {
  outrun: 'synthwave', dreamwave: 'ondas2', deep: 'deephouse', tech: 'techno', progressive: 'proghouse', industrial: 'industrialtechno', melodic: 'melodictechno',
  electronicore: 'electronicore2', popvariant: 'pop', soulvariant: 'soul',
};
export const artOf = (id) => VARIANT_ART[id] ?? id;
