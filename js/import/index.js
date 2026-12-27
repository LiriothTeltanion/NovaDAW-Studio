// One door for the projects of other programs.
import { ImportError, MAX_FILE } from './neutral.js';
import { parseCpr } from './cpr.js';
import { parseFlp } from './flp.js';

/** Read a project by what it is inside, not by its extension. Any problem comes out as a clear message. */
export function parseProject(bytes) {
  if (bytes.length > MAX_FILE) throw new ImportError('Ese proyecto pesa más de 64 MB. Guárdalo sin los audios dentro y vuelve a probar.');
  const mark = String.fromCharCode(...bytes.subarray(0, 4));
  try {
    if (mark === 'FLhd') return parseFlp(bytes);
    if (mark === 'RIFF' || mark === 'RIF2') return parseCpr(bytes);
  } catch (err) {
    if (err instanceof ImportError) throw err;
    throw new ImportError('Ese proyecto tiene una parte que no sé leer o está dañado. No se abrió nada.');
  }
  if (mark.startsWith('PK')) throw new ImportError('Eso es un .zip: descomprímelo y abre el .flp que lleva dentro.');
  throw new ImportError('Ese archivo no es un proyecto de FL Studio ni de Cubase, o está dañado.');
}
