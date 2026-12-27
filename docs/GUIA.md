# Tu primera sesión en Nova DAW

Versión 0.3.0 · 27-12-2026 · Interfaz en español

Ejecuta `npm start` desde la carpeta del proyecto. Abre la dirección que aparece en la terminal. La aplicación usa módulos JavaScript, por lo que el archivo de desarrollo `index.html` necesita el servidor. La edición empaquetada en un solo HTML lleva los recursos dentro.

## Del primer patrón al arreglo

Elige un estilo en **Empezar** y explora el arreglo con **Ver todo**. La barra superior alterna entre el patrón activo y la canción. **Espacio** reproduce o detiene. **Ctrl + K** busca una orden y **Ctrl + Z** deshace la última edición.

1. En **Canales**, selecciona una pista de batería y modifica la intensidad, probabilidad, tiempo, tono o panorama de sus golpes. El mismo paso de la canción conserva su decisión de probabilidad al exportar.
2. En **Piano roll**, selecciona notas y abre **Retocar**. Prueba a cuantizar, arpegiar, trocear o rasguear. Revisa el borrador antes de aplicar. **Lo que acabo de tocar** recupera las notas recientes de esta sesión.
3. En el arreglo, activa **Acordes**. Haz doble clic para poner uno o prueba una progresión desde el carril. El menú de una pista melódica permite escribir los acordes o seguir sus cambios.
4. Abre **Curvas**, selecciona el parámetro y coloca puntos en la línea de tiempo. El carril del patrón tiene prioridad mientras su clip está activo. Para grabar un movimiento, activa **Grabar mandos**, reproduce la canción y mueve el control. Al parar, revisa y deshaz la pasada si hace falta.
5. Arrastra un MIDI al arreglo o elige **Traer un archivo MIDI**. Revisa los instrumentos, el tempo y los marcadores antes de abrir una canción nueva o añadir pistas a la actual. El proyecto usa un tempo y compás 4/4.

## Acordes para tu melodía

En el carril **Acordes** del arreglo, el botón con forma de nota abre **Acordes desde mi melodía**. Elige la pista y el tramo, escucha las tres propuestas y pon una en el carril. Desde su menú puedes escribirla después en una pista.

## Audio y mezcla

Puedes [grabar varias tomas o importar un archivo](GRABAR_TU_VOZ.md). Si el clip debe adaptarse al tempo, indica el tempo original y activa el seguimiento de la canción. Prueba primero un fragmento corto, sobre todo al alejarte mucho del tempo inicial. El cambio de duración se calcula en segundo plano.

- **Pasar a audio** imprime la pista, la sección o el bucle. **Volver a las notas** recupera la original y conserva los clips impresos silenciados. Si imprimes la señal limpia, revisa las automatizaciones de mezcla de la pista original.
- **Mezclador → Grupos** crea un bus a partir de una familia de pistas o una selección propia. El botón **EQ** de cada canal abre los controles de tono, dinámica y enrutamiento. Arrastra una banda o ajusta su frecuencia y ganancia con el teclado. El agache permite bajar el canal cuando suena otra pista.
- **Cargar referencia** conserva el archivo en este navegador. **Igualar volumen** mide hasta cuatro compases de la mezcla y baja la señal más fuerte para comparar. Mono, atenuación y solo graves afectan a la escucha. Pulsa el indicador superior para volver a la mezcla.
- **Abrir en Cubase, Studio One o Bitwig**, dentro de Exportar, crea un archivo DAWproject. En Cubase crea antes un proyecto vacío con el mismo tempo y ve a **Archivo > Importar > DAWproject**. Cada pista llega como audio, y sus notas en otra pista silenciada.
- **Exportar** permite obtener la mezcla, el MIDI, las pistas o un paquete para otro editor. Las pistas con procesamiento de grupo no lineal salen juntas para conservar el efecto. Los archivos de las pistas se generan antes del máster y pueden incluir canales silenciados en el mezclador. Comprueba el contenido antes de compartirlo.

## Copias y funciones opcionales

El autoguardado se asocia al navegador y a la dirección de la aplicación. **Ctrl + S** genera una copia portátil con las tomas. La pantalla de versiones permite volver atrás. **Comparar** muestra qué cambió y deja oír las dos versiones con el mismo volumen. Evita editar simultáneamente la misma canción desde dos pestañas.

Los motores opcionales requieren instalación y configuración local aparte. El editor, los instrumentos internos y la exportación funcionan sin ellos. El servidor lee `nova-engines.json` si existe. Mantén este archivo fuera de Git. Para ejecutar Demucs en GPU configura `stems.gpuLock` o la variable `NOVA_GPU_LOCK` con la ruta compartida de `NOVA_GPU.lock` en una carpeta existente. Un bloqueo ocupado detiene el intento. El dispositivo por defecto es CPU.
