// Listening controls are downstream of the live master. Offline renders build
// their own graph and never see the reference, dim switch or mono fold-down.
import { referenceAt } from '../reference.js';

export function createMonitor(ctx) {
  const input = ctx.createGain();
  const reference = ctx.createGain();
  reference.gain.value = 0;
  const sum = ctx.createGain();
  const dim = ctx.createGain();
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 160;
  input.connect(sum);
  reference.connect(sum);
  sum.connect(dim).connect(ctx.destination);
  const state = { mono: false, dim: false, bass: false, compare: false };
  let source = null;
  let gains = { mix: 1, reference: 1 };
  const ramp = (gain, v) => gain.setTargetAtTime(v, ctx.currentTime, 0.008);
  function apply(changes) {
    if (changes.bass !== undefined && changes.bass !== state.bass) {
      sum.disconnect();
      low.disconnect();
      if (changes.bass) sum.connect(low).connect(dim);
      else sum.connect(dim);
    }
    Object.assign(state, changes);
    sum.channelCount = state.mono ? 1 : 2;
    sum.channelCountMode = state.mono ? 'explicit' : 'max';
    ramp(dim.gain, state.dim ? 10 ** (-15 / 20) : 1);
    ramp(input.gain, state.compare && source ? 0 : gains.mix);
    ramp(reference.gain, state.compare && source ? gains.reference : 0);
  }
  function stop() {
    if (source) { source.stop(); source.disconnect(); source = null; }
    apply({ compare: false });
  }
  function sync(ref, buffer, at, seconds) {
    const compare = state.compare;
    stop();
    if (!buffer || !ref) return;
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(reference);
    source.start(at, referenceAt({ ...ref, seconds: buffer.duration }, seconds + Math.max(0, ctx.currentTime - at)));
    apply({ compare });
  }
  let matched = false;
  function match(next) {
    matched = !!next;
    gains = next || { mix: 1, reference: 1 };
    apply({});
  }
  return { input, state, apply, stop, sync, match, get matched() { return matched; } };
}
