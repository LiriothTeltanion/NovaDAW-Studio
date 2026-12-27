// «Acordes desde mi melodía»: three harmonies for the notes of a track, heard under them.
import { chordLabel, placeChord } from '../chords.js';
import { roleOf, writeNotes } from '../follow.js';
import { chordsForMelody } from '../harmonize.js';
import { arrangedNotes } from '../midifile.js';
import { emptyPattern, makeTrack, songSteps, STEPS_PER_BAR } from '../project.js';
import { keyLabel, MODES } from '../theory.js';
import { button, dialog, el, select } from './controls.js';

/** Stretches of the song where chords can go: [id, text, start, length]. */
export function chordPlaces(app) {
  const { loop, sections } = app.project;
  const total = songSteps(app.project);
  const from = Math.floor(app.playhead / STEPS_PER_BAR) * STEPS_PER_BAR;
  return [
    ...(total ? [['song', 'Toda la canción', 0, Math.ceil(total / STEPS_PER_BAR) * STEPS_PER_BAR]] : []),
    ['cursor', `Desde el cursor (compás ${from / STEPS_PER_BAR + 1}), 8 compases`, from, 128],
    ...(loop.on ? [['loop', 'El bucle marcado', loop.start, loop.end - loop.start]] : []),
    ...sections.map((s) => [s.id, `${s.label} (compás ${Math.floor(s.start / STEPS_PER_BAR) + 1})`, s.start, s.length]),
  ];
}

/** Consecutive bars with the same chord become one long chord. */
function joined(chords) {
  const out = [];
  for (const c of chords) {
    const last = out.at(-1);
    if (last && last.root === c.root && last.quality === c.quality) last.length += c.length;
    else out.push({ ...c });
  }
  return out;
}

/** The song with only the melody and a plain keyboard playing the chords. */
function sketch(app, trackId, chords, start, length) {
  const p = app.cloneProject();
  const keys = makeTrack({ id: 'sketch-chords', kind: 'keys', name: 'Teclas' });
  p.tracks.push(keys);
  p.patterns.sketch = emptyPattern(Math.ceil(length / STEPS_PER_BAR), 'Acordes');
  p.patterns.sketch.notes[keys.id] = writeNotes(chords, start, length, 'chords', 58);
  p.clips.push({ id: 'sketch', track: keys.id, start, length, mute: false, pattern: 'sketch', offset: 0 });
  for (const t of p.tracks) Object.assign(t.mixer, { solo: t.id === trackId || t === keys, ...(t.id === trackId && { mute: false }) });
  for (const c of p.clips) if (c.track === trackId) c.mute = false;
  p.curves = [];
  return p;
}

export function melodyDialog(app, trackId = null) {
  const { key, mode } = app.project;
  const sings = app.project.tracks.filter((t) => t.type === 'synth').map((t) => ({ t, notes: arrangedNotes(app.project, t) })).filter((x) => x.notes.length);
  if (!sings.length) return app.status('Escribe o graba antes una melodía en una pista de instrumento y colócala en el arreglo.', 'warn');
  const places = chordPlaces(app);
  const rank = (x) => [x.t.id === (trackId ?? app.sel.track) && roleOf(x.t) === 'melody', x.t.kind === 'voice', x.t.kind === 'lead', roleOf(x.t) === 'melody', roleOf(x.t) === 'arp'].findIndex(Boolean);
  let track = [...sings].sort((a, b) => (rank(a) + 9) % 9 - (rank(b) + 9) % 9)[0].t.id;
  const heardIn = (id) => { const [, , start, length] = places.find((x) => x[0] === id); return sings.find((x) => x.t.id === track).notes.some((n) => n.step < start + length && n.step + n.length > start); };
  let where = [app.sel.section, ...places.map((x) => x[0])].find((id) => places.some((x) => x[0] === id) && id !== 'song' && heardIn(id)) ?? places[0][0];
  let each = 16;
  let pick = 0;
  let playing = false;
  const spot = () => places.find((x) => x[0] === where);
  const proposals = () => {
    const [, , start, length] = spot();
    return chordsForMelody(sings.find((x) => x.t.id === track).notes, { key, mode, start, length, each });
  };
  let list = proposals();
  const hush = () => { playing = false; app.preview(null); };
  const again = () => { hush(); list = proposals(); pick = Math.min(pick, Math.max(0, list.length - 1)); fill(); };

  async function listen() {
    if (playing) { hush(); return fill(); }
    const [, , start, length] = spot();
    const heard = Math.min(length, 128);
    playing = true;
    fill();
    const mine = list[pick];
    const ok = await app.preview(sketch(app, track, mine.chords, start, heard), () => { playing = false; if (d.node.isConnected) fill(); }, { range: { start, end: start + heard }, loops: 1 });
    if (!ok && list[pick] === mine) { playing = false; fill(); }
  }

  const d = dialog('Acordes desde mi melodía', [], { className: 'chord-dialog', onClose: hush });
  function fill() {
    const focus = d.node.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    d.fill([
      el('p', 'muted', `Tres formas de acompañar tus notas en ${keyLabel(key)}, ${MODES[mode].name.toLowerCase()}. Ninguna es la correcta: quédate con la que te diga algo.`),
      el('div', 'melody-from',
        select({ label: 'Melodía', key: 'mel-track', options: sings.map((x) => [x.t.id, x.t.name]), value: track, onChange: (v) => { track = v; again(); } }),
        select({ label: 'Dónde', key: 'mel-where', options: places.map(([id, text]) => [id, text]), value: where, onChange: (v) => { where = v; again(); } }),
        select({ label: 'Cambia de acorde cada', key: 'mel-each', options: [[8, 'Medio compás'], [16, 'Un compás'], [32, 'Dos compases']], value: each, onChange: (v) => { each = Number(v); again(); } })),
      list.length ? el('div', 'chord-options melody', ...list.map((x, i) => {
        const chords = joined(x.chords);
        const shown = chords.slice(0, 8);
        const b = button('', () => { hush(); pick = i; fill(); }, { className: 'chord-option', pressed: i === pick, key: `mel:${x.id}`, label: `${x.name}: ${chords.map(chordLabel).join(', ')}` });
        b.append(el('b', '', x.name), el('span', 'chord-row-names', ...shown.map((c) => el('span', 'chord-chip', chordLabel(c))), chords.length > 8 ? el('span', 'muted', `y ${chords.length - 8} más`) : ''), el('span', 'muted', x.why), el('small', 'muted', `${Math.round(x.match * 100)} % de tu melodía cae en notas del acorde`));
        return b;
      })) : el('p', '', 'En ese tramo la pista no suena. Elige otro sitio u otra melodía.'),
      el('div', 'dialog-actions',
        button(playing ? 'Parar' : 'Escuchar con mi melodía', listen, { icon: playing ? 'stop' : 'play', key: 'mel-hear', disabled: !list.length }),
        button('Poner en el carril', () => {
          const [, text, start, length] = spot();
          const { name, chords } = list[pick];
          app.commit('Acordes desde la melodía', (p) => {
            p.chords = p.chords.filter((c) => c.start + c.length <= start || c.start >= start + length);
            for (const c of joined(chords)) placeChord(p, c);
          });
          app.setUi({ chordLane: true });
          d.close();
          app.status(`«${name}» puesta: ${text.toLowerCase()}. Desde el menú del carril puedes escribir estos acordes en una pista.`, 'good');
        }, { className: 'btn accent', key: 'mel-go', disabled: !list.length })),
    ]);
    if (focus) d.node.querySelector(`[data-key="${focus}"]`)?.focus();
  }
  fill();
}
