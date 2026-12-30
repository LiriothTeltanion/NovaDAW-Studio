// What each generated style wears: a drummer or only a kit, and the sound of every role.
// The rhythms and chords come from the recipe of the style (genres.js, variants.js); this gives them recorded drums and finished sounds.
import { applyKitStyle } from './drumkit.js';
import { drumSong } from './drummer.js';
import { presetOf, setTrackPreset } from './genres.js';
import { drumTracks, editNotes, makeTrack, MAX_TRACKS } from './project.js';
import { STYLE_LEVELS } from './style-levels.js';

// style: drummer | main groove | kit | bass | arp | lead | pad | wall of guitars that doubles the bass. An empty place keeps what the recipe had.
const ROWS = `
metalcore:forja|||lib-bajo-metal|lib-gtr-tremolo||geCoroCripta|lib-gtr-djent
djent:||precision|lib-bajo-metal|lib-gtr-solista||niAmenaza|lib-gtr-djent
blackgaze:amanecer|||lib-bajo-metal|geTremoloHelado||geNubeRosa|lib-gtr-shoegaze
posthardcore:cicatriz|||lib-bajo-metal|lib-gtr-solista||lib-cuerdas-lejanas|lib-gtr-muro
electronicore:forja||derrumbe|lib-bajo-metal|lib-gtr-muro|geHimnoTrance|geCoroCripta|
thrash:callejon|||lib-bajo-metal|lib-gtr-muro|||
death:matadero|||lib-bajo-death|lib-gtr-death||geCoroCripta|
black:invierno|||lib-bajo-metal|lib-gtr-black||geCuerdasNieve|
doom:losa|||lib-bajo-sierra|lib-gtr-doom||lib-organo-misa|
numetal:forja|nu-rebote|derrumbe|lib-bajo-slap|lib-gtr-djent|geVozCortada||
power:catedral|metal-galope||lib-bajo-metal|lib-gtr-muro|lib-gtr-solista|lib-cuerdas-epicas|
industrialmetal:fundicion|||geTurbina|lib-gtr-death|neNeonRoto||
gothic:catedral|metal-caida||lib-bajo-metal|lib-gtr-doom|lib-violin-ligado|lib-organo-misa|
deathcore:abismo|||lib-bajo-death|lib-gtr-death||niAmenaza|
postmetal:montana|||lib-bajo-sierra|lib-gtr-cristal|lib-gtr-tremolo|cuEspejismo|lib-gtr-doom
melodeath:catedral|metal-doble|death|lib-bajo-metal|lib-gtr-death|lib-gtr-solista|lib-cuerdas-black|
metalalt:forja|susurro-grito|derrumbe|lib-bajo-metal|lib-gtr-limpia-doble|lib-gtr-muro|geAireVerso|
altrock:noventas|||lib-bajo-metal|lib-gtr-limpia-doble|lib-gtr-crujido||
classicrock:estadio|||lib:bajo-clasico|lib-gtr-crujido|lib-gtr-solista|lib:organo|
punk:acordes|||lib:bajo-pua|lib-gtr-crujido|||
poppunk:acordes||emo|lib:bajo-pua|lib-gtr-muro|lib-gtr-solista||
grunge:noventas||garage|lib:bajo-pua|lib-gtr-muro|||
indie:dormitorio|||lib:bajo-clasico|lib-gtr-cristal|lib-organo-indie||
postrock:montana|||lib-bajo-dub|lib-gtr-cristal|lib-gtr-tremolo|cuEspejismo|
bluesrock:taberna|||lib:bajo-clasico|lib:organo|lib-gtr-solista||
surfrock:dormitorio|garaje-corre||lib:bajo-clasico|lib:semihueca-brillante|lib-gtr-tremolo||
israelirock:estadio||noventas|lib:bajo-moderno||lib-gtr-solista|lib-cuerdas-lejanas|
shoegaze:terciopelo|||lib:bajo-moderno|lib-gtr-lofi|lib-gtr-shoegaze|geNubeRosa|
dreampop:terciopelo|terciopelo|indie|lib-bajo-dub|lib-gtr-cristal|geFaroLejano|geMareaLenta|
emo:cicatriz|||lib:bajo-pua|lib-gtr-limpia-doble|lib-gtr-crujido||
outrun:autopista|||||||
darksynth:autopista|darksynth||neSierraNegra|neDescarga||niAmenaza|
dreamwave:autopista|synthpop|synthpop|||||
chillwave:||lofi||lib-gtr-lofi|geFaroLejano|geMareaLenta|
vaporwave:pista|ciudad-noche||lib-bajo-funk|geTeclasSeda|lib-sax-gancho|geMareaLenta|
synthpop:autopista|synthpop|synthpop||geAcordesRadio||clCuerdasPlastico|
altpop:cristal||||lib-piano-altpop||geAireVerso|
emorap:bloque|trap-tresillo|||lib-gtr-limpia-doble|||
popvariant:radio|||geBajoChicle|geAcordesRadio|geAzucar|geAireVerso|
ballad:radio|balada-aro|calida|lib:bajo-clasico|lib-piano-pop||lib-cuerdas-lejanas|
kpop:escenario|||geCoreografia|geCristalTokio|geHimnoTrance|geAireVerso|
hyperpop:escenario|hiperpop||geBajoChicle|geVozCortada|geAzucar||
folkpop:radio|pop-palmas|indie|lib:contrabajo-jazz||lib-kalimba-afro||
surreal:dormitorio|||lib:bajo-clasico|lib-organo-indie|||
darkpop:cristal|||geBajoSusurro|gePianoTorcido||geCoroDormido|
boombap:manta|boombap|seca|lib:contrabajo-jazz|lib-piano-cinta||lib-cuerdas-misterio|
trap:bloque||||geCampanaNegra||geCoroTrap|
lofi:manta|||lib:contrabajo-jazz|||lib-piano-fieltro|
drill:hormigon|||ge808Drill|lib-piano-altpop||lib-cuerdas-misterio|
phonk:cinta||||geCencerro|||
gfunk:manta|boombap|rnb|lib-bajo-funk|geTeclasSeda|||
trapmetal:bloque|rage|derrumbe||lib-gtr-djent||geCoroCripta|
rage:bloque|rage|||geHimnoTrance|geSirenaCuarto||
reggaeton:perreo|||geSubDembow|geGotaPerreo|||
romantico:balcon|||geSubDembow|geNailonBalcon||geAireVerso|
moombahton:perreo|moombahton|||geFlautaPerreo|||
neoperreo:perreo|neoperreo||geSubDembow|geGotaPerreo|geSirenaCuarto|geCoroDormido|
dembow:calle|||geSubDembow|geAcordeEscuela|geFlautaPerreo||
cumbia:||latina|lib:contrabajo-jazz|lib:organo|||
salsa:||latina|lib:contrabajo-jazz|lib:piano|lib-metales-salsa||
bachata:||latina|lib:bajo-moderno|lib-gtr-latina|||
merengue:||latina|lib:bajo-moderno|lib:piano-vertical|lib-metales-salsa||
bossa:||jazz|lib:contrabajo-jazz||lib:flauta||
tango:|||lib:contrabajo-jazz|lib:piano|lib-violin-ligado|lib-cuerdas-misterio|
roots:lagos|reggae|seca|lib-bajo-dub|lib:semihueca-brillante||lib-organo-indie|
dub:lagos|reggae|seca|lib-bajo-dub|lib-organo-indie|||
ska:||natural|lib:bajo-clasico|lib:semihueca-brillante|lib-metales-salsa||
dancehall:calle|dancehall||geTronco||geFlautaPerreo||
deep:||maquina||lib-organo-indie|||
tech:||techno||geVozCortada|||
progressive:||techno||||geMareaLenta|
disco:pista|||lib-bajo-funk|lib-gtr-funk|lib-cuerdas-disco|lib-cuerdas-lejanas|
garage:||maquina||lib-organo-indie|geVozCortada||
amapiano:lagos|amapiano||geTronco|lib-piano-house|||
industrial:||techno|||||
minimal:||maquina|||||
melodic:||techno||geFaroLejano||geMareaLenta|
trance:||hardclub|||geHimnoTrance||
hardstyle:||hardclub|||geHimnoTrance||
electro:||maquina|||||
liquid:breaks||||geTeclasSeda|||
neuro:breaks|||geGrunido||||
jungle:breaks|jungla||||||
dubstep:||hardclub|geGrunido||||
funk:prieta|funk||lib-bajo-slap|lib-gtr-funk|lib-metales-urbano||
soulvariant:prieta|soul||lib:bajo-clasico|geTeclasSeda|lib-gtr-funk|lib-organo-indie|
rnb:manta|rnb-seda|rnb|geBajoDedosMoog|lib-piano-rnb||geCoroDormido|
jazz:azul|||lib:contrabajo-jazz|lib:piano|lib-trompeta-noche||
gospel:prieta|soul|calida|lib:bajo-moderno|lib:piano|geCoroDormido|lib:organo|
afrobeat:lagos|afropop||geTronco|geKalimbaLagos|lib-flauta-lofi||
mizrahi:||latina|||lib-violin-ligado||
flamenco:|||lib:contrabajo-jazz||lib-gtr-latina||
country:||calida|lib:bajo-clasico||lib:semihueca-brillante||
ambient:||||geFaroLejano||cuEspejismo|
darkambient:||||geCampanaNegra||niAmenaza|
cinematic:||orquestal||lib-ostinato||lib-cuerdas-epicas|
newage:||||lib-kalimba-afro|lib:flauta|hxPrimerSol|
`;
const ROLES = ['bass', 'arp', 'lead', 'pad'];

export const DRESS = Object.fromEntries(ROWS.trim().split('\n').map((row) => {
  const [id, rest] = [row.slice(0, row.indexOf(':')), row.slice(row.indexOf(':') + 1)];
  const [drummer, main, kit, bass, arp, lead, pad, wall] = rest.split('|');
  return [id, { drummer, main, kit, sounds: { bass, arp, lead, pad }, wall }];
}));

/** Key of a track in STYLE_LEVELS: its id, or the kind of a drum, whose id changes from song to song. */
export const levelKey = (t) => (t.type === 'drum' ? t.kind : t.id);

/** Dress a song just generated from a style. Mutates `p` and returns it. */
export function dressStyle(p, id, levels = STYLE_LEVELS) {
  const d = DRESS[id];
  if (!d) return p;
  for (const role of ROLES) {
    const t = p.tracks.find((x) => x.id === role);
    if (!d.sounds[role] || !t) continue;
    setTrackPreset(t, d.sounds[role]);
    t.name = presetOf(d.sounds[role]).name;
    t.icon = null;
    t.fx.drive = 0;
  }
  const bass = p.tracks.find((t) => t.id === 'bass');
  if (d.wall && bass && p.tracks.length < MAX_TRACKS) {
    // The wall plays the roots and fifths of the bass, an octave above.
    const t = makeTrack({ id: 'wall', kind: 'guitar', name: 'Muro de guitarras' });
    setTrackPreset(t, d.wall);
    p.tracks.splice(p.tracks.indexOf(bass) + 1, 0, t);
    for (const pattern of Object.values(p.patterns)) {
      const own = editNotes(pattern, 'wall');
      for (const n of pattern.notes.bass ?? []) for (const up of [12, 19]) own.push({ ...n, id: undefined, pitch: n.pitch + up });
      for (const n of own) delete n.id;
    }
    for (const c of p.clips.filter((c) => c.track === 'bass')) p.clips.push({ ...c, id: `${c.id}w`, track: 'wall' });
  }
  if (d.drummer) drumSong(p, d.drummer, { kit: d.kit || true, main: d.main || null });
  else if (d.kit && drumTracks(p).length) applyKitStyle(p, d.kit);
  for (const t of p.tracks) { const v = levels[id]?.[levelKey(t)]; if (v) t.mixer.volume = v; }
  return p;
}
