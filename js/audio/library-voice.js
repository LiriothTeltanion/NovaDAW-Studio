// Plays recorded instruments: strength layers, alternating takes, articulations, doubling and drum microphones.
import { rand } from '../rand.js';
import { clamp } from '../util.js';
import { addPlayers, evenOf, newPhrase, phraseOf, settledAt, shadeOf, swell } from './phrasing.js';
import { bleed, crush, cutAt, muffleLast, nextTake, playerOf, touch } from './drum-life.js';
import { hasRoom, roomSample, sampleOf, zonesFor, zonesOf } from '../library/bank.js';
import { LIBRARY_DRUM_GAIN } from '../library/levels.js';

const db = (x) => 10 ** (x / 20);

/** Of the notes that could answer, one take that is already in memory, with all its microphones. */
function takeOf(id, zones, dice) {
  const ready = zones.filter((z) => sampleOf(id, z.f));
  if (!ready.length) return [];
  const takes = [...new Set(ready.map((z) => `${z.k}:${z.r}`))];
  const chosen = takes[Math.floor(dice * takes.length) % takes.length];
  return ready.filter((z) => `${z.k}:${z.r}` === chosen);
}
/** The closest thing in memory while the right notes are still arriving. */
function nearestReady(id, all, midi) {
  const ready = all.filter((z) => sampleOf(id, z.f));
  if (!ready.length) return [];
  return [ready.reduce((a, b) => (Math.abs(b.k - midi) < Math.abs(a.k - midi) ? b : a))];
}

const played = new WeakMap(); // last note of each destination, for legato

/** One note of a recorded instrument. `kit` lends the shared parts of every voice (see instruments.js). */
export function startLibrary(ctx, s, midi, time, velocity, dest, { filter, shaper, voiceHandle }) {
  const vel = clamp(velocity, 0.05, 1, 0.8);
  const key = midi + 12 * s.octave;
  const zones = zonesOf(s.lib);
  const vca = ctx.createGain();
  const nodes = [];
  let peak = s.level * (1 - s.velSens + s.velSens * vel ** 1.4);
  const last = played.get(dest);
  const joined = s.legato > 0 && last && time - last.end < 0.05 && last.key !== key && Math.abs(last.key - key) <= 12;
  // «Fraseo» reads the line: which notes are tied, where it climbs, and what was played just before.
  const phrase = s.fraseo > 0 ? phraseOf(last, { time, key, held: Boolean(zones?.some((z) => z.a === s.art && z.le)) }, s.fraseo) : null;
  const tied = phrase?.tied ?? 0;
  const attack = tied ? 0.035 + 0.035 * tied : joined ? 0.02 + 0.05 * s.legato : Math.max(0.002, s.attack);
  if (phrase) peak *= phrase.level;
  vca.gain.setValueAtTime(0, time);
  vca.gain.linearRampToValueAtTime(peak, time + attack);
  // The note before keeps sounding until this one stands: a tie has no hole.
  if (tied) last.leave(time, attack * 0.9, 0.05 + 0.03 * tied);
  if (s.sustain < 0.995) vca.gain.setTargetAtTime(peak * s.sustain, time + attack, Math.max(0.01, s.decay / 3));

  let shade = 0;
  let even = 0; // decibels
  const add = (list, { pan = 0, late = 0, level = 1, cents = 0, from = 0 }) => {
    for (const z of list) {
      const src = ctx.createBufferSource();
      src.buffer = sampleOf(s.lib, z.f);
      src.playbackRate.value = 2 ** ((key - z.k) / 12);
      src.detune.value = cents + (z.t ?? 0);
      if (tied) {
        const from = phrase.from * 100;
        src.detune.setValueAtTime(cents + (z.t ?? 0) + from, time);
        src.detune.setTargetAtTime(cents + (z.t ?? 0), time + 0.012, 0.014 + 0.012 * tied);
      } else if (joined) {
        src.detune.setValueAtTime(cents + (z.t ?? 0) + (last.key - key) * 100 * 0.6 * s.legato, time);
        src.detune.linearRampToValueAtTime(cents + (z.t ?? 0), time + 0.03 + 0.06 * s.legato);
      }
      if (z.le) Object.assign(src, { loop: true, loopStart: z.ls, loopEnd: z.le });
      const g = ctx.createGain();
      g.gain.value = db(z.g + even) * level;
      let out = src.connect(g);
      if (pan) {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        out = out.connect(p);
      }
      out.connect(mix);
      const skip = Math.min(src.buffer.duration * 0.5, s.start + (tied ? Math.max(phrase.skip, settledAt(src.buffer) * src.playbackRate.value ** -1 * tied) : joined ? 0.07 * s.legato : 0) + from);
      src.start(time + late, skip);
      nodes.push(src);
    }
  };

  const mix = ctx.createGain();
  if (zones?.length) {
    const want = { art: s.art, midi: key, vel };
    const dice = rand();
    let list = phrase ? nextTake(zonesFor(zones, want).filter((z) => sampleOf(s.lib, z.f)), [], phrase.recent, dice) : takeOf(s.lib, zonesFor(zones, want), dice);
    if (!list.length) list = nearestReady(s.lib, zones.filter((z) => z.a === (s.art ?? zones[0].a)), key);
    const off = (rand() * 2 - 1) * s.drift;
    const two = s.double > 0.01;
    if (phrase) { list = list.filter((z) => z.k === list[0].k); shade = shadeOf(zones, list, vel, s.fraseo); even = evenOf(zonesFor, zones, list, want, (z) => sampleOf(s.lib, z.f), s.fraseo); }
    add(list, { cents: off, pan: two ? -0.85 * s.double : 0, level: two ? 0.8 : 1 });
    if (two && list.length) {
      // A second player: another recording when there is one, a little later and never quite in tune.
      let second = takeOf(s.lib, zonesFor(zones, { ...want, midi: key + 1 }), dice + 0.5);
      if (!second.length) second = list;
      add(second, { cents: (rand() * 2 - 1) * Math.max(4, s.drift) + 3, pan: 0.85 * s.double, late: 0.008 + rand() * 0.014, level: 0.8 });
    }
  }

  if (s.seccion > 0.01 && zones?.length) mix.gain.value = addPlayers(s.seccion, { pick: (by) => takeOf(s.lib, zonesFor(zones, { art: s.art, midi: key + by, vel }), rand()), add, held: zones.some((z) => z.a === s.art && z.le) });
  let out = mix;
  if (s.drive > 0.01) {
    const trim = ctx.createGain();
    trim.gain.value = 1 - s.drive * 0.5;
    out = mix.connect(shaper(ctx, s.drive)).connect(trim);
  }
  if (s.body) { const f = filter(ctx, 'lowshelf', 240); f.gain.value = s.body; out = out.connect(f); }
  if (shade) { const f = filter(ctx, 'highshelf', 2600); f.gain.value = shade; out = out.connect(f); }
  if (s.air) { const f = filter(ctx, 'highshelf', 4500); f.gain.value = s.air; out = out.connect(f); }
  if (s.cutoff < 13900 || s.filterType !== 'lowpass') {
    // Softer notes are darker as well as quieter.
    const open = s.filterType === 'lowpass' ? s.cutoff * (0.55 + 0.45 * vel) : s.cutoff;
    out = out.connect(filter(ctx, s.filterType, open, s.resonance));
  }
  out.connect(vca).connect(phrase?.held ? swell(ctx, dest, { time, attack, amount: s.fraseo, tied }) : dest);

  const tuned = [...nodes];
  if (s.lfoDepth > 0.001) {
    const lfo = ctx.createOscillator();
    lfo.type = s.lfoWave;
    lfo.frequency.value = s.lfoRate;
    const depth = ctx.createGain();
    if (s.lfoTarget === 'pitch') {
      depth.gain.setValueAtTime(0, time + 0.12);
      depth.gain.linearRampToValueAtTime(s.lfoDepth * 60, time + 0.5);
      lfo.connect(depth);
      tuned.forEach((n) => depth.connect(n.detune));
    } else {
      depth.gain.value = peak * s.lfoDepth * 0.4;
      lfo.connect(depth).connect(vca.gain);
    }
    lfo.start(time);
    nodes.push(lfo);
  }
  const state = { key, end: Infinity, start: time, vel, phrase: phrase ?? newPhrase(), leave: (at, hold, seconds) => { vca.gain.cancelScheduledValues(Math.min(at, state.end)); vca.gain.setTargetAtTime(0, at + hold, seconds / 2); } };
  played.set(dest, state);
  return voiceHandle(vca.gain, nodes, time, Math.max(0.015, s.release), { tuned, onRelease: (end) => { state.end = end; } });
}

/** Default blend of the microphones of a kit. */
export const MIC_LEVEL = { cerca: 1, aire: 0.75, sala: 0.35 };

/**
 * A microphone moved to one side. One channel is panned; a stereo pair leans, keeping its own picture.
 * In the middle nothing is added, and the level does not jump when it starts to move.
 */
function toSide(ctx, side, channels, alone) {
  const p = ctx.createStereoPanner();
  p.pan.value = side;
  // Alone in the drum, one channel already loses those 3 dB later, in the pan of the track.
  if (channels > 1 || alone) return [p, p];
  const g = ctx.createGain();
  g.gain.value = Math.SQRT2; // a panner lowers one channel by 3 dB in the middle
  p.connect(g);
  return [p, g];
}

/** Takes of the strengths beside this one, when the hit is close to them: they sound almost the same and there are more to choose from. */
export function neighbours(zones, own, { piece, vel }) {
  const here = new Set(own.map((z) => z.v0));
  return [-0.09, 0.09].flatMap((d) => zonesFor(zones, { piece, vel: clamp(vel + d, 0.02, 0.99, vel) })).filter((z, i, all) => !here.has(z.v0) && all.indexOf(z) === i);
}

/** One hit of a recorded drum kit. Returns its closest recording as { buffer, rate, level }, or false when nothing of it is in memory yet. */
export function playRecordedDrum(ctx, kind, time, v, dest, dp, { filter, noiseSource, percEnvelope, home = dest }) {
  const zones = zonesOf(dp.kit);
  if (!zones) return false;
  const piece = dp.piece ?? kind;
  const own = zonesFor(zones, { piece, vel: v });
  let list;
  let feel = null;
  if (dp.vivo > 0) {
    const ready = (some) => some.filter((z) => sampleOf(dp.kit, z.f));
    const player = playerOf(home);
    list = nextTake(ready(own), ready(neighbours(zones, own, { piece, vel: v })), player.recent, rand());
    feel = touch(player, time, dp.vivo);
  } else list = takeOf(dp.kit, own, rand());
  const hits = list.length ? list : takeOf(dp.kit, zones.filter((z) => z.p === piece), 0);
  if (!hits.length) return false;
  const rate = 2 ** ((dp.tune ?? 0) / 12 + (feel?.cents ?? 0) / 1200);
  const out = ctx.createGain();
  // The layers are recordings of soft and hard hits; this adds how loud each one leaves.
  out.gain.value = 0.9 * v ** 1.6 * (LIBRARY_DRUM_GAIN[dp.kit]?.[piece] ?? 1);
  if (feel) {
    out.gain.value *= feel.level;
    muffleLast(playerOf(home), kind, time, out, dp.vivo, feel.fast);
  }
  let end = out;
  if (feel || Math.abs((dp.tone ?? 0.5) - 0.5) > 0.02) {
    const f = filter(ctx, 'highshelf', 3500);
    f.gain.value = ((dp.tone ?? 0.5) - 0.5) * 24 + (feel?.bright ?? 0);
    end = out.connect(f);
  }
  end.connect(dest);
  const heard = hits.map((z) => ({ buffer: sampleOf(dp.kit, z.f), mic: z.m, level: db(z.g) * (z.m ? dp[z.m] ?? MIC_LEVEL[z.m] ?? 1 : 1) }));
  if (dp.simulada > 0 && !hasRoom(zones, piece)) heard.push({ buffer: roomSample(dp.kit, hits), mic: 'sala', level: dp.simulada });
  if (dp.aplaste > 0) {
    const room = heard.find((h) => h.mic === 'sala')?.buffer ?? roomSample(dp.kit, hits);
    if (room) crush(ctx, home, { buffer: room, rate, level: dp.aplaste, force: out.gain.value, time, cut: dp.corte ?? 0 });
  }
  if (dp.sangrado > 0) {
    const from = heard.find((h) => h.mic === 'aire') ?? heard[0];
    bleed(ctx, kind, out, { buffer: from.buffer, rate, level: db(hits.find((z) => sampleOf(dp.kit, z.f) === from.buffer)?.g ?? 0), time, v, amount: dp.sangrado }, { filter, noiseSource, percEnvelope });
  }
  const mono = heard.every((h) => h.level < 0.0005 || h.buffer.numberOfChannels === 1);
  for (const { buffer, mic, level } of heard) {
    if (level < 0.0005) continue;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    const full = src.buffer.duration / rate;
    g.gain.setValueAtTime(level, time);
    if (dp.decay < 0.99) g.gain.setTargetAtTime(0, time + 0.02 + 0.1 * dp.decay, Math.max(0.02, full * 0.16 * dp.decay));
    if (dp.corte > 0 && mic === 'sala') {
      g.gain.setTargetAtTime(0, time + cutAt(dp.corte), 0.007);
    }
    const side = dp[`${mic}Lado`] ?? 0;
    if (Math.abs(side) > 0.005) {
      const [into, from] = toSide(ctx, side, buffer.numberOfChannels, mono);
      src.connect(g).connect(into);
      from.connect(out);
    } else src.connect(g).connect(out);
    src.start(time);
    src.stop(time + full);
  }
  const close = heard.reduce((a, b) => (b.level > a.level ? b : a));
  return { buffer: close.buffer, rate, level: close.level * out.gain.value };
}
