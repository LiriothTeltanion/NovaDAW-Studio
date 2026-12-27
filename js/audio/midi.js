// Web MIDI ports: asks for access, listens to every wanted input and follows devices that come and go.
import { isDawPort, sameDevice } from '../midimap.js';

export class MidiInput {
  /** @param {{onMessage: (data: Uint8Array, port: object) => void, onDevices?: (gone: object[]) => void}} handlers */
  constructor({ onMessage, onDevices } = {}) {
    Object.assign(this, { onMessage, onDevices, access: null, wanted: '', listening: new Map() });
  }

  get supported() {
    return typeof globalThis.navigator?.requestMIDIAccess === 'function';
  }

  async enable() {
    if (!this.access) {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.access.onstatechange = () => this.bind();
    }
    this.bind();
    return this.inputs();
  }

  /** Connected inputs, the ones that carry notes first. */
  inputs() {
    const all = this.access ? [...this.access.inputs.values()].filter((i) => i.state !== 'disconnected') : [];
    return all.sort((a, b) => isDawPort(a.name) - isDawPort(b.name));
  }

  get input() {
    return this.inputs().find((i) => this.listening.get(i.id) === i) ?? null;
  }

  /** '' or 'all' listens to everything; an id (or a name, since ids may change) keeps to one keyboard, transport port included. */
  select(id) {
    this.wanted = id === 'all' ? '' : String(id ?? '');
    this.bind();
    return this.input;
  }

  bind() {
    const now = this.inputs();
    const chosen = now.find((i) => i.id === this.wanted || i.name === this.wanted);
    const wanted = this.wanted ? now.filter((i) => chosen && (i === chosen || sameDevice(i.name, chosen.name))) : now;
    const gone = [];
    for (const [id, port] of this.listening) {
      if (wanted.includes(port)) continue;
      port.onmidimessage = null;
      this.listening.delete(id);
      gone.push(port);
    }
    for (const port of wanted) {
      if (this.listening.get(port.id) === port) continue;
      port.onmidimessage = (e) => this.onMessage?.(e.data, port);
      this.listening.set(port.id, port);
    }
    this.onDevices?.(gone);
  }
}
