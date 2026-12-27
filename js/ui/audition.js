// Hear one take alone, through its track, without the rest of the song.
import { playRegion } from '../audio/region.js';
import { stepSeconds } from '../util.js';

let playing = null;

/** Id of the take that is sounding, or null. */
export const auditioned = () => playing?.take ?? null;

export function stopAudition() {
  if (!playing) return;
  const { voice, app, timer } = playing;
  clearTimeout(timer);
  playing = null;
  voice?.kill(app.audio.ctx.currentTime);
  app.refresh();
}

/** Play a take of a region from a step inside it. `plain` ignores its tempo and pitch changes. */
export function audition(app, c, take, { from = 0, plain = false } = {}) {
  stopAudition();
  if (app.playing) app.stop();
  const { ctx, graph } = app.ensureAudio();
  const p = app.project;
  const alone = { ...c, active: take, takes: [take], mute: false, comp: undefined, ...(plain && { warp: undefined, length: Math.ceil((app.buffers.get(take)?.duration ?? 0) / stepSeconds(p.bpm)) }) };
  const at = ctx.currentTime + 0.05;
  const voice = playRegion(ctx, p, alone, app.buffers, at, stepSeconds(p.bpm), graph.input(c.track), from * stepSeconds(p.bpm));
  if (!voice) return app.status('Ahí no hay audio que oír en esa toma.');
  playing = { voice, app, take, timer: setTimeout(stopAudition, (voice.end - ctx.currentTime) * 1000 + 60) };
  app.animate();
  app.refresh();
}
