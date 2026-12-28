// The door for every file of music that is not sound: it looks inside, unpacks what is packed and hands it to its reader.
import { ImportError, MAX_FILE } from './neutral.js';
import { parseProject } from './index.js';
import { parseAls } from './als.js';
import { parseDawProject } from './dawproject.js';
import { parseMusicXml } from './musicxml.js';
import { parseRpp } from './rpp.js';
import { parseXml, textOf } from './xml.js';
import { parseMidi } from '../midifile.js';
import { gunzip, unzip } from '../zip.js';

/** Names each program gives to its projects, and to the ones we can only explain. */
export const PROJECT_ACCEPT = '.flp,.cpr,.als,.rpp,.dawproject,.musicxml,.mxl,.xml,.zip';
const OPENS = /\.(flp|cpr|als|rpp|rpp-bak|dawproject|musicxml|mxl|xml|zip)$/i;
const HELP = {
  logicx: 'Es un proyecto de Logic Pro, que solo Logic abre. Desde Logic: Archivo > Exportar > Selección como archivo MIDI, y Exportar > Todas las pistas como archivos de audio.',
  band: 'Es un proyecto de GarageBand, que solo Apple abre. Comparte la canción como audio, o ábrela en Logic y expórtala como MIDI y AIFF.',
  ptx: 'Es una sesión de Pro Tools, que solo Pro Tools abre. Desde Pro Tools: Archivo > Exportar > MIDI, y Seleccionar todo > Consolidar para sacar las pistas en WAV.',
  ptf: 'Es una sesión antigua de Pro Tools. Expórtala desde Pro Tools como MIDI y WAV.',
  song: 'Es un proyecto de Studio One. Desde Studio One: Archivo > Guardar como > DAWproject, y abre aquí ese archivo.',
  bwproject: 'Es un proyecto de Bitwig Studio. Desde Bitwig: Archivo > Exportar proyecto (DAWproject), y abre aquí ese archivo.',
  reason: 'Es un proyecto de Reason. Desde Reason: Archivo > Exportar archivo MIDI, y Rebotar canales del mezclador para el audio.',
  npr: 'Es un proyecto de Nuendo. Desde Nuendo: Archivo > Exportar > DAWproject.',
  aaf: 'Los AAF no entran todavía. Pide la sesión como DAWproject, o las pistas en WAV.',
  omf: 'Los OMF no entran todavía. Pide la sesión como DAWproject, o las pistas en WAV.',
  mscz: 'Es una partitura de MuseScore. Desde MuseScore: Archivo > Exportar > MusicXML.',
  sib: 'Es una partitura de Sibelius. Expórtala como MusicXML.', gp: 'Es una tablatura de Guitar Pro. Expórtala como MusicXML o MIDI.', gpx: 'Es una tablatura de Guitar Pro. Expórtala como MusicXML o MIDI.', gp5: 'Es una tablatura de Guitar Pro. Expórtala como MusicXML o MIDI.',
};
const endOf = (name) => /\.([\w-]+)$/.exec(name)?.[1].toLowerCase() ?? '';
export const isProjectFile = (f) => OPENS.test(f.name) || Object.hasOwn(HELP, endOf(f.name));
export const PROJECT_NAMES = 'FL Studio (.flp), Cubase (.cpr), Ableton Live (.als), REAPER (.rpp), DAWproject de Bitwig, Studio One y Cubase, y partituras MusicXML';

const mark = (b, n = 4) => String.fromCharCode(...b.subarray(0, n));

/**
 * @param {Uint8Array} bytes @param {string} name
 * @returns {{ song } | { midi }} a neutral song, or music with the shape of a MIDI file
 */
export async function openMusic(bytes, name = '') {
  if (bytes.length > MAX_FILE * 8) throw new ImportError('Ese archivo pesa más de 512 MB.');
  const head = mark(bytes);
  try {
    if (head.startsWith('PK')) return await openPackage(bytes, name);
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) return { song: parseAls(parseXml(textOf(await gunzip(bytes)))) };
    if (head === 'MThd' || (head === 'RIFF' && String.fromCharCode(...bytes.subarray(8, 12)) === 'RMID')) return { midi: parseMidi(bytes) };
    if (/^(FLhd|RIFF|RIF2)$/.test(head)) return { song: parseProject(bytes) };
    const text = textOf(bytes.subarray(0, 4096)).trimStart();
    if (text.startsWith('<REAPER_PROJECT')) return { song: parseRpp(textOf(bytes)) };
    if (text.startsWith('<')) return fromXml(parseXml(textOf(bytes)));
  } catch (err) {
    if (err instanceof ImportError || /MIDI/.test(err.message)) throw err;
    throw new ImportError('Ese archivo tiene una parte que no sé leer o está dañado. No se abrió nada.');
  }
  throw new ImportError(HELP[endOf(name)] ?? `No reconozco ese archivo. Aquí se abren proyectos de ${PROJECT_NAMES}.`);
}

function fromXml(root, files) {
  if (root.name === 'Ableton') return { song: parseAls(root) };
  if (root.name === 'Project') return { song: parseDawProject(root, files) };
  return { midi: parseMusicXml(root) };
}

async function openPackage(bytes, name) {
  if (HELP[endOf(name)]) throw new ImportError(HELP[endOf(name)]);
  const files = await unzip(bytes);
  if (files.has('project.xml')) return fromXml(parseXml(textOf(await files.get('project.xml')())), files);
  if (files.has('META-INF/container.xml')) {
    const box = parseXml(textOf(await files.get('META-INF/container.xml')()));
    const main = [...box.deep('rootfile')][0]?.at['full-path'];
    if (files.has(main)) return fromXml(parseXml(textOf(await files.get(main)())));
  }
  // A folder somebody zipped: the project inside, and the sounds next to it.
  const inside = [...files.keys()].filter((n) => !/(^|\/)(__MACOSX|Backup)\//i.test(n) && /\.(flp|cpr|als|rpp|dawproject|musicxml|mxl|midi?)$/i.test(n)).sort((a, b) => a.split('/').length - b.split('/').length)[0];
  if (!inside) throw new ImportError('En ese .zip no hay ningún proyecto que pueda abrir. Si son pistas de audio, descomprímelo y suéltalas en la línea de tiempo.');
  const found = await openMusic(await files.get(inside)(), inside);
  if (found.song) found.song.media = new Map([...files].filter(([n]) => /\.(wav|aiff?|flac|mp3|ogg|opus|m4a)$/i.test(n)));
  return found;
}
