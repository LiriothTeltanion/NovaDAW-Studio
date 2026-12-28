// What the open song already says about itself, in the shape the engine reads: its style and place from the atlas, its
// scale, tempo, rhythm, instruments and written chords. Nothing here is a name of a song, a take or a person.
import { chordSheet } from '../chords.js';
import { musicContext } from '../composer.js';

/** @param {object} p project */
export function contextOfSong(p) {
  const c = musicContext(p);
  const sheet = chordSheet(p).slice(0, 10).map((s) => `${s.label} ${s.text}`).join('; ');
  const chosen = Boolean(p.atlas);
  return {
    style: c.style?.name ?? '',
    era: !c.era ? '' : c.era.to >= new Date().getFullYear() - 5 ? `desde ${c.era.from}` : `${c.era.from}–${c.era.to}`,
    place: c.place?.name ?? '',
    // Tempo and key have fields of their own in the audio model, and it does not read chord symbols: neither goes here.
    english: chosen ? [c.style?.article?.replace(/^an? /i, ''), c.scale?.microtonal && 'microtonal scale', ...c.instruments.slice(0, 5).map((x) => x.english), c.rhythm && `${c.rhythm.groups} rhythm`].filter(Boolean).join(', ') : '',
    instruments: chosen ? c.instruments.map((x) => x.name) : [],
    rhythm: c.rhythm ? `${c.rhythm.name} (${c.rhythm.groups})` : '',
    harmony: [`${c.keyName}${c.scale ? ` ${c.scale.name}` : ''}, ${c.bpm} BPM`, sheet].filter(Boolean).join('. ').slice(0, 200),
    form: p.sections.map((s) => s.label).join(', ').slice(0, 200),
    method: c.method && { name: c.method.name, steps: [c.method.what] },
  };
}
