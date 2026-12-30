// Factory settings of the two effects: «Nova Ampli» and «Nova Espacio», by genre. Written like the other sound lists.
const line = ([id, name, family, tags, set], trims) => [id, name, family, tags, [...Object.entries({ ...set, out: (set.out ?? 0) + (trims[id] ?? 0) })].map(([k, v]) => `${k}=${v}`).join(';')].join('|');

const M = 'Metal extremo', P = 'Metal y rock', S = 'Shoegaze y post', L = 'Pop y limpias', B = 'Bajos', X = 'Voces y sintes';
const AMP = [
  ['matadero', 'Matadero de Estocolmo', M, 'death metal, grindcore', { modelo: 'Crujido', pedal: 'Motosierra', push: 0.85, pushTone: 0.6, drive: 0.35, caja: '4×12 cerrada', gate: 0.55, twin: 1, low: 2, power: 0.4 }],
  ['trinchera', 'Trinchera', M, 'death metal, brutal', { modelo: 'Metal moderno', pedal: 'Empuje verde', push: 0.12, pushLevel: 9, drive: 0.62, low: 3, mid: -3, high: 2, presence: 2, caja: '4×12 cerrada', gate: 0.65, twin: 1 }],
  ['bosque-negro', 'Bosque negro', M, 'black metal', { modelo: 'Alta ganancia', drive: 0.55, low: -8, mid: 2, high: 6, presence: 5, caja: '1×12 pequeña', mic: 0.85, twin: 1, room: 0.28, roomType: 'Catedral', roomSize: 3.4, roomTone: 0.7, far: 0.3 }],
  ['ventisca', 'Ventisca atmosférica', M, 'black metal, blackgaze', { modelo: 'Alta ganancia', drive: 0.5, low: -4, mid: 1, high: 3, caja: '4×12 vieja', mic: 0.6, twin: 1, echo: 0.24, echoTime: '1/8.', room: 0.5, roomType: 'Catedral', roomSize: 5.5, roomTone: 0.6 }],
  ['precision', 'Precisión de ocho cuerdas', M, 'djent, progresivo', { modelo: 'Metal moderno', pedal: 'Empuje verde', push: 0.08, pushTone: 0.7, pushLevel: 11, drive: 0.5, low: 1, mid: 2, high: 1, presence: 3, caja: '4×12 cerrada', mic: 0.62, gate: 0.8, twin: 1 }],
  ['abismo', 'Parón del abismo', M, 'deathcore, slam', { modelo: 'Metal moderno', pedal: 'Empuje verde', push: 0.2, pushLevel: 8, drive: 0.72, low: 5, mid: -5, high: 3, caja: '4×12 cerrada', gate: 0.75, twin: 1, power: 0.5 }],
  ['losa', 'Losa de doom', M, 'doom, sludge', { modelo: 'Crujido', pedal: 'Fuzz', push: 0.5, pushTone: 0.35, drive: 0.7, low: 6, mid: 1, high: -3, caja: '4×12 vieja', mic: 0.3, twin: 0.8, far: 0.35, power: 0.7 }],
  ['thrash', 'Mano derecha de thrash', P, 'thrash, ochentas', { modelo: 'Alta ganancia', pedal: 'Empuje verde', push: 0.2, pushLevel: 6, drive: 0.5, low: 2, mid: -6, high: 4, presence: 2, caja: '4×12 cerrada', gate: 0.55, twin: 1 }],
  ['metalcore', 'Estribillo de metalcore', P, 'metalcore, post-hardcore', { modelo: 'Metal moderno', pedal: 'Empuje verde', push: 0.1, pushLevel: 7, drive: 0.48, mid: 1, high: 1, presence: 1, caja: '4×12 vieja', mic: 0.6, gate: 0.5, twin: 1, room: 0.06 }],
  ['solista', 'Solista que llora', P, 'solo, lead', { modelo: 'Alta ganancia', pedal: 'Empuje verde', push: 0.35, pushLevel: 5, drive: 0.6, mid: 4, high: -1, caja: '4×12 vieja', echo: 0.32, echoTime: '1/4', echoBack: 0.3, room: 0.22, roomType: 'Placa', roomSize: 2.4, gate: 0.3 }],
  ['britanico', 'Riff británico', P, 'rock, clásico', { modelo: 'Crujido', drive: 0.6, mid: 3, presence: 2, caja: '4×12 vieja', room: 0.08, twin: 0.5, power: 0.5 }],
  ['garaje', 'Garaje con humedad', P, 'garage, punk', { modelo: 'Crujido', pedal: 'Fuzz', push: 0.25, pushTone: 0.6, drive: 0.4, high: 2, caja: '1×12 pequeña', far: 0.4, room: 0.12 }],
  ['terciopelo', 'Muro de terciopelo', S, 'shoegaze', { modelo: 'Crujido', pedal: 'Fuzz', push: 0.45, pushTone: 0.5, drive: 0.5, high: -2, caja: '2×12 abierta', moveType: 'Palanca', move: 0.32, moveRate: 0.7, twin: 0.9, room: 0.6, roomType: 'Catedral', roomSize: 5 }],
  ['marea', 'Marea de post-rock', S, 'post-rock, post-metal', { modelo: 'Limpio', drive: 0.55, high: 1, caja: '2×12 abierta', echo: 0.45, echoTime: '1/8.', echoBack: 0.55, room: 0.5, roomType: 'Abismo', roomSize: 6, twin: 0.5 }],
  ['cordillera', 'Cordillera', S, 'post-metal', { modelo: 'Alta ganancia', drive: 0.45, low: 3, mid: 1, high: -1, caja: '4×12 vieja', mic: 0.4, twin: 1, echo: 0.18, echoTime: '1/4', room: 0.42, roomType: 'Catedral', roomSize: 5 }],
  ['cristal', 'Limpia de cristal', L, 'pop, limpia', { modelo: 'Limpio', pedal: 'Compresor', push: 0.55, drive: 0.15, low: -3, high: 4, presence: 2, caja: '2×12 abierta', twin: 0.7, moveType: 'Coro', move: 0.3, moveRate: 0.7, room: 0.12, roomType: 'Placa' }],
  ['ciudad', 'City pop de noche', L, 'city pop, funk', { modelo: 'Limpio', pedal: 'Compresor', push: 0.7, drive: 0.1, low: -5, high: 5, caja: '2×12 abierta', moveType: 'Coro', move: 0.55, moveRate: 0.9, room: 0.14, roomType: 'Placa', roomSize: 1.5 }],
  ['bachata', 'Requinto de bachata', L, 'bachata, latina', { modelo: 'Limpio', pedal: 'Compresor', push: 0.45, drive: 0.12, low: -4, mid: 1, high: 4, caja: '2×12 abierta', moveType: 'Coro', move: 0.4, moveRate: 0.6, echo: 0.2, echoTime: '1/8', room: 0.16, roomType: 'Placa' }],
  ['cuarto', 'Cuarto de lluvia', L, 'lo-fi, indie', { modelo: 'Limpio', drive: 0.45, high: -5, caja: '1×12 pequeña', mic: 0.25, moveType: 'Palanca', move: 0.12, moveRate: 0.5, room: 0.14 }],
  ['desierto', 'Trémolo de carretera', L, 'surf, western', { modelo: 'Limpio', drive: 0.35, high: 2, caja: '2×12 abierta', moveType: 'Trémolo', move: 0.6, moveRate: 5.5, room: 0.34, roomType: 'Placa', roomSize: 2.6 }],
  ['bajo-pua', 'Bajo con dientes', B, 'metal, rock', { modelo: 'Bajo', pedal: 'Empuje verde', push: 0.4, pushTone: 0.7, drive: 0.62, low: 3, mid: 1, high: 4, caja: '8×10 de bajo', mic: 0.75, power: 0.6 }],
  ['bajo-grua', 'Bajo de grúa', B, 'death metal, sludge', { modelo: 'Bajo', pedal: 'Fuzz', push: 0.5, pushTone: 0.7, drive: 0.6, low: 5, mid: -2, high: 3, caja: '8×10 de bajo', power: 0.7, mix: 0.75 }],
  ['bajo-dedos', 'Bajo de estudio', B, 'pop, soul, R&B', { modelo: 'Bajo', pedal: 'Compresor', push: 0.6, drive: 0.25, low: 2, caja: '8×10 de bajo', mic: 0.4 }],
  ['voz-radio', 'Voz por radio robada', X, 'voz, industrial', { modelo: 'Crujido', drive: 0.45, low: -9, mid: 6, high: 2, caja: '1×12 pequeña', mic: 0.8, mix: 0.8 }],
  ['grito', 'Grito con cuerpo', X, 'voz, screamo', { modelo: 'Crujido', drive: 0.2, mid: 2, high: 2, caja: 'Sin caja', twin: 0.4, room: 0.1, roomType: 'Placa', mix: 0.55 }],
  ['sinte-quemado', 'Sinte quemado', X, 'darksynth, phonk', { modelo: 'Alta ganancia', drive: 0.3, low: 3, high: 1, caja: 'Sin caja', twin: 0.5, mix: 0.7 }],
  ['bateria-rota', 'Batería por el ampli', X, 'industrial, garage', { modelo: 'Crujido', drive: 0.35, low: 2, caja: '4×12 vieja', far: 0.5, mix: 0.45 }],
];

const A = 'Shoegaze y ambiente', V = 'Voces', D = 'Metal y cine', E = 'Ecos', T = 'Baterías y mezcla';
const SPACE = [
  ['nube', 'Nube sin suelo', A, 'shoegaze, blackgaze', { echo: 0.2, room: 0.8, roomType: 'Catedral', roomSize: 7, shine: 0.35, shineBack: 0.5, arm: 0.25, wide: 0.4, mix: 0.6 }],
  ['al-reves', 'Cola que llega antes', A, 'shoegaze, dream pop', { echo: 0, room: 1, roomType: 'Al revés', roomSize: 3, arm: 0.3, armRate: 0.8, mix: 0.62 }],
  ['palanca', 'Palanca en la mano', A, 'shoegaze', { arm: 0.6, armRate: 0.9, echo: 0, room: 0.4, roomType: 'Catedral', roomSize: 4, warm: 0.2, mix: 0.75 }],
  ['aurora', 'Aurora', A, 'ambient, black atmosférico', { echo: 0.15, room: 0.9, roomType: 'Abismo', roomSize: 12, roomTone: 0.8, shine: 0.6, shineBack: 0.7, mix: 0.6 }],
  ['quintas', 'Vidriera de quintas', A, 'ambient, cine', { echo: 0.2, room: 0.8, roomType: 'Catedral', roomSize: 8, shineType: 'Quinta arriba', shine: 0.5, shineBack: 0.55, mix: 0.55 }],
  ['hielo', 'Hielo quieto', A, 'ambient, drone', { congelar: 'Sí', room: 1, roomType: 'Abismo', roomSize: 20, mix: 0.7 }],
  ['cassette', 'Casete bajo la lluvia', A, 'lo-fi, indie', { echo: 0.25, echoTime: '1/8', echoWow: 0.9, echoTone: 0.3, room: 0.3, roomType: 'Sala', roomSize: 1.4, warm: 0.5, warmTone: 0.3, arm: 0.12, mix: 0.6 }],
  ['voz-pop', 'Voz de estribillo', V, 'pop', { echo: 0.22, echoTime: '1/4', echoBack: 0.25, room: 0.42, roomType: 'Placa', roomSize: 1.8, roomWait: 38, duck: 0.6, low: 280, mix: 0.36 }],
  ['voz-intima', 'Voz al oído', V, 'alt-pop, R&B', { echo: 0, room: 0.4, roomType: 'Sala', roomSize: 0.8, roomWait: 14, wide: 0.25, low: 240, mix: 0.3 }],
  ['voz-urbana', 'Voz de reguetón', V, 'reggaetón, trap', { echo: 0.3, echoTime: '1/8.', echoBack: 0.3, echoTone: 0.45, room: 0.25, roomType: 'Placa', roomSize: 1.3, duck: 0.75, low: 320, mix: 0.36 }],
  ['voz-balada', 'Voz de balada', V, 'balada', { echo: 0.12, echoTime: '1/2', room: 0.6, roomType: 'Placa', roomSize: 3.2, roomWait: 60, duck: 0.4, low: 220, mix: 0.4 }],
  ['voz-cripta', 'Grito en la cripta', V, 'black metal, post-metal', { echo: 0.25, echoTime: '1/8.', room: 0.8, roomType: 'Catedral', roomSize: 5.5, warm: 0.4, warmType: 'Duro', low: 260, mix: 0.5 }],
  ['coro-angel', 'Coro con alas', V, 'pop, cine', { echo: 0, room: 0.7, roomType: 'Catedral', roomSize: 5, shine: 0.4, wide: 0.5, low: 260, mix: 0.45 }],
  ['tremolo-negro', 'Valle del trémolo', D, 'black metal', { echo: 0.12, room: 0.6, roomType: 'Catedral', roomSize: 4.2, roomTone: 0.65, low: 300, mix: 0.4 }],
  ['cordillera', 'Cordillera', D, 'post-metal, cine', { echo: 0.25, echoTime: '1/4.', room: 0.8, roomType: 'Abismo', roomSize: 9, low: 180, mix: 0.48 }],
  ['orquesta', 'Sala de orquesta', D, 'cine, sinfónico', { echo: 0, room: 0.6, roomType: 'Catedral', roomSize: 2.8, roomWait: 24, roomTone: 0.45, low: 60, mix: 0.35 }],
  ['amenaza', 'Algo debajo', D, 'cine, terror', { echo: 0, room: 0.9, roomType: 'Abismo', roomSize: 10, roomTone: 0.2, shineType: 'Octava abajo', shine: 0.7, shineBack: 0.5, low: 30, mix: 0.55 }],
  ['ping-negro', 'Eco a corcheas con puntillo', E, 'post-rock, pop', { echo: 0.6, echoTime: '1/8.', echoBack: 0.45, echoTone: 0.6, room: 0.12, roomType: 'Placa', mix: 0.42 }],
  ['cinta-dub', 'Cinta dub', E, 'dub, reggae', { echo: 0.8, echoTime: '1/4.', echoBack: 0.75, echoTone: 0.3, echoWow: 0.6, warm: 0.35, room: 0.15, mix: 0.45 }],
  ['tresillos', 'Eco a tresillos', E, 'trap, trance', { echo: 0.55, echoTime: '1/8t', echoBack: 0.5, room: 0.15, roomType: 'Placa', duck: 0.5, mix: 0.4 }],
  ['slap', 'Rebote corto', E, 'rockabilly, indie', { echo: 0.6, echoTime: '1/16', echoBack: 0.08, echoWow: 0.3, warm: 0.3, room: 0, mix: 0.4 }],
  ['neon', 'Placa de neón', T, 'synthwave', { echo: 0, room: 0.7, roomType: 'Placa', roomSize: 2, roomTone: 0.7, wide: 0.3, mix: 0.36 }],
  ['caja-grande', 'Caja enorme', T, 'rock, metalcore', { echo: 0, room: 0.7, roomType: 'Sala', roomSize: 1.1, low: 160, warm: 0.3, warmType: 'Válvula', mix: 0.34 }],
  ['pegamento', 'Pegamento de cinta', T, 'mezcla', { echo: 0, room: 0.1, roomType: 'Sala', roomSize: 0.6, warm: 0.45, low: 20, mix: 0.5 }],
  ['ancho', 'Más ancho que la pared', T, 'pop, sintes', { echo: 0, room: 0.08, wide: 0.8, wideRate: 0.4, low: 180, mix: 0.6 }],
];
export const ampSounds = (trims = {}) => AMP.map((x) => line(x, trims));
export const spaceSounds = (trims = {}) => SPACE.map((x) => line(x, trims));
