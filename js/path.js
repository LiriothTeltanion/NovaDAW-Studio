// Song path: what a finished song needs, checked against the project itself.
import { energyMap } from './arrange.js';
import { curveOf, curveReal, curveValue } from './curves.js';
import { isChorus, isSinger, whyNot } from './grow.js';
import { sectionKey } from './lyrics.js';
import { songSeconds, songSteps, STEPS_PER_BAR } from './project.js';

const BEAT = /\b(bater[ií]as?|drums?|percusi[oó]n|percussion|ritmo|beat|bombo|caja)\b/i;
/** Recorded tracks count too: a song can have its drums and its harmony as audio. */
const isBeat = (t) => t.type === 'drum' || (t.type === 'audio' && !isSinger(t) && BEAT.test(t.name));
const isHarmony = (t) => !isBeat(t) && (t.type === 'synth' || (t.type === 'audio' && !isSinger(t)));

/** True when at least two tracks step back 1.5 dB or more in the verses, with volume curves. */
function stepsBack(p) {
  const middle = (test) => p.sections.filter((s) => test(s.label)).map((s) => s.start + s.length / 2);
  const chorus = middle(isChorus);
  const verse = middle((l) => /verso|estrofa|verse/i.test(l));
  if (!chorus.length || !verse.length) return false;
  const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  return p.tracks.filter((t) => {
    const target = `${t.id}.volume`;
    const curve = t.mixer.mute ? null : curveOf(p, target);
    if (!curve?.points.length) return false;
    const level = (steps) => mean(steps.map((s) => curveReal(target, curveValue(curve.points, s))));
    return 20 * Math.log10(Math.max(1e-4, level(chorus)) / Math.max(1e-4, level(verse))) >= 1.5;
  }).length >= 2;
}

/** Steps in a sensible order. Each one knows if it is done and where to go to do it. */
export function songPath(p) {
  const bars = Math.ceil(songSteps(p) / STEPS_PER_BAR);
  const energy = energyMap(p, bars).filter((v) => v > 0);
  const range = energy.length ? Math.max(...energy) - Math.min(...energy) : 0;
  const used = new Set(p.clips.filter((c) => !c.mute).map((c) => c.track));
  const kinds = p.tracks.filter((t) => used.has(t.id) && !t.mixer.mute);
  const linked = new Set(p.sections.map((s) => sectionKey(s.label)));
  const written = p.lyricBook.filter((l) => l.text.trim().split('\n').length >= 2 && linked.has(sectionKey(l.label))).length;
  const voice = p.clips.some((c) => c.takes && !c.mute);
  const open = (tab) => (app) => app.setUi({ dockTab: tab, dockOpen: true });
  return [
    { id: 'base', name: 'Base con ritmo y armonía', hint: 'Batería y al menos un instrumento en el arreglo', doneText: `${kinds.length} pistas sonando`, done: kinds.some(isBeat) && kinds.some(isHarmony), go: open('channels') },
    { id: 'shape', name: 'Estructura completa', hint: 'Cinco secciones o más y al menos minuto y medio', doneText: `${p.sections.length} secciones`, done: p.sections.length >= 5 && songSeconds(p) >= 90, go: (app) => app.run.zoomFit() },
    { id: 'contrast', name: 'Contraste entre partes', hint: 'Quita pistas en las estrofas o usa «Que crezca el estribillo»', doneText: 'El coro tiene de dónde crecer', done: range >= 0.35 || stepsBack(p), go: (app) => (whyNot(p) ? app.run.zoomFit() : app.run.grow()) },
    { id: 'words', name: 'Letra de dos secciones', hint: 'Escribe al menos la estrofa y el coro', doneText: `${written} secciones con letra`, done: written >= 2, go: open('lyrics') },
    { id: 'voice', name: 'Voz o instrumento grabado', hint: 'Una toma tuya en el arreglo', doneText: 'Hay tomas en el arreglo', done: voice, go: open('record') },
    { id: 'mix', name: 'Mezcla repasada', hint: 'Ajusta volúmenes y márcala como lista en el mezclador', doneText: 'La diste por buena', done: p.done.mix, go: open('mixer') },
    { id: 'listen', name: 'Escucha de principio a fin', hint: 'Reproduce toda la canción sin parar', doneText: 'Escuchada entera', done: p.done.listen, go: (app) => { app.setMode('song'); app.setPlayheadStart(0); if (!app.playing) app.play(); } },
    { id: 'export', name: 'Exportada', hint: 'Saca el WAV final', doneText: 'WAV exportado', done: p.done.export, go: (app) => app.run.export() },
  ];
}
export const nextStep = (steps) => steps.find((s) => !s.done) ?? null;
