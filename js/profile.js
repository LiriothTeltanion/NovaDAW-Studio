// The new editor uses different view identifiers and a different grid model.
// Carry over compatible preferences without mutating the old profile or
// activating a microphone, MIDI controller or model automatically.
export function legacySettings(previous) {
  if (!previous || typeof previous !== 'object') return {};
  const next = {};
  const integer = (key, low, high) => {
    const value = previous[key];
    if (Number.isInteger(value) && value >= low && value <= high) next[key] = value;
  };
  integer('countIn', 0, 2);
  integer('kbdOctave', -3, 3);
  integer('latencyMs', 0, 400);
  integer('seed', 0, 2147483647);
  if ([16, 24, 32].includes(previous.exportBits)) next.exportBits = previous.exportBits;
  if (['wav', 'flac', 'aiff', 'mp3', 'light'].includes(previous.exportFormat)) next.exportFormat = previous.exportFormat;
  if (['L', 'R', 'LR'].includes(previous.inputChannel)) next.inputChannel = previous.inputChannel;
  if (typeof previous.idea === 'string') next.idea = previous.idea.slice(0, 4000);
  const parts = ['drums', 'bass', 'arp', 'pad', 'voice'];
  if (parts.every((key) => typeof previous.parts?.[key] === 'boolean')) {
    next.parts = Object.fromEntries(parts.map((key) => [key, previous.parts[key]]));
  }
  return next;
}
