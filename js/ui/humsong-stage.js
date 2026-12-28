// The lit stage of «Tararear y crear música»: the voice as a ribbon of light, and the notes it becomes on top.
// Only drawing and hands: what the notes mean lives in js/humsong.js.
import { KEY_SOLFEGE } from '../theory.js';
import { stepper } from '../humsong/pulse.js';
import { clamp, midiToName } from '../util.js';
import { el } from './controls.js';

const LEFT = 52;
const RIGHT = 16;
const TOP = 30;
const BOTTOM = 18;
const BASE = [['hat', 'Charles', '#ffe28a'], ['openhat', 'Charles abierto', '#ffc46b'], ['snare', 'Caja', '#7ee8ff'], ['kick', 'Bombo', '#ff7a8a']];
// The sounds somebody taught get their own row, above the usual four.
const MORE_LANES = [['crash', 'Plato', '#ffd6f2'], ['clap', 'Palma', '#ff9bd2'], ['rim', 'Aro', '#b8ffd9'], ['tom', 'Tom', '#ffab6b']];
let LANES = BASE;
export const BEAT_KINDS = [...MORE_LANES, ...BASE].map(([id, name]) => [id, name]);
const LIVE = 7; // seconds of voice on screen while recording
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const isBlack = (n) => [1, 3, 6, 8, 10].includes(((n % 12) + 12) % 12);

/** Light along a line of { x, y, r }: wide and faint first, a white thread at the end. */
function ribbon(g, run, colors) {
  if (run.length < 2) return;
  const paint = g.createLinearGradient(run[0].x, 0, run.at(-1).x + 1, 0);
  colors.forEach((c, i) => paint.addColorStop(i / (colors.length - 1), c));
  g.globalCompositeOperation = 'lighter';
  for (const [wide, extra, alpha, fill] of [[3.4, 9, 0.07, paint], [2.1, 4, 0.14, paint], [1, 1.2, 0.62, paint], [0.32, 0.5, 0.85, '#fff']]) {
    g.globalAlpha = alpha;
    g.fillStyle = fill;
    // Curves through the middle of each pair of points, and both ends fade to a point.
    const half = (i) => (run[i].r * wide + extra) * Math.min(1, (Math.min(i, run.length - 1 - i) + 0.15) / Math.min(4, run.length / 2));
    g.beginPath();
    g.moveTo(run[0].x, run[0].y);
    for (let i = 0; i < run.length - 1; i++) g.quadraticCurveTo(run[i].x, run[i].y - half(i), (run[i].x + run[i + 1].x) / 2, (run[i].y - half(i) + run[i + 1].y - half(i + 1)) / 2);
    g.lineTo(run.at(-1).x, run.at(-1).y);
    for (let i = run.length - 1; i > 0; i--) g.quadraticCurveTo(run[i].x, run[i].y + half(i), (run[i].x + run[i - 1].x) / 2, (run[i].y + half(i) + run[i - 1].y + half(i - 1)) / 2);
    g.closePath();
    g.fill();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}
/** The same voice over the notes: a thread fine enough to compare, that never hides them. */
function thread(g, run) {
  if (run.length < 2) return;
  const path = () => { g.beginPath(); run.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); };
  g.lineJoin = 'round';
  g.lineCap = 'round';
  for (const [width, color] of [[9, 'rgb(255 132 72 / .16)'], [5, 'rgb(40 8 24 / .6)'], [2.4, '#ff8a4c'], [0.9, '#ffe3bd']]) { g.lineWidth = width; g.strokeStyle = color; path(); }
}
const WARM = ['#ff7a5c', '#ffc46b', '#ff6fae', '#ffb46b'];
const smooth = (run) => run.map((p, i) => ({ ...p, r: (run[Math.max(0, i - 2)].r + run[Math.max(0, i - 1)].r + p.r + run[Math.min(run.length - 1, i + 1)].r + run[Math.min(run.length - 1, i + 2)].r) / 5 }));

function glowDot(g, x, y, r, color, alpha = 1) {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, '#fff');
  light.addColorStop(0.18, color);
  light.addColorStop(1, 'transparent');
  g.globalCompositeOperation = 'lighter';
  g.globalAlpha = alpha;
  g.fillStyle = light;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
}

/** @param {{ onSelect(i), onPitch(i, pitch), onDrop(i, pitch), onKind(i, kind), onDelete(i), onMerge(i) }} hands */
export function humStage(hands) {
  const canvas = el('canvas', 'hs-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'application');
  const spoken = el('p', 'sr-only');
  spoken.setAttribute('aria-live', 'polite');
  const node = el('div', 'hs-view', canvas, spoken);
  const g = canvas.getContext('2d');
  const paper = document.createElement('canvas');
  let data = { mode: 'idle' };
  let size = { w: 0, h: 0, dpr: 1 };
  let live = [];
  let sparks = [];
  let play = null; // () => step now, or null
  let frame = 0;
  let view = { lo: 55, hi: 74 };
  let drag = null;
  let dirty = true;

  const total = () => (data.bars ?? 4) * 16;
  const stepX = (s) => LEFT + (s / total()) * (size.w - LEFT - RIGHT);
  const rowH = () => (size.h - TOP - BOTTOM) / (view.hi - view.lo + 1);
  const pitchY = (p) => size.h - BOTTOM - (p - view.lo + 0.5) * rowH();
  const laneY = (kind) => TOP + (size.h - TOP - BOTTOM) * ((LANES.findIndex(([id]) => id === kind) + 0.5) / LANES.length);

  function fit() {
    const w = Math.round(canvas.clientWidth);
    const h = Math.round(canvas.clientHeight);
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (!w || !h || (w === size.w && h === size.h && dpr === size.dpr)) return;
    size = { w, h, dpr };
    for (const c of [canvas, paper]) Object.assign(c, { width: w * dpr, height: h * dpr });
    dirty = true;
    wake();
  }
  const watcher = new ResizeObserver(fit);
  watcher.observe(canvas);

  // ---------- still picture ----------

  function grid(p) {
    for (let n = view.lo; n <= view.hi; n++) {
      const y = pitchY(n) - rowH() / 2;
      p.fillStyle = isBlack(n) ? 'rgb(6 4 18 / .42)' : 'rgb(10 8 26 / .22)';
      p.fillRect(LEFT, y, size.w - LEFT - RIGHT, rowH());
      // Piano on the left edge, the reference everybody knows.
      p.fillStyle = '#e9e4f7';
      p.fillRect(8, y, 38, rowH() + 0.5);
      if (isBlack(n)) { p.fillStyle = '#b9b2cf'; p.fillRect(8, y + rowH() / 2, 38, 0.7); p.fillStyle = '#1b1730'; p.beginPath(); p.roundRect(8, y + rowH() * 0.08, 23, rowH() * 0.84, [0, 2.5, 2.5, 0]); p.fill(); } else if ([4, 11].includes(((n % 12) + 12) % 12)) { p.fillStyle = '#b9b2cf'; p.fillRect(8, y, 38, 0.7); }
      if (n % 12 === 0 || (data.key !== undefined && ((n - data.key) % 12 + 12) % 12 === 0)) {
        p.fillStyle = data.key !== undefined && ((n - data.key) % 12 + 12) % 12 === 0 ? 'rgb(255 196 107 / .13)' : 'rgb(255 255 255 / .035)';
        p.fillRect(LEFT, y, size.w - LEFT - RIGHT, rowH());
      }
      if (n % 12 === 0 && rowH() > 7) { p.fillStyle = '#2b2546'; p.font = '600 9px system-ui'; p.textAlign = 'right'; p.fillText(midiToName(n), 43, pitchY(n) + 3); }
    }
  }
  function bars(p) {
    p.font = '600 11px system-ui';
    p.textAlign = 'left';
    for (let s = 0; s <= total(); s += 4) {
      const bar = s % 16 === 0;
      if (!bar && (size.w / total()) * 4 < 9) continue;
      p.fillStyle = bar ? 'rgb(255 255 255 / .26)' : 'rgb(255 255 255 / .08)';
      p.fillRect(Math.round(stepX(s)), bar ? 12 : TOP, 1, size.h - BOTTOM - (bar ? 12 : TOP));
      if (bar && s < total()) { p.fillStyle = 'rgb(255 255 255 / .72)'; p.fillText(String(s / 16 + 1), stepX(s) + 6, 22); }
    }
  }
  function voice(p) {
    const { line, clock } = data;
    if (!line) return;
    const at = stepper(clock);
    let run = [];
    const flush = () => { thread(p, run); run = []; };
    const end = stepX(total());
    for (let i = 0; i < line.midi.length; i++) {
      const x = stepX(at(i * line.hop));
      if (!line.midi[i] || x < LEFT || x > end) { flush(); continue; }
      const m = clamp(line.midi[i], view.lo - 0.4, view.hi + 0.4);
      if (run.length && Math.abs(run.at(-1).m - m) > 5) flush();
      run.push({ x, y: pitchY(m), m });
    }
    flush();
  }
  function breath(p) {
    const { line, clock } = data;
    if (!line) return;
    const at = stepper(clock);
    const loud = Math.max(...line.level, 1e-6);
    p.fillStyle = 'rgb(255 180 110 / .5)';
    for (let i = 0; i < line.level.length; i += 2) {
      const x = stepX(at(i * line.hop));
      if (x < LEFT || x > size.w - RIGHT) continue;
      const h = 26 * Math.sqrt(line.level[i] / loud);
      p.fillRect(x, size.h - BOTTOM - h, 1, h);
    }
  }
  const box = (n) => ({ x: stepX(n.step) + 1, y: pitchY(n.pitch) - rowH() / 2 - 1, w: Math.max(6, stepX(n.step + n.length) - stepX(n.step) - 2), h: Math.max(9, rowH() + 1) });

  function note(p, n, { lit = 0, chosen = false } = {}) {
    const b = box(n);
    const strong = 0.5 + 0.5 * (n.velocity ?? 0.8);
    p.save();
    p.shadowColor = data.color;
    p.shadowBlur = (10 + 26 * lit) * size.dpr;
    p.globalAlpha = 0.5 + 0.4 * strong;
    p.fillStyle = `color-mix(in srgb, ${data.color} ${lit ? 70 : 84}%, ${lit ? '#fff' : '#120c26'})`;
    p.beginPath();
    p.roundRect(b.x, b.y, b.w, b.h, Math.min(6, b.h / 2));
    p.fill();
    p.shadowBlur = 0;
    // Glass: light falls from above and the lower edge keeps the colour.
    const shine = p.createLinearGradient(0, b.y, 0, b.y + b.h);
    shine.addColorStop(0, 'rgb(255 255 255 / .62)');
    shine.addColorStop(0.42, 'rgb(255 255 255 / .1)');
    shine.addColorStop(1, 'rgb(0 0 0 / .22)');
    p.globalAlpha = 0.9;
    p.fillStyle = shine;
    p.fill();
    p.lineWidth = chosen ? 2.4 : 1;
    p.strokeStyle = chosen ? '#fff' : 'rgb(255 255 255 / .5)';
    p.stroke();
    if (b.w > 34 && b.h > 12) {
      p.fillStyle = 'rgb(16 8 32 / .92)';
      p.font = `700 ${Math.min(12, b.h - 3)}px system-ui`;
      p.textAlign = 'left';
      p.fillText(KEY_SOLFEGE[((n.pitch % 12) + 12) % 12], b.x + 6, b.y + b.h / 2 + 4);
    }
    p.restore();
  }
  function hit(p, h, { lit = 0, chosen = false } = {}) {
    const color = LANES.find(([id]) => id === h.kind)[2];
    const r = 7 + 9 * h.power;
    glowDot(p, stepX(h.step), laneY(h.kind), r * (2.1 + 1.6 * lit), color, 0.55 + 0.45 * lit);
    p.fillStyle = lit ? '#fff' : color;
    p.beginPath();
    p.arc(stepX(h.step), laneY(h.kind), r * 0.55, 0, 7);
    p.fill();
    if (chosen) { p.strokeStyle = '#fff'; p.lineWidth = 2; p.beginPath(); p.arc(stepX(h.step), laneY(h.kind), r + 3, 0, 7); p.stroke(); }
  }

  function drawPaper() {
    dirty = false;
    const p = paper.getContext('2d');
    p.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    p.clearRect(0, 0, size.w, size.h);
    if (data.mode === 'tune') {
      grid(p);
      bars(p);
      data.notes.forEach((n, i) => { if (!drag || drag.i !== i) note(p, n, { chosen: data.selected === i }); });
      voice(p);
    } else if (data.mode === 'beat') {
      LANES.forEach(([id, name, color], i) => {
        const h = (size.h - TOP - BOTTOM) / LANES.length;
        p.fillStyle = i % 2 ? 'rgb(10 8 26 / .24)' : 'rgb(6 4 18 / .4)';
        p.fillRect(LEFT, TOP + i * h, size.w - LEFT - RIGHT, h);
        p.fillStyle = color;
        p.font = '650 11px system-ui';
        p.textAlign = 'left';
        p.fillText(name, LEFT + 8, TOP + i * h + 15);
        p.fillRect(LEFT - 6, laneY(id) - 12, 3, 24);
      });
      bars(p);
      breath(p);
      data.hits.forEach((h, i) => hit(p, h, { chosen: data.selected === i }));
    }
  }

  // ---------- moving picture ----------

  function drawLive(now) {
    const t0 = live.at(-1)?.t ?? now;
    const heard = live.filter((x) => x.midi && t0 - x.t < LIVE);
    if (heard.length) {
      const lo = Math.min(...heard.map((x) => x.midi)) - 4;
      const hi = Math.max(...heard.map((x) => x.midi)) + 4;
      const grow = Math.max(0, 18 - (hi - lo)) / 2;
      view.lo += (lo - grow - view.lo) * 0.06;
      view.hi += (hi + grow - view.hi) * 0.06;
    }
    const head = size.w * 0.8;
    const x = (t) => head - ((t0 - t) / LIVE) * head;
    g.strokeStyle = 'rgb(255 255 255 / .07)';
    g.lineWidth = 1;
    for (let n = Math.ceil(view.lo); n <= view.hi; n++) if (!isBlack(n)) { g.beginPath(); g.moveTo(0, pitchY(n)); g.lineTo(size.w, pitchY(n)); g.stroke(); if (n % 12 === 0) { g.fillStyle = 'rgb(255 255 255 / .55)'; g.font = '600 11px system-ui'; g.fillText(midiToName(n), 14, pitchY(n) - 4); } }
    // The air under the voice: how loud it is, also when it has no pitch.
    if (live.length > 1) {
      const air = g.createLinearGradient(0, size.h - 110, 0, size.h);
      air.addColorStop(0, 'rgb(255 190 130 / .5)');
      air.addColorStop(1, 'rgb(255 110 120 / .06)');
      g.fillStyle = air;
      g.beginPath();
      g.moveTo(x(live[0].t), size.h);
      for (const p of live) g.lineTo(x(p.t), size.h - 100 * Math.sqrt(p.level));
      g.lineTo(x(live.at(-1).t), size.h);
      g.fill();
    }
    let run = [];
    for (const p of live) {
      if (!p.midi || (run.length && Math.abs(run.at(-1).m - p.midi) > 5)) { ribbon(g, smooth(run), WARM); run = []; }
      if (p.midi) run.push({ x: x(p.t), y: pitchY(p.midi), m: p.midi, r: 1.5 + 8 * Math.sqrt(p.level) });
    }
    ribbon(g, smooth(run), WARM);
    const last = live.at(-1);
    if (last?.midi) {
      const y = pitchY(last.midi);
      glowDot(g, head, y, 46 + 90 * Math.sqrt(last.level), '#ffb46b', 0.9);
      g.fillStyle = '#fff';
      g.font = '700 22px system-ui';
      g.textAlign = 'left';
      const near = Math.round(last.midi);
      g.fillText(KEY_SOLFEGE[((near % 12) + 12) % 12], head + 40, y + 8);
      if (!still() && Math.random() < 0.7) sparks.push({ x: head, y, vx: -40 - 90 * Math.random(), vy: (Math.random() - 0.5) * 90, born: now, life: 0.6 + Math.random() * 0.9 });
    }
    sparks = sparks.filter((s) => now - s.born < s.life);
    for (const s of sparks) { const a = now - s.born; glowDot(g, s.x + s.vx * a, s.y + s.vy * a + 26 * a * a, 7, '#ffd9a0', 1 - a / s.life); }
  }
  function drawIdle(now) {
    const t = still() ? 2 : now * 0.5;
    for (const [k, high, shift] of [[0, 0.16, 0], [1, 0.1, 1.9]]) {
      const run = [];
      for (let x = -20; x <= size.w + 20; x += 9) {
        const u = x / size.w;
        const swell = Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.7;
        run.push({ x, y: size.h * (0.4 + k * 0.03) + size.h * high * swell * (Math.sin(u * 7 + t + shift) + 0.45 * Math.sin(u * 15 - t * 1.4 + shift)), r: 1 + 5 * swell * (0.6 + 0.4 * Math.sin(u * 11 + t * 1.3 + shift)) });
      }
      ribbon(g, run, k ? ['#7a5cff', '#ff6fae', '#5cc8ff'] : WARM);
    }
  }

  function draw(ms) {
    frame = 0;
    if (!node.isConnected || !size.w) return;
    if (dirty) drawPaper();
    g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
    g.clearRect(0, 0, size.w, size.h);
    if (data.mode === 'live') drawLive(ms / 1000);
    else if (data.mode === 'idle') drawIdle(ms / 1000);
    else {
      g.drawImage(paper, 0, 0, size.w, size.h);
      if (drag) note(g, { ...data.notes[drag.i], pitch: drag.pitch }, { lit: 0.6, chosen: true });
      const step = play?.();
      if (step !== null && step !== undefined) {
        for (const n of data.notes ?? []) if (step >= n.step && step < n.step + n.length) note(g, n, { lit: 1 - 0.55 * ((step - n.step) / n.length) });
        for (const h of data.hits ?? []) if (step >= h.step && step < h.step + 2) hit(g, h, { lit: 1 - (step - h.step) / 2 });
        const x = stepX(step);
        // A long tune does not fit: the picture walks with the sound.
        const roll = node.parentElement;
        if (roll.scrollWidth > roll.clientWidth + 4 && (x < roll.scrollLeft + 20 || x > roll.scrollLeft + roll.clientWidth - 60)) roll.scrollLeft = x - 70;
        const beam = g.createLinearGradient(x - 60, 0, x, 0);
        beam.addColorStop(0, 'transparent');
        beam.addColorStop(1, 'rgb(255 255 255 / .16)');
        g.fillStyle = beam;
        g.fillRect(x - 60, TOP - 8, 60, size.h - TOP - BOTTOM + 8);
        g.fillStyle = '#fff';
        g.fillRect(x - 1, TOP - 8, 2, size.h - TOP - BOTTOM + 8);
      }
    }
    if (data.mode === 'live' || play || (data.mode === 'idle' && !still())) wake();
  }
  function wake() { if (!frame) frame = requestAnimationFrame(draw); }

  // ---------- hands ----------

  function under(e) {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (data.mode === 'tune') for (let i = data.notes.length - 1; i >= 0; i--) { const b = box(data.notes[i]); if (x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 4 && y <= b.y + b.h + 4) return { i, x, y }; }
    if (data.mode === 'beat') { const i = data.hits.findIndex((h) => Math.hypot(x - stepX(h.step), y - laneY(h.kind)) < 18); return { i, x, y }; }
    return { i: -1, x, y };
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (data.mode !== 'tune' && data.mode !== 'beat') return;
    const at = under(e);
    hands.onSelect(at.i < 0 ? null : at.i);
    if (at.i < 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = data.mode === 'tune' ? { i: at.i, from: data.notes[at.i].pitch, y: at.y, pitch: data.notes[at.i].pitch } : null;
    if (data.mode === 'beat') canvas.onpointerup = (up) => { const r = canvas.getBoundingClientRect(); const lane = clamp(Math.floor(((up.clientY - r.top - TOP) / (size.h - TOP - BOTTOM)) * LANES.length), 0, LANES.length - 1); canvas.onpointerup = null; if (LANES[lane][0] !== data.hits[at.i]?.kind) hands.onKind(at.i, LANES[lane][0]); };
    dirty = true;
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) { canvas.style.cursor = under(e).i >= 0 ? 'ns-resize' : 'default'; return; }
    const pitch = clamp(Math.round(drag.from + (drag.y - (e.clientY - canvas.getBoundingClientRect().top)) / rowH()), 12, 108);
    if (pitch === drag.pitch) return;
    drag.pitch = pitch;
    hands.onPitch(drag.i, pitch);
    wake();
  });
  const letGo = () => {
    if (!drag) return;
    const { i, pitch, from } = drag;
    drag = null;
    dirty = true;
    if (pitch !== from) hands.onDrop(i, pitch);
    wake();
  };
  canvas.addEventListener('pointerup', letGo);
  canvas.addEventListener('pointercancel', letGo);
  canvas.addEventListener('keydown', (e) => {
    const list = data.mode === 'tune' ? data.notes : data.mode === 'beat' ? data.hits : [];
    if (!list.length) return;
    const i = data.selected ?? -1;
    const done = () => { e.preventDefault(); };
    if (e.key === 'ArrowRight') { done(); hands.onSelect(Math.min(list.length - 1, i + 1)); } else if (e.key === 'ArrowLeft') { done(); hands.onSelect(Math.max(0, i - 1)); } else if (i < 0) return;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      done();
      const d = e.key === 'ArrowUp' ? 1 : -1;
      if (data.mode === 'tune') hands.onDrop(i, clamp(list[i].pitch + d * (e.shiftKey ? 12 : 1), 12, 108));
      else hands.onKind(i, LANES[clamp(LANES.findIndex(([id]) => id === list[i].kind) - d, 0, LANES.length - 1)][0]);
    } else if (e.key === 'Delete' || e.key === 'Backspace') { done(); hands.onDelete(i); } else if (e.key.toLowerCase() === 'u') { done(); hands.onMerge(i); }
  });

  return {
    node,
    /** data: { mode: 'idle' | 'live' | 'tune' | 'beat', line, clock, notes, hits, bars, key, color, selected } */
    show(next) {
      const kinds = new Set([...(next.hits ?? []).map((h) => h.kind), ...(next.kinds ?? [])]);
      LANES = [...MORE_LANES.filter(([id]) => kinds.has(id)), ...BASE];
      const fresh = next.mode !== data.mode || next.line !== data.line;
      data = next;
      dirty = true;
      if (next.mode === 'tune' && next.notes.length) {
        const lo = Math.min(...next.notes.map((n) => n.pitch)) - 3;
        const hi = Math.max(...next.notes.map((n) => n.pitch)) + 3;
        const grow = Math.max(0, 15 - (hi - lo));
        if (fresh || lo + 1 < view.lo || hi - 1 > view.hi) view = { lo: lo - Math.floor(grow / 2), hi: hi + Math.ceil(grow / 2) };
      }
      if (next.mode === 'live' && fresh) { live = []; sparks = []; view = { lo: 50, hi: 72 }; }
      canvas.setAttribute('aria-label', next.mode === 'tune' ? `${next.notes.length} notas. Flechas izquierda y derecha para elegir una, arriba y abajo para cambiarla, Supr para borrarla y U para unirla con la siguiente.` : next.mode === 'beat' ? `${next.hits.length} golpes. Flechas para elegir y cambiar de tambor, Supr para borrar.` : 'Tu voz dibujada en directo');
      const n = next.selected !== null && next.selected !== undefined ? (next.notes ?? next.hits)?.[next.selected] : null;
      spoken.textContent = n ? (n.pitch ? `${KEY_SOLFEGE[((n.pitch % 12) + 12) % 12]}, compás ${Math.floor(n.step / 16) + 1}` : `${LANES.find(([id]) => id === n.kind)?.[1]}, compás ${Math.floor(n.step / 16) + 1}`) : '';
      fit();
      wake();
    },
    /** One more instant of the voice while recording. */
    feed(point) {
      live.push(point);
      while (live.length && point.t - live[0].t > LIVE * 1.05) live.shift();
      wake();
    },
    /** `clock` returns the step that sounds now, or null when nothing does. */
    follow(clock) { play = clock; dirty = true; wake(); },
    close() { watcher.disconnect(); cancelAnimationFrame(frame); },
  };
}
