// Shorthand to write a bank of sounds of the second engine.

/** Words a sound can be found by, in the order the browser shows them. */
export const TAGS = {
  Estilo: ['synthwave', 'darksynth', 'blackgaze', 'metalcore', 'trap', 'reggaetón', 'pop', 'cine', 'ambient', 'house', 'lo-fi',
    'black metal', 'death metal', 'doom', 'post-metal', 'shoegaze', 'industrial', 'dungeon synth', 'alt-pop', 'city pop', 'k-pop', 'hyperpop', 'disco', 'funk', 'R&B', 'afrobeats', 'phonk', 'trance', 'dubstep', 'drum and bass'],
  Carácter: ['cálido', 'brillante', 'oscuro', 'suave', 'agresivo', 'sucio', 'limpio', 'ancho', 'corto', 'largo', 'con movimiento', 'expresivo'],
};
export const ALL_TAGS = Object.values(TAGS).flat();

/** One row of the matrix: route('lfo1>pitch', 0.2, 'rueda'). */
export function route(way, amount, via) {
  const [from, to] = way.split('>');
  return { from, to, amount, ...(via && { via }) };
}
/** Collects the sounds of one instrument: `add(id, family, name, tags, description, synth, craft, extra)`. */
export function bank(engine) {
  const sounds = {};
  return [sounds, (id, cat, name, tags, desc, synth, craft = {}, extra = {}) => {
    sounds[id] = { name, cat, tags: tags.split(' · '), desc, synth: { ...(engine !== 'subtractive' && { engine }), ...synth, craft: { v: 2, ...craft } }, ...extra };
  }];
}
