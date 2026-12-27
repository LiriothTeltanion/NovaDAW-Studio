// Plays the audio of a live plugin. The helper and the sound card have different clocks: a small store of
// audio absorbs the difference, and the reading speed moves a few thousandths to keep it at the same size.
const SIZE = 48000;

class NovaVstPlayer extends AudioWorkletProcessor {
  constructor() {
    super();
    this.data = [new Float32Array(SIZE), new Float32Array(SIZE)];
    this.write = 0; // frames received
    this.read = 0; // frames played, with decimals
    this.target = 1024;
    this.level = this.target;
    this.running = false;
    this.gain = 0;
    this.calm = 0;
    this.gaps = 0;
    this.port.onmessage = ({ data }) => {
      if (data.port) data.port.onmessage = (e) => this.store(e.data);
      if (data.ask) this.port.postMessage({ frames: Math.round(this.level), gaps: this.gaps, target: this.target, at: currentFrame, read: this.read });
    };
  }

  store(audio) {
    const frames = audio.length / 2;
    for (let i = 0; i < frames; i++) {
      const at = (this.write + i) % SIZE;
      this.data[0][at] = audio[i * 2];
      this.data[1][at] = audio[i * 2 + 1];
    }
    this.write += frames;
    if (this.write - this.read > SIZE * 0.5) this.read = this.write - this.target; // the page slept: go to the present
  }

  process(_, [out]) {
    const n = out[0].length;
    const have = this.write - this.read;
    if (!this.running) {
      if (have < this.target) return true;
      this.running = true;
      this.read = this.write - this.target; // what piled up while it opened is old
      this.level = this.target;
    }
    this.level += (have - this.level) * 0.02;
    if (this.level > this.target * 3 + 1024) { this.read = this.write - this.target; this.level = this.target; }
    let loud = 0;
    const speed = 1 + Math.max(-0.004, Math.min(0.004, ((this.level - this.target) / this.target) * 0.004));
    for (let i = 0; i < n; i++) {
      const whole = Math.floor(this.read);
      if (whole + 2 >= this.write) { // nothing left: wait again, with a little more room next time
        this.running = false;
        this.gain = 0;
        this.gaps += 1;
        this.calm = 0;
        this.target = Math.min(4096, this.target + 512);
        break;
      }
      const x = this.read - whole;
      this.gain = Math.min(1, this.gain + 0.005);
      for (let c = 0; c < 2; c++) {
        const d = this.data[c];
        const a = d[(whole - 1 + SIZE) % SIZE], b = d[whole % SIZE], e = d[(whole + 1) % SIZE], f = d[(whole + 2) % SIZE];
        out[c][i] = this.gain * (b + 0.5 * x * (e - a + x * (2 * a - 5 * b + 4 * e - f + x * (3 * (b - e) + f - a))));
      }
      loud = Math.max(loud, Math.abs(out[0][i]), Math.abs(out[1][i]));
      this.read += speed;
    }
    // While nothing sounds, what piled up is skipped: the next key is heard sooner and nobody hears the jump.
    if (this.running && loud < 1e-5 && this.level > this.target + n) { this.read += n; this.level -= n; }
    this.calm += n;
    if (this.calm > sampleRate * 20 && this.target > 1024) { this.target -= 256; this.calm = 0; }
    return true;
  }
}
registerProcessor('nova-vst-player', NovaVstPlayer);

/** Sends what a track plays to an effect, in small interleaved pieces, silence included. */
class NovaVstCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.piece = new Float32Array(512);
    this.at = 0;
    this.from = null; // moment of the first frame
    this.port.onmessage = ({ data }) => {
      if (data.port) this.line = data.port;
      if (data.ask) this.port.postMessage({ from: this.from });
    };
  }

  process([input]) {
    if (!this.line) return true;
    this.from ??= currentFrame;
    const [left, right = left] = input;
    for (let i = 0; i < 128; i++) {
      this.piece[this.at++] = left?.[i] ?? 0;
      this.piece[this.at++] = right?.[i] ?? 0;
    }
    if (this.at === this.piece.length) {
      this.line.postMessage(this.piece, [this.piece.buffer]);
      this.piece = new Float32Array(512);
      this.at = 0;
    }
    return true;
  }
}
registerProcessor('nova-vst-capture', NovaVstCapture);
