// «Traer pistas de otra canción»: choose a song of yours or a file someone sent, tick its tracks and hear them here first.
import { bringTracks, keyGap, offered } from '../merge.js';
import { normalizeProject, songSteps } from '../project.js';
import { unpackSong } from '../songfile.js';
import { getSong, getTake, listSongs, takeToBuffer } from '../store.js';
import { keyLabel, MODES } from '../theory.js';
import { trackLook } from '../tracks.js';
import { pluginsOf } from '../vst/model.js';
import { button, checkbox, dialog, el, segmented } from './controls.js';
import { filePicker } from './files.js';
import { icon, trackArt } from './icons.js';
import { minimap } from './minimap.js';

export function mergeDialog(app) {
  let other = null; // the song they come from
  let chosen = new Set();
  let transpose = true;
  let side = 'before';
  let note = '';
  const d = dialog('Traer pistas de otra canción', [], { className: 'wide merge', onClose: () => { if (app.heard) { app.heard = null; if (app.playing) app.stop(); } } });

  const draft = () => { const p = structuredClone(app.project); bringTracks(p, other, [...chosen], { transpose }); return p; };
  /** The draft is what sounds while «Con lo nuevo» is pressed. */
  function hear() {
    if (side === 'before' || !chosen.size) { app.heard = null; return; }
    const p = normalizeProject(draft());
    app.heard = () => p;
  }
  async function take(project) {
    other = project;
    chosen = new Set(offered(other).filter((x) => x.track.type === 'audio').map((x) => x.track.id));
    transpose = keyGap(other.key, app.project.key) !== 0;
    side = 'before';
    note = '';
    draw();
    // Recordings have to be in memory before they can be heard here.
    for (const id of new Set(other.clips.flatMap((c) => c.takes ?? []))) {
      if (app.buffers.has(id)) continue;
      const x = await getTake(id).catch(() => null);
      if (x) app.buffers.set(id, takeToBuffer(x));
    }
  }

  function pickSong() {
    const list = el('div', 'merge-songs', el('p', 'muted', 'Cargando tus canciones…'));
    listSongs().then(async (all) => {
      const mine = all.filter((s) => s.id !== app.project.id).slice(0, 40);
      if (!mine.length) return list.replaceChildren(el('p', 'muted', 'Todavía no tienes otra canción guardada aquí. Puedes abrir un archivo .novadaw.'));
      list.replaceChildren();
      for (const s of mine) {
        const stored = await getSong(s.id).catch(() => null);
        if (!stored) continue;
        const b = button('', () => take(normalizeProject(stored.project)), { className: 'merge-song', key: `merge-song:${s.id}`, label: `${s.name}, ${s.bpm} BPM` });
        b.append(minimap(stored.project, { width: 190, height: 64 }), el('strong', '', s.name), el('span', 'muted', `${s.bpm} BPM · ${keyLabel(stored.project.key)} ${MODES[stored.project.mode]?.name.toLowerCase() ?? ''}`));
        list.append(b);
      }
    }).catch((err) => list.replaceChildren(el('p', 'warn-text', `No se puede leer la biblioteca: ${err.message}`)));
    return [
      el('p', '', 'Sirve para juntar ideas tuyas y para trabajar a distancia: le mandas tu canción a alguien, graba encima, te devuelve el archivo y tú te quedas solo con su pista.'),
      el('div', 'row-wrap', filePicker('Abrir un archivo .novadaw', async ([file]) => {
        try { await take((await unpackSong(file)).project); } catch (err) { note = err instanceof SyntaxError ? 'Ese archivo no es una canción de Nova DAW o está dañado.' : err.message; draw(); }
      }, { accept: '.novadaw,.json,application/json', className: 'btn accent', key: 'merge-file' })),
      note && el('p', 'warn-text', note),
      el('h3', '', 'Tus canciones'), list];
  }

  function tracks() {
    const p = app.project;
    const rows = offered(other);
    const end = Math.max(64, songSteps(other), songSteps(p));
    const gap = keyGap(other.key, p.key);
    const tempo = other.bpm !== p.bpm;
    const rest = () => { hear(); draw(); };
    return [
      el('div', 'merge-from', minimap(other, { width: 210, height: 66 }), el('div', '', el('strong', '', other.name), el('span', 'muted', `${other.bpm} BPM · ${keyLabel(other.key)} ${MODES[other.mode].name.toLowerCase()}`)), button('Elegir otra', () => { app.heard = null; other = null; draw(); }, { className: 'btn small', icon: 'left', key: 'merge-back' })),
      el('div', 'merge-tracks', ...rows.map(({ track: t, clips }) => {
        const look = trackLook(t);
        const box = checkbox({ label: '', checked: chosen.has(t.id), key: `merge:${t.id}`, onChange: (v) => { if (v) chosen.add(t.id); else chosen.delete(t.id); rest(); } });
        box.querySelector('input').setAttribute('aria-label', `Traer «${t.name}»`);
        const lane = el('span', 'merge-lane', ...other.clips.filter((c) => c.track === t.id && !c.mute).map((c) => { const i = el('i'); i.style.cssText = `left:${(c.start / end) * 100}%;width:${Math.max(0.6, (c.length / end) * 100)}%`; return i; }));
        const row = el('label', `merge-track${chosen.has(t.id) ? ' on' : ''}`, box, el('span', 'track-icon', trackArt(look.icon, 28)), el('span', 'merge-name', el('b', '', t.name), el('small', 'muted', clips ? `${clips} ${clips === 1 ? 'clip' : 'clips'}` : 'solo en patrones')), lane);
        row.style.setProperty('--c', look.color);
        return row;
      })),
      el('div', 'row-wrap', button('Todas', () => { chosen = new Set(rows.map((x) => x.track.id)); rest(); }, { className: 'btn small', key: 'merge-all' }), button('Ninguna', () => { chosen.clear(); rest(); }, { className: 'btn small', key: 'merge-none' }),
        gap !== 0 && checkbox({ label: `Pasar a ${keyLabel(p.key)} (${gap > 0 ? '+' : '−'}${Math.abs(gap)} semitonos)`, checked: transpose, key: 'merge-key', onChange: (v) => { transpose = v; rest(); } })),
      tempo && el('p', 'hint', `Aquí irán a ${p.bpm} BPM: las notas cambian de velocidad y las grabaciones se estiran sin cambiar de tono.${Math.abs(Math.log(other.bpm / p.bpm)) > 0.29 ? ' La diferencia es grande: en las voces se notará.' : ''}`),
      pluginsOf({ ...other, tracks: other.tracks.filter((t) => chosen.has(t.id)) }).length > 0 && el('p', 'hint', 'Entre las elegidas hay pistas con un VST. Para que suenen aquí, ese plugin tiene que estar en este ordenador. Si no lo está, pide que te la manden congelada como audio.'),
      el('div', 'merge-foot',
        button(app.playing ? 'Parar' : 'Oír la canción', () => { if (app.playing) app.stop(); else { app.setMode?.('song'); app.play(); } draw(); }, { className: 'btn', icon: app.playing ? 'stop' : 'play', key: 'merge-play' }),
        segmented([['before', 'Como está'], ['now', 'Con lo nuevo']], side, (v) => { side = v; rest(); }, 'Comparar'),
        el('span', 'spacer'),
        button(`Traer ${chosen.size === 1 ? 'la pista' : `${chosen.size} pistas`}`, bring, { className: 'btn accent', icon: 'check', key: 'merge-go', disabled: !chosen.size })),
    ].filter(Boolean);
  }
  function bring() {
    app.heard = null;
    const r = app.commit('Traer pistas de otra canción', (p) => bringTracks(p, other, [...chosen], { transpose }));
    app.loadBuffers();
    if (r.tracks[0]) app.selectTrack(r.tracks[0]);
    d.close();
    const more = [r.left && `${r.left} no caben: hay un máximo de 48`, r.lost && `${r.lost} patrones se quedan fuera porque no quedan letras libres`].filter(Boolean).join('; ');
    app.status(`${r.tracks.length === 1 ? 'Una pista' : `${r.tracks.length} pistas`} de «${other.name}» en tu canción.${more ? ` Ojo: ${more}.` : ''}`, more ? 'warn' : 'good');
  }

  function draw() { d.fill([el('div', 'merge-body', ...(other ? tracks() : pickSong()).filter(Boolean))]); }
  draw();
  return d;
}
