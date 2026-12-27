// Song path: what a finished song needs, checked against the project itself.
import { energyMap } from './arrange.js';
import { sectionKey } from './lyrics.js';
import { songSeconds, songSteps, STEPS_PER_BAR } from './project.js';

/** Steps in a sensible order. Each one knows if it is done and where to go to do it. */
export function songPath(p) {
  const bars = Math.ceil(songSteps(p) / STEPS_PER_BAR);
  const energy = energyMap(p, bars).filter((v) => v > 0);
  const range = energy.length ? Math.max(...energy) - Math.min(...energy) : 0;
  const used = new Set(p.clips.filter((c) => !c.mute).map((c) => c.track));
  const kinds = p.tracks.filter((t) => used.has(t.id));
  const linked = new Set(p.sections.map((s) => sectionKey(s.label)));
  const written = p.lyricBook.filter((l) => l.text.trim().split('\n').length >= 2 && linked.has(sectionKey(l.label))).length;
  const voice = p.clips.some((c) => c.takes && !c.mute);
  const open = (tab) => (app) => app.setUi({ dockTab: tab, dockOpen: true });
  return [
    { id: 'base', name: 'Base con ritmo y armonía', hint: 'Batería y al menos un instrumento en el arreglo', doneText: `${kinds.length} pistas sonando`, done: kinds.some((t) => t.type === 'drum') && kinds.some((t) => t.type === 'synth'), go: open('channels') },
    { id: 'shape', name: 'Estructura completa', hint: 'Cinco secciones o más y al menos minuto y medio', doneText: `${p.sections.length} secciones`, done: p.sections.length >= 5 && songSeconds(p) >= 90, go: (app) => app.run.zoomFit() },
    { id: 'contrast', name: 'Contraste entre partes', hint: 'Quita pistas en las estrofas para que el coro crezca', doneText: 'El mapa de energía sube y baja', done: range >= 0.35, go: (app) => app.run.zoomFit() },
    { id: 'words', name: 'Letra de dos secciones', hint: 'Escribe al menos la estrofa y el coro', doneText: `${written} secciones con letra`, done: written >= 2, go: open('lyrics') },
    { id: 'voice', name: 'Voz o instrumento grabado', hint: 'Una toma tuya en el arreglo', doneText: 'Hay tomas en el arreglo', done: voice, go: open('record') },
    { id: 'mix', name: 'Mezcla repasada', hint: 'Ajusta volúmenes y márcala como lista en el mezclador', doneText: 'La diste por buena', done: p.done.mix, go: open('mixer') },
    { id: 'listen', name: 'Escucha de principio a fin', hint: 'Reproduce toda la canción sin parar', doneText: 'Escuchada entera', done: p.done.listen, go: (app) => { app.setMode('song'); app.setPlayheadStart(0); if (!app.playing) app.play(); } },
    { id: 'export', name: 'Exportada', hint: 'Saca el WAV final', doneText: 'WAV exportado', done: p.done.export, go: (app) => app.run.export() },
  ];
}
export const nextStep = (steps) => steps.find((s) => !s.done) ?? null;
