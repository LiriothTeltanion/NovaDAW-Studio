// AudioWorklet processor: forwards input blocks with their audio-clock frame index,
// so takes can be aligned to the sequencer clock sample-accurately.
class NovaRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.recording = false;
    this.rolling = false; // keeps sending blocks so the last minute can be rescued
    this.port.onmessage = (e) => {
      if (e.data === 'start') this.recording = true;
      if (e.data === 'roll') this.rolling = true;
      if (e.data === 'rest') this.rolling = false;
      if (e.data === 'stop') {
        this.recording = false;
        this.port.postMessage({ done: true });
      }
    };
  }

  process(inputs) {
    const input = inputs[0];
    if ((this.recording || this.rolling) && input && input.length) {
      // currentFrame is a global of AudioWorkletGlobalScope.
      this.port.postMessage({ frame: currentFrame, chans: input.map((c) => c.slice(0)), take: this.recording });
    }
    return true;
  }
}

registerProcessor('nova-recorder', NovaRecorder);
