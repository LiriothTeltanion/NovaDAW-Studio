// A card of the atlas: picture, what it is, something to hear, a way into the song and how far it was checked.
import { exampleOf, useInstrument, useRhythm, useScale } from '../atlas/examples.js';
import { careOf, INSTRUMENT_FAMILIES, instrumentById, INSTRUMENTS, plain } from '../atlas/instruments.js';
import { loansOf, TIES } from '../atlas/kinship.js';
import { FORMS, METHOD_FAMILIES, METHODS } from '../atlas/methods.js';
import { PLACES, REGIONS } from '../atlas/places.js';
import { RHYTHM_FAMILIES, rhythmById, RHYTHMS } from '../atlas/rhythms.js';
import { SCALE_FAMILIES, scaleById, SCALES } from '../atlas/scales.js';
import { claimsOf, isLoose, LEVELS, levelOf, sourcesOf } from '../atlas/sources.js';
import { MOODS, STYLES, styleById, TEXTURES } from '../atlas/styles.js';
import { SYNTH_PRESETS } from '../genres.js';
import { asset } from '../assets.js';
import { KEY_SOLFEGE } from '../theory.js';
import { instrumentArt } from './atlas-art.js';
import { childrenOf, still, yearText } from './atlas-map.js';
import { button, el, iconButton } from './controls.js';
import { icon } from './icons.js';

export const KINDS = {
  style: { one: 'Estilo', many: 'Estilos', icon: 'star', list: STYLES },
  instrument: { one: 'Instrumento', many: 'Instrumentos', icon: 'guitar', list: INSTRUMENTS, families: INSTRUMENT_FAMILIES },
  scale: { one: 'Escala', many: 'Escalas', icon: 'keys', list: SCALES, families: SCALE_FAMILIES },
  rhythm: { one: 'Ritmo', many: 'Ritmos', icon: 'kick', list: RHYTHMS, families: RHYTHM_FAMILIES },
  method: { one: 'Método', many: 'Métodos', icon: 'spark', list: METHODS, families: METHOD_FAMILIES },
};
export const itemOf = (kind, id) => KINDS[kind].list.find((x) => x.id === id);
const FAMILY_COLOR = { melodia: '#ffb46b', cancion: '#ff8fc7', forma: '#59e3a0', voces: '#7fd3ff', ritmo: '#ff7d6b', armonia: '#b58bff', sistema: '#ffd166', creativo: '#8fb0ff' };
export const hueOf = (kind, x) => (x.place ? REGIONS[PLACES[x.place][3]].color : FAMILY_COLOR[x.family] ?? '#b58bff');

/** Background pictures of the studio that suit a style. */
const SCENES = { flamencoes: 'flamenco', bachatard: 'bachata', merenguerd: 'merengue', soncubano: 'salsa', cumbiaco: 'cumbia', amapianosa: 'amapiano', afrobeatng: 'afrobeat', israeliv: 'israelirock', reggaetonpr: 'reggaeton', blues: 'bluesrock', gospel: 'gospel', country: 'country', soul: 'soul', funkus: 'funk', metal: 'metalcore', trapus: 'trap', hiphop: 'boombap', trance: 'trance', techno: 'techno', house: 'house', jungle: 'jungle', garageuk: 'garage', motorikde: 'ondas2', ambiental: 'ambient', cine: 'cinematic', kpopc: 'kpop', reggae: 'roots', rock: 'classicrock', progresivo: 'altrock', bebop: 'jazznoche', modal: 'jazznoche', rhythmblues: 'rnb', renacimiento: 'camara', bossanova: 'bossa', shoegaze: 'blackgaze' };
const PICTURES = new Set('afrobeat altrock amapiano ambient bachata blackgaze bluesrock boombap bossa camara cinematic classicrock country cumbia disco flamenco funk garage gospel hiphop house hyperpop israelirock jazz jazznoche jungle kpop lofi merengue metalcore mizrahi ondas2 pop postrock punk reggaeton rnb roots salsa ska soul synthwave tango techno trance trap'.split(' '));
const sceneOf = (style) => { const id = SCENES[style.id] ?? (PICTURES.has(style.art) ? style.art : PICTURES.has(style.id) ? style.id : null); return id ? asset(`art/fondos/${id}.webp`) : null; };

const NS = 'http://www.w3.org/2000/svg';
const draw = (viewBox, inner, className) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', viewBox); s.setAttribute('class', className); s.setAttribute('aria-hidden', 'true'); s.innerHTML = inner; return s; };
const f = (n) => Math.round(n * 10) / 10;
const LANE_COLOR = { low: '#ff8a5c', D: '#ff8a5c', high: '#ffd166', T: '#ffd166', k: '#c9b8ff', bell: '#7ee8ff', shaker: '#9fe39a', ride: '#ff9ecb' };
const LANE_NAME = { low: 'Grave', D: 'Dum', T: 'Tak', k: 'Ka', high: 'Agudo', bell: 'Campana', shaker: 'Sacudido', ride: 'Plato' };

/** A rhythm as a wheel: each ring is a voice, one turn is one cycle. */
export function rhythmWheel(rhythm, { small = false } = {}) {
  const lanes = Object.entries(rhythm.lanes).slice(0, small ? 2 : 5);
  const n = rhythm.pulses;
  const at = (i, r) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; return [100 + Math.cos(a) * r, 100 + Math.sin(a) * r]; };
  let s = '';
  for (let i = 0; i < n; i++) { const strong = i % rhythm.beat === 0; const [x0, y0] = at(i, small ? 26 : 22); const [x1, y1] = at(i, 92); s += `<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" class="${strong ? 'beat' : 'pulse'}"/>`; }
  lanes.forEach(([lane, hits], k) => {
    const r = 86 - k * (small ? 26 : 15);
    const on = hits.map((v, i) => [v, i]).filter(([v]) => v > 0.6).map(([, i]) => at(i, r).map(f).join(' '));
    s += `<circle cx="100" cy="100" r="${r}" class="ring"/>${k < 2 && on.length > 2 ? `<path d="M${on.join('L')}Z" fill="${LANE_COLOR[lane]}" fill-opacity=".1" stroke="${LANE_COLOR[lane]}" stroke-opacity=".6" stroke-width="1.6"/>` : ''}`;
    hits.forEach((v, i) => { if (v) { const [x, y] = at(i, r); s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f((small ? 3.4 : 2.2) + v * (small ? 5 : 3.6))}" fill="${LANE_COLOR[lane]}" fill-opacity="${f(0.45 + v * 0.55)}"/>`; } });
  });
  return draw('0 0 200 200', `${s}<g class="hand"><line x1="100" y1="100" x2="100" y2="8"/><circle cx="100" cy="8" r="4"/></g>${small ? '' : `<text x="100" y="98">${n}</text><text x="100" y="111" class="sub">pulsos</text>`}`, 'at-wheel');
}

/** A scale around the octave: its degrees against the twelve keys of the piano. */
export function scaleWheel(scale, { small = false } = {}) {
  const at = (c, r) => { const a = (c / 1200) * Math.PI * 2 - Math.PI / 2; return [100 + Math.cos(a) * r, 100 + Math.sin(a) * r]; };
  let s = '<circle cx="100" cy="100" r="78" class="ring"/>';
  for (let i = 0; i < 12; i++) { const [x0, y0] = at(i * 100, 72); const [x1, y1] = at(i * 100, 84); s += `<line x1="${f(x0)}" y1="${f(y0)}" x2="${f(x1)}" y2="${f(y1)}" class="beat"/>`; }
  s += `<path d="M${scale.cents.map((c) => at(c, 78).map(f).join(' ')).join('L')}Z" class="shape"/>`;
  scale.cents.forEach((c, i) => { const [x, y] = at(c, 78); const own = Math.abs(c - Math.round(c / 100) * 100) > 4; s += `<circle cx="${f(x)}" cy="${f(y)}" r="${i ? (small ? 8 : 6) : (small ? 11 : 9)}" class="${i ? (own ? 'own' : 'deg') : 'tonic'}"/>`; if (!small) { const [tx, ty] = at(c, 94); s += `<text x="${f(tx)}" y="${f(ty + 3)}" class="cents">${Math.round(c)}</text>`; } });
  return draw(small ? '0 0 200 200' : '-8 -8 216 216', s + (small ? '' : `<text x="100" y="98">${scale.cents.length}</text><text x="100" y="111" class="sub">notas</text>`), 'at-wheel at-scale');
}

/** A picture for a method: what it does to a small idea. */
export function methodPicture(method) {
  const rows = { espejo: 0, melodia: [0, 2, 1, 3], cancion: [1, 1, 3, 2], forma: [0, 0, 2, 0], voces: [0, 1, 2, 3], ritmo: [0, 0, 0, 0], armonia: [0, 2, 4, 2], sistema: [0, 3, 1, 4], creativo: [2, 0, 4, 1] }[method.family] ?? [0, 2, 1, 3];
  let s = '';
  const line = (dx, dy, color, op) => rows.map((v, i) => `<rect x="${24 + dx + i * 38}" y="${120 + dy - v * 16}" width="${[30, 18, 24, 34][i]}" height="11" rx="5.500" fill="${color}" fill-opacity="${op}" style="--i:${i}"/>`).join('');
  s += line(0, 0, 'var(--hue)', 1);
  if (method.family === 'voces') s += line(18, 34, '#fff', 0.55) + line(36, -46, 'var(--hue)', 0.4);
  else if (method.family === 'forma') s += line(0, 34, '#fff', 0.4) + line(0, -50, 'var(--hue)', 0.5);
  else s += line(0, 40, '#fff', 0.3) + line(0, -56, 'var(--hue)', 0.32);
  return draw('0 0 200 200', s, 'at-method');
}

export function pictureOf(kind, x, small = false) {
  if (kind === 'instrument') return instrumentArt(x.art);
  if (kind === 'rhythm') return rhythmWheel(x, { small });
  if (kind === 'scale') return scaleWheel(x, { small });
  if (kind === 'method') return methodPicture(x);
  const lead = instrumentById(x.lead[0]);
  return instrumentArt(lead.art);
}

const noteName = (n) => `${KEY_SOLFEGE[n % 12]}${Math.floor(n / 12) - 1}`;
const years = (s) => `${isLoose(s) ? 'hacia ' : ''}${yearText(s.from)} – ${s.to >= 2026 ? 'hoy' : yearText(s.to)}`;
export function subtitle(kind, x) {
  if (kind === 'style') return `${PLACES[x.place][0]} · ${years(x)}`;
  if (kind === 'method') return `${METHOD_FAMILIES[x.family]} · ${x.when}`;
  return [...new Set([PLACES[x.place][0], KINDS[kind].families[x.family]])].join(' · ');
}

const fact = (name, value) => value && el('div', 'at-fact', el('dt', '', name), el('dd', '', value));
const soundText = (x) => {
  if (x.sound.startsWith('d:')) return `Percusión grabada de la app${x.match === '=' ? '' : ': no es este tambor, se le parece'}`;
  const name = SYNTH_PRESETS[x.sound]?.name ?? 'Sonido de la app';
  return x.match === '=' ? name : x.match === '~' ? `${name}, el más parecido que hay. Es una aproximación.` : `${name}. No hay un sonido que se le parezca de verdad.`;
};

function factsOf(kind, x) {
  const chords = (l) => l.map((c) => c.join(' ')).join(' · ');
  if (kind === 'style') return [fact('Suena', TEXTURES[x.texture]), fact('Pulso', `${x.bpm[0]}–${x.bpm[1]} por minuto`), fact('Carácter', x.moods.map((m) => MOODS[m]).join(', ')), x.chords.a[0].length > 1 && fact('Acordes', chords(x.chords.a)), fact('Forma', FORMS[x.form].parts.map((p) => p.label).filter((l, i, a) => a.indexOf(l) === i).join(' · '))];
  if (kind === 'instrument') return [x.hi > 0 && fact('Alcance', `${noteName(x.lo)} – ${noteName(x.hi)}`), fact('Se afina', x.tuning), fact('Se toca', x.play), fact('Su papel', x.role), fact('En la app', soundText(x)), x.hs && fact('Clasificación', `Hornbostel-Sachs ${x.hs.replace('~', '')}${x.hs.startsWith('~') ? ' (solo la clase general)' : ''}`)];
  if (kind === 'scale') return [fact('Carácter', x.mood), fact('Pasos', x.cents.map((c, i) => Math.round((x.cents[i + 1] ?? 1200) - c)).join(' · ')), fact('En la app', x.micro ? 'La pista toma sus alturas exactas. Los plugins VST y el MIDI exportado siguen en doce notas iguales.' : 'Cabe entera en el teclado.')];
  if (kind === 'rhythm') return [fact('Se agrupa', x.groups.replaceAll('+', ' + ')), fact('Pulso', `${x.bpm[0]}–${x.bpm[1]} por minuto`), fact('Ciclo', `${x.pulses} pulsos, ${x.beat} por tiempo`)];
  return [fact('Prueba', x.tip)];
}

function relatedOf(kind, x) {
  const styles = (l) => l.slice(0, 10).map((s) => ['style', s]);
  if (kind === 'style') return [['Viene de', x.roots.map(styleById).filter(Boolean).map((s) => ['style', s])], ['De aquí salen', childrenOf(x.id).map((s) => ['style', s])], ['Instrumentos', [...new Set([...x.lead, ...x.comp, ...x.bass])].map((i) => ['instrument', instrumentById(i)])], ['Escalas', x.scales.map((i) => ['scale', scaleById(i)])], ['Ritmos', x.rhythms.map((i) => ['rhythm', rhythmById(i)])]];
  if (kind === 'instrument') return [['Suena en', styles(STYLES.filter((s) => [...s.lead, ...s.comp, ...s.bass].includes(x.id)))], ['De su lugar', INSTRUMENTS.filter((i) => i.place === x.place && i !== x).slice(0, 8).map((i) => ['instrument', i])]];
  if (kind === 'scale') return [['Suena en', styles(STYLES.filter((s) => s.scales.includes(x.id)))], ['Parientes', SCALES.filter((s) => s.family === x.family && s !== x).slice(0, 8).map((s) => ['scale', s])]];
  if (kind === 'rhythm') return [['Suena en', styles(STYLES.filter((s) => s.rhythms.includes(x.id)))], ['Parientes', RHYTHMS.filter((s) => s.family === x.family && s !== x).slice(0, 8).map((s) => ['rhythm', s])]];
  return [['Parientes', METHODS.filter((m) => m.family === x.family && m !== x).map((m) => ['method', m])]];
}

const STATE = { si: 'comprobado', no: 'sin contrastar', parte: 'en parte' };

/**
 * @param c shared state of the window: { app, isFav, toggleFav, open(kind, id), compose(want), playing, hear(key, make, onStart), done() }
 */
export function atlasCard(c, kind, x) {
  const { app } = c;
  const hue = hueOf(kind, x);
  const key = `${kind}:${x.id}`;
  const level = levelOf(kind, x);
  const scene = kind === 'style' ? sceneOf(x) : null;
  const note = plain(x.note ?? x.what);
  const care = careOf(x.note ?? '');
  const ties = kind === 'style' ? loansOf(x) : [];
  const picture = el('div', 'atc-picture', pictureOf(kind, x));
  const hero = el('header', 'atc-hero');
  if (scene) { const img = el('img', 'atc-scene'); img.src = scene; img.alt = ''; img.decoding = 'async'; hero.append(img); hero.dataset.scene = ''; }
  // A scene already tells the style; without one, its main instrument does.
  const fav = iconButton('heart', c.isFav(key) ? 'Quitar de favoritos' : 'Guardar en favoritos', () => { c.toggleFav(key); fav.setAttribute('aria-pressed', c.isFav(key)); }, { pressed: c.isFav(key), className: 'btn icon-btn atc-fav' });
  hero.append(...(scene ? [] : [picture]), fav, el('div', 'atc-title', el('small', '', KINDS[kind].one), el('h3', '', x.name), el('p', '', subtitle(kind, x))));

  const can = kind !== 'method' || Boolean(x.hook);
  const listen = button('Escuchar', () => c.hear(key, () => exampleOf(kind, x), (e) => {
    const hand = picture.querySelector('.at-wheel .hand');
    if (hand && e.cycle && !still()) { hand.style.setProperty('--turn', `${(e.cycle * 15) / e.project.bpm}s`); hand.classList.add('go'); }
  }, () => picture.querySelector('.hand')?.classList.remove('go')), { className: 'btn accent atc-listen', icon: 'play', key: 'atlas-listen' });
  listen.dataset.hear = key;

  const uses = el('div', 'atc-uses');
  const add = (label, fn, name = 'plus', title) => uses.append(button(label, fn, { icon: name, title }));
  if (kind === 'style') { add('Crear una canción así', () => c.compose({ style: x.id }), 'spark'); }
  if (kind === 'instrument') { add('Usar en mi canción', () => {
    const id = app.commit('Añadir un instrumento del atlas', (p) => (app.sel.track = useInstrument(p, x)));
    c.done(`«${x.name}» ya es una pista de tu canción. Pulsa A W S E D F para tocarla.`, id);
  }); if (x.hi >= 60 || x.sound.startsWith('d:')) add('Componer con él', () => c.compose({ instruments: [x.id] }), 'spark'); }
  if (kind === 'scale') {
    const track = app.project.tracks.find((t) => t.id === app.sel.track && t.type === 'synth');
    const apply = (only) => { let r; app.commit('Usar una escala del atlas', (p) => { r = useScale(p, x, only); }); c.done(r.tuned ? `${x.name}: ${only ? 'la pista elegida' : 'la canción'} ya suena con sus alturas (${r.tracks} ${r.tracks === 1 ? 'pista' : 'pistas'}).` : `La canción usa ahora ${x.name} en ${KEY_SOLFEGE[app.project.key]}. Tus notas no se han movido.`); };
    add('Usar en mi canción', () => apply(null));
    if (x.micro && track) add('Solo en la pista elegida', () => apply(track.id), 'note', track.name);
    add('Componer con ella', () => c.compose({ scale: x.id, style: STYLES.find((s) => s.scales.includes(x.id))?.id }), 'spark');
  }
  if (kind === 'rhythm') {
    add('Usar en mi canción', () => {
      try {
        let r;
        app.commit('Añadir un ritmo del atlas', (p) => { r = useRhythm(p, x, Math.floor(app.playhead / 16) * 16, 8 * 16); app.sel.track = r.tracks[0]; app.sel.clips = new Set(r.clips); });
        c.done(`${x.name} está en tu canción, desde el cabezal.${Math.abs(r.bpm - app.project.bpm) > 12 ? ` Suele ir a ${Math.round(r.bpm)}; tu canción va a ${Math.round(app.project.bpm)}.` : ''}`);
      } catch (e) { app.status(e.message, 'warn'); }
    });
    add('Componer con él', () => c.compose({ rhythm: x.id, style: STYLES.find((s) => s.rhythms.includes(x.id))?.id }), 'spark');
  }
  if (kind === 'method' && can) add('Componer así', () => c.compose({ method: x.id }), 'spark');

  const claims = claimsOf(kind, x);
  const proof = el('details', 'atc-proof', el('summary', '', el('i', `atc-level ${level}`), el('b', '', LEVELS[level].name), el('span', '', 'Qué está comprobado')), el('p', '', LEVELS[level].text),
    el('ul', '', ...claims.map(([what, state]) => el('li', `is-${state}`, el('b', '', what), el('span', '', STATE[state])))),
    el('div', 'atc-sources', ...sourcesOf(kind, x).map((s) => { const a = el('a', '', s.title); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; })));
  const chips = relatedOf(kind, x).filter(([, l]) => l.length).map(([title, l]) => el('section', 'atc-related', el('h4', '', title), el('div', 'atc-chips', ...l.map(([k, i]) => { const b = button(i.name, () => c.open(k, i.id), { className: 'atc-chip' }); b.style.setProperty('--hue', hueOf(k, i)); return b; }))));
  const card = el('article', 'atc', hero, el('div', 'atc-body',
    el('div', 'atc-go', can && listen, uses),
    el('p', 'atc-note', note),
    care && el('p', 'atc-care', icon('warn', 18), el('span', '', care)),
    ties.length > 0 && el('section', 'atc-ties', el('h4', '', 'Lo que viene de otras músicas'), el('ul', '', ...ties.map((t) => el('li', `is-${t.tie}`, el('b', '', TIES[t.tie]), el('span', '', t.text))))),
    el('dl', 'atc-facts', ...factsOf(kind, x).filter(Boolean)),
    kind === 'rhythm' && el('div', 'atc-lanes', ...Object.keys(x.lanes).map((l) => { const s = el('span', '', LANE_NAME[l]); s.style.setProperty('--c', LANE_COLOR[l]); return s; })),
    ...chips, proof));
  card.style.setProperty('--hue', hue);
  card.dataset.kind = kind;
  return card;
}
