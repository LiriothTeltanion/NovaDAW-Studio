// Which picture of the studio a track takes when it plays an instrument of the atlas. The closest family, never a brand.
const BY_ART = {
  acoustic: 'lute lute-long gourdstring lute-round lute-tri lute-zither guitar guitar-big banjo lute-skin zither zither-wing dulcimer monochord tubezither musicalbow harp lyre harpstring harp-arched',
  ukulele: 'guitar-small', guitar: 'eguitar lapsteel', strings: 'violin cello fiddle keyfiddle hurdy spikefiddle horsefiddle saw',
  keys: 'keyboard', piano: 'piano', organ: 'organ mouthorgan', accordion: 'accordion harmonica',
  flute: 'flute pipe notchflute panpipe flute-oblique ringflute ocarina reed reed2 shawm bagpipe pipes3', trumpet: 'sax trumpet trombone horn tuba hornwood longhorn hornset conch didge',
  conga: 'goblet barrel hourglass goblet-tall hourglass-h barrel-tall bongos box tablas barrel-h slit friction', tom: 'timbales cylinder kettle cylinder-tall', snare: 'snare', tambourine: 'frame-jingles frame frame-rings', drummachine: 'kit padbox',
  marimba: 'bars bars-gourd bars-boat bars-metal planks', kalimba: 'lamello jawharp', bells: 'chimes bell gongset gong bells2 triangle glass', crash: 'cymbal', steelpan: 'steelpan', rim: 'sticks blocks scraper', perc: 'shaker', clap: 'hands',
  synth: 'synth theremin', vinyl: 'turntable', cassette: 'tape', voice: 'voice',
};
const ICON = new Map(Object.entries(BY_ART).flatMap(([icon, list]) => list.split(' ').map((art) => [art, icon])));
/** @param {{ art: string }} inst @returns {string | undefined} */
export const iconFor = (inst) => ICON.get(inst?.art);
