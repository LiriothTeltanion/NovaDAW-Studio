// The instrument on the desk, whoever makes it. Until one is plugged in it has no brand: the app only says a name it has read from a port.
import { isDawPort, isKeyLab } from './midimap.js';

export const ANY_KEYBOARD = 'Teclado o instrumento MIDI';

/** «MIDIIN2 (KeyLab mkII 61)», «2- Launchkey 49 MIDI 1» and the like, as a person would call it. */
export function deviceName(port) {
  const name = String(port ?? '').trim();
  return name.replace(/^MIDIIN\d+\s*\((.*)\)$/i, '$1').replace(/^\d+-\s*/, '').replace(/\s+(MIDI|DAW)(\s+(In|Out|Port))?(\s+\d+)?$/i, '').trim() || name;
}
/** What its assignments are kept under: the same for all the ports of one device and for whichever USB socket it is in. */
export const deviceKey = (port) => deviceName(port).toLowerCase();

/** The connected device to talk about: the one in use, or the first that carries notes. */
export function connectedName(ports) {
  const port = ports.find((p) => p.active && !isDawPort(p.name)) ?? ports.find((p) => !isDawPort(p.name)) ?? ports[0];
  return port ? deviceName(port.name) : '';
}
/** How menus and pages call it. */
export const keyboardTitle = (name) => name || ANY_KEYBOARD;
/** Whether the app already knows what the controls of this device are for. */
export const isKnown = (port) => isKeyLab(port);

// ---------- the tour: the person moves the controls in order and each one gets its job ----------

export const TOUR = [
  { id: 'knobs', title: 'Mandos giratorios', say: 'Gira tus mandos uno a uno, de izquierda a derecha.', targets: Array.from({ length: 9 }, (_, i) => `slot:${i + 1}`), kind: 'move' },
  { id: 'faders', title: 'Faders', say: 'Ahora sube y baja cada fader, de izquierda a derecha. El último lleva el volumen general.', targets: [...Array.from({ length: 8 }, (_, i) => `strip:${i + 1}`), 'master'], kind: 'move' },
  { id: 'buttons', title: 'Botones', say: 'Pulsa el botón que quieras para reproducir, luego el de parar y luego el de grabar.', targets: ['action:play', 'action:stop', 'action:record'], kind: 'press' },
];
export const startTour = () => ({ stage: 0, at: 0, used: [] });
export const tourTarget = (tour) => TOUR[tour.stage]?.targets[tour.at] ?? null;

/**
 * One control moved during the tour.
 * @param {{ source: string, button: boolean }} control
 * @returns the tour after it and what was learned, or null when that control says nothing new
 */
export function tourStep(tour, { source, button }) {
  const stage = TOUR[tour.stage];
  if (!stage || !source || tour.used.includes(source) || (stage.kind === 'press') !== Boolean(button)) return null;
  const learned = { source, target: stage.targets[tour.at] };
  const next = { ...tour, at: tour.at + 1, used: [...tour.used, source] };
  return { tour: next.at >= stage.targets.length ? skipStage(next) : next, learned };
}
/** On to the next kind of control: few keyboards have nine of each. */
export const skipStage = (tour) => ({ ...tour, stage: tour.stage + 1, at: 0 });
export const tourDone = (tour) => tour.stage >= TOUR.length;
