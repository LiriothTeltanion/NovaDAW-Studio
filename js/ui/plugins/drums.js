// The window of all the drums of a song together: a photographed kit you play and mix by touching it.
import { MIC_MAX, MIC_NAMES, MICS, micDistance, micField, micLevel, micMean, moveMic, moveSide, pictureFor, roomKind, sideField, sideMean } from '../../drumkit.js';
import { addDrum } from '../../grooves.js';
import { drumTracks, MIC_SPEC, trackOf } from '../../project.js';
import { KINDS, trackLook } from '../../tracks.js';
import { clamp, stepSeconds } from '../../util.js';
import { button, edit, el, fmt, redraw, segmented, select } from '../controls.js';
import { icon, trackArt } from '../icons.js';
import { dressNew, groovesPanel, kitsPanel, piecePanel, rehearse, soundOf } from './drum-panels.js';
import { SONG, songPanel } from './drum-song.js';
import { drawer } from './drawer.js';
import { inside, KIT_PICTURE_IDS, KIT_PICTURES, seat, SIDE_KINDS } from './kit-pictures.js';
import { figure } from './figures.js';
import { dust, glow, photoStage, still, TAU, trace } from './scene.js';
import { registerPlugin } from './window.js';

const TABS = [['pieza', 'Pieza', 'gear'], ['baterias', 'Baterías', 'image'], ['ritmos', 'Ritmos', 'grid'], ['cancion', 'Canción', 'note']];
const MIC_ART = { cerca: 'mic-caja', aire: 'mic-lapiz', sala: 'mic-sala' };
const GROOVE = { id: 'rock-recto', family: 'Todos', intensity: 0.7, complexity: 0.5, ghosts: true, fill: false, keep: false, music: false };

function build(ctx) {
  const { app, node } = ctx;
  node.setAttribute('aria-label', 'Batería completa');
  // One window for the whole kit: opening it from another drum moves here instead of piling up.
  for (const t of drumTracks(app.project)) if (t.id !== ctx.track().id && app.panels.windows.isOpen(t.id)) app.panels.windows.close(t.id);
  const memory = (app.ui.drumFace ??= {});
  memory.groove = { ...GROOVE, ...memory.groove };
  memory.song = { ...SONG, ...memory.song };
  const view = { chosen: ctx.track().id, scope: 'all', tab: memory.tab ?? 'pieza', hover: null, art: null, seats: null, follow: null };
  const live = new Map(); // track id → { level, energy, swing, ring }
  const samples = new Float32Array(512);
  let drums = drumTracks(app.project);

  const of = (id) => { let s = live.get(id); if (!s) live.set(id, s = { level: 0, energy: 0, born: -9, force: 0 }); return s; };
  const bump = (id, v) => { const s = of(id); s.energy = Math.max(s.energy, v); s.force = v; s.born = performance.now() / 1000; };

  // ---------- the photograph ----------

  const shot = photoStage({ className: 'kit-photo', label: 'La batería vista desde el público. Pulsa una pieza para oírla: más fuerte cerca de su centro.', shade, draw });
  const { canvas, scene } = shot;

  function shade(g, sc) {
    if (!view.seats) return;
    for (const s of view.spots) {
      if (view.spots.some((x) => x.shape.join() === s.shape.join() && view.seats.owner.has(x.id))) continue;
      const r = sc.region(s.shape);
      if (!r) continue;
      // A piece without a track stays in the dark, with its own silhouette.
      const c = document.createElement('canvas');
      c.width = r.plain.width;
      c.height = r.plain.height;
      const q = c.getContext('2d');
      q.drawImage(r.plain, 0, 0);
      q.globalCompositeOperation = 'source-in';
      q.fillStyle = '#06050c';
      q.fillRect(0, 0, c.width, c.height);
      g.globalAlpha = 0.72;
      g.drawImage(c, r.x - r.half, r.y - r.half, r.half * 2, r.half * 2);
      g.globalAlpha = 1;
    }
  }

  function draw(g, sc, state) {
    const now = performance.now() / 1000;
    const frozen = still(app);
    const { color } = KIT_PICTURES[view.art];
    let sum = 0;
    for (const s of view.spots) {
      const t = view.seats.owner.get(s.id);
      if (!t) continue;
      const m = of(t.id);
      const e = frozen ? 0 : m.energy;
      const chosen = view.chosen === t.id;
      const lit = Math.min(1, e * 0.95 + (chosen ? 0.22 : 0) + (view.hover === s.id ? 0.16 : 0));
      if (s.kind === 'kick') sum = Math.max(sum, e);
      if (lit < 0.01) continue;
      const r = sc.region(s.shape);
      if (!r) continue;
      const age = now - m.born;
      const c = trackLook(t).color;
      glow(g, r.x, r.y, r.a * 1.7, r.b * 1.9, c, e * 0.5);
      g.save();
      if (e > 0.02) {
        if (s.plate) {
          const wave = Math.sin(age * 21) * e * Math.exp(-age * 1.4);
          g.translate(r.x, r.y);
          g.rotate(wave * 0.055);
          g.scale(1 + e * 0.008, 1 + wave * 0.16);
          g.translate(-r.x, -r.y);
        } else {
          const jump = Math.sin(age * 95) * e * Math.exp(-age * 9);
          const k = 1 + e * 0.022 + jump * 0.012;
          g.translate(r.x, r.y + jump * 2.2);
          g.scale(k, k);
          g.translate(-r.x, -r.y);
        }
        g.drawImage(r.plain, r.x - r.half, r.y - r.half, r.half * 2, r.half * 2);
      }
      g.globalAlpha = Math.min(1, lit * 0.85);
      g.drawImage(r.lit, r.x - r.half, r.y - r.half, r.half * 2, r.half * 2);
      if (e > 0.05) {
        g.globalCompositeOperation = 'lighter';
        g.globalAlpha = e * 0.3;
        g.drawImage(r.lit, r.x - r.half, r.y - r.half, r.half * 2, r.half * 2);
        g.globalCompositeOperation = 'source-over';
      }
      g.restore();
      if (chosen || e > 0.05) {
        const wide = e > 0.05 && age < 0.5 ? 1 + age * 0.7 : 1;
        g.save();
        g.translate(r.x, r.y);
        g.rotate(r.turn);
        g.strokeStyle = c;
        g.lineWidth = chosen ? 2 : 1.5;
        g.globalAlpha = Math.max(chosen ? 0.75 : 0, e * (1 - Math.min(1, age * 2)));
        g.beginPath();
        if (s.shape[6]) { g.scale(wide, wide); g.lineJoin = 'round'; trace(g, s.shape[6], sc.box, r.x, r.y); } else if (s.shape[5]) g.roundRect(-r.a * wide, -r.b * wide, r.a * 2 * wide, r.b * 2 * wide, s.shape[5] * Math.min(r.a, r.b) * wide);
        else g.ellipse(0, 0, r.a * wide, r.b * wide, 0, 0, TAU);
        g.stroke();
        g.restore();
      }
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'lighter';
    glow(g, sc.w / 2, sc.h * 0.95, sc.w * 0.6, sc.h * 0.4, color, 0.05 + sum * 0.2);
    dust(g, sc.w, sc.h, frozen ? 0 : state.t, color, 26, 0.4);
    g.globalCompositeOperation = 'source-over';
    stands(g, sc);
  }

  /** Listen to every drum of the song; while a rehearsal sounds, follow its written hits instead. */
  function listen() {
    const graph = app.audio?.graph;
    const { follow } = view;
    if (follow) {
      const step = ((app.audio?.ctx.currentTime ?? 0) - follow.from) / follow.sps;
      if (step > follow.length * follow.loops) view.follow = null;
      else for (; follow.at < follow.hits.length && follow.hits[follow.at].step <= step; follow.at++) bump(follow.hits[follow.at].id, follow.hits[follow.at].v);
    }
    for (const t of drums) {
      const s = of(t.id);
      const analyser = graph?.meter(t.id);
      let peak = 0;
      if (analyser) {
        analyser.getFloatTimeDomainData(samples);
        for (let i = 0; i < samples.length; i += 2) { const v = Math.abs(samples[i]); if (v > peak) peak = v; }
      }
      const level = Math.min(1, Math.sqrt(peak) * 1.2);
      if (level > s.level + 0.14) { s.born = performance.now() / 1000; s.force = level; }
      s.level = Math.max(level, s.level * 0.86);
      s.energy = Math.max(level, s.energy * 0.9);
    }
  }

  // ---------- playing ----------

  function strike(t, v) {
    app.audition(t.id, 60, v);
    bump(t.id, v);
  }
  function choose(id) {
    if (view.chosen === id && view.tab === 'pieza') return;
    view.chosen = id;
    if (!['ritmos', 'cancion'].includes(view.tab)) view.tab = 'pieza';
    ctx.redraw();
  }
  /** Piece under a point of the window and how centred the point is. The ones drawn last are in front. */
  function under(e) {
    const r = canvas.getBoundingClientRect();
    const [x, y] = scene.from(((e.clientX - r.left) * scene.w) / r.width, ((e.clientY - r.top) * scene.h) / r.height);
    let best = null;
    for (const s of view.spots) {
      const c = inside(s.hit ?? s.shape, x, y);
      if (c >= 0) best = { spot: s, centre: c };
    }
    return best;
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const hit = under(e);
    if (!hit) return;
    const t = view.seats.owner.get(hit.spot.id);
    if (!t) return addPiece(hit.spot);
    strike(t, clamp(0.42 + hit.centre * 0.75, 0.42, 1, 0.8));
    choose(t.id);
  });
  canvas.addEventListener('pointermove', (e) => {
    const id = under(e)?.spot.id ?? null;
    if (id === view.hover) return;
    view.hover = id;
    canvas.style.cursor = id ? 'pointer' : '';
    for (const b of tags.children) b.toggleAttribute('data-hover', b.dataset.spot === id);
    if (still(app)) shot.frame(ctx.state);
  });
  canvas.addEventListener('pointerleave', () => { view.hover = null; for (const b of tags.children) b.removeAttribute('data-hover'); if (still(app)) shot.frame(ctx.state); });

  function addPiece({ kind, name, pieces, tune, kit }) {
    let t = null;
    const text = name ?? KINDS[kind].name;
    app.commit(`Añadir ${text.toLowerCase()}`, (p) => {
      t = addDrum(p, kind, { piece: pieces?.[0], tune, kit });
      if (!t) return;
      t.name = p.tracks.some((x) => x !== t && x.name === text) ? t.name : text;
      dressNew(p, t);
      if (tune && !t.drumParams.kit) t.drumParams.tune = tune;
    });
    if (!t) return app.status('La canción ya tiene todas las pistas que caben. Quita alguna para añadir otra pieza.', 'warn');
    app.status(`«${t.name}» ya tiene pista. Tócala y escribe su parte en Canales o en Ritmos.`, 'good');
    view.chosen = t.id;
    view.tab = 'pieza';
    ctx.redraw();
    strike(trackOf(app.project, t.id), 0.85);
  }

  // ---------- microphones ----------

  // Read from the song each time: right after an undo the window has not been drawn again yet.
  const targets = () => drumTracks(app.project).filter((t) => view.scope !== 'one' || t.id === view.chosen);
  const levelOf = (mic) => micMean(targets(), mic);
  const sideOf = (mic) => sideMean(targets(), mic) ?? 0;
  const micName = (mic) => (mic === 'sala' && roomKind(targets()) === 'simulada' ? MIC_NAMES.simulada : MIC_NAMES[mic]);
  /** `from` keeps what each piece had before a drag, so that going to one end and back changes nothing. */
  function setMic(mic, { level, side }, from) {
    const name = micName(mic).toLowerCase();
    edit.begin(view.scope === 'one' ? `Micrófono: ${name}` : `Micrófonos: ${name}`);
    const ids = new Set(targets().map((t) => t.id));
    app.live((p) => {
      const list = p.tracks.filter((t) => ids.has(t.id));
      if (from) for (const t of list) for (const [k, v] of from.get(t.id) ?? []) { if (v === undefined) delete t.drumParams[k]; else t.drumParams[k] = v; }
      if (level !== undefined) moveMic(list, mic, clamp(level, 0, MIC_MAX, 1));
      if (side !== undefined) moveSide(list, mic, clamp(side, -1, 1, 0));
    });
    placeMics();
    if (still(app)) shot.frame(ctx.state);
  }
  const micNodes = Object.fromEntries(MICS.map((mic) => {
    const b = el('div', `mic mic-${mic}`);
    b.tabIndex = 0;
    b.dataset.key = `mic:${mic}`;
    b.setAttribute('role', 'slider');
    b.setAttribute('aria-valuemin', '0');
    b.setAttribute('aria-valuemax', '150');
    const label = el('span', 'mic-label', el('b', '', MIC_NAMES[mic]), el('output'));
    b.append(label);
    b.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      e.preventDefault();
      b.focus({ preventScroll: true });
      b.setPointerCapture(e.pointerId);
      const [near, far] = path(mic);
      const deep = far[1] - near[1];
      const start = { away: micDistance(levelOf(mic)), side: sideOf(mic) };
      const before = new Map(targets().map((t) => [t.id, [micField(t, mic), sideField(mic)].map((k) => [k, t.drumParams[k]])]));
      const place = spotOf(mic);
      const move = (m) => {
        const away = clamp(start.away + (m.clientY - e.clientY) / deep, 0, 1, 0);
        const x = place[0] + m.clientX - e.clientX;
        const middle = along(mic, away)[0];
        const side = (x - middle) / roomFor(middle, x > middle);
        setMic(mic, { level: micLevel(away), side: Math.abs(side) < 0.07 ? 0 : Math.round(clamp(side, -1, 1, 0) * 100) / 100 }, before);
      };
      b.addEventListener('pointermove', move);
      b.addEventListener('lostpointercapture', () => { b.removeEventListener('pointermove', move); edit.finish(); if (!app.playing) strike(drums.find((t) => t.id === view.chosen) ?? drums[0], 0.9); }, { once: true });
    });
    b.addEventListener('keydown', (e) => {
      if (e.altKey) return;
      const now = levelOf(mic);
      const level = { ArrowUp: now + 0.05, ArrowDown: now - 0.05, PageUp: now + 0.2, PageDown: now - 0.2, Home: 0, End: MIC_MAX }[e.key];
      const side = { ArrowRight: sideOf(mic) + 0.05, ArrowLeft: sideOf(mic) - 0.05 }[e.key];
      if (level === undefined && side === undefined) return;
      e.preventDefault();
      e.stopPropagation();
      setMic(mic, level === undefined ? { side: Math.round(side * 100) / 100 } : { level: Math.round(level * 100) / 100 });
      edit.finishSoon();
    });
    b.addEventListener('dblclick', () => { setMic(mic, { level: MIC_SPEC[mic][2], side: 0 }); edit.finish(); });
    return [mic, b];
  }));
  /** Nearest and farthest place of a microphone in this window, kept inside it with its label. */
  const path = (mic) => KIT_PICTURES[view.art].mics[mic].map(([x, y, size]) => {
    const [px, py] = scene.at(x, y);
    return [clamp(px, 46, scene.w - 46, 0), clamp(py, 20, scene.h - 50, 0), size];
  });
  const along = (mic, away) => {
    const [near, far] = path(mic);
    return near.map((v, i) => v + (far[i] - v) * away);
  };
  /** Pixels a microphone can go to one side: a sixth of the picture, or what is left of the window. */
  const roomFor = (x, right) => Math.max(24, Math.min(scene.box.w * 0.16, (right ? scene.w - x : x) - 88)); // its label stays whole
  const spotOf = (mic) => {
    const spot = along(mic, micDistance(levelOf(mic)));
    const side = sideOf(mic);
    spot[0] += side * roomFor(spot[0], side > 0);
    return spot;
  };
  function placeMics() {
    if (!scene.w || !scene.img) return;
    for (const mic of MICS) {
      const level = levelOf(mic);
      const b = micNodes[mic];
      b.hidden = level === null;
      if (level === null) continue;
      const [x, y] = spotOf(mic);
      b.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      b.setAttribute('aria-valuenow', String(Math.round(level * 100)));
      const side = sideOf(mic);
      const words = [level < 0.005 ? 'Apagado' : fmt.pct(level), level >= 0.005 && Math.abs(side) < 0.02 && fmt.gain(level), Math.abs(side) >= 0.02 && fmt.pan(side)].filter(Boolean);
      b.setAttribute('aria-label', `Micrófonos: ${micName(mic).toLowerCase()}. Arriba y abajo, más o menos cerca; izquierda y derecha, hacia ese lado`);
      b.setAttribute('aria-valuetext', words.join(', '));
      b.querySelector('b').textContent = micName(mic);
      b.querySelector('output').textContent = words.join(' · ');
    }
  }
  for (const m of MICS) figure(MIC_ART[m], () => shot.dirty());
  /** The microphones themselves, with their arms and stands. */
  function stands(g, sc) {
    const unit = Math.min(sc.h, sc.box.h) * 0.0021;
    for (const mic of MICS) {
      const level = levelOf(mic);
      const pic = figure(MIC_ART[mic]);
      if (level === null || !pic) continue;
      const [x, y, size] = spotOf(mic);
      const h = 100 * unit * size;
      const w = h * pic.ratio;
      g.globalAlpha = 0.45 + Math.min(1, level) * 0.55;
      const metal = (x0, y0, x1, y1, width) => {
        for (const [c, k] of [['#17171c', 1], ['#8b8f9a', 0.5], ['#e8ebf2', 0.16]]) { g.strokeStyle = c; g.lineWidth = width * k; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      };
      if (mic === 'aire') {
        const wide = sc.box.w * 0.15;
        metal(x, -4, x, y - h * 0.2, 4 * size);
        metal(x - wide, y - h * 0.2, x + wide, y - h * 0.2, 4 * size);
        for (const side of [-1, 1]) {
          g.save();
          g.translate(x + side * wide, y - h * 0.2);
          g.rotate(Math.PI + side * 0.22);
          g.drawImage(pic.canvas, -w / 2, -h * 0.92, w, h);
          g.restore();
        }
      } else {
        metal(x, y + h * 0.3, x, sc.h + 4, 4.5 * size);
        g.drawImage(pic.canvas, x - w / 2, y - h * 0.62, w, h);
      }
      g.globalAlpha = 1;
    }
  }

  // ---------- frame around the photograph ----------

  const tags = el('div', 'kit-tags');
  const top = el('div', 'kit-tools');
  const micBar = el('div', 'kit-micbar plugin-lower');
  const side = el('div', 'kit-shelf');
  const box = drawer(app, 'Paneles de la batería');
  const { tabs, panel } = box;
  const face = el('div', 'drum-face',
    el('div', 'kit-left', el('div', 'kit-stage', canvas, tags, ...MICS.map((m) => micNodes[m])), micBar, el('div', 'kit-foot plugin-lower', side, top)),
    box.side);
  ctx.body.append(face);

  const tools = {
    strike, removed: null, groove: memory.groove, song: memory.song, shelf: memory, hearing: null,
    dirtyMics: () => placeMics(),
    /** Play a loop of the drums, changed or not, and stop it when asked again. */
    async rehearse(key, change, { again = false, ...options } = {}) {
      if (tools.hearing === key && !again) { tools.hearing = null; view.follow = null; app.preview(null); return ctx.redraw(); }
      const turn = {};
      view.turn = turn;
      tools.hearing = key;
      view.follow = null;
      ctx.redraw();
      const end = () => { if (view.turn !== turn) return; tools.hearing = null; view.follow = null; view.turn = null; ctx.redraw(); };
      let r = null;
      try { r = await rehearse(app, change, { ...options, onEnd: end }); } catch (err) { app.status(`No se pudo preparar la escucha: ${err.message}.`, 'bad'); }
      if (view.turn !== turn) return;
      if (!r) return end();
      const same = new Map(drums.map((t) => [t.id, t.id]));
      const hits = [];
      for (const t of drumTracks(r.p)) {
        const id = same.get(t.id) ?? drums.find((x) => x.kind === t.kind)?.id;
        const steps = r.pattern.drums[t.id];
        if (id && steps) for (let i = 0; i < r.length; i++) if (steps[i] > 0) for (let l = 0; l < r.loops; l++) hits.push({ step: i + l * r.length + (r.pattern.detail?.[t.id]?.[i]?.shift ?? 0), id, v: steps[i] });
      }
      view.follow = { from: app.audio.ctx.currentTime, sps: stepSeconds(r.p.bpm), hits: hits.sort((a, b) => a.step - b.step), at: 0, length: r.length, loops: r.loops };
    },
  };

  function tagsOf() {
    return view.spots.map((s) => {
      const t = view.seats.owner.get(s.id);
      const name = s.name ?? KINDS[s.kind].name;
      const b = button(t ? t.name : name, () => (t ? (strike(t, 0.85), choose(t.id)) : addPiece(s)), { className: `kit-tag${t ? '' : ' missing'}`, key: `spot:${s.id}`, pressed: t ? view.chosen === t.id : undefined, icon: t ? undefined : 'plus', label: t ? `Tocar ${t.name}. ${soundOf(app.project, t)}` : `Añadir ${name.toLowerCase()} a la canción` });
      b.dataset.spot = s.id;
      const [cx, cy, , ry] = s.shape;
      const [x, y] = scene.at(...(s.tag ?? [cx, cy + (s.plate ? -ry : ry * 0.62)]));
      b.style.left = `${clamp((x / (scene.w || 1)) * 100, 6, 94, 50)}%`;
      b.style.top = `${clamp((y / (scene.h || 1)) * 100, 5, 94, 50)}%`;
      if (t) b.style.setProperty('--k', trackLook(t).color);
      return b;
    });
  }

  function shelf() {
    const { rest } = view.seats;
    const pad = (t) => {
      const b = button(t.name, (e) => { if (!e.detail) { strike(t, 0.85); choose(t.id); } }, { className: 'pad', key: `pad:${t.id}`, pressed: view.chosen === t.id, label: `Tocar ${t.name}. ${soundOf(app.project, t)}` });
      b.prepend(trackArt(trackLook(t).icon, 36));
      b.dataset.track = t.id;
      b.style.setProperty('--k', trackLook(t).color);
      b.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        const r = b.getBoundingClientRect();
        strike(t, clamp(1.05 - Math.hypot((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5) * 1.1, 0.4, 1, 0.85));
        choose(t.id);
      });
      return b;
    };
    const missing = SIDE_KINDS.filter((k) => !drums.some((t) => t.kind === k));
    return [el('span', 'shelf-name', 'Alrededor'), ...rest.map(pad), ...missing.map((k) => {
      const b = button(KINDS[k].name, () => addPiece({ kind: k }), { className: 'pad missing', key: `pad-add:${k}`, icon: 'plus', label: `Añadir ${KINDS[k].name.toLowerCase()} a la canción` });
      return b;
    })];
  }

  function micText() {
    const one = drums.find((t) => t.id === view.chosen);
    const list = targets();
    const some = MICS.some((m) => micMean(list, m) !== null);
    const scope = segmented([['all', 'Toda la batería'], ['one', `Solo ${one?.name ?? 'esta pieza'}`]], view.scope, (v) => { view.scope = v; ctx.redraw(); }, 'Qué piezas mueve cada micrófono');
    let text = 'Arrastra un micrófono: más cerca suena más fuerte, y hacia un lado el sonido se va a ese lado. Doble clic lo devuelve a su sitio.';
    if (!some) text = 'Estos sonidos son sintetizados o tuyos: no hay micrófonos que mover. Elige una batería grabada para tenerlos.';
    else {
      const gone = MICS.filter((m) => micMean(list, m) === null).map((m) => MIC_NAMES[m].toLowerCase());
      const room = roomKind(list);
      if (gone.length) text = `Aquí no se grabaron micros de ${gone.join(' ni ').replace('cercanos', 'cerca').replace('aéreos', 'aire')}. ${text}`;
      if (room === 'simulada') text = `La sala es simulada: la calcula la app con los otros micros, porque nadie la grabó. ${text}`;
      else if (room === 'mixta') text = `Sala simulada en ${list.filter((t) => t.drumParams.kit && micField(t, 'sala') === 'simulada').map((t) => t.name).join(', ')}; en el resto es la grabada. ${text}`;
    }
    return [scope, el('p', 'hint', text)];
  }

  function render() {
    drums = drumTracks(app.project);
    if (!drums.some((t) => t.id === view.chosen)) view.chosen = drums[0]?.id;
    const auto = pictureFor(app.project);
    const wanted = memory.picture && memory.picture !== 'auto' ? memory.picture : auto;
    const art = KIT_PICTURES[wanted] ? wanted : KIT_PICTURE_IDS[0];
    const pic = KIT_PICTURES[art];
    const before = view.seats && [...view.seats.owner.keys()].join();
    view.art = art;
    view.spots = pic.spots;
    view.seats = seat(pic.spots, drums);
    if (before !== [...view.seats.owner.keys()].join()) shot.dirty();
    shot.show(`art/plugins/${art}.webp`, pic.safe, () => { face.style.setProperty('--shot', `url("${scene.img.src}")`); ctx.redraw(); });
    node.style.setProperty('--c', pic.color);
    redraw(tags, tagsOf());
    redraw(top, button(tools.hearing === 'now' ? 'Parar' : 'Escuchar el patrón', () => tools.rehearse('now', null), { icon: tools.hearing === 'now' ? 'stop' : 'play', key: 'kit-now', className: 'btn accent' }), select({ label: 'Escenario', hideLabel: true, key: 'kit-art', className: 'kit-art', value: memory.picture ?? 'auto', options: [['auto', 'Según la batería'], ...KIT_PICTURE_IDS.map((id) => [id, KIT_PICTURES[id].name])], onChange: (v) => { memory.picture = v; app.saveUi(); ctx.redraw(); } }));
    redraw(micBar, icon('mic'), micText());
    redraw(side, shelf());
    redraw(tabs, TABS.map(([id, name, art2]) => {
      const b = button(name, () => { view.tab = memory.tab = id; app.saveUi(); ctx.redraw(); }, { className: 'kit-tab', icon: art2, key: `kit-tab:${id}` });
      b.setAttribute('role', 'tab');
      b.setAttribute('aria-selected', String(view.tab === id));
      return b;
    }));
    panel.dataset.tab = view.tab;
    panel.dataset.scroll = `kit-panel:${view.tab}`;
    const chosen = drums.find((t) => t.id === view.chosen);
    redraw(panel, view.tab === 'baterias' ? kitsPanel(ctx, tools) : view.tab === 'ritmos' ? groovesPanel(ctx, tools) : view.tab === 'cancion' ? songPanel(ctx, tools) : piecePanel(ctx, chosen, tools));
    placeMics();
  }

  return {
    title: 'Batería completa',
    render,
    frame(state) {
      if (!view.seats) return;
      if (!still(app)) listen();
      // The drawer lights up with the chosen piece, and less with the rest of the kit.
      box.glow(still(app) ? 0 : Math.max(of(view.chosen).energy, state.level * 0.45));
      if (shot.frame(state) && scene.img) { redraw(tags, tagsOf()); placeMics(); }
      for (const b of side.children) {
        if (!b.dataset.track) continue;
        const e = Math.round((still(app) ? 0 : of(b.dataset.track).energy) * 20) / 20;
        if (b.energy !== e) { b.energy = e; b.style.setProperty('--hit', e); }
      }
    },
    close() { if (tools.hearing) app.preview(null); },
  };
}

registerPlugin('bateria', { title: 'Batería completa', color: '#ffb25c', width: 1180, height: 760, build });
