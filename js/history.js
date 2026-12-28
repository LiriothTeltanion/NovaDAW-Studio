// Undo history as a place to walk around in: a list of steps, jumps to any of them, and the paths left
// behind. Undoing and then changing something used to lose what had been undone; now it stays here.

export const MOST_STEPS = 150;
export const MOST_PATHS = 12;

/** Steps hold the song as it was before them, as text: { label, json, at }. */
export function createHistory(now = Date.now) {
  const undo = [];
  const redo = [];
  const paths = [];

  /** Remember the song before a change. What was undone becomes a path that can be taken again. */
  function push(label, json) {
    if (redo.length) {
      const path = { at: now(), from: undo.at(-1)?.label ?? null, labels: redo.map((s) => s.label).reverse(), json: redo[0].json };
      if (!paths.some((x) => x.json === path.json)) paths.unshift(path);
      paths.length = Math.min(paths.length, MOST_PATHS);
      redo.length = 0;
    }
    undo.push({ label, json, at: now() });
    if (undo.length > MOST_STEPS) undo.shift();
  }

  /** Walk `n` steps: back when negative, forward when positive. Returns the song there, or null when nothing moved. */
  function walk(n, json) {
    const [from, to] = n < 0 ? [undo, redo] : [redo, undo];
    let here = json;
    let step = null;
    for (let k = Math.abs(n); k > 0 && from.length; k--) {
      step = from.pop();
      to.push({ label: step.label, json: here, at: step.at });
      here = step.json;
    }
    return step && { label: step.label, json: here };
  }

  /** Every step in order. `offset` is how far each one is from the present: 0 is now, 1 is one redo away. */
  function list() {
    const past = undo.map((s, i) => ({ label: s.label, at: s.at, offset: i + 1 - undo.length, done: true }));
    const ahead = redo.map((s) => ({ label: s.label, at: s.at, done: false })).reverse().map((s, i) => ({ ...s, offset: i + 1 }));
    return [...past, ...ahead];
  }
  /** The song `offset` steps away, as text. `json` is the present. */
  const at = (offset, json) => (offset === 0 ? json : offset < 0 ? undo[undo.length + offset]?.json : redo[redo.length - offset]?.json) ?? null;
  /** How far back it goes, as an offset. */
  const first = () => -undo.length;
  const forget = (path) => { const i = paths.indexOf(path); if (i >= 0) paths.splice(i, 1); };

  return { undo, redo, paths, push, walk, list, at, first, forget };
}

/** «hace 3 min», for a list that is read at a glance. */
export function ago(at, now = Date.now()) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 45) return 'ahora mismo';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  return new Date(at).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
}
