// Names of the choices of «Nova Sintes». They are the same words, in the same order, as in native/nova-vst/synth.cpp;
// tests/plugins.test.js compares both.
export const ENGINE_NAMES = { subtractive: 'Clásico', neon: 'Neón', grave: 'Grave', prisma: 'Prisma', pliegue: 'Pliegue', madera: 'Madera', niebla: 'Niebla', operador: 'Operador', pluck: 'Cuerda', guitar: 'Válvula' };
const WAVES = ['Seno', 'Triángulo', 'Sierra', 'Cuadrada'];
const SHAPES = [...WAVES, 'Azar', 'Escalones'];
export const pluginOptions = {
  motor: Object.values(ENGINE_NAMES), wave: WAVES, wave2: WAVES, table: ['Sierra', 'Hueco', 'Voz', 'Metal', 'Digital', 'Tubos'],
  material: ['Marimba', 'Vibráfono', 'Kalimba', 'Pailas', 'Vidrio', 'Campana', 'Balafón'], cloud: ['Coro', 'Cuerdas', 'Cristal', 'Abismo', 'Aire'], fmWave: SHAPES.slice(0, 5),
  filter: ['Limpio', 'Escalera', 'Ácido', 'Vocal', 'Fase'], filterType: ['Paso bajo', 'Paso alto', 'Paso banda'], lfoWave: SHAPES, lfoTarget: ['Tono', 'Corte', 'Volumen', 'Lados'], lfo2Wave: SHAPES,
  solo: ['No', 'Sí'], warmType: ['Cinta', 'Válvula', 'Duro'], echoTime: ['1/16', '1/8', '1/8.', '1/4', '1/4.', '1/2'], roomType: ['Sala', 'Placa', 'Catedral', 'Abismo', 'Inversa'],
};
