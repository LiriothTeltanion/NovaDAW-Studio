// Workspaces: how the studio is laid out for each job, plus the ones the user saves.
export const LAYOUT_KEYS = ['dockTab', 'dockOpen', 'dockHeight', 'inspector', 'explorer', 'explorerTab', 'explorerSide', 'chordLane', 'curveLanes', 'density', 'zoom'];
export const WORKSPACES = [
  { id: 'componer', name: 'Componer', desc: 'Piano roll grande y sonidos a mano.', ui: { dockTab: 'roll', dockOpen: true, dockHeight: 430, inspector: false, explorer: true, explorerTab: 'instruments', chordLane: true, curveLanes: false } },
  { id: 'ritmos', name: 'Hacer ritmos', desc: 'Canales y samples.', ui: { dockTab: 'channels', dockOpen: true, dockHeight: 430, inspector: false, explorer: true, explorerTab: 'samples', chordLane: false, curveLanes: false } },
  { id: 'cantar', name: 'Grabar voz', desc: 'La letra a la vista y sin distracciones.', ui: { dockTab: 'record', dockOpen: true, dockHeight: 400, inspector: false, explorer: false, chordLane: true, curveLanes: false } },
  { id: 'mezclar', name: 'Mezclar', desc: 'Mezclador alto, ficha de pista y curvas.', ui: { dockTab: 'mixer', dockOpen: true, dockHeight: 440, inspector: true, explorer: false, chordLane: false, curveLanes: true } },
  { id: 'arreglar', name: 'Ver la canción', desc: 'Solo el arreglo, a pantalla completa.', ui: { dockOpen: false, inspector: false, explorer: false, chordLane: true, curveLanes: true } },
];
export const layoutOf = (ui) => Object.fromEntries(LAYOUT_KEYS.filter((k) => ui[k] !== undefined).map((k) => [k, ui[k]]));

/** Preferences that travel in a file: everything but what belongs to this machine. */
const STAY = ['midi', 'seenVersion', 'lyric', 'autoTarget', 'latencyMs'];
export const portable = (ui) => ({ app: 'nova-daw', kind: 'options', v: 1, ui: Object.fromEntries(Object.entries(ui).filter(([k]) => !STAY.includes(k))) });
/** @returns the options of a file, only the known ones and of the right type */
export function readPortable(text, defaults) {
  const x = JSON.parse(text);
  if (x?.app !== 'nova-daw' || x.kind !== 'options' || typeof x.ui !== 'object') throw new Error('no es un archivo de opciones de Nova DAW');
  return Object.fromEntries(Object.entries(x.ui).filter(([k, v]) => k in defaults && !STAY.includes(k) && (defaults[k] === null || v === null || (typeof v === typeof defaults[k] && Array.isArray(v) === Array.isArray(defaults[k])))));
}
