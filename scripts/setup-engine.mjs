// Sets up the song engine on this computer, or says what is missing. Nothing is downloaded without a clear yes.
//   node scripts/setup-engine.mjs                      what there is and what is missing
//   node scripts/setup-engine.mjs --install letra      letra | musica | pistas | oido, one or several, or «todo»
//   node scripts/setup-engine.mjs --check              read every downloaded file again and compare its fingerprint
//   node scripts/setup-engine.mjs --remove             delete the kit folder and put the settings back
//   --folder <path>  where it goes (data/motor-kit)    --yes  answer yes beforehand
// Everything lives in one folder. It never touches PATH, the registry, drivers or programs that were already here.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { readCard } from './engine-device.mjs';
import { textModels } from './text-model.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MARK = 'kit.json';
const HF = 'https://huggingface.co/ACE-Step/Ace-Step1.5/resolve/19671f406d603126926c1b7e2adc169acbcade22/';
const CODE = 'ca1e85fe9430179831e6bc6be790c332190a3866';
const CODE_PRINT = '19d03abad46c22c0121c3369894c5367334f65c623741cb63fe6e71f0f770a60'; // printOf() of that commit

/** name | bytes | SHA-256, or git:<blob id> for the small text files */
const MUSIC = `acestep-v15-turbo/config.json|1968|git:6a0b5c09a654614302947fd1d7041f7ed0764d8c
acestep-v15-turbo/configuration_acestep_v15.py|13130|git:965a1b73afb1c89d0959c7d80691e487fdfde505
acestep-v15-turbo/model.safetensors|4787825604|3f6e0797fad420a39bd33979eb6e840e30989e34a3794e843d23b60ec6e422d7
acestep-v15-turbo/modeling_acestep_v15_turbo.py|96036|git:fa1162a5a01cc45c7959f3c531e2a8272ca05104
acestep-v15-turbo/silence_latent.pt|3841215|a778e9dd942f5e8b2c09c55370782d318834432b03dabbcdf70e6ed49ad6358b
config.json|1968|git:6a0b5c09a654614302947fd1d7041f7ed0764d8c
vae/config.json|425|git:f49eb7b261dde15ed29c0fa1e790251dcecbd280
vae/diffusion_pytorch_model.safetensors|337431388|da17edb604c40deaf09e9b24974e590d1ca83a374070e5d0884cfa4bed9a99b0
Qwen3-Embedding-0.6B/added_tokens.json|707|git:b54f9135e44c1e81047e8d05cb027af8bc039eed
Qwen3-Embedding-0.6B/chat_template.jinja|4116|git:699ff8df401fe4788525e9c1f9b86a99eadd6230
Qwen3-Embedding-0.6B/config.json|1359|git:21bd712c76114dc22587c6eeb84ab64186c9d245
Qwen3-Embedding-0.6B/merges.txt|1671853|git:31349551d90c7606f325fe0f11bbb8bd5fa0d7c7
Qwen3-Embedding-0.6B/model.safetensors|1191586416|0437e45c94563b09e13cb7a64478fc406947a93cb34a7e05870fc8dcd48e23fd
Qwen3-Embedding-0.6B/special_tokens_map.json|613|git:ac23c0aaa2434523c494330aeb79c58395378103
Qwen3-Embedding-0.6B/tokenizer.json|11423705|def76fb086971c7867b829c23a26261e38d9d74e02139253b38aeb9df8b4b50a
Qwen3-Embedding-0.6B/tokenizer_config.json|5404|git:ddaf69808214a44fdd26d3785b66c1367c78277a
Qwen3-Embedding-0.6B/vocab.json|2776833|git:4783fe10ac3adce15ac8f358ef5462739852c569
acestep-5Hz-lm-1.7B/added_tokens.json|2217787|git:584075018edeacd6dcc031b3e2cbbf90836eba41
acestep-5Hz-lm-1.7B/chat_template.jinja|4168|git:01be9b307daa2d425f7c168c9fb145a286e0afb4
acestep-5Hz-lm-1.7B/config.json|1385|git:1325891e0f2cb06ea22906f9c89047d09d0dac1f
acestep-5Hz-lm-1.7B/merges.txt|1671853|git:31349551d90c7606f325fe0f11bbb8bd5fa0d7c7
acestep-5Hz-lm-1.7B/model.safetensors|3708521528|f161689da73e5ecefa28ff780d51c2d92a00f056d021d7933c779ed5c6cd7db8
acestep-5Hz-lm-1.7B/special_tokens_map.json|1824199|git:aa26266349a0f38be608e07138c9047356309551
acestep-5Hz-lm-1.7B/tokenizer.json|24321939|35af56c3f5cb3ea2cc578aa28a8937770981d504f183ac5c8c38baf4bbd4af4d
acestep-5Hz-lm-1.7B/tokenizer_config.json|14072925|6cd70cdd89425971794f5235562edcc608b0629a6c4686ae51a8b8c8b8ba5e95
acestep-5Hz-lm-1.7B/vocab.json|2776833|git:4783fe10ac3adce15ac8f358ef5462739852c569`.split('\n').map((l) => { const [name, bytes, hash] = l.split('|'); return { name, bytes: Number(bytes), hash, url: HF + name, to: `ace-step/checkpoints/${name}` }; });
/** The model that listens: faster-whisper large-v3, as its makers publish it. */
const HEAR = [['config.json', 2394, 'git:75336feae814999bae6ccccdecf177639ffc6f9d'], ['model.bin', 3087284237, '69f74147e3334731bc3a76048724833325d2ec74642fb52620eda87352e3d4f1'],
  ['preprocessor_config.json', 340, 'git:931c77a740890c46365c7ae0c9d350ba3cca908f'], ['tokenizer.json', 2480617, 'git:3a5e2ba63acdcac9a19ba56cf9bd27f185bfff61'], ['vocabulary.json', 1068114, 'git:0adcd01e7c237205d593b707e66dd5d7bc785d2d'],
].map(([name, bytes, hash]) => ({ name: `oído/${name}`, bytes, hash, url: `https://huggingface.co/Systran/faster-whisper-large-v3/resolve/edaa852ec7e145841d8ffdb056a99866b5f0a478/${name}`, to: `modelo-oido/${name}` }));
/** The set that was tried together: a newer «av» no longer opens files the way faster-whisper asks. */
const HEAR_PARTS = ['faster-whisper==1.2.1', 'ctranslate2==4.8.5', 'av==15.1.0', 'onnxruntime==1.31.1', 'tokenizers==0.23.3', 'huggingface-hub==2.4.0', 'numpy==2.5.4'];
const UV = { name: 'uv 0.14.0', bytes: 15809813, hash: '4599e5fcab7f4eb1c1524c2ead0a95f825971b5d32015cdc22477193b4b7e27f', url: 'https://github.com/astral-sh/uv/releases/download/0.14.0/uv-x86_64-pc-windows-msvc.zip', to: 'downloads/uv.zip' };
const OLLAMA = { name: 'Ollama 0.40.26', bytes: 1812044673, hash: '29af00634c3e9122d0c48bc4973b96b5a1fd62ce359b0a25043c36c522bfc891', url: 'https://github.com/ollama/ollama/releases/download/v0.40.26/ollama-windows-amd64.zip', to: 'downloads/ollama.zip' };

/** What each part brings, in the words a person needs to decide. Sizes in bytes; `about` marks an estimate. */
export const PARTS = {
  letra: {
    name: 'Letra', what: 'Escribe y corrige letras en español, inglés y hebreo.',
    items: [['Ollama 0.40.26', 'MIT', OLLAMA.bytes], ['gemma4 e4b (modelo de texto)', 'Apache 2.0', 6.15e9]],
  },
  musica: {
    name: 'Música', what: 'Compone y canta canciones enteras. Necesita una gráfica NVIDIA con 8 GB libres.', card: 8000,
    items: [['ACE-Step 1.5 turbo y sus modelos', 'MIT', MUSIC.reduce((s, f) => s + f.bytes, 0)], ['Python 3.12, PyTorch y sus piezas', 'PSF, BSD y otras libres', 7e9, 'about'], ['uv 0.14.0 (lo instala)', 'Apache 2.0 o MIT', UV.bytes]],
  },
  pistas: {
    name: 'Pistas', what: 'Separa una canción en batería, bajo, voz y resto. Con gráfica tarda segundos; sin ella, minutos.',
    items: [['Demucs 4.1.0 y su modelo', 'MIT', 0.1e9, 'about'], ['Python 3.12 y PyTorch', 'PSF y BSD', 5.5e9, 'about'], ['uv 0.14.0 (lo instala)', 'Apache 2.0 o MIT', UV.bytes]],
  },
  oido: {
    name: 'Oído', what: 'Escucha cada toma cantada y dice cuánta letra se entiende y qué verso conviene repetir.',
    items: [['faster-whisper large-v3 (modelo)', 'MIT', HEAR.reduce((s, f) => s + f.bytes, 0)], ['Python 3.12 y faster-whisper 1.2.1', 'PSF y MIT', 0.2e9, 'about'], ['Bibliotecas CUDA (solo con gráfica)', 'NVIDIA, de uso gratuito', 1.3e9, 'about'], ['uv 0.14.0 (lo instala)', 'Apache 2.0 o MIT', UV.bytes]],
  },
};
const size = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
const total = (part) => PARTS[part].items.reduce((s, [, , b]) => s + b, 0);
const exists = async (p) => Boolean(p && await stat(p).catch(() => null));
const readJson = (p) => readFile(p, 'utf8').then(JSON.parse, () => null);

/** Fingerprint of a file: SHA-256, or the one Git gives when the expected value starts with «git:». */
export async function fingerprint(file, expected = '') {
  const git = expected.startsWith('git:');
  const h = createHash(git ? 'sha1' : 'sha256');
  if (git) h.update(`blob ${(await stat(file)).size}\0`);
  for await (const chunk of createReadStream(file)) h.update(chunk);
  return (git ? 'git:' : '') + h.digest('hex');
}

/** Download one file, continuing where a cut left it. It only gets its final name when the fingerprint matches. */
export async function download(item, folder, { say = () => {}, tries = 4 } = {}) {
  const file = join(folder, item.to);
  if (await exists(file) && (await stat(file)).size === item.bytes && await fingerprint(file, item.hash) === item.hash) return file;
  await mkdir(dirname(file), { recursive: true });
  const part = `${file}.parte`;
  for (let n = 1; ; n++) {
    try {
      let have = (await stat(part).catch(() => null))?.size ?? 0;
      if (have > item.bytes) { await rm(part); have = 0; }
      if (have < item.bytes) {
        const res = await fetch(item.url, { headers: have ? { Range: `bytes=${have}-` } : {}, redirect: 'follow' });
        if (!res.ok) throw new Error(`el servidor respondió ${res.status}`);
        if (have && res.status !== 206) have = 0; // it sends everything again
        const out = createWriteStream(part, { flags: have ? 'a' : 'w' });
        let shown = 0;
        try {
          for await (const chunk of res.body) {
            have += chunk.length;
            if (have > item.bytes) throw new Error('llegó más de lo anunciado');
            if (!out.write(chunk)) await new Promise((ok) => { out.once('drain', ok); });
            if (Date.now() - shown > 900) { shown = Date.now(); say(have, item.bytes); }
          }
        } finally { await new Promise((ok) => { out.end(ok); }); }
      }
      if (have !== item.bytes) throw new Error('la descarga se cortó');
      if (await fingerprint(part, item.hash) !== item.hash) { await rm(part); throw new Error('el archivo no coincide con el original'); }
      await rename(part, file);
      return file;
    } catch (e) {
      if (n >= tries) throw new Error(`No se pudo descargar ${item.name}: ${e.message}. Lo ya descargado se conserva: vuelve a ejecutar la misma orden.`, { cause: e });
      await new Promise((r) => { setTimeout(r, 1500 * n); });
    }
  }
}

/** One fingerprint for a whole folder: every path with what Git calls its content. */
export async function printOf(folder) {
  const rows = [];
  for (const e of await readdir(folder, { withFileTypes: true, recursive: true })) {
    if (!e.isFile()) continue;
    const file = join(e.parentPath, e.name);
    rows.push(`${relative(folder, file).split(sep).join('/')} ${(await fingerprint(file, 'git:')).slice(4)}`);
  }
  return createHash('sha256').update(rows.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))).join('\n')).digest('hex');
}

const run = (exe, args, { cwd, env = {}, quiet = false } = {}) => new Promise((ok, fail) => {
  const p = spawn(exe, args, { cwd, env: { ...process.env, ...env }, windowsHide: true, stdio: quiet ? 'ignore' : ['ignore', 'inherit', 'inherit'] });
  p.once('error', fail);
  p.once('exit', (code) => (code === 0 ? ok() : fail(new Error(`${exe.split(/[\\/]/).at(-1)} terminó con el código ${code}`))));
});
const unzip = (zip, to) => mkdir(to, { recursive: true }).then(() => run(join(process.env.SystemRoot ?? 'C:/Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', to]));

/** Settings with a dated copy of what was there before. */
export async function saveConfig(root, change) {
  const file = join(root, 'nova-engines.json');
  const old = await readFile(file, 'utf8').catch(() => null);
  let now = {};
  if (old) try { now = JSON.parse(old); } catch { throw new Error('nova-engines.json no se puede leer. Corrígelo o apártalo antes de seguir.'); }
  if (old) await copyFile(file, join(root, 'data', `nova-engines.${new Date().toISOString().replace(/[:.]/g, '-')}.json`)).catch(() => {});
  for (const [k, v] of Object.entries(change(now))) now[k] = v === null ? undefined : { ...now[k], ...v };
  await writeFile(file, `${JSON.stringify(now, null, 2)}\n`);
}

/** What this computer has already. */
export async function look(root = ROOT) {
  const c = await readJson(join(root, 'nova-engines.json')) ?? {};
  const at = (p) => (p ? (isAbsolute(p) ? p : resolve(root, p)) : null);
  const models = await textModels();
  const gpu = await readCard();
  return {
    gpu, models: models ?? [], ollama: models !== null || await exists(at(c.text?.ollama)),
    letra: Boolean(models?.length) || await exists(at(c.text?.ollama)),
    musica: await exists(at(c.music?.python)) && await exists(join(at(c.music?.project) ?? '', 'checkpoints', c.music?.model ?? 'acestep-v15-turbo')),
    pistas: await exists(at(c.stems?.demucs)) || await exists(at(c.stems?.python)),
    oido: await exists(at(c.hear?.python)) && await exists(at(c.hear?.model)),
  };
}

function report(have) {
  const lines = [`Gráfica: ${have.gpu ? `${have.gpu.name}, ${(have.gpu.free / 1024).toFixed(1).replace('.', ',')} GB libres de ${Math.round(have.gpu.total / 1024)}` : 'ninguna NVIDIA. La app escribe letras con el procesador y compone con sus propias notas.'}`, ''];
  for (const [id, p] of Object.entries(PARTS)) {
    lines.push(`${have[id] ? 'LISTO ' : 'FALTA '} ${p.name}: ${p.what}`);
    if (have[id]) { if (id === 'letra' && have.models.length) lines.push(`       Modelos: ${have.models.map((m) => m.name).join(', ')}`); continue; }
    for (const [name, licence, bytes, about] of p.items) lines.push(`       ${name} · licencia ${licence} · ${about ? 'unos ' : ''}${size(bytes)}`);
    lines.push(p.card && !have.gpu ? '       En este PC no serviría: hace falta la gráfica.' : `       Para ponerlo: node scripts/setup-engine.mjs --install ${id}   (${size(total(id))} en total)`);
  }
  return lines.join('\n');
}

const INSTALL = {
  async letra({ kit, get, say }) {
    if (await textModels() === null) {
      await unzip(await get(OLLAMA), join(kit, 'ollama'));
      const exe = join(kit, 'ollama', 'ollama.exe');
      const env = { OLLAMA_HOST: '127.0.0.1:11435', OLLAMA_MODELS: join(kit, 'modelos-texto') };
      const server = spawn(exe, ['serve'], { env: { ...process.env, ...env }, windowsHide: true, stdio: 'ignore' });
      try {
        for (let i = 0; i < 40 && !await fetch('http://127.0.0.1:11435/api/version').catch(() => null); i++) await new Promise((r) => { setTimeout(r, 500); });
        say('Descargando el modelo de texto');
        await run(exe, ['pull', 'gemma4:e4b-it-qat'], { env }); // Ollama checks each piece by its SHA-256
      } finally { server.kill(); }
      return { text: { ollama: exe, models: env.OLLAMA_MODELS } };
    }
    throw new Error('Ya tienes Ollama abierto, pero sin modelos. Escribe «ollama pull gemma4:e4b-it-qat» y vuelve.');
  },
  async musica({ kit, get, uv, say }) {
    const home = join(kit, 'ace-step');
    if (!await exists(join(home, 'pyproject.toml'))) {
      // GitHub builds this zip on demand, so its own fingerprint changes. The one of its contents does not.
      const zip = join(kit, 'downloads', 'ace-step.zip');
      await mkdir(dirname(zip), { recursive: true });
      const res = await fetch(`https://codeload.github.com/ace-step/ACE-Step-1.5/zip/${CODE}`);
      if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
      await writeFile(zip, Buffer.from(await res.arrayBuffer()));
      const loose = join(kit, 'downloads', 'code');
      await rm(loose, { recursive: true, force: true });
      await unzip(zip, loose);
      const inner = join(loose, `ACE-Step-1.5-${CODE}`);
      if (await printOf(inner) !== CODE_PRINT) throw new Error('El código descargado no coincide con el publicado.');
      await rename(inner, home);
    }
    for (const f of MUSIC) await get(f);
    say('Instalando Python y PyTorch (es lo más largo)');
    const site = join(kit, 'musica-python');
    const python = await uv.python();
    await uv.run(['export', '--frozen', '--no-dev', '--no-emit-project', '--project', home, '-o', join(kit, 'downloads', 'musica.txt')]);
    await uv.run(['pip', 'install', '--python', python, '--target', site, '--require-hashes', '--index', 'https://download.pytorch.org/whl/cu128', '--index-strategy', 'unsafe-best-match', '-r', join(kit, 'downloads', 'musica.txt')]);
    return { music: { python, packages: site, project: home } };
  },
  async pistas({ kit, uv, say, have }) {
    say('Instalando Python, PyTorch y Demucs (es lo más largo)');
    const site = join(kit, 'pistas-python');
    const python = await uv.python();
    const from = have.gpu ? 'https://download.pytorch.org/whl/cu128' : 'https://download.pytorch.org/whl/cpu';
    await uv.run(['pip', 'install', '--python', python, '--target', site, '--index', from, '--index-strategy', 'first-index', 'torch==2.8.0', 'torchaudio==2.8.0', 'demucs==4.1.0', 'soundfile']);
    const cache = join(kit, 'modelos-pistas');
    say('Descargando el modelo que separa');
    await run(python, ['-c', 'from demucs.pretrained import get_model; get_model("htdemucs")'], { env: { PYTHONPATH: site, TORCH_HOME: cache } });
    return { stems: { python, packages: site, cache, device: have.gpu ? 'cuda' : 'cpu' } };
  },
  async oido({ kit, get, uv, say, have }) {
    for (const f of HEAR) await get(f);
    say('Instalando Python y faster-whisper');
    const site = join(kit, 'oido-python');
    const python = await uv.python();
    await uv.run(['pip', 'install', '--python', python, '--target', site, ...HEAR_PARTS, ...(have.gpu ? ['nvidia-cublas-cu12==12.9.2.10', 'nvidia-cudnn-cu12==9.27.0.42'] : [])]);
    return { hear: { python, packages: site, model: join(kit, 'modelo-oido'), device: have.gpu ? 'cuda' : 'cpu' } };
  },
};

async function main(args) {
  const flag = (n) => { const i = args.indexOf(n); return i < 0 ? null : args[i + 1] ?? null; };
  const kit = resolve(flag('--folder') ?? join(ROOT, 'data', 'motor-kit'));
  const mark = join(kit, MARK);
  const ask = async (q) => {
    if (args.includes('--yes')) return true;
    if (!process.stdin.isTTY) throw new Error('Hace falta tu respuesta. Ejecútalo en una terminal, o añade --yes si ya lo tienes claro.');
    const io = createInterface({ input: process.stdin, output: process.stdout });
    const a = await io.question(`${q} Escribe «sí» para seguir: `);
    io.close();
    return /^(s|si|sí|y|yes)$/i.test(a.trim());
  };

  if (args.includes('--remove')) {
    const was = await readJson(mark);
    if (!was) throw new Error(`En ${kit} no hay nada instalado por este programa.`);
    if (!await ask(`Se borrará ${kit} con todo lo descargado. No se puede deshacer; tus canciones no se tocan.`)) return console.log('No se ha borrado nada.');
    const inside = (v) => typeof v === 'string' && (resolve(ROOT, v) + sep).startsWith(kit + sep);
    const file = join(ROOT, 'nova-engines.json');
    const now = await readJson(file);
    if (now) {
      await saveConfig(ROOT, () => ({}));
      for (const k of ['text', 'music', 'stems', 'hear']) if (now[k] && Object.values(now[k]).some(inside)) { if (was.before?.[k]) now[k] = was.before[k]; else delete now[k]; }
      await writeFile(file, `${JSON.stringify(now, null, 2)}\n`);
    }
    await rm(kit, { recursive: true, force: true });
    return console.log('Hecho. Se ha quitado todo y los ajustes vuelven a como estaban.');
  }

  if (args.includes('--check')) {
    const was = await readJson(mark);
    if (!was) throw new Error(`En ${kit} no hay nada instalado por este programa.`);
    let bad = 0;
    for (const f of was.files) {
      const good = await fingerprint(join(kit, f.to), f.hash).catch(() => null) === f.hash;
      if (!good) bad++;
      console.log(`${good ? 'bien ' : 'MAL  '} ${f.name}`);
    }
    if (bad) throw new Error(`${bad} archivos no coinciden. Vuelve a instalar esa parte: solo descargará lo que falla.`);
    return console.log(`Todo coincide con el original (${was.files.length} archivos).`);
  }

  const have = await look();
  console.log(report(have));
  const at = args.indexOf('--install');
  if (at < 0) return;
  const asked = args.slice(at + 1).filter((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--folder');
  const wanted = (asked.includes('todo') ? Object.keys(PARTS) : asked).filter((p) => { if (!PARTS[p]) throw new Error(`No conozco «${p}». Puedes poner: ${Object.keys(PARTS).join(', ')} o todo.`); return !have[p] && !(PARTS[p].card && !have.gpu); });
  if (!wanted.length) return console.log('\nNo hay nada que instalar.');
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Error('La instalación automática es solo para Windows de 64 bits. En otro sistema instala Ollama, ACE-Step 1.5 y Demucs a mano y pon sus rutas en nova-engines.json.');
  const need = wanted.reduce((s, p) => s + total(p), 0) * 1.6; // zips and unpacked files live together for a while
  await mkdir(kit, { recursive: true });
  const disk = await statfs(kit);
  if (disk.bavail * disk.bsize < need + 5e9) throw new Error(`Hacen falta unos ${size(need + 5e9)} libres en ese disco. Elige otro con --folder.`);
  console.log('');
  if (!await ask(`Se descargarán unos ${size(wanted.reduce((s, p) => s + total(p), 0))} en ${kit}, con las licencias de arriba.`)) return console.log('No se ha descargado nada.');

  const was = await readJson(mark) ?? { made: new Date().toISOString(), files: [], before: await readJson(join(ROOT, 'nova-engines.json')) ?? {} };
  const note = () => writeFile(mark, JSON.stringify(was, null, 1));
  await note();
  const get = async (item) => {
    const file = await download(item, kit, { say: (a, b) => process.stdout.write(`\r${item.name}: ${Math.floor((a / b) * 100)} % de ${size(b)}   `) });
    if (!was.files.some((f) => f.to === item.to)) { was.files.push({ name: item.name, to: item.to, hash: item.hash }); await note(); }
    console.log(`\r${item.name}: descargado y comprobado          `);
    return file;
  };
  const env = { UV_PYTHON_INSTALL_DIR: join(kit, 'python'), UV_CACHE_DIR: join(kit, 'downloads', 'uv'), UV_PYTHON_PREFERENCE: 'only-managed', UV_NO_CONFIG: '1', UV_LINK_MODE: 'copy' };
  const exe = join(kit, 'uv', 'uv.exe');
  const uv = {
    async run(a) { if (!await exists(exe)) await unzip(await get(UV), join(kit, 'uv')); return run(exe, a, { env }); },
    async python() {
      await this.run(['python', 'install', '3.12', '--no-bin', '--no-registry']);
      const made = (await readdir(env.UV_PYTHON_INSTALL_DIR)).find((n) => /^cpython-3\.12\.\d+-windows/.test(n));
      return join(env.UV_PYTHON_INSTALL_DIR, made, 'python.exe');
    },
  };
  for (const p of wanted) {
    console.log(`\n${PARTS[p].name}`);
    const made = await INSTALL[p]({ kit, get, uv, have, say: (t) => console.log(t) });
    await saveConfig(ROOT, () => made);
    console.log(`${PARTS[p].name}: listo.`);
  }
  await rm(join(kit, 'downloads', 'uv'), { recursive: true, force: true });
  console.log('\nListo. Cierra Nova DAW y vuelve a abrirlo. Para quitarlo todo: node scripts/setup-engine.mjs --remove');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(`\n${e.message}`); process.exit(1); });
