# Librerías propias

Copias exactas de los paquetes publicados en npm (sin el comentario del mapa de fuentes), en las mismas versiones que antes se cargaban desde jsDelivr. Se sirven desde el sitio para que el código que maneja los archivos no dependa de un tercero. Licencias en THIRD-PARTY-LICENSES.txt.

| Archivo | Paquete | SHA-256 |
|---|---|---|
| pdf-lib.min.js | pdf-lib@1.17.1 | `0f9a5cad07941f0826586c94e089d89b918c46e5c17cf2d5a3c6f666e3bc694f` |
| jszip.min.js | jszip@3.10.1 | `acc7e41455a80765b5fd9c7ee1b8078a6d160bbbca455aeae854de65c947d59e` |
| pdf.min.mjs | pdfjs-dist@4.10.38 | `27fc2a057a00f92a4334ad06e17dbd7259912954e9fb7f76400bcca5fd190a9c` |
| pdf.worker.min.mjs | pdfjs-dist@4.10.38 | `1baa1844c89c80a5b2797c916e75ab29254be46d8e9cb53cb6364d7aad84be36` |
| pdfmake.min.js | pdfmake@0.2.20 | `c2fd3a5e24db096c9139bb7d266765de433b0b866d03ba356c2ef4d9ae1a53b7` |
| vfs_fonts.js | pdfmake@0.2.20 | `f91db5690400fc851536c3a9322f822619f8e9f681abe42013e572d88d3c1f38` |
| tesseract.min.js | tesseract.js@6.0.1 (dist/tesseract.min.js) | `10fff78484067759c43028a02a72d76d0b90eb17302bb23b58a9ec5410bc928b` |
| tesseract.worker.min.js | tesseract.js@6.0.1 (dist/worker.min.js) | `38645599043239c0eb6db08a6504a92dcdc292200535f3e9339cd77c4443b842` |
| heic-to.mjs | heic-to@1.6.7 (dist/csp/heic-to.js) | `e0a515585872c319c601c33551925c9d5fee31746caf0311291ed7e6364c592c` |
| lamejs.mjs | @breezystack/lamejs@1.2.7 (dist/lamejs.js) | `1c5f944911ccf2f6e29ab36c2e568363210ab16f50c0d76077060f40ecf91d28` |
| gifenc.mjs | gifenc@1.0.3 (dist/gifenc.esm.js) | `3767ab0eef10bb10fd4bacf8c708fa307fa59062541d24a307e4c842b66bba80` |
| qrcode.mjs | qrcode-generator@2.0.4 (dist/qrcode.mjs) | `ea91d7118a5395289170da848b7c6758b996163bfbccf312591ab65a4911b7c0` |
| pdf-lib-cantoo.mjs | @cantoo/pdf-lib@2.11.1 (dist/pdf-lib.esm.min.js) | `61b3d3b0899b1c9c2f406b673a5aa495ae8087c25778b01879b72d895852474b` |

Siguen descargándose de terceros, dentro de workers y sin recibir archivos: el núcleo WebAssembly y los idiomas de Tesseract (jsDelivr), y Transformers.js con los modelos de voz y de quitar fondos (jsDelivr y Hugging Face).
