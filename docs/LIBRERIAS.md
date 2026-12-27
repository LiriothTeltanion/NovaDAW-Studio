# Instrumentos grabados

Los 47 instrumentos de la Sonoteca y las baterías grabadas salen de librerías publicadas como **CC0 (dominio público)**: se pueden usar en cualquier canción, también comercial, sin pedir permiso ni citar a nadie. Aun así, aquí están sus autores.

| Librería | Autor | Qué aporta |
|---|---|---|
| VSCO 2 Community Edition | Versilian Studios | Cuerdas, maderas, metales, arpa y percusión de orquesta |
| Versilian Community Sample Library (VCSL) | Versilian Studios | Pianos, órgano, láminas, instrumentos del mundo y percusión |
| Bibliotecas CC0 de Karoryfer | Karoryfer Samples | Guitarras, bajos, chelo, saxos y baterías con varios micrófonos |

Cada instrumento guarda su procedencia en `library/<instrumento>/entry.json`, campo `credit`.

## Dos calidades

- **Ligera** (`library/`): Opus, 273 MB en total. Es la que usa la web. Solo se descargan las notas que toca tu canción.
- **Estudio** (`library-hq/`): FLAC de 24 bits sin pérdida, con más fuerzas y más tomas por nota. No está en Git por su tamaño. Se genera con `node scripts/build-library.mjs <carpeta de las librerías> --studio` y la app local la usa sola si existe. Se apaga en Ajustes › Sonido.

## Tus propias librerías

Carpeta › «Traer mis sonidos» acepta cualquier librería SFZ o una carpeta de grabaciones con la nota en el nombre (`Flauta_C4_mf.wav`). Se copian a tu navegador y no salen de tu equipo.

Las librerías de Kontakt, Omnisphere o Superior Drummer usan formatos cerrados y licencias propias: Nova DAW no las abre ni las copia. Si tienes esos plugins instalados, suenan como VST en la app local.
