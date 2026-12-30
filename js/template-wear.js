// Recorded drums and finished sounds for the templates that were written before the app had them.
// The notes, rhythms and structure of each template stay as they are: only what plays them changes.
import { applyKitStyle } from './drumkit.js';
import { setTrackPreset } from './genres.js';
import { TEMPLATE_WEAR_LEVELS } from './style-levels.js';
import { drumTracks } from './project.js';

export const TEMPLATE_WEAR = {
  blackgaze: { kit: 'niebla', bass: 'lib-bajo-metal', gtrL: 'geTremoloHelado', gtrR: 'lib-gtr-shoegaze', clean: 'lib-gtr-cristal', solo: 'lib-gtr-solista', pad: 'geNubeRosa' },
  djent: { kit: 'precision', bass: 'lib-bajo-metal', gtrL: 'lib-gtr-djent', gtrR: 'lib-gtr-djent', clean: 'lib-gtr-cristal', solo: 'lib-gtr-solista', pad: 'niAmenaza' },
  electronicore: { kit: 'derrumbe', bass: 'lib-bajo-metal', gtrL: 'lib-gtr-djent', gtrR: 'lib-gtr-djent', lead: 'geHimnoTrance', pad: 'geCoroCripta' },
  altrock: { kit: 'noventas', bass: 'lib-bajo-metal', gtrL: 'lib-gtr-crujido', gtrR: 'lib-gtr-crujido', clean: 'lib-gtr-limpia-doble', solo: 'lib-gtr-solista', organ: 'lib-organo-indie' },
  poprock: { kit: 'popradio', bass: 'lib:bajo-moderno', piano: 'lib-piano-pop', gtr: 'lib-gtr-crujido', strings: 'lib-cuerdas-lejanas' },
  pop: { kit: 'popradio', bass: 'geBajoChicle', pad: 'geAireVerso' },
  altpop: { kit: 'altpop', piano: 'lib-piano-altpop' },
  surreal: { kit: 'indie', bass: 'lib:bajo-clasico', organ: 'lib-organo-indie' },
  trap: { kit: 'trap', bells: 'geCampanaNegra', flute: 'lib-flauta-trap', pad: 'geCoroTrap' },
  reggaeton: { kit: 'reggaeton', bass: 'geSubDembow', gtr: 'geNailonBalcon' },
  lofi: { kit: 'lofi', bass: 'lib:contrabajo-jazz', ep: 'geTeclasSeda', vibes: 'lib-vibes-sueno', gtr: 'lib-gtr-lofi' },
};

/** Two guitars panned to the sides are two players already: each one plays alone. */
const PAIR = new Set(['gtrL', 'gtrR']);

export function wearTemplate(p, id, levels = TEMPLATE_WEAR_LEVELS) {
  const { kit, ...sounds } = TEMPLATE_WEAR[id] ?? {};
  if (!kit) return p;
  for (const [track, sound] of Object.entries(sounds)) {
    const t = p.tracks.find((x) => x.id === track);
    if (!t) continue;
    setTrackPreset(t, sound);
    if (PAIR.has(track) && t.synth.engine === 'library') Object.assign(t.synth, { double: 0, body: track === 'gtrR' ? -2 : t.synth.body });
  }
  if (drumTracks(p).length) applyKitStyle(p, kit);
  for (const [track, v] of Object.entries(levels[id] ?? {})) { const t = p.tracks.find((x) => x.id === track); if (t) t.mixer.volume = v; }
  return p;
}
