// What happened to an imported project, told in plain words: what came in, what changed and what
// is missing. Everything the counters of to-project.js know ends up in one of the three lists.
import { SYNTH_PRESETS } from '../genres.js';
import { KINDS } from '../tracks.js';

const num = (n, digits = 0) => n.toLocaleString('es', { maximumFractionDigits: digits });
const many = (n, one, more) => `${num(n)} ${n === 1 ? one : more}`;
const listed = (names, most = 12) => {
  const all = [...new Set(names)].map((x) => `«${x}»`);
  return all.length > most ? `${all.slice(0, most).join(', ')} y ${num(all.length - most)} más` : all.join(', ').replace(/, (?=[^,]*$)/, ' y ');
};
const barList = (bars, most = 6) => (bars.length > most ? `${bars.slice(0, most).join(', ')}…` : bars.join(', ').replace(/, (?=[^,]*$)/, ' y '));

/** Name of the sound a track got here. */
export const soundName = (t) => (t.sample ? `su propia muestra (${KINDS[t.kind].name})` : SYNTH_PRESETS[t.preset]?.name ?? KINDS[t.kind].name);

/** @returns {{ head: string, came: string[], changed: string[], missing: string[], tracks: { name, was, now, sure }[] }} */
export function describeProject(r) {
  const c = r.count;
  const came = [];
  const changed = [];
  const missing = [];
  const lost = c.crowded + c.homeless;
  const head = [r.bars && many(r.bars, 'compás', 'compases'), many(r.tracks.length + r.audioTracks, 'pista', 'pistas'), c.in && many(c.in, 'nota', 'notas'), r.patterns && many(r.patterns, 'patrón', 'patrones')].filter(Boolean).join(' · ');

  // ---------- what came in ----------
  came.push(`Leído como proyecto de ${r.app}${r.version ? ` ${r.version}` : ''}.`);
  if (c.file) came.push(c.in === c.file ? `Todas las notas y golpes: ${num(c.file)}.` : `${num(c.in)} de las ${num(c.file)} notas y golpes del archivo${c.slides && r.slid ? `, y otras ${num(r.slid)} que eran deslizamientos` : ''}.`);
  if (r.patterns) came.push(`${many(r.patterns, 'patrón', 'patrones')} y ${many(r.clips, 'clip', 'clips')} en la línea de tiempo.`);
  if (r.fileBpm) came.push(`Tempo de ${num(r.bpm)} BPM${r.swing > 0.004 ? ` y swing del ${num(r.swing * 100)} %` : ''}.`);
  if (r.tracks.length) came.push(`Nombres${r.masked ? '' : ', colores'}, volumen y panorama de las pistas.`);
  if (r.sections) came.push(`${many(r.sections, 'marcador, convertido en sección', 'marcadores, convertidos en secciones')}.`);
  if (r.audioIn) came.push(`${many(r.audioIn, 'clip de audio colocado', 'clips de audio colocados')} en su sitio.`);
  if (r.curves.length) came.push(`${many(r.curves.length, 'automatización dibujada como curva', 'automatizaciones dibujadas como curvas')}: ${listed(r.curves.map((x) => x.name), 8)}.`);

  // ---------- what is not the same ----------
  if (r.masked) changed.push('FL Studio guardó este archivo sin registrar y ocultó el tempo, los colores y parte del mezclador. Las notas y el orden están completos; escribe tú el tempo.');
  else if (r.fileBpm && Math.abs(r.fileBpm - r.bpm) > 0.004) changed.push(`El tempo era de ${num(r.fileBpm, 3)} BPM. Aquí es un número entero entre 40 y 220: queda en ${num(r.bpm)}.`);
  if (r.tempos.length) changed.push(`La canción cambia de tempo (${r.tempos.slice(0, 6).map((t) => `${num(t.bpm, 1)} en el compás ${num(Math.floor(t.step / 16) + 1)}`).join(', ')}${r.tempos.length > 6 ? '…' : ''}). Aquí toda la canción va a ${num(r.bpm)} BPM.`);
  if (r.meters.length) changed.push(`Usa compás de ${r.meters.slice(0, 6).join(', ')}. La música está en su sitio, pero la regla cuenta siempre compases de 4/4.`);
  if (r.laid) changed.push('El archivo no tenía nada en la línea de tiempo: puse los patrones uno detrás de otro.');
  if (r.woken) changed.push(`Casi todos los clips estaban en silencio (es un proyecto para tocar en directo): los ${num(r.woken)} entran sonando.`);
  if (r.muted) changed.push(`${many(r.muted, 'clip estaba', 'clips estaban')} en silencio y así ${r.muted === 1 ? 'sigue' : 'siguen'}.`);
  if (r.loud.length) changed.push(`Más fuerte de lo que llega el fader de aquí: ${listed(r.loud, 8)}. ${r.loud.length === 1 ? 'Queda' : 'Quedan'} al máximo.`);
  const quiet = r.tracks.filter((t) => t.mute);
  if (quiet.length) changed.push(`${many(quiet.length, 'pista estaba', 'pistas estaban')} en silencio y así ${quiet.length === 1 ? 'sigue' : 'siguen'}: ${listed(quiet.map((t) => t.name), 8)}. Quita la «M» para oír${quiet.length === 1 ? 'la' : 'las'}.`);
  const twins = r.tracks.filter((t) => t.twins);
  if (twins.length) changed.push(`${listed(twins.map((t) => t.name), 8)}: ${twins.length === 1 ? 'suena dos veces a la vez, así que usa varias pistas iguales' : 'suenan dos veces a la vez, así que usan varias pistas iguales'}.`);
  if (r.joined.length) changed.push(`Hay más instrumentos que pistas (48): ${r.joined.slice(0, 8).map(([a, b]) => `«${a}» comparte la pista de «${b}»`).join(', ')}${r.joined.length > 8 ? ` y ${num(r.joined.length - 8)} más` : ''}.`);
  if (r.shared) changed.push('La canción pedía más de 26 patrones, el máximo: los que usan pistas distintas comparten letra. Suena igual.');
  if (r.slid) changed.push(`${many(r.slid, 'deslizamiento convertido', 'deslizamientos convertidos')} en notas que resbalan hasta la altura nueva${r.stray ? '' : '. La forma exacta de la curva puede variar'}.`);
  if (r.split) changed.push(`${many(r.split, 'nota larga cortada', 'notas largas cortadas')} en dos al partir patrones de más de ocho compases.`);
  if (r.nudged) changed.push(`${many(r.nudged, 'clip empezaba', 'clips empezaban')} entre dos pasos: lo llevé al más cercano.`);
  if (r.folded) changed.push(`${many(r.folded, 'nota estaba fuera del registro y cambió', 'notas estaban fuera del registro y cambiaron')} de octava o de afinación.`);
  if (c.merged) changed.push(`${many(c.merged, 'golpe repetido', 'golpes repetidos')} en el mismo instante: suena uno.`);
  if (c.silent) changed.push(`${many(c.silent, 'nota tenía', 'notas tenían')} volumen cero y no ${c.silent === 1 ? 'entra' : 'entran'}.`);
  if (r.tracks.some((t) => !t.sure)) changed.push(`No reconocí el sonido por su nombre y elegí instrumento por la altura de las notas en ${listed(r.tracks.filter((t) => !t.sure).map((t) => t.name), 10)}. Compruébalos.`);

  // ---------- what is missing ----------
  if (r.damaged) missing.push('El archivo está incompleto o dañado: entra lo que se pudo leer.');
  const plugins = r.tracks.filter((t) => t.was && !t.was.startsWith('la muestra') && !t.was.startsWith('un sampler') && !t.was.startsWith('una capa'));
  if (plugins.length) missing.push(`El sonido de ${many(new Set(plugins.map((t) => t.was)).size, 'instrumento', 'instrumentos')} que un navegador no puede abrir. Cada pista toca con el más parecido de aquí (mira la tabla).`);
  const waiting = r.files.filter((f) => !f.found);
  if (waiting.length) missing.push(`${many(waiting.length, 'archivo de audio', 'archivos de audio')} que el proyecto busca en tu disco: ${listed(waiting.map((f) => f.file), 8)}. Elígelos y se colocan solos.`);
  if (r.audioOut) missing.push(`${many(r.audioOut, 'clip de audio sin sonido', 'clips de audio sin sonido')} hasta que elijas ${r.audioOut === 1 ? 'su archivo' : 'sus archivos'}.`);
  if (lost) missing.push(`${many(lost, 'nota no cabe', 'notas no caben')}: demasiadas a la vez en la misma pista.`);
  if (c.unused) missing.push(`${many(c.unused, 'nota', 'notas')} de patrones que no se usaban en la canción y para los que no quedan letras: ${listed(r.unusedPatterns, 8)}.`);
  if (c.off || r.leftOut.length) missing.push(`Sin entrar porque lo quitaste o no cabía: ${listed(r.leftOut, 10)}${c.off ? ` (${many(c.off, 'nota', 'notas')})` : ''}.`);
  if (r.crushed) {
    const places = new Map();
    for (const x of r.crushedAt) places.set(x.name, [...(places.get(x.name) ?? []), x.bar]);
    missing.push(`${many(r.crushed, 'clip no suena', 'clips no suenan')} porque ya no quedan pistas libres: ${[...places].slice(0, 6).map(([name, bars]) => `«${name}» en ${bars.length === 1 ? 'el compás' : 'los compases'} ${barList([...new Set(bars)])}`).join('; ')}${places.size > 6 ? `; y ${num(places.size - 6)} pistas más` : ''}.`);
  }
  if (r.tail) missing.push(`${many(r.tail, 'clip', 'clips')} más allá del compás 400, el máximo de una canción.`);
  if (r.stray) missing.push(`${many(r.stray, 'deslizamiento no tenía', 'deslizamientos no tenían')} ninguna nota sonando debajo.`);
  if (r.fine) missing.push(`La afinación fina de ${many(r.fine, 'nota', 'notas')}: aquí las notas van por semitonos.`);
  if (r.effects.length) {
    const times = new Map();
    for (const e of r.effects) times.set(e.name, (times.get(e.name) ?? 0) + 1);
    missing.push(`Los ${many(r.effects.length, 'efecto', 'efectos')} del mezclador: ${listed([...times].sort((a, b) => b[1] - a[1]).map(([name, n]) => (n > 1 ? `${name} × ${n}` : name)), 12)}. El informe guardado dice en qué pista estaba cada uno.`.replace('Los 1 efecto', 'El efecto'));
  }
  if (r.unmoved.length) missing.push(`Automatizaciones sin equivalente: ${listed(r.unmoved, 12)}.`);
  if (r.silent.length) missing.push(`Canales sin notas, que no traje: ${listed(r.silent, 12)}.`);
  missing.push(...r.missing);
  return { head, came, changed, missing, tracks: r.tracks.map((t) => ({ name: t.name, was: t.was, now: soundName(t), sure: t.sure })) };
}

/** The same report as a text file, complete: nothing is shortened to «y 12 más». */
export function reportText(r, title) {
  const d = describeProject(r);
  const block = (name, lines) => (lines.length ? [name, ...lines.map((x) => `- ${x}`), ''] : []);
  return [
    `Importación de «${title}»`, d.head, '',
    ...block('Qué entró', d.came), ...block('Qué cambió', d.changed), ...block('Qué falta', d.missing),
    ...block('Pistas', d.tracks.map((t) => `${t.name}: ${t.was ? `era ${t.was}, ` : ''}ahora ${t.now}${t.sure ? '' : ' (a ojo)'}`)),
    ...block('Archivos de audio', r.files.map((f) => `${f.path}: ${f.found ? 'colocado' : 'falta'}${f.bars.length ? `; compases ${f.bars.join(', ')}` : ''}`)),
    ...block('Efectos', r.effects.map((e) => (e.at ? `${e.name} (${e.at})` : e.name))),
    ...block('Automatizaciones que no entran', r.unmoved),
    ...block('Canales sin notas', r.silent),
    ...block('Patrones sin sitio', r.unusedPatterns),
    ...block('Clips sin pista libre', r.crushedAt.map((x) => `${x.name}, compás ${x.bar}`)),
  ].join('\r\n');
}
