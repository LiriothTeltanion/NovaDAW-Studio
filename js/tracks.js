// Track kinds: the instrument catalogue behind automatic names, icons and colours.

/** type: how it is sequenced · icon: see icons.js · gm: General MIDI drum note or program for export. */
export const KINDS = {
  kick: { type: 'drum', name: 'Bombo', icon: 'kick', color: '#ff5d7a', volume: 0.9, gm: 36 },
  snare: { type: 'drum', name: 'Caja', icon: 'snare', color: '#ff8a5c', volume: 0.7, gm: 38 },
  clap: { type: 'drum', name: 'Palmada', icon: 'clap', color: '#ffab5e', volume: 0.55, gm: 39 },
  rim: { type: 'drum', name: 'Aro', icon: 'rim', color: '#f7b267', volume: 0.5, gm: 37 },
  hat: { type: 'drum', name: 'Charles', icon: 'hat', color: '#ffd166', volume: 0.4, gm: 42 },
  openhat: { type: 'drum', name: 'Charles abierto', icon: 'openhat', color: '#ffe08a', volume: 0.3, gm: 46 },
  ride: { type: 'drum', name: 'Ride', icon: 'ride', color: '#e9d38a', volume: 0.3, gm: 51 },
  crash: { type: 'drum', name: 'Crash', icon: 'crash', color: '#f6e7a1', volume: 0.35, gm: 49 },
  tom: { type: 'drum', name: 'Tom', icon: 'tom', color: '#e8816d', volume: 0.7, gm: 45 },
  perc: { type: 'drum', name: 'Shaker', icon: 'perc', color: '#d9c06a', volume: 0.35, gm: 70 },
  cowbell: { type: 'drum', name: 'Cencerro', icon: 'cowbell', color: '#c9a45c', volume: 0.35, gm: 56 },
  bass: { type: 'synth', name: 'Bajo', icon: 'bass', color: '#7b8cff', volume: 0.75, gm: 38 },
  guitar: { type: 'synth', name: 'Guitarra', icon: 'guitar', color: '#ff7ab8', volume: 0.5, gm: 30 },
  acoustic: { type: 'synth', name: 'Guitarra acústica', icon: 'acoustic', color: '#e8a37a', volume: 0.6, gm: 25 },
  keys: { type: 'synth', name: 'Teclas', icon: 'keys', color: '#5cc8ff', volume: 0.45, gm: 4 },
  arp: { type: 'synth', name: 'Arpegio', icon: 'arp', color: '#3ef0ff', volume: 0.35, gm: 81 },
  lead: { type: 'synth', name: 'Lead', icon: 'lead', color: '#48e5c2', volume: 0.35, gm: 80 },
  pad: { type: 'synth', name: 'Colchón', icon: 'pad', color: '#b18cff', volume: 0.3, gm: 89 },
  strings: { type: 'synth', name: 'Cuerdas', icon: 'strings', color: '#c79bff', volume: 0.35, gm: 48 },
  bells: { type: 'synth', name: 'Campanas', icon: 'bells', color: '#9be7ff', volume: 0.35, gm: 14 },
  voice: { type: 'synth', name: 'Voz guía', icon: 'voice', color: '#7dffa8', volume: 0.55, gm: 53 },
  mic: { type: 'audio', name: 'Voz', icon: 'mic', color: '#9dff6b', volume: 0.9 },
  audio: { type: 'audio', name: 'Audio', icon: 'wave', color: '#a8c4d9', volume: 0.8 },
};
export const KIND_IDS = Object.keys(KINDS);

/** Words in a track name that reveal its instrument (first match wins; ES, EN and HE). */
const NAME_HINTS = [
  [/charles abierto|open ?hat|hat abierto/, 'openhat'], [/bombo|kick|\bbd\b|בס דראם/, 'kick'], [/caja(?! de m[uú]sica)|snare|redoblante|סנר/, 'snare'],
  [/palmada|clap|כפיים/, 'clap'], [/\baro\b|rim/, 'rim'], [/charles|hi-?hat|\bhat\b|הייהט/, 'hat'], [/ride/, 'ride'], [/crash|plato/, 'crash'],
  [/\btoms?\b/, 'tom'], [/shaker|maraca|perc|pandere/, 'perc'], [/cencerro|cowbell/, 'cowbell'],
  [/bajo|bass|808|sub\b|בס/, 'bass'], [/ac[uú]stica|nylon|nailon|ukelele|ukulele|acoustic/, 'acoustic'], [/guitarra|guitar|riff|chug|גיטרה/, 'guitar'],
  [/piano|tecla|keys|rhodes|[oó]rgano|organ|פסנתר/, 'keys'], [/arpegi|\barp/, 'arp'], [/colch[oó]n|\bpad\b|atm[oó]sfera/, 'pad'],
  [/cuerdas|strings|viol/, 'strings'], [/campana|caja de m[uú]sica|bell|celesta|glock/, 'bells'], [/lead|melod|gancho|hook|silbido/, 'lead'],
  [/gu[ií]a|sint[eé]tica|vocoder|\bcoros?\b/, 'voice'], [/voz|vocal|vox|rap|mic|שירה|קול/, 'mic'],
];

/** Instrument suggested by a track name, or null when nothing matches. */
export function kindFromName(name) {
  const text = String(name ?? '').toLowerCase();
  return NAME_HINTS.find(([re]) => re.test(text))?.[1] ?? null;
}

/** Finer pictures for names that say more than their kind. */
const ART_HINTS = [
  [/pandere|tambourine/, 'tambourine'], [/conga|bong[oó]|cumbia/, 'conga'], [/chasquido|snap/, 'snap'], [/808|sub\b|subgrave/, 'sub'],
  [/piano el[eé]ctrico|rhodes|piano de cr/, 'keys'], [/piano/, 'piano'], [/[oó]rgano|organ/, 'organ'], [/acorde[oó]n/, 'accordion'], [/sinte|synth|juguete/, 'synth'],
  [/ukelele|ukulele/, 'ukulele'], [/marimba|vibr[aá]f|bala[fp]/, 'marimba'], [/kalimba/, 'kalimba'], [/pailas|steel ?pan/, 'steelpan'], [/flauta|silbido|flute/, 'flute'], [/trompet|trumpet|metales/, 'trumpet'],
  [/cinta|cassette|lo-?fi/, 'cassette'], [/vinilo|scratch/, 'vinyl'], [/grito|meg[aá]fono|respuesta/, 'megaphone'],
];
const artFromName = (name) => ART_HINTS.find(([re]) => re.test(String(name ?? '').toLowerCase()))?.[1] ?? null;

/** What the track looks like: the selected override first, then its name, then its instrument. */
export function trackLook(t) {
  const hinted = kindFromName(t.name);
  const base = KINDS[hinted] ?? KINDS[t.kind] ?? KINDS.audio;
  return { icon: t.icon ?? artFromName(t.name) ?? base.icon, color: t.color ?? base.color, autoIcon: !t.icon, autoColor: !t.color };
}

export const SWATCHES = ['#ff5d7a', '#ff8a5c', '#ffd166', '#9dff6b', '#48e5c2', '#3ef0ff', '#5cc8ff', '#7b8cff', '#b18cff', '#ff7ab8', '#e8a37a', '#a8c4d9'];
