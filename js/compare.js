// What changed between two versions of a song, in words. Pure data: compares, never edits.
import { chordLabel } from './chords.js';
import { detailOf } from './stepdetail.js';
import { KEY_SOLFEGE, MODES } from './theory.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const list = (names) => (names.length > 3 ? `${names.slice(0, 3).join(', ')} y ${names.length - 3} más` : names.length > 1 ? `${names.slice(0, -1).join(', ')} y ${names.at(-1)}` : names[0]);
const quoted = (names) => list(names.map((n) => `«${n}»`));
const db = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity);
const signed = (v) => `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1).replace('.', ',')} dB`;

/** Notes and hits of a pattern on one track: where and what → how hard and with which details. */
function events(pattern, track) {
  const notes = (pattern?.notes?.[track] ?? []).map((n) => [`${n.step}:${n.pitch}:${n.length}`, `${n.velocity}`]);
  const hits = (pattern?.drums?.[track] ?? []).flatMap((v, i) => (v > 0 ? [[`${i}`, JSON.stringify([v, pattern.rolls?.[track]?.[i] ?? 1, detailOf(pattern, track, i) ?? null])]] : []));
  return new Map([...notes, ...hits]);
}

/** @returns {{ area: string, text: string }[]} from `a` (before) to `b` (after); empty when they are equal. */
export function describeChanges(a, b) {
  const out = [];
  const say = (area, text) => out.push({ area, text });
  if (a.name !== b.name) say('Canción', `Se llamaba «${a.name}» y ahora «${b.name}».`);
  if (a.bpm !== b.bpm) say('Canción', `Tempo: de ${a.bpm} a ${b.bpm} BPM.`);
  if (a.key !== b.key || a.mode !== b.mode) {
    const tone = (p) => `${KEY_SOLFEGE[p.key]} ${MODES[p.mode].name.toLowerCase()}`;
    say('Canción', `Tonalidad: de ${tone(a)} a ${tone(b)}.`);
  }
  if (a.swing !== b.swing) say('Canción', `Swing: de ${Math.round(a.swing * 100)} % a ${Math.round(b.swing * 100)} %.`);

  const was = new Map(a.tracks.map((t) => [t.id, t]));
  const now = new Map(b.tracks.map((t) => [t.id, t]));
  const added = b.tracks.filter((t) => !was.has(t.id));
  const gone = a.tracks.filter((t) => !now.has(t.id));
  const both = b.tracks.filter((t) => was.has(t.id));
  if (added.length) say('Pistas', `${added.length > 1 ? 'Pistas nuevas' : 'Pista nueva'}: ${quoted(added.map((t) => t.name))}.`);
  if (gone.length) say('Pistas', `${gone.length > 1 ? 'Ya no están' : 'Ya no está'} ${quoted(gone.map((t) => t.name))}.`);
  for (const t of both) if (was.get(t.id).name !== t.name) say('Pistas', `«${was.get(t.id).name}» ahora se llama «${t.name}».`);

  const arrangement = (p) => p.sections.map((s) => [s.label, s.length]);
  if (!same(arrangement(a), arrangement(b))) {
    const labels = (p) => p.sections.map((s) => s.label).join(', ') || 'sin secciones';
    const [x, y] = [labels(a), labels(b)];
    say('Estructura', x === y ? 'Cambió la duración de alguna sección.' : `Antes: ${x}. Ahora: ${y}.`);
  }
  const clips = (p) => new Set(p.clips.map((c) => [c.track, c.start, c.length, c.pattern ?? c.active, c.mute].join(':')));
  const [ca, cb] = [clips(a), clips(b)];
  const newClips = [...cb].filter((c) => !ca.has(c)).length;
  const oldClips = [...ca].filter((c) => !cb.has(c)).length;
  if (newClips || oldClips) say('Estructura', newClips && oldClips ? `${count(newClips, 'clip puesto o movido', 'clips puestos o movidos')}, ${count(oldClips, 'quitado de su sitio', 'quitados de su sitio')}.` : newClips ? `${count(newClips, 'clip nuevo', 'clips nuevos')}.` : `${count(oldClips, 'clip menos', 'clips menos')}.`);

  for (const t of b.tracks.filter((x) => x.type !== 'audio' && was.has(x.id))) {
    let plus = 0;
    let minus = 0;
    let touched = 0;
    const where = [];
    for (const id of new Set([...Object.keys(a.patterns), ...Object.keys(b.patterns)])) {
      const [x, y] = [events(a.patterns[id], t.id), events(b.patterns[id], t.id)];
      const p = [...y.keys()].filter((e) => !x.has(e)).length;
      const m = [...x.keys()].filter((e) => !y.has(e)).length;
      const f = [...y].filter(([e, how]) => x.has(e) && x.get(e) !== how).length;
      if (p || m || f) where.push(id);
      touched += f;
      plus += p;
      minus += m;
    }
    if (!where.length) continue;
    const unit = t.type === 'drum' ? ['golpe', 'golpes'] : ['nota', 'notas'];
    const what = [plus && `${count(plus, ...unit)} de más o en otro sitio`, minus && `${count(minus, ...unit)} de menos`, touched && `${count(touched, ...unit)} con otra fuerza o detalle`].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' y $1');
    say('Notas', `«${t.name}»: ${what} (${where.length > 1 ? 'patrones' : 'patrón'} ${list(where)}).`);
  }
  const names = (p) => p.chords.map((c) => `${c.start}:${c.length}:${chordLabel(c)}`);
  if (!same(names(a), names(b))) say('Notas', b.chords.length ? `Acordes: ${list(b.chords.slice(0, 8).map(chordLabel))}.` : 'Se quitaron los acordes.');

  const louder = [];
  const mixed = [];
  const sounds = [];
  for (const t of both) {
    const o = was.get(t.id);
    const d = db(t.mixer.volume) - db(o.mixer.volume);
    if (Math.abs(d) >= 0.1 || Number.isNaN(d)) louder.push(Number.isFinite(d) ? `«${t.name}» ${signed(d)}` : `«${t.name}» ${t.mixer.volume > 0 ? 'vuelve a sonar' : 'en silencio'}`);
    if (!same({ ...t.mixer, volume: 0 }, { ...o.mixer, volume: 0 })) mixed.push(t.name);
    if (!same([t.kind, t.synth, t.voice, t.drumParams, t.fx], [o.kind, o.synth, o.voice, o.drumParams, o.fx])) sounds.push(t.name);
  }
  if (sounds.length) say('Sonido', `${sounds.length > 1 ? 'Suenan distinto' : 'Suena distinto'} ${quoted(sounds)}.`);
  if (louder.length) say('Mezcla', `Volumen: ${louder.slice(0, 6).join(', ')}${louder.length > 6 ? ` y ${louder.length - 6} más` : ''}.`);
  if (mixed.length) say('Mezcla', `Paneo, efectos o silencio en ${quoted(mixed)}.`);
  if (!same(a.groups, b.groups)) say('Mezcla', 'Cambiaron los grupos.');
  if (!same(a.master, b.master)) say('Mezcla', 'Cambió el máster.');
  if (!same(a.curves, b.curves) || !same(Object.values(a.patterns).map((x) => x.automation), Object.values(b.patterns).map((x) => x.automation))) say('Mezcla', 'Cambió la automatización.');

  const pages = (p) => new Map(p.lyricBook.filter((l) => l.text.trim()).map((l) => [l.id, l]));
  const [la, lb] = [pages(a), pages(b)];
  const written = [...lb.values()].filter((l) => la.get(l.id)?.text !== l.text).map((l) => l.label);
  const erased = [...la.values()].filter((l) => !lb.has(l.id)).map((l) => l.label);
  if (written.length) say('Letra', `Letra nueva o cambiada en ${quoted(written)}.`);
  if (erased.length) say('Letra', `Se quitó la letra de ${quoted(erased)}.`);
  return out;
}
