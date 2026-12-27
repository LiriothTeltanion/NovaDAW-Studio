// Where a hand would play some notes on a guitar or a bass.
export const TUNINGS = {
  guitar: { name: 'Guitarra', open: [40, 45, 50, 55, 59, 64], frets: 19 },
  bass: { name: 'Bajo', open: [28, 33, 38, 43], frets: 19 },
};

/**
 * One string and fret for each pitch, together under the hand and near `anchor`, the fret where the hand was.
 * Notes the neck does not have, and the ones that find no free string, are left out.
 * @returns {{ string: number, fret: number, pitch: number }[]}
 */
export function fingering(pitches, { open, frets }, anchor = 3) {
  const wanted = [...new Set(pitches)].sort((a, b) => a - b).filter((p) => open.some((o) => p >= o && p <= o + frets)).slice(-open.length);
  let best = { cost: Infinity, spots: [] };
  const used = new Set();
  const spots = [];
  const search = (i, left) => {
    if (i === wanted.length) {
      const held = spots.filter((s) => s.fret > 0).map((s) => s.fret);
      const span = held.length ? Math.max(...held) - Math.min(...held) : 0;
      const middle = held.length ? held.reduce((a, b) => a + b, 0) / held.length : anchor;
      const cost = left * 100 + (span > 4 ? span * 6 : span) + Math.abs(middle - anchor) * 0.5 + middle * 0.12;
      if (cost < best.cost) best = { cost, spots: [...spots] };
      return;
    }
    for (let string = 0; string < open.length; string++) {
      const fret = wanted[i] - open[string];
      if (used.has(string) || fret < 0 || fret > frets) continue;
      used.add(string);
      spots.push({ string, fret, pitch: wanted[i] });
      search(i + 1, left);
      spots.pop();
      used.delete(string);
    }
    search(i + 1, left + 1);
  };
  search(0, 0);
  return best.spots;
}
/** Place of a fret between the nut (0) and the end of the neck (1): each one is a little closer than the last. */
export const fretAt = (fret, frets) => (1 - 2 ** (-fret / 12)) / (1 - 2 ** (-frets / 12));
