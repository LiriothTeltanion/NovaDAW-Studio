// Which instrument of this studio plays each channel of an imported project. The name decides
// first, then the plugin, then what the channel plays.
import { KINDS, kindFromName } from '../tracks.js';
import { baseName } from './neutral.js';

/** Words and abbreviations of sound libraries: [pattern, kind, sound]. The sound is optional. */
const HINTS = [
  [/\bsub\b/, 'bass', 'bass808'], [/reese/, 'bass', 'reese'], [/acid|303/, 'bass', 'acid'], [/^bas\b|^bs\b|contrabass|double ?bass/, 'bass'],
  [/open ?h|\bohh?\b|\bohat/, 'openhat'], [/closed ?h|\bchh?\b|hihat|\bc?hats?\b/, 'hat'], [/agogo/, 'cowbell'], [/\bsd\b|snr/, 'snare'], [/\bfill\b|stomp|impact|boom/, 'tom'], [/snap|stick/, 'rim'], [/cymbal|cym\b|reverse ?crash/, 'crash'], [/bongo|conga|timba|tabla|djembe|timpani/, 'tom'], [/tamb|cabasa|guiro|\bprc\b|triangle|clave|wood ?block/, 'perc'],
  [/choir|chorus vox|\bcoro/, 'pad', 'nieblaCoro'], [/violin|viola|cell[oi]|orchestra|\borc\b|^str\b|ensemble/, 'strings', 'nieblaCuerdas'], [/flute|flauta|piccolo|oboe|clarinet|bassoon|recorder|pan ?pipe/, 'lead', 'prismaFlauta'], [/brass|trumpet|trombone|\bhorns?\b|tuba|euphonium|\bbrs\b|sax/, 'lead', 'prismaTrompa'],
  [/marimba|xylo/, 'bells', 'maderaMarimba'], [/vibra ?phone|vibes/, 'bells', 'maderaVibrafono'], [/kalimba/, 'bells', 'maderaKalimba'], [/tubular|glock|celesta|music ?box|^bel+\b|chime|harp\b/, 'bells'],
  [/e\.? ?piano|electric piano|rhodes|wurli|^epi\b/, 'keys', 'keys'], [/organ|órgano|hammond/, 'keys', 'organ'], [/^pno\b|^key\b|grand|clav/, 'keys', 'piano'], [/^gtr\b|power ?chord/, 'guitar'], [/nylon|spanish/, 'acoustic', 'nylon'], [/banjo|sitar|mandolin/, 'acoustic'],
  [/^plk\b|pluck/, 'arp', 'pluck'], [/^seq\b|sequence/, 'arp'], [/^led\b|saw\b|solo/, 'lead'], [/\bpads?\b|^atm|ambien|drone|texture|swell/, 'pad'], [/noise|sweep|riser|\bfx\b|\bsfx\b/, 'pad', 'nieblaAire'],
];
/** Weaker words: only when nothing else in the name says more. */
const LAST = [[/\b808\b/, 'bass', 'bass808'], [/stab|chord|^syn\b|synth/, 'keys', 'neonAcorde']];

/** Plugins known for one kind of sound. */
const PLUGINS = [
  [/analog lab|flex|sytrus|harmor|harmless|3x osc|serum|vital|massive|sylenth|omnisphere/i, null], [/piano|keyscape|pianoteq/i, 'keys', 'piano'], [/keys/i, 'keys', 'keys'], [/organ|b-3|vox continental/i, 'keys', 'organ'], [/boobass|bass ?(line|station)|\btrilian/i, 'bass'],
  [/strings/i, 'strings'], [/guitar/i, 'guitar'], [/bassdrum|fruit kick/i, 'kick'], [/drumpad|drumsynth/i, 'perc'], [/groove agent|drum machine|\bbattery\b|superior drummer|addictive drums|ez ?drummer/i, 'kit'], [/ogun|autogun/i, 'bells'], [/morphine|sakura/i, 'strings'], [/toxic|poizone|minisynth|gms/i, 'lead'],
];
const KIT_NAMES = /\b(drum ?kit|drums?|bater[ií]a|beat|percussion map)\b/i;

const middle = (notes) => notes.reduce((sum, n) => sum + n.pitch, 0) / notes.length;

function fromText(text) {
  const plain = String(text ?? '').toLowerCase().replace(/[_#]+/g, ' ').trim();
  if (!plain) return null;
  const from = (list) => { const hit = list.find(([re]) => re.test(plain)); return hit && { kind: hit[1], preset: hit[2] ?? null }; };
  const hint = from(HINTS);
  if (hint) return hint;
  // The number of a drum machine says nothing about which of its sounds it is.
  const kind = kindFromName(plain.replace(/\b(808|909|707|606)\b/g, ' ').trim());
  return kind ? { kind, preset: null } : from(LAST) ?? null;
}

/** How a channel is played here: { kind, preset, sure }. `kit` means one track for every drum it uses. */
export function instrumentFor(channel, notes) {
  if (channel.source === 'audio' && !notes.length) return { kind: /voz|vocal|vox|voice|adlib/i.test(channel.name) ? 'mic' : 'audio', preset: null, sure: true };
  const pitches = new Set(notes.map((n) => n.pitch));
  const drumRange = notes.length > 0 && [...pitches].every((x) => x >= 35 && x <= 81);
  if (channel.kit && (drumRange || !notes.length)) return { kind: 'kit', preset: null, sure: true };
  if (channel.slices) return { kind: 'perc', preset: null, sure: false };
  if (KIT_NAMES.test(channel.name) && drumRange && (pitches.size > 2 || channel.source === 'midi')) return { kind: 'kit', preset: null, sure: true };
  const plugin = PLUGINS.find(([re]) => re.test(channel.plugin));
  if (plugin?.[1] === 'kit' && drumRange) return { kind: 'kit', preset: null, sure: true };
  const found = fromText(channel.name) ?? (channel.file ? fromText(baseName(channel.file)) : null) ?? fromText(channel.strip);
  if (found) {
    let { kind, preset } = found;
    if (kind === 'mic') kind = channel.source !== 'plugin' && pitches.size <= 1 ? 'perc' : 'voice';
    // A «kick» or a «tom» that plays a tune is not a drum.
    if (KINDS[kind].type === 'drum' && pitches.size > 4) return middle(notes) < 55 || kind === 'kick' ? { kind: 'bass', preset: 'bass808', sure: false } : { kind: 'keys', preset: null, sure: false };
    return { kind, preset, sure: true };
  }
  if (plugin?.[1] && plugin[1] !== 'kit') return { kind: plugin[1], preset: plugin[2] ?? null, sure: true };
  if (!notes.length) return { kind: 'keys', preset: null, sure: false };
  // One recording played at one height is a hit, whatever it sounds like.
  if (/^(sampler|audio)$/.test(channel.source) && pitches.size === 1) return { kind: 'perc', preset: null, sure: false };
  if (middle(notes) < 46) return { kind: 'bass', preset: null, sure: false };
  const long = notes.reduce((sum, n) => sum + n.length, 0) / notes.length;
  return { kind: long >= 12 ? 'pad' : 'keys', preset: null, sure: false };
}
