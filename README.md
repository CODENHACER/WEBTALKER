# WEBTALKER 1.7.5

Lector de voz para Chrome (Manifest V3, Side Panel). Lee una página completa, un texto seleccionado o un bloque elegido con el ratón, y puede traducirlo al idioma de salida elegido. La activación de la prueba gratuita y de la licencia se gestiona mediante ExtensionPay. El contenido de las páginas se procesa localmente en el navegador; la integración de licencias requiere conexión a Internet.

## Requisitos de comportamiento

- If the extension closes, the audio in progress stops.
- Selección del idioma de la interfaz desde la cabecera con banderas (ES, EN, FR, DE, IT, PT, ZH, RO, JA).
- Las voces que fallan o no arrancan en 5 segundos se sustituyen por otra disponible y, en último caso, por la voz predeterminada de Chrome. La lectura nunca se queda en silencio sin aviso.
- Priorización automática de la mejor voz natural/neuronal disponible para reducir el efecto robótico, con selector manual opcional.
- La traducción usa la Translator API integrada de Chrome (Chrome 138 o superior). No se envía el texto a servidores externos.
- El idioma de origen se detecta automáticamente y puede ser cualquiera de los que admite Chrome (por ejemplo, rumano), no solo los idiomas de salida que se ofrecen en el panel. La traducción funciona en ambos sentidos y el texto exportado usa siempre el idioma de salida elegido.
- La exportación a `.txt` genera el documento en el idioma de traducción seleccionado cuando hay una traducción activa.
- Algunas voces masculinas/femeninas pueden no estar disponibles en todos los idiomas. Si el equipo no tiene una voz masculina/femenina para el idioma elegido, se usa la disponible y se muestra un aviso.
- La barra de progreso avanza de forma continua, incluso con voces que no emiten eventos por palabra, y la cuenta atrás desciende en tiempo real. La velocidad se calibra con la voz real y se ajusta a idiomas sin espacios (chino).
- Mientras se traduce o se prepara la voz, el reproductor muestra «Preparando…»/«Traduciendo…» y una barra animada, no «Leyendo…».

## Novedades de la versión 1.7.5

- Nuevo idioma japonés (日本語) integrado en todo: interfaz del panel, pantalla de licencia, guía de uso y selector de idioma de salida (`ja-JP`). Funciona en ambos sentidos con la Translator API, igual que el resto de idiomas.
- Bandera japonesa en SVG y entrada en el selector de idioma de la cabecera.
- Idioma de salida japonés con voces habituales reconocidas para el género: Microsoft Nanami, Ayumi, Haruka y Keita, Google 日本語, y Kyoko y Otoya en macOS.
- Chino y japonés comparten la estimación de velocidad de lectura para idiomas sin espacios. Los párrafos japoneses terminan en 。 y las pausas usan 、.
- El selector de idioma de salida se muestra en tres columnas (ocho idiomas más Original).
- La guía de uso (instructions.html) incluye ahora rumano y japonés, con las mismas secciones que los demás idiomas. Las frases sobre idiomas de salida mencionan también el japonés.
- Tipografía con respaldo para japonés (Yu Gothic UI, Meiryo).
- Corregida la versión mostrada en el pie del panel y de la guía, que estaba desalineada con el manifiesto.

## Novedades de la versión 1.7.2

- La pantalla de activación incorpora un selector de idioma propio y está traducida al español, inglés, francés, alemán, italiano, portugués, chino y rumano.
- Nuevo aviso bajo el botón de prueba gratuita: el enlace de activación llega por correo y, si la dirección es incorrecta, se puede cerrar la ventana y volver a pulsar para introducir otra.
- Tras abrir la ventana de ExtensionPay, la pantalla muestra la confirmación de envío con la dirección detectada y un enlace directo «Cambiar correo». El botón de la prueba permanece siempre activo, también después de cerrar la ventana.
- Al cerrar la ventana de prueba, al recuperar el foco o al cambiar la caché de ExtensionPay, se refresca el estado real de la licencia. Una comprobación periódica evita que la interfaz se quede esperando una confirmación que no llegará.
- La interfaz completa (panel lateral) incorpora el rumano como octavo idioma.

## Novedades de la versión 1.7.1

- La pantalla de activación y licencia de ExtensionPay está traducida a los siete idiomas de la interfaz: español, inglés, francés, alemán, italiano, portugués y chino.
- El botón de inicio de la prueba muestra siempre una etiqueta textual explícita, tiene altura mínima y centra el texto para evitar que parezca un botón vacío.
- La pantalla de licencia se traduce antes de consultar ExtensionPay, evitando que los mensajes iniciales aparezcan en español cuando la interfaz está configurada en otro idioma.
- La licencia de pago se presenta como permanente; al detectarse una compra, se oculta el botón que antes se llamaba incorrectamente «Gestionar cuenta» y que en realidad abría otra vez la página de pago.
- Los textos de la interfaz y del README aclaran que la activación de licencia utiliza ExtensionPay.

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
