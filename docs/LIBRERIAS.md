# Instrumentos grabados

Los instrumentos y baterías grabados de la Sonoteca salen de librerías libres. Casi todas son **CC0 (dominio público)**: se pueden usar en cualquier canción, también comercial, sin pedir permiso ni citar a nadie. Dos baterías de metal son **CC BY 4.0**: también valen para canciones comerciales, y quien vuelva a repartir sus grabaciones tiene que nombrar a sus autores, como se hace aquí.

| Librería | Autor | Qué aporta |
|---|---|---|
| VSCO 2 Community Edition | Versilian Studios | Cuerdas, maderas, metales, arpa y percusión de orquesta |
| Versilian Community Sample Library (VCSL) | Versilian Studios | Pianos, órgano, láminas, instrumentos del mundo y percusión |
| Bibliotecas CC0 de Karoryfer | Karoryfer Samples | Guitarras, bajos, chelo, saxos y baterías con varios micrófonos |

### Baterías de metal

| Batería en la app | Librería | Autores | Licencia | Cambios |
|---|---|---|---|---|
| Forja | [MuldjordKit](https://drumgizmo.org/wiki/doku.php?id=kits:muldjordkit) | Lars Muldjord y DrumGizmo | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) | Se eligieron golpes, se mezclaron los micrófonos en cerca, aire y sala, y se comprimieron |
| Cripta | [CrocellKit](https://drumgizmo.org/wiki/doku.php?id=kits:crocellkit) | Crocell y DrumGizmo | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es) | Los mismos |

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

## El oído que entiende tu voz

«Cantar» y «Tararear y crear música» usan [SwiftF0](https://github.com/lars76/swift-f0), una red neuronal de 135 KB de Lars Nieradzik (licencia MIT, en `models/swift-f0/LICENSE`). La app la ejecuta con su propio código dentro del navegador: tu voz no sale de tu equipo.

## Las canciones de Nova

Las canciones de `songs/` se compusieron para esta app: letra e instrucciones propias, música y voz generadas en un equipo local con ACE-Step 1.5 (licencia MIT) y pistas separadas con Demucs (MIT). Las voces son sintéticas y no imitan a ninguna persona. Se empaquetan con `node scripts/build-songs.mjs <pedidos.json>`; las carátulas las dibuja la propia app.
