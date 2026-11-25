# WEBTALKER 1.7.0

Lector de voz para Chrome (Manifest V3, Side Panel). Lee una página completa, un texto seleccionado o un bloque elegido con el ratón, y puede traducirlo al idioma de salida elegido. No necesita cuentas ni claves API.

## Requisitos de comportamiento

- If the extension closes, the audio in progress stops.
- Selección del idioma de la interfaz desde la cabecera con banderas (ES, EN, FR, DE, IT, PT, ZH).
- Las voces que fallan o no arrancan en 5 segundos se sustituyen por otra disponible y, en último caso, por la voz predeterminada de Chrome. La lectura nunca se queda en silencio sin aviso.
- Priorización automática de la mejor voz natural/neuronal disponible para reducir el efecto robótico, con selector manual opcional.
- La traducción usa la Translator API integrada de Chrome (Chrome 138 o superior). No se envía el texto a servidores externos.
- El idioma de origen se detecta automáticamente y puede ser cualquiera de los que admite Chrome (por ejemplo, rumano), no solo los 7 idiomas de la interfaz. La traducción funciona en ambos sentidos y el texto exportado usa siempre el idioma de salida elegido.
- La exportación a `.txt` genera el documento en el idioma de traducción seleccionado cuando hay una traducción activa.
- Algunas voces masculinas/femeninas pueden no estar disponibles en todos los idiomas. Si el equipo no tiene una voz masculina/femenina para el idioma elegido, se usa la disponible y se muestra un aviso.
- La barra de progreso avanza de forma continua, incluso con voces que no emiten eventos por palabra, y la cuenta atrás desciende en tiempo real. La velocidad se calibra con la voz real y se ajusta a idiomas sin espacios (chino).
- Mientras se traduce o se prepara la voz, el reproductor muestra «Preparando…»/«Traduciendo…» y una barra animada, no «Leyendo…».

## Novedades de la versión 1.7.0

- Reorganizado el panel lateral: Guía rápida, idioma de salida, modo de lectura, reproductor, ajustes, voz y exportación.
- La guía rápida incluye el paso de elegir el idioma de salida antes de seleccionar el modo de lectura.
- Los ajustes de volumen y velocidad aparecen inmediatamente debajo de los controles del reproductor.
- Nuevas velocidades disponibles: 0.50x, 0.75x, 1x y 1.25x. Si se recupera una preferencia antigua incompatible, se establece 1x.
- Actualizados los textos de la guía en los siete idiomas de la interfaz.

## Novedades de la versión 1.5.0

- Resaltado dinámico de la frase que se está pronunciando, usando los eventos de palabra de `chrome.tts` y la API CSS Custom Highlight del navegador. Cuando el texto leído es una traducción y la frase no coincide literalmente con el texto original de la página, se mantiene el resaltado del párrafo como alternativa.
- Las preferencias se conservan entre aperturas mediante `chrome.storage.local`: idioma de salida, idioma de interfaz, voz y preferencia de voz, velocidad, volumen, silencio, tema y estado de la guía.
- El modo ZONA permanece seleccionado después de terminar una locución y reactiva automáticamente el selector para elegir otra zona sin volver a pulsar el botón.
- El selector de zonas sigue siendo cancelable con ESC y se desactiva al cambiar a Página o Selección.

## Novedades de la versión 1.3.2

- Parada inmediata de la locución al cerrar el panel lateral mediante `chrome.sidePanel.onClosed` (Chrome 142 o superior).
- Se conserva la desconexión del puerto como mecanismo alternativo.
- La parada cancela también los fragmentos de voz que permanecían en la cola de Chrome y desactiva el selector de zonas.
- Se repite la orden de parada brevemente para cubrir posibles llamadas de voz en tránsito durante el cierre.

## Novedades de la versión 1.3.1

- Corregida la traducción desde idiomas que no están en la interfaz (p. ej. una página en rumano): antes se confundía el origen con español y se leía el texto original sin traducir.
- Detección de idioma de origen compatible con todos los idiomas del traductor de Chrome y normalización de variantes (`ro-RO`, `zh-TW`, etc.).
- Selección de voz y exportación a `.txt` funcionan con cualquier idioma de origen y con el idioma de salida elegido.
- Si la traducción falla, se avisa en lugar de leer el texto original en silencio.

## Novedades de la versión 1.3.0

- Corregido el progreso: interpolación temporal entre eventos de voz, sin saltos ni bloqueos.
- Corregido el tiempo restante: cuenta atrás real, calibración automática de caracteres/segundo por voz e idioma.
- Estado «Preparando/Traduciendo» diferenciado del estado de lectura, con barra indeterminada.
- Al terminar, la barra queda al 100 % y se muestra «Lectura terminada».

## Limitaciones conocidas

- La descarga de audio no está incluida: Chrome no expone el audio de su motor de voz.
- La calidad de la voz depende de las voces instaladas en el equipo. Las voces de Google y voces Online requieren conexión.

### v1.7.0
- El modo ZONA ya no intercepta clics en enlaces, botones, menús, pestañas ni controles de formulario.
- Los clics sobre texto normal siguen seleccionando una zona para leer.
- El selector permanece activo después de las interacciones con elementos de la página.


## v1.7.0
- Añadido acceso circular de ayuda (?) en la cabecera.
- Nueva página `instructions.html` con guía completa en español, inglés, francés, alemán, italiano, portugués y chino.
- Las instrucciones se abren en una pestaña y seleccionan automáticamente el idioma de interfaz guardado; también permiten cambiarlo manualmente.
