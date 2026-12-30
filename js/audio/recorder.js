// Audio input: device selection, input gain, monitoring, level meter and take capture.
import { trimOld } from '../lastminute.js';

/** Join worklet chunks and cut the segment [startFrame, startFrame + length). Missing audio is silence. */
export function extractSegment(chunks, startFrame, length, channels) {
  const out = Array.from({ length: channels }, () => new Float32Array(length));
  for (const { frame, chans } of chunks) {
    const from = Math.max(0, startFrame - frame);
    const blockLen = chans[0]?.length ?? 0;
    for (let i = from; i < blockLen; i++) {
      const dst = frame + i - startFrame;
      if (dst >= length) break;
      for (let c = 0; c < channels; c++) out[c][dst] = (chans[c] ?? chans[0])[i];
    }
  }
  return out;
}

export class InputRecorder {
  constructor(ctx) {
    this.ctx = ctx;
    this.stream = null;
    this.chunks = [];
    this.recent = []; // blocks of the last minute, only in memory and only while the input is open
    this.rolling = false;
    this.channels = 1;
    this.inputLatency = 0;
    this.gain = ctx.createGain();
    this.monitor = ctx.createGain();
    this.monitor.gain.value = 0;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.levelData = new Float32Array(this.analyser.fftSize);
    this.gain.connect(this.analyser);
    this.gain.connect(this.monitor);
    this.node = null;
    this.ready = null;
    this.onBlock = null; // told each block of a take as it arrives, for whoever listens while somebody sings
  }

  static async listInputs() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((d) => d.kind === 'audioinput');
  }

  async ensureWorklet() {
    if (!this.ready) {
      this.ready = this.ctx.audioWorklet.addModule(new URL('./recorder-worklet.js', import.meta.url)).then(() => {
        this.node = new AudioWorkletNode(this.ctx, 'nova-recorder', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 2, channelCountMode: 'explicit' });
        const silent = this.ctx.createGain();
        silent.gain.value = 0;
        this.gain.connect(this.node).connect(silent).connect(this.ctx.destination);
        this.node.port.onmessage = (e) => {
          if (e.data.done) this.onDone?.();
          else {
            if (e.data.take) { this.chunks.push(e.data); this.onBlock?.(e.data); }
            if (this.rolling) {
              this.recent.push(e.data);
              if (this.recent.length % 512 === 0) trimOld(this.recent, e.data.frame, this.ctx.sampleRate);
            }
          }
        };
      });
    }
    return this.ready;
  }

  /** Open a microphone or interface input with processing off (raw signal for music). */
  async open(deviceId) {
    this.close();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
        channelCount: { ideal: 2 },
      },
    });
    const settings = this.stream.getAudioTracks()[0]?.getSettings() ?? {};
    this.channels = settings.channelCount === 2 ? 2 : 1;
    this.inputLatency = typeof settings.latency === 'number' ? settings.latency : 0.01;
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.source.connect(this.gain);
    await this.ensureWorklet();
    return settings;
  }

  get isOpen() {
    return Boolean(this.stream);
  }

  close() {
    this.source?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.source = null;
    this.keepLast(false);
  }

  /** Keep the last minute of the open input in memory. Turning it off forgets it. */
  keepLast(on) {
    this.rolling = on;
    if (!on) this.recent = [];
    this.node?.port.postMessage(on ? 'roll' : 'rest');
  }

  setGain(value) {
    this.gain.gain.setTargetAtTime(value, this.ctx.currentTime, 0.01);
  }

  /** Route the input to a track strip so the performer hears it with effects (headphones!). */
  setMonitor(on, destination) {
    this.monitor.disconnect();
    if (destination) this.monitor.connect(destination);
    this.monitor.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.01);
  }

  level() {
    this.analyser.getFloatTimeDomainData(this.levelData);
    let peak = 0;
    for (const v of this.levelData) peak = Math.max(peak, Math.abs(v));
    return peak;
  }

  start() {
    this.chunks = [];
    this.node.port.postMessage('start');
  }

  /** Stop capturing; resolves with the raw chunks once the worklet confirms. */
  stop() {
    return new Promise((resolve) => {
      this.onDone = () => resolve(this.chunks);
      this.node.port.postMessage('stop');
    });
  }

  /** Round-trip latency estimate: output (what you hear) + input (what the mic sends back). */
  latencyEstimate() {
    return (this.ctx.outputLatency || this.ctx.baseLatency || 0) + this.inputLatency;
  }
}
