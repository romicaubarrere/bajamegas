# Cajito

*Todo lo que necesitás, en un solo lugar.*

Antes Bajamegas. El cambio de marca no modifica el funcionamiento ni el enlace actual.


Caja de herramientas digitales: compresión de video, conversión de documentos, utilidades PDF, OCR y transcripción. El procesamiento local depende de la herramienta; las integraciones externas se identifican por separado.

## Así se ve

![Recorrido por Cajito en el celular: buscar una herramienta, abrirla y cambiar el idioma](docs/recorrido.gif)

| Herramienta | Buscador | Inglés | Sin conexión |
| --- | --- | --- | --- |
| ![Comprimir PDF con accesos rápidos](docs/herramienta-pdf.png) | ![Buscador de herramientas](docs/buscador.png) | ![Cajito en inglés](docs/ingles.png) | ![Descarga para usar sin conexión](docs/sin-conexion.png) |

## Uso

Elegí un video, indicá el tamaño objetivo en MB y descargá la versión comprimida. Podés cambiar la resolución o usar los botones «La mitad» y «Un cuarto».

- El tamaño objetivo es aproximado; se reserva margen para audio y contenedor.
- La compresión ocurre en tiempo real. Mantené la pestaña abierta y visible.
- El resultado se guarda en MP4 con H.264/AAC cuando el navegador lo soporta, o WebM como alternativa. La compatibilidad al compartir depende de la aplicación de destino.
- La entrada debe poder reproducirse en el navegador. Algunos videos HEVC requieren Safari o una conversión previa.
- Los videos no se envían a servidores. La página carga tipografías de Google Fonts.

## Instalar en el celular

Cajito es una app web instalable (PWA). Abrí rominacaubarrere.com/cajito y elegí:

- Android (Chrome): menú ⋮ → «Instalar app» o «Agregar a la pantalla principal».
- iPhone o iPad (Safari): Compartir → «Agregar a inicio».
- Computadora (Chrome o Edge): ícono de instalar en la barra de direcciones.

Instalada, abre en su propia ventana y funciona sin conexión para todo lo que no usa modelos: documentos, PDF, fotos, HEIC, audio, video, QR y ZIP. La primera vez que se abre instalada, con conexión, guarda las librerías de `vendor/` (unos 9 MB). El OCR, la transcripción y quitar fondos necesitan conexión para descargar sus motores y modelos; con **⇩ Sin conexión** se pueden descargar de antemano.

### Actualizaciones

Cuando hay una versión nueva, Cajito muestra el aviso «Hay una versión nueva de Cajito» con el botón **Actualizar**. No recarga sola, para no perder lo que estés haciendo. Busca versiones nuevas cada vez que volvés a la app (como máximo cada 10 minutos).

### Recibir archivos desde «Compartir» (Android)

Con Cajito instalada en Android, aparece en el menú Compartir de la galería, de WhatsApp o de Archivos. Al compartir un PDF, una foto, un audio, un video o un ZIP, Cajito propone las herramientas que sirven para ese tipo de archivo y lo deja cargado. Si solo hay un camino posible (por ejemplo, un ZIP), lo abre directo. En iPhone, Safari todavía no permite recibir archivos de esta forma: ahí se eligen con el botón de cada herramienta.

El manifest declara `share_target` y `sw.js` recibe el envío: guarda los archivos en la caché `cajito-share`, vuelve a la app y `share.js` los reparte (`share-core.js` decide qué herramientas sugerir y se prueba con Node).

### Usar sin conexión

El botón **⇩ Sin conexión** de la cabecera descarga de antemano lo que pesa: las librerías de PDF y documentos, el motor de lectura de texto en español e inglés, los dos modelos para quitar fondos y el modelo de voz. Se puede elegir qué bajar, ver cuándo se guardó cada cosa y cancelar. Los tamaños que muestra son aproximados.

### Accesos rápidos, progreso e idioma

- Debajo del botón de herramientas aparecen tus favoritos (☆) y las últimas herramientas usadas. Se guarda solo qué herramientas usaste, en este dispositivo, nunca tus archivos.
- Las tareas largas muestran una barra de progreso, además del texto de estado, y se pueden cancelar.
- Quitar fondo y Texto de una foto aceptan varias imágenes: con varias, el fondo sale en un ZIP y los textos en un solo TXT.
- El selector **ES / EN / PT** de la cabecera cambia el idioma (español, inglés o portugués de Brasil). El inglés y el portugués se descargan solo si se eligen (`i18n-en.js` y `i18n-pt.js`). Los mensajes de error poco frecuentes que llevan datos variables y la guía del Kobo siguen en español. Al agregar texto nuevo a la página, `tests/i18n.test.js` avisa si falta su traducción al inglés o al portugués.

`sw.js` guarda el código propio con prioridad de red (cada versión publicada llega en la siguiente apertura) y las librerías de `vendor/` con prioridad de caché. Si cambiás algo en `vendor/` o agregás un archivo que la app carga, sumalo a las listas de `sw.js` y subí `VERSION`; `tests/pwa.test.js` avisa si falta alguno.

## Herramientas

- **Convertir y PDF:** convertir documentos, unir, dividir, editar páginas, comprimir, imágenes a PDF y PDF a imágenes.
- **Más PDF:** firmar (firma dibujada o desde una foto, ubicada tocando la página), escanear documentos con la cámara (esquinas ajustables, enderezado y mejora a color, grises o blanco y negro), poner o quitar contraseña (AES de 256 bits), numerar páginas, marca de agua y completar formularios (escribir, tildar y elegir en los campos que ya trae el PDF, con la opción de fijar los datos).
- **Imágenes:** comprimir y redimensionar fotos (JPG, WebP o el formato original, también desde HEIC), HEIC a JPG o PNG, quitar los datos ocultos de las fotos (ubicación, cámara y fecha; los JPG derechos quedan idénticos), texto de una foto (OCR con Tesseract) y quitar el fondo.
- **Audio y video:** transcribir, comprimir video, extraer el audio en MP3, recortar audio (sale en MP3) o video (se vuelve a grabar el fragmento) y video a GIF.
- **Utilidades:** códigos QR de enlaces, textos o redes wifi (PNG y SVG) y ZIP para comprimir o abrir.

Todo corre en el navegador. Quitar el fondo descarga un modelo de Hugging Face la primera vez: MODNet para personas (unos 7 MB) o RMBG-1.4 de BRIA AI para objetos (unos 45 MB, licencia solo para uso no comercial). El OCR descarga el motor de Tesseract desde jsDelivr.

## GitHub Pages

Publicá desde `main`, carpeta `/ (root)`, en **Settings → Pages → Deploy from a branch**. No necesita compilación, dependencias ni backend.

Para probar localmente, serví esta carpeta con cualquier servidor HTTP estático. Abrir `index.html` directamente con `file://` no carga los módulos JavaScript.

## Verificación

Requiere Node.js 20 o posterior, sin instalar paquetes:

```
npm test
npm run check
```

Además, `node qa/mejoras.mjs` prueba compartir, accesos rápidos, progreso, descarga sin conexión, inglés y portugués, y `node qa/mobile.mjs` revisa todas las herramientas en celulares emulados (con `ENGINE=webkit`, en WebKit). Son emulaciones: no reemplazan probar en un celular real.

Las pruebas cubren presupuesto de tamaño, orientación, resolución, límites de calidad y entradas inválidas. Ver `TESTING.md` para las pruebas realizadas en navegador.

## Conversor de documentos

La pestaña «Convertir documentos» acepta PDF con texto, EPUB sin DRM, MD, DOCX, TXT y HTML, y exporta a esos seis formatos. Procesa texto y títulos básicos; no conserva imágenes, tablas, notas ni el diseño de página. Los PDF escaneados pueden procesarse con el OCR integrado. Google Docs debe exportarse primero a DOCX; los DOC binarios antiguos no se admiten. Límite: PDF hasta 200 MiB; otros documentos hasta 40 MiB y ZIP expandidos hasta 80 MiB. Los PDF largos se leen secuencialmente en tandas de 500 páginas, acumulando el texto en orden para generar un único archivo de salida; no hay límite de 500 páginas para la conversión.

Las bibliotecas se cargan desde jsDelivr con versiones fijas (JSZip 3.10.1, PDF.js 4.10.38 y pdfmake 0.2.20 con Roboto). Requiere conexión para esa carga; el archivo del usuario permanece en el navegador.

## Dividir PDF

La pestaña «Dividir PDF» admite originales de hasta 200 MiB y genera archivos independientes de 1 a 500 páginas por parte. Conserva el contenido visual de las páginas y permite descargar cada parte o seleccionarla directamente en el conversor, donde se admiten PDF hasta 200 MiB por archivo. No tiene el límite de 500 páginas para el original. Requiere un PDF sin contraseña y carga PDF-lib 1.17.1 desde jsDelivr. La división no es OCR ni reduce el peso de cada página.

### Libro completo para Kindle

Elegir el PDF completo y tocar «Pasar a EPUB para Kindle» basta para generar una única descarga. La lectura secuencial se organiza en tandas de 500 páginas; el texto de todas las tandas se ensambla en un solo EPUB. No se generan archivos intermedios para el usuario ni hace falta dividir el PDF antes.

## Libros escaneados y OCR

El modo Kindle detecta PDF producidos por ClearScan/Paper Capture y documentos sin texto en las dos primeras hojas; también puede activarse manualmente. Usa PDF.js para respetar la rotación, divide visualmente hojas apaisadas en mitades y ordena izquierda antes de derecha. Si hay texto utilizable, lo ordena por coordenadas; si falta o está muy dañado, rasteriza la página y aplica Tesseract.js 6.0.1 con Tesseract.js-core 6.0.0. El usuario puede forzar OCR de todas las páginas en español o inglés.

Se procesa una hoja por vez, reutilizando un único worker OCR y liberando los canvas, con progreso y cancelación. El texto se limpia mediante reglas para guiones de fin de línea, saltos y encabezados repetidos, y termina en un único archivo. El OCR es aproximado y no hace corrección editorial; notas al pie, tablas y diseños complejos pueden perder estructura. Se recorta un margen pequeño de la imagen antes del OCR para reducir ruido del escáner. Las bibliotecas y modelos requieren conexión, pero el PDF no se envía a un servidor.


## Herramientas y navegación

La portada abre el conversor de documentos, con el formato de destino visible. Las herramientas se eligen desde categorías, un menú lateral en computadora y un selector compacto en celular. El buscador admite términos con o sin tildes y acciones como juntar o rotar. Los favoritos se guardan localmente y muestran tres accesos rápidos; Ver todas abre el listado completo. La guía de envío al Kobo está en una pestaña independiente. El selector claro/oscuro conserva la preferencia en el navegador.

- Unir PDF: agrega archivos, permite subir/bajar/quitar y conserva el orden elegido y las páginas originales. Hasta 200 MB de entrada en total.
- Imágenes a PDF: JPG, PNG o WebP, una imagen por página, con orden editable y tamaño A4 o según la imagen. Normaliza a JPG de alta calidad, hasta 4096 píxeles por lado.
- PDF a imágenes: rango de páginas, JPG o PNG, 72 o 144 ppp. Descarga un ZIP numerado, hasta 100 páginas por proceso y 120 MB de imágenes. Las páginas muy grandes se ajustan a 4096 píxeles por lado.

Las nuevas herramientas procesan en el navegador y permiten cancelar. PDF protegidos con contraseña deben desbloquearse antes. No se preservan firmas digitales al editar documentos.


## Transcripción y edición de páginas

- Transcripción de archivos de audio o de la pista de audio de un video que el navegador pueda decodificar. Hasta 100 MB y 30 minutos. Usa Whisper tiny multilingüe cuantizado, con Transformers.js 4.3.2 (@huggingface/transformers) en un Web Worker y WASM de un solo hilo. El modelo se descarga de Hugging Face; no envía audio a servidores ni necesita claves. Permite cancelar, corregir texto y segmentos, copiar, y descargar TXT/SRT/VTT. No identifica hablantes; los tiempos son aproximados. El texto completo y los segmentos se editan por separado.
- Editar páginas: extraer rangos, rotar selectivamente (se suma al giro original) y reordenar sin omisiones ni duplicados. Orden mediante flechas, inversión o rangos escritos, incluidos descendentes. Vista previa por página y listas de 30 elementos. Hasta 200 MB de entrada.
- Comprimir PDF: optimiza estructura conservando texto o rasteriza a JPG a 120/85 ppp, hasta 100 páginas y 120 MB de imágenes. La rasterización pierde texto seleccionable, formularios, enlaces y accesibilidad. Si la copia no es más pequeña, ofrece el original. Reescribir documentos invalida firmas digitales.


## Navegación revisada

Un único botón Herramientas abre el menú con búsqueda, categorías y favoritos. No hay filtros ni selectores duplicados en la pantalla de trabajo. El menú guarda los favoritos en el dispositivo y el historial del navegador permite volver a la herramienta anterior sin reiniciar sus archivos. Ver UX-REVIEW.md para los hallazgos, cambios y límites de la revisión.
