// Takes every picture of the manual again from the real app, with songs of its own templates and invented files.
// Writes art/manual/*.webp and js/manual/marks.js (where each numbered mark goes; the numbers are drawn by the app).
// Usage: node scripts/capture-manual.mjs --playwright <project folder that has playwright> [picture…]
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MARKS } from '../js/manual/marks.js';
import { PICTURES } from '../js/manual/pictures.js';
import { invented } from './manual-samples.mjs';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const at = process.argv.indexOf('--playwright');
if (at < 0) { console.error('Usage: node scripts/capture-manual.mjs --playwright <project folder that has playwright> [picture…]'); process.exit(1); }
const { chromium } = createRequire(join(resolve(process.argv[at + 1]), 'package.json'))('playwright');
const only = process.argv.slice(2).filter((x, i) => i + 2 !== at && i + 2 !== at + 1);

const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
const server = createServer(async (q, a) => {
  try {
    const path = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^[\\/]+/, '') || 'index.html';
    const body = await readFile(join(ROOT, path));
    a.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    a.end(body);
  } catch { a.writeHead(404); a.end(); }
});
await new Promise((r) => { server.listen(0, '127.0.0.1', r); });

const W = 1440;
const H = 880;
const SCALE = 1.125;
// NOVA_VOICE: a WAV that plays as the microphone, for the pictures where somebody sings.
const VOICE = process.env.NOVA_VOICE;
const browser = await chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(VOICE ? [`--use-file-for-fake-audio-capture=${VOICE}`] : [])] });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, serviceWorkers: 'block', permissions: ['microphone', 'midi'], reducedMotion: 'reduce' });
const page = await context.newPage();
page.on('pageerror', (e) => console.error('  page error:', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.__novaDaw && document.querySelector('.tl-grid'));

// ---------- small hands ----------
const key = (k) => `[data-key="${k}"]`;
const wait = (ms) => page.waitForTimeout(ms);
const click = async (s, o) => { await page.locator(s).first().click(o); await wait(200); };
const run = async (id, ...args) => { await page.evaluate(([i, a]) => window.__novaDaw.app.run[i](...a), [id, args]); await wait(350); };
const ui = async (patch) => { await page.evaluate((p) => window.__novaDaw.app.setUi(p), patch); await wait(250); };
const dock = (dockTab, more = {}) => ui({ dockTab, dockOpen: true, ...more });
/** Choose the track that passes the test written as text: `t.kind === 'keys'`. */
const pick = async (test) => { await page.evaluate((x) => { const { app } = window.__novaDaw; const t = app.project.tracks.find(new Function('t', `return ${x}`)); if (!t) throw new Error(`No track: ${x}`); app.selectTrack(t.id); }, test); await wait(250); };
/** Scroll the piano roll until the notes of the track are in the middle. */
const notesInSight = () => page.evaluate(() => {
  const canvas = document.querySelector('.roll-canvas');
  let box = canvas.parentElement;
  while (box && box.scrollHeight <= box.clientHeight + 4) box = box.parentElement;
  const { app } = window.__novaDaw; // the roll goes from key 108 down to 21
  const notes = Object.values(app.project.patterns).flatMap((x) => x.notes?.[app.sel.track] ?? []).map((n) => n.pitch).sort((a, b) => a - b);
  if (box && notes.length) box.scrollTop = ((108 - notes[notes.length >> 1]) / 88) * box.scrollHeight - box.clientHeight / 2 + 40;
});
const SYNTH = "t.type === 'synth' && t.kind !== 'voice'";
const TIDY = { theme: 'noche', explorer: false, inspector: true, dockTab: 'channels', dockOpen: true, dockHeight: 330, noteStrip: false, curveLanes: false, chordLane: false, tool: 'select' };
async function reset() {
  await page.keyboard.press('Escape');
  await page.evaluate(() => { document.querySelectorAll('dialog[open]').forEach((d) => d.close()); window.__novaDaw.app.panels.windows.closeAll?.(); window.__novaDaw.app.stop?.(); });
  await ui(TIDY);
  await page.mouse.move(W / 2, 4);
  await page.evaluate(() => { document.activeElement?.blur?.(); window.__novaDaw.app.status(''); });
}
async function song(template) {
  await reset();
  await run('start');
  await click(key(`tpl:${template}`));
  await click(key('tpl-go'));
  await wait(700);
  await run('zoomFit');
}
const file = (f) => ({ name: f.name, mimeType: f.type, buffer: Buffer.from(f.bytes) });
async function choose(open, f) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), open()]);
  await chooser.setFiles(Array.isArray(f) ? f.map(file) : file(f));
  await wait(900);
}
/** A track with a sung phrase: three invented takes in one clip, with the best stretches already chosen. */
async function voice() {
  if (await page.evaluate(() => window.__novaDaw.project.clips.some((c) => c.takes?.length > 2))) return;
  await dock('record');
  await choose(() => click(`label:has(${key('rec-import')}), ${key('rec-import')}`), [1, 2, 3].map((n) => invented.sung(n)));
  await page.evaluate(async () => {
    const { chooseStretch } = await import('/js/takes.js');
    const { app } = window.__novaDaw;
    app.commit('Tomas de ejemplo', (p) => {
      const mine = p.clips.filter((c) => c.takes).slice(-3);
      const [a, b, c] = mine;
      a.takes = [a.takes[0], b.takes[0], c.takes[0]];
      p.clips = p.clips.filter((x) => x !== b && x !== c);
      a.start = 0;
      a.length = 64;
      chooseStretch(a, 16, 32, a.takes[1]);
      chooseStretch(a, 44, 64, a.takes[2]);
      const t = p.tracks.find((x) => x.id === a.track);
      t.name = 'Mi voz';
    });
  });
  await wait(300);
}
const chooseVoice = () => page.evaluate(() => { const { app } = window.__novaDaw; const c = app.project.clips.find((x) => x.takes?.length > 2); app.selectTrack(c.track); app.sel.clips = new Set([c.id]); app.refresh(); });
async function samples() {
  if (await page.evaluate(async () => (await (await import('/js/samples.js')).listSamples()).length)) return;
  await run('samples');
  await page.locator(`${key('smp-add')} input, input${key('smp-add')}, label:has(${key('smp-add')}) input`).first().setInputFiles(invented.samples().map(file));
  await wait(2500);
}
/** Open the window of an instrument, on a track that has it. */
async function plugin(engine) {
  if (engine === 'muestra') await samples();
  await reset();
  await pick(SYNTH);
  await dock('sound');
  await click(key(`inst:${engine}`));
  await wait(400);
  await page.evaluate(async (id) => {
    const { app } = window.__novaDaw;
    const { SYNTHS } = await import('/js/engines.js');
    if (id === 'muestra') await (await import('/js/ui/samples.js')).useSample(app, (await (await import('/js/samples.js')).listSamples()).find((x) => /Copa/.test(x.name)), 'notas');
    if (id === 'garganta') {
      const { makeTrack } = await import('/js/project.js');
      const t = makeTrack({ kind: 'voice', name: 'Voz' });
      app.commit('Voz de ejemplo', (p) => { p.tracks.push(t); });
      app.selectTrack(t.id);
    }
    app.commit('Nombre de ejemplo', (p) => { p.tracks.find((t) => t.id === app.sel.track).name = SYNTHS[id].name; });
    app.run.instrument();
  }, engine);
  await wait(1100);
}

// ---------- the pictures: [what to do, what to crop, where each mark goes] ----------
// A mark is a selector; it lands on the top left corner of the control. [selector, 'c'] puts it in the centre.
const FULL = null;
const DIALOG = 'dialog[open]';
const POP = '.menu, .popover, [popover]:popover-open';
const TOP = '#topbar';
const DOCK = '#dock';
const scenes = {};
const add = (id, make, crop = FULL, marks = [], more = {}) => { scenes[id] = { make, crop, marks, ...more }; };

add('estilos', async () => { await run('start'); }, DIALOG, ['.start > .segmented', '.style-filter input, .start input[type="search"], .start input[type="text"]', key('tpl:synthwave'), key('tpl-listen'), key('tpl-go')]);
add('ideas', async () => { await run('ideas'); }, DIALOG, ['.start textarea, .start .ideas input, .idea-ask input', '.start .btn.accent']);
add('pantalla-canciones', () => ui({ dockOpen: false }), '#timeline', ['[data-key^="mute:"]', '[data-key^="solo:"]', ['.clip', 'c']]);
add('pantalla', () => ui({ explorer: true }), FULL, ['#menubar', [TOP, 'l'], ['#inspector', 'l'], ['.clip >> nth=8', 'c'], ['#explorer', 'l'], [DOCK, 'l']]);
add('donde-opciones', async () => { await ui({ dockOpen: false }); }, { h: 150 }, [[key('menu:Opciones'), 'b'], [key('settings'), 'b']]);
add('opciones-aspecto', () => run('settings', 'look'), DIALOG, ['dialog input', 'dialog nav, .opt-nav, [role="tablist"]', '.theme-card, .themes button, [data-key^="theme:"]', '.dialog-head button']);
add('opciones-paneles', async () => { await run('settings', 'look'); await click(key('page:layout')); }, DIALOG, ['.options-main button[data-key^="space"], .options-main .opt button', '.options-main input[type="text"]']);
add('menu', () => click(key('menu:Archivo')), { w: 1280, h: 470 }, [key('menu:Archivo'), '.menu button, [role="menuitem"]', '.menu kbd, .menu small', key('space:componer')]);
add('transporte', () => ui({}), { x: 250, y: 40, w: 880, h: 78 }, ['to-start', 'play', 'record', 'moves', 'loop', 'metronome', 'tempo', 'key', 'path', 'undo'].map((k) => [key(k), 'b']));
add('tempo', () => click(key('tempo')), POP, ['.text', '.btn', 'input[type="range"]']);
add('tonalidad', () => click(key('key')), POP, ['select >> nth=0', 'select >> nth=1', '.btn.accent']);
add('ruta', () => click(key('path')), { x: 760, h: 560, w: 680 }, [[key('path'), 'b'], '.path-step:not(.done)']);
add('arreglo', () => ui({ dockOpen: false }), '#timeline', ['[data-key^="seg:Herramienta"]', key('snap'), key('zoom-fit'), ['.bars', 'l'], '.section', '.track-head .track-name']);
add('clip-menu', async () => { await ui({ dockOpen: false }); await page.locator('.clip').nth(6).click({ button: 'right' }); await wait(250); }, '#timeline', ['.clip.selected', '#text=Hacer único']);
add('acordes', async () => { await ui({ chordLane: true, dockOpen: false }); await click(key('chord-suggest')); await click(key('prog-go')); await wait(500); }, '#timeline', [['.chord-lane > *', 'c'], key('chord-add'), key('chord-melody'), key('chord-suggest')], { h: 330 });
add('sugerir', async () => { await ui({ chordLane: true }); await click(key('chord-suggest')); }, DIALOG, ['.chord-option', key('prog-go')]);
add('armonizar', async () => { await ui({ chordLane: true }); await click(key('chord-melody')); }, DIALOG, ['[data-key^="mel:"]', key('mel-hear'), key('mel-go')]);
add('canales', () => dock('channels'), DOCK, ['[data-key^="pat:"]', key('step:snare:12'), '[data-key^="fill:"]', '[data-key^="open:"]']);
add('canales-detalle', async () => { await pick("t.kind === 'hat'"); await dock('channels', { dockHeight: 470 }); await page.evaluate(() => document.querySelector('[data-key^="lane-tab:"]')?.scrollIntoView({ block: 'center' })); await wait(200); }, DOCK, ['[data-key^="lane-tab:"]', ['[data-key^="lane:"] >> nth=2', 'c']]);
add('piano-roll', async () => { await pick("t.kind === 'lead' || t.kind === 'keys'"); await dock('roll'); }, DOCK, [key('roll-snap'), key('roll-chord'), key('roll-view'), key('roll-tools'), ['canvas', 'c']]);
add('caracter', async () => { await pick("t.kind === 'lead' || t.kind === 'keys'"); await dock('roll', { noteStrip: true, dockHeight: 470 }); await notesInSight(); await page.locator('.roll-canvas').focus(); await page.keyboard.press('Control+a'); await wait(300); }, DOCK, [key('roll-strip'), '[data-key^="note:"]', key('note:hear'), key('note:plain')]);
add('retocar', async () => { await pick("t.kind === 'lead' || t.kind === 'keys'"); await dock('roll', { dockHeight: 420 }); await notesInSight(); await click(key('roll-tools')); await click('.menu button, [role="menuitem"]'); }, DOCK, ['[data-key^="np:"]', key('np-listen'), key('np-apply')]);
add('letra', async () => { await dock('lyrics', { dockHeight: 420 }); await page.locator('.lyric-area').fill('La ciudad se apaga detrás del cristal\nLlueve sobre el tren que me lleva a casa\nTodo lo que dije te sonó tan mal\nY aquí sigo contando lo que nos pasa'); await wait(500); }, DOCK, ['.lyric-tab', '.gut', key('reading')]);
add('automatizacion', async () => { await pick(SYNTH); await dock('auto', { dockHeight: 380 }); await click(key('shape:Colina')); }, DOCK, [key('auto-target'), '[data-key^="shape:"]', ['.auto-canvas', 'c']]);
add('curvas', async () => { await page.evaluate(() => { const { app } = window.__novaDaw; app.selectTrack(app.project.tracks[0].id); }); await dock('auto'); await click(key('shape:Subida')); await click(key('auto-curve')); await ui({ curveLanes: true, dockOpen: false }); }, '#timeline', [['.curve-area, .curve-line', 'c'], key('curves')]);
add('sonido', async () => { await pick(SYNTH); await dock('sound', { dockHeight: 440 }); }, DOCK, ['[data-key^="inst:"]', key('snd-invent'), '.macros', '.sound-main .group']);
add('ventana', async () => { await plugin('prisma'); }, '.plugin-layer > *', ['[data-key^="plug-sound:"]', ['.plugin-view', 'c'], '.plugin-controls', '.plugin-keys', '.plugin-extra']);
add('escenario', async () => { await plugin('sonoteca'); await click(key('hall-tab:tocar')); }, '.plugin-layer > *', [['.hall-photo', 'c'], '[data-key^="hall-tab:"]', '.hall-readout', '.hall-legend']);
for (const id of ['operador', 'horizonte']) add(id, () => plugin(id), '.plugin-layer > *', id === 'operador'
  ? [['[data-key="fm-lens:0"]', 'c'], ['[data-key="fm-lens:1"]', 'c'], key('fm-core'), '.plugin-controls', '[data-key^="fm-tab:"]', '[data-key^="fm-env:"]']
  : ['[data-key="hz-planet:0"]', '[data-key="hz-point"]', '.plugin-controls', '.hz-rows', '.plugin-more, .plugin-extra']);
const drumRoom = async (tab, recorded) => { await reset(); await run('drums'); if (recorded) { await click(key('kit-tab:baterias')); await click('.kit-card'); await wait(1500); } await click(key(`kit-tab:${tab}`)); await wait(700); };
add('ventana-bateria', () => drumRoom('pieza'), '.plugin-layer > *', [['.kit-tag:has-text("Bombo")', 'c'], '.kit-tag.missing', '.kit-micbar', '.pad.missing', '[data-key^="kit-tab:"]', '.kit-tools .btn, .kit-foot .btn.accent']);
add('baterias-enteras', () => drumRoom('baterias', true), '.plugin-layer > *', ['.kit-card >> nth=1', ['.mic', 'c'], '.kit-micbar .segmented']);
add('baterista', async () => { await drumRoom('cancion', true); await click(key('whofam:Metal negro y niebla')); await click(key('who:invierno')); await wait(600); }, '.plugin-layer > *', ['[data-key^="whofam:"]', '.who', key('who-write'), '.part select']);
add('canciones-nova', async () => { await run('novaSongs'); await wait(1200); }, DIALOG, ['.hero-text h3', key('nova-listen'), key('nova-open'), '[data-key^="nova:"] >> nth=2']);
add('cantar-notas', async () => { await pick("t.kind === 'lead' || t.kind === 'keys'"); await page.evaluate(() => { const { app } = window.__novaDaw; app.live((p) => { p.bpm = 120; p.key = 9; p.mode = 'aeolian'; app.pattern(p).notes[app.sel.track] = []; }); }); await dock('roll', { dockHeight: 440 }); await run('sing'); await wait(300); await click(key('sing-mic')); await wait(5600); }, DOCK, [key('sing-mic'), '.sing-now']);
add('ritmos-bateria', () => drumRoom('ritmos', true), '.plugin-layer > *', ['[data-key^="fam:"], .kit-panel .chip', '.groove-item', key('groove-hear'), key('groove-write')]);
const humming = async (step) => {
  await run('humSong');
  if (!step) return;
  // The window keeps the last tune while the page is open.
  if (await page.locator(key('hs-file')).count()) await choose(() => click(`dialog label:has(${key('hs-file')}), dialog ${key('hs-file')}`), invented.sung(1));
  else await click(key('hs-step-1'));
  await page.locator(key('hs-next')).waitFor();
  await wait(3500);
  for (let i = 1; i < step; i++) { await click(key('hs-next')); await wait(1200); }
};
add('tararear', () => humming(0), DIALOG, [key('hs-step-0'), [key('hs-rec'), 'c'], '[data-key^="hs-kind-"], .hs-card button', '.hs-card .segmented', key('hs-file')]);
add('tararear-notas', () => humming(1), DIALOG, [key('hs-bpm-tune'), key('hs-key'), key('hs-up'), key('hs-play-voz')]);
add('tararear-banda', () => humming(3), DIALOG, ['[data-key^="hs-style-"]', '[data-key^="hs-har-"]', '[data-key^="hs-on-"]', key('hs-add')]);
add('sonoteca', async () => { await pick(SYNTH); await dock('sound', { dockHeight: 440 }); await click(key('inst:sonoteca')); await click(key('sound:lib:violines')); await wait(900); }, DOCK, ['.sound-list .sound-item', '.arts button', '.macros']);
add('bateria-sonido', async () => { await pick("t.type === 'drum'"); await dock('sound', { dockHeight: 560 }); await wait(1500); }, DOCK, ['.recorded', '[data-key^="kit:"]', key('kit-all')]);
add('explorador', () => ui({ explorer: true, explorerTab: 'instruments', dockOpen: false }), '#explorer', [key('expt:instruments'), 'input', '.exp-item, [data-key^="exp:"]']);
add('samples', async () => { await samples(); await run('samples'); }, DIALOG, [`label:has(${key('smp-add')}), ${key('smp-add')}`, 'dialog input[type="search"], dialog input[type="text"]', '.sample-main']);
add('sample-editor', async () => { await samples(); await page.evaluate(async () => { const s = (await (await import('/js/samples.js')).listSamples()).find((x) => /Bucle/.test(x.name)); (await import('/js/ui/samples.js')).sampleEditor(window.__novaDaw.app, s); }); await wait(700); }, DIALOG, ['.sample-canvas', key('smp-sense'), key('smp-pads')]);
add('libreria', () => run('ownLibrary'), DIALOG, []);
add('grabar', async () => { await pick("t.type === 'audio'").catch(() => {}); await dock('record', { dockHeight: 420 }); await page.locator(key('mic-open')).click().catch(() => {}); await wait(1200); }, DOCK, [key('mic-device'), '.input-meter', key('rec-count'), key('rec-go')]);
add('tomas', async () => { await voice(); await chooseVoice(); await dock('record', { dockHeight: 440 }); }, DOCK, ['.take-lane', '.take-on', '[data-key^="take-whole:"]']);
add('clip-audio', async () => { await voice(); await chooseVoice(); await ui({ dockOpen: false }); await page.evaluate(() => { document.querySelector('[data-key="clip:gain"]').closest('.insp-block')?.scrollIntoView(); }); }, '#inspector', [key('clip:gain'), key('clip:nudgeMs'), '.insp-block.tempo']);
add('teclado', () => dock('midi', { dockHeight: 420 }), DOCK, [key('midi-panel-on'), key('midi-learn')]);
add('generar', () => dock('generate', { dockHeight: 460 }), DOCK, [key('gen-style'), '[data-key^="gen:"]', key('gen-go'), key('gen-listen')]);
add('tarareo', async () => { await voice(); await chooseVoice(); await run('hum'); await wait(2500); }, DIALOG, [key('hum-sound'), '[data-key^="seg:Ajuste al ritmo"]', key('hum-go')]);
add('abrir-proyecto', async () => { await choose(() => run('importProject'), invented.flp()); }, DIALOG, ['[data-key^="pi-kind:"]', '.pi-foot .btn', '.pi-foot .btn.accent']);
add('traer-midi', async () => { await choose(() => run('importMidi'), await inventedMidi()); }, DIALOG, ['dialog .segmented', '.midi-art']);
add('mezclador', () => dock('mixer', { dockHeight: 470 }), DOCK, ['[data-key^="fader:"]', '[data-key^="eq-"]', '[data-key^="mm:"]', key('mix-groups'), '[data-key^="listen-"]', key('eq-master')]);
add('ecualizador', async () => { await pick(SYNTH); await dock('mixer'); await page.evaluate(() => { const { app } = window.__novaDaw; document.querySelector(`[data-key="eq-${app.sel.track}"]`).click(); }); await wait(300); }, DIALOG, [['.eq-plot', 'c'], '.mix-bands', key('full-comp'), key('duck-source')]);
add('escenas', async () => {
  await dock('scenes', { dockHeight: 470 });
  await click(key('scenes-build'));
  await page.locator('.scene-go').nth(1).click();
  await wait(900);
  await page.locator('.scene-go').nth(3).click();
  await wait(250);
}, DOCK, ['.scene-go:not(.queued):not(.playing)', '.pad.leaving', '.scenes-bar .segmented', key('scenes-flow'), key('scenes-play')]);
add('movimiento', async () => { await pick("t.kind === 'pad'"); await run('movement'); await click(key('mod-idea:open')); await click(key('mod-idea:gate')); await page.evaluate(() => { document.querySelector('.movement .dialog-body').scrollTop = 0; }); }, DIALOG, ['.mod-head .segmented', '.mod-scope', key('mod-rate:0'), '.mod-cable', key('mod-add:0')]);
add('pulso', async () => { await run('pocket'); await click(key('feel:behind')); await click(key('feel:breathe')); }, DIALOG, [key('feel:breathe'), '.pocket-row.own .pocket-lane', '.pocket-row.own [data-key^="pocket-swing:"]', '.pocket-row.own [data-key^="pocket-late:"]']);
const tuning = async () => { await voice(); await chooseVoice(); await run('tuner'); await page.waitForFunction(() => /notas$/.test(document.querySelector('.tuner-card.one h3')?.textContent ?? ''), null, { timeout: 30000 }); await page.focus('.tuner-board'); };
add('afinar', async () => { await tuning(); for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight'); await wait(300); }, DIALOG, ['.tuner-board', '.tuner-card.one', key('tuner-go'), key('tuner-hear'), '.tuner-foot .segmented']);
add('segunda-voz', async () => { await tuning(); await click(key('tuner-go')); await click(key('tuner-place')); await page.evaluate(() => { document.querySelector('.tuner-voices').scrollIntoView({ block: 'end' }); }); await wait(300); }, DIALOG, ['.tuner-board', '.tuner-voices']);
add('traer-pistas', async () => {
  await page.evaluate(async () => { const { saveSong } = await import('/js/store.js'); const { createFromTemplate } = await import('/js/templates.js'); const { normalizeProject } = await import('/js/project.js'); await saveSong(normalizeProject(createFromTemplate('reggaeton'))); });
  await run('merge');
  await page.locator('.merge-song', { hasText: 'Reguetón' }).first().click();
  await wait(400);
  for (const i of [5, 6]) await page.locator('.merge-track').nth(i).click();
  await wait(300);
}, DIALOG, ['.merge-from', '.merge-track.on', `label:has(${key('merge-key')})`, '.merge-foot .segmented', key('merge-go')]);
add('cadenas', async () => { await pick("t.kind === 'bass'"); await run('chains'); await click(key('chain:anchor')); }, DIALOG, ['.chain-face', key('chain-amount'), '.chain-try .segmented', key('chain-keep'), key('chain-save'), '.chain-card']);
add('mezclas', async () => { await run('mixes'); await page.locator(key('mix-name')).fill('Noche ancha'); await click(key('mix-save')); await click('.chain-card'); }, DIALOG, ['.chain-card', key('mix-part:level'), '.mix-match .segmented', key('mix-take')]);
add('sonoridad', async () => { await run('loudness'); await page.waitForSelector('.loud-dial', { timeout: 120000 }); await wait(300); }, DIALOG, ['.loud-dial', '.loud-fact', '.loud-chart', '.loud-card']);
add('historial', async () => {
  await page.evaluate(() => { const { app } = window.__novaDaw; app.commit('Cambiar tempo', (p) => { p.bpm = 96; }); app.commit('Silenciar pista', (p) => { p.tracks[4].mixer.mute = true; }); app.run.undo(); app.run.undo(); app.commit('Subir el bajo', (p) => { p.tracks.find((t) => t.kind === 'bass').mixer.volume = 0.9; }); });
  await run('history');
}, DIALOG, ['.history-steps button, .history-step', '.history-paths button']);
add('mapa-samples', async () => {
  await samples();
  await reset();
  await run('samples');
  await page.locator(`dialog ${key('smp-add')} input, dialog input${key('smp-add')}, dialog label:has(${key('smp-add')}) input`).first().setInputFiles(invented.shelf().map(file));
  await page.waitForFunction(() => document.querySelectorAll('dialog .sample-row').length > 20);
  await click(`dialog ${key('seg:Cómo ver tus samples:true')}`);
  await wait(900);
  await page.locator('dialog .sound-dot').nth(4).hover();
}, DIALOG, ['.sample-looks .segmented', '.sound-dot.here']);
add('master', () => dock('mixer', { dockHeight: 470 }), '.strip.master, .strip:last-child', [key('fader:master'), key('limiter'), key('eq-master')]);
add('exportar', () => run('export'), DIALOG, ['[data-key^="seg:Qué exportar"]', key('exp:wave'), key('exp:faders'), key('exp:route')]);
add('versiones', async () => { await run('versions'); await page.locator('dialog .text').first().fill('Antes de cambiar el coro'); await click('dialog .btn.accent'); await wait(500); await page.locator('dialog .text').first().fill('Con la voz doblada').catch(() => run('versions')); await wait(300); }, DIALOG, ['.text', '[data-key^="compare:"]', '.version .btn:last-child']);
add('atajos', () => run('help'), DIALOG, ['.key']);
for (const id of ['neon', 'grave', 'prisma', 'pliegue', 'madera', 'valvula', 'cuerda', 'niebla', 'clasico', 'garganta', 'muestra']) add(id, () => plugin(id), '.plugin-layer > *', []);
add('tema-claro', async () => { await song('synthwave'); await ui({ theme: 'papel' }); await wait(600); }, FULL, []);

const inventedMidi = async () => ({ name: 'Canción de ejemplo.mid', type: 'audio/midi', bytes: await page.evaluate(async () => { const { projectToMidi } = await import('/js/midifile.js'); const { songSteps } = await import('/js/project.js'); const p = window.__novaDaw.project; return [...projectToMidi(p, songSteps(p))]; }) });

// ---------- shoot ----------
await mkdir(join(ROOT, 'art/manual'), { recursive: true });
const marks = { ...MARKS };
const toWebp = (png, box) => page.evaluate(async ([b64, crop]) => {
  const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
  const c = new OffscreenCanvas(crop.w, crop.h);
  c.getContext('2d').drawImage(img, -crop.x, -crop.y);
  const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: 0.8 })).arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}, [png.toString('base64'), box]);

await song('altpop');
let total = 0;
for (const [id, scene] of Object.entries(scenes)) {
  if (only.length && !only.includes(id)) continue;
  try {
    await reset();
    await scene.make();
    await wait(450);
    const scope = scene.crop;
    let box = { x: 0, y: 0, width: W, height: H };
    if (typeof scope === 'string') box = await page.locator(scope).filter({ visible: true }).last().boundingBox({ timeout: 6000 });
    else if (scope) box = { x: scope.x ?? 0, y: scope.y ?? 0, width: scope.w ?? W, height: scope.h ?? H };
    if (scene.h) box.height = Math.min(box.height, scene.h);
    const x = Math.max(0, box.x); const y = Math.max(0, box.y);
    box = { x, y, width: Math.min(W, box.x + box.width) - x, height: Math.min(H, box.y + box.height) - y };
    const where = [];
    for (const m of scene.marks) {
      const [sel, how] = [m].flat();
      const inside = typeof scope === 'string' && scope !== DIALOG && !sel.startsWith('#') ? page.locator(scope).filter({ visible: true }).last().locator(sel) : page.locator(sel.startsWith('#text=') ? sel.slice(1) : sel);
      const all = await inside.filter({ visible: true }).all();
      let b = null;
      for (const l of all.slice(0, 40)) { const r = await l.boundingBox(); if (r && r.x >= box.x - 2 && r.y >= box.y - 2 && r.x + 8 < box.x + box.width && r.y + 8 < box.y + box.height) { b = r; break; } }
      if (!b) { console.log(`  ${id}: no control for ${sel}`); where.push(null); continue; }
      const spot = how === 'c' ? [b.x + b.width / 2, b.y + b.height / 2] : how === 'b' ? [b.x + b.width / 2, b.y + b.height] : how === 'l' ? [b.x + 40, b.y + b.height / 2] : [b.x + 3, b.y + 3];
      const pc = (v, from, size) => Math.round(Math.min(98.6, Math.max(1.4, ((v - from) / size) * 100)) * 10) / 10;
      where.push([pc(spot[0], box.x, box.width), pc(spot[1], box.y, box.height)]);
    }
    const png = await page.screenshot();
    const crop = { x: Math.round(box.x * SCALE), y: Math.round(box.y * SCALE), w: Math.round(box.width * SCALE), h: Math.round(box.height * SCALE) };
    const bytes = Buffer.from(await toWebp(png, crop), 'base64');
    await writeFile(join(ROOT, `art/manual/${id}.webp`), bytes);
    total += bytes.length;
    if (where.some((w) => !w) || scene.marks.length !== PICTURES[id][1].length) {
      console.log(`  ${id}: ${scene.marks.length} marks, ${PICTURES[id][1].length} names`);
      if (process.env.KEYS) console.log(await page.evaluate((s) => { const all = [...document.querySelectorAll(s || 'body')].filter((n) => n.checkVisibility()).at(-1); return [...new Set([...all.querySelectorAll('[data-key],[class]')].filter((n) => n.checkVisibility()).map((n) => `${n.dataset.key ? `#${n.dataset.key}` : ''}.${String(n.getAttribute('class')).replaceAll(' ', '.')}`))].slice(0, 90).join('  '); }, typeof scope === 'string' ? scope : ''));
    }
    marks[id] = { w: crop.w, h: crop.h, at: where.filter(Boolean) };
    console.log(`${id} ${crop.w}x${crop.h} ${Math.round(bytes.length / 1024)} KB`);
  } catch (err) { console.log(`FAILED ${id}: ${err.message.split('\n').slice(0, 3).join(' | ')}`); }
}
await browser.close();
server.close();
const lines = Object.keys(PICTURES).filter((id) => marks[id]).map((id) => `  ${/^[a-z]+$/.test(id) ? id : `'${id}'`}: ${JSON.stringify(marks[id]).replaceAll('"', '').replaceAll(':', ': ').replaceAll(',', ', ')},`);
await writeFile(join(ROOT, 'js/manual/marks.js'), `// Written by scripts/capture-manual.mjs. Do not edit by hand.\n// Size of each picture and place of its numbers, in percent.\nexport const MARKS = {\n${lines.join('\n')}\n};\n`);
console.log(`${Math.round(total / 1024)} KB in this run`);
