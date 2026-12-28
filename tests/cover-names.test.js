// What a title names has to be what the first, literal cover shows. A hundred invented titles in Spanish, English and Hebrew.
import assert from 'node:assert/strict';
import { test } from 'node:test';
globalThis.Path2D ??= class {};
const { songTraits } = await import('../js/cover/traits.js');
const { createDemo } = await import('../js/demo.js');
const { LAYOUTS } = await import('../js/cover/layouts.js');
const { mixFor, whyOf } = await import('../js/cover/mix.js');
const { named, NAMED_IDS, toldBy } = await import('../js/cover/names.js');
const { mixedCover } = await import('../js/cover/recipe.js');
const { MATERIALS } = await import('../js/cover/solid.js');
const { SYMBOLS } = await import('../js/cover/symbols.js');
const { themesOf } = await import('../js/cover/themes.js');

/** [title, drawings a person would accept]; an empty list means that the title names nothing that can be drawn. */
const TITLES = [
  ['El perro del faro', 'perro faro'],
  ['Caballos en la niebla', 'caballo'],
  ['La casa vacía', 'casa'],
  ['Mil mariposas', 'mariposa'],
  ['Tren nocturno', 'tren'],
  ['El último beso', 'labios'],
  ['Bajo la lluvia', 'lluvia paraguas'],
  ['Corazón de piedra', 'corazon roca'],
  ['Las llaves del reino', 'llave corona'],
  ['Globos rojos', 'globo'],
  ['Un café a las seis', 'taza'],
  ['El espejo mentía', 'espejo'],
  ['Bicicleta azul', 'bicicleta'],
  ['Flores de plástico', 'amapola rosa tulipan'],
  ['Lobos de ciudad', 'lobo edificio'],
  ['La serpiente y la luna', 'serpiente luna'],
  ['Fuego lento', 'llama'],
  ['Escaleras al sótano', 'escalera'],
  ['Mi vecina toca el piano', 'teclas'],
  ['Naranjas de invierno', 'naranja copo'],
  ['El mapa del tesoro', 'mapa'],
  ['Dientes de león', 'diente leon'],
  ['Aeropuerto', 'avion'],
  ['Volcán dormido', 'volcan'],
  ['Guitarra sin cuerdas', 'guitarra'],
  ['Ovejas y nubes', 'nube'],
  ['Un puente roto', 'puente'],
  ['Zapatos nuevos', 'zapato'],
  ['Veneno dulce', ''],
  ['Ojos de gato', 'ojo gato'],
  ['Televisión encendida', 'television'],
  ['Tijeras', 'tijeras'],
  ['Cenizas en la boca', 'llama labios'],
  ['Sirenas', ''],
  ['Montaña rusa', 'montanarusa'],
  ['La sombra del cuervo', 'cuervo perfil'],
  ['El rey desnudo', 'corona'],
  ['Semáforo en rojo', 'semaforo'],
  ['Pez fuera del agua', 'pez'],
  ['Cartas marcadas', 'carta naipe'],
  ['Broken Window', 'ventana'],
  ['House of Cards', 'casa naipe'],
  ['Fire Escape', 'llama escalera'],
  ['Blackbird Road', 'golondrina cuervo carretera'],
  ['Lighthouse', 'faro'],
  ['The Fox and the Snow', 'zorro copo'],
  ['Dead Phone', 'telefono'],
  ['Moonlight Drive', 'luna coche'],
  ['Candle in a Storm', 'vela rayo'],
  ['Red Umbrella', 'paraguas'],
  ['Cherry Bomb', 'cereza'],
  ['Stairs to Nowhere', 'escalera'],
  ['Ghost Town', 'fantasma edificio'],
  ['Clockwork Heart', 'reloj corazon'],
  ['Wolves at the Door', 'lobo puerta'],
  ['Paper Planes and Rain', 'avionpapel lluvia'],
  ['Ocean Eyes Closed', 'ola ojo'],
  ['Spider Silk', 'arana'],
  ['Lemon Tree Lane', 'limon arbol'],
  ['Rusty Bicycle', 'bicicleta'],
  ['Crown of Thorns', 'corona'],
  ['Vinyl Sunday', 'vinilo'],
  ['Rocket to Nowhere', 'cohete'],
  ['Desert Highway', 'dunas carretera'],
  ['Honey and Bees', 'abeja'],
  ['Lost Suitcase', 'maleta'],
  ['The Last Train Home', 'tren casa'],
  ['Skeleton Dance', 'hueso pareja calavera'],
  ['Sail Away', 'barco'],
  ['Mirror Mirror', 'espejo'],
  ['Pomegranate', 'granada'],
  ['Cat on the Roof', 'gato'],
  ['Bones and Feathers', 'hueso pluma'],
  ['Glass Castle', 'castillo cristalroto'],
  ['Seeds', 'semilla'],
  ['Thunder Road', 'rayo carretera'],
  ['Football in the Rain', 'balon lluvia'],
  ['Handcuffs', 'cadena'],
  ['Wedding Ring', 'anillo'],
  ['Traffic Lights', 'semaforo'],
  ['הכלב של השכן', 'perro'],
  ['ירח מעל הים', 'luna ola'],
  ['הרכבת האחרונה', 'tren'],
  ['פרחים בגשם', 'amapola rosa lluvia'],
  ['הדלת הפתוחה', 'puerta'],
  ['לב שבור', 'corazonroto'],
  ['שני חתולים', 'gato'],
  ['מכתב לאמא', 'carta'],
  ['הבית על ההר', 'casa montana'],
  ['אש קטנה', 'llama'],
  ['כוכבים נופלים', 'estrella cometa'],
  ['ציפור בכלוב', 'golondrina jaula'],
  ['גלים', 'ola'],
  ['עיניים עצומות', 'ojo'],
  ['כביש ארוך', 'carretera'],
  ['קפה שחור', 'taza'],
  ['רכבת לילה', 'tren luna'],
  ['שעון עצר', 'reloj'],
  ['מדבר לבן', 'dunas'],
  ['נעליים אדומות', 'zapato'],
];
const FAMILIES = 'metal rock synthwave pop hiphop latin house soul mundo ambient orquesta'.split(' ');
const base = songTraits(createDemo());

test('every name leads to a drawing that exists', () => {
  for (const id of NAMED_IDS) assert.ok(SYMBOLS[id], id);
});

test('at least 95 of 100 titles find what they name', () => {
  const missed = TITLES.filter(([title, want]) => { const [first] = named(title); return want ? !want.split(' ').includes(first?.[0]) : first; });
  assert.ok(missed.length <= 5, missed.map(([t]) => t).join(' · '));
});

test('the literal cover shows it, and the sentence says so', () => {
  for (const [i, [title, want]] of TITLES.entries()) {
    const [first] = named(title);
    if (!want || !first) continue;
    const traits = { ...base, family: FAMILIES[i % FAMILIES.length], themes: themesOf(title) };
    const cover = mixedCover(traits, { sense: 'literal', seed: 100 + i, title });
    assert.equal(cover.mix.symbols[0], first[0], title);
    assert.match(whyOf(traits, cover.mix, title), new RegExp(`Dibuja «.+» porque el título dice «${first[1]}»`), title);
  }
});

test('a boat never stands on a planet, and a word inside another is not a name', () => {
  const traits = { ...base, family: 'ambient', themes: themesOf('Barco de papel') };
  for (let seed = 1; seed < 80; seed++) {
    const mix = mixFor(traits, { sense: 'literal', seed, title: 'Barco de papel' });
    assert.ok(!LAYOUTS[mix.layout][2].deep || ['marea', 'abismo', 'sobrenubes', 'plato'].includes(mix.layout), mix.layout);
    if (LAYOUTS[mix.layout][2].deep) assert.ok(MATERIALS.includes(mix.style), mix.style);
  }
  for (const title of ['Salir', 'Carton', 'Catálogo', 'Perdido', 'Solamente', 'Unsung']) assert.deepEqual(named(title), [], title);
});

test('two things in one title make one picture', () => {
  for (const [title, thing, place] of [['Barrio de arena', 'edificio', 'dunas'], ['Caballos en la niebla', 'caballo', 'pradera'], ['The Fox and the Snow', 'zorro', 'cordillera'], ['Candle in a Storm', 'vela', 'temporal'], ['הבית על ההר', 'casa', 'cordillera'], ['Lobos de ciudad', 'lobo', 'calle']]) {
    for (let seed = 1; seed < 12; seed++) {
      const traits = { ...base, family: FAMILIES[seed], themes: themesOf(title) };
      const { mix } = mixedCover(traits, { sense: 'literal', seed, title });
      assert.deepEqual([mix.symbols[0], mix.layout], [thing, place], title);
      assert.match(whyOf(traits, mix, title), /que también está en el título/);
    }
  }
});

test('the words weigh: one song and one plain title, three lyrics, three worlds', () => {
  const lyrics = {
    'marea barco': 'Dejé las llaves en la orilla\nel barco no quiso volver\nbarco de sal, barco sin puerto\nel mar no sabe de quién es',
    'calle tren': 'Subo al tren de medianoche\nla ciudad se queda atrás\ntren que corre, tren que tiembla\nla ciudad no duerme más',
    'espesura lobo': 'Un lobo canta en el bosque\nlas hojas saben quién soy\nel bosque dice que no\nlobo de niebla, lobo de invierno',
  };
  const shapes = new Set();
  for (const [want, words] of Object.entries(lyrics)) {
    const traits = { ...base, themes: themesOf('Canción 4', words), told: toldBy(words) };
    const { mix } = mixedCover(traits, { sense: 'literal', seed: 5, title: 'Canción 4' });
    assert.equal(`${mix.layout} ${mix.symbols[0]}`, want);
    assert.match(whyOf(traits, mix, 'Canción 4'), /porque la letra repite/);
    shapes.add(JSON.stringify(mixedCover(traits, { sense: 'abstracta', seed: 5, title: 'Canción 4' }).mix));
  }
  assert.equal(shapes.size, 3, 'also when the picture is only shapes');
  for (const title of ['Canción 4', 'Canción sin título', 'Untitled', 'Demo 2', 'Mi canción']) assert.deepEqual([named(title), themesOf(title)], [[], []], title);
});
