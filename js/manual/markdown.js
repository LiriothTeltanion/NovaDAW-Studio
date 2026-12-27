// The whole manual as Markdown, from the same data as the window. scripts/build-manual.mjs writes it to docs/.
import { CHAPTERS, PARTS_OF_MANUAL } from './chapters.js';
import { diagramInfo } from './diagrams.js';
import { PAGES, RECIPE_GROUPS, TERM_GROUPS, TERMS, titleOf } from './index.js';
import { MARKS } from './marks.js';
import { PICTURES } from './pictures.js';
import { MANUAL_PLACES } from './places.js';
import { RECIPES } from './recipes.js';
import { parse } from './text.js';

const safe = (s) => s.replace(/([*_#<>|])/g, '\\$1');
const line = (text) => parse(text).map((x) => {
  if (x.t === 'b') return `**${safe(x.v)}**`;
  if (x.t === 'k') return `\`${x.v}\``;
  if (x.t === 'a') return `[${safe(x.v ?? titleOf(x.id))}](#${x.id})`;
  return safe(x.v);
}).join('');
const anchor = (id) => `<a id="${id}"></a>`;
const steps = (list) => list.map((s, i) => `${i + 1}. ${line(s)}`).join('\n');
const quote = (title, text) => text && `> **${title}.** ${line(text)}`;
const place = (id) => id && `*En la app: botón «Llévame allí: ${MANUAL_PLACES[id].name}».*`;
const table = ({ head, rows }) => [head, head.map(() => '---'), ...rows.map((r) => r.map(line))].map((r) => `| ${r.join(' | ')} |`).join('\n');
const picture = (id) => {
  if (!PICTURES[id] || !MARKS[id]) return null;
  const [alt, names] = PICTURES[id];
  return `![${alt}](../art/manual/${id}.webp)${names.length ? `\n\n*En la imagen: ${names.join(' · ')}.*` : ''}`;
};
const soon = (x) => x.check && '> **Nota.** Esta parte llega en una versión posterior a la de este documento o acaba de llegar.';
const join = (list) => list.filter(Boolean).join('\n\n');

export function manualMarkdown() {
  const out = [
    '<!-- Written by scripts/build-manual.mjs from js/manual/. Edit the data, not this file. -->',
    '# Manual y glosario de Nova DAW',
    'Para quien toca, canta o tararea y nunca ha usado un estudio en el ordenador. Es el mismo manual que se abre en la app con `F2` o en el menú Ayuda; allí tiene buscador y botones que te llevan a cada sitio.',
    '## Índice',
    [...PARTS_OF_MANUAL.map((p) => `- **${p.title}.** ${CHAPTERS.filter((c) => c.part === p.id).map((c) => `[${c.title}](#${c.id})`).join(' · ')}`), `- [Recetas](#recetas) (${RECIPES.length})`, `- [Glosario](#glosario) (${TERMS.length} palabras)`].join('\n'),
  ];
  for (const p of PARTS_OF_MANUAL) {
    out.push(`# ${p.title}`, p.desc);
    for (const c of CHAPTERS.filter((x) => x.part === p.id)) {
      out.push(anchor(c.id), `## ${PAGES.get(c.id).number}. ${c.title}`, line(c.what), soon(c), `**Cuándo usarlo.** ${line(c.when)}`);
      for (const s of c.sections) out.push(join([`### ${s.t}`, !c.check && soon(s), s.p && line(s.p), picture(s.pic), s.steps && steps(s.steps), s.table && table(s.table), s.list && s.list.map((x) => `- ${line(x)}`).join('\n'), quote('Un truco', s.tip), quote('Error típico', s.oops), place(s.go)]));
    }
  }
  out.push(anchor('recetas'), '# Recetas', 'Pasos cortos con algo que se oye al final.');
  for (const g of RECIPE_GROUPS) {
    out.push(`## ${g}`);
    for (const r of RECIPES.filter((x) => x.group === g)) {
      const width = Math.max(0, ...(r.grid ?? []).map(([n]) => n.length));
      out.push(anchor(r.id), `### ${r.title}`, `${line(r.result)} *${r.minutes} minutos.* **Necesitas:** ${line(r.needs)}`,
        r.grid && `\`\`\`text\n${r.grid.map(([n, bar]) => `${n.padEnd(width)}  ${bar.match(/.{4}/g).join(' ')}`).join('\n')}\n\`\`\`\n\nCada letra es un paso: \`x\` golpe, \`o\` golpe suave.`,
        steps(r.steps), quote('Escucha', r.listen), quote('Y ahora prueba', r.vary), place(r.go));
    }
  }
  out.push(anchor('glosario'), '# Glosario');
  for (const [id, name] of TERM_GROUPS) {
    out.push(`## ${name}`);
    for (const t of TERMS.filter((x) => x.group === id)) {
      out.push(join([anchor(t.id), `**${t.name}.** ${line(t.text)}${t.here ? ` *Aquí:* ${line(t.here)}` : ''}${t.links.length ? ` Va con ${t.links.map((x) => `[${titleOf(x)}](#${x})`).join(', ')}.` : ''}`,
        t.drawing && `<img src="manual/${t.drawing}.svg" width="480" alt="${diagramInfo(t.drawing).desc.replaceAll('"', '&quot;')}">`]));
    }
  }
  return `${out.filter(Boolean).join('\n\n')}\n`;
}
