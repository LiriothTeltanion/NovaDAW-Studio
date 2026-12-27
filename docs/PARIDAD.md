# Continuidad de proyectos y funciones

Nova DAW 0.4.0 · 27-12-2026

La versión de la aplicación es 0.4.0 y el formato de proyecto es 3. La importación reconoce los formatos 1 y 2. Conserva la copia original y guarda una nueva versión portátil tras comprobar la canción.

| Función anterior | Dónde encontrarla ahora | Qué comprobar |
| --- | --- | --- |
| Orden de patrones y reproducción por canción | Arreglo y selector Patrón / Canción | Los clips indican qué patrón suena en cada pista y cuánto dura. |
| Generador por estilo o texto | Empezar | Revisa estilo, tonalidad, modo y tempo antes de aplicar una idea. |
| Piano roll, batería e instrumentos de cuerda | Canales, Piano roll y Sonido | Los detalles de paso son opcionales. Un paso antiguo mantiene su intensidad y repeticiones. |
| Voz sintética, sílabas y letra | Sonido y Letra | Conserva los parámetros de voz y comprueba la distribución de las sílabas. |
| Grabación, cuenta previa y tomas | Grabar y editor de clip | El archivo JSON necesita sus tomas locales. Guarda el paquete portátil para trasladarlas. |
| Automatización por patrón | Automatización | El patrón conserva la prioridad sobre la curva de canción mientras su clip está activo. |
| EQ, compresión y agache | Mezclador y EQ | Las frecuencias de pista iniciales son 120, 1200 y 6000 Hz. Las nuevas bandas y los cortes permanecen neutros. El agache predeterminado responde a los bombos. |
| Efectos, envíos y máster | Sonido y Mezclador | Una pista sin grupo sigue yendo al máster. El modo rápido conserva la compresión de un mando. |
| WAV de 16 o 24 bits y pistas | Exportar | Las pistas salen antes del máster. La referencia de escucha no se incluye. |
| Guardado, versiones y deshacer | Menú de canción y estado de guardado | Verifica las tomas al reabrir. La biblioteca pertenece al perfil y al origen del navegador. |
| Aplicación instalable | Servidor local, manifiesto y caché | El navegador decide si permite la instalación. El arranque automático depende del sistema local. |

## Comprobado con canciones de la 0.2.0

Dos proyectos reales de la 0.2.0 se abrieron desde **Abrir** en un navegador limpio. Cada uno conservó sus 469 notas, sus 129 sílabas, el tempo, la tonalidad y los 32 compases. De sus 12 pistas pasaron 10. Las otras dos, **Audio 1** y **Audio 2**, estaban vacías. Puedes añadirlas desde **Añadir pista**. Las canciones no están en el repositorio.

Las pruebas automáticas verifican importación, normalización, edición, enrutamiento y empaquetado. La captura física, la latencia de la interfaz y la calidad subjetiva del ajuste de tempo requieren una sesión de escucha.
