// What the interface says about a plugin, and how its controls are found and read.

const CHOOSE = 'Elige un sonido en su ventana';
const STATUS = {
  empty: [CHOOSE, 'info', 'Viene vacío. Abre su ventana, carga un instrumento y ciérrala: ese sonido se queda en la canción.'],
  silent: [CHOOSE, 'info', 'Con su ajuste inicial no deja pasar sonido. Abre su ventana, elige uno de los suyos y ciérrala.'],
  setup: ['Necesita activarse en su propia app', 'warn'],
  timeout: ['No respondió a tiempo', 'bad'],
  crash: ['Se cerró solo al probarlo', 'bad'],
  error: ['No se pudo abrir', 'bad'],
};
/** What the trial with real sound said: [words, tone, what to do]. */
export function statusOf(x) {
  const works = x.kind === 'instrument' ? 'Suena' : 'Procesa';
  if (x.noWindow && ['ready', 'empty', 'silent'].includes(x.status)) return ['Solo mandos', 'info', `${x.status === 'ready' ? `${works}, pero su` : 'Su'} propia ventana se cierra sola. Ábrelo con los mandos de Nova DAW.`];
  return x.status === 'ready' ? [works, 'good'] : STATUS[x.status] ?? STATUS.error;
}
export const usable = (plugin) => ['ready', 'empty', 'silent', 'setup'].includes(plugin.status);

const plain = (v) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** A place that the plugin keeps for a control of its own that nobody assigned. */
export const unassigned = (x) => /^(unused|unassigned|not assigned)$/i.test(x.text.trim());
/** Controls that match what is written, in one of their groups or in all. */
export function filterParams(params, { text = '', group = '' } = {}) {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return params.filter((x) => (!group || x.group === group) && words.every((w) => plain(`${x.title} ${x.group}`).includes(w)));
}
/** «12.5 dB»: the words of the plugin, with its unit only when they do not say it already. */
export const valueWords = (x) => { const text = x.text.trim(); return x.units && !plain(text).endsWith(plain(x.units)) ? `${text} ${x.units}` : text; };
