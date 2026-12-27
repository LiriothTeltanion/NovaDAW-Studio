// Edits shared by several panels.
import { makeTrack, trackOf } from '../project.js';
import { newTrack } from '../genres.js';
import { forgetTrack } from '../groups.js';
import { copyDetail, dropDetail } from '../stepdetail.js';
import { snapToScale } from '../theory.js';
import { KINDS } from '../tracks.js';
import { transposeChords } from '../chords.js';
import { copyTrackCurves, dropTrackCurves } from '../lanes.js';

/** Move the song to another key (shortest way); optionally bring the notes along and onto the new scale. */
export function changeKey(p, key, mode, moveNotes = true) {
  let delta = (((key - p.key) % 12) + 12) % 12;
  if (delta > 6) delta -= 12;
  if (moveNotes) {
    transposeChords(p.chords, delta);
    for (const pattern of Object.values(p.patterns)) {
      for (const notes of Object.values(pattern.notes)) {
        for (const n of notes) {
          n.pitch += delta;
          if (mode !== p.mode) n.pitch = snapToScale(n.pitch, key, mode);
        }
      }
    }
  }
  p.key = key;
  p.mode = mode;
}

export function addTrack(app, kind) {
  let id;
  app.commit(`Añadir ${KINDS[kind].name.toLowerCase()}`, (p) => {
    const t = KINDS[kind].type === 'synth' ? newTrack(kind) : makeTrack({ kind });
    const same = p.tracks.filter((x) => x.name === t.name || x.name.startsWith(`${t.name} `)).length;
    if (same) t.name = `${t.name} ${same + 1}`;
    p.tracks.push(t);
    id = t.id;
  });
  app.sel.track = id;
  app.status(`Pista «${trackOf(app.project, id).name}» lista.`);
  return id;
}

export function duplicateTrack(app, id) {
  app.commit('Duplicar pista', (p) => {
    const src = trackOf(p, id);
    const copy = { ...structuredClone(src), id: makeTrack().id, name: `${src.name} copia`.slice(0, 40) };
    delete copy.frozen; // the copy plays its own notes
    p.tracks.splice(p.tracks.indexOf(src) + 1, 0, copy);
    for (const pattern of Object.values(p.patterns)) {
      for (const part of ['drums', 'rolls', 'notes']) if (pattern[part][id]) pattern[part][copy.id] = structuredClone(pattern[part][id]);
      copyDetail(pattern, id, pattern, copy.id);
      for (const lane of pattern.automation.filter((l) => l.target.startsWith(`${id}.`))) pattern.automation.push({ target: lane.target.replace(id, copy.id), values: [...lane.values] });
    }
    for (const c of p.clips.filter((x) => x.track === id)) p.clips.push({ ...structuredClone(c), id: makeTrack().id, track: copy.id });
    copyTrackCurves(p, id, copy.id);
    app.sel.track = copy.id;
  });
}

export function removeTrack(app, id) {
  if (app.project.tracks.length < 2) return app.status('La canción necesita al menos una pista.', 'warn');
  const { name } = trackOf(app.project, id);
  app.commit(`Quitar la pista ${name}`, (p) => {
    p.tracks = p.tracks.filter((t) => t.id !== id);
    p.clips = p.clips.filter((c) => c.track !== id);
    dropTrackCurves(p, id);
    forgetTrack(p, id);
    for (const t of p.tracks) if (t.frozen?.to === id) delete t.frozen;
    for (const pattern of Object.values(p.patterns)) {
      for (const part of ['drums', 'rolls', 'notes']) delete pattern[part][id];
      dropDetail(pattern, id);
      pattern.automation = pattern.automation.filter((l) => !l.target.startsWith(`${id}.`));
    }
  });
  app.status(`Pista «${name}» quitada. Ctrl + Z la devuelve.`);
}

export function moveTrack(app, id, to) {
  app.commit('Ordenar pistas', (p) => {
    const from = p.tracks.findIndex((t) => t.id === id);
    const [t] = p.tracks.splice(from, 1);
    p.tracks.splice(Math.max(0, Math.min(p.tracks.length, to)), 0, t);
  });
}
