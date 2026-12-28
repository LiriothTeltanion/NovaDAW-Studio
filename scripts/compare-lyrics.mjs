// Which installed model writes the best lyrics on this computer? Same subjects, same steps, measured by the same ruler.
//   node scripts/compare-lyrics.mjs modelA modelB [--langs es,en,he] [--cpu] [--lock file]
// Leaves data/motor/comparacion.json (songs without names, to be read blind), comparacion-clave.json (who wrote what)
// and data/motor/modelos.json, which the engine follows. How natural a sentence sounds is left out of the figures: only
// a model can say it, and each one prefers its own way of writing. Read the songs, look at the key and decide:
//   node scripts/compare-lyrics.mjs --pick es=modelA,en=modelA,he=modelB
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measureLyric, measureSong } from '../js/engine/lyric-measure.js';
import { learnScale } from '../js/engine/sense-scale.js';
import { writeSong } from '../js/engine/workshop.js';
import { releaseLock, takeLock } from './gpu-lock.mjs';
import { speaker, textModels, unload } from './text-model.mjs';

const THEMES = {
  es: [['Una madre aprende a usar el móvil para ver a su hijo, que trabaja lejos, y siempre enfoca el techo de la cocina.', 'el hijo'], ['El último día de una tienda de bicicletas: el dueño regala el timbre que nadie compró en veinte años.', 'el dueño']],
  en: [['A night bus driver keeps the umbrella that a girl forgot, and every rainy night he drives slower past her stop.', 'the driver'], ['Two brothers paint their late father\'s boat the wrong colour and decide to leave it that way.', 'the younger brother']],
  he: [['סבתא משאירה הודעות ארוכות בתא הקולי, והנכד שומע אותן במטבח אחרי שהיא איננה.', 'הנכד'], ['זוג עובר דירה ומוצא על הקיר סימני גובה של ילדים שהם לא מכירים.', 'האישה']],
};
const SECTIONS = ['Verso', 'Coro', 'Verso 2', 'Coro', 'Puente', 'Coro'].map((label) => ({ label }));

/** A whole song by the figures that do not depend on any model. */
export function figureOf(song) {
  return measureSong(song.sections.map((s) => ({ ...s, measure: measureLyric(s.lines, { lang: song.lang, targets: s.targets, chorus: s.chorus, hook: s.chorus ? song.idea.hook : '' }) })));
}
/** Best model per language: the higher mean; when they tie within two points, the quicker one. */
export function verdict(rows) {
  const langs = {};
  for (const lang of new Set(rows.map((r) => r.lang))) {
    const all = [...Map.groupBy(rows.filter((r) => r.lang === lang), (r) => r.model)].map(([model, list]) => ({ model, score: Math.round(list.reduce((s, r) => s + r.score, 0) / list.length), seconds: Math.round(list.reduce((s, r) => s + r.seconds, 0) / list.length) }));
    all.sort((a, b) => (Math.abs(a.score - b.score) <= 2 ? a.seconds - b.seconds : b.score - a.score));
    langs[lang] = { best: all[0].model, all };
  }
  return langs;
}

async function pick(home, text) {
  const file = join(home, 'modelos.json');
  const old = await readFile(file, 'utf8').then(JSON.parse, () => ({}));
  const have = (await textModels())?.map((m) => m.name) ?? [];
  for (const [lang, model] of text.split(',').map((x) => x.split('='))) {
    if (!THEMES[lang] || !have.includes(model)) throw new Error(`No entiendo «${lang}=${model}». El modelo tiene que estar instalado.`);
    old.langs = { ...old.langs, [lang]: { ...old.langs?.[lang], best: model, by: 'lectura' } };
  }
  await writeFile(file, JSON.stringify({ ...old, when: new Date().toISOString() }, null, 1));
}

async function main(args) {
  const flag = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  const names = args.filter((a, i) => !a.startsWith('--') && !['--langs', '--lock'].includes(args[i - 1]));
  const home = join(fileURLToPath(new URL('..', import.meta.url)), 'data', 'motor');
  if (flag('--pick')) return pick(home, flag('--pick'));
  const have = await textModels();
  if (!have) throw new Error('Ollama no está abierto.');
  const models = names.length ? names : have.map((m) => m.name);
  for (const m of models) if (!have.some((x) => x.name === m)) throw new Error(`«${m}» no está instalado en Ollama.`);
  const cpu = args.includes('--cpu');
  const lock = flag('--lock');
  if (!cpu && !lock) throw new Error('Para usar la gráfica indica --lock con el archivo de turno, o usa --cpu.');
  const token = cpu ? null : await takeLock(resolve(lock), 'nova-daw comparación de letras');
  if (!cpu && !token) throw new Error('La tarjeta gráfica está ocupada.');
  await mkdir(home, { recursive: true });
  const songs = [];
  const scales = {};
  try {
    for (const model of models) {
      for (const lang of (flag('--langs') ?? 'es,en,he').split(',')) for (const [theme, view] of THEMES[lang]) {
        const ask = speaker({ model, cpu });
        scales[`${model} ${lang}`] ??= { value: await learnScale(ask.sense, lang) };
        ask.scale = { [lang]: scales[`${model} ${lang}`].value };
        const t = Date.now();
        try {
          const song = await writeSong({ ask, lang, theme, view, syllables: 9, sections: SECTIONS, care: 'rapido' });
          songs.push({ model, lang, theme, seconds: (Date.now() - t) / 1000, song });
          console.log(`${model} · ${lang} · ${song.idea.title} · ${Math.round((Date.now() - t) / 1000)} s`);
        } catch (e) { songs.push({ model, lang, theme, seconds: (Date.now() - t) / 1000, song: null }); console.log(`${model} · ${lang} · no terminó: ${e.message}`); }
      }
      await unload(model);
    }
    for (const s of songs) s.score = s.song ? figureOf(s.song) : 0;
  } finally { if (token) await releaseLock(resolve(lock), token); }
  const blind = songs.map((s, i) => ({ s, id: `${s.lang}-${String((i * 7919 + Date.now()) % 9973).padStart(4, '0')}` })).sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(join(home, 'comparacion.json'), JSON.stringify(blind.map(({ s, id }) => ({ id, lang: s.lang, theme: s.theme, title: s.song?.idea.title, sections: (s.song?.sections ?? []).map((x) => ({ label: x.label, lines: x.lines })) })), null, 1));
  await writeFile(join(home, 'comparacion-clave.json'), JSON.stringify(blind.map(({ s, id }) => ({ id, model: s.model, score: s.score, seconds: Math.round(s.seconds) })), null, 1));
  const langs = verdict(songs);
  const old = await readFile(join(home, 'modelos.json'), 'utf8').then(JSON.parse, () => ({}));
  await writeFile(join(home, 'modelos.json'), JSON.stringify({ when: new Date().toISOString(), langs: { ...old.langs, ...langs } }, null, 1));
  for (const [lang, v] of Object.entries(langs)) console.log(`${lang}: ${v.all.map((m) => `${m.model} ${m.score} (${m.seconds} s)`).join(' · ')}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
