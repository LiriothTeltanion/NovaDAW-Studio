// Which window belongs to each track. Every instrument registers its own face in this folder.
import { synthOfEngine } from '../../engines.js';
import { pluginWindows } from './window.js';
import './synths.js';
import './fm.js';
import './drums.js';
import './stage.js';

/** Id of the window that suits a track: 'bateria' for drums, or the instrument that sounds. */
export const faceOf = (t) => (t.type === 'drum' ? 'bateria' : t.type === 'synth' ? synthOfEngine(t.synth.engine) : null);
export const instrumentWindows = (app) => pluginWindows(app, faceOf);
