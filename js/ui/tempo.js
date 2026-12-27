// «Tempo y tono» of an audio clip: original tempo (found, typed or tapped), following the song, and pitch.
import { clipById } from '../arrange.js';
import { isWarping, tempoOf, warpFailed } from '../audio/stretcher.js';
import { CLEAN_RATIO, ratioOf, setWarp, TEMPO_RANGE, warpKey } from '../warp.js';
import { audition, auditioned, stopAudition } from './audition.js';
import { button, checkbox, el, fmt, slider, textField } from './controls.js';

const show = (bpm) => String(Math.round(bpm * 100) / 100).replace('.', ',');
let searching = null; // clip whose tempo is being looked for
let taps = [];
let tapTimer = null;

export function tempoPanel(app, c) {
  const p = app.project;
  const w = c.warp ?? { bpm: null, follow: false, semis: 0, cents: 0 };
  const buffer = app.buffers.get(c.active);
  const change = (label, patch) => app.commit(label, (q) => setWarp(q, clipById(q, c.id), patch));

  function setBpm(bpm, extra = {}) {
    if (!(bpm >= TEMPO_RANGE[0] && bpm <= TEMPO_RANGE[1])) {
      app.refresh();
      return app.status(`Escribe un tempo entre ${TEMPO_RANGE[0]} y ${TEMPO_RANGE[1]} BPM.`, 'warn');
    }
    change('Tempo del audio', { bpm, ...extra });
  }

  /** Tempo the app already knows (recorded here) or can hear. */
  async function find(extra = {}) {
    if (searching) return;
    const known = p.pool.find((x) => x.id === c.active)?.bpm;
    if (known) {
      setBpm(known, extra);
      return app.status(`Esta toma se grabó aquí a ${show(known)} BPM.`, 'good');
    }
    searching = c.id;
    app.refresh();
    const found = await tempoOf(buffer).catch(() => null);
    searching = null;
    if (!clipById(app.project, c.id)) return app.refresh();
    if (!found || found.bpm < TEMPO_RANGE[0] || found.bpm > TEMPO_RANGE[1]) {
      app.refresh();
      return app.status('No encuentro un pulso claro en este audio. Escribe su tempo o márcalo mientras lo oyes.', 'warn');
    }
    setBpm(found.bpm, extra);
    app.status(found.sure ? `Tempo encontrado: ${show(found.bpm)} BPM. Si va al doble o a la mitad, usa ×2 o ÷2.` : `Parecen ${show(found.bpm)} BPM, pero el pulso no está claro. Compruébalo con el metrónomo.`, found.sure ? 'good' : 'warn');
  }

  function tap() {
    const now = performance.now();
    if (now - (taps.at(-1) ?? 0) > 2000) taps = [];
    taps.push(now);
    clearTimeout(tapTimer);
    if (taps.length < 4) return app.status(`Sigue el pulso con toques: ${4 - taps.length} más.`);
    const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b);
    const bpm = Math.round(600000 / gaps[gaps.length >> 1]) / 10;
    app.status(`${show(bpm)} BPM. Deja de tocar para aplicarlo.`);
    tapTimer = setTimeout(() => { taps = []; setBpm(bpm); }, 1200);
  }

  function state() {
    const key = warpKey(p, c, c.active);
    if (!key || !buffer) return null;
    const ratio = ratioOf(p, c);
    const change = Math.round((ratio - 1) * 100);
    const what = change ? `${change > 0 ? 'Se alarga' : 'Se acorta'} un ${Math.abs(change)} %.` : null;
    if (warpFailed(key)) return el('p', 'hint tempo-state bad', 'No se pudo ajustar este audio: suena como se grabó.');
    if (isWarping(key)) return el('p', 'hint tempo-state busy', 'Ajustando el audio… Mientras tanto suena el original.');
    if (ratio < CLEAN_RATIO[0] || ratio > CLEAN_RATIO[1]) return el('p', 'hint tempo-state warn', `${what} Es mucho: se notará. Prueba con ×2 o ÷2.`);
    return what && el('p', 'hint tempo-state', what);
  }

  const S = (key, label, max, format) => slider({ label, min: -max, max, step: 1, value: w[key], format, key: `warp:${key}`, onInput: (v) => app.live((q) => setWarp(q, clipById(q, c.id), { [key]: v })) });
  const hearing = auditioned() === c.active;
  const busy = searching === c.id;
  const field = textField({ label: 'Tempo original (BPM)', value: w.bpm ? show(w.bpm) : '', placeholder: 'Sin definir', maxLength: 7, key: 'warp-bpm', dir: 'ltr', onChange: (v) => (v.trim() ? setBpm(Number(v.replace(',', '.'))) : change('Quitar el tempo del audio', { bpm: null, follow: false })) });
  field.querySelector('input').inputMode = 'decimal';
  const half = (label, title, by) => button(label, () => setBpm(w.bpm * by), { className: 'btn small', title, label: title, key: `warp:${label}`, disabled: !w.bpm });
  return el('section', 'insp-block tempo', el('h3', '', 'Tempo y tono'),
    el('div', 'tempo-row', field, half('÷2', 'La mitad de tempo', 0.5), half('×2', 'El doble de tempo', 2)),
    el('div', 'row-wrap',
      button(busy ? 'Buscando…' : 'Detectar', () => find(), { className: 'btn small', icon: 'spark', key: 'warp-find', disabled: busy || !buffer }),
      button('Marcar', tap, { className: 'btn small', icon: 'metronome', key: 'warp-tap', title: 'Toca aquí al ritmo del audio, al menos cuatro veces' }),
      button(hearing ? 'Parar' : 'Oír', () => (hearing ? stopAudition() : audition(app, c, c.active, { plain: true })), { className: 'btn small', icon: hearing ? 'stop' : 'play', key: 'warp-hear', title: 'Oír solo el audio original', disabled: !buffer })),
    checkbox({ label: `Seguir el tempo de la canción (${show(p.bpm)})`, checked: w.follow, key: 'warp-follow', onChange: (v) => (v && !w.bpm ? find({ follow: true }) : change('Seguir el tempo', { follow: v })) }),
    state(),
    S('semis', 'Tono (misma velocidad)', 12, fmt.semi),
    S('cents', 'Tono fino', 50, fmt.cents));
}
