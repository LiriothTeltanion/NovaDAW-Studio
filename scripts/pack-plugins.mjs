// Zips the VST3 plugins with an installer and their credits:  node scripts/pack-plugins.mjs <version>
// Build them first with scripts/build-plugins.mjs. Leaves one zip per plugin and one with all of them in native/nova-vst/build/zip.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const BUILD = join(fileURLToPath(new URL('..', import.meta.url)), 'native', 'nova-vst', 'build');
const version = process.argv[2] ?? '1.0.0';
const crlf = (s) => s.replace(/\r?\n/g, '\r\n');

const INSTALL = `@echo off
chcp 65001 >nul
title Nova Instruments ${version}
fltmc >nul 2>&1
if errorlevel 1 (
  echo Windows va a pedir permiso para copiar los VST a su carpeta.
  set "NOVA_SELF=%~f0"
  powershell -NoProfile -Command "Start-Process -FilePath $env:NOVA_SELF -Verb RunAs"
  exit /b
)
set "DEST=%CommonProgramFiles%\\VST3"
if defined CommonProgramW6432 set "DEST=%CommonProgramW6432%\\VST3"
if defined NOVA_DEST set "DEST=%NOVA_DEST%"
set "BAD="
for /d %%P in ("%~dp0*.vst3") do (
  echo Copiando %%~nP...
  robocopy "%%P" "%DEST%\\%%~nxP" /E /R:1 /W:1 /NFL /NDL /NJH /NJS /NP >nul
  if errorlevel 8 set "BAD=1"
)
set "NOVA_DEST_DONE=%DEST%"
powershell -NoProfile -Command "Get-ChildItem -LiteralPath $env:NOVA_DEST_DONE -Directory -Filter 'Nova *.vst3' | Get-ChildItem -Recurse -File | Unblock-File"
echo.
if defined BAD (
  echo Algo no se pudo copiar. Cierra tu DAW y vuelve a abrir este archivo.
) else (
  echo Listo. Abre tu DAW y busca plugins nuevos: salen como "Nova".
)
if not defined NOVA_QUIET pause
if defined BAD exit /b 1
exit /b 0
`;

const README = (names) => `NOVA INSTRUMENTS ${version}
Kevin Cusnir (KC ✦ LT)

${names.map((n) => `- ${n[0]}: ${n[1]}`).join('\n')}

INSTALAR
1. Descomprime el zip entero en una carpeta.
2. Doble clic en «Instalar.cmd» y acepta el permiso de Windows.
   Si Windows avisa de «editor desconocido»: Más información > Ejecutar de todas formas. Los VST no llevan firma de pago.
3. Abre tu DAW y busca plugins.
   FL Studio: Options > Manage plugins > Find installed plugins.
   Cubase: Studio > Administrador de plug-ins VST > volver a buscar.
   Ableton Live, Studio One, Reaper, Bitwig: buscan al abrir o con «volver a escanear».

BATERISTA: el recuadro «Arrástrame a una pista» lleva el ritmo como MIDI. En FL Studio suéltalo sobre el botón del canal;
en los demás DAW, sobre la pista.

A MANO: copia las carpetas «Nova … .vst3» enteras en C:\\Program Files\\Common Files\\VST3

QUITAR: borra esas mismas carpetas.

QUÉ NECESITA: Windows 10 u 11 de 64 bits y un DAW que abra VST3.
No valen para Mac ni para Pro Tools (usa AAX).

------------------------------------------------------------

INSTALL (English)
1. Unzip everything into a folder.
2. Double-click "Instalar.cmd" and accept the Windows prompt. The plugins are not code-signed, so SmartScreen may warn: More info > Run anyway.
3. Rescan plugins in your DAW. Needs 64-bit Windows 10/11 and a VST3 host. No Mac, no AAX.
To remove them, delete the "Nova … .vst3" folders from C:\\Program Files\\Common Files\\VST3
`;

const PLUGINS = [
  ['Nova Bateria', 'Nova Batería: baterías grabadas con sala, 49 estilos y un baterista con 100 ritmos que se arrastran como MIDI. Tiene 9 salidas para mezclar cada pieza aparte.', 'drums'],
  ['Nova Sintes', 'Nova Sintes: teclados, bajos, colchones, leads y campanas para pop, metal, reguetón, synthwave y más, con todos los controles a la vista.', ''],
  ['Nova Sonoteca', 'Nova Sonoteca: instrumentos grabados de verdad: cuerdas, metales, maderas, pianos, guitarras, bajos e instrumentos del mundo.', 'library'],
  ['Nova Ampli', 'Nova Ampli: pedales, amplificadores de válvulas y altavoces, con una segunda guitarra. Es un efecto: va en la pista de audio.', ''],
  ['Nova Espacio', 'Nova Espacio: ecos, salas enormes, octavas que suben y palanca de shoegaze. Es un efecto: va en la pista de audio.', ''],
];
const CREDITS = `CRÉDITOS Y LICENCIAS / CREDITS AND LICENCES

Sonidos grabados / Recorded sounds
- MuldjordKit, de Lars Muldjord y DrumGizmo. CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Recortado y nivelado. Es la batería «Forja».
- CrocellKit, de Crocell y DrumGizmo. CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Recortado y nivelado. Es la batería «Cripta».
- VSCO 2 Community Edition y VCSL, de Versilian Studios. CC0.
- Bibliotecas CC0 de Karoryfer Samples. CC0.
Puedes usar lo que grabes con estos instrumentos en cualquier canción, también comercial.
Songs made with these instruments can be released commercially.

Programa / Code
Hecho con el VST 3 SDK de Steinberg, con licencia MIT:

`;

await rm(join(BUILD, 'zip'), { recursive: true, force: true });
await rm(join(BUILD, 'stage'), { recursive: true, force: true });
await mkdir(join(BUILD, 'zip'), { recursive: true });
const { NOVA_VST3: SDK } = process.env;
const licence = CREDITS + (SDK ? await readFile(join(SDK, 'LICENSE.txt'), 'utf8') : 'https://github.com/steinbergmedia/vst3sdk/blob/master/LICENSE.txt') + '\nVST es una marca registrada de Steinberg Media Technologies GmbH.\n';
const sums = [];
const pack = async (name, list) => {
  const stage = join(BUILD, 'stage', name);
  await mkdir(stage, { recursive: true });
  await Promise.all(list.map(([file]) => cp(join(BUILD, 'vst3', `${file}.vst3`), join(stage, `${file}.vst3`), { recursive: true })));
  await writeFile(join(stage, 'Instalar.cmd'), crlf(INSTALL));
  await writeFile(join(stage, 'LEEME.txt'), `\uFEFF${crlf(README(list.map((p) => p[1].split(/: (.*)/s))))}`);
  await writeFile(join(stage, 'LICENCIAS.txt'), `\uFEFF${crlf(licence)}`);
  const zip = join(BUILD, 'zip', `${name}-${version}-win64.zip`);
  await run('C:/Windows/System32/tar.exe', ['-a', '-c', '-f', zip, '-C', stage, '.'], { maxBuffer: 1e8 });
  sums.push(`${createHash('sha256').update(await readFile(zip)).digest('hex')}  ${name}-${version}-win64.zip`);
  console.log(`${name}: ${((await stat(zip)).size / 1e6).toFixed(1)} MB`);
};
await Promise.all([...PLUGINS.map((p) => pack(p[0].replace(' ', '-'), [p])), pack('Nova-Instruments', PLUGINS)]);
await writeFile(join(BUILD, 'zip', 'SHA256SUMS.txt'), `${sums.sort().join('\n')}\n`);
await rm(join(BUILD, 'stage'), { recursive: true, force: true });
