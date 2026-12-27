// The chapters in reading order and the parts that hold them.
import { START } from './chapters-start.js';
import { WRITE } from './chapters-write.js';
import { SOUND } from './chapters-sound.js';
import { BRING, CREATE, FINISH, RECORD } from './chapters-finish.js';

export const PARTS_OF_MANUAL = [
  { id: 'primeros', title: 'Primeros pasos', desc: 'De cero a tu primera canción.' },
  { id: 'escribir', title: 'Escribir música', desc: 'Ritmos, melodías, acordes, letra y arreglo.' },
  { id: 'sonidos', title: 'Sonidos e instrumentos', desc: 'Cada instrumento, la batería y tus propios sonidos.' },
  { id: 'grabar', title: 'Grabar y tocar', desc: 'Voz, guitarra, tomas y teclado MIDI.' },
  { id: 'crear', title: 'Crear con ayuda', desc: 'Que la app proponga y tú decidas.' },
  { id: 'traer', title: 'Traer y convertir', desc: 'Proyectos de otros programas, MIDI y audio.' },
  { id: 'terminar', title: 'Mezclar y terminar', desc: 'Equilibrio, volumen, exportar y no perder nada.' },
];

export const CHAPTERS = [...START, ...WRITE, ...SOUND, ...RECORD, ...CREATE, ...BRING, ...FINISH];
