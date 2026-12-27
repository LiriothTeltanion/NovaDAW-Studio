// What each streaming service does to the level of a song when it plays it. Pure data and arithmetic.
//
// Spotify publishes its numbers (support.spotify.com, «Loudness normalization», read on 2026-12-28).
// The others come from iZotope's guide «How to master for streaming platforms» (2025-07-23); the
// services marked `approx` do not publish an official figure, so the app says so.
export const PLATFORMS = [
  { id: 'spotify', name: 'Spotify', target: -14, raises: true, color: '#4fd68a' },
  { id: 'apple', name: 'Apple Music', target: -16, raises: true, color: '#ff7a93' },
  { id: 'youtube', name: 'YouTube', target: -14, raises: false, approx: true, color: '#ff6a55' },
  { id: 'tidal', name: 'Tidal', target: -14, raises: false, color: '#8fd3ff' },
  { id: 'amazon', name: 'Amazon Music', target: -14, raises: false, approx: true, color: '#ffc061' },
  { id: 'deezer', name: 'Deezer', target: -15, raises: false, approx: true, color: '#b48cff' },
];
export const platformById = (id) => PLATFORMS.find((x) => x.id === id) ?? PLATFORMS[0];

/** Room a service leaves below full scale when it turns a quiet song up. */
const HEADROOM = -1;

/** Gain in dB the service applies to a mix. A quiet song only goes up while its peaks leave room. */
export function serviceGain({ lufs, peakDb }, service) {
  const diff = service.target - lufs;
  if (!Number.isFinite(diff)) return 0;
  if (diff <= 0) return diff;
  return service.raises ? Math.max(0, Math.min(diff, HEADROOM - peakDb)) : 0;
}

const db = (v) => `${Math.abs(v).toFixed(1).replace('.', ',')} dB`;
/** One plain sentence about what will happen there. */
export function serviceVerdict(report, service) {
  const gain = serviceGain(report, service);
  const left = service.target - (report.lufs + gain);
  if (!Number.isFinite(report.lufs)) return { gain: 0, kind: 'warn', text: 'No hay nada que medir.' };
  if (gain < -0.5) return { gain, kind: gain < -6 ? 'warn' : 'good', text: `La baja ${db(gain)}. Suena igual de fuerte que las demás, con menos golpe si la apretaste mucho.` };
  if (left > 1) return { gain, kind: 'warn', text: gain > 0.1 ? `La sube ${db(gain)}, y aun así queda ${db(left)} por debajo de las demás.` : `No la sube: queda ${db(left)} por debajo de las demás.` };
  return { gain, kind: 'good', text: gain > 0.5 ? `La sube ${db(gain)} y queda al nivel de las demás.` : 'La deja casi como está.' };
}

/** Highest true peak each service recommends for this mix. */
export const peakAdvice = ({ lufs, peakDb }) => {
  const most = lufs > -14 ? -2 : -1;
  return { most, ok: peakDb <= most + 0.05 };
};

/** Next try for the master on the way to a target. Returns null when it is close enough or cannot get closer. */
export function nextMaster({ push, volume }, lufs, target) {
  const diff = target - lufs;
  if (!Number.isFinite(diff) || Math.abs(diff) < 0.35) return null;
  if (diff > 0) {
    // First what the fader gives for free, then the push into the limiter.
    const free = Math.min(diff, 20 * Math.log10(1 / Math.max(volume, 0.01)));
    const rest = diff - Math.max(0, free);
    const next = { push: Math.min(12, push + rest * 1.2), volume: volume * 10 ** (Math.max(0, free) / 20) };
    return Math.abs(next.push - push) + Math.abs(next.volume - volume) < 0.01 ? null : next;
  }
  const less = Math.max(0, push + diff);
  return less > 0 || push > 0 ? { push: less, volume } : { push: 0, volume: Math.max(0.05, volume * 10 ** (diff / 20)) };
}
