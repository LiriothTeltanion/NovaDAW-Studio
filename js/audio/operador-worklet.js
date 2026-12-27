// One «Operador» note on the audio thread. Start, release and end arrive as times, never as
// messages, so a note rendered offline is the same note that is heard live.
import { OperatorVoice } from './operador-dsp.js';

class OperadorNote extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'detune', defaultValue: 0, automationRate: 'k-rate' },
      { name: 'index', defaultValue: 1, automationRate: 'k-rate' }, // times the modulation it started with
      { name: 'phase', defaultValue: 0, automationRate: 'a-rate' }, // 0 held · 1 released · 2 over
    ];
  }

  constructor({ processorOptions: { plan, start } }) {
    super();
    this.voice = new OperatorVoice(plan, sampleRate);
    this.start = Math.round(start * sampleRate);
  }

  process(_, [[left, right]], { detune, index, phase }) {
    const size = left.length;
    let i = this.start - currentFrame;
    if (i >= size) return true;
    if (i < 0) i = 0;
    this.voice.bend = detune[0];
    this.voice.aim = index[0];
    const last = phase[phase.length - 1];
    if (phase[0] >= 2 || this.voice.finished) return false;
    if (last < 1 || this.voice.released) this.voice.render(left, right, i, size - i);
    else {
      let off = i;
      while (off < size && phase[Math.min(off, phase.length - 1)] < 1) off++;
      this.voice.render(left, right, i, off - i);
      this.voice.release();
      this.voice.render(left, right, off, size - off);
    }
    return last < 2;
  }
}
registerProcessor('nova-operador', OperadorNote);
