// The door through which the rest of the app tells the engine what kind of music this is.
//
// Any module (the music atlas, a creativity method, a style page) registers a provider once:
//   provideContext('atlas', () => ({ style: 'Tango', era: '1940–1955', instruments: ['bandoneón', 'violín'], … }))
// and the engine asks all of them when it writes a lyric or a song. Fields are optional; unknown ones are ignored.
//
// Shape of a context (texts in Spanish unless noted):
//   style        name of the style or tradition, never an artist
//   english      short English tags for the audio model: «tango, bandoneon, strings»
//   era, place   when and where it comes from
//   instruments  [names]
//   rhythm, harmony, form   one sentence each
//   themes       [what these songs usually talk about]
//   method       { name, steps: [short orders] }: a way of creating to follow this time
//   avoid        [what does not belong]
//   sources      [{ title, url }]: where the facts come from; shown, never sent to a model

const providers = new Map();

/** Register (or replace) a source of musical context. Returns a function that removes it. */
export function provideContext(name, read) {
  providers.set(name, read);
  return () => { if (providers.get(name) === read) providers.delete(name); };
}

const line = (v, n = 200) => (typeof v === 'string' ? v.replace(/[<>\n\r]+/g, ' ').trim().slice(0, n) : '');
const list = (v, most = 8, n = 60) => (Array.isArray(v) ? v.map((x) => line(x, n)).filter(Boolean).slice(0, most) : []);

export function normalizeContext(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
  const steps = list(c.method?.steps, 6, 160);
  return {
    style: line(c.style, 80), english: line(c.english, 220), era: line(c.era, 60), place: line(c.place, 60),
    instruments: list(c.instruments), rhythm: line(c.rhythm), harmony: line(c.harmony), form: line(c.form),
    themes: list(c.themes), method: line(c.method?.name, 80) || steps.length ? { name: line(c.method?.name, 80), steps } : null,
    avoid: list(c.avoid),
    sources: (Array.isArray(c.sources) ? c.sources : []).map((s) => ({ title: line(s?.title, 120), url: /^https?:\/\//.test(s?.url) ? s.url.slice(0, 300) : '' })).filter((s) => s.title).slice(0, 8),
  };
}

/** Everything the registered providers know, merged. The first one that fills a field wins; lists add up. */
export function musicalContext() {
  const out = normalizeContext({});
  for (const read of providers.values()) {
    let c;
    try { c = normalizeContext(read()); } catch { continue; } // a broken provider never stops the engine
    for (const [k, v] of Object.entries(c)) {
      if (Array.isArray(v)) out[k] = [...out[k], ...v.filter((x) => !out[k].some((y) => JSON.stringify(y) === JSON.stringify(x)))].slice(0, 8);
      else if (v && !out[k]) out[k] = v;
    }
  }
  return out;
}
export const hasContext = (c) => Object.values(c).some((v) => (Array.isArray(v) ? v.length : Boolean(v)));

/** Plain sentences for the lyric writer. */
export function contextForWords(c) {
  return [
    c.style && `Estilo: ${[c.style, c.era, c.place].filter(Boolean).join(', ')}.`,
    c.themes.length && `De qué suelen hablar: ${c.themes.join(', ')}.`,
    c.form && `Forma: ${c.form}.`,
    c.method && `Método de creación «${c.method.name}»: ${c.method.steps.join(' ')}`,
    c.avoid.length && `Evita: ${c.avoid.join(', ')}.`,
  ].filter(Boolean).join('\n');
}
