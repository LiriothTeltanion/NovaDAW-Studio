// Which sound of the studio an instrument of the atlas takes inside a style: the same guitar is not the same in metal and highlife.
import { SYNTH_PRESETS } from '../genres.js';

const SYNTH = {
  base: { lead: 'squareLead', comp: 'neonPluck', bass: 'bass808' },
  trance: { lead: 'supersaw', comp: 'neonPluck', bass: 'subPluck' }, techno: { lead: 'opSecuencia', comp: 'opSecuencia', bass: 'reese' }, house: { bass: 'subPluck' }, jungle: { lead: 'opEstrella', bass: 'reese' },
  garageuk: { bass: 'reese' }, trapus: { bass: 'graveLargo' }, reggaetonpr: { bass: 'graveDembow' }, amapianosa: { bass: 'graveDesliza' }, synthwave: { comp: 'keys', bass: 'bassSynthwave' }, motorikde: { lead: 'opNiquel', comp: 'opSecuencia', bass: 'opBajoSolido' },
  hyperpop: { lead: 'supersaw', comp: 'neonAcorde', bass: 'graveRoto' }, kpopc: { lead: 'supersaw', bass: 'opBajoSub' }, bhangrapop: { bass: 'subPluck' }, concreta: { comp: 'hzCueva' },
};
const GUITAR = {
  metal: ['lib-gtr-solista', 'lib-gtr-muro'], punk: ['lib-gtr-solista', 'lib-gtr-muro'], shoegaze: ['lib-gtr-tremolo', 'lib-gtr-muro'], postrock: ['lib-gtr-tremolo', 'lib-gtr-cristal'], rock: ['lib-gtr-solista', 'lib-gtr-crujido'], progresivo: ['lib-gtr-solista', 'lib-gtr-crujido'], motorikde: ['lib-gtr-cristal', 'lib-gtr-cristal'],
  blues: ['lib-gtr-crujido', 'lib-gtr-crujido'], rhythmblues: ['lib-gtr-crujido', 'lib-gtr-crujido'], jazz: ['lib:hueca-oscura', 'lib:hueca-oscura'], reggae: ['lib:semihueca-brillante', 'lib-gtr-limpia-doble'], ska: ['lib:semihueca-brillante', 'lib-gtr-limpia-doble'], funkus: ['lib:semihueca-brillante', 'lib-gtr-apagada'], lofi: ['lib-gtr-lofi', 'lib-gtr-lofi'],
};
const BASS = { metal: 'lib-bajo-metal', punk: 'lib:bajo-pua', shoegaze: 'lib:bajo-pua', postrock: 'lib:bajo-pua', rock: 'lib:bajo-pua', progresivo: 'lib:bajo-pua', reggae: 'lib-bajo-dub', funkus: 'lib-bajo-slap', disco: 'lib-bajo-slap' };
const ORCHESTRA = new Set(['barroco', 'clasicismo', 'romanticismo', 'impresionismo', 'cine', 'serial']);

/** Preset of an instrument for one role in one style. */
export function soundFor(inst, role, style) {
  const part = role === 'second' ? 'lead' : role;
  let id = inst.sound;
  if (inst.id === 'sinte') id = SYNTH[style.id]?.[part] ?? SYNTH.base[part] ?? id;
  else if (inst.id === 'electrica') id = GUITAR[style.id]?.[part === 'comp' ? 1 : 0] ?? (part === 'comp' ? 'lib-gtr-cristal' : 'lib:semihueca-brillante');
  else if (inst.id === 'bajoelectrico') id = BASS[style.id] ?? id;
  else if (inst.id === 'contrabajo' && !ORCHESTRA.has(style.id)) id = 'lib:contrabajo-jazz';
  else if (inst.id === 'violin' && part === 'comp') id = 'lib:violines';
  return SYNTH_PRESETS[id] ? id : inst.sound;
}

/** Name of the drums each set of pieces stands for. The pieces are Latin percussion, so most are an approximation. */
export const DRUM_NAMES = { arabe: 'Darbuka y riq', india: 'Tabla y címbalos', africa: 'Tambores y campana', corea: 'Janggu', japon: 'Taiko', china: 'Percusión de ópera', iran: 'Tombak', tailandia: 'Ching y taphon', hosho: 'Hosho', andes: 'Bombo andino', balcan: 'Davul', gamelan: 'Kendang y gongs', europa: 'Tamboril y pandero' };
export const LANE_NAMES = { low: 'grave', D: 'dum', T: 'tak', k: 'ka', high: 'agudo', bell: 'campana', shaker: 'sacudido', ride: 'plato' };
/** Styles that carry their rhythm without drums. They still get them when somebody asks for a drum. */
export const NO_DRUMS = new Set(['fado', 'tango', 'barroco', 'organum', 'arsnova', 'mariachi', 'ragtime', 'griot', 'mesopotamia', 'runico', 'minimalismo', 'rebetiko', 'baganda', 'bolero']);
