// Builds the single-file edition: one HTML page with code, styles and pictures inside. It opens with a double click,
// needs no server and works offline. Usage: node scripts/pack.mjs <out.html> --esbuild <folder with node_modules/esbuild>
import { createRequire } from 'node:module';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const out = process.argv[2];
const at = process.argv.indexOf('--esbuild');
if (!out || at < 0) {
  console.error('Usage: node scripts/pack.mjs <out.html> --esbuild <project folder that has esbuild>');
  process.exit(1);
}
const esbuild = createRequire(join(resolve(process.argv[at + 1]), 'package.json'))('esbuild');

/** Worklets and workers load by address: bundle each one apart and hand it over as a data: address (blob: is refused on file://). */
const modules = {};
const TABLE_URL = /new URL\((['"])(\.[^'"]+\.txt)\1,\s*import\.meta\.url\)/g;
const MODULE_URL = /new URL\((['"])(\.[^'"]+\.js)\1,\s*import\.meta\.url\)/g;
async function bundle(entry) {
  const r = await esbuild.build({ entryPoints: [entry], bundle: true, format: 'iife', target: 'chrome120', minify: true, write: false, charset: 'utf8', legalComments: 'none', plugins: [{
    name: 'modules-as-text',
    setup(build) {
      build.onLoad({ filter: /\.js$/ }, async ({ path }) => {
        let source = await readFile(path, 'utf8');
        // Word tables travel as text and are read from their own address.
        for (const [all, , file] of source.matchAll(TABLE_URL)) {
          const full = resolve(dirname(path), file);
          const name = relative(ROOT, full).replaceAll('\\', '/');
          modules[name] ??= await readFile(full, 'utf8');
          source = source.replace(all, `new URL(globalThis.NOVA_MODULE(${JSON.stringify(name)}))`);
        }
        for (const [, , file] of source.matchAll(MODULE_URL)) {
          const full = resolve(dirname(path), file);
          const name = relative(ROOT, full).replaceAll('\\', '/');
          if (!(name in modules)) {
            modules[name] = '';
            modules[name] = await bundle(full);
          }
        }
        return { contents: source.replace(MODULE_URL, (_, q, file) => `globalThis.NOVA_MODULE(${JSON.stringify(relative(ROOT, resolve(dirname(path), file)).replaceAll('\\', '/'))})`), loader: 'js' };
      });
    },
  }] });
  return r.outputFiles[0].text;
}

const art = {};
async function collect(dir) {
  for (const e of await readdir(join(ROOT, dir), { withFileTypes: true })) {
    const path = `${dir}/${e.name}`;
    if (e.isDirectory()) await collect(path);
    else if (/\.(webp|woff2)$/.test(e.name)) art[path] = (await readFile(join(ROOT, path))).toString('base64');
  }
}
await collect('art');

let html = await readFile(join(ROOT, 'index.html'), 'utf8');
const css = [];
for (const [tag, href] of html.matchAll(/\s*<link rel="stylesheet" href="([^"]+)" \/>/g)) {
  // Pictures named inside a style sheet travel inside it.
  css.push((await readFile(join(ROOT, href), 'utf8')).replace(/url\((['"]?)\.\.\/(art\/[^'")]+)\1\)/g, (all, _, path) => { if (!art[path]) throw new Error(`Missing ${path}`); return `url("data:image/webp;base64,${art[path]}")`; }));
  html = html.replace(tag, '');
}
const js = await bundle(join(ROOT, 'js/main.js'));
const safe = (text) => text.replace(/<\/(script|style)/gi, '<\\/$1').replaceAll('<!--', '<\\!--');
const boot = `NOVA_ASSETS=${JSON.stringify(art)};NOVA_SOURCES=${JSON.stringify(modules)};NOVA_MODULE=(n)=>"data:text/javascript;charset=utf-8,"+encodeURIComponent(NOVA_SOURCES[n]);`;
html = html.replace(/\s*<link rel="(manifest|apple-touch-icon)"[^>]*>/g, '')
  .replace('</head>', () => `<style>${safe(css.join('\n'))}</style>\n</head>`)
  .replace(/<script type="module" src="[^"]+"><\/script>/, () => `<script>${safe(boot)}</script>\n<script>${safe(js)}</script>`);
if (/import\.meta|src="js\//.test(html.replace(safe(boot), ''))) throw new Error('Something still points outside the file.');
await writeFile(out, html, 'utf8');
console.log(`${out}: ${((await stat(out)).size / 1024 / 1024).toFixed(1)} MB, ${Object.keys(art).length} pictures and typefaces, modules: ${Object.keys(modules).join(', ') || 'none'}`);
