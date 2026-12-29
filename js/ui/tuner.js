// «Afinar y encajar»: the notes of a recording as ribbons over the keys, and its sounds on the bars of the song.
import { clipById } from '../arrange.js';
import { prepareWarps, voiceOf } from '../audio/stretcher.js';
import { trackOf } from '../project.js';
import { inScale, KEY_SOLFEGE, keyLabel, MODES } from '../theory.js';
import { trackLook } from '../tracks.js';
import { addSecondVoice, VOICES } from '../secondvoice.js';
import { marksToGrid, normalizeFix, notesOver, REACH, tidyMarks, timeMap, toKeep, tuneToKey } from '../tune.js';
import { clamp, stepSeconds } from '../util.js';
import { ratioOf } from '../warp.js';
import { audition, auditioned, stopAudition } from './audition.js';
import { button, checkbox, dialog, el, fmt, iconButton, segmented, select, slider } from './controls.js';

const STRIP = 82; // height of the time band
const KEYS = 52; // width of the names of the notes
const known = new Map(); // take → what was heard in it

const signed = (v, unit) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toString().replace('.', ',')}${unit}`;
export const pitchName = (midi) => `${KEY_SOLFEGE[((Math.round(midi) % 12) + 12) % 12]} ${Math.floor(Math.round(midi) / 12) - 1}`;
/** «La 3, 20 cents baja» */
function spoken(midi) {
  const cents = Math.round((midi - Math.round(midi)) * 100);
  return `${pitchName(midi)}${Math.abs(cents) > 4 ? `, ${Math.abs(cents)} cents ${cents > 0 ? 'alta' : 'baja'}` : ''}`;
}

export function tunerDialog(app, clipId) {
  const first = clipById(app.project, clipId);
  if (!first?.takes) return app.status('Elige antes una grabación en la línea de tiempo.', 'warn');
  const look = trackLook(trackOf(app.project, first.track));
  let take = first.active;
  let found = null; // { frames, notes, starts }
  let notes = [];
  let marks = [];
  let picked = -1;
  let from = 0; // seconds on the left edge
  let span = 8; // seconds on show
  let side = 'now';
  let drag = null;
  let run = null; // { at: clock when it began, from: seconds of the region }
  let frame = null;
  let much = 0.8;
  let flat = 0;
  let scale = true;
  let grid = 4;
  let snapMuch = 1;
  let waiting = false;

  const canvas = el('canvas', 'tuner-board');
  canvas.tabIndex = 0;
  canvas.dataset.key = 'tuner-board';
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-label', 'Notas de la voz. Izquierda y derecha eligen nota, arriba y abajo la mueven un semitono, con Mayús 10 cents, Supr la deja como se cantó.');
  const said = el('p', 'sr-only');
  said.setAttribute('aria-live', 'polite');
  const g = canvas.getContext('2d');
  const side_ = el('div', 'tuner-side');
  const foot = el('div', 'tuner-foot');
  const head = el('div', 'tuner-head');
  const d = dialog('Afinar y encajar la voz', [], { className: 'wide tuner', onClose: () => { stopAudition(); cancelAnimationFrame(frame); watch.disconnect(); } });
  const watch = new ResizeObserver(() => draw());

  // ---------- places ----------
  const clip = () => clipById(app.project, clipId);
  const buffer = () => app.buffers.get(take);
  const seconds = () => buffer()?.duration ?? 1;
  const map = () => timeMap(marks, seconds());
  /** Seconds of the corrected take ↔ steps of the song. */
  function songMap() {
    const c = clip();
    const p = app.project;
    const sps = stepSeconds(p.bpm);
    const k = ratioOf(p, c) / 2 ** ((c.pitch + c.fine / 100) / 12);
    return { toStep: (t) => c.start + ((t - c.trimMs / 1000) * k + c.nudgeMs / 1000) / sps, toTime: (s) => ((s - c.start) * sps - c.nudgeMs / 1000) / k + c.trimMs / 1000, second: k };
  }
  const box = () => ({ w: canvas.clientWidth, h: canvas.clientHeight });
  const X = (t) => KEYS + ((t - from) / span) * (box().w - KEYS);
  const T = (x) => from + ((x - KEYS) / (box().w - KEYS)) * span;
  function range() {
    const all = notes.map((n) => n.midi + n.by);
    const lo = Math.floor(Math.min(...all, 60)) - 3;
    const hi = Math.ceil(Math.max(...all, all.length ? -Infinity : 60)) + 3;
    const low = all.length ? Math.floor(Math.min(...all)) - 3 : lo;
    const more = Math.max(0, 14 - (hi - low));
    return { lo: low - Math.floor(more / 2), hi: hi + Math.ceil(more / 2) };
  }
  let view = { lo: 48, hi: 72 };
  const rowH = () => (box().h - STRIP) / (view.hi - view.lo);
  const Y = (midi) => STRIP + (view.hi - midi - 0.5) * rowH() + rowH() / 2;

  // ---------- what is stored ----------
  function load() {
    const c = clip();
    if (!c) return d.close();
    const f = c.fix?.[take];
    notes = notesOver(found?.notes.map((n) => ({ a: n.start, b: n.end, midi: Math.round(n.midi * 100) / 100 })) ?? [], (f?.notes ?? []).map((n) => ({ ...n, cut: !n.by && !n.flat })));
    marks = f?.marks.map((m) => ({ ...m })) ?? [];
    if (picked >= notes.length) picked = -1;
    const r = range();
    if (!drag && (r.lo < view.lo || r.hi > view.hi || r.hi - r.lo < view.hi - view.lo - 6 || view.fresh !== take)) view = { ...r, fresh: take };
  }
  function store(label) {
    app.commit(label, (p) => {
      const c = clipById(p, clipId);
      const fix = normalizeFix({ ...c.fix, [take]: { notes: toKeep(notes), marks } }, c.takes);
      if (fix) c.fix = fix; else delete c.fix;
    });
    side = 'now';
    load();
    paint();
  }

  // ---------- drawing ----------
  function wave(buf) {
    const data = buf.getChannelData(0);
    const per = 256;
    const out = new Float32Array(Math.ceil(data.length / per));
    let top = 1e-6;
    for (let i = 0; i < data.length; i++) { const k = (i / per) | 0; const v = Math.abs(data[i]); if (v > out[k]) out[k] = v; if (v > top) top = v; }
    return { at: (t) => (out[((t * buf.sampleRate) / per) | 0] ?? 0) / top };
  }
  let shape = null;
  function draw() {
    const { w, h } = box();
    if (!w) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const { key, mode } = app.project;
    const c = clip();
    if (!c) return;
    const R = rowH();
    // the keys of the scale, brighter on the home note
    for (let m = view.lo; m < view.hi; m++) {
      const y = Y(m) - R / 2;
      g.fillStyle = !inScale(m, key, mode) ? '#0d101a' : (m - key) % 12 === 0 ? '#1d2338' : '#151a29';
      g.fillRect(0, y, w, R - 1);
      if (inScale(m, key, mode) && (R > 13 || (m - key) % 12 === 0)) {
        g.fillStyle = (m - key) % 12 === 0 ? '#e9ecff' : '#98a1c4';
        g.font = '600 11px system-ui, sans-serif';
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.fillText(pitchName(m), KEYS - 8, y + R / 2);
      }
    }
    g.fillStyle = '#0b0e18';
    g.fillRect(0, 0, w, STRIP);
    g.save();
    g.beginPath();
    g.rect(KEYS, 0, w - KEYS, h);
    g.clip();
    // bars and beats of the song
    const s = songMap();
    const a = Math.floor(s.toStep(from));
    const b = Math.ceil(s.toStep(from + span));
    const each = (b - a) > 260 ? 16 : (b - a) > 90 ? 4 : 1;
    for (let i = Math.ceil(a / each) * each; i <= b; i += each) {
      if (i < 0) continue;
      const x = X(s.toTime(i));
      g.fillStyle = i % 16 === 0 ? 'rgb(190 200 255 / .42)' : i % 4 === 0 ? 'rgb(190 200 255 / .20)' : 'rgb(190 200 255 / .08)';
      g.fillRect(x, i % 16 === 0 ? 0 : 14, 1, h);
      if (i % 16 === 0) { g.fillStyle = '#c4cbe8'; g.font = '600 10px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(String(i / 16 + 1), x + 4, 3); }
    }
    const time = map();
    // the recording in the band, where it sounds now
    if (shape) {
      const mid = STRIP / 2 + 6;
      const half = STRIP / 2 - 14;
      const paintWave = g.createLinearGradient(0, mid - half, 0, mid + half);
      paintWave.addColorStop(0, '#dfe5ff');
      paintWave.addColorStop(0.5, look.color);
      paintWave.addColorStop(1, '#dfe5ff');
      g.fillStyle = paintWave;
      g.globalAlpha = 0.85;
      for (let x = KEYS; x < w; x += 2) { const t = T(x); if (t < 0 || t > seconds()) continue; const v = shape.at(time.back(t)) * half; g.fillRect(x, mid - v, 1.4, Math.max(1, v * 2)); }
      g.globalAlpha = 1;
      for (const at of found?.starts ?? []) {
        const x = X(time.out(at));
        if (x < KEYS || x > w || marks.some((m) => Math.abs(m.at - at) < 0.03)) continue;
        g.fillStyle = 'rgb(233 236 255 / .55)';
        g.beginPath(); g.moveTo(x - 4, STRIP); g.lineTo(x + 4, STRIP); g.lineTo(x, STRIP - 7); g.fill();
      }
    }
    // what the region leaves out
    g.fillStyle = 'rgb(5 7 14 / .62)';
    const [x0, x1] = [X(s.toTime(c.start)), X(s.toTime(c.start + c.length))];
    if (x0 > KEYS) g.fillRect(KEYS, 0, x0 - KEYS, h);
    if (x1 < w) g.fillRect(Math.max(KEYS, x1), 0, w - x1, h);
    // notes
    notes.forEach((n, i) => {
      const xa = X(time.out(n.a));
      const xb = X(time.out(n.b));
      if (xb < KEYS || xa > w) return;
      const at = n.midi + n.by;
      const y = Y(at);
      const mine = i === picked;
      if (Math.abs(n.by) > 0.4) {
        const was = Y(n.midi);
        g.setLineDash([3, 3]);
        g.strokeStyle = 'rgb(233 236 255 / .5)';
        g.beginPath(); g.roundRect(xa, was - R * 0.32, Math.max(3, xb - xa), R * 0.64, Math.min(R * 0.3, 7)); g.stroke();
        g.setLineDash([]);
      }
      // the body follows how loud it was sung
      const steps = Math.max(2, Math.min(200, Math.round((xb - xa) / 3)));
      const body = new Path2D();
      const size = (u) => R * (0.22 + 0.34 * Math.sqrt(shape?.at(n.a + (n.b - n.a) * u) ?? 0.5)) * Math.min(1, 0.35 + 5 * Math.min(u, 1 - u));
      body.moveTo(xa, y);
      for (let k = 0; k <= steps; k++) body.lineTo(xa + ((xb - xa) * k) / steps, y - size(k / steps));
      for (let k = steps; k >= 0; k--) body.lineTo(xa + ((xb - xa) * k) / steps, y + size(k / steps));
      body.closePath();
      const fill = g.createLinearGradient(0, y - R / 2, 0, y + R / 2);
      const good = Math.abs(at - Math.round(at)) < 0.15 && inScale(Math.round(at), key, mode);
      fill.addColorStop(0, good ? '#ffffff' : '#fff3d6');
      fill.addColorStop(0.28, good ? look.color : '#ffb454');
      fill.addColorStop(1, good ? look.color : '#d97a2b');
      g.fillStyle = fill;
      g.shadowColor = good ? look.color : '#ffb454';
      g.shadowBlur = mine ? 16 : 5;
      g.globalAlpha = side === 'before' ? 0.45 : 0.92;
      g.fill(body);
      g.shadowBlur = 0;
      g.globalAlpha = 1;
      if (mine) { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke(body); g.lineWidth = 1; }
      // the line that was really sung
      if (found) {
        const line = new Path2D();
        let open = false;
        for (let k = Math.round(n.a * 100); k <= n.b * 100; k++) {
          const f = found.frames[k];
          if (!f || Math.abs(f - n.midi) > (k - n.a * 100 < 4 || n.b * 100 - k < 5 ? 0.9 : 1.6)) { open = false; continue; }
          const x = X(time.out(Math.min(n.b, k / 100 + 0.02)));
          const yy = Y(at + (f - n.midi) * (1 - n.flat));
          if (open) line.lineTo(x, yy); else line.moveTo(x, yy);
          open = true;
        }
        g.strokeStyle = 'rgb(10 12 22 / .8)';
        g.lineWidth = 3.4;
        g.lineJoin = 'round';
        g.stroke(line);
        g.strokeStyle = '#ffffff';
        g.lineWidth = 1.5;
        g.stroke(line);
        g.lineWidth = 1;
      }
    });
    // marks
    marks.forEach((m, i) => {
      const x = X(m.to);
      if (x < KEYS - 8 || x > w + 8) return;
      const mine = drag?.mark === i;
      g.fillStyle = mine ? '#ffffff' : 'rgb(255 209 102 / .75)';
      g.fillRect(x - 0.5, 14, mine ? 2 : 1, h);
      g.fillStyle = '#ffd166';
      g.strokeStyle = '#1a1405';
      g.beginPath(); g.moveTo(x, STRIP - 17); g.lineTo(x + 7, STRIP - 9); g.lineTo(x, STRIP - 1); g.lineTo(x - 7, STRIP - 9); g.closePath(); g.fill(); g.stroke();
    });
    if (run && auditioned()) {
      const now = (app.audio.ctx.currentTime - run.at + run.from) / s.second + c.trimMs / 1000 - c.nudgeMs / 1000 / s.second;
      const x = X(now);
      g.fillStyle = '#ffffff';
      g.shadowColor = look.color;
      g.shadowBlur = 12;
      g.fillRect(x, 0, 2, h);
      g.shadowBlur = 0;
    }
    g.restore();
    if (!found) { g.fillStyle = '#c4cbe8'; g.font = '600 14px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('Escuchando la grabación…', w / 2, STRIP + (h - STRIP) / 2); }
  }

  // ---------- hearing ----------
  async function hear() {
    if (auditioned()) { stopAudition(); return paint(); }
    const c = clip();
    const { fix, ...plain } = c;
    const alone = side === 'before' ? plain : c;
    waiting = true;
    paint();
    try { await prepareWarps({ ...app.project, clips: [{ ...alone, active: take, comp: undefined }] }, app.buffers); } catch (err) { app.status(`No se pudo ajustar el audio: ${err.message}`, 'warn'); }
    waiting = false;
    if (!canvas.isConnected) return;
    const s = songMap();
    const at = picked >= 0 ? Math.max(0, map().out(notes[picked].a) - 0.4) : Math.max(0, from);
    const steps = clamp(s.toStep(at) - c.start, 0, Math.max(0, c.length - 1));
    audition(app, alone, take, { from: steps });
    run = { at: app.audio.ctx.currentTime + 0.05, from: steps * stepSeconds(app.project.bpm) };
    paint();
    const tick = () => { draw(); if (auditioned()) frame = requestAnimationFrame(tick); else { run = null; paint(); } };
    frame = requestAnimationFrame(tick);
  }

  // ---------- changes ----------
  function tell(i) { const n = notes[i]; said.textContent = n ? `Nota ${i + 1} de ${notes.length}: ${spoken(n.midi + n.by)}` : ''; }
  function pick(i, show = false) {
    picked = i;
    const n = notes[i];
    if (n && show) { const t = map().out(n.a); if (t < from || t > from + span * 0.85) from = clamp(t - span * 0.25, 0, Math.max(0, seconds() - span)); }
    tell(i);
    paint();
  }
  function shift(i, by, label = 'Afinar nota') {
    const n = notes[i];
    if (!n) return;
    n.by = Math.round(clamp(by, -REACH, REACH) * 100) / 100;
    store(label);
    tell(i);
  }
  const whole = (n, dir) => { const at = n.midi + n.by; const goal = Math.abs(at - Math.round(at)) < 0.02 ? Math.round(at) + dir : dir > 0 ? Math.ceil(at) : Math.floor(at); return goal - n.midi; };
  function cut() {
    const n = notes[picked];
    // The best place to cut is where the voice changes most; without a change, the middle.
    let at = (n.a + n.b) / 2;
    let most = 0.25;
    for (let k = Math.round(n.a * 100) + 6; k < n.b * 100 - 6; k++) { const x = Math.abs((found.frames[k + 4] || n.midi) - (found.frames[k - 4] || n.midi)); if (x > most) { most = x; at = k / 100; } }
    if (at - n.a < 0.05 || n.b - at < 0.05) return app.status('Esa nota es demasiado corta para partirla.', 'warn');
    const part = (a, b) => { const list = [...found.frames.slice(Math.round(a * 100), Math.round(b * 100))].filter(Boolean).sort((x, y) => x - y); return { a, b, midi: Math.round((list[list.length >> 1] ?? n.midi) * 100) / 100, by: n.by, flat: n.flat, cut: true }; };
    notes.splice(picked, 1, part(n.a, at), part(at, n.b));
    store('Partir nota');
  }
  const outside = () => { const c = clip(); const s = songMap(); const m = map(); return (t) => { const x = s.toStep(m.out(t)); return x < c.start - 0.5 || x > c.start + c.length; }; };
  function tuneAll() {
    const out = outside();
    const { key, mode } = app.project;
    const next = tuneToKey(notes, { key, mode, much, flat, scale });
    notes = notes.map((n, i) => (out(n.a) && out(n.b) ? n : next[i]));
    store('Afinar toda la voz');
    const moved = notes.filter((n) => n.by || n.flat).length;
    app.status(`${moved} ${moved === 1 ? 'nota afinada' : 'notas afinadas'}. Compara con «Antes».`, 'good');
  }
  function placeAll() {
    const s = songMap();
    const step = s.toTime(grid) - s.toTime(0);
    const out = outside();
    marks = marksToGrid((found?.starts ?? []).filter((t) => !out(t)), { grid: step, first: s.toTime(0), much: snapMuch, seconds: seconds() });
    store('Encajar al compás');
    app.status(`${marks.length} ataques puestos en el compás.`, 'good');
  }

  // ---------- pointer and keys ----------
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const markAt = (x) => marks.findIndex((m) => Math.abs(X(m.to) - x) < 9);
  const noteAt = (x, y) => { const m = map(); return notes.findIndex((n) => x >= X(m.out(n.a)) - 2 && x <= X(m.out(n.b)) + 2 && Math.abs(y - Y(n.midi + n.by)) < Math.max(11, rowH() * 0.6)); };
  canvas.addEventListener('pointerdown', (e) => {
    if (!found || e.button) return;
    const { x, y } = spot(e);
    canvas.setPointerCapture(e.pointerId);
    if (y < STRIP) {
      let i = markAt(x);
      if (i < 0) {
        const m = map();
        const near = found.starts.find((t) => Math.abs(X(m.out(t)) - x) < 9);
        if (near !== undefined) { const mark = { at: near, to: m.out(near) }; marks = tidyMarks([...marks, mark]); i = marks.findIndex((k) => Math.abs(k.at - near) < 0.002); }
      }
      if (i >= 0) { drag = { mark: i, x, to: marks[i].to, moved: false }; draw(); return; }
    } else {
      const i = noteAt(x, y);
      if (i >= 0) { drag = { note: i, y, by: notes[i].by, moved: false }; pick(i); return; }
    }
    drag = { pan: x, from, moved: false };
  });
  canvas.addEventListener('pointermove', (e) => {
    const { x, y } = spot(e);
    if (!drag) { canvas.style.cursor = y < STRIP ? (markAt(x) >= 0 || found?.starts.some((t) => Math.abs(X(map().out(t)) - x) < 9) ? 'ew-resize' : 'copy') : noteAt(x, y) >= 0 ? 'ns-resize' : 'grab'; return; }
    if (drag.mark !== undefined) {
      const m = marks[drag.mark];
      if (Math.abs(x - drag.x) > 2) drag.moved = true;
      if (!drag.moved) return;
      const wide = (span / (box().w - KEYS)) * (x - drag.x);
      let to = drag.to + wide;
      if (!e.altKey && !e.shiftKey) { // to the nearest line of the song when it is close
        const s = songMap();
        const line = s.toTime(Math.round(s.toStep(to)));
        if (Math.abs(X(line) - X(to)) < 7) to = line;
      }
      m.to = clamp(to, (marks[drag.mark - 1]?.to ?? 0) + 0.04, (marks[drag.mark + 1]?.to ?? seconds()) - 0.04);
    } else if (drag.note !== undefined) {
      if (Math.abs(y - drag.y) > 3) drag.moved = true;
      if (!drag.moved) return;
      const n = notes[drag.note];
      const at = n.midi + drag.by - (y - drag.y) / rowH();
      n.by = clamp((e.altKey || e.shiftKey ? at : Math.round(at)) - n.midi, -REACH, REACH);
    } else {
      if (Math.abs(x - drag.pan) > 3) drag.moved = true;
      from = clamp(drag.from - ((x - drag.pan) / (box().w - KEYS)) * span, 0, Math.max(0, seconds() - span));
    }
    draw();
  });
  const drop = () => {
    const was = drag;
    drag = null;
    if (!was) return;
    if (was.mark !== undefined) return was.moved ? store('Mover un sonido') : draw();
    if (was.note !== undefined && was.moved) { store('Afinar nota'); return tell(was.note); }
    if (was.pan !== undefined && !was.moved) return pick(-1);
    paint();
  };
  canvas.addEventListener('pointerup', drop);
  canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('dblclick', (e) => {
    const { x, y } = spot(e);
    if (y >= STRIP) { const i = noteAt(x, y); if (i >= 0) { notes[i].by = 0; notes[i].flat = 0; store('Dejar la nota como se cantó'); } return; }
    const i = markAt(x);
    if (i >= 0) marks.splice(i, 1);
    else { const t = T(x); marks = tidyMarks([...marks, { at: map().back(t), to: t }]); }
    store(i >= 0 ? 'Quitar marca' : 'Poner marca');
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey) zoom(e.deltaY > 0 ? 1.25 : 0.8, T(spot(e).x));
    else { from = clamp(from + (span * (e.deltaX || e.deltaY)) / 900, 0, Math.max(0, seconds() - span)); draw(); }
  }, { passive: false });
  canvas.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) return;
    const n = notes[picked];
    const act = {
      ArrowRight: () => pick(Math.min(notes.length - 1, picked + 1), true), ArrowLeft: () => pick(Math.max(0, picked - 1), true),
      ArrowUp: () => n && shift(picked, e.shiftKey ? n.by + 0.1 : whole(n, 1)), ArrowDown: () => n && shift(picked, e.shiftKey ? n.by - 0.1 : whole(n, -1)),
      Delete: () => { if (n) { n.flat = 0; shift(picked, 0, 'Dejar la nota como se cantó'); } }, ' ': hear, '+': () => zoom(0.8), '-': () => zoom(1.25),
    }[e.key];
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    act();
  });
  function zoom(by, at = from + span / 2) {
    const next = clamp(span * by, 0.8, Math.max(1, seconds()));
    from = clamp(at - ((at - from) / span) * next, 0, Math.max(0, seconds() - next));
    span = next;
    draw();
  }

  // ---------- panels ----------
  function paint() {
    const p = app.project;
    const c = clip();
    if (!c) return;
    const n = notes[picked];
    const held = document.activeElement?.dataset?.key;
    const takes = c.comp ? [...new Set(c.comp.map((x) => x.take))] : [];
    head.replaceChildren(
      el('span', 'tuner-key', `${keyLabel(p.key)} ${MODES[p.mode].name.toLowerCase()}`),
      ...(takes.length > 1 ? [select({ label: 'Toma', className: 'inline', key: 'tuner-take', options: takes.map((id) => [id, p.pool.find((x) => x.id === id)?.name ?? 'Toma']), value: take, onChange: (v) => { take = v; picked = -1; found = null; listen(); } })] : []),
      el('span', 'spacer'),
      iconButton('minus', 'Ver más tiempo', () => zoom(1.25), { key: 'tuner-out' }), iconButton('plus', 'Ver más de cerca', () => zoom(0.8), { key: 'tuner-in' }),
      button('Ver toda', () => { from = 0; span = seconds(); draw(); }, { className: 'btn small', key: 'tuner-all' }));
    const busy = !found;
    const one = n ? el('section', 'tuner-card one',
      el('h3', '', pitchName(n.midi + n.by)), el('p', 'muted', `Se cantó en ${spoken(n.midi)}${n.by ? `. Ahora va ${signed(Math.round(n.by * 100) / 100, Math.abs(n.by) === 1 ? ' semitono' : ' semitonos')}` : ''}.`),
      el('div', 'row-wrap', button('Medio tono abajo', () => shift(picked, whole(n, -1)), { className: 'btn small', icon: 'down', key: 'tuner-down' }), button('Medio tono arriba', () => shift(picked, whole(n, 1)), { className: 'btn small', icon: 'up', key: 'tuner-up' })),
      slider({ label: 'Quitar temblor', key: 'tuner-flat', min: 0, max: 1, step: 0.05, value: n.flat, format: fmt.pct, onInput: (v) => { n.flat = v; draw(); clearTimeout(flatTimer); flatTimer = setTimeout(() => store('Quitar temblor de la nota'), 350); } }),
      el('div', 'row-wrap', button('Partir', cut, { className: 'btn small', icon: 'scissors', key: 'tuner-cut', title: 'Divide la nota donde la voz cambia de altura' }), button('Como se cantó', () => { n.flat = 0; shift(picked, 0, 'Dejar la nota como se cantó'); }, { className: 'btn small', icon: 'undo', key: 'tuner-reset', disabled: !n.by && !n.flat })))
      : el('section', 'tuner-card one empty', el('h3', '', busy ? 'Un momento' : notes.length ? `${notes.length} ${notes.length === 1 ? 'nota' : 'notas'}` : 'No oigo notas claras'),
        el('p', 'muted', busy ? 'Busco las notas y los ataques de la grabación.' : notes.length ? 'Arrastra una nota arriba o abajo para cambiarla. Las naranjas quedan fuera de la tonalidad o entre dos teclas.' : 'Funciona con una sola voz o un instrumento que toque nota a nota. En acordes y baterías puedes encajar los golpes al compás.'));
    side_.replaceChildren(one,
      el('section', 'tuner-card', el('h3', '', 'Toda la voz'),
        slider({ label: 'Cuánto afina', key: 'tuner-much', min: 0.1, max: 1, step: 0.05, value: much, format: fmt.pct, onInput: (v) => { much = v; }, title: 'Todas van a su tecla. Al 100 % quedan clavadas; con menos conservan parte de su desviación y suenan a persona.' }),
        slider({ label: 'Quitar temblor', key: 'tuner-allflat', min: 0, max: 1, step: 0.05, value: flat, format: fmt.pct, onInput: (v) => { flat = v; }, title: 'Al 100 % suena a robot, que también es un efecto.' }),
        checkbox({ label: `Solo notas de ${keyLabel(p.key)} ${MODES[p.mode].name.toLowerCase().replace(/ \(.*/, '')}`, checked: scale, key: 'tuner-scale', onChange: (v) => { scale = v; } }),
        button('Afinar todo', tuneAll, { className: 'btn accent', icon: 'spark', key: 'tuner-go', disabled: busy || !notes.length })),
      el('section', 'tuner-card', el('h3', '', 'Al compás'),
        segmented([[4, '1/4'], [2, '1/8'], [1, '1/16']], grid, (v) => { grid = v; paint(); }, 'Rejilla'),
        slider({ label: 'Cuánto encaja', key: 'tuner-snap', min: 0.1, max: 1, step: 0.05, value: snapMuch, format: fmt.pct, onInput: (v) => { snapMuch = v; } }),
        button('Encajar todo', placeAll, { className: 'btn', icon: 'magnet', key: 'tuner-place', disabled: busy || !found?.starts.length || c.reverse, title: 'Lleva cada ataque a la línea más cercana. También puedes arrastrarlos de uno en uno en la banda de arriba.' }),
        el('p', 'hint', 'En la banda de arriba, arrastra un triángulo para mover ese sonido. Doble clic pone o quita una marca.')),
      el('section', 'tuner-card', el('h3', '', 'Segunda voz'), el('p', 'muted', 'Canta lo mismo en otras notas de la tonalidad, en una pista nueva.'),
        el('div', 'tuner-voices', ...VOICES.map(([id, name, , why]) => button(name, () => voice(id, name), { className: 'btn small', key: `tuner-voice:${id}`, title: why, disabled: busy || !notes.length })))));
    const touched = Boolean(c.fix?.[take]);
    foot.replaceChildren(
      button(waiting ? 'Preparando…' : auditioned() ? 'Parar' : 'Oír', hear, { className: 'btn accent', icon: auditioned() ? 'stop' : 'play', key: 'tuner-hear', disabled: busy || waiting }),
      segmented([['before', 'Antes'], ['now', 'Ahora']], side, (v) => { side = v; if (auditioned()) { stopAudition(); hear(); } paint(); }, 'Comparar'),
      el('span', 'spacer'),
      iconButton('undo', 'Deshacer', () => { app.run.undo(); load(); paint(); }, { key: 'tuner-undo' }), iconButton('redo', 'Rehacer', () => { app.run.redo(); load(); paint(); }, { key: 'tuner-redo' }),
      button('Quitar los arreglos', () => { notes = notes.map((x) => ({ ...x, by: 0, flat: 0, cut: false })); marks = []; store('Quitar los arreglos de la voz'); }, { className: 'btn', key: 'tuner-clear', disabled: !touched }),
      button('Listo', () => d.close(), { className: 'btn', icon: 'check', key: 'tuner-done' }));
    if (held && !d.node.contains(document.activeElement)) d.node.querySelector(`[data-key="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
    draw();
  }
  let flatTimer = null;
  function voice(id, name) {
    const made = app.commit(`Segunda voz: ${name.toLowerCase()}`, (p) => addSecondVoice(p, clipId, take, notes, id));
    if (!made) return app.status('No caben más pistas en la canción.', 'warn');
    app.status(`Pista nueva con la voz en ${name.toLowerCase()}. Ajusta su volumen en el mezclador.`, 'good');
  }

  async function listen() {
    paint();
    const id = take;
    try {
      if (!buffer()) throw new Error('el audio de esta toma no está en este navegador');
      shape = wave(buffer());
      if (!known.has(id)) { known.set(id, await voiceOf(buffer())); if (known.size > 6) known.delete(known.keys().next().value); }
      if (id !== take || !canvas.isConnected) return;
      found = known.get(id);
    } catch (err) {
      found = { frames: [], notes: [], starts: [] };
      app.status(`No se pudo analizar: ${err.message}.`, 'warn');
    }
    load();
    const s = songMap();
    from = clamp(s.toTime(clip().start) - 0.1, 0, seconds());
    span = clamp(Math.min(seconds() - from, 8), 1, seconds());
    paint();
  }

  d.fill([el('div', 'tuner-body', head, el('div', 'tuner-main', canvas, side_), foot, said)]);
  watch.observe(canvas);
  listen();
  canvas.focus({ preventScroll: true });
  return d;
}
