// Loudness window: measures the finished mix without exporting it, shows how it moves along the song and
// what each streaming service will do with it, and lets the user hear that before publishing.
import { loudnessCurve, measureLoudness } from '../audio/loudness.js';
import { renderProject } from '../audio/sequencer.js';
import { nextMaster, peakAdvice, platformById, PLATFORMS, serviceVerdict } from '../platforms.js';
import { cloneProject, songSteps } from '../project.js';
import { sectionAt } from '../arrange.js';
import { clock, stepSeconds } from '../util.js';
import { button, dialog, el, segmented } from './controls.js';
import { icon } from './icons.js';
import { cssVar } from './theme.js';

const num = (v) => (Number.isFinite(v) ? v.toFixed(1).replace('-', '−').replace('.', ',') : '−∞');
const channelsOf = (b) => Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
/** Loudness scale of the dial and the chart. */
const LOW = -30;
const HIGH = -4;
const place = (v) => Math.min(1, Math.max(0, (v - LOW) / (HIGH - LOW)));

export function loudnessDialog(app) {
  const state = { step: 'measuring', progress: 0, service: app.ui.service ?? 'spotify', as: 'service', playing: false, note: '' };
  let audio = null;
  let report = null;
  let flow = null;
  let sound = null;
  const song = app.project;
  const d = dialog('Sonoridad', [], { className: 'wide loudness', onClose: hush });

  function hush() {
    if (sound) {
      const { ctx } = app.audio;
      sound.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      sound.node.stop(ctx.currentTime + 0.12);
      sound = null;
    }
    state.playing = false;
  }

  const render = (p) => renderProject(p, { buffers: app.buffers, onProgress: (x) => {
    state.progress = x;
    const bar = d.node.querySelector('progress');
    if (bar) bar.value = x;
  } });

  async function measure(p = song) {
    audio = await render(p);
    const channels = channelsOf(audio);
    report = measureLoudness(channels, audio.sampleRate);
    flow = loudnessCurve(channels, audio.sampleRate);
    return report;
  }

  async function start() {
    if (app.playing) app.stop();
    state.step = 'measuring';
    state.progress = 0;
    draw();
    try {
      await measure();
      state.step = 'done';
    } catch (err) {
      state.step = 'failed';
      state.note = err.message;
    }
    if (d.node.open) draw();
  }

  const service = () => platformById(state.service);
  const levelNow = () => (state.as === 'service' ? 10 ** (serviceVerdict(report, service()).gain / 20) : 1);

  async function listen() {
    if (state.playing) { hush(); return draw(); }
    await app.preview(null);
    const { ctx } = app.ensureAudio();
    const from = Math.max(0, Math.min(audio.duration - 8, flow.topAt - 4));
    const gain = new GainNode(ctx, { gain: 0 });
    const node = new AudioBufferSourceNode(ctx, { buffer: audio, loop: true, loopStart: from, loopEnd: Math.min(audio.duration, from + 12) });
    node.connect(gain).connect(ctx.destination);
    gain.gain.setTargetAtTime(levelNow(), ctx.currentTime, 0.02);
    node.start(0, from);
    sound = { node, gain };
    state.playing = true;
    draw();
  }
  function level() {
    if (sound) sound.gain.gain.setTargetAtTime(levelNow(), app.audio.ctx.currentTime, 0.03);
  }

  /** Move the master towards the level of the chosen service, measuring each try. */
  async function reach() {
    hush();
    const target = service().target;
    const draft = cloneProject(song);
    const before = report.lufs;
    state.step = 'reaching';
    draw();
    try {
      for (let i = 0; i < 4; i++) {
        const next = nextMaster(draft.master, report.lufs, target);
        if (!next) break;
        Object.assign(draft.master, next, { limiter: true });
        state.progress = 0;
        await measure(draft);
        if (!d.node.open || app.project !== song) return;
      }
      const { push, volume } = draft.master;
      app.commit(`Llevar el máster a ${num(target)} LUFS`, (p) => { Object.assign(p.master, { push, volume, limiter: true }); });
      state.note = `De ${num(before)} a ${num(report.lufs)} LUFS, moviendo solo el empuje y el volumen del máster. Ctrl + Z lo deshace.`;
      state.step = 'done';
    } catch (err) {
      state.step = 'failed';
      state.note = err.message;
    }
    draw();
  }

  // ---------- pictures ----------

  function dial() {
    const size = 210;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${size} ${size - 34}`);
    svg.setAttribute('class', 'loud-dial');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `${num(report.lufs)} LUFS de sonoridad media`);
    const at = (x, r) => { const t = Math.PI * (1.15 - x * 1.3); return [size / 2 + r * Math.cos(t), size / 2 - r * Math.sin(t)]; };
    const arc = (a, b, r, cls) => { const [x1, y1] = at(a, r); const [x2, y2] = at(b, r); return `<path class="${cls}" d="M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${(b - a) * 1.3 > 1 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}"/>`; };
    const now = place(report.lufs);
    const t = place(service().target);
    const [tx, ty] = at(t, 95);
    const [ux, uy] = at(t, 72);
    svg.innerHTML = `${arc(0, 1, 84, 'track')}${now > 0.005 ? arc(0, now, 84, 'value') : ''}<line class="target" x1="${tx}" y1="${ty}" x2="${ux}" y2="${uy}"/>
      <text class="big" x="${size / 2}" y="${size / 2 + 8}">${num(report.lufs)}</text><text class="unit" x="${size / 2}" y="${size / 2 + 30}">LUFS de media</text>`;
    return svg;
  }

  function chart() {
    const w = Math.max(280, Math.min(900, d.node.clientWidth - 46));
    const h = 190;
    const canvas = el('canvas', 'loud-chart');
    Object.assign(canvas, { width: w * 2, height: h * 2 });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `Sonoridad a lo largo de la canción. Lo más fuerte está en ${clock(flow.topAt)}, con ${num(flow.top)} LUFS.`);
    const g = canvas.getContext('2d');
    g.scale(2, 2);
    const total = audio.duration;
    const sps = stepSeconds(song.bpm);
    const x = (s) => (s / total) * w;
    const y = (v) => h - 22 - place(v) * (h - 40);
    const muted = cssVar('--muted') || '#aaa';
    g.font = '11px system-ui';
    song.sections.forEach((s, i) => {
      const a = x(s.start * sps);
      const b = x((s.start + s.length) * sps);
      g.fillStyle = i % 2 ? 'rgb(140 150 200 / .07)' : 'rgb(140 150 200 / .15)';
      g.fillRect(a, 0, b - a, h);
      g.fillStyle = muted;
      if (b - a > 34) g.fillText(s.label, a + 6, h - 7, b - a - 8);
    });
    g.strokeStyle = 'rgb(140 150 200 / .22)';
    g.fillStyle = muted;
    for (const v of [-24, -18, -12, -6]) {
      g.beginPath(); g.moveTo(0, y(v)); g.lineTo(w, y(v)); g.stroke();
    }
    const line = new Path2D();
    const every = Math.max(1, Math.floor(flow.curve.length / w));
    for (let i = 0; i < flow.curve.length; i += every) line.lineTo(x(flow.offset + i / flow.perSecond), y(flow.curve[i]));
    const area = new Path2D(line);
    area.lineTo(x(flow.offset + (flow.curve.length - 1) / flow.perSecond), h - 20);
    area.lineTo(x(flow.offset), h - 20);
    const accent = cssVar('--accent') || '#3ef0ff';
    const fill = g.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, `color-mix(in srgb, ${accent}, transparent 45%)`);
    fill.addColorStop(1, 'transparent');
    g.fillStyle = fill;
    g.fill(area);
    g.strokeStyle = accent;
    g.lineWidth = 2;
    g.lineJoin = 'round';
    g.stroke(line);
    g.setLineDash([6, 5]);
    g.strokeStyle = service().color;
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(0, y(service().target)); g.lineTo(w, y(service().target)); g.stroke();
    g.setLineDash([]);
    // The scale goes last, with a halo, so that the curve never eats its numbers.
    g.strokeStyle = cssVar('--surface') || '#111';
    g.fillStyle = muted;
    g.lineWidth = 3;
    for (const v of [-24, -18, -12, -6]) { const text = num(v).replace(',0', ''); g.strokeText(text, 5, y(v) - 3); g.fillText(text, 5, y(v) - 3); }
    g.lineWidth = 2;
    g.beginPath(); g.arc(x(flow.topAt), y(flow.top), 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = accent; g.stroke();
    return canvas;
  }

  const fact = (name, value, help, kind = '') => el('div', `loud-fact ${kind}`, el('span', 'muted', name), el('strong', '', value), el('small', '', help));

  function card(x) {
    const v = serviceVerdict(report, x);
    const b = button('', () => { state.service = x.id; app.ui.service = x.id; app.saveUi(); level(); draw(); }, { className: `loud-card ${v.kind}`, pressed: x.id === state.service, key: `service:${x.id}`, label: `${x.name}: ${v.text}` });
    b.style.setProperty('--c', x.color);
    const move = el('span', 'loud-move');
    move.style.setProperty('--from', place(report.lufs));
    move.style.setProperty('--to', place(report.lufs + v.gain));
    move.append(el('i'), el('b'));
    b.append(el('span', 'loud-card-head', el('strong', '', x.name), el('span', 'loud-gain', `${v.gain > 0 ? '+' : v.gain < -0.05 ? '−' : ''}${Math.abs(v.gain).toFixed(1).replace('.', ',')} dB`)), move, el('span', 'loud-text', v.text), x.approx ? el('small', 'muted', 'Cifra aproximada: no la publican.') : el('small', 'muted', `Objetivo: ${num(x.target)} LUFS`));
    return b;
  }

  function draw() {
    const focus = d.node.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    if (state.step === 'measuring' || state.step === 'reaching') {
      const bar = el('progress');
      bar.max = 1;
      bar.value = state.progress;
      bar.setAttribute('aria-label', 'Progreso');
      const wave = el('div', 'loud-waiting', ...Array.from({ length: 28 }, (_, i) => { const n = el('i'); n.style.setProperty('--i', i); return n; }));
      wave.setAttribute('aria-hidden', 'true');
      return d.fill([wave, el('p', '', state.step === 'measuring' ? 'Mezclo la canción entera en silencio y la mido. No se descarga nada.' : `Busco el punto justo para ${service().name}. Pruebo y mido, hasta cuatro veces.`), bar]);
    }
    if (state.step === 'failed') return d.fill([el('p', 'warn-text', `No se pudo medir. ${state.note}`), button('Probar otra vez', start, { className: 'btn', key: 'loud-again' })]);
    const step = flow.topAt / stepSeconds(song.bpm);
    const where = sectionAt(song, Math.min(step, songSteps(song) - 1));
    const peak = peakAdvice(report);
    const chosen = service();
    const near = Math.abs(chosen.target - report.lufs) < 0.6;
    d.fill([
      el('div', 'loud-top', dial(), el('div', 'loud-facts',
        fact('Pico real', `${num(report.peakDb)} dBTP`, peak.ok ? `Bien: por debajo de ${num(peak.most)}.` : `Mejor por debajo de ${num(peak.most)}: al comprimirla podría chasquear.`, peak.ok ? 'good' : 'warn'),
        fact('Variación', `${num(flow.range)} LU`, flow.range < 4 ? 'Muy pareja: todo suena casi igual de fuerte.' : flow.range > 14 ? 'Muy amplia: lo flojo puede perderse en la calle.' : 'Respira: hay partes suaves y fuertes.'),
        fact('Lo más fuerte', `${where ? `${where.label}, ` : ''}${clock(flow.topAt)}`, `${num(flow.top)} LUFS en esos tres segundos.`))),
      chart(),
      el('h3', '', icon('share', 17), 'Qué hará cada plataforma'),
      el('div', 'loud-cards', ...PLATFORMS.map(card)),
      state.note ? el('p', 'loud-note', state.note) : null,
      el('div', 'loud-actions',
        button(state.playing ? 'Parar' : 'Oír lo más fuerte', listen, { className: 'btn accent', icon: state.playing ? 'stop' : 'play', key: 'loud-listen' }),
        segmented([['service', `Como en ${chosen.name}`], ['mine', 'Tal como sale de aquí']], state.as, (v) => { state.as = v; level(); draw(); }, 'Volumen de la escucha'),
        el('span', 'spacer'),
        button(near ? `Ya está a ${num(chosen.target)} LUFS` : `Acercarla a ${num(chosen.target)} LUFS`, reach, { className: 'btn', icon: 'spark', key: 'loud-reach', disabled: near, title: 'Mueve el empuje y el volumen del máster, midiendo cada prueba' }),
        button('Medir de nuevo', start, { className: 'btn', icon: 'loop', key: 'loud-again' })),
      el('p', 'hint', 'Una canción no tiene que llegar al objetivo: si va fuerte, la bajan; si va suave a propósito, puede quedarse así. Importa más que respire y que no roce el máximo.'),
    ]);
    if (focus) d.node.querySelector(`[data-key="${focus}"]`)?.focus();
  }
  start();
  return d;
}
