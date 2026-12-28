// What the singing voices of the app know about vowels and syllables.

/** Formants (Hz) and relative levels of the five Spanish vowels for an adult voice. */
export const FORMANTS = {
  a: [[800, 1], [1200, 0.5], [2500, 0.25]],
  e: [[450, 1], [1900, 0.45], [2550, 0.3]],
  i: [[300, 1], [2250, 0.35], [3000, 0.3]],
  o: [[500, 1], [900, 0.55], [2400, 0.15]],
  u: [[330, 1], [800, 0.3], [2300, 0.1]],
};

/** Vowel and onset consonant of a sung syllable (accents and ñ handled). */
export function syllableSound(syl, fallback = 'a') {
  const text = String(syl ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^h/, '');
  // Sing the nucleus' strong vowel (cIEn → e, qUIEro → e); with two weak ones, the last (ciUdad → u).
  const nucleus = text.replace(/^(q|g)u(?=[ei])/, '$1').match(/[aeiou]+/)?.[0];
  const vowel = nucleus ? (nucleus.match(/[aeo]/)?.[0] ?? nucleus[nucleus.length - 1]) : text.includes('y') ? 'i' : fallback;
  const head = text.match(/^[^aeiou]*/)[0];
  let onset = 'none';
  if (/^(s|z|f|j|x|ch|sh|c(?=[ei]))/.test(text)) onset = 'hiss';
  else if (/^(t|k|p|q|c|b|d|g)/.test(head)) onset = 'plosive';
  else if (/^(m|n|l|r|y|ll|v|w)/.test(head) && head.length) onset = 'voiced';
  return { vowel, onset };
}
