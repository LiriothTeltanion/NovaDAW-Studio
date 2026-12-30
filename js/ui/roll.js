// Piano roll: draw, move, stretch and shape notes of one instrument in the current pattern.
import { editNotes, MAX_STEPS, notesOf, patternSteps, TICKS, trackOf } from '../project.js';
import { degreePitch, inScale, MODES, snapToScale } from '../theory.js';
import { trackLook } from '../tracks.js';
import { clamp, midiToName } from '../util.js';
import { button, el, iconButton, menu, redraw, select } from './controls.js';
import { NOTE_TOOLS, notePanel } from './notepanel.js';
import { LANES, laneSpec, laneValue, noteStrip, setLane } from './notestrip.js';
import { singPanel } from './sing.js';
import { cssVar } from './theme.js';

const LOW = 21;
const HIGH = 108;
const ROW = 15;
const KEYS_W = 58;
const FORCE_H = 58;
const HEIGHT = (HIGH - LOW + 1) * ROW;
const SNAPS = [[4, 'Negra'], [2, 'Corchea'], [4 / 3, 'Tresillo de corchea'], [1, 'Semicorchea'], [2 / 3, 'Tresillo de semicorchea'], [0.5, 'Fusa'], [0, 'Libre']];
const CHORDS = { single: ['Una nota', [0]], power: ['Quinta', null], triad: ['Tríada', [0, 2, 4]], seventh: ['Séptima', [0, 2, 4, 6]], add9: ['Con novena', [0, 2, 4, 8]] };
const black = (pitch) => [1, 3, 6, 8, 10].includes(pitch % 12);

export function rollPanel(app) {
  let root = null;
  let canvas = null;
  let keys = null;
  let force = null;
  let layer = null; // what the voice draws while somebody sings
  let scroller = null;
  let cursorNode = null;
  let chosen = new Set(); // indexes into the note list
  let owner = '';
  let lastLength = 2;
  let cursor = { step: 0, pitch: 60 };
  let clip = [];
  let scrolled = '';
  const lit = new Set();
  const panel = notePanel(app, {
    list: () => list(), track: () => track(), total: () => total(), picks: () => [...chosen].sort((a, b) => a - b), redraw: () => draw(),
    settle: (picks) => { chosen = new Set(picks); }, focus: () => requestAnimationFrame(() => requestAnimationFrame(() => canvas?.focus({ preventScroll: true }))),
  });

  const strip = noteStrip(app, { notes: () => [...chosen].map((i) => list()[i]).filter(Boolean), track: () => track(), changed: () => draw() });
  const sing = singPanel(app, {
    track: () => track(), redraw: () => (root?.isConnected ? app.refresh() : undefined), layer: () => (layer?.isConnected ? layer : null), y: (pitch) => y(pitch), zoom: () => zoom(), row: ROW,
    place(step, pitch) {
      if (!cursorNode) return;
      if (step === null) cursorNode.hidden = true;
      if (typeof step === 'number') {
        cursorNode.hidden = false;
        cursorNode.style.transform = `translateX(${step * zoom()}px)`;
        const x = step * zoom();
        if (x > scroller.scrollLeft + scroller.clientWidth - KEYS_W - 60 || x < scroller.scrollLeft) scroller.scrollLeft = Math.max(0, x - 60);
      }
      if (pitch !== undefined && (y(pitch) < scroller.scrollTop + ROW * 2 || y(pitch) > scroller.scrollTop + scroller.clientHeight - FORCE_H - ROW * 3)) scroller.scrollTop = y(pitch) - (scroller.clientHeight - FORCE_H) / 2;
    },
  });
  app.openSing = () => { app.setUi({ dockTab: 'roll', dockOpen: true }); if (!sing.on) sing.open(); };
  const lane = () => (LANES[app.ui.rollLane] ? app.ui.rollLane : 'vel');

  const track = () => {
    const t = trackOf(app.project, app.sel.track);
    return t?.type === 'synth' ? t : app.project.tracks.find((x) => x.type === 'synth');
  };
  const list = () => notesOf(app.pattern(), track().id);
  const zoom = () => app.ui.rollZoom;
  const total = () => sing.steps || patternSteps(app.pattern());
  const grid = () => app.ui.rollSnap || 1 / TICKS;
  const snap = (v, mode = Math.round) => mode(v / grid() + 1e-6) * grid();
  const tick = (v) => Math.round(v * TICKS) / TICKS;
  const y = (pitch) => (HIGH - pitch) * ROW;
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return { step: (e.clientX - r.left) / zoom(), pitch: HIGH - Math.floor((e.clientY - r.top) / ROW) };
  };
  const hit = ({ step, pitch }) => {
    const notes = list();
    for (let i = notes.length - 1; i >= 0; i--) if (notes[i].pitch === pitch && step >= notes[i].step && step < notes[i].step + Math.max(notes[i].length, 0.35)) return i;
    return -1;
  };
  const fit = (pitch) => clamp(app.ui.scaleLock ? snapToScale(pitch, app.project.key, app.project.mode) : pitch, LOW, HIGH);

  /** Change the chosen notes (or all of them when nothing is chosen) as one step. */
  function edit(label, fn, { all = true } = {}) {
    if (!list().length || (!chosen.size && !all)) return;
    app.commit(label, (p) => {
      const notes = editNotes(p.patterns[p.currentPattern], track().id);
      const which = chosen.size ? [...chosen].map((i) => notes[i]).filter(Boolean) : notes;
      fn(which, notes);
      for (const n of which) {
        n.length = tick(clamp(n.length, 0.25, MAX_STEPS));
        n.step = tick(clamp(n.step, 0, MAX_STEPS - 1));
        n.pitch = clamp(Math.round(n.pitch), LOW, HIGH);
      }
    });
  }

  function chordAt(pitch) {
    const { key, mode } = app.project;
    const shape = CHORDS[app.ui.chord] ?? CHORDS.single;
    if (app.ui.chord === 'power') return [pitch, pitch + 7, pitch + 12];
    if (app.ui.chord === 'single') return [pitch];
    const n = MODES[mode].steps.length;
    for (let d = -3 * n; d < 6 * n; d++) if (degreePitch(key, mode, d, 48) === snapToScale(pitch, key, mode)) return shape[1].map((x) => degreePitch(key, mode, d + x, 48));
    return [pitch];
  }

  function add(step, pitch, length = lastLength) {
    const pitches = chordAt(fit(pitch)).filter((x) => x <= HIGH);
    app.commit(pitches.length > 1 ? 'Poner acorde' : 'Poner nota', (p) => {
      const notes = editNotes(p.patterns[p.currentPattern], track().id);
      chosen = new Set(pitches.map((x) => notes.push({ step: tick(step), pitch: x, length: tick(Math.min(length, Math.max(0.25, total() - step))), velocity: 0.8 }) - 1));
    }, { render: false });
    pitches.forEach((x) => app.audition(track().id, x, 0.8, 0.3));
  }

  function removeNotes(which) {
    app.commit(which.size > 1 ? 'Borrar notas' : 'Borrar nota', (p) => {
      const pattern = p.patterns[p.currentPattern];
      pattern.notes[track().id] = notesOf(pattern, track().id).filter((_, i) => !which.has(i));
      if (!pattern.notes[track().id].length) delete pattern.notes[track().id];
    });
    chosen.clear();
  }

  // ---------- drawing ----------

  function draw() {
    if (!canvas?.isConnected) return;
    const p = app.project;
    const t = track();
    const steps = total();
    const z = zoom();
    const w = Math.round(steps * z);
    const ratio = devicePixelRatio || 1;
    const setup = (c, cw, ch) => {
      c.width = Math.round(cw * ratio);
      c.height = Math.round(ch * ratio);
      c.style.width = `${cw}px`;
      c.style.height = `${ch}px`;
      const g = c.getContext('2d');
      g.scale(ratio, ratio);
      return g;
    };
    const color = trackLook(t).color;
    const V = { bg: cssVar('--grid'), alt: cssVar('--grid-alt'), line: cssVar('--line'), strong: cssVar('--line-strong'), text: cssVar('--text'), muted: cssVar('--muted'), sel: cssVar('--select'), root: cssVar('--grid-root') };
    const g = setup(canvas, w, HEIGHT);
    for (let pitch = LOW; pitch <= HIGH; pitch++) {
      g.fillStyle = pitch % 12 === p.key % 12 ? V.root : inScale(pitch, p.key, p.mode) ? V.bg : V.alt;
      g.fillRect(0, y(pitch), w, ROW - 1);
    }
    const sub = grid() < 1 && grid() * z > 6 ? grid() : z > 9 ? 1 : 4;
    for (let s = 0; s <= steps + 0.001; s += sub) {
      const step = Math.round(s * 1000) / 1000;
      g.fillStyle = step % 4 === 0 ? V.strong : V.line;
      g.fillRect(Math.round(s * z), 0, step % 16 === 0 ? 2 : 1, HEIGHT);
    }
    if (app.ui.ghost) {
      for (const other of p.tracks) {
        if (other.id === t.id || other.type !== 'synth') continue;
        g.fillStyle = `${trackLook(other).color}38`;
        for (const n of notesOf(app.pattern(), other.id)) if (n.step < steps) g.fillRect(n.step * z + 1, y(n.pitch) + 4, Math.max(2, n.length * z - 2), ROW - 9);
      }
    }
    g.font = '600 10px "Segoe UI", system-ui, sans-serif';
    g.textBaseline = 'middle';
    // With a tool open: where the notes were, as outlines, under where they would go.
    const notes = panel.draft?.notes ?? list();
    const marked = panel.draft ? new Set(chosen.size ? panel.draft.picks : []) : chosen;
    if (panel.draft) {
      g.strokeStyle = V.muted;
      g.lineWidth = 1;
      for (const i of panel.draft.from) {
        const n = list()[i];
        g.strokeRect(n.step * z + 1.5, y(n.pitch) + 1.5, Math.max(4, n.length * z - 2.5), ROW - 4);
      }
    }
    notes.forEach((n, i) => {
      const on = marked.has(i);
      const nw = Math.max(4, n.length * z - 1.5);
      g.globalAlpha = n.step >= steps ? 0.25 : 0.45 + 0.55 * n.velocity;
      g.fillStyle = on ? V.sel : color;
      g.beginPath();
      g.roundRect(n.step * z + 1, y(n.pitch) + 1, nw, ROW - 3, 3);
      g.fill();
      g.globalAlpha = 1;
      if (on) {
        g.strokeStyle = V.text;
        g.lineWidth = 1.5;
        g.stroke();
      }
      if (n.x) ornament(g, n, z, nw);
      if (nw > 26) {
        g.fillStyle = '#0a0a14';
        g.fillText(n.syl ?? midiToName(n.pitch), n.step * z + 5, y(n.pitch) + ROW / 2);
      }
    });
    if (document.activeElement === canvas && !chosen.size) {
      g.strokeStyle = V.sel;
      g.lineWidth = 2;
      g.strokeRect(cursor.step * z + 1, y(cursor.pitch) + 1, Math.max(6, grid() * z - 2), ROW - 3);
    }

    const k = setup(keys, KEYS_W, HEIGHT);
    for (let pitch = LOW; pitch <= HIGH; pitch++) {
      const b = black(pitch);
      k.fillStyle = lit.has(pitch) ? color : b ? '#1a1a26' : '#e9e7f2';
      k.fillRect(0, y(pitch), b ? KEYS_W * 0.62 : KEYS_W, ROW - 1);
      if (b) {
        k.fillStyle = '#d5d3e0';
        k.fillRect(KEYS_W * 0.62, y(pitch), KEYS_W * 0.38, ROW - 1);
      }
      if (pitch % 12 === 0 || pitch % 12 === p.key % 12) {
        k.fillStyle = b ? '#ffffff' : '#1a1a26';
        k.font = '600 10px "Segoe UI", system-ui, sans-serif';
        k.textBaseline = 'middle';
        k.fillText(midiToName(pitch), 6, y(pitch) + ROW / 2);
      }
    }

    setup(layer, w, HEIGHT);
    if (sing.on) sing.paint();

    const f = setup(force, w, FORCE_H);
    f.fillStyle = V.bg;
    f.fillRect(0, 0, w, FORCE_H);
    const [min, max] = laneSpec(lane());
    const low = lane() === 'vel' ? 0 : min;
    const level = (v) => FORCE_H - 4 - ((v - low) / (max - low)) * (FORCE_H - 8);
    const base = low < 0 ? level(0) : FORCE_H;
    if (low < 0) { f.fillStyle = V.strong; f.fillRect(0, base, w, 1); }
    notes.forEach((n, i) => {
      f.fillStyle = marked.has(i) ? V.sel : color;
      const top = level(laneValue(n, lane()));
      f.fillRect(n.step * z + 1, Math.min(top, base), 3, Math.abs(base - top));
      f.beginPath();
      f.arc(n.step * z + 2.5, top, 3.5, 0, 7);
      f.fill();
    });
    strip.draw();
    canvas.setAttribute('aria-label', describe());
  }

  /** Small marks on a note with its own character: how it comes in, how it leaves, and a wave for the vibrato. */
  function ornament(g, n, z, nw) {
    const x = n.step * z + 1;
    const top = y(n.pitch) + 1;
    g.save();
    g.strokeStyle = '#0a0a14';
    g.lineWidth = 1.6;
    g.beginPath();
    if (n.x.bend) { g.moveTo(x + 1, top + (n.x.bend < 0 ? ROW - 4 : 1)); g.lineTo(x + Math.min(9, nw * 0.4), top + (ROW - 3) / 2); }
    if (n.x.fall) { g.moveTo(x + nw - Math.min(9, nw * 0.4), top + (ROW - 3) / 2); g.lineTo(x + nw - 1, top + (n.x.fall < 0 ? ROW - 4 : 1)); }
    if (n.x.vib) for (let i = 0, from = x + nw * 0.45; from + i < x + nw - 3; i++) g[i ? 'lineTo' : 'moveTo'](from + i, top + ROW - 5 + Math.sin(i * 0.9) * 1.6);
    g.stroke();
    if (n.x.art || n.x.tone || n.x.pan) { g.fillStyle = '#0a0a14'; g.beginPath(); g.arc(x + nw - 4, top + 4, 1.8, 0, 7); g.fill(); }
    g.restore();
  }

  function describe() {
    const notes = list();
    if (chosen.size === 1) {
      const n = notes[[...chosen][0]];
      if (n) return `${midiToName(n.pitch)}, compás ${Math.floor(n.step / 16) + 1}, paso ${(n.step % 16) + 1}, dura ${n.length} pasos, fuerza ${Math.round(n.velocity * 100)} %`;
    }
    return `Piano roll de ${track().name}: ${notes.length} notas${chosen.size ? `, ${chosen.size} elegidas` : ''}. Flechas: mover. Intro: poner o quitar nota en ${midiToName(cursor.pitch)}.`;
  }

  // ---------- pointer ----------

  function drag(node, e, onMove, onEnd) {
    node.setPointerCapture(e.pointerId);
    const end = () => {
      node.removeEventListener('pointermove', onMove);
      onEnd();
    };
    node.addEventListener('pointermove', onMove);
    node.addEventListener('lostpointercapture', end, { once: true });
  }

  /** Notes cannot be edited by hand while a tool shows its draft. */
  function busy() {
    if (sing.live) { app.status('Termina de cantar para editar a mano.', 'warn'); return true; }
    if (panel.on) app.status('Aplica o cancela los cambios del panel para volver a editar a mano.', 'warn');
    return panel.on;
  }

  function down(e) {
    canvas.focus({ preventScroll: true });
    if (busy()) return;
    const pos = at(e);
    const i = hit(pos);
    if (e.button === 2) {
      // Right button: rub out everything it passes over.
      let gone = false;
      const rub = (m) => {
        const k = hit(at(m));
        if (k < 0) return;
        if (!gone) app.commit('Borrar notas', () => {}, { render: false });
        gone = true;
        app.live((p) => p.patterns[p.currentPattern].notes[track().id].splice(k, 1));
        chosen.clear();
        draw();
      };
      rub(e);
      return drag(canvas, e, rub, () => app.refresh());
    }
    if (e.button !== 0) return;
    if (i < 0 && (e.shiftKey || e.ctrlKey)) return lasso(e, pos);
    if (i < 0) {
      add(clamp(snap(pos.step, Math.floor), 0, total() - 0.25), pos.pitch);
      draw();
      return stretch(e, pos, 'r', true);
    }
    if (e.shiftKey || e.ctrlKey) {
      if (chosen.has(i)) chosen.delete(i);
      else chosen.add(i);
      return draw();
    }
    if (!chosen.has(i)) chosen = new Set([i]);
    const n = list()[i];
    draw();
    const inEdge = (n.step + n.length - pos.step) * zoom() < Math.min(9, n.length * zoom() * 0.3);
    if (inEdge) stretch(e, pos, 'r');
    else move(e, pos, i, e.altKey);
  }

  function lasso(e, from) {
    const base = new Set(chosen);
    const box = el('div', 'marquee');
    canvas.parentElement.append(box);
    drag(canvas, e, (m) => {
      const to = at(m);
      const [a, b] = [from.step, to.step].sort((x, z) => x - z);
      const [lo, hi] = [from.pitch, to.pitch].sort((x, z) => x - z);
      Object.assign(box.style, { left: `${a * zoom()}px`, width: `${(b - a) * zoom()}px`, top: `${y(hi)}px`, height: `${(hi - lo + 1) * ROW}px` });
      chosen = new Set(base);
      list().forEach((n, i) => { if (n.pitch >= lo && n.pitch <= hi && n.step < b && n.step + n.length > a) chosen.add(i); });
      draw();
    }, () => { box.remove(); app.refresh(); });
  }

  /** Drag chosen notes; with Alt a copy stays behind. */
  function move(e, from, index, copy) {
    const notes = list();
    const start = [...chosen].map((i) => ({ ...notes[i], i }));
    const lead = notes[index];
    const origin = { step: lead.step, pitch: lead.pitch };
    let begun = false;
    let heard = lead.pitch;
    app.audition(track().id, lead.pitch, lead.velocity, 0.25);
    drag(canvas, e, (m) => {
      const to = at(m);
      const ds = Math.max(snap(origin.step + to.step - from.step) - origin.step, -Math.min(...start.map((n) => n.step)));
      const pitch = fit(origin.pitch + to.pitch - from.pitch);
      const dp = pitch - origin.pitch;
      if (!begun && !ds && !dp) return;
      if (!begun) {
        app.commit(copy ? 'Copiar notas' : 'Mover notas', (p) => {
          if (!copy) return;
          const own = editNotes(p.patterns[p.currentPattern], track().id);
          chosen = new Set(start.map((n) => { const { i, ...rest } = n; n.i = own.push(rest) - 1; return n.i; }));
        }, { render: false });
        begun = true;
      }
      app.live((p) => {
        const own = p.patterns[p.currentPattern].notes[track().id];
        for (const n of start) {
          own[n.i].step = tick(clamp(n.step + ds, 0, total() - 0.25));
          own[n.i].pitch = start.length > 1 && app.ui.scaleLock ? fit(n.pitch + dp) : clamp(n.pitch + dp, LOW, HIGH);
        }
      });
      if (pitch !== heard) app.audition(track().id, pitch, 0.7, 0.2);
      heard = pitch;
      draw();
    }, () => app.refresh());
  }

  function stretch(e, from, _side, fresh = false) {
    const start = [...chosen].map((i) => ({ i, length: list()[i].length, step: list()[i].step }));
    let begun = fresh;
    drag(canvas, e, (m) => {
      const to = at(m).step;
      if (Math.abs(to - from.step) * zoom() < 4) return;
      if (!begun) app.commit('Alargar notas', () => {}, { render: false });
      begun = true;
      app.live((p) => {
        const own = p.patterns[p.currentPattern].notes[track().id];
        for (const n of start) {
          const end = fresh ? snap(to, Math.ceil) : snap(n.step + n.length + to - from.step);
          own[n.i].length = tick(clamp(end - n.step, Math.max(0.25, app.ui.rollSnap || 0.25), total() - n.step));
          lastLength = own[n.i].length;
        }
      });
      draw();
    }, () => app.refresh());
  }

  function forceDown(e) {
    if (busy()) return;
    let begun = false;
    const apply = (m) => {
      const r = force.getBoundingClientRect();
      const step = (m.clientX - r.left) / zoom();
      const [min, max, rest] = laneSpec(lane());
      const low = lane() === 'vel' ? 0 : min;
      let v = clamp(low + (max - low) * (1 - (m.clientY - r.top - 4) / (r.height - 8)), min, max);
      if (low < 0 && Math.abs(v - rest) < (max - low) * 0.035) v = rest;
      if (['bend', 'fall'].includes(lane()) && !m.shiftKey) v = Math.round(v / 100) * 100;
      const near = list().map((n, i) => [Math.abs(n.step - step), i]).filter(([d, i]) => d * zoom() < 10 && (!chosen.size || chosen.has(i)));
      if (!near.length) return;
      if (!begun) app.commit(`${LANES[lane()][0]} de las notas`, () => {}, { render: false });
      begun = true;
      const best = Math.min(...near.map(([d]) => d));
      app.live((p) => near.filter(([d]) => d === best).forEach(([, i]) => setLane(p.patterns[p.currentPattern].notes[track().id][i], lane(), v)));
      draw();
    };
    apply(e);
    drag(force, e, apply, () => app.refresh());
  }

  // ---------- keyboard ----------

  function keydown(e) {
    const ctrl = e.ctrlKey || e.metaKey;
    const done = () => { e.preventDefault(); e.stopPropagation(); };
    const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const dy = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (ctrl && e.code === 'KeyA') { chosen = new Set(list().map((_, i) => i)); done(); return panel.on ? panel.compute() : draw(); }
    if (panel.on) {
      if (e.key === 'Escape') { done(); return panel.close(); }
      if (e.key === 'Enter') { done(); return panel.accept(); }
      if (dx || dy || ['Delete', 'Backspace'].includes(e.key) || (ctrl && /^Key[CXVD]$/.test(e.code))) { done(); busy(); }
      return;
    }
    if (ctrl && (e.code === 'KeyC' || e.code === 'KeyX') && chosen.size) {
      clip = [...chosen].map((i) => ({ ...list()[i] }));
      done();
      if (e.code === 'KeyX') removeNotes(new Set(chosen));
      return app.status(`${clip.length} notas copiadas.`);
    }
    if (ctrl && e.code === 'KeyV' && clip.length) { done(); return pasteNotes(clip, cursor.step); }
    if (ctrl && e.code === 'KeyD' && chosen.size) {
      done();
      const src = [...chosen].map((i) => ({ ...list()[i] }));
      const from = Math.min(...src.map((n) => n.step));
      const span = Math.ceil((Math.max(...src.map((n) => n.step + n.length)) - from) / 4) * 4;
      return pasteNotes(src, from + span);
    }
    if (ctrl) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { done(); return chosen.size ? removeNotes(new Set(chosen)) : undefined; }
    if (e.key === 'Escape' && chosen.size) { done(); chosen.clear(); return draw(); }
    if (e.key === 'Enter') {
      done();
      const i = hit({ step: cursor.step + 0.01, pitch: cursor.pitch });
      if (i >= 0) return removeNotes(new Set([i]));
      add(cursor.step, cursor.pitch);
      chosen.clear();
      return app.refresh();
    }
    if (!dx && !dy) return;
    done();
    if (!chosen.size) {
      cursor = { step: clamp(cursor.step + (dx ?? 0) * grid(), 0, total() - grid()), pitch: clamp(cursor.pitch + (dy ?? 0) * (e.shiftKey ? 12 : 1), LOW, HIGH) };
      if (dy) app.audition(track().id, cursor.pitch, 0.6, 0.15);
      reveal(cursor);
      return draw();
    }
    if (dx && e.shiftKey) return edit('Alargar notas', (w) => w.forEach((n) => { n.length = Math.max(0.25, n.length + dx * grid()); }));
    if (dx) return edit('Mover notas', (w) => w.forEach((n) => { n.step += dx * grid(); }));
    edit(e.shiftKey ? 'Subir o bajar una octava' : 'Mover notas', (w) => w.forEach((n) => { n.pitch = e.shiftKey ? n.pitch + dy * 12 : stepPitch(n.pitch, dy); }));
    const first = list()[[...chosen][0]];
    if (first) app.audition(track().id, first.pitch, 0.7, 0.2);
  }

  /** Next pitch up or down, staying on the scale when it is locked. */
  function stepPitch(pitch, d) {
    let next = pitch + d;
    while (app.ui.scaleLock && !inScale(next, app.project.key, app.project.mode)) next += d;
    return next;
  }

  function pasteNotes(src, step) {
    const from = Math.min(...src.map((n) => n.step));
    app.commit('Pegar notas', (p) => {
      const notes = editNotes(p.patterns[p.currentPattern], track().id);
      chosen = new Set();
      for (const n of src) if (step + n.step - from < total()) chosen.add(notes.push({ ...n, step: tick(step + n.step - from) }) - 1);
    });
  }

  function reveal({ step, pitch }) {
    const x = step * zoom();
    if (x < scroller.scrollLeft || x > scroller.scrollLeft + scroller.clientWidth - KEYS_W - 40) scroller.scrollLeft = x - 80;
    if (y(pitch) < scroller.scrollTop || y(pitch) > scroller.scrollTop + scroller.clientHeight - FORCE_H - 30) scroller.scrollTop = y(pitch) - scroller.clientHeight / 2;
  }

  function viewMenu(anchor) {
    const { ui } = app;
    menu(anchor, [
      { title: 'Qué se ve y se puede pintar' },
      { text: 'Solo notas de la escala', checked: ui.scaleLock, run: () => app.setUi({ scaleLock: !ui.scaleLock }) },
      { text: 'Las notas de las otras pistas', checked: ui.ghost, run: () => app.setUi({ ghost: !ui.ghost }) },
      { text: 'Carácter por nota: afinación, brillo, deslizar…', checked: ui.noteStrip, run: () => app.setUi({ noteStrip: !ui.noteStrip }) },
    ]);
  }

  function toolMenu(anchor) {
    menu(anchor, [
      { title: chosen.size ? `${chosen.size} notas elegidas` : 'Todas las notas' },
      ...NOTE_TOOLS.map((t) => ({ text: `${t.done}…`, icon: t.icon, run: () => panel.open(t.id, { grid: app.ui.rollSnap }) })),
      '-',
      { text: 'Ajustar a la escala', icon: 'keys', run: () => edit('Ajustar a la escala', (w) => w.forEach((n) => { n.pitch = snapToScale(n.pitch, app.project.key, app.project.mode); })) },
      { text: 'Ligar hasta la siguiente', icon: 'right', run: () => edit('Ligar notas', (w, all) => { const starts = [...new Set(all.map((n) => n.step))].sort((a, b) => a - b); w.forEach((n) => { n.length = (starts.find((s) => s > n.step) ?? total()) - n.step; }); }) },
      { text: 'Acortar a la mitad', run: () => edit('Acortar notas', (w) => w.forEach((n) => { n.length /= 2; })) },
      '-',
      { text: 'Subir una octava', icon: 'up', run: () => edit('Subir una octava', (w) => w.forEach((n) => { n.pitch += 12; })) },
      { text: 'Bajar una octava', icon: 'down', run: () => edit('Bajar una octava', (w) => w.forEach((n) => { n.pitch -= 12; })) },
      { text: 'Invertir en el tiempo', icon: 'loop', run: () => edit('Invertir notas', (w) => { const a = Math.min(...w.map((n) => n.step)); const b = Math.max(...w.map((n) => n.step + n.length)); w.forEach((n) => { n.step = a + b - n.step - n.length; }); }) },
    ]);
  }

  let seen = null; // where the notes were left when another tab opened
  return {
    render(node) {
      root = node;
      const { ui } = app;
      const t = track();
      if (!t) return redraw(root, el('p', 'empty', 'Añade un instrumento para escribir notas.'));
      const id = `${t.id}|${app.project.currentPattern}`;
      if (owner !== id) chosen.clear();
      owner = id;
      const view = scroller?.isConnected ? [scroller.scrollLeft, scroller.scrollTop] : seen; // out of the page it always reads zero
      for (const i of chosen) if (i >= list().length) chosen.delete(i);
      canvas = el('canvas', 'roll-canvas');
      canvas.tabIndex = 0;
      canvas.setAttribute('role', 'application');
      canvas.dataset.key = 'roll';
      keys = el('canvas', 'roll-keys');
      keys.setAttribute('aria-hidden', 'true');
      force = el('canvas', 'roll-force');
      force.setAttribute('aria-hidden', 'true');
      layer = el('canvas', 'roll-sing');
      layer.setAttribute('aria-hidden', 'true');
      cursorNode = el('i', 'roll-playhead');
      cursorNode.hidden = true;
      canvas.addEventListener('pointerdown', down);
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('pointermove', (e) => {
        if (e.buttons) return;
        const pos = at(e);
        const i = hit(pos);
        const n = list()[i];
        canvas.style.cursor = !n ? 'crosshair' : (n.step + n.length - pos.step) * zoom() < Math.min(9, n.length * zoom() * 0.3) ? 'ew-resize' : 'grab';
      });
      canvas.addEventListener('keydown', keydown);
      canvas.addEventListener('focus', draw);
      canvas.addEventListener('blur', draw);
      force.addEventListener('pointerdown', forceDown);
      keys.addEventListener('pointerdown', (e) => {
        const play = (m) => {
          const pitch = HIGH - Math.floor((m.clientY - keys.getBoundingClientRect().top) / ROW);
          if (lit.has(pitch)) return;
          lit.clear();
          lit.add(pitch);
          app.audition(t.id, pitch, 0.85, 0.4);
          draw();
        };
        play(e);
        drag(keys, e, play, () => { lit.clear(); draw(); });
      });
      const corner = el('div', 'roll-corner', select({ label: 'Qué se dibuja abajo', hideLabel: true, className: 'lane-pick', key: 'roll-lane', options: Object.entries(LANES).map(([id, [name]]) => [id, name]), value: lane(), onChange: (v) => app.setUi({ rollLane: v }) }));
      corner.title = LANES[lane()][1];
      scroller = el('div', 'roll-scroll', el('div', 'roll-grid', keys, el('div', 'roll-notes', canvas, layer, cursorNode), corner, force));
      scroller.addEventListener('scroll', (e) => { if (e.currentTarget.isConnected) seen = [e.currentTarget.scrollLeft, e.currentTarget.scrollTop]; });
      scroller.addEventListener('wheel', (e) => {
        if (!e.ctrlKey) return;
        e.preventDefault();
        ui.rollZoom = clamp(ui.rollZoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), 6, 90);
        app.saveUi();
        draw();
      }, { passive: false });
      const synths = app.project.tracks.filter((x) => x.type === 'synth');
      root.classList.toggle('sing-on', sing.on);
      redraw(root, el('div', 'panel-bar',
        select({ label: 'Instrumento', className: 'inline', key: 'roll-track', options: synths.map((x) => [x.id, x.name]), value: t.id, onChange: (v) => app.selectTrack(v) }),
        select({ label: 'Rejilla', className: 'inline', key: 'roll-snap', options: SNAPS, value: ui.rollSnap, onChange: (v) => app.setUi({ rollSnap: Number(v) }) }),
        select({ label: 'Al pintar', className: 'inline', key: 'roll-chord', options: Object.entries(CHORDS).map(([k, [name]]) => [k, name]), value: ui.chord, onChange: (v) => app.setUi({ chord: v }) }),
        button('Ver', (e) => viewMenu(e.currentTarget), { className: 'btn small', icon: 'gear', title: 'Escala, otras pistas y carácter por nota', key: 'roll-view' }),
        button('Cantar', () => sing.toggle(), { className: 'btn small', icon: 'mic', pressed: sing.on, title: 'Canta, silba o tararea y las notas quedan escritas aquí', key: 'roll-sing' }),
        button('Retocar', (e) => toolMenu(e.currentTarget), { className: 'btn small', icon: 'spark', key: 'roll-tools' }),
        button('Lo que acabo de tocar', () => app.run.recall(), { className: 'btn small', icon: 'undo', title: 'Recupera las notas del último minuto, aunque no estuvieras grabando', key: 'roll-recall' }),
        el('span', 'spacer'),
        el('span', 'hint roll-hint', 'Clic pone, arrastra para mover o alargar, clic derecho borra. Mayús + arrastrar elige varias.'),
        iconButton('minus', 'Alejar', () => { ui.rollZoom = clamp(ui.rollZoom / 1.3, 6, 90); app.setUi({}); }, { key: 'roll-out' }),
        iconButton('plus', 'Acercar', () => { ui.rollZoom = clamp(ui.rollZoom * 1.3, 6, 90); app.setUi({}); }, { key: 'roll-in' })), sing.node, strip.node, panel.on ? el('div', 'roll-side', scroller, panel.node) : scroller);
      if (panel.on) panel.compute();
      else draw();
      if (view) scroller.scrollTo(...view); // the canvases only have their size after drawing
      if (scrolled !== id) {
        scrolled = id;
        const pitches = list().map((n) => n.pitch);
        const middle = pitches.length ? (Math.min(...pitches) + Math.max(...pitches)) / 2 : t.kind === 'bass' ? 38 : 62;
        cursor = { step: 0, pitch: clamp(Math.round(middle), LOW, HIGH) };
        scroller.scrollTop = y(middle) - (scroller.clientHeight - FORCE_H) / 2;
        scroller.scrollLeft = 0;
      }
    },
    setPlayhead(step, mode) {
      if (!cursorNode || sing.live) return;
      if (step === null && panel.on) panel.sync();
      let local = null;
      if (step !== null && mode === 'pattern') local = step % total();
      if (step !== null && mode === 'song') {
        const c = app.project.clips.find((x) => x.track === track()?.id && x.pattern === app.project.currentPattern && step >= x.start && step < x.start + x.length);
        if (c) local = (step - c.start + c.offset) % total();
      }
      cursorNode.hidden = local === null;
      if (local !== null) cursorNode.style.transform = `translateX(${local * zoom()}px)`;
    },
    onNote(pitch, on) {
      if (on) lit.add(pitch);
      else lit.delete(pitch);
      draw();
    },
  };
}
