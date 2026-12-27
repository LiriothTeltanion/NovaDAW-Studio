# Grabar una voz o un instrumento

Nova DAW 0.4.0 · 27-12-2026

La pestaña **Grabar** ofrece dos formas de empezar. Con **Importar audio** puedes practicar el montaje de tomas sin abrir el micrófono. Para hacer una grabación nueva, abre la aplicación en el servidor local o en un origen seguro y concede el permiso de entrada cuando el navegador lo solicite.

## Preparar la entrada

1. Conecta tus auriculares y selecciona una pista de audio. En **Grabar**, pulsa **Activar el micrófono**.
2. En **Dispositivo** elige tu interfaz. Selecciona **Entrada 1**, **Entrada 2** o **Las dos (estéreo)** según la conexión que uses.
3. Prueba el pasaje más fuerte y ajusta la ganancia para que el medidor se mantenga fuera del rojo. Si ya escuchas la entrada desde la propia interfaz, deja desactivada la monitorización del navegador para evitar una señal duplicada.
4. Comprueba el destino en **En la pista**. Configura una cuenta de uno o dos compases si necesitas prepararte.

## Si no estabas grabando

Con el micrófono abierto, la app recuerda el último minuto. Pulsa **Rescatar lo que acabo de cantar** y aparecerá como una toma. Si la canción sonaba, la toma vuelve al compás en el que cantaste. Si no, se coloca en el cursor.

Ese minuto vive solo en la memoria. Se olvida al cerrar el micrófono o al desmarcar **Guardar siempre el último minuto**.

## Elegir una toma

- **Grabar desde el compás** empieza en el cursor. Pulsa **Terminar y guardar** cuando acabes.
- Para repetir una sección, coloca el cursor dentro de ella y elige **Solo** con su nombre.
- Para grabar varias vueltas sin detenerte, ajusta el bucle en la regla y pulsa **En vueltas**. Cada vuelta queda como una toma distinta del mismo clip. Una última vuelta muy corta se conserva y se da preferencia a una vuelta más completa.

Selecciona el clip y elige la toma que quieres oír. Si hay varias, arrastra sobre los tramos de cada una para combinarlas. Las uniones llevan pequeños fundidos. Al cortar un clip se conserva la selección de sus tramos.

## Llevarse la canción

Usa **Ctrl + S** para guardar el archivo `.novadaw` con la canción y sus tomas. Ábrelo en otro perfil para comprobar la copia antes de borrar datos del navegador. Un proyecto JSON por sí solo contiene ajustes y referencias a las tomas locales. El archivo de comparación del mezclador se queda en el navegador original.

Si algo queda adelantado o retrasado, prueba primero con una toma corta y revisa **Compensar retraso**. El resultado depende del navegador, la interfaz y el dispositivo de salida.
