// Which installed model writes the best lyrics on this computer? Same subjects, same steps, measured by the same ruler.
//   node scripts/compare-lyrics.mjs modelA modelB [--langs es,en,he] [--cpu] [--lock file]
// Leaves data/motor/comparacion.json (songs without names, to be read blind), comparacion-clave.json (who wrote what)
// and data/motor/modelos.json, which the engine follows. Sentences are always judged with the smallest model of the
// list, so no model marks its own homework with its own word frequencies.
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

/** Every song read again by one judge. `sense` is ask.sense of that judge. */
export async function judgeSong(song, sense, intro, scale) {
  const done = new Map();
  const out = [];
  for (const s of song.sections) {
    const key = s.lines.join('|');
    if (!done.has(key)) {
      const heard = [];
      for (let i = 0; i < s.lines.length; i++) heard.push(await sense(s.lines[i], s.lines.slice(Math.max(0, i - 2), i), intro));
      done.set(key, heard);
    }
    out.push({ ...s, measure: measureLyric(s.lines, { lang: song.lang, targets: s.targets, chorus: s.chorus, hook: s.chorus ? song.idea.hook : '', sense: done.get(key), scale }) });
  }
  return { score: measureSong(out), sections: out };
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

async function main(args) {
  const flag = (name) => { const i = args.indexOf(name); return i < 0 ? null : args[i + 1]; };
  const names = args.filter((a, i) => !a.startsWith('--') && !['--langs', '--lock'].includes(args[i - 1]));
  const have = await textModels();
  if (!have) throw new Error('Ollama no está abierto.');
  const models = names.length ? names : have.map((m) => m.name);
  for (const m of models) if (!have.some((x) => x.name === m)) throw new Error(`«${m}» no está instalado en Ollama.`);
  const cpu = args.includes('--cpu');
  const lock = flag('--lock');
  if (!cpu && !lock) throw new Error('Para usar la gráfica indica --lock con el archivo de turno, o usa --cpu.');
  const token = cpu ? null : await takeLock(resolve(lock), 'nova-daw comparación de letras');
  if (!cpu && !token) throw new Error('La tarjeta gráfica está ocupada.');
  const home = join(fileURLToPath(new URL('..', import.meta.url)), 'data', 'motor');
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
    const judge = [...models].sort((a, b) => have.find((m) => m.name === a).gb - have.find((m) => m.name === b).gb)[0];
    const { sense } = speaker({ model: judge, cpu });
    for (const s of songs) Object.assign(s, s.song ? await judgeSong(s.song, sense, '', scales[`${judge} ${s.lang}`].value) : { score: 0, sections: [] });
    await unload(judge);
  } finally { if (token) await releaseLock(resolve(lock), token); }
  const blind = songs.map((s, i) => ({ s, id: `${s.lang}-${String((i * 7919 + Date.now()) % 9973).padStart(4, '0')}` })).sort((a, b) => a.id.localeCompare(b.id));
  await writeFile(join(home, 'comparacion.json'), JSON.stringify(blind.map(({ s, id }) => ({ id, lang: s.lang, theme: s.theme, title: s.song?.idea.title, sections: s.sections.map((x) => ({ label: x.label, lines: x.lines })) })), null, 1));
  await writeFile(join(home, 'comparacion-clave.json'), JSON.stringify(blind.map(({ s, id }) => ({ id, model: s.model, score: s.score, seconds: Math.round(s.seconds) })), null, 1));
  const langs = verdict(songs);
  const old = await readFile(join(home, 'modelos.json'), 'utf8').then(JSON.parse, () => ({}));
  await writeFile(join(home, 'modelos.json'), JSON.stringify({ when: new Date().toISOString(), langs: { ...old.langs, ...langs } }, null, 1));
  for (const [lang, v] of Object.entries(langs)) console.log(`${lang}: ${v.all.map((m) => `${m.model} ${m.score} (${m.seconds} s)`).join(' · ')}`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
