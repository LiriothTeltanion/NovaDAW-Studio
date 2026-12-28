// Who is at the desk. Everything here is optional, stays in this browser and only changes what the app offers first.
export const PLAYS = [
  ['voz', 'Canto', 'voice'], ['tarareo', 'Tarareo ideas', 'whistle'], ['beatbox', 'Hago ritmos con la boca', 'kick'], ['teclado', 'Toco el teclado', 'keys'], ['guitarra', 'Toco la guitarra', 'guitar'],
  ['bajo', 'Toco el bajo', 'bass'], ['bateria', 'Toco la batería', 'snare'], ['ordenador', 'Compongo con el ordenador', 'arp'],
];
export const LANGS = [['', 'El de cada canción'], ['es', 'Español'], ['en', 'English'], ['he', 'עברית']];
export const emptyProfile = () => ({ artist: '', plays: [], families: [], lang: '' });

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
/** Whatever was stored, in a shape the app can trust. */
export function readProfile(x, families = null) {
  const list = (v, known) => (Array.isArray(v) ? [...new Set(v)].filter((id) => typeof id === 'string' && (!known || known.includes(id))) : []);
  return { artist: text(x?.artist, 60), plays: list(x?.plays, PLAYS.map(([id]) => id)), families: list(x?.families, families), lang: LANGS.some(([id]) => id === x?.lang) ? x.lang : '' };
}
export const hasProfile = (p) => Boolean(p.artist || p.plays.length || p.families.length || p.lang);

/** Which half of the hum window opens first: only who does nothing but beats starts with the beat. */
export const firstPart = (p) => (p.plays.includes('beatbox') && !p.plays.includes('tarareo') && !p.plays.includes('voz') ? 'beat' : 'tune');
/** Instrument offered first for a hummed line. */
export const firstPlayer = (p) => ({ guitarra: 'solida', bajo: 'bajo-moderno', teclado: 'piano' }[p.plays.find((id) => ['guitarra', 'bajo', 'teclado'].includes(id))] ?? 'violin');
/** Styles in the order this person will want them; the rest keep theirs. */
export const byTaste = (styles, p) => [...styles].sort((a, b) => p.families.includes(b.family) - p.families.includes(a.family));
