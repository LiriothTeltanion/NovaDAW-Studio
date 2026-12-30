// A drummer who plays the whole song: a groove for each kind of section, harder in the chorus, a fill into the next one.
import { addPattern, carve, placeClip } from './arrange.js';
import { applyKitStyle, kitStyle } from './drumkit.js';
import { grooveById, writeGroove } from './grooves.js';
import { hasContent, PATTERN_IDS, STEPS_PER_BAR, drumTracks } from './project.js';
import { clamp, uid } from './util.js';

export const PARTS = { intro: 'Intro', verse: 'Verso', pre: 'Precoro', chorus: 'Coro', bridge: 'Puente', drop: 'Drop', breakdown: 'Breakdown', outro: 'Outro' };
const ORDER = Object.keys(PARTS);
const MARK = 'Bat ·'; // the patterns written here carry it, so that the next drummer can take their place

/** Force and business of each part: the shape every song has, moved by the two knobs of the panel. */
const SHAPE = { intro: [0.55, 0.3], verse: [0.66, 0.45], pre: [0.76, 0.55], chorus: [0.94, 0.7], bridge: [0.52, 0.35], drop: [1, 0.8], breakdown: [1, 0.5], outro: [0.55, 0.25] };

// id, name, family, kit, what it does, and its grooves in the order of PARTS.
const LIST = `
invierno|Invierno sin fin|Metal negro y niebla|cripta|Ráfagas heladas en el verso y platos abiertos en el coro. Black metal crudo.|ritual blast-helado bosque muro-abierto ritual blast-bomba losa ritual
amanecer|Del bosque al amanecer|Metal negro y niebla|niebla|Empieza casi en silencio y termina en una ráfaga luminosa. Blackgaze.|marea terciopelo cordillera muro-abierto marea blast-helado losa marea
aurora|Atmósfera de aurora|Metal negro y niebla|aurora|Golpes lejanos, mucho espacio y un doble bombo que llega como un alud.|ritual bosque ritual blast-bomba marea blast-helado losa marea
montana|Peso de montaña|Post-metal y shoegaze|cordillera|Crece durante minutos y deja caer cada golpe con toda la sala. Post-metal.|marea losa cordillera cordillera marea losa sludge marea
terciopelo|Muro de terciopelo|Post-metal y shoegaze|shoegaze|Constante, borroso y ancho, con los platos deshechos. Shoegaze.|terciopelo terciopelo muro-rosa muro-rosa marea muro-rosa cordillera terciopelo
matadero|Matadero|Metal extremo|death|Trémolo, tupa-tupa y martillo. Death metal de la vieja escuela.|death-tremolo tupa-tupa death-tremolo blast-martillo slam blast-gravedad paron-abismo death-tremolo
sotano|Un minuto y medio|Metal extremo|grindcore|Crust que se rompe en ráfagas. Grindcore y poco más.|crust crust thrash-mosh grind slam grind paron-abismo crust
abismo|Boca del abismo|Metal extremo|deathcore|Versos con peso, coro a doble bombo y un parón que abre el suelo.|sinfonico groove-metal death-tremolo metal-doble slam blast-gravedad paron-abismo slam
callejon|Callejón|Metal|thrash|Galope, mosh y caja que ladra. Thrash de los ochenta.|metal-galope thrash-mosh metal-galope tupa-tupa groove-metal thrash-mosh metal-caida metal-galope
forja|Forja|Metal|forja|Verso con rebote, coro grande y breakdown a medio tiempo. Metalcore.|susurro-grito nu-rebote metal-galope metal-doble marea metal-caida paron-abismo susurro-grito
siete|Cuenta hasta siete|Metal|precision|Bombos pegados a la guitarra y acentos donde no se esperan. Djent.|djent-siete djent-siete groove-metal metal-doble marea djent-siete metal-caida djent-siete
catedral|Catedral|Metal|sinfonico|Doble bombo limpio debajo de la orquesta y timbales de cierre.|marcha sinfonico pagano metal-doble marcha blast-bomba metal-caida marcha
losa|Medio disco por golpe|Metal|losa|Lento, afinado abajo y sin prisa ninguna. Doom y sludge.|losa sludge losa losa marea sludge paron-abismo losa
fundicion|Fundición|Metal|industrial|Rejilla de máquina con golpes de verdad. Industrial.|fabrica fabrica nu-rebote fabrica electro fabrica metal-caida fabrica
noventas|Garaje de los noventa|Rock y alternativo|noventas|Bajito en el verso y a romperla en el coro. Alternativo.|rock-recto alternativo rock-medio susurro-grito balada-aro rock-medio metal-caida rock-recto
cicatriz|Cicatriz|Rock y alternativo|emo|Energía de emo y post-hardcore, con la caja llena de anillo.|balada-aro emo-medio punk-d emo-medio mitad-vacia punk metal-caida balada-aro
estadio|Luces de estadio|Rock y alternativo|arena|Bombo enorme, palmas y coros que se cantan. Rock grande.|rock-recto rock-recto rock-medio pop-estadio balada-seis pop-estadio mitad-vacia rock-recto
acordes|Tres acordes|Rock y alternativo|garage|A toda prisa y sin pedir perdón. Punk.|punk-d punk punk-d punk garaje-corre punk metal-caida punk-d
dormitorio|Dormitorio|Rock y alternativo|indie|Bailable, seco y con una manta encima. Indie.|indie-baile indie-baile pop-palmas indie-baile balada-aro garaje-corre mitad-vacia indie-baile
radio|Número uno|Pop|popradio|Limpio y directo: nada sobra y el coro sube solo. Pop.|pop-palmas pop-radio pop-palmas pop-estadio mitad-vacia pop-radio mitad-vacia pop-palmas
cristal|Cristal|Pop|altpop|Huecos, golpes raros y un coro a mitad de tiempo. Alt-pop.|mitad-vacia cristal-roto mitad-vacia pop-estadio rnb-seda cristal-roto mitad-vacia mitad-vacia
escenario|Escenario giratorio|Pop|kpop|Cada sección cambia de idea y el drop se baila. K-pop.|coreografia pop-radio trap coreografia rnb-seda hiperpop mitad-vacia coreografia
autopista|Autopista de noche|Electrónica|autopista|Caja con cola cortada y pulso constante. Synthwave.|synthwave synthwave synthpop synthwave marea darksynth mitad-vacia synthwave
almacen|Almacén|Electrónica|techno|Cuatro por cuatro que empuja y se abre en el drop.|techno house techno techno electro hardstyle electro techno
breaks|Rompepistas|Electrónica|seca|Breaks grabados a toda velocidad. Drum and bass y jungla.|breakbeat dnb jungla dnb breakbeat jungla dubstep breakbeat
perreo|Perreo|Urbano y latino|reggaeton|El dembow de siempre, con el coro más lleno. Reguetón.|perreo-lento dembow neoperreo reggaeton-clasico romantico neoperreo perreo-lento perreo-lento
balcon|Balcón a las tres|Urbano y latino|perreo|Reguetón lento y pegado, con percusión de cuero.|romantico romantico perreo-lento dembow romantico reggaeton-clasico perreo-lento romantico
calle|Dembow de la calle|Urbano y latino|dembow|Rápido y con la caja reventada. Dembow dominicano.|dembow dembow-dominicano neoperreo dembow-dominicano dembow dembow-dominicano perreo-lento dembow
bloque|Bloque|Urbano y latino|trap|Charles que ruedan y mucho hueco. Trap y trap latino.|trap-tresillo trap trap-latino trap rnb-seda rage trap-tresillo trap-tresillo
hormigon|Hormigón|Urbano y latino|drill|Caja que llega tarde y charles en tresillo. Drill.|drill drill drill drill trap-tresillo drill trap-tresillo drill
cinta|Cinta quemada|Urbano y latino|phonk|El cencerro manda y todo va saturado. Phonk.|phonk phonk phonk phonk trap phonk trap phonk
lagos|De Lagos a Johannesburgo|Urbano y latino|afro|Clave, manos y un pulso que nunca aprieta. Afropop y amapiano.|afropop afropop amapiano afropop amapiano amapiano afro afropop
pista|Pista de espejos|Groove|disco|Bombo a negras, charles de seda y palmas. Disco y city pop.|ciudad-noche disco funk disco soul house funk disco
prieta|Caja prieta|Groove|funk|Fantasmas por todas partes. Funk y soul.|funk funk funk-lineal soul neo-soul funk-lineal funk funk
taberna|Taberna|Groove|calida|Shuffle con la sala abierta y sin mirar el reloj. Blues.|shuffle shuffle shuffle rock-medio balada-seis shuffle balada-seis shuffle
azul|Club azul|Groove|jazz|Escobillas, ride que conversa y mucho aire. Jazz.|swing swing swing swing bossa swing bossa swing
manta|Manta sobre el bombo|Groove|lofi|Tranquilo y un poco tarde. Lo-fi y neo-soul.|lofi lofi neo-soul boombap neo-soul boombap lofi lofi
`;

export const DRUMMERS = LIST.trim().split('\n').map((row) => {
  const [id, name, family, kit, desc, grooves] = row.split('|');
  const g = grooves.split(' ');
  return { id, name, family, kit, desc, grooves: Object.fromEntries(ORDER.map((k, i) => [k, g[i]])) };
});
export const DRUMMER_FAMILIES = [...new Set(DRUMMERS.map((d) => d.family))];
export const drummerById = (id) => DRUMMERS.find((d) => d.id === id) ?? null;

const WORDS = [
  ['pre', /^(pre|subida|brasa|build)/i], ['chorus', /(coro|chorus|hook|estribillo|tormenta|amanecer|luz)/i], ['breakdown', /(breakdown|par[oó]n|ca[ií]da|hierro)/i],
  ['drop', /(drop|fulgor|solo|instrumental)/i], ['bridge', /(puente|bridge|vac[ií]o|aliento)/i], ['intro', /(intro|umbral)/i], ['outro', /(outro|final|despu[eé]s|cierre)/i],
];
/** What a section is, from the name the user or the app gave it. */
export const partOf = (label) => WORDS.find(([, re]) => re.test(label ?? ''))?.[0] ?? 'verse';

const FORM = [['Intro', 4], ['Verso', 8], ['Precoro', 4], ['Coro', 8], ['Verso', 8], ['Precoro', 4], ['Coro', 8], ['Puente', 8], ['Coro', 8], ['Outro', 4]];

/** The sections to play: the ones of the song, or a whole form when there are none yet. */
export function formOf(p) {
  if (p.sections.length) return [...p.sections].sort((a, b) => a.start - b.start);
  const end = Math.max(0, ...p.clips.map((c) => c.start + c.length));
  if (end) return [{ id: 'whole', label: 'Verso', start: 0, length: Math.ceil(end / STEPS_PER_BAR) * STEPS_PER_BAR }];
  let at = 0;
  return FORM.map(([label, bars], i) => { const s = { id: `new-${i}`, label, start: at, length: bars * STEPS_PER_BAR }; at += s.length; return s; });
}

/** Groove and hand of the drummer in a section. `own` holds the grooves the user chose: section id → groove id, or 'none'. */
export function playingOf(d, section, { force = 0.5, busy = 0.5, own = {} } = {}) {
  const part = partOf(section.label);
  const [f, b] = SHAPE[part];
  const chosen = own[section.id];
  const groove = chosen === 'none' ? null : grooveById(chosen)?.id ?? d.grooves[part];
  const round = (x) => Math.round(clamp(x, 0.05, 1, 0.7) * 100) / 100;
  return { part, groove, intensity: round(f + (force - 0.5) * 0.7), complexity: round(b + (busy - 0.5) * 0.8) };
}

/**
 * Write the drums of the whole song. Mutates `p`.
 * Drums already there are replaced, and nothing else of the song changes except, if asked, a recorded drum track that would sound twice.
 * `main` puts one groove of the user's or the style's choice in the verses and choruses.
 * @returns {{ sections: number, added: string[], missing: string[], fills: number, muted: string[] }}
 */
export function drumSong(p, id, { fills = true, kit = true, muteAudio = true, main = null, ...hand } = {}) {
  let d = drummerById(id);
  if (d && main) d = { ...d, grooves: { ...d.grooves, verse: main, pre: main, chorus: main, drop: main } };
  if (!d) return null;
  const form = formOf(p);
  const from = form[0].start;
  const until = form.at(-1).start + form.at(-1).length;
  const open = p.currentPattern;
  const wear = typeof kit === 'string' ? kit : d.kit;
  if (kit) applyKitStyle(p, wear);
  for (const t of drumTracks(p)) carve(p, t.id, from, until - from);
  // The last drummer takes the sticks away: its patterns go when nothing plays them.
  for (const [k, x] of Object.entries(p.patterns)) {
    const free = x.label?.startsWith(MARK) && !p.clips.some((c) => c.pattern === k) && !Object.values(x.notes).some((n) => n.length);
    if (free && Object.keys(p.patterns).length > 1) delete p.patterns[k];
  }
  const room = PATTERN_IDS.length - Object.keys(p.patterns).length;
  const plan = form.map((s) => ({ s, ...playingOf(d, s, hand) }));
  const kinds = new Map();
  for (const x of plan) if (x.groove) kinds.set(`${x.part}|${x.groove}`, x);
  if (!room && kinds.size) return { sections: 0, added: [], missing: [], fills: 0, muted: [], full: true };
  const report = { sections: 0, added: [], missing: new Set(), fills: 0, muted: [] };
  const made = new Map();
  const write = (x, bars, fill, label) => {
    const pattern = addPattern(p, { bars, label });
    if (!pattern) return null;
    const r = writeGroove(p, pattern, x.groove, { intensity: x.intensity, complexity: x.complexity, fill });
    report.added.push(...r.added);
    for (const m of r.missing) report.missing.add(m);
    return pattern;
  };
  for (const [key, x] of kinds) made.set(key, { main: write(x, 2, false, `${MARK} ${PARTS[x.part]}`) });
  const leads = new Set(plan.slice(0, -1).filter((x) => x.s.length > STEPS_PER_BAR).map((x) => `${x.part}|${x.groove}`)); // the last section goes nowhere
  if (fills) for (const [key, x] of kinds) if (leads.has(key) && grooveById(x.groove).fill && made.get(key).main) made.get(key).fill = write({ ...x, intensity: Math.min(1, x.intensity + 0.08) }, 1, true, `${MARK} redoble ${PARTS[x.part].toLowerCase()}`);
  const put = (pattern, start, length) => { for (const t of drumTracks(p)) if (hasContent(p.patterns[pattern], t.id)) placeClip(p, { track: t.id, pattern, start, length }); };
  plan.forEach((x, i) => {
    const own = made.get(`${x.part}|${x.groove}`);
    if (!own?.main) return;
    report.sections++;
    const last = i === plan.length - 1;
    const roll = own.fill && !last && x.s.length > STEPS_PER_BAR ? STEPS_PER_BAR : 0;
    put(own.main, x.s.start, x.s.length - roll);
    if (roll) { put(own.fill, x.s.start + x.s.length - roll, roll); report.fills++; }
  });
  if (!p.sections.length && form.length > 1) p.sections = form.map((s) => ({ ...s, id: uid('s') }));
  if (kit) applyKitStyle(p, wear); // the pieces that came with the grooves wear it too
  if (muteAudio) for (const t of p.tracks) if (t.type === 'audio' && !t.mixer.mute && /^bater[ií]a\b|^drums\b/i.test(t.name)) { t.mixer.mute = true; report.muted.push(t.name); }
  p.currentPattern = p.patterns[open] ? open : Object.keys(p.patterns)[0];
  return { ...report, missing: [...report.missing], kit: kitStyle(wear).name };
}
