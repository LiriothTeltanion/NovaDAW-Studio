// What leaves the app: mix, stems, MIDI, the package for another DAW and the lyric sheet.
import { encodeWav } from './audio/wav.js';
import { encodeSound, FORMATS } from './audio/formats.js';
import { renderProject, renderStems } from './audio/sequencer.js';
import { measureLoudness } from './audio/loudness.js';
import { coverBytes, coverFile, songTags } from './cover/output.js';
import { dawProjectXml } from './dawproject.js';
import { arrangedNotes, projectToMidi } from './midifile.js';
import { reaperProject } from './export-reaper.js';
import { chordSheet } from './chords.js';
import { lyricText, songSteps, STEPS_PER_BAR } from './project.js';
import { KEY_LETTERS, keyLabel, MODES } from './theory.js';
import { slug } from './util.js';
import { makeZip } from './zip.js';

const channelsOf = (b) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));

export const fileBase = (p) => `${slug(p.name)}-${p.bpm}bpm-${KEY_LETTERS[p.key].replace('#', 's')}${MODES[p.mode].steps.includes(3) ? 'm' : ''}`;

/** Formats of the final mix: [id, name, what it is for]. */
export const MIX_FORMATS = FORMATS;

export async function exportMix(p, { range, mode, bits, buffers, onProgress, format = 'wav', rate = 48000, kbps = 320 }) {
  const audio = await renderProject(p, { mode, range, buffers, onProgress: (x) => onProgress?.(format === 'wav' ? x : x * 0.7) });
  const channels = channelsOf(audio);
  const report = measureLoudness(channels, audio.sampleRate);
  // MP3 and the light file always say whose they are; the rest, when the song has a cover.
  const tags = p.cover || format === 'mp3' || format === 'light' ? { ...songTags(p), picture: await coverBytes(p, format === 'light' ? 800 : 1400) } : null;
  const file = await encodeSound(channels, audio.sampleRate, { format, bits, rate, kbps, tags, onProgress: (x) => onProgress?.(0.7 + x * 0.3) });
  return { ...file, report, seconds: audio.duration, audio };
}

/** Plain reading of the measurement, with one suggestion. */
export function mixAdvice({ lufs, peakDb }) {
  if (peakDb > -0.1) return 'El pico roza el máximo: activa el limitador o baja el volumen del máster.';
  if (lufs < -18) return 'Suena baja. Sube «Empuje» en el máster del mezclador.';
  if (lufs > -8) return 'Va muy apretada. Baja «Empuje» para recuperar golpe.';
  return 'Nivel sano para compartirla. Las plataformas ajustan el volumen al reproducir.';
}

const bar = (step) => Math.floor(step / STEPS_PER_BAR) + 1;
/** Chords of each section, bar by bar («%»: the chord goes on). */
function chordLines(p) {
  const sheet = chordSheet(p);
  return sheet.length ? ['ACORDES (compás)', ...sheet.map((s) => `  ${String(s.bar).padStart(3)}  ${s.label}  ${s.text}`), ''] : [];
}
/** The words and, when the song has a chord lane, its chords underneath. */
export const lyricSheet = (p) => [lyricText(p), chordLines(p).join('\n').trimEnd()].filter(Boolean).join('\n\n');

function readme(p, stems) {
  return [
    p.name, '='.repeat(p.name.length), '',
    `Tempo: ${p.bpm} BPM, 4/4`, `Tonalidad: ${keyLabel(p.key)}, ${MODES[p.mode].name}`, 'Audio: 48 kHz, 24 bits', '',
    'SECCIONES (compás)', ...p.sections.map((s) => `  ${String(bar(s.start)).padStart(3)}  ${s.label}`), '',
    ...chordLines(p),
    'PISTAS', ...stems.map((s, i) => `  ${String(i + 1).padStart(2, '0')}  ${s.track.name}`), '',
    'FL STUDIO', `  1. Pon el proyecto a ${p.bpm} BPM.`, '  2. Arrastra los WAV de «pistas» a la Playlist, todos en el compás 1.', '  3. Para rehacer un sonido con tus plugins, usa File > Import > MIDI file con cancion.mid.', '',
    'CUBASE', `  1. Proyecto nuevo a 48 kHz y ${p.bpm} BPM.`, '  2. Archivo > Importar > Archivo de audio, una pista por archivo, al inicio del proyecto.', '  3. Archivo > Importar > Archivo MIDI con cancion.mid: trae notas, marcadores y letra.', '',
    'Todos los WAV empiezan en el mismo punto y duran lo mismo, así que encajan solos.',
    'Llevan sus efectos y su volumen, pero no el compresor ni el limitador del máster. «mezcla.wav» sí los lleva y sirve de referencia.', '',
  ].join('\r\n');
}

export async function exportStems(p, { range, buffers, onProgress, format = 'wav', bits = 24, rate = 48000, kbps = 320 }) {
  const stems = await renderStems(p, { mode: 'song', range, buffers, onProgress: (x) => onProgress?.(format === 'wav' ? x : x * 0.6) });
  const out = [];
  for (const [i, s] of stems.entries()) {
    const file = await encodeSound(channelsOf(s.buffer), s.buffer.sampleRate, { format, bits, rate, kbps, normalize: false, onProgress: (x) => format !== 'wav' && onProgress?.(0.6 + (0.4 * (i + x)) / stems.length) });
    out.push({ track: s.track, name: `${String(i + 1).padStart(2, '0')}-${slug(s.track.name)}.${file.ext}`, data: file.bytes });
  }
  return out;
}

/** One .dawproject file: tempo, sections, notes and every track as audio already in its place. */
export async function exportDawProject(p, { buffers, onProgress, version }) {
  const stems = await renderStems(p, { mode: 'song', buffers, onProgress: (x) => onProgress(x * 0.95) });
  const files = stems.map((s, i) => ({ track: s.track, name: `${String(i + 1).padStart(2, '0')}-${slug(s.track.name)}.wav`, seconds: s.buffer.duration, sampleRate: s.buffer.sampleRate, channels: s.buffer.numberOfChannels }));
  const { project, metadata } = dawProjectXml(p, files, { version });
  return { stems: stems.length, blob: makeZip([
    { name: 'project.xml', data: project },
    { name: 'metadata.xml', data: metadata },
    ...files.map((f, i) => ({ name: `audio/${f.name}`, data: encodeWav(channelsOf(stems[i].buffer), f.sampleRate, { bitDepth: 24, normalize: false }) })),
  ]) };
}

/** A folder for REAPER, in a zip: the project and every track as audio next to it. */
export async function exportReaper(p, { buffers, onProgress }) {
  const stems = await renderStems(p, { mode: 'song', buffers, onProgress: (x) => onProgress(x * 0.7) });
  const files = [];
  // FLAC: REAPER plays it as it is, nothing is lost and it takes a fraction of the space.
  for (const [i, s] of stems.entries()) {
    const { bytes } = await encodeSound(channelsOf(s.buffer), s.buffer.sampleRate, { format: 'flac', bits: 24, normalize: false, onProgress: (x) => onProgress(0.7 + (0.28 * (i + x)) / stems.length) });
    files.push({ track: s.track, name: `${String(i + 1).padStart(2, '0')}-${slug(s.track.name)}.flac`, seconds: s.buffer.duration, bytes });
  }
  return { stems: stems.length, blob: makeZip([{ name: `${slug(p.name)}.rpp`, data: reaperProject(p, files) }, ...files.map((f) => ({ name: `audio/${f.name}`, data: f.bytes }))]) };
}

/** One MIDI file for each track, in a zip. */
export function exportMidiTracks(p) {
  const files = p.tracks.filter((t) => t.type !== 'audio' && arrangedNotes(p, t).length).map((t, i) => ({ name: `${String(i + 1).padStart(2, '0')}-${slug(t.name)}.mid`, data: projectToMidi(p, songSteps(p), { only: t }) }));
  return { count: files.length, blob: makeZip(files) };
}

/** Everything another DAW needs, in one zip. */
export async function exportPackage(p, { buffers, onProgress }) {
  const stems = await exportStems(p, { buffers, onProgress: (x) => onProgress(x * 0.6) });
  const mix = await exportMix(p, { mode: 'song', bits: 24, buffers, onProgress: (x) => onProgress(0.6 + x * 0.4) });
  const files = [
    { name: 'leeme.txt', data: `\ufeff${readme(p, stems)}` },
    { name: 'cancion.mid', data: projectToMidi(p, songSteps(p)) },
    { name: 'mezcla.wav', data: mix.bytes },
    ...stems.map((s) => ({ name: `pistas/${s.name}`, data: s.data })),
  ];
  if (p.cover) files.push({ name: 'portada.jpg', data: new Uint8Array(await (await coverFile(p.cover, 'classic')).arrayBuffer()) });
  const words = lyricSheet(p);
  if (words) files.push({ name: 'letra.txt', data: `\ufeff${words.replace(/\n/g, '\r\n')}` });
  return { blob: makeZip(files), stems: stems.length, report: mix.report };
}
