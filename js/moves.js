// «Grabar mandos»: while the song plays, every fader or knob that moves (mouse, keys or MIDI) is
// written on its curve. The controls all go through app.live, so that is where the hand is heard.
import { curveOf, fromSamples, replaceStretch } from './curves.js';
import { macroOf, macroValues, setMacro, setMacroValues, takeHand } from './macros.js';
import { automationTargets, baseValue, denorm, isMixerParam, isSynthAutoParam, norm, parseTarget, trackOf } from './project.js';

/** Current normalised value of everything that can be automated. */
export function readValues(p) {
  const out = new Map();
  for (const { id } of automationTargets(p)) out.set(id, norm(parseTarget(id).param, baseValue(p, id)));
  return out;
}

/** What has to be put back after recording a target. A big control keeps every value behind it, not only its place. */
export function originalOf(p, target) {
  const { owner, param } = parseTarget(target);
  const t = trackOf(p, owner);
  const macro = macroOf(t, param);
  return macro ? macroValues(t, macro) : baseValue(p, target);
}

export function setBaseValue(p, target, value) {
  const { owner, param } = parseTarget(target);
  if (owner !== 'master' && !trackOf(p, owner)) return;
  if (owner === 'master') p.master[param] = value;
  else if (param === 'fxFreq') trackOf(p, owner).fx.filterFreq = value;
  else if (isMixerParam(param)) trackOf(p, owner).mixer[param] = value;
  else if (isSynthAutoParam(param)) trackOf(p, owner).synth[param] = value;
  else {
    const t = trackOf(p, owner);
    const macro = macroOf(t, param);
    if (macro) Array.isArray(value) ? setMacroValues(t, macro, value) : setMacro(t, macro, value);
  }
}

/**
 * Targets that one gesture changed. A big control drags values with a target of their own: the
 * gesture is the control, not what it drags; and without a hand on it, a control that follows them is not a gesture.
 */
export function movedTargets(before, now, hand) {
  const moved = [...now].filter(([id, v]) => before.has(id) && Math.abs(v - before.get(id)) > 1e-6);
  if (hand) return moved.filter(([id]) => id === hand);
  return moved.filter(([id]) => !/\.m\d+$/.test(id));
}

/** Write one pass of a movement on its curve: from the first touch to where the pass ended. */
export function writePass(p, target, samples, end, base) {
  const points = fromSamples(samples);
  if (!points.length) return;
  const start = points[0].step;
  const curve = curveOf(p, target);
  if (curve) {
    const stop = Math.max(end, points.at(-1).step + 0.25);
    points.at(-1).shape = 'hold';
    curve.points = replaceStretch(curve.points, [...points, { step: stop, value: points.at(-1).value, shape: 'hold' }], start, stop);
  } else p.curves.push({ target, points: replaceStretch([{ step: start, value: base, shape: 'hold' }], points, start, points.at(-1).step) });
}

export function createMoves(app) {
  let armed = false;
  let known = null;
  let origins = null; // the same moment as `known`, as it has to be put back
  let writing = false;
  let first = null; // undo step taken before the first movement
  let last = null; // playhead of the last frame, to notice when a loop starts again
  const bases = new Map(); // target → [normalised value, what to put back] before the hand
  const passes = new Map(); // target → readings of this pass
  const written = new Set();
  const label = (id) => automationTargets(app.project).find((t) => t.id === id)?.label.replace(' · ', ': ').toLowerCase() ?? id;
  const running = () => armed && app.playing && app.audio.transport.mode === 'song';
  const touched = () => app.audio.transport.touched;

  const learn = (values = readValues(app.project)) => {
    known = values;
    origins = new Map([...values.keys()].map((id) => [id, originalOf(app.project, id)]));
  };

  function begin() {
    learn();
    first = null;
    last = null;
    bases.clear();
    passes.clear();
    written.clear();
  }

  /** The end of a pass (loop or stop): put it on the curve and give the control back to it. */
  function flush(end) {
    if (!passes.size) return;
    writing = true;
    app.live((p) => {
      for (const [target, samples] of passes) {
        const { owner } = parseTarget(target);
        if (owner !== 'master' && !trackOf(p, owner)) continue;
        const [base, original] = bases.get(target);
        writePass(p, target, samples, end, base);
        setBaseValue(p, target, original);
        written.add(target);
      }
    });
    writing = false;
    passes.clear();
    touched().clear();
    learn();
  }

  /** Called with the playhead on every frame while something plays. */
  function tick(step) {
    if (step === null || !running()) return;
    const again = last !== null && step < last - 1;
    if (again) {
      flush(app.project.loop.end);
      app.refresh();
    }
    last = step;
    return again;
  }

  return {
    get armed() { return armed; },
    get active() { return passes.size > 0; },
    toggle() {
      if (armed) {
        const some = passes.size > 0 || written.size > 0;
        this.finish();
        armed = false;
        app.refresh();
        return some || app.status('Grabar mandos, apagado.');
      }
      if (app.project.playMode !== 'song') app.setMode('song');
      armed = true;
      begin();
      app.refresh();
      app.status(app.playing ? 'Mueve un fader o un mando: queda escrito en su curva.' : 'Listo para grabar mandos. Dale a reproducir y mueve un fader o un mando.');
    },
    /** After every continuous edit. */
    note() {
      const hand = takeHand();
      if (writing || !armed || !known) return;
      const now = readValues(app.project);
      const moved = movedTargets(known, now, hand);
      // One hand moves one or two things: a new sound or preset changes many and is not a movement.
      if (running() && moved.length > 0 && moved.length <= 2) {
        const step = Math.max(0, app.position() ?? 0);
        const again = tick(step);
        first ??= app.lastUndo;
        for (const [id, v] of moved) {
          if (again) setBaseValue(app.project, id, denorm(parseTarget(id).param, v));
          if (!passes.has(id)) {
            if (!bases.has(id)) bases.set(id, [known.get(id), origins.get(id)]);
            passes.set(id, [{ step, value: known.get(id) }]);
            touched().add(id);
            app.audio.graph.release([id]);
          }
          passes.get(id).push({ step, value: v });
        }
      }
      learn(now);
    },
    /** After any other edit: it is not a movement, only the new starting point. */
    sync() { takeHand(); if (armed && !writing) learn(); },
    tick,
    /** Playback stops: write what is left and make one undo step of everything that was moved. */
    finish() {
      if (!armed || !known) return;
      if (passes.size) flush(Math.max(0, app.position() ?? last ?? 0));
      if (written.size) {
        app.mergeUndo(first, 'Grabar mandos', (a, b) => a === b || bare(a) === bare(b));
        app.status(summary(), 'good');
        armed = false; // the next playback must not write over it by accident
        app.refresh();
      }
      begin();
    },
    /** The project was replaced (undo, another song): what was being recorded no longer applies. */
    cancel() {
      if (!armed) return;
      passes.clear();
      app.audio?.transport.touched.clear();
      begin();
    },
  };

  /** A stored project without what the recording touches, to tell movements from other edits. */
  function bare(json) {
    const p = JSON.parse(json);
    p.curves = [];
    for (const id of written) setBaseValue(p, id, 0);
    return JSON.stringify(p);
  }
  function summary() {
    const list = [...written];
    const n = list.reduce((s, id) => s + (curveOf(app.project, id)?.points.length ?? 0), 0);
    return `Grabado: ${list.slice(0, 3).map(label).join(', ')}${list.length > 3 ? ` y ${list.length - 3} más` : ''} (${n} puntos). Ctrl + Z lo quita.`;
  }
}
