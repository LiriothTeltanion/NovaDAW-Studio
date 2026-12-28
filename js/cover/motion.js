// The cover, moving: the same layers, each on its own sheet, travelling a loop that ends where it began.
import { TAU, canvasOf, glow } from './paint.js';
import { writeMp4 } from './mp4.js';
import { rngFrom } from '../rand.js';
import { finish, layersOf, prepare } from './render.js';
import { drawLettering } from './lettering.js';

/** Bars of the loop: a whole number, between four and nine seconds long. */
export function loopOf(bpm) {
  const bar = 240 / bpm;
  const bars = [1, 2, 4, 8].find((n) => n * bar >= 4) ?? 8;
  return { bars, beats: bars * 4, seconds: bars * bar };
}

/** Prepares a cover for moving. Returns `frame(g, t)`, with `t` from 0 to 1 along the loop. */
export async function mover(recipe, w, h, { signal } = {}) {
  const art = await prepare(recipe);
  const { list, W, H, k, colors } = layersOf(recipe, art, w, h);
  const still = canvasOf(w, h);
  const sg = still.getContext('2d');
  const layers = [];
  for (const layer of list) {
    const canvas = canvasOf(w, h);
    layer.paint(canvas);
    sg.globalCompositeOperation = layer.blend ?? 'source-over';
    sg.drawImage(canvas, 0, 0);
    layers.push({ ...layer, canvas });
    await new Promise((done) => setTimeout(done));
    if (signal?.aborted) return null;
  }
  // Letters stay still, so they can be read; so do grain and vignette.
  sg.globalCompositeOperation = 'source-over';
  finish(sg, w, h, recipe, colors);
  const over = canvasOf(w, h);
  const og = over.getContext('2d');
  og.scale(k, k);
  drawLettering(og, still, W, H, k, recipe, colors);
  const { beats } = loopOf(recipe.traits.bpm);
  const beat = recipe.traits.beat.kick;
  const r = rngFrom(recipe.seed + 5);
  const specks = Array.from({ length: 70 }, () => ({ x: r(), y: r(), turns: 1 + Math.floor(r() * 2), phase: r(), size: 1 + r() * 2.4, wave: r() * TAU }));
  /** 1 on a kick, fading before the next one. */
  const thump = (t) => {
    const step = t * beats * 4;
    let best = 0;
    for (let back = 0; back < 6; back++) {
      const i = Math.floor(step) - back;
      const v = beat[((i % 16) + 16) % 16];
      if (v > 30) best = Math.max(best, (v / 100) * Math.exp(-(step - i) / 1.7));
    }
    return best;
  };

  return function frame(g, t) {
    const around = Math.sin(t * TAU);
    const across = Math.sin(t * TAU + 1.2);
    const hit = thump(t);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
    g.fillStyle = colors[0]; g.fillRect(0, 0, w, h);
    for (const l of layers) {
      const z = l.z ?? 0;
      const [ax, ay] = [(l.about?.[0] ?? 0.5) * w, (l.about?.[1] ?? 0.5) * h];
      const near = z * 0.05 * Math.min(w, h);
      let [x, y] = [around * near * 0.5, across * near * 0.22];
      const grow = 1 + z * 0.045 + (l.breathe ? 0.012 * (1 + across) * l.breathe : 0) + (l.pulse ? hit * 0.012 * l.pulse : 0);
      const turn = (l.spin ?? 0) * TAU * 0.35 * around + (l.sway ?? 0) * 0.045 * Math.sin(t * TAU * 2 + ax);
      if (l.drift) x += around * l.drift * 16 * k;
      if (l.slip) { x += l.slip[0] * k * hit * 1.2; y += l.slip[1] * k * hit * 1.2; }
      g.globalCompositeOperation = l.blend ?? 'source-over';
      g.globalAlpha = l.twinkle ? 0.62 + 0.38 * Math.sin(t * TAU * 3 + z * 40) : l.pulse && l.blend === 'screen' ? 0.8 + 0.2 * hit * Math.min(1.4, l.pulse) : 1;
      g.save();
      g.translate(ax + x, ay + y); g.rotate(turn); g.scale(grow, grow); g.translate(-ax, -ay);
      if (l.folds) {
        // Cloth: narrow strips, each a little ahead of the next.
        const n = 60;
        for (let i = 0; i < n; i++) { const sx = (i / n) * w; g.drawImage(l.canvas, sx, 0, w / n, h, sx, Math.sin(t * TAU + i / 6) * 5 * k - 4 * k, w / n + 1, h + 8 * k); }
      } else if (l.rain) {
        const fall = (t * 4 % 1) * h;
        g.drawImage(l.canvas, 0, fall); g.drawImage(l.canvas, 0, fall - h);
      } else if (l.embers) {
        for (const s of specks) {
          const p = (s.phase + t * s.turns) % 1;
          glow(g, (s.x * w) + Math.sin(p * TAU + s.wave) * 18 * k, h * (1.02 - p * 1.05), s.size * 5 * k, colors[3], Math.sin(p * Math.PI) * 0.9);
        }
      } else if (l.floor) {
        // The grid comes towards you: lines leave the horizon one bar after another.
        g.drawImage(l.canvas, 0, 0);
        const hz = l.floor * h;
        for (let i = 0; i < 9; i++) {
          const p = (i + ((t * beats) % 1)) / 9;
          const gy = hz + (h - hz) * p ** 2.6;
          g.globalAlpha = 0.75 * p; g.fillStyle = colors[3]; g.fillRect(0, gy, w, Math.max(1, 3.2 * p * k));
        }
      } else g.drawImage(l.canvas, 0, 0);
      g.restore();
      if (l.bars) {
        // A light that goes round the grid, as the head goes round the bar.
        g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.5;
        const at = ((t * loopOf(recipe.traits.bpm).bars) % 1) * w * 1.3 - w * 0.15;
        const v = g.createLinearGradient(at - w * 0.12, 0, at + w * 0.03, 0);
        v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(0.8, 'rgba(255,255,255,.9)'); v.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = v; g.fillRect(0, 0, w, h);
      }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    finish(g, w, h, recipe, colors);
    g.drawImage(over, 0, 0);
  };
}

const FORMATS = [['video/mp4;codecs=avc1.640028,mp4a.40.2', 'mp4'], ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'mp4'], ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm;codecs=vp8,opus', 'webm'], ['video/webm', 'webm']];
/** What a video of a cover will be, or null when the browser cannot make any. */
export const videoFormat = () => (globalThis.VideoEncoder ? ['video/mp4', 'mp4'] : recorderFormat());
const recorderFormat = () => (globalThis.MediaRecorder ? FORMATS.find(([type]) => MediaRecorder.isTypeSupported(type)) : null) ?? null;

const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];
/** The coder that can write every frame, however slow the computer is; null when the browser has none. */
async function coderFor(w, h, fps, sound) {
  if (!globalThis.VideoEncoder || (sound && !globalThis.AudioEncoder)) return null;
  const audio = sound && { codec: 'mp4a.40.2', sampleRate: sound.sampleRate, numberOfChannels: Math.min(2, sound.numberOfChannels), bitrate: 192000 };
  if (audio && !(await AudioEncoder.isConfigSupported(audio).catch(() => null))?.supported) return null;
  for (const hardwareAcceleration of ['no-preference', 'prefer-software']) for (const codec of CODECS) {
    const video = { codec, width: w, height: h, framerate: fps, bitrate: 14e6, latencyMode: 'quality', hardwareAcceleration, avc: { format: 'avc' } };
    if ((await VideoEncoder.isConfigSupported(video).catch(() => null))?.supported) return { video, audio };
  }
  return null;
}
/** Samples an AAC coder puts before the sound. */
const PRIMING = 1024;

/**
 * Writes loops of the moving cover frame by frame, so that the last one meets the first exactly and none is lost.
 * @returns {Promise<{ blob, extension, seconds, fps } | null>} null when it was cancelled
 */
async function writeLoop(coder, recipe, { w, h, fps, loops, sound, signal, onProgress }) {
  const frame = await mover(recipe, w, h, { signal });
  if (!frame) return null;
  const { seconds } = loopOf(recipe.traits.bpm);
  const total = Math.round(seconds * loops * fps);
  const canvas = canvasOf(w, h);
  const g = canvas.getContext('2d');
  let failed = null;
  const picture = { kind: 'video', width: w, height: h, scale: 90000, config: null, samples: [] };
  // Whole ticks per frame, spread so that the sum is the exact length of the loop.
  const tick = (i) => Math.round((i / total) * seconds * loops * picture.scale);
  const video = new VideoEncoder({
    output: (chunk, meta) => { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); if (meta?.decoderConfig?.description) picture.config = new Uint8Array(meta.decoderConfig.description.buffer ?? meta.decoderConfig.description).slice(); const i = picture.samples.length; picture.samples.push({ data, key: chunk.type === 'key', duration: tick(i + 1) - tick(i) }); },
    error: (e) => { failed ??= e; },
  });
  const tracks = [picture];
  let audio = null;
  try {
    video.configure(coder.video);
    for (let i = 0; i < total; i++) {
      if (signal?.aborted) return null;
      if (failed) throw failed;
      frame(g, ((i / total) * loops) % 1);
      const shot = new VideoFrame(canvas, { timestamp: Math.round((i / total) * seconds * loops * 1e6), duration: Math.round(1e6 / fps) });
      video.encode(shot, { keyFrame: i % (fps * 2) === 0 });
      shot.close();
      onProgress?.((i / total) * 0.96);
      while (video.encodeQueueSize > 4) await new Promise((done) => setTimeout(done, 2));
      if (i % 4 === 0) await new Promise((done) => setTimeout(done));
    }
    await video.flush();
    if (coder.audio) {
      const { sampleRate, numberOfChannels } = coder.audio;
      const sounding = { kind: 'audio', channels: numberOfChannels, scale: sampleRate, bitrate: coder.audio.bitrate, config: null, samples: [], skip: PRIMING, seconds: seconds * loops };
      audio = new AudioEncoder({ output: (chunk, meta) => { const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); if (meta?.decoderConfig?.description) sounding.config = new Uint8Array(meta.decoderConfig.description.buffer ?? meta.decoderConfig.description).slice(); sounding.samples.push({ data, duration: 1024 }); }, error: (e) => { failed ??= e; } });
      audio.configure(coder.audio);
      const needed = Math.round(seconds * loops * sampleRate) + PRIMING;
      const size = 4096;
      for (let at = 0; at < needed; at += size) {
        const n = Math.min(size, needed - at);
        const data = new Float32Array(n * numberOfChannels);
        for (let c = 0; c < numberOfChannels; c++) { const from = sound.getChannelData(c); for (let i = 0; i < n; i++) data[c * n + i] = from[(at + i) % from.length]; }
        const piece = new AudioData({ format: 'f32-planar', sampleRate, numberOfFrames: n, numberOfChannels, timestamp: Math.round((at / sampleRate) * 1e6), data });
        audio.encode(piece); piece.close();
      }
      await audio.flush();
      if (sounding.config && sounding.samples.length) tracks.push(sounding);
    }
    if (failed) throw failed;
    if (!picture.config) throw new Error('El codificador no entregó el vídeo.');
  } finally {
    for (const x of [video, audio]) if (x && x.state !== 'closed') x.close();
  }
  onProgress?.(1);
  return { blob: new Blob([writeMp4(tracks, { title: recipe.title, artist: recipe.artist })], { type: 'video/mp4' }), extension: 'mp4', seconds: seconds * loops, fps };
}

/**
 * Records loops of the moving cover. `sound` is an AudioBuffer as long as the loop; it goes to the file, never to the speakers.
 * @returns {Promise<{ blob, extension, seconds, dropped }>}
 */
export async function recordLoop(recipe, { w = 1080, h = 1080, fps = 30, loops = 1, sound = null, signal, onProgress } = {}) {
  const coder = await coderFor(w, h, fps, sound);
  if (coder) {
    try { return await writeLoop(coder, recipe, { w, h, fps, loops, sound, signal, onProgress }); } catch (e) { if (signal?.aborted) return null; console.warn('The frame by frame coder failed, recording instead:', e); }
  }
  const format = recorderFormat();
  if (!format) throw new Error('Este navegador no sabe grabar vídeo. Prueba con Chrome o Edge.');
  const frame = await mover(recipe, w, h, { signal });
  if (!frame) return null;
  const { seconds } = loopOf(recipe.traits.bpm);
  const canvas = canvasOf(w, h);
  const g = canvas.getContext('2d');
  frame(g, 0);
  const stream = canvas.captureStream(fps);
  let context = null;
  let source = null;
  if (sound) {
    context = new AudioContext({ sampleRate: sound.sampleRate });
    const out = context.createMediaStreamDestination();
    source = Object.assign(context.createBufferSource(), { buffer: sound, loop: true });
    source.connect(out);
    stream.addTrack(out.stream.getAudioTracks()[0]);
    await context.resume();
  }
  const parts = [];
  const recorder = new MediaRecorder(stream, { mimeType: format[0], videoBitsPerSecond: 12e6, audioBitsPerSecond: 256e3 });
  recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const ended = new Promise((done, fail) => { recorder.onstop = done; recorder.onerror = (e) => fail(e.error ?? new Error('No se pudo grabar el vídeo.')); });
  const total = seconds * loops;
  let painted = 0;
  try {
    recorder.start(500);
    source?.start();
    const from = performance.now();
    for (;;) {
      const t = (performance.now() - from) / 1000;
      if (t >= total || signal?.aborted) break;
      frame(g, (t / seconds) % 1);
      painted++;
      onProgress?.(t / total);
      const next = (Math.floor(t * fps) + 1) / fps;
      await new Promise((done) => setTimeout(done, Math.max(0, next * 1000 - (performance.now() - from))));
    }
    recorder.stop();
    await ended;
  } finally {
    stream.getTracks().forEach((x) => x.stop());
    await context?.close();
  }
  if (signal?.aborted) return null;
  return { blob: new Blob(parts, { type: format[0].split(';')[0] }), extension: format[1], seconds: total, fps: painted / total };
}
