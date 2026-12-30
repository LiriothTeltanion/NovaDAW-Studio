// Writes the factory sounds of the app in the plain format that the VST3 «Nova Sintes» reads.
import { craftFxOf, craftOf, ECHO_TIMES, FILTERS, isCrafted, LFO2_WAVES, MOD_FROM, MOD_TO, ROOMS, WARMTHS } from '../js/craft.js';
import { CLOUDS, MATERIALS, SYNTHS, TABLES } from '../js/engines.js';
import { applyPreset, SYNTH_PRESETS } from '../js/genres.js';
import { ENGINE_NAMES, pluginOptions } from './plugin-names.mjs';
import { defaultFm, LFO_SHAPES, normalizeFm, OP_WAVES } from '../js/operador.js';
import { CATS } from '../js/sounds.js';

const WAVES = ['sine', 'triangle', 'sawtooth', 'square'];
const TARGETS = ['pitch', 'cutoff', 'amp', 'pan'];
const TYPES = ['lowpass', 'highpass', 'bandpass'];
/** Straight copies: setting of the plugin ← setting of the app. */
const SAME = {
  octave: 'octave', mix: 'oscMix', semi2: 'osc2Semi', fine2: 'osc2Fine', detune: 'detune', voices: 'voices', spread: 'spread', width: 'width', sub: 'sub', noise: 'noise',
  morph: 'morph', morphEnv: 'morphEnv', morphTime: 'morphTime', punch: 'punch', punchTime: 'punchTime', slide: 'glide', grit: 'grit',
  ratio: 'ratio', index: 'index', indexDecay: 'indexDecay', indexHold: 'indexHold', ratio2: 'ratio2', mix2: 'mix2', hardness: 'hardness', ring: 'ring', tremRate: 'tremRate', blur: 'blur', color: 'color',
  fmIndex: 'fmIndex', fmFeedback: 'fmFeedback', fmMetal: 'fmMetal', fmTime: 'fmTime', fmRate: 'fmRate', fmDelay: 'fmDelay', fmVib: 'fmVib', fmTrem: 'fmTrem',
  cutoff: 'cutoff', resonance: 'resonance', envAmount: 'envAmount', filterDecay: 'filterDecay', attack: 'attack', decay: 'decay', sustain: 'sustain', release: 'release', velSens: 'velSens', level: 'level',
  lfoRate: 'lfoRate', lfoDepth: 'lfoDepth',
};
const CRAFT = ['push', 'velTone', 'track', 'body', 'envA', 'envD', 'envS', 'envR', 'lfo2Rate', 'lfo2Fade', 'drift', 'glide'];
const FX = ['warm', 'warmTone', 'wide', 'wideRate', 'echo', 'echoBack', 'echoTone', 'echoWow', 'room', 'roomSize', 'roomTone', 'out'];
const clean = (v) => String(Math.round(v * 1e5) / 1e5);
const plain = (text) => text.replace(/[|\n]/g, ' ');

/** One sound as a line: id|name|family|tags|settings|matrix#operators. Null for engines the plugin does not have. */
export function soundLine(id, trims = {}) {
  const preset = SYNTH_PRESETS[id];
  const engine = preset.synth.engine ?? 'subtractive';
  const motor = Object.keys(ENGINE_NAMES).indexOf(engine);
  if (motor < 0) return null;
  const s = applyPreset(null, id);
  const second = isCrafted(s);
  const c = craftOf(s);
  const fx = craftFxOf(s);
  const pick = (name, list, value) => `${name}=${pluginOptions[name][Math.max(0, list.indexOf(value))]}`;
  const set = [
    pick('motor', Object.keys(ENGINE_NAMES), engine), pick('wave', WAVES, s.wave), pick('wave2', WAVES, s.wave2), pick('filterType', TYPES, s.filterType), pick('lfoWave', WAVES, s.lfoWave), pick('lfoTarget', TARGETS, s.lfoTarget),
    pick('warmType', WARMTHS, fx.warmType), pick('echoTime', ECHO_TIMES, fx.echoTime), pick('roomType', ROOMS, fx.roomType),
  ];
  if (s.table) set.push(pick('table', TABLES, s.table));
  if (s.material) set.push(pick('material', MATERIALS, s.material));
  if (s.cloud) set.push(pick('cloud', CLOUDS, s.cloud));
  if (s.fmWave) set.push(pick('fmWave', LFO_SHAPES, s.fmWave));
  for (const [to, from] of Object.entries(SAME)) if (typeof s[from] === 'number') set.push(`${to}=${clean(s[from])}`);
  // The first engine distorts with a harder curve than the second one.
  set.push(`drive=${clean(second ? s.drive : Math.min(1, s.drive * 2.7))}`);
  for (const key of CRAFT) set.push(`${key}=${clean(second ? c[key] : { velTone: 0, drift: 0.05 }[key] ?? c[key])}`);
  if (second) set.push(pick('filter', FILTERS, c.filter), pick('lfo2Wave', LFO2_WAVES, c.lfo2Wave), `copies=${c.uni}`, `copyWide=${clean(c.uniWide)}`, `solo=${pluginOptions.solo[c.solo ? 1 : 0]}`);
  for (const key of FX) set.push(`${key}=${clean(fx[key] + (key === 'out' ? trims[id] ?? 0 : 0))}`);
  set.push(`amp=${clean(preset.fx?.amp ?? 0)}`);
  const rows = (second ? c.mods : []).map((m) => [MOD_FROM.indexOf(m.from), MOD_TO.indexOf(m.to), m.via ? MOD_FROM.indexOf(m.via) : -1, clean(m.amount)].join()).join('/');
  let ops = '';
  if (engine === 'operador') {
    const fm = normalizeFm(s.fm ?? defaultFm());
    ops = [
      ...fm.ops.flatMap((o) => [OP_WAVES.indexOf(o.wave), +o.fixed, +(o.klc === 'exp'), +(o.krc === 'exp'), o.ratio, o.hz, o.fine, o.level, o.vel, o.rate, o.ams, o.out, o.pan, o.kbp, o.kl, o.kr, ...o.env.t, ...o.env.l]),
      ...fm.mat.flat(), ...fm.pitch.t, ...fm.pitch.l,
    ].map(clean).join();
  }
  return [id, plain(preset.name), plain(CATS[preset.cat] ?? 'Otros'), plain((preset.tags ?? []).join(', ')), set.join(';'), `${rows}${ops && `#${ops}`}`].join('|');
}

/** Every sound the plugin can play, grouped like the browser of the app. */
export function allSounds(trims) {
  const order = Object.keys(SYNTHS).map((k) => SYNTHS[k].engine);
  return Object.keys(SYNTH_PRESETS)
    .filter((id) => (SYNTH_PRESETS[id].synth.engine ?? 'subtractive') in ENGINE_NAMES)
    .sort((a, b) => order.indexOf(SYNTH_PRESETS[a].synth.engine ?? 'subtractive') - order.indexOf(SYNTH_PRESETS[b].synth.engine ?? 'subtractive'))
    .map((id) => soundLine(id, trims));
}
