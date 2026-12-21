# Cajito · Preparación para producción

Estado al 19/12/2026, para el issue #2. Actualizado con el refuerzo de seguridad (librerías propias, CSP, nota de privacidad y pruebas en Firefox y WebKit). Revisión de Claude Cowork por encargo de Romina (traspaso COORD-20261219-23). No incluye despliegues, cambios de configuración, gastos ni archivos reales.

## Cómo es Cajito

Sitio estático en GitHub Pages, publicado en `rominacaubarrere.com/cajito` (el dominio del portfolio), sin servidor propio, sin cuentas, sin base de datos y sin pagos. Todo el procesamiento ocurre en el navegador. Para funcionar descarga código y modelos de terceros:

| Qué se descarga | De dónde | Cuándo |
|---|---|---|
| pdf-lib, pdf.js, pdfmake, JSZip y tesseract.js | El propio sitio (`vendor/`) | Al usar herramientas de PDF y documentos |
| Núcleo WebAssembly y datos de idioma de Tesseract | cdn.jsdelivr.net, versión fija, dentro de un worker | Al usar OCR |
| @huggingface/transformers y modelo de voz | cdn.jsdelivr.net y Hugging Face | Al transcribir |
| Tipografías | fonts.googleapis.com y fonts.gstatic.com | Al abrir la página |

### Compartir, descarga sin conexión e idioma

- **Compartir archivos (Android):** el service worker recibe el archivo, lo guarda en la caché local `cajito-share` y la página lo borra de ahí apenas lo toma. No sale del dispositivo. Si la página nunca lo toma (se cierra el navegador), el próximo archivo compartido lo reemplaza.
- **Usar sin conexión:** baja los mismos motores y modelos que ya se descargaban al usar cada herramienta (jsDelivr, Hugging Face y el servidor de datos de idioma de Tesseract), solo que antes de usarlos. No envía ningún dato del usuario. Guarda en `localStorage` únicamente qué se descargó y cuándo.
- **Accesos rápidos:** `localStorage` guarda los ids de las últimas herramientas usadas y los favoritos, nunca nombres ni contenido de archivos.
- **Inglés:** `i18n-en.js` es un diccionario estático del propio sitio. No hay traducción automática ni envío de texto a terceros.
- **Licencia:** el modelo para objetos (RMBG-1.4) permite solo uso no comercial; la pantalla lo avisa y también aparece al elegirlo para descargar sin conexión.

## Primer incremento: qué sale del dispositivo, límites, cancelación y limpieza

**Archivos del usuario.** El código de Cajito no usa `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` ni `FormData`: los archivos se leen y procesan en memoria y el resultado se descarga con un enlace local (`blob:`). La única excepción es voluntaria: el envío al Kobo abre **BookDrop** (bookdrop.cc), un servicio externo, en otra pestaña, y es la persona quien sube el archivo ahí.

**Comprobación automática nueva (se valida en el CI de este PR: desde el entorno de revisión no se puede descargar del CDN).** `qa/chromium.mjs` registra todas las solicitudes de red mientras corren los motores reales (OCR, transcripción, compresión de video y división de PDF). Falla si alguna solicitud externa lleva datos o usa POST, PUT, PATCH o DELETE, y guarda el detalle por host en `qa-artifacts/egress.json`. Las descargas de código y modelos (GET sin cuerpo) se registran, no fallan.

**Política de seguridad de contenido.** La página declara una CSP: solo ejecuta código del propio sitio y no puede conectarse a otros sitios, así que el código de la página no puede enviar archivos afuera aunque se lo intente. Las descargas de motores y modelos ocurren dentro de workers.

**Lo que sí se expone.** Al cargar herramientas, jsDelivr, Hugging Face y Google Fonts reciben la IP y el navegador de quien usa Cajito, pero no sus archivos.

| Herramienta | Límite de entrada | Cancelación | Limpieza |
|---|---|---|---|
| Convertir documentos (incluye OCR) | PDF 200 MB; otros formatos 40 MB | Sí (AbortController; termina el worker de OCR) | Revoca la URL del resultado |
| Dividir PDF | 200 MB | Sí (corta la división; las partes ya hechas quedan) | Revoca las URL de las partes |
| Unir PDF / imágenes a PDF / PDF a imágenes | 200 MB; imágenes generadas hasta 120 MB | Sí (AbortController) | Revoca la URL del resultado |
| Editar y comprimir PDF | 200 MB | Sí | Revoca las URL |
| Transcribir audio o video | 100 MB | Sí (aborta y termina el worker) | Revoca la URL |
| Comprimir video | Sin límite de entrada (el navegador lee el video por partes); aviso desde 2 GB | Sí (cancela el trabajo) | Revoca URL de origen y resultado |

Comprimir video no tiene tamaño máximo de entrada. El riesgo es bajo: el video se abre con una URL local y el navegador lo reproduce por partes, sin cargarlo entero en memoria, y el resultado queda limitado por el tamaño que elige la persona. Se propone un aviso, no un bloqueo, para archivos de más de 2 GB.

## Matriz de controles

Estados: **Cumple** con evidencia, **No aplica** con motivo, **Abierto** con lo que falta.

### P0 · Acceso y datos

| Control | Estado | Evidencia o motivo |
|---|---|---|
| HTTPS | Cumple | github.io se sirve solo por HTTPS; todas las librerías se piden por HTTPS |
| Autenticación | No aplica | No hay cuentas |
| Hash de contraseñas | No aplica | No hay contraseñas |
| Sesiones | No aplica | No hay sesiones; solo se guarda el tema claro/oscuro en el navegador |
| Autorización por recurso | No aplica | No hay recursos de servidor |
| Roles y permisos | No aplica | No hay usuarios |
| Validación de entradas en servidor | No aplica | No hay servidor |
| Validación de formularios | Cumple | Formato y tamaño validados antes de procesar; CI prueba un archivo inválido |
| Consultas parametrizadas contra inyección SQL | No aplica | No hay base de datos |
| Protección XSS | Cumple | El código no usa `innerHTML`; los nombres de archivo se muestran con `textContent`; pdf.js con `isEvalSupported:false` |
| Protección CSRF | No aplica | No hay acciones de servidor |
| Seguridad de API | No aplica | No hay API propia |
| CORS | No aplica | No hay API propia |
| Límites de solicitudes | No aplica | No hay servidor propio |
| Gestión de secretos | Cumple | No hay claves en el cliente ni en el repositorio (búsqueda del 19/12) |
| Variables de entorno | No aplica | Sitio estático sin configuración secreta |
| Análisis de dependencias | Cumple | CI consulta OSV para las 7 versiones del CDN y audita su árbol npm en cada PR |
| Mínimo privilegio en base de datos y cuentas de servicio | Cumple | El workflow de CI tiene `contents: read` |
| Cifrado de datos | No aplica | No se guardan ni se envían archivos; el tránsito de código va por HTTPS |
| Seguridad de webhooks | No aplica | No hay webhooks |
| Verificación de pagos en servidor | No aplica | No hay pagos |
| Manejo seguro de errores | Cumple | Mensajes en lenguaje simple, sin detalles internos; CI exige cero errores de página |

### P0 · Antes de operar con datos reales

| Control | Estado | Evidencia o motivo |
|---|---|---|
| Backups y restauración probada | No aplica | No hay datos guardados; el código está versionado en GitHub |
| Registro de errores sin datos sensibles | Abierto | No hay registro de errores en producción; decidir si se quiere uno que no capture archivos ni nombres |
| Monitoreo de disponibilidad | Abierto | Sin monitoreo; también depende de jsDelivr y Hugging Face |
| Pruebas de seguridad | Cumple | Control de dependencias (OSV y npm audit), control de salida de red en CI, CSP verificada por prueba unitaria y sin violaciones en Chromium, Firefox y WebKit |
| Rollback ensayado | Abierto | Volver atrás es redesplegar un commit anterior en Pages; no está ensayado |
| Recuperación ante desastres | Abierto | Falta documentar qué hacer si jsDelivr o Hugging Face no responden |
| Política de privacidad | Cumple | La nota de la página explica que los archivos se quedan en el dispositivo y nombra a jsDelivr, Hugging Face, Google Fonts y BookDrop |
| Términos de servicio | Abierto | Decisión de Romina si los quiere para una herramienta gratuita |
| Eliminación de cuenta | No aplica | No hay cuentas |

### P1 · Regresión y entrega

| Control | Estado | Evidencia o motivo |
|---|---|---|
| Pruebas unitarias | Cumple | 20/20 con `npm test`, más `npm run check` (19/12) |
| Pruebas de integración | Cumple | CI corre los motores reales: OCR, transcripción, compresión de video y división de PDF |
| Pruebas de extremo a extremo | Cumple | Chromium en 4 tamaños y 2 temas: búsqueda, teclado, conversión y descarga |
| Pruebas de carga aisladas | No aplica | No hay servidor; el riesgo equivalente es la memoria con archivos grandes (ver límites) |
| CI/CD | Cumple | Workflow Regression en cada PR; Pages publica `main` |
| Entorno de staging | Abierto | Solo CI en PR; no hay sitio de prueba previo a producción |
| Monitoreo de rendimiento | Abierto | Sin medición en producción |

### P2 · Rendimiento y experiencia

| Control | Estado | Evidencia o motivo |
|---|---|---|
| Índices de base de datos | No aplica | No hay base de datos |
| Caché | Cumple | Service worker propio (`sw.js`): código con prioridad de red, `vendor/` y versiones fijas del CDN con prioridad de caché. Al cambiar `vendor/`, subir `VERSION` |
| Herramientas nuevas (imágenes, más PDF, audio y video, QR y ZIP) | Cumple | `tests/new-tools.test.js` cubre los cálculos y el cifrado; `qa/new-tools.mjs` usa cada herramienta en Chromium con archivos sintéticos (también OCR y quitar fondo en CI) y audita accesibilidad y desborde en celular, claro y oscuro; `qa/cross-browser.mjs` prueba HEIC, numerar, contraseña, QR y ZIP en Firefox y WebKit |
| App instalable y sin conexión | Cumple | Manifest, íconos y service worker. `qa/pwa.mjs` verifica en CI que Chromium la considere instalable y que abra y convierta a PDF sin conexión |
| Paginación | No aplica | No hay listados de datos |
| Carga diferida | Cumple | Cada librería se importa recién al usar su herramienta |
| Optimización de imágenes | Cumple | Solo un logo SVG |
| Optimización de código | Abierto | 128 KB de código propio sin minificar; bajo impacto |
| Estados de carga | Cumple | Mensajes de estado y progreso en cada herramienta |
| Estados vacíos | Cumple | Cada herramienta indica qué elegir antes de empezar |
| Diseño adaptable a móviles | Cumple | CI prueba 1440, 768, 390 y 320 px sin desborde |
| Compatibilidad entre navegadores | Cumple | CI prueba Chromium completo y Firefox y WebKit (motor de Safari) en escritorio y móvil |
| Accesibilidad | Cumple (automática) | axe sin violaciones WCAG 2.1 AA en 8 escenarios; falta revisión manual |
| SEO | Cumple | Título, descripción y `lang` presentes |

**Resumen:** 22 cumplen, 20 no aplican y 8 abiertos (más la revisión manual de accesibilidad).

## Hallazgos para decidir

Resueltos en el refuerzo de seguridad: aviso para videos de más de 2 GB, librerías del hilo principal servidas desde el sitio, CSP, nota de privacidad con terceros y pruebas en Firefox y WebKit.

Quedan abiertos, sin urgencia para una herramienta gratuita y estática: monitoreo de disponibilidad, rollback ensayado, registro de errores, staging, términos de servicio, recuperación ante caídas de jsDelivr o Hugging Face, monitoreo de rendimiento y minificar el código propio.
