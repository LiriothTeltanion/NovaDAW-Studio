// Géneros: sounds with one job each, from the crypt to the radio. Every engine takes part.
import { bank, route } from './kit.js';

const all = {};
const use = (engine) => { const [sounds, add] = bank(engine); return (...args) => { add(...args); Object.assign(all, sounds); }; };
const clasico = use('subtractive'), neon = use('neon'), grave = use('grave'), prisma = use('prisma'), pliegue = use('pliegue'), madera = use('madera'), niebla = use('niebla'), cuerda = use('pluck'), valvula = use('guitar');
export default all;

const FOG = { attack: 0.4, decay: 0.5, sustain: 1, release: 1.6, envAmount: 0, width: 0.9 };
const OPEN = { envAmount: 0, resonance: 0.7 };
const HIT = { envAmount: 0, attack: 0.003, decay: 1.4, sustain: 0 };
const amp = (value) => ({ fx: { amp: value } });

// ---------- extreme metal ----------
valvula('geMotosierra', 'guitar', 'Motosierra de Estocolmo', 'death metal · agresivo · sucio', 'La distorsión sueca de los noventa: medios que muerden y ningún hueco. Trémolo y quintas graves.',
  { cutoff: 4800, decay: 1.6, release: 0.05, velSens: 0.3, detune: 0, width: 0, drive: 0.5 }, { uni: 2, uniWide: 1, body: 0.55, velTone: 0.4, fx: { warm: 0.85, warmType: 'duro', warmTone: 0.75 } }, amp(1));
valvula('geTremoloHelado', 'guitar', 'Trémolo helado', 'black metal · brillante · largo', 'Púa a semicorcheas sobre acordes menores, sin graves y con un valle entero detrás.',
  { cutoff: 10500, decay: 1.5, release: 0.22, velSens: 0.25, detune: 5, width: 0.5 }, { uni: 2, uniWide: 1, drift: 0.4, body: 0.08, velTone: 0.4, mods: [route('rueda>cutoff', -0.4)], fx: { warm: 0.4, warmType: 'duro', warmTone: 0.85, room: 0.4, roomType: 'catedral', roomSize: 4.5, roomTone: 0.7 } }, amp(0.9));
valvula('geOchoCuerdas', 'guitar', 'Ocho cuerdas', 'metalcore · agresivo · corto', 'Riff grave y percusivo, con la puerta de ruido cerrada entre nota y nota.',
  { cutoff: 5200, decay: 0.34, release: 0.02, velSens: 0.55, detune: 0, width: 0 }, { uni: 2, uniWide: 1, body: 0.35, velTone: 0.9, fx: { warm: 0.45, warmType: 'valvula' } }, amp(0.95));
valvula('geLosaDoom', 'guitar', 'Losa de doom', 'doom · oscuro · largo', 'Una nota y se acabó el compás: grave, espesa y con el altavoz temblando.',
  { cutoff: 3000, decay: 2, release: 0.3, velSens: 0.35, detune: 6, width: 0.4 }, { uni: 3, uniWide: 1, drift: 0.7, body: 0.85, velTone: 0.5, fx: { warm: 0.75, warmType: 'valvula', warmTone: 0.35, room: 0.2, roomType: 'sala', roomSize: 2 } }, amp(0.95));
valvula('geMuroTerciopelo', 'guitar', 'Muro de terciopelo', 'shoegaze · ancho · con movimiento', 'Acordes con la palanca en la mano: todo sube y baja un pelo, y la cola llega al revés.',
  { cutoff: 6200, decay: 2, release: 0.9, velSens: 0.25, detune: 12, width: 0.9 }, { uni: 3, uniWide: 1, drift: 0.8, body: 0.45, velTone: 0.3, lfo2Rate: 0.55, mods: [route('lfo2>pitch', 0.12), route('rueda>pitch', -0.3)], fx: { warm: 0.5, wide: 0.7, wideRate: 0.4, room: 0.62, roomType: 'inversa', roomSize: 3.4 } }, amp(0.75));
niebla('geCoroCripta', 'pad', 'Coro de la cripta', 'black metal · oscuro · largo', 'Monjes bajo tierra. Una quinta en el grave y la vela se apaga sola.',
  { ...FOG, cloud: 'coro', blur: 0.35, color: 0.18, cutoff: 1900, attack: 0.5, release: 2.4, drive: 0.12 }, { drift: 0.6, lfo2Rate: 0.16, mods: [route('lfo2>cutoff', 0.18), route('fuerza>cutoff', 0.25)], fx: { warm: 0.4, warmTone: 0.3, room: 0.55, roomType: 'catedral', roomSize: 6.5, roomTone: 0.3 } });
niebla('geCuerdasNieve', 'pad', 'Cuerdas de nieve', 'black metal · cine · brillante · largo', 'La orquesta detrás del trémolo: ataque rápido y hielo en los agudos.',
  { ...FOG, cloud: 'cuerdas', blur: 0.18, color: 0.75, cutoff: 8500, attack: 0.09, release: 0.8 }, { drift: 0.4, velTone: 0.6, lfo2Rate: 5.4, lfo2Fade: 0.7, mods: [route('lfo2>pitch', 0.05), route('rueda>cutoff', 0.3)], fx: { wide: 0.4, room: 0.42, roomType: 'catedral', roomSize: 4.4, roomTone: 0.65 } });
clasico('geMazmorra', 'keys', 'Órgano de mazmorra', 'dungeon synth · lo-fi · oscuro', 'Teclado barato grabado en cinta de casete dentro de un castillo.',
  { wave: 'square', wave2: 'triangle', osc2Semi: 12, osc2Fine: 5, oscMix: 0.4, detune: 6, width: 0.4, cutoff: 1900, resonance: 1, envAmount: 0, attack: 0.03, decay: 0.4, sustain: 0.9, release: 0.35, noise: 0.012 },
  { drift: 0.9, lfo2Wave: 'random', lfo2Rate: 0.6, mods: [route('lfo2>pitch', 0.05)], fx: { warm: 0.6, warmTone: 0.3, room: 0.4, roomType: 'catedral', roomSize: 4.5, roomTone: 0.3 } });
clasico('geTrompasCastillo', 'brass', 'Trompas del castillo', 'dungeon synth · cine · cálido', 'Fanfarria de plástico noble: suena a mapa dibujado a mano.',
  { wave: 'sawtooth', wave2: 'sawtooth', osc2Semi: -12, osc2Fine: -6, oscMix: 0.4, detune: 8, width: 0.5, cutoff: 780, resonance: 1.4, envAmount: 0.3, filterDecay: 0.7, attack: 0.07, decay: 0.7, sustain: 0.8, release: 0.4 },
  { filter: 'escalera', drift: 0.8, velTone: 0.7, fx: { warm: 0.45, room: 0.38, roomType: 'catedral', roomSize: 3.8, roomTone: 0.35 } });
prisma('geCampanaNegra', 'bells', 'Campana de entierro', 'doom · black metal · oscuro · largo', 'Toca una sola vez por vuelta. Lo demás lo hace la cola.',
  { ...OPEN, ratio: 1.41, index: 0.5, indexDecay: 2.6, indexHold: 0.1, ratio2: 2.76, mix2: 0.4, cutoff: 4200, attack: 0.003, decay: 2, sustain: 0, release: 3.5, detune: 4, width: 0.5 },
  { velTone: 0.6, drift: 0.2, fx: { warm: 0.35, room: 0.55, roomType: 'abismo', roomSize: 6.5, roomTone: 0.3 } });
grave('geCaidaAbismo', 'bass', 'Caída al abismo', 'metalcore · oscuro · largo', 'El sub que cae en el parón. Una nota larga justo en el uno.',
  { punch: 0.3, punchTime: 0.03, grit: 0.4, drive: 0.2, cutoff: 1200, envAmount: 0, attack: 0.003, decay: 2, sustain: 0.4, release: 1.2 },
  { solo: true, velTone: 0.3, envA: 0.002, envD: 1.9, mods: [route('env>pitch', 0.9)], fx: { warm: 0.45, warmType: 'valvula' } });
clasico('geBajoCadena', 'bass', 'Cadena oxidada', 'black metal · death metal · agresivo · sucio', 'Bajo de púa que chirría entre las guitarras para que el riff tenga suelo.',
  { wave: 'sawtooth', wave2: 'square', osc2Semi: 0, osc2Fine: 7, oscMix: 0.4, detune: 0, width: 0, cutoff: 1700, resonance: 2.4, envAmount: 0.4, filterDecay: 0.12, drive: 0.55, attack: 0.003, decay: 0.45, sustain: 0.55, release: 0.05, sub: 0.35 },
  { filter: 'escalera', push: 0.7, solo: true, velTone: 0.9, fx: { warm: 0.7, warmType: 'duro', warmTone: 0.6 } });
neon('geMetalesGuerra', 'brass', 'Metales de guerra', 'cine · metalcore · agresivo · ancho', 'Golpes de sección sinfónica para doblar el riff en el estribillo.',
  { voices: 7, spread: 0.34, oscMix: 0.35, osc2Semi: -12, cutoff: 1500, resonance: 1.4, envAmount: 0.45, filterDecay: 0.35, drive: 0.25, attack: 0.02, decay: 0.6, sustain: 0.65, release: 0.25, width: 0.9, sub: 0.3 },
  { filter: 'escalera', push: 0.4, velTone: 1, drift: 0.4, fx: { warm: 0.4, warmType: 'valvula', room: 0.34, roomType: 'catedral', roomSize: 3 } });
pliegue('geTurbina', 'bass', 'Turbina', 'industrial · darksynth · agresivo · con movimiento', 'Máquina a dieciseisavos que empuja sola. Deja una nota pisada.',
  { table: 'metal', voices: 3, spread: 0.2, morph: 0.5, morphEnv: 0.2, morphTime: 0.12, cutoff: 1300, resonance: 3, envAmount: 0.3, filterDecay: 0.09, drive: 0.55, attack: 0.003, decay: 0.2, sustain: 0.8, release: 0.04, width: 0.3, sub: 0.4 },
  { filter: 'escalera', push: 0.6, solo: true, lfo2Sync: '1/16', lfo2Wave: 'square', mods: [route('lfo2>level', 0.65), route('rueda>shape', 0.6)], fx: { warm: 0.65, warmType: 'duro' } });
madera('geYunque', 'hits', 'Yunque', 'industrial · metalcore · corto · agresivo', 'Chapa golpeada con mala idea, para el contratiempo.',
  { ...HIT, material: 'campana', hardness: 1, ring: 0.35, cutoff: 12000, decay: 0.7, release: 0.25, width: 0.5, drive: 0.4, noise: 0.06 }, { velTone: 0.8, fx: { warm: 0.7, warmType: 'duro', room: 0.3, roomType: 'placa', roomSize: 1.6 } });

// ---------- post-metal, shoegaze ----------
neon('geNubeRosa', 'pad', 'Nube rosa', 'shoegaze · suave · ancho · largo', 'Acordes que no empiezan ni terminan: solo cambian de color.',
  { voices: 7, spread: 0.42, oscMix: 0.4, osc2Semi: 12, cutoff: 2400, resonance: 0.9, envAmount: 0, attack: 0.6, decay: 1, sustain: 1, release: 2.2, width: 1, noise: 0.03 },
  { drift: 0.9, lfo2Rate: 0.4, mods: [route('lfo2>pitch', 0.06), route('rueda>cutoff', 0.5)], fx: { warm: 0.4, wide: 0.7, room: 0.55, roomType: 'inversa', roomSize: 3.2 } });
niebla('geMareaLenta', 'pad', 'Marea lenta', 'post-metal · cine · largo · con movimiento', 'Sube durante cuatro compases aunque tú no toques nada más.',
  { ...FOG, cloud: 'abismo', blur: 0.5, color: 0.4, cutoff: 1300, attack: 2, release: 3.2 }, { drift: 0.5, envA: 5, envD: 2, envS: 1, envR: 3, mods: [route('env>cutoff', 0.55), route('env>shape', 0.4)], fx: { warm: 0.35, room: 0.5, roomType: 'abismo', roomSize: 7 } });
prisma('geFaroLejano', 'pluck', 'Faro lejano', 'post-metal · ambient · limpio · largo', 'Notas sueltas con eco de negra con puntillo: la calma antes del muro.',
  { ...OPEN, ratio: 2, index: 0.16, indexDecay: 0.5, indexHold: 0.1, ratio2: 5, mix2: 0.14, cutoff: 6800, attack: 0.003, decay: 1.1, sustain: 0, release: 0.9, detune: 5, width: 0.5 },
  { velTone: 0.7, fx: { echo: 0.45, echoTime: '1/4.', echoBack: 0.55, echoTone: 0.45, room: 0.45, roomType: 'catedral', roomSize: 5 } });

// ---------- pop ----------
neon('geAcordesRadio', 'pluck', 'Acordes de radio', 'pop · house · brillante · corto', 'El acorde del estribillo: corto, ancho y con sitio para la voz.',
  { voices: 5, spread: 0.36, oscMix: 0.2, osc2Semi: 12, cutoff: 2600, resonance: 1.1, envAmount: 0.5, filterDecay: 0.2, attack: 0.003, decay: 0.32, sustain: 0.18, release: 0.2, width: 0.85 },
  { velTone: 0.7, fx: { wide: 0.3, echo: 0.16, echoTime: '1/8.', room: 0.22, roomType: 'placa', roomSize: 1.6, roomTone: 0.7 } });
prisma('geTeclasEstribillo', 'keys', 'Teclas de estribillo', 'pop · limpio · brillante', 'Piano digital con campana encima, para acordes con mucha sonrisa.',
  { ...OPEN, ratio: 1, index: 0.26, indexDecay: 0.6, indexHold: 0.18, ratio2: 9, mix2: 0.2, cutoff: 9500, attack: 0.003, decay: 1.5, sustain: 0.25, release: 0.3, detune: 4, width: 0.5 },
  { velTone: 0.7, mods: [route('fuerza>shape', 0.25)], fx: { wide: 0.35, room: 0.2, roomType: 'placa', roomSize: 1.6, roomTone: 0.75 } });
pliegue('geVozCortada', 'pluck', 'Voz cortada', 'pop · house · expresivo · corto', 'Trocitos de voz que cantan la melodía del drop. Cada nota, una vocal.',
  { table: 'voz', voices: 2, spread: 0.12, morph: 0.35, morphEnv: 0.45, morphTime: 0.09, cutoff: 6800, resonance: 1, envAmount: 0, attack: 0.006, decay: 0.24, sustain: 0.35, release: 0.08, width: 0.4 },
  { velTone: 0.5, envA: 0.002, envD: 0.06, lfo2Rate: 5.6, mods: [route('env>pitch', -0.12), route('azar>shape', 0.4), route('lfo2>pitch', 0.08, 'rueda')], fx: { warm: 0.2, echo: 0.22, echoTime: '1/8.', room: 0.24, roomType: 'placa' } });
clasico('geBajoChicle', 'bass', 'Bajo de chicle', 'pop · house · corto · cálido', 'Rebota entre los bombos sin pisarlos. Octavas y a bailar.',
  { wave: 'square', wave2: 'triangle', osc2Semi: -12, osc2Fine: 0, oscMix: 0.5, detune: 0, width: 0, cutoff: 700, resonance: 2.2, envAmount: 0.5, filterDecay: 0.11, attack: 0.003, decay: 0.2, sustain: 0.4, release: 0.05, sub: 0.35 },
  { filter: 'escalera', solo: true, velTone: 0.8, fx: { warm: 0.25 } });
neon('geAzucar', 'lead', 'Azúcar líquida', 'hyperpop · pop · brillante · agresivo', 'Lead con demasiado brillo y tono que patina: exactamente la idea.',
  { voices: 7, spread: 0.55, oscMix: 0.35, osc2Semi: 12, cutoff: 12000, resonance: 0.8, envAmount: 0, drive: 0.2, attack: 0.003, decay: 0.3, sustain: 0.85, release: 0.09, width: 0.9 },
  { solo: true, glide: 0.05, envA: 0.002, envD: 0.05, lfo2Rate: 7, mods: [route('env>pitch', 0.35), route('lfo2>pitch', 0.14, 'rueda')], fx: { warm: 0.4, warmType: 'duro', wide: 0.3, room: 0.18, roomType: 'placa', roomTone: 0.9 } });
niebla('geAireVerso', 'pad', 'Aire de verso', 'pop · alt-pop · suave · ancho', 'Un colchón que apenas se nota hasta que lo quitas.',
  { ...FOG, cloud: 'aire', blur: 0.3, color: 0.5, cutoff: 5200, attack: 0.25, release: 1.1 }, { drift: 0.4, mods: [route('nota>pan', 0.2)], fx: { wide: 0.6, room: 0.32, roomType: 'placa', roomSize: 2.6 } });
clasico('geMetalesCosta', 'brass', 'Metales de la costa', 'city pop · disco · brillante · corto', 'Sección sintética para contestar a la voz, con final corto y elegante.',
  { wave: 'sawtooth', wave2: 'sawtooth', osc2Semi: 0, osc2Fine: 11, oscMix: 0.5, detune: 9, width: 0.7, cutoff: 1500, resonance: 1.6, envAmount: 0.45, filterDecay: 0.24, attack: 0.012, decay: 0.35, sustain: 0.55, release: 0.12 },
  { filter: 'escalera', drift: 0.3, velTone: 0.9, uni: 2, uniWide: 0.7, fx: { warm: 0.25, wide: 0.3, room: 0.2, roomType: 'placa', roomSize: 1.5 } });
prisma('geCristalTokio', 'keys', 'Cristal de Tokio', 'city pop · synthwave · cálido · limpio', 'Piano eléctrico digital de balada de carretera, con coro y lluvia en el parabrisas.',
  { ...OPEN, ratio: 1, index: 0.3, indexDecay: 0.9, indexHold: 0.22, ratio2: 14, mix2: 0.16, cutoff: 8200, attack: 0.003, decay: 2, sustain: 0.15, release: 0.45, detune: 6, width: 0.6 },
  { drift: 0.25, velTone: 0.9, mods: [route('fuerza>shape', 0.35)], fx: { warm: 0.2, wide: 0.7, wideRate: 0.7, room: 0.22, roomType: 'placa', roomSize: 2 } });
grave('geCoreografia', 'bass', 'Paso de baile', 'k-pop · pop · corto · agresivo', 'Bajo con golpe que dobla el bombo y habla en los huecos.',
  { punch: 0.45, punchTime: 0.03, grit: 0.65, drive: 0.35, cutoff: 3400, envAmount: 0.2, filterDecay: 0.12, attack: 0.003, decay: 0.35, sustain: 0.5, release: 0.06 },
  { solo: true, velTone: 0.8, fx: { warm: 0.4, warmType: 'valvula' } });
cuerda('geNailonBalcon', 'guitar', 'Nailon de balcón', 'reggaetón · pop · cálido · expresivo', 'Arpegio de guitarra para la balada urbana: dedos, madera y eco corto.',
  { cutoff: 3400, decay: 1.1, release: 0.3, velSens: 0.7, width: 0.35 }, { body: 0.65, velTone: 0.8, drift: 0.2, fx: { warm: 0.2, echo: 0.18, echoTime: '1/8.', room: 0.22, roomType: 'placa', roomSize: 1.6 } });

// ---------- alternative pop, R&B, soul ----------
clasico('geBajoSusurro', 'bass', 'Bajo al oído', 'alt-pop · oscuro · suave', 'Casi una onda pura, tan cerca que da miedo. Déjale el silencio.',
  { wave: 'sine', wave2: 'triangle', osc2Semi: 0, osc2Fine: 0, oscMix: 0.35, detune: 0, width: 0, cutoff: 900, resonance: 0.7, envAmount: 0, attack: 0.008, decay: 0.6, sustain: 0.8, release: 0.1, sub: 0.3 },
  { solo: true, glide: 0.03, velTone: 0.5, fx: { warm: 0.55, warmTone: 0.4 } });
pliegue('gePianoTorcido', 'keys', 'Piano torcido', 'alt-pop · lo-fi · oscuro · con movimiento', 'Un piano que se acuerda mal de sí mismo: la afinación camina sola.',
  { table: 'hueco', voices: 2, spread: 0.14, morph: 0.2, morphEnv: 0.35, morphTime: 0.4, cutoff: 2300, resonance: 0.9, envAmount: 0.2, filterDecay: 0.5, attack: 0.003, decay: 1.1, sustain: 0.1, release: 0.4, width: 0.4, noise: 0.015 },
  { drift: 1, velTone: 0.8, lfo2Wave: 'random', lfo2Rate: 1.1, mods: [route('lfo2>pitch', 0.09)], fx: { warm: 0.5, warmTone: 0.35, room: 0.2, roomType: 'sala', roomSize: 1.2 } });
niebla('geCoroDormido', 'pad', 'Coro dormido', 'alt-pop · R&B · suave · cálido', 'Voces con la boca cerrada, para doblar el estribillo muy bajito.',
  { ...FOG, cloud: 'coro', blur: 0.12, color: 0.3, cutoff: 2600, attack: 0.12, release: 0.8 }, { drift: 0.5, velTone: 0.6, lfo2Rate: 4.6, lfo2Fade: 0.8, mods: [route('lfo2>pitch', 0.06)], fx: { warm: 0.3, wide: 0.45, room: 0.26, roomType: 'placa', roomSize: 2 } });
clasico('geSirenaCuarto', 'lead', 'Sirena de cuarto', 'alt-pop · trap · expresivo · suave', 'Silbido que se estira de nota en nota. Un dedo y paciencia.',
  { wave: 'sine', wave2: 'triangle', osc2Semi: 12, osc2Fine: 3, oscMix: 0.18, detune: 0, width: 0, cutoff: 6000, envAmount: 0, attack: 0.03, decay: 0.3, sustain: 1, release: 0.2 },
  { solo: true, glide: 0.11, drift: 0.4, lfo2Rate: 5.2, lfo2Fade: 0.4, mods: [route('lfo2>pitch', 0.2)], fx: { warm: 0.35, echo: 0.24, echoTime: '1/4', room: 0.3, roomType: 'catedral', roomSize: 2.8 } });
prisma('geTeclasSeda', 'keys', 'Teclas de seda', 'R&B · lo-fi · cálido · suave', 'Piano eléctrico con trémolo de lado a lado: séptimas, novenas y luz baja.',
  { ...OPEN, ratio: 1, index: 0.1, indexDecay: 0.9, indexHold: 0.25, ratio2: 7, mix2: 0.08, cutoff: 4200, attack: 0.004, decay: 1.9, sustain: 0.18, release: 0.4, detune: 3, width: 0.4 },
  { drift: 0.4, velTone: 0.9, lfo2Rate: 3.6, mods: [route('lfo2>pan', 0.5), route('fuerza>shape', 0.4)], fx: { warm: 0.35, wide: 0.25, room: 0.16, roomType: 'sala', roomSize: 1.3 } });
clasico('geBajoDedosMoog', 'bass', 'Bajo de terciopelo', 'R&B · funk · cálido · expresivo', 'Triángulo redondo con filtro que habla según lo fuerte que toques.',
  { wave: 'triangle', wave2: 'sawtooth', osc2Semi: 0, osc2Fine: 4, oscMix: 0.3, detune: 0, width: 0, cutoff: 480, resonance: 2.8, envAmount: 0.45, filterDecay: 0.2, attack: 0.004, decay: 0.4, sustain: 0.6, release: 0.09, sub: 0.25 },
  { filter: 'escalera', push: 0.3, solo: true, glide: 0.035, velTone: 1, fx: { warm: 0.35, warmType: 'valvula' } });

// ---------- reggaeton, trap, Africa ----------
prisma('geGotaPerreo', 'pluck', 'Gota de perreo', 'reggaetón · corto · brillante', 'El gancho de tres notas que se te queda una semana.',
  { ...OPEN, ratio: 3, index: 0.24, indexDecay: 0.09, indexHold: 0.04, ratio2: 1, mix2: 0.3, cutoff: 8800, attack: 0.003, decay: 0.32, sustain: 0, release: 0.14, detune: 0, width: 0.2 },
  { velTone: 0.7, fx: { warm: 0.2, echo: 0.3, echoTime: '1/8.', echoBack: 0.35, room: 0.2, roomType: 'placa', roomSize: 1.5 } });
clasico('geFlautaPerreo', 'lead', 'Flauta de barrio', 'reggaetón · trap · expresivo · suave', 'Flauta sintética con aire y vibrato para la melodía de entrada.',
  { wave: 'triangle', wave2: 'sine', osc2Semi: 12, osc2Fine: 2, oscMix: 0.25, detune: 0, width: 0, cutoff: 3800, resonance: 0.8, envAmount: 0.1, filterDecay: 0.1, attack: 0.03, decay: 0.2, sustain: 0.85, release: 0.12, noise: 0.05 },
  { solo: true, glide: 0.04, velTone: 0.6, envA: 0.002, envD: 0.05, lfo2Rate: 5.4, lfo2Fade: 0.35, mods: [route('env>pitch', -0.08), route('lfo2>pitch', 0.12)], fx: { echo: 0.24, echoTime: '1/8.', room: 0.3, roomType: 'placa', roomSize: 2 } });
grave('geSubDembow', 'bass', 'Sub de altavoz', 'reggaetón · limpio · corto', 'Entra después del bombo y se va antes de la caja. Orden en la pista.',
  { punch: 0.2, punchTime: 0.02, grit: 0.3, cutoff: 1100, envAmount: 0, attack: 0.004, decay: 0.7, sustain: 0.65, release: 0.07 }, { solo: true, velTone: 0.4, fx: { warm: 0.35 } });
neon('geAcordeEscuela', 'pluck', 'Acorde de la vieja escuela', 'reggaetón · corto · sucio', 'El golpe de sinte del garaje de los 2000: menor, seco y con chulería.',
  { voices: 3, spread: 0.2, oscMix: 0.3, osc2Semi: 12, cutoff: 3200, resonance: 2, envAmount: 0.3, filterDecay: 0.1, drive: 0.25, attack: 0.003, decay: 0.2, sustain: 0.05, release: 0.08, width: 0.5 },
  { velTone: 0.6, fx: { warm: 0.45, warmType: 'duro', room: 0.16, roomType: 'placa', roomSize: 1 } });
madera('geKalimbaLagos', 'pluck', 'Pulgares de Lagos', 'afrobeats · cálido · corto', 'Melodía corta que se repite y se contesta, con aire alrededor.',
  { ...HIT, material: 'kalimba', hardness: 0.45, ring: 0.9, cutoff: 6800, release: 0.5, width: 0.5 }, { drift: 0.3, velTone: 0.8, mods: [route('azar>pan', 0.3)], fx: { warm: 0.2, echo: 0.24, echoTime: '1/8.', room: 0.2, roomType: 'placa', roomSize: 1.6 } });
grave('geTronco', 'bass', 'Tronco que habla', 'afrobeats · house · corto · expresivo', 'El golpe grave del amapiano: ataque de madera y tono que cae.',
  { punch: 0.9, punchTime: 0.07, grit: 0.55, drive: 0.25, cutoff: 2200, envAmount: 0.3, filterDecay: 0.09, attack: 0.003, decay: 0.5, sustain: 0, release: 0.12 },
  { velTone: 0.9, solo: true, envA: 0.002, envD: 0.16, mods: [route('env>pitch', 0.3), route('fuerza>shape', 0.4)], fx: { warm: 0.45, warmType: 'valvula' } });
prisma('geCencerro', 'pluck', 'Cencerro de deriva', 'phonk · sucio · corto', 'La melodía de cencerro, saturada como si saliera de una radio robada.',
  { ...OPEN, ratio: 1.48, index: 0.55, indexDecay: 0.2, indexHold: 0.25, ratio2: 2.1, mix2: 0.3, cutoff: 6200, drive: 0.45, attack: 0.003, decay: 0.34, sustain: 0, release: 0.12, detune: 0, width: 0 },
  { velTone: 0.4, fx: { warm: 0.75, warmType: 'duro', echo: 0.14, echoTime: '1/8.', room: 0.14, roomType: 'placa', roomSize: 1.2 } });
niebla('geCoroTrap', 'pad', 'Coro de madrugada', 'trap · oscuro · ancho', 'Voces frías en menor para sostener ocho compases sin molestar.',
  { ...FOG, cloud: 'coro', blur: 0.25, color: 0.45, cutoff: 3200, attack: 0.08, release: 0.9 }, { drift: 0.4, velTone: 0.4, fx: { warm: 0.35, warmTone: 0.35, wide: 0.4, room: 0.4, roomType: 'catedral', roomSize: 3.6, roomTone: 0.4 } });
grave('ge808Drill', 'bass', '808 que patina', 'trap · agresivo · largo · expresivo', 'Liga dos notas y resbala hasta la segunda. El drill vive en esa curva.',
  { punch: 0.5, punchTime: 0.04, glide: 150, grit: 0.6, drive: 0.4, cutoff: 3000, envAmount: 0, attack: 0.003, decay: 1.6, sustain: 0.55, release: 0.12 }, { velTone: 0.5, fx: { warm: 0.5, warmType: 'valvula' } });

// ---------- clubs ----------
neon('geHimnoTrance', 'lead', 'Himno de amanecer', 'trance · brillante · ancho', 'La melodía grande del festival, con eco que la repite por ti.',
  { voices: 7, spread: 0.46, oscMix: 0.3, osc2Semi: 12, cutoff: 7200, resonance: 1, envAmount: 0.25, filterDecay: 0.4, attack: 0.004, decay: 0.4, sustain: 0.75, release: 0.28, width: 1, noise: 0.02 },
  { velTone: 0.5, mods: [route('rueda>cutoff', -0.6)], fx: { wide: 0.25, echo: 0.32, echoTime: '1/8.', echoBack: 0.4, room: 0.34, roomType: 'catedral', roomSize: 3, roomTone: 0.75 } });
pliegue('geGrunido', 'bass', 'Gruñido de sótano', 'dubstep · agresivo · con movimiento', 'La boca se abre a tresillos. Con la rueda decides cuánto enseña los dientes.',
  { table: 'digital', voices: 3, spread: 0.24, morph: 0.4, morphEnv: 0, morphTime: 0.3, cutoff: 1000, resonance: 4, envAmount: 0, drive: 0.6, attack: 0.003, decay: 0.3, sustain: 1, release: 0.05, width: 0.35, sub: 0.45 },
  { filter: 'vocal', push: 0.55, solo: true, lfo2Sync: '1/8t', lfo2Wave: 'sine', mods: [route('lfo2>shape', 0.9), route('lfo2>cutoff', 0.55), route('rueda>cutoff', 0.4)], fx: { warm: 0.7, warmType: 'duro' } });
neon('geMadrugadaRezo', 'bass', 'Grave de madrugada', 'drum and bass · oscuro · ancho · con movimiento', 'Dos sierras que se pelean despacio bajo la batería a toda prisa.',
  { voices: 3, spread: 0.3, oscMix: 0.45, osc2Semi: 0, osc2Fine: 13, cutoff: 620, resonance: 1.6, envAmount: 0, drive: 0.3, attack: 0.006, decay: 0.4, sustain: 1, release: 0.12, width: 0.5, sub: 0.5 },
  { filter: 'fase', push: 0.35, solo: true, lfo2Rate: 0.22, mods: [route('lfo2>cutoff', 0.35), route('rueda>cutoff', 0.6)], fx: { warm: 0.45, warmType: 'valvula' } });
clasico('gePersecucion', 'pluck', 'Persecución', 'darksynth · synthwave · corto · agresivo', 'Arpegio a dieciseisavos con el filtro apretando los dientes.',
  { wave: 'sawtooth', wave2: 'square', osc2Semi: -12, osc2Fine: 6, oscMix: 0.45, detune: 0, width: 0, cutoff: 850, resonance: 5, envAmount: 0.55, filterDecay: 0.1, drive: 0.35, attack: 0.003, decay: 0.16, sustain: 0.2, release: 0.05 },
  { filter: 'escalera', push: 0.6, velTone: 1, mods: [route('rueda>cutoff', 0.6)], fx: { warm: 0.45, warmType: 'valvula', echo: 0.2, echoTime: '1/8.', echoBack: 0.3 } });
