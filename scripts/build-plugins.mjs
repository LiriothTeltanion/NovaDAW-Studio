// Compiles the three VST3 instruments and puts their folders together, ready to copy to «Common Files\VST3».
//   NOVA_LLVM=<llvm-mingw> NOVA_VST3=<vst3sdk> node scripts/build-plugins.mjs [--zip]
// Their sounds come from scripts/build-plugin-data.mjs, which only has to run when sounds change.
import { execFile } from 'node:child_process';
import { cp, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { SYNTHS } from '../js/engines.js';
import { FAMILIES } from '../js/library/bank.js';
import { KIT_PICTURES } from '../js/ui/plugins/kit-pictures.js';
import { ENGINE_NAMES, pluginOptions } from './plugin-names.mjs';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NATIVE = join(ROOT, 'native', 'nova-vst');
const BUILD = join(NATIVE, 'build');
const { NOVA_LLVM: LLVM, NOVA_VST3: SDK } = process.env;
if (!LLVM || !SDK) { console.error('Set NOVA_LLVM to the folder of llvm-mingw and NOVA_VST3 to the folder of the VST3 SDK.'); process.exit(1); }
const CLANG = join(LLVM, 'bin', 'clang++.exe');
const FLAGS = ['--target=x86_64-w64-mingw32', '-std=c++20', '-O2', '-DNDEBUG', '-DRELEASE', '-DUNICODE', '-D_UNICODE', '-DSMTG_OS_WINDOWS=1', '-D_WIN32_WINNT=0x0A00'];
const OURS = ['-Wall', '-Wextra', '-Wno-unused-parameter', '-Wno-overloaded-virtual', '-Wno-non-virtual-dtor', '-Wno-delete-non-abstract-non-virtual-dtor'];

export const PLUGINS = [
  { id: 'drums', name: 'Nova Bateria', file: 'Nova Bateria', kind: 'Instrument|Drum', uid: '0x6E6F7661, 0x44524D31, 0x4C495249, 0x4F544801', objects: ['drums'], res: 'bateria' },
  { id: 'synth', name: 'Nova Sintes', file: 'Nova Sintes', kind: 'Instrument|Synth', uid: '0x6E6F7661, 0x53594E31, 0x4C495249, 0x4F544802', objects: ['synth', 'waves', 'operators'], res: 'sintes' },
  { id: 'sampler', name: 'Nova Sonoteca', file: 'Nova Sonoteca', kind: 'Instrument|Sampler', uid: '0x6E6F7661, 0x4C494231, 0x4C495249, 0x4F544803', objects: ['sampler'], res: 'sonoteca' },
  { id: 'amp', name: 'Nova Ampli', file: 'Nova Ampli', kind: 'Fx|Distortion', uid: '0x6E6F7661, 0x414D5031, 0x4C495249, 0x4F544804', objects: ['amp'], res: 'ampli' },
  { id: 'space', name: 'Nova Espacio', file: 'Nova Espacio', kind: 'Fx|Reverb', uid: '0x6E6F7661, 0x53504331, 0x4C495249, 0x4F544805', objects: ['space'], res: 'espacio' },
];
const SDK_SOURCES = [
  'base/source/baseiids.cpp', 'base/source/fbuffer.cpp', 'base/source/fdebug.cpp', 'base/source/fobject.cpp', 'base/source/fstreamer.cpp', 'base/source/fstring.cpp', 'base/source/updatehandler.cpp', 'base/thread/source/flock.cpp',
  'pluginterfaces/base/conststringtable.cpp', 'pluginterfaces/base/coreiids.cpp', 'pluginterfaces/base/funknown.cpp', 'pluginterfaces/base/ustring.cpp',
  'public.sdk/source/common/commoniids.cpp', 'public.sdk/source/common/pluginview.cpp', 'public.sdk/source/main/dllmain.cpp', 'public.sdk/source/main/moduleinit.cpp', 'public.sdk/source/main/pluginfactory.cpp',
  'public.sdk/source/vst/vstbus.cpp', 'public.sdk/source/vst/vstcomponentbase.cpp', 'public.sdk/source/vst/vstinitiids.cpp', 'public.sdk/source/vst/vstparameters.cpp', 'public.sdk/source/vst/vstsinglecomponenteffect.cpp',
];
const time = (f) => stat(f).then((s) => s.mtimeMs, () => 0);
let free = Math.max(2, Math.floor(availableParallelism() / 2));
const queue = [];
async function compile(source, object, extra = [], uses = []) {
  const newest = Math.max(await time(source), ...await Promise.all(uses.map(time)));
  if (await time(object) > newest) return object;
  if (free) free--; else await new Promise((go) => queue.push(go));
  try {
    const { stderr } = await run(CLANG, [...FLAGS, ...extra, '-c', source, '-o', object], { maxBuffer: 1e8 });
    if (stderr.trim() && extra.includes('-Wall')) console.warn(stderr.trim());
  } finally { const next = queue.shift(); if (next) next(); else free++; }
  return object;
}

await mkdir(join(BUILD, 'sdk'), { recursive: true });
const only = process.argv.slice(2);
const headers = ['nova.h', 'fx.h', 'gui.h', 'waves.h', 'operators.h'].map((f) => join(NATIVE, f));
const include = [`-isystem${SDK}`, `-I${NATIVE}`];
const sdk = SDK_SOURCES.map((f) => compile(join(SDK, f), join(BUILD, 'sdk', `${basename(f, '.cpp')}.o`), [...include, '-w']));
const shared = ['nova', 'gui'].map((f) => compile(join(NATIVE, `${f}.cpp`), join(BUILD, `${f}.o`), [...include, ...OURS], headers));

/** What each window looks like: picture, colour and a line about it; and where the pieces of each kit are. */
const KIND_KEYS = { kick: 36, kick2: 35, snare: 38, hat: 42, openhat: 46, crash: 49, crash2: 57, ride: 51, tom1: 48, tom2: 45, floor: 43, floor2: 41 };
const LATIN = { crash: 49, tumba: 64, conga: 63, bongo1: 60, bongo2: 61, cowbell: 56, tom1: 65, tom2: 48, maracas: 70, guiro: 73 };
const FAMILY_COLORS = { cuerdas: 'ffb072', maderas: '9fe0a5', metales: 'ffd36a', teclas: '9cc7ff', guitarras: 'ff8a5c', bajos: 'b48cff', laminas: '8ff0e0', percusion: 'ff9ab0', mundo: 'f0a0ff' };
/** For the effects: what the window shows with each amplifier and each room. */
const LOOKS = {
  amp: [
    ['Limpio', 'guitarras', '8fd8ff', 'Válvulas frías y mucho aire: acordes, arpegios y todo lo que quieras poner detrás.'],
    ['Crujido', 'valvula', 'ffb35c', 'Se rompe cuando aprietas la mano y se limpia cuando la sueltas.'],
    ['Alta ganancia', 'valvula', 'ff7a6b', 'Tres válvulas en fila: riffs, solistas y paredes.'],
    ['Metal moderno', 'kit-metal', 'ff4d5e', 'Apretado abajo y con filo arriba. Pide la puerta cerrada y un pedal delante.'],
    ['Bajo', 'bajos', 'b48cff', 'Suelo firme, medios con madera y dientes si los buscas.'],
  ],
  space: [
    ['Sala', 'madera', 'ffcf8a', 'Una habitación de verdad, para pegar las cosas entre sí.'],
    ['Placa', 'prisma', '7fd4ff', 'Chapa que vibra: el brillo de las voces y de las cajas.'],
    ['Catedral', 'cuerdas', 'ffb072', 'Piedra y altura: coros, trémolos y finales.'],
    ['Abismo', 'niebla', 'c79bff', 'Un sitio que no existe y que tarda en olvidar lo que oye.'],
    ['Al revés', 'horizonte', 'ff9ecb', 'La cola crece y se corta: el truco más viejo del shoegaze.'],
  ],
};
async function dress(plugin, to) {
  const lines = [];
  const art = new Set();
  if (plugin.id === 'synth') {
    Object.keys(ENGINE_NAMES).forEach((engine, i) => {
      const look = Object.values(SYNTHS).find((s) => s.engine === engine);
      lines.push([pluginOptions.motor[i], look.art, look.color.slice(1), look.desc].join('|'));
      art.add(look.art);
    });
  } else if (plugin.id === 'sampler') {
    for (const id of Object.keys(FAMILIES)) if (await time(join(ROOT, 'art', 'plugins', `${id}.webp`))) { lines.push([id, id, FAMILY_COLORS[id] ?? 'ffd37a', FAMILIES[id].name ?? FAMILIES[id]].join('|')); art.add(id); }
  } else if (LOOKS[plugin.id]) {
    for (const [name, picture, color, text] of LOOKS[plugin.id]) { lines.push([name, picture, color, text].join('|')); art.add(picture); }
  } else {
    const spots = Object.entries(KIT_PICTURES).flatMap(([picture, { spots: list }]) => list.map((s) => [picture, (picture === 'kit-latino' ? LATIN : KIND_KEYS)[s.id], ...s.shape.slice(0, 5).map((v) => Math.round(v * 1e5) / 1e5)]).filter((s) => s[1]).map((s) => s.join('|')));
    await writeFile(join(to, 'golpes.txt'), spots.join('\n'));
    for (const id of Object.keys(KIT_PICTURES)) art.add(id);
  }
  await writeFile(join(to, 'aspecto.txt'), lines.join('\n'));
  await Promise.all([...art].map(async (id) => {
    const from = join(ROOT, 'art', 'plugins', `${id}.webp`);
    const sharp = join(to, `${id}.jpg`);
    if (await time(sharp) > await time(from)) return;
    await run('ffmpeg', ['-v', 'error', '-y', '-i', from, '-vf', 'scale=1400:-2:flags=lanczos', '-q:v', '3', sharp]);
    await run('ffmpeg', ['-v', 'error', '-y', '-i', from, '-vf', 'scale=480:-2,gblur=sigma=14', '-q:v', '4', join(to, `${id}-b.jpg`)]);
  }));
}

const out = join(BUILD, 'vst3');
await Promise.all(PLUGINS.filter((p) => !only.length || only.includes(p.id)).map(async (p) => {
  const which = join(BUILD, `${p.id}-which.h`);
  const text = `#define NOVA_UID ${p.uid}\n#define NOVA_NAME "${p.name}"\n#define NOVA_KIND "${p.kind}"\n`;
  if (await readFile(which, 'utf8').catch(() => '') !== text) await writeFile(which, text);
  const own = [...p.objects.map((f) => compile(join(NATIVE, `${f}.cpp`), join(BUILD, `${f}.o`), [...include, ...OURS], headers)), compile(join(NATIVE, 'plugin.cpp'), join(BUILD, `${p.id}-plugin.o`), [...include, ...OURS, '-include', which], [...headers, which])];
  const objects = await Promise.all([...sdk, ...shared, ...own]);
  const bundle = join(out, `${p.file}.vst3`, 'Contents');
  const binary = join(bundle, 'x86_64-win', `${p.file}.vst3`);
  await mkdir(dirname(binary), { recursive: true });
  await mkdir(join(bundle, 'Resources'), { recursive: true });
  await run(CLANG, ['--target=x86_64-w64-mingw32', '-shared', '-static', '-s', ...objects, '-o', binary, '-ld2d1', '-ldwrite', '-lwindowscodecs', '-lole32', '-loleaut32', '-luuid', '-lshell32', '-lshlwapi', '-luser32', '-lgdi32', '-lnormaliz', '-lcomctl32'], { maxBuffer: 1e8 });
  const res = join(BUILD, 'res', p.res);
  const wanted = (await readdir(res)).filter((f) => !f.endsWith('.stamp'));
  await Promise.all(wanted.map(async (f) => { const to = join(bundle, 'Resources', f); if (await time(to) < await time(join(res, f))) await cp(join(res, f), to, { preserveTimestamps: true }); }));
  await dress(p, join(bundle, 'Resources'));
  console.log(`${p.name}: ${((await stat(binary)).size / 1e6).toFixed(1)} MB of code`);
}));
