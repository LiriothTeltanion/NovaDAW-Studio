// Which window belongs to each track. Every instrument registers its own face in this folder.
import { synthOfEngine } from '../../engines.js';
import { pluginWindows } from './window.js';
import './synths.js';
import './installed.js';
import './fm.js';
import './drums.js';
import './stage.js';

/** Id of the window that suits a track: 'bateria' for drums, 'vst' for an installed plugin, or the instrument that sounds. */
export const faceOf = (t) => (t.type === 'drum' ? 'bateria' : t.type === 'synth' ? (t.synth.engine === 'vst' ? 'vst' : synthOfEngine(t.synth.engine)) : null);
export const instrumentWindows = (app) => pluginWindows(app, faceOf);
