# Instrumentos grabados

Los 48 instrumentos y baterías grabados de la Sonoteca salen de librerías publicadas como **CC0 (dominio público)**: se pueden usar en cualquier canción, también comercial, sin pedir permiso ni citar a nadie. Aun así, aquí están sus autores.

| Librería | Autor | Qué aporta |
|---|---|---|
| VSCO 2 Community Edition | Versilian Studios | Cuerdas, maderas, metales, arpa y percusión de orquesta |
| Versilian Community Sample Library (VCSL) | Versilian Studios | Pianos, órgano, láminas, instrumentos del mundo y percusión |
| Bibliotecas CC0 de Karoryfer | Karoryfer Samples | Guitarras, bajos, chelo, saxos y baterías con varios micrófonos |

### Palmadas y chasquidos

| Pieza | Fuente | Autor | Licencia |
|---|---|---|---|
| Palmas en grupo, palmada sola | VCSL, carpeta «Claps» | Versilian Studios | CC0 1.0 |
| Palmada con aire, con los dedos, chasquidos | Body Percussion | Karoryfer Samples | CC0 |
| Palmadas en capas | Frankensnare, carpeta «xtra_claps» | Karoryfer Samples | CC0 1.0 |

### Salas que nadie grabó

«Rock oxidado», «Salvaje», la percusión latina y las palmadas se grabaron sin micrófonos de sala. Para ellas la app calcula una **Sala simulada**: los rebotes de una habitación de 7,4 × 5,8 × 3,3 m y su cola, a partir de los micros que sí hay (`js/library/room.js`). No usa grabaciones de ningún lugar y en la app siempre lleva ese nombre.

Cada instrumento guarda su procedencia en `library/<instrumento>/entry.json`, campo `credit`.

## Dos calidades

- **Ligera** (`library/`): Opus, 273 MB en total. Es la que usa la web. Solo se descargan las notas que toca tu canción.
- **Estudio** (`library-hq/`): FLAC de 24 bits sin pérdida, con más fuerzas y más tomas por nota. No está en Git por su tamaño. Se genera con `node scripts/build-library.mjs <carpeta de las librerías> --studio` y la app local la usa sola si existe. Se apaga en Ajustes › Sonido.

## Tus propias librerías

Carpeta › «Traer mis sonidos» acepta cualquier librería SFZ o una carpeta de grabaciones con la nota en el nombre (`Flauta_C4_mf.wav`). Se copian a tu navegador y no salen de tu equipo.

Las librerías de Kontakt, Omnisphere o Superior Drummer usan formatos cerrados y licencias propias: Nova DAW no las abre ni las copia. Si tienes esos plugins instalados, suenan como VST en la app local.
