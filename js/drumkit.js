// The whole drum kit of a song seen as one instrument: ready styles, microphones and the kits a user keeps.
// Everything lands in fields every drum track already has, so a styled song opens anywhere.
import { libraryEntry } from './library/bank.js';
import { defaultFx, DRUM_MORE_SPEC, DRUM_SPEC, drumTracks, MIC_MORE_SPEC, MIC_SPEC } from './project.js';
import { clamp, uid } from './util.js';

export const MICS = ['cerca', 'aire', 'sala'];
export const MIC_NAMES = { cerca: 'Cercanos', aire: 'Aéreos', sala: 'Sala', simulada: 'Sala simulada' };
/** Every setting a microphone has, for the controls that change them. */
export const MICS_SPEC = { ...MIC_SPEC, ...MIC_MORE_SPEC };
/** Settings that a song only holds when it uses them. */
const RARE = [...Object.keys(MIC_MORE_SPEC), ...Object.keys(DRUM_MORE_SPEC)];
const MIC_DEFAULTS = Object.fromEntries(MICS.map((m) => [m, MIC_SPEC[m][2]]));

/** Order in which the drums of a kit are filled when a song has several toms. */
const TOM_ORDER = ['tom', 'tom-medio', 'tom-suelo', 'tom-hondo'];

// ---------- what each track plays ----------

export const pieceOf = (t) => t.drumParams.piece ?? t.kind;
/** 'recorded' (a kit of the library), 'own' (a sample of the user) or 'synth'. The engine decides in this order. */
export const sourceOf = (t) => (t.drumParams.kit ? 'recorded' : t.drumParams.sample ? 'own' : 'synth');
/** Microphones that were really recorded for the kit of a track: none for synthesized sounds. */
export const micsOf = (t) => (t.drumParams.kit ? libraryEntry(t.drumParams.kit)?.mics ?? [] : []);
/** Pieces without room microphones inside kits that do have them. */
export const NO_ROOM = { 'bateria-marcha': ['kick'] };
export const roomRecorded = (kit, piece) => Boolean(libraryEntry(kit)?.mics?.includes('sala')) && !NO_ROOM[kit]?.includes(piece);
/** Microphones to place around a recorded kit. What nobody recorded in the room gets a room worked out by the app. */
export const movableMics = (t) => { const own = micsOf(t); return own.length ? MICS.filter((m) => own.includes(m) || m === 'sala') : []; };
/** Setting that holds the level of a microphone: a simulated room never takes the place of a recorded one. */
export const micField = (t, mic) => (mic === 'sala' && t.drumParams.kit && !roomRecorded(t.drumParams.kit, pieceOf(t)) ? 'simulada' : mic);
export const micLevelOf = (t, mic) => { const k = micField(t, mic); return t.drumParams[k] ?? (k === 'simulada' ? 0 : MIC_DEFAULTS[k]); };
/** 'sala' (recorded), 'simulada', 'mixta' (some of each) or null: what stands behind the room microphone of some tracks. */
export function roomKind(tracks) {
  const all = new Set(tracks.filter((t) => t.drumParams.kit).map((t) => micField(t, 'sala')));
  return all.size > 1 ? 'mixta' : [...all][0] ?? null;
}
/** Give a drum a recorded kit chosen by hand: its microphones where they stood, and a room even if nobody recorded one. */
export function putKit(d, kind, kit, piece) {
  Object.assign(d, { kit, sample: null, ...Object.fromEntries(MICS.map((m) => [m, d[m] ?? MIC_DEFAULTS[m]])) });
  delete d.piece;
  if (piece !== kind) d.piece = piece;
  if (roomRecorded(kit, piece)) delete d.simulada;
  else d.simulada ??= MIC_DEFAULTS.sala;
}

/** Piece of a recorded kit that does the job of a kind of drum, or null. */
export function pieceFor(kit, kind, nth = 0) {
  const pieces = libraryEntry(kit)?.pieces;
  if (!pieces) return null;
  if (kind === 'tom') {
    const toms = TOM_ORDER.filter((id) => pieces[id]);
    if (toms.length) return toms[Math.min(nth, toms.length - 1)];
  }
  return pieces[kind] ? kind : Object.keys(pieces).find((id) => pieces[id].kind === kind) ?? null;
}

/** Position of a track among the ones of its kind, highest tom first. */
export function rankOf(tracks, t) {
  const same = tracks.filter((x) => x.kind === t.kind);
  if (t.kind !== 'tom') return same.indexOf(t);
  const depth = (x) => TOM_ORDER.indexOf(pieceOf(x)) * 100 - x.drumParams.tune;
  return [...same].sort((a, b) => depth(a) - depth(b)).indexOf(t);
}

// ---------- microphones ----------

export const MIC_MAX = MIC_SPEC.cerca[1];
/** How far a microphone stands (0 touching, 1 out of the picture) for a level, and back. Nearer is louder. */
export const micDistance = (level) => 1 - clamp(level, 0, MIC_MAX, 0) / MIC_MAX;
export const micLevel = (distance) => Math.round((1 - clamp(distance, 0, 1, 0)) * MIC_MAX * 100) / 100;

/** Average level of one microphone over the tracks that have it; null when none does. */
export function micMean(tracks, mic) {
  const own = tracks.filter((t) => movableMics(t).includes(mic));
  return own.length ? own.reduce((sum, t) => sum + micLevelOf(t, mic), 0) / own.length : null;
}
/** Move a microphone for several pieces at once: each one keeps its difference with the others. */
export function moveMic(tracks, mic, level) {
  const now = micMean(tracks, mic);
  if (now === null) return;
  const by = level - now;
  for (const t of tracks) if (movableMics(t).includes(mic)) t.drumParams[micField(t, mic)] = clamp(micLevelOf(t, mic) + by, 0, MIC_MAX, level);
}

/** How far to the side a microphone stands: -1 left, 0 where it was recorded, 1 right. */
export const sideField = (mic) => `${mic}Lado`;
export function sideMean(tracks, mic) {
  const own = tracks.filter((t) => movableMics(t).includes(mic));
  return own.length ? own.reduce((sum, t) => sum + (t.drumParams[sideField(mic)] ?? 0), 0) / own.length : null;
}
/** Same as `moveMic`, sideways. The middle leaves no trace in the song. */
export function moveSide(tracks, mic, side) {
  const now = sideMean(tracks, mic);
  if (now === null) return;
  const key = sideField(mic);
  for (const t of tracks) {
    if (!movableMics(t).includes(mic)) continue;
    const to = Math.round(clamp((t.drumParams[key] ?? 0) + side - now, -1, 1, 0) * 1000) / 1000;
    if (to) t.drumParams[key] = to;
    else delete t.drumParams[key];
  }
}

// ---------- styles ----------

const S = 'bateria-estudio';
const O = 'bateria-oxido';
const W = 'bateria-salvaje';
const B = 'bateria-marcha';
const F = 'bateria-forja';
const C = 'bateria-cripta';
const L = 'percusion-latina';
const P = 'palmadas';
/** Kits that lend a piece to the ones that never recorded it, in order. */
export const LENDERS = [L, P];

/**
 * all: settings of every piece · pieces: what changes in one of them.
 * Keys: kit, piece, model, tune, decay, tone, drive, cerca, aire, sala, simulada (the room of what was recorded without one), time, force (human), vivo, ataque, fondo, sangrado, aplaste, corte (see DRUM_MORE_SPEC), reverb, comp, crush, cut (low-pass).
 * A kind that a kit never recorded takes `rest`: another kit or a synthesized model.
 */
export const KIT_STYLES = [
  { id: 'natural', name: 'Estudio natural', art: 'kit-estudio', color: '#e0a15f', desc: 'La batería tal como sonó en la sala: abierta, viva y sin maquillaje.',
    all: { kit: S, cerca: 1, aire: 0.8, sala: 0.4, comp: 0.1, time: 5, force: 0.14 } },
  { id: 'calida', name: 'Cálida de los sesenta', art: 'kit-vintage', color: '#d8b98a', desc: 'Pocos micros y lejos, cinta que redondea los golpes y platos suaves.',
    all: { kit: S, cerca: 0.45, aire: 1.15, sala: 0.7, tone: 0.32, drive: 0.14, comp: 0.35, time: 7, force: 0.2 }, pieces: { kick: { tune: 2, decay: 1.2 }, snare: { tune: 1, decay: 1.1 } } },
  { id: 'seca', name: 'Seca de los setenta', art: 'kit-vintage', color: '#c98a4b', desc: 'Parches con trapos: golpes cortos, pegados a la oreja y sin sala.',
    all: { kit: S, cerca: 1.2, aire: 0.3, sala: 0, decay: 0.5, tone: 0.42, comp: 0.45, time: 5, force: 0.16 }, pieces: { snare: { piece: 'caja-apagada', tune: -2 }, clap: { kit: P, piece: 'palma-sola' }, kick: { tune: -1, decay: 0.45 }, ride: { decay: 0.9 }, crash: { decay: 0.8 } } },
  { id: 'arena', name: 'Rock de estadio', art: 'kit-estudio', color: '#ff9b54', desc: 'Bombo de 24 pulgadas, caja enorme y una cola que llena el recinto.',
    all: { kit: O, cerca: 1, aire: 1.1, simulada: 0.7, comp: 0.45, reverb: 0.3, decay: 1.25, time: 4, force: 0.1 }, pieces: { kick: { reverb: 0.1, tone: 0.62 }, snare: { reverb: 0.42, piece: 'rimshot', tune: -1 }, tom: { reverb: 0.4, tune: -1 }, hat: { reverb: 0.12, decay: 1 } } },
  { id: 'metal', name: 'Metal moderno', art: 'kit-metal', color: '#ff4d5e', desc: 'Bombo con pegada de clic, caja que corta y todo muy apretado.',
    all: { kit: O, cerca: 1.35, aire: 0.6, simulada: 0.15, comp: 0.65, tone: 0.62, reverb: 0.08, time: 2, force: 0.06 }, pieces: { clap: { kit: P, piece: 'palmas-capas' }, kick: { simulada: 0, tone: 0.95, decay: 0.55, tune: 1, drive: 0.18, reverb: 0 }, snare: { piece: 'rimshot', tune: 2, decay: 0.85, drive: 0.12, reverb: 0.18 }, tom: { tone: 0.75, decay: 0.8 } } },
  { id: 'blast', name: 'Blast sin freno', art: 'kit-metal', color: '#d13b6b', desc: 'Golpes cortísimos y afinados arriba para que cada nota se oiga a toda velocidad.',
    all: { kit: W, cerca: 1.4, aire: 0.45, comp: 0.75, tone: 0.7, decay: 0.5, time: 2, force: 0.05 }, pieces: { kick: { tone: 1, decay: 0.38, tune: 3, drive: 0.1 }, snare: { piece: 'caja-aguda', tune: 3, decay: 0.55 }, ride: { piece: 'campana-ride', decay: 0.7 }, crash: { decay: 1 } } },
  { id: 'niebla', name: 'Blackgaze de niebla', art: 'kit-estudio', color: '#b9a7ff', desc: 'Ráfagas que se funden con la sala: caja ancha, platos abiertos y una habitación entera comprimida detrás.',
    all: { kit: S, cerca: 0.95, aire: 1.1, sala: 0.5, comp: 0.3, reverb: 0.16, tone: 0.54, time: 3, force: 0.09, vivo: 1, sangrado: 0.6, aplaste: 0.8 },
    pieces: { kick: { ataque: 0.45, fondo: 0.3, aplaste: 0.25, reverb: 0.03, decay: 0.8, tone: 0.66 }, snare: { ataque: 0.3, fondo: 0.35, aplaste: 1, reverb: 0.26 }, tom: { fondo: 0.3 }, hat: { aplaste: 0.4 }, ride: { aplaste: 0.55 }, crash: { aplaste: 0.9, decay: 1.3 } } },
  { id: 'derrumbe', name: 'Metalcore de derrumbe', art: 'kit-metal', color: '#ff6a3d', desc: 'Bombo que pisa el pecho, caja con capa propia y sala cortada para que los parones dejen un hueco.',
    all: { kit: O, cerca: 1.3, aire: 0.7, comp: 0.5, tone: 0.6, reverb: 0.05, time: 1, force: 0.05, vivo: 0.8, sangrado: 0.35, aplaste: 0.55, corte: 0.55 },
    pieces: { clap: { kit: P, piece: 'palmas-capas', corte: 0 }, kick: { ataque: 0.75, fondo: 0.55, aplaste: 0, sangrado: 0.2, decay: 0.6, tone: 0.82, reverb: 0 }, snare: { piece: 'rimshot', tune: 1, ataque: 0.55, fondo: 0.6, aplaste: 0.9, reverb: 0.14 }, tom: { ataque: 0.35, fondo: 0.5, tune: -2 }, ride: { corte: 0 }, crash: { corte: 0 }, openhat: { corte: 0 } } },
  { id: 'cripta', name: 'Black metal de cripta', art: 'kit-metal', color: '#8fa3b8', desc: 'Cruda y fría: platos por delante, caja abierta y toda la sala de piedra encima.',
    all: { kit: C, cerca: 0.85, aire: 1.25, sala: 0.85, comp: 0.35, tone: 0.58, time: 3, force: 0.08, vivo: 1, sangrado: 0.5, aplaste: 0.5 },
    pieces: { clap: { kit: P, piece: 'palma-sola' }, kick: { ataque: 0.35, decay: 0.75, tone: 0.72, aplaste: 0.15, sala: 0.5 }, snare: { ataque: 0.25, tune: 1, aplaste: 0.7, reverb: 0.12 }, tom: { sala: 1 }, crash: { decay: 1.2, aplaste: 0.6 } } },
  { id: 'ventisca', name: 'Ventisca de doble bombo', art: 'kit-metal', color: '#c7dcff', desc: 'Para blast beats a toda velocidad: cada bombo se entiende y la caja no se ahoga.',
    all: { kit: C, cerca: 1.3, aire: 0.7, sala: 0.25, comp: 0.6, tone: 0.64, decay: 0.7, time: 2, force: 0.05, vivo: 0.8 },
    pieces: { clap: { kit: P, piece: 'palma-sola' }, kick: { ataque: 0.7, decay: 0.45, tone: 0.92, tune: 1, sala: 0 }, snare: { piece: 'rimshot', ataque: 0.4, decay: 0.7, tune: 1 }, ride: { piece: 'campana-ride', decay: 0.9 }, crash: { decay: 1.1 }, openhat: { decay: 0.8 } } },
  { id: 'forja', name: 'Metalcore de forja', art: 'kit-metal', color: '#ff8a3d', desc: 'Doble bombo grabado con dieciséis micros, caja gorda y chinas para los parones.',
    all: { kit: F, cerca: 1.3, aire: 0.75, sala: 0.35, comp: 0.5, tone: 0.6, time: 1, force: 0.05, vivo: 0.8, aplaste: 0.5, corte: 0.35 },
    pieces: { clap: { kit: P, piece: 'palmas-capas', corte: 0 }, rim: { kit: S }, kick: { ataque: 0.7, fondo: 0.5, aplaste: 0, corte: 0, decay: 0.65, tone: 0.84, sala: 0.1 }, snare: { ataque: 0.45, fondo: 0.55, aplaste: 0.8, reverb: 0.12, tune: -1 }, tom: { ataque: 0.3, fondo: 0.5 }, ride: { corte: 0 }, crash: { corte: 0, decay: 1.15 } } },
  { id: 'cordillera', name: 'Post-metal de cordillera', art: 'kit-estudio', color: '#9fb7a0', desc: 'Golpes enormes con mucho aire alrededor: la sala respira entre nota y nota.',
    all: { kit: F, cerca: 0.9, aire: 1.05, sala: 1.1, comp: 0.35, reverb: 0.24, decay: 1.25, time: 5, force: 0.12, vivo: 1, sangrado: 0.5, aplaste: 0.9 },
    pieces: { clap: { kit: P, piece: 'palmas-capas' }, rim: { kit: S }, kick: { fondo: 0.5, aplaste: 0.4, reverb: 0.08, tune: -1 }, snare: { fondo: 0.5, tune: -2, reverb: 0.34, aplaste: 1.1 }, tom: { fondo: 0.6, tune: -2, reverb: 0.3 }, crash: { decay: 1.6, reverb: 0.3 } } },
  { id: 'shoegaze', name: 'Shoegaze de terciopelo', art: 'kit-vintage', color: '#ff9ecb', desc: 'Lejana y borrosa, con cinta y platos que se deshacen en la niebla.',
    all: { kit: S, cerca: 0.55, aire: 1.2, sala: 1, comp: 0.45, reverb: 0.36, tone: 0.42, drive: 0.12, decay: 1.15, time: 6, force: 0.12, vivo: 1, sangrado: 0.6, aplaste: 0.7 },
    pieces: { kick: { reverb: 0.1, fondo: 0.3 }, snare: { reverb: 0.5, tune: -1 }, hat: { tone: 0.36 }, crash: { decay: 1.7, tone: 0.4, reverb: 0.45 } } },
  { id: 'noventas', name: 'Alternativo de los noventa', art: 'kit-estudio', color: '#d6c26a', desc: 'Caja afinada abajo, sala pequeña aplastada y ganas de romper algo en el estribillo.',
    all: { kit: O, cerca: 1, aire: 0.95, simulada: 0.6, comp: 0.4, drive: 0.1, time: 5, force: 0.12, vivo: 1, sangrado: 0.5, aplaste: 0.8 },
    pieces: { clap: { kit: P, piece: 'palma-sola' }, kick: { fondo: 0.4, aplaste: 0.2 }, snare: { piece: 'rimshot', tune: -3, fondo: 0.5, aplaste: 1 }, hat: { aplaste: 0.5 }, crash: { decay: 1.2 } } },
  { id: 'altpop', name: 'Pop alternativo de cristal', art: 'kit-electro', color: '#9be8ff', desc: 'Bombo redondo, palmadas de capas y charles diminutos: moderno, limpio y con hueco para la voz.',
    all: { model: 'trap', comp: 0.3, time: 2, force: 0.08 }, pieces: { kick: { model: 'trap', tune: -1, decay: 1.2, drive: 0.12 }, snare: { kit: S, piece: 'rimshot', cerca: 1.1, aire: 0.3, sala: 0.15, decay: 0.6, reverb: 0.14 }, clap: { kit: P, piece: 'palmas-capas', reverb: 0.16 }, rim: { kit: P, piece: 'chasquido', reverb: 0.2 }, hat: { decay: 0.6, tone: 0.7 }, crash: { kit: S, aire: 0.9, sala: 0.6, reverb: 0.3 }, tom: { tune: -3, reverb: 0.2 }, perc: { kit: L, reverb: 0.12 } } },
  { id: 'autopista', name: 'Synthwave de autopista', art: 'kit-electro', color: '#ff5fd2', desc: 'Batería de verdad con la sala cerrada de golpe: la caja enorme y seca de una noche de neón.',
    all: { kit: S, cerca: 1, aire: 0.55, sala: 0, comp: 0.35, tone: 0.58, time: 0, force: 0.04, vivo: 0.5, aplaste: 0.5, corte: 0.6 },
    pieces: { kick: { ataque: 0.35, fondo: 0.5, aplaste: 0.2, decay: 0.75 }, snare: { ataque: 0.35, fondo: 0.6, aplaste: 1.4, corte: 0.45, tune: -2, reverb: 0.16 }, tom: { ataque: 0.2, fondo: 0.7, aplaste: 1.3, corte: 0.3, tune: -3, reverb: 0.14 }, clap: { reverb: 0.2 }, ride: { aplaste: 0.2, corte: 0 }, crash: { aplaste: 0.3, corte: 0, decay: 1.2 } } },
  { id: 'perreo', name: 'Reguetón con cuero', art: 'kit-latino', color: '#ffcf4d', desc: 'El dembow sobre bombo de máquina con fondo extra, caja seca con dos capas y percusión latina que no se repite.',
    all: { kit: null, model: 'urbano', decay: 0.85, tone: 0.56, comp: 0.25, vivo: 0.6 },
    pieces: { kick: { fondo: 0.45, ataque: 0.25, drive: 0.14, tone: 0.4, tune: -1 }, snare: { kit: S, piece: 'caja-apagada', tune: 3, decay: 0.5, cerca: 1.1, aire: 0.35, sala: 0, ataque: 0.4, fondo: 0.25, aplaste: 0.35, corte: 0.8 }, rim: { kit: L, piece: 'bloque-alto', tune: 2 }, perc: { kit: L, piece: 'cabasa' }, cowbell: { kit: L, piece: 'cowbell' }, tom: { kit: L, piece: 'timbal-alto', aplaste: 0.3 }, hat: { decay: 0.6 } } },
  { id: 'garage', name: 'Garage sucio', art: 'kit-metal', color: '#b7c04a', desc: 'Bombo roto, caja con mugre y saturación: ensayo a las tres de la mañana.',
    all: { kit: W, cerca: 0.9, aire: 1.3, simulada: 0.6, drive: 0.35, comp: 0.55, tone: 0.46, time: 8, force: 0.18 }, pieces: { kick: { piece: 'bombo-roto' } } },
  { id: 'jazz', name: 'Jazz con escobillas', art: 'kit-vintage', color: '#7fb0a5', desc: 'Golpes de escobilla grabados, con la sala abierta. Los barridos sobre el parche no están en la biblioteca.',
    all: { kit: B, cerca: 0.7, sala: 0.95, tone: 0.46, time: 9, force: 0.26 }, pieces: { clap: { kit: P, piece: 'chasquido' }, kick: { cerca: 0.5, tune: 3, decay: 0.8 }, ride: { cerca: 1 }, snare: { tune: 1 } } },
  { id: 'lofi', name: 'Lo-fi de cinta', art: 'kit-vintage', color: '#b79a7a', desc: 'Grabada de verdad y pasada por un muestreador viejo: opaca, corta y con grano.',
    all: { kit: S, cerca: 0.8, aire: 0.5, sala: 0.6, tune: -2, tone: 0.3, drive: 0.22, crush: 0.3, cut: 5200, comp: 0.4, decay: 0.75, time: 12, force: 0.24 }, pieces: { clap: { kit: P, piece: 'chasquido' }, kick: { crush: 0.15, cut: 3200 } } },
  { id: 'trap', name: 'Trap sobre grabada', art: 'kit-electro', color: '#a06bff', desc: 'Bombo y palmada de máquina con caja y platos de verdad, agudos y cortos.',
    all: { kit: W, cerca: 1.2, aire: 0.4, tune: 4, decay: 0.45, tone: 0.7, comp: 0.3, time: 0, force: 0.05, model: 'trap' }, pieces: { kick: { kit: null, tune: 0, decay: 1.2, tone: 0.45, drive: 0.2 }, clap: { tune: 0, decay: 1, reverb: 0.12 }, snare: { piece: 'caja-aguda', decay: 0.6, reverb: 0.1 } }, rest: 'trap' },
  { id: 'reggaeton', name: 'Reguetón', art: 'kit-electro', color: '#ff7ac6', desc: 'Bombo redondo de máquina y la caja seca del dembow, con percusión latina grabada.',
    all: { kit: null, model: 'urbano', decay: 0.9, tone: 0.55, comp: 0.3 }, pieces: { kick: { drive: 0.12, tone: 0.42, tune: -1 }, snare: { decay: 0.7, tune: 2 }, rim: { kit: L, piece: 'bloque-alto', tune: 2 }, perc: { kit: L, piece: 'cabasa' }, cowbell: { kit: L, piece: 'cowbell' }, tom: { kit: L, piece: 'timbal-alto' } } },
  { id: 'latina', name: 'Percusión latina', art: 'kit-latino', color: '#ffb454', desc: 'Congas, timbales, cencerro y semillas grabados. La tumba hace de bombo y el timbal de caja.',
    all: { kit: L, simulada: 0.35, reverb: 0.14, comp: 0.15, time: 7, force: 0.2 }, pieces: { kick: { piece: 'tumba', tune: -5, decay: 1.2 }, snare: { piece: 'timbal-alto' }, clap: { piece: 'conga-apagada' }, rim: { piece: 'rim' }, hat: { piece: 'cabasa' }, openhat: { piece: 'pandereta' }, ride: { piece: 'agogo' }, crash: { piece: 'vibraslap' }, tom: { piece: 'conga' }, perc: { piece: 'perc' }, cowbell: { piece: 'cowbell' } } },
  { id: 'orquestal', name: 'Percusión de cine', art: 'kit-marcial', color: '#c9a24f', desc: 'Bombo de marcha afinado abajo y mucha sala: golpes que suenan a pantalla grande.',
    all: { kit: B, cerca: 0.5, sala: 1.35, reverb: 0.42, tune: -3, decay: 1.7, tone: 0.42, time: 6, force: 0.12 }, pieces: { kick: { cerca: 1.1, tune: -5, decay: 2, drive: 0.1 }, snare: { tune: -2, decay: 1.2 }, crash: { tune: -2, decay: 2.2 } } },
  { id: 'marcial', name: 'Banda de marcha', art: 'kit-marcial', color: '#7ea2e0', desc: 'Caja tensa al borde y bombo claro: redobles que se entienden en la calle.',
    all: { kit: B, cerca: 1.2, sala: 0.6, tune: 3, decay: 0.7, tone: 0.62, comp: 0.2, reverb: 0.08, time: 4, force: 0.1 }, pieces: { kick: { tune: 1, decay: 0.8 }, snare: { piece: 'caja-borde', tune: 4 } } },
  { id: 'ochentas', name: 'Ochentas de neón', art: 'kit-electro', color: '#4fe3ff', desc: 'Máquina de la época con la caja de cola cortada en seco.',
    all: { kit: null, model: 'retro80', tone: 0.58, comp: 0.25, reverb: 0.1 }, pieces: { snare: { reverb: 0.3, decay: 1.25 }, tom: { reverb: 0.32, decay: 1.3 }, clap: { reverb: 0.22 }, kick: { reverb: 0 } } },
  { id: 'techno', name: 'Techno de almacén', art: 'kit-electro', color: '#58ffb0', desc: 'Bombo empujado hasta saturar y platos metálicos que no descansan.',
    all: { kit: null, model: 'club', comp: 0.4, tone: 0.6 }, pieces: { kick: { drive: 0.45, decay: 1.2, tone: 0.35, tune: -1 }, hat: { decay: 0.7 }, openhat: { decay: 0.8, tone: 0.7 }, clap: { reverb: 0.25 }, rim: { reverb: 0.3 }, perc: { reverb: 0.3 } } },
  { id: 'maquina', name: 'Caja de ritmos', art: 'kit-electro', color: '#ff9d5c', desc: 'Circuitos simples y dulces, como las primeras máquinas.',
    all: { kit: null, model: 'analog' }, pieces: { kick: { decay: 1.5, tone: 0.3 }, snare: { decay: 0.85 } } },
  // One kit per genre: from the slaughterhouse to the radio.
  { id: 'death', name: 'Death metal de matadero', art: 'kit-metal', color: '#c2303f', desc: 'Bombos que suenan a máquina de escribir, caja seca y toms que caen como puertas.',
    all: { kit: F, cerca: 1.4, aire: 0.65, sala: 0.12, comp: 0.65, tone: 0.66, decay: 0.75, time: 1, force: 0.05, vivo: 0.8, aplaste: 0.2, corte: 0.6 },
    pieces: { clap: { kit: P, piece: 'palmas-capas', corte: 0 }, rim: { kit: S }, kick: { ataque: 0.95, fondo: 0.4, decay: 0.42, tone: 0.98, tune: 1, sala: 0, aplaste: 0 }, snare: { ataque: 0.5, fondo: 0.35, decay: 0.7, tune: 1, reverb: 0.06 }, tom: { ataque: 0.45, fondo: 0.6, tune: -2 }, ride: { corte: 0 }, crash: { corte: 0 } } },
  { id: 'grindcore', name: 'Grindcore de sótano', art: 'kit-metal', color: '#9b8f3c', desc: 'Grabada en una tarde y a punto de romperse: caja de lata y todo en rojo.',
    all: { kit: W, cerca: 1.1, aire: 1, simulada: 0.35, drive: 0.32, comp: 0.7, tone: 0.6, decay: 0.6, time: 3, force: 0.08, vivo: 1, sangrado: 0.6 },
    pieces: { kick: { ataque: 0.5, decay: 0.45, tone: 0.86 }, snare: { piece: 'caja-aguda', tune: 5, decay: 0.7, drive: 0.4 }, crash: { decay: 1.1 } } },
  { id: 'deathcore', name: 'Deathcore de abismo', art: 'kit-metal', color: '#7a5cff', desc: 'Cada bombo lleva un sub detrás y la caja abre un agujero en el suelo del parón.',
    all: { kit: O, cerca: 1.4, aire: 0.6, comp: 0.6, tone: 0.62, reverb: 0.12, time: 0, force: 0.03, vivo: 0.7, aplaste: 0.6, corte: 0.7 },
    pieces: { clap: { kit: P, piece: 'palmas-capas', corte: 0 }, kick: { ataque: 0.9, fondo: 0.9, aplaste: 0, decay: 0.7, tone: 0.9, reverb: 0 }, snare: { piece: 'rimshot', tune: -2, ataque: 0.5, fondo: 0.8, aplaste: 1.2, reverb: 0.3 }, tom: { ataque: 0.4, fondo: 0.8, tune: -4, reverb: 0.2 }, ride: { corte: 0 }, crash: { corte: 0, decay: 1.2, reverb: 0.15 } } },
  { id: 'thrash', name: 'Thrash de callejón', art: 'kit-metal', color: '#6fc26b', desc: 'Caja alta que ladra, bombo con madera y la sala de un estudio barato de los ochenta.',
    all: { kit: O, cerca: 1.15, aire: 0.8, simulada: 0.3, comp: 0.5, tone: 0.6, decay: 0.8, reverb: 0.1, time: 3, force: 0.08, vivo: 0.9, sangrado: 0.4 },
    pieces: { clap: { kit: P, piece: 'palmas-capas' }, kick: { ataque: 0.55, decay: 0.55, tone: 0.8, tune: 2, reverb: 0 }, snare: { piece: 'rimshot', tune: 4, decay: 0.75, reverb: 0.2 }, tom: { tune: 1, reverb: 0.16 } } },
  { id: 'losa', name: 'Doom de losa', art: 'kit-metal', color: '#8d7a66', desc: 'Afinada en el subsuelo, con platos que tardan medio disco en apagarse.',
    all: { kit: F, cerca: 0.95, aire: 1.1, sala: 1.2, comp: 0.4, tone: 0.44, decay: 1.4, reverb: 0.2, time: 6, force: 0.1, vivo: 1, sangrado: 0.6, aplaste: 0.8 },
    pieces: { clap: { kit: P, piece: 'palmas-capas' }, rim: { kit: S }, kick: { fondo: 0.7, tune: -3, tone: 0.5, reverb: 0.05 }, snare: { fondo: 0.7, tune: -5, aplaste: 1.2, reverb: 0.3 }, tom: { fondo: 0.7, tune: -5 }, crash: { decay: 1.9, tune: -2 }, ride: { tune: -2, decay: 1.4 } } },
  { id: 'precision', name: 'Progresivo de precisión', art: 'kit-metal', color: '#4fd0c0', desc: 'Todo controlado: golpes iguales, sala corta y fantasmas de caja que se entienden.',
    all: { kit: F, cerca: 1.25, aire: 0.75, sala: 0.45, comp: 0.35, tone: 0.6, decay: 0.85, time: 1, force: 0.07, vivo: 0.9, aplaste: 0.4, corte: 0.5 },
    pieces: { clap: { kit: P, piece: 'palma-sola', corte: 0 }, rim: { kit: S }, kick: { ataque: 0.65, fondo: 0.5, decay: 0.55, tone: 0.86, sala: 0.05, aplaste: 0 }, snare: { ataque: 0.35, fondo: 0.45, tune: 2, aplaste: 0.7, reverb: 0.1 }, tom: { ataque: 0.3, fondo: 0.5, tune: -1 }, ride: { corte: 0 }, crash: { corte: 0, decay: 0.9 } } },
  { id: 'aurora', name: 'Black atmosférico de aurora', art: 'kit-metal', color: '#6fe0c8', desc: 'Batería a cien metros, en la nieve: el eco del valle llega antes que el bombo.',
    all: { kit: C, cerca: 0.5, aire: 1.3, sala: 1.3, comp: 0.4, tone: 0.5, reverb: 0.42, decay: 1.2, time: 4, force: 0.1, vivo: 1, sangrado: 0.6, aplaste: 0.6 },
    pieces: { clap: { kit: P, piece: 'palma-sola' }, kick: { ataque: 0.4, tone: 0.7, reverb: 0.12, decay: 0.8 }, snare: { reverb: 0.5, tune: -1, aplaste: 0.9 }, tom: { reverb: 0.5, fondo: 0.4 }, crash: { decay: 1.7, reverb: 0.5 } } },
  { id: 'sinfonico', name: 'Metal sinfónico de catedral', art: 'kit-metal', color: '#e0b45f', desc: 'Doble bombo limpio bajo la orquesta y una caja con nave de piedra.',
    all: { kit: O, cerca: 1.15, aire: 0.8, simulada: 0.3, comp: 0.5, tone: 0.58, reverb: 0.3, time: 2, force: 0.06, vivo: 0.8 },
    pieces: { clap: { kit: P, piece: 'palmas-capas' }, kick: { ataque: 0.7, fondo: 0.4, decay: 0.55, tone: 0.88, reverb: 0.02 }, snare: { piece: 'rimshot', fondo: 0.5, reverb: 0.5, tune: -1 }, tom: { fondo: 0.5, reverb: 0.5, tune: -2 }, crash: { reverb: 0.35, decay: 1.2 } } },
  { id: 'industrial', name: 'Industrial de fundición', art: 'kit-electro', color: '#b0b7c3', desc: 'Batería de verdad pasada por una trituradora: compresión, óxido y bombo de club.',
    all: { kit: O, cerca: 1.2, aire: 0.5, comp: 0.8, drive: 0.4, crush: 0.25, tone: 0.56, decay: 0.7, time: 0, force: 0.03, aplaste: 0.9, corte: 0.8, vivo: 0.5 },
    pieces: { clap: { kit: P, piece: 'palmas-capas', drive: 0.5 }, kick: { fondo: 0.7, ataque: 0.6, aplaste: 0, tone: 0.6 }, snare: { piece: 'rimshot', tune: -4, fondo: 0.7, aplaste: 1.4, reverb: 0.14 }, cowbell: { kit: L, piece: 'cowbell', drive: 0.5 } } },
  { id: 'emo', name: 'Post-hardcore de cicatriz', art: 'kit-estudio', color: '#e07a8f', desc: 'Caja con anillo, platos abiertos y sala de verdad: para gritar y después susurrar.',
    all: { kit: S, cerca: 1.1, aire: 0.95, sala: 0.6, comp: 0.4, tone: 0.56, time: 4, force: 0.12, vivo: 1, sangrado: 0.5, aplaste: 0.8 },
    pieces: { clap: { kit: P, piece: 'palma-sola' }, kick: { ataque: 0.4, fondo: 0.45, aplaste: 0.2, decay: 0.75 }, snare: { piece: 'rimshot', tune: 1, fondo: 0.4, aplaste: 1, reverb: 0.1 }, tom: { fondo: 0.4 }, crash: { decay: 1.2 } } },
  { id: 'popradio', name: 'Pop de radio', art: 'kit-estudio', color: '#ff8fb8', desc: 'Limpia, cercana y brillante: bombo con sub, caja con palmada y nada que estorbe a la voz.',
    all: { kit: S, cerca: 1.2, aire: 0.5, sala: 0.12, comp: 0.4, tone: 0.62, decay: 0.75, time: 1, force: 0.06, vivo: 0.7, aplaste: 0.25, corte: 0.5 },
    pieces: { clap: { kit: P, piece: 'palmas-capas', reverb: 0.16, corte: 0 }, kick: { ataque: 0.35, fondo: 0.75, decay: 0.6, aplaste: 0, sala: 0 }, snare: { ataque: 0.35, fondo: 0.4, tune: 1, reverb: 0.14 }, hat: { decay: 0.8 }, crash: { corte: 0 } } },
  { id: 'kpop', name: 'K-pop de escenario', art: 'kit-electro', color: '#ff6ff0', desc: 'Bombo de club, caja en tres capas y percusión que cambia de sitio a cada compás.',
    all: { model: 'club', comp: 0.4, tone: 0.64, time: 0, force: 0.05 }, pieces: { kick: { model: 'club', fondo: 0.4, tone: 0.5, decay: 0.9 }, snare: { kit: O, piece: 'rimshot', cerca: 1.2, aire: 0.3, ataque: 0.5, fondo: 0.4, tune: 2, decay: 0.55, reverb: 0.16 }, clap: { kit: P, piece: 'palmas-capas', reverb: 0.2 }, rim: { kit: P, piece: 'chasquido' }, tom: { kit: S, fondo: 0.5, corte: 0.6, reverb: 0.16 } } },
  { id: 'synthpop', name: 'Synthpop de vinilo rosa', art: 'kit-electro', color: '#ff86d6', desc: 'La máquina de los ochenta con caja grande y toms que saludan al estribillo.',
    all: { kit: null, model: 'retro80', tone: 0.6, comp: 0.3, reverb: 0.16, decay: 0.95 }, pieces: { kick: { reverb: 0, ataque: 0.2, fondo: 0.35 }, snare: { reverb: 0.36, decay: 1.15, fondo: 0.35 }, clap: { reverb: 0.26 }, hat: { reverb: 0.05 }, tom: { reverb: 0.4, tune: -2 } } },
  { id: 'indie', name: 'Indie de dormitorio', art: 'kit-vintage', color: '#a8c46a', desc: 'Dos micros, una manta sobre el bombo y encanto a prueba de presupuesto.',
    all: { kit: S, cerca: 0.8, aire: 0.9, sala: 0.45, comp: 0.5, tone: 0.44, drive: 0.12, decay: 0.7, time: 7, force: 0.18, vivo: 1, sangrado: 0.5 },
    pieces: { clap: { kit: P, piece: 'palma-sola' }, kick: { decay: 0.55, tone: 0.4 }, snare: { piece: 'caja-apagada', tune: -1 } } },
  { id: 'disco', name: 'Disco y city pop', art: 'kit-vintage', color: '#ffd45f', desc: 'Parches secos, charles sedoso y un bombo que nunca pisa al bajo.',
    all: { kit: S, cerca: 1.25, aire: 0.4, sala: 0.08, comp: 0.4, tone: 0.56, decay: 0.55, time: 3, force: 0.1, vivo: 0.9 },
    pieces: { clap: { kit: P, piece: 'palmas-capas', reverb: 0.12 }, cowbell: { kit: L, piece: 'cowbell' }, perc: { kit: L, piece: 'pandereta' }, kick: { decay: 0.5, tone: 0.5, fondo: 0.25 }, snare: { tune: 1, decay: 0.6, reverb: 0.08 }, openhat: { decay: 0.8 }, crash: { decay: 0.9 } } },
  { id: 'funk', name: 'Funk de caja prieta', art: 'kit-vintage', color: '#ff9f43', desc: 'Caja alta y chasqueante, fantasmas claros y bombo corto: todo conversación.',
    all: { kit: W, cerca: 1.2, aire: 0.55, simulada: 0.2, comp: 0.45, tone: 0.56, decay: 0.65, time: 5, force: 0.22, vivo: 1, sangrado: 0.4 },
    pieces: { kick: { decay: 0.5, tune: 2, tone: 0.52 }, snare: { piece: 'caja-aguda', tune: 2, decay: 0.8 }, cowbell: { kit: L, piece: 'cowbell' }, clap: { kit: P, piece: 'palma-sola' } } },
  { id: 'rnb', name: 'R&B de seda', art: 'kit-electro', color: '#c59bff', desc: 'Bombo analógico con cola, chasquido en lugar de caja y mucho terciopelo.',
    all: { kit: null, model: 'analog', tone: 0.48, comp: 0.2, reverb: 0.08, time: 8, force: 0.12 }, pieces: { kick: { decay: 1.2, fondo: 0.35, reverb: 0 }, snare: { kit: S, piece: 'caja-apagada', cerca: 1.1, aire: 0.3, decay: 0.6, reverb: 0.14 }, rim: { kit: P, piece: 'chasquido', reverb: 0.16 }, clap: { kit: P, piece: 'palmas-capas', reverb: 0.2 }, perc: { kit: L, piece: 'cabasa' } } },
  { id: 'drill', name: 'Drill de hormigón', art: 'kit-electro', color: '#8fa0ff', desc: 'Caja tardía y seca, charles afilados y un bombo que deja sitio al 808 que patina.',
    all: { kit: null, model: 'trap', tone: 0.62, comp: 0.35, decay: 0.8 }, pieces: { kick: { fondo: 0.45, decay: 0.8, drive: 0.15 }, snare: { kit: W, piece: 'caja-aguda', cerca: 1.2, aire: 0.2, tune: 1, decay: 0.45, reverb: 0.1 }, rim: { kit: L, piece: 'bloque-alto', tune: 3, reverb: 0.2 }, perc: { kit: L, piece: 'cabasa' }, clap: { reverb: 0.14 } } },
  { id: 'phonk', name: 'Phonk de cinta quemada', art: 'kit-electro', color: '#ff4f6d', desc: 'Todo saturado y sucio, con el cencerro delante y los charles arañando.',
    all: { kit: null, model: 'trap', drive: 0.5, crush: 0.2, comp: 0.6, tone: 0.58 }, pieces: { kick: { drive: 0.7, decay: 1.2, fondo: 0.5 }, snare: { drive: 0.5, decay: 0.8 }, cowbell: { model: 'trap', drive: 0.35, tune: 3 } } },
  { id: 'afro', name: 'Afropop de Lagos', art: 'kit-latino', color: '#57d68d', desc: 'Bombo redondo, aro en clave y manos sobre cuero que no se repiten.',
    all: { kit: null, model: 'analog', tone: 0.52, comp: 0.2, reverb: 0.06, time: 6, force: 0.14, vivo: 1 }, pieces: { kick: { fondo: 0.5, decay: 0.85, tune: 1, reverb: 0 }, snare: { kit: S, piece: 'caja-apagada', tune: 4, decay: 0.45, cerca: 1.1, aire: 0.3 }, rim: { kit: L, piece: 'bloque-alto' }, perc: { kit: L, piece: 'cabasa' }, tom: { kit: L, piece: 'timbal-alto' }, cowbell: { kit: L, piece: 'agogo' }, clap: { kit: P, piece: 'palma-sola', reverb: 0.12 } } },
  { id: 'dembow', name: 'Dembow de la calle', art: 'kit-latino', color: '#ffc23d', desc: 'La caja de la vieja escuela, reventada y al frente, con bombo de altavoz de coche.',
    all: { kit: null, model: 'urbano', drive: 0.25, comp: 0.45, tone: 0.6, decay: 0.85 }, pieces: { kick: { fondo: 0.6, drive: 0.25, tone: 0.44 }, snare: { drive: 0.35, tune: 3, ataque: 0.35, decay: 0.75 }, rim: { kit: L, piece: 'bloque-alto', tune: 4 }, tom: { kit: L, piece: 'timbal-alto', tune: 2 }, perc: { kit: L, piece: 'cabasa' }, cowbell: { kit: L, piece: 'cowbell' } } },
  { id: 'hardclub', name: 'Hard de medianoche', art: 'kit-electro', color: '#ff5a36', desc: 'Bombo de festival distorsionado, palmada de estadio y platos que cortan.',
    all: { kit: null, model: 'club', comp: 0.5, tone: 0.66, drive: 0.25 }, pieces: { kick: { drive: 0.8, decay: 1.3, tone: 0.5, fondo: 0.4 }, clap: { reverb: 0.34 }, snare: { reverb: 0.24, drive: 0.4 }, openhat: { decay: 0.7 }, hat: { decay: 0.6 } } },
];
/** Shelves of the kit browser. */
export const KIT_FAMILIES = {
  'Rock y salas': ['natural', 'calida', 'seca', 'arena', 'noventas', 'garage', 'emo', 'indie'],
  Metal: ['metal', 'derrumbe', 'forja', 'thrash', 'precision', 'sinfonico', 'industrial', 'losa'],
  'Metal extremo': ['blast', 'cripta', 'ventisca', 'death', 'grindcore', 'deathcore', 'aurora'],
  'Niebla y post-metal': ['niebla', 'cordillera', 'shoegaze'],
  Pop: ['popradio', 'altpop', 'kpop', 'synthpop', 'rnb'],
  'Urbano y latino': ['reggaeton', 'perreo', 'dembow', 'latina', 'afro', 'trap', 'drill', 'phonk'],
  Electrónica: ['ochentas', 'autopista', 'techno', 'hardclub', 'maquina'],
  'Groove y jazz': ['funk', 'disco', 'jazz', 'lofi'],
  Cine: ['orquestal', 'marcial'],
};

export const kitStyle = (id) => KIT_STYLES.find((s) => s.id === id) ?? null;

/** Settings a style gives to one drum, complete: nothing is left from the kit it had before. */
export function styleSettings(style, kind, nth = 0) {
  const x = { ...style.all, ...style.pieces?.[kind] };
  const piece = x.kit ? x.piece ?? pieceFor(x.kit, kind, nth) : null;
  // A stand-in for what the kit does not have: recorded percussion first, then the machine of the style.
  const lender = x.kit && !piece && !style.rest ? LENDERS.find((id) => pieceFor(id, kind)) : null;
  const kit = piece ? x.kit : lender ?? null;
  const play = piece ?? (lender ? pieceFor(lender, kind) : null);
  const room = kit && !roomRecorded(kit, play) ? x.simulada ?? x.sala ?? 0 : 0;
  return {
    drum: {
      kit, piece: play, model: x.model ?? style.rest ?? 'acoustic',
      tune: x.tune ?? 0, decay: x.decay ?? 1, tone: x.tone ?? 0.5, drive: x.drive ?? 0,
      cerca: x.cerca ?? MIC_DEFAULTS.cerca, aire: x.aire ?? MIC_DEFAULTS.aire, sala: x.sala ?? MIC_DEFAULTS.sala, ...(room ? { simulada: room } : {}), ...Object.fromEntries(Object.keys(DRUM_MORE_SPEC).filter((k) => x[k]).map((k) => [k, x[k]])),
      humanTime: x.time ?? 0, humanVel: x.force ?? 0,
    },
    reverb: x.reverb ?? 0,
    fx: { comp: x.comp ?? 0, crush: x.crush ?? 0, ...(x.cut ? { filterType: 'lowpass', filterFreq: x.cut } : {}) },
  };
}

/** Which recordings a style uses, in plain words. */
export function styleSource(style) {
  const kinds = ['kick', 'snare', 'hat', 'ride', 'crash', 'tom', 'clap'].map((k) => Boolean(styleSettings(style, k).drum.kit));
  const core = kinds.slice(0, 6);
  return core.every(Boolean) ? 'recorded' : kinds.some(Boolean) ? 'mixed' : 'synth';
}
export const SOURCE_NAMES = { recorded: 'Grabada', mixed: 'Mezcla de las dos', synth: 'Sintetizada', own: 'Sonido tuyo' };

/** Write complete settings into a track. Volume, pan, mute and the written hits stay as they were. */
export function putSettings(t, { drum, reverb, fx }) {
  const { kit, piece, sample = null, ...rest } = drum;
  const d = t.drumParams;
  for (const k of RARE) delete d[k];
  Object.assign(d, rest, { sample });
  delete d.kit;
  delete d.piece;
  if (kit) d.kit = kit;
  if (kit && piece && piece !== t.kind) d.piece = piece;
  t.mixer.reverb = reverb;
  const clean = defaultFx();
  for (const k of ['drive', 'crush', 'comp', 'filterType', 'filterFreq', 'filterQ', 'compMode']) t.fx[k] = fx[k] ?? clean[k];
}

export function applyKitStyle(p, id) {
  const style = kitStyle(id);
  const tracks = drumTracks(p);
  const plan = tracks.map((t) => [t, styleSettings(style, t.kind, rankOf(tracks, t))]);
  for (const [t, settings] of plan) putSettings(t, settings);
  return tracks.length;
}

const near = (a, b) => Math.abs((a ?? 0) - (b ?? 0)) < 0.011;
const CHARACTER = ['tune', 'decay', 'tone', 'drive'];
const sameSound = (t, s) => (t.drumParams.kit ?? null) === s.drum.kit && !(t.drumParams.sample && !t.drumParams.kit) && (s.drum.kit ? pieceOf(t) === s.drum.piece : t.drumParams.model === s.drum.model) && CHARACTER.every((k) => near(t.drumParams[k], s.drum[k]));
const sameMix = (t, s) => MICS.every((k) => !s.drum.kit || near(t.drumParams[k], s.drum[k])) && RARE.every((k) => near(t.drumParams[k], s.drum[k])) && near(t.mixer.reverb, s.reverb) && near(t.fx.comp, s.fx.comp);

/** Style that the drums of a song have right now. `exact` is false when something was adjusted by hand afterwards. */
export function currentStyle(p) {
  const tracks = drumTracks(p);
  if (!tracks.length) return null;
  let best = null;
  for (const style of KIT_STYLES) {
    const sets = tracks.map((t) => [t, styleSettings(style, t.kind, rankOf(tracks, t))]);
    const share = sets.filter(([t, s]) => sameSound(t, s)).length / tracks.length;
    if (share > (best?.share ?? 0.49)) best = { id: style.id, share, exact: sets.every(([t, s]) => sameSound(t, s) && sameMix(t, s)) };
  }
  return best;
}

const ART_OF_KIT = { [S]: 'kit-estudio', [O]: 'kit-metal', [W]: 'kit-metal', [F]: 'kit-metal', [C]: 'kit-metal', [B]: 'kit-marcial', [L]: 'kit-latino', [P]: 'kit-estudio' };
/** Picture that suits the drums of a song: the one of its style, or the one of the kit most pieces come from. */
export function pictureFor(p) {
  const now = currentStyle(p);
  if (now) return kitStyle(now.id).art;
  const votes = {};
  for (const t of drumTracks(p)) {
    const art = ART_OF_KIT[t.drumParams.kit] ?? (['acoustic', 'rock'].includes(t.drumParams.model) ? 'kit-estudio' : t.drumParams.model === 'metal' ? 'kit-metal' : t.drumParams.model === 'lofi' ? 'kit-vintage' : 'kit-electro');
    votes[art] = (votes[art] ?? 0) + 1;
  }
  return Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'kit-estudio';
}

// ---------- kits kept by the user ----------

const KEPT = [...Object.keys(DRUM_SPEC), ...MICS, ...RARE, 'model', 'sample', 'kit', 'piece'];
export const MAX_OWN_KITS = 60;

/** Everything needed to have these drums again in another song. */
export function captureKit(p, name) {
  const tracks = drumTracks(p);
  return {
    id: uid('kit'), name: String(name).trim().slice(0, 40) || 'Mi batería', art: pictureFor(p),
    samples: p.pool.filter((x) => tracks.some((t) => t.drumParams.sample === x.id)).map(({ id, name: n, seconds }) => ({ id, name: n, seconds })),
    pieces: tracks.map((t) => ({
      kind: t.kind, nth: rankOf(tracks, t),
      drum: Object.fromEntries(KEPT.filter((k) => t.drumParams[k] !== undefined).map((k) => [k, t.drumParams[k]])),
      reverb: t.mixer.reverb,
      fx: Object.fromEntries(['drive', 'crush', 'comp', 'filterType', 'filterFreq', 'filterQ', 'compMode'].map((k) => [k, t.fx[k]])),
    })),
  };
}

/** Put a kept kit on the drums of a song. Kinds it never had stay as they are. @returns {number} tracks changed */
export function applyOwnKit(p, own) {
  const tracks = drumTracks(p);
  const plan = tracks.map((t) => {
    const same = own.pieces.filter((x) => x.kind === t.kind);
    return [t, same.find((x) => x.nth === rankOf(tracks, t)) ?? same.at(-1)];
  }).filter(([, x]) => x);
  for (const s of own.samples ?? []) if (!p.pool.some((x) => x.id === s.id) && plan.some(([, x]) => x.drum.sample === s.id)) p.pool.push({ ...s });
  for (const [t, x] of plan) putSettings(t, { ...x, drum: { kit: null, ...x.drum } });
  return plan.length;
}
