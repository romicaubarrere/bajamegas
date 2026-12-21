// Herramientas de imágenes: comprimir fotos, HEIC a JPG, texto de una foto y quitar fondo.
import { $, tick, isAbort, script, setDownload, clearDownload, zipLib, decodeImage, heicToBlob, canvasBlob, renderFiles, looksHeic } from './tool-kit.js';
import { fitSize, sameFormat, quality, OUTPUT_TYPES } from './image-core.js';
import { formatBytes, sizeChange, withExtension, uniqueNames } from './utils-core.js';
import { isJpeg, readJpegMeta, describeMeta, stripJpeg, needsRedraw } from './exif-core.js';

const MAX_FILES = 200;
const tx = text => window.cajitoI18n?.t(text) ?? text;

// Entrega uno o varios resultados: un archivo suelto o un ZIP.
async function deliver(link, results, zipName) {
  if (results.length === 1) { setDownload(link, results[0].blob, results[0].name); link.textContent = 'Descargar'; return; }
  const JSZip = await zipLib(), zip = new JSZip(), names = uniqueNames(results.map(r => r.name));
  results.forEach((r, i) => zip.file(names[i], r.blob));
  setDownload(link, await zip.generateAsync({ type: 'blob', compression: 'STORE' }), zipName);
  link.textContent = 'Descargar ZIP (' + results.length + ' archivos)';
}

// Comprimir fotos y HEIC a JPG comparten la misma mecánica de lista + proceso.
function batchTool(id, process, zipName, buttonLabel) {
  let files = [], controller = null;
  const input = $(id + 'File'), go = $(id + 'Go'), cancel = $(id + 'Cancel'), link = $(id + 'Download'), list = $(id + 'List');
  const status = text => $(id + 'Status').textContent = text;
  const describe = file => file.name + ' · ' + formatBytes(file.size);
  const refresh = () => { renderFiles(list, files, i => { files.splice(i, 1); clearDownload(link); refresh(); }, describe); go.disabled = !files.length || !!controller; go.textContent = buttonLabel(files.length); };
  input.onchange = () => {
    files = [...files, ...input.files].slice(0, MAX_FILES); input.value = '';
    clearDownload(link); status(files.length ? files.length + (files.length === 1 ? ' archivo elegido.' : ' archivos elegidos.') : ''); refresh();
  };
  cancel.onclick = () => controller?.abort();
  go.onclick = async () => {
    if (!files.length || controller) return;
    controller = new AbortController(); const { signal } = controller;
    go.disabled = true; cancel.hidden = false; input.disabled = true; clearDownload(link);
    const results = [], lines = [];
    try {
      for (let i = 0; i < files.length; i++) {
        signal.throwIfAborted();
        status('Procesando ' + (i + 1) + ' de ' + files.length + ' · ' + files[i].name + '…');
        const result = await process(files[i], signal);
        results.push(result);
        lines.push(result.note ? files[i].name + ': ' + result.note : files[i].name + ': ' + formatBytes(files[i].size) + ' → ' + formatBytes(result.blob.size) + (result.kept ? ' (' + tx('se dejó la original, ya era liviana') + ')' : ' (' + sizeChange(files[i].size, result.blob.size) + ')'));
        await tick();
      }
      signal.throwIfAborted();
      if (results.length > 1) status('Armando el ZIP…');
      await deliver(link, results, zipName);
      const before = files.reduce((t, f) => t + f.size, 0), after = results.reduce((t, r) => t + r.blob.size, 0);
      status(tx('Listo.') + ' ' + (results.length > 1 ? tx('En total:') + ' ' + formatBytes(before) + ' → ' + formatBytes(after) + ' (' + sizeChange(before, after) + ').\n' : '') + lines.join('\n'));
    } catch (error) {
      status(isAbort(error) ? 'Cancelado.' : (error.message || 'No se pudo procesar.'));
    } finally {
      controller = null; cancel.hidden = true; input.disabled = false; refresh();
    }
  };
  refresh();
}

// Comprimir fotos
$('photoQuality').oninput = () => $('photoQualityValue').textContent = $('photoQuality').value + ' %';
batchTool('photo', async file => {
  const bitmap = await decodeImage(file), canvas = document.createElement('canvas');
  try {
    const max = Number($('photoMax').value), size = fitSize(bitmap.width, bitmap.height, max);
    const chosen = $('photoFormat').value, format = chosen === 'same' ? sameFormat(file.type) : chosen, out = OUTPUT_TYPES[format];
    canvas.width = size.width; canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (format === 'jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size.width, size.height); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, size.width, size.height);
    let blob = await canvasBlob(canvas, out.mime, quality($('photoQuality').value));
    if (format === 'webp' && blob.type !== 'image/webp') blob = await canvasBlob(canvas, 'image/jpeg', quality($('photoQuality').value)); // Safari viejo
    const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
    const resized = size.width !== bitmap.width || size.height !== bitmap.height;
    if (blob.size >= file.size && !resized && blob.type === file.type) return { blob: file, name: file.name, kept: true };
    return { blob, name: withExtension(file.name, ext, '-liviana') };
  } finally { bitmap.close?.(); canvas.width = canvas.height = 0; }
}, 'fotos-livianas.zip', n => n > 1 ? 'Comprimir ' + n + ' fotos' : n === 1 ? 'Comprimir foto' : 'Comprimir fotos');

// HEIC a JPG
batchTool('heic', async file => {
  const format = $('heicFormat').value, out = OUTPUT_TYPES[format];
  const blob = await heicToBlob(file, out.mime, 0.92).catch(() => { throw new Error('No se pudo abrir ' + file.name + '. ¿Es una foto HEIC?'); });
  return { blob, name: withExtension(file.name, out.ext) };
}, 'fotos-convertidas.zip', n => n > 1 ? 'Convertir ' + n + ' fotos' : 'Convertir');

// Quitar los datos ocultos de las fotos (ubicación, cámara, fecha) sin cambiar la imagen.
batchTool('exif', async file => {
  const heic = await looksHeic(file);
  const bytes = heic ? null : new Uint8Array(await file.arrayBuffer());
  let meta = null;
  if (bytes && isJpeg(bytes)) { try { meta = readJpegMeta(bytes); } catch { throw new Error('No se pudo leer ' + file.name + '. Puede estar dañada.'); } }
  const found = meta ? describeMeta(meta, tx) : [];
  const said = found.length ? tx('se sacó') + ' ' + found.join(', ') : meta ? tx('no tenía datos ocultos') : tx('se sacaron los datos ocultos');
  // JPG derecho: se le quitan los bloques de datos y la imagen queda idéntica.
  if (meta && !needsRedraw(meta)) {
    const { bytes: clean } = stripJpeg(bytes);
    return { blob: new Blob([clean], { type: 'image/jpeg' }), name: withExtension(file.name, 'jpg', '-sin-datos'), note: said + '.' };
  }
  // Fotos giradas por EXIF, PNG, WebP y HEIC: se vuelven a dibujar, que no conserva ningún dato oculto.
  const bitmap = await decodeImage(file), canvas = document.createElement('canvas');
  try {
    canvas.width = bitmap.width; canvas.height = bitmap.height;
    const type = heic || meta || /jpe?g/i.test(file.type) ? 'image/jpeg' : /webp/i.test(file.type) ? 'image/webp' : 'image/png';
    const ctx = canvas.getContext('2d');
    if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(bitmap, 0, 0);
    let blob = await canvasBlob(canvas, type, 0.95);
    const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
    return { blob, name: withExtension(file.name, ext, '-sin-datos'), note: said + '.' };
  } finally { bitmap.close?.(); canvas.width = canvas.height = 0; }
}, 'fotos-sin-datos.zip', n => n > 1 ? 'Limpiar ' + n + ' fotos' : n === 1 ? 'Limpiar foto' : 'Limpiar fotos');

// Texto de una foto (OCR con Tesseract, el mismo motor que los PDF escaneados). Acepta una o varias imágenes.
{
  let files = [], worker = null, cancelled = false;
  const status = text => $('imgtextStatus').textContent = text;
  const baseName = () => files.length === 1 ? files[0].name : 'textos.txt';
  const describe = () => $('imgtextName').textContent = files.length === 0 ? 'Todavía no elegiste una imagen.' : files.length === 1 ? files[0].name + ' · ' + formatBytes(files[0].size) : files.length + ' imágenes elegidas.';
  $('imgtextFile').onchange = () => {
    files = [...files, ...$('imgtextFile').files].slice(0, MAX_FILES); $('imgtextFile').value = '';
    describe(); $('imgtextGo').disabled = !files.length; $('imgtextResult').hidden = true; status('');
  };
  $('imgtextCancel').onclick = () => { cancelled = true; worker?.terminate().catch(() => {}); worker = null; status('Cancelado.'); };
  $('imgtextGo').onclick = async () => {
    if (!files.length) return;
    cancelled = false; $('imgtextGo').disabled = true; $('imgtextCancel').hidden = false; $('imgtextResult').hidden = true;
    const total = files.length, parts = [];
    let index = 0;
    try {
      status('Cargando el motor de OCR… La primera vez puede demorar.');
      await script('./vendor/tesseract.min.js');
      const language = $('imgtextLanguage').value;
      worker = await window.Tesseract.createWorker(language.split('+'), 1, {
        workerPath: new URL('./vendor/tesseract.worker.min.js', location.href).href, workerBlobURL: false,
        corePath:'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',
        logger: m => { if (m.status === 'recognizing text' && !cancelled) status('Leyendo el texto · ' + (total > 1 ? 'imagen ' + (index + 1) + ' de ' + total + ' · ' : '') + Math.round(((index + m.progress) / total) * 100) + '%'); }
      });
      for (; index < total; index++) {
        if (cancelled) return;
        let canvas = null;
        try {
          status(total > 1 ? 'Preparando la imagen ' + (index + 1) + ' de ' + total + '…' : 'Preparando la imagen…');
          const bitmap = await decodeImage(files[index]), size = fitSize(bitmap.width, bitmap.height, 3000);
          canvas = document.createElement('canvas'); canvas.width = size.width; canvas.height = size.height;
          const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size.width, size.height);
          ctx.drawImage(bitmap, 0, 0, size.width, size.height); bitmap.close?.();
          const { data } = await worker.recognize(canvas);
          if (cancelled) return;
          parts.push({ name: files[index].name, text: (data.text || '').replace(/\n{3,}/g, '\n\n').trim() });
        } finally { if (canvas) canvas.width = canvas.height = 0; }
      }
      const text = parts.length === 1 ? parts[0].text : parts.map(part => '=== ' + part.name + ' ===\n' + part.text).join('\n\n');
      $('imgtextOutput').value = text;
      $('imgtextResult').hidden = false;
      setDownload($('imgtextDownload'), new Blob([text + '\n'], { type: 'text/plain;charset=utf-8' }), withExtension(baseName(), 'txt'));
      status(parts.some(part => part.text) ? 'Listo. Revisá el texto: el OCR puede confundir algunas letras.' : 'No se encontró texto. Probá con una foto más nítida o con otro idioma.');
    } catch (error) {
      if (!cancelled) status(error.message || 'No se pudo leer la imagen.');
    } finally {
      await worker?.terminate().catch(() => {}); worker = null;
      $('imgtextGo').disabled = !files.length; $('imgtextCancel').hidden = true;
    }
  };
  $('imgtextCopy').onclick = async () => {
    try { await navigator.clipboard.writeText($('imgtextOutput').value); status('Copiado.'); }
    catch { $('imgtextOutput').select(); status('Seleccioné el texto: copialo con Ctrl+C o mantené apretado.'); }
  };
  $('imgtextOutput').oninput = () => setDownload($('imgtextDownload'), new Blob([$('imgtextOutput').value + '\n'], { type: 'text/plain;charset=utf-8' }), withExtension(baseName() || 'texto', 'txt'));
}

// Quitar fondo (modelo de segmentación en un worker, con Transformers.js). Acepta una o varias imágenes.
{
  let files = [], worker = null, previewUrl = null, running = false;
  const status = text => $('bgStatus').textContent = text;
  const notes = {
    person: 'Descarga un modelo de unos 7 MB la primera vez (MODNet, pensado para retratos).',
    object: 'Descarga un modelo de unos 45 MB la primera vez (RMBG-1.4 de BRIA AI). Atención: su licencia permite solo uso no comercial.'
  };
  const syncNote = () => { $('bgModelNote').textContent = notes[$('bgModel').value]; $('bgModelNote').classList.toggle('warn', $('bgModel').value === 'object'); };
  $('bgModel').onchange = syncNote; syncNote();
  const describe = () => $('bgName').textContent = files.length === 0 ? 'Todavía no elegiste una imagen.' : files.length === 1 ? files[0].name + ' · ' + formatBytes(files[0].size) : files.length + ' imágenes elegidas.';
  $('bgFile').onchange = () => {
    files = [...files, ...$('bgFile').files].slice(0, MAX_FILES); $('bgFile').value = '';
    describe(); $('bgGo').disabled = !files.length; clearDownload($('bgDownload')); $('bgPreviewWrap').hidden = true; status('');
  };
  const stop = () => { worker?.terminate(); worker = null; };
  $('bgCancel').onclick = () => { stop(); running = false; status('Cancelado.'); $('bgCancel').hidden = true; $('bgGo').disabled = !files.length; };
  // Una imagen sin fondo: devuelve el archivo listo y su nombre.
  async function removeBackground(file, label) {
    let canvas = null;
    try {
      status(label + 'Preparando la imagen…');
      const bitmap = await decodeImage(file), size = fitSize(bitmap.width, bitmap.height, 2048);
      canvas = document.createElement('canvas'); canvas.width = size.width; canvas.height = size.height;
      canvas.getContext('2d').drawImage(bitmap, 0, 0, size.width, size.height); bitmap.close?.();
      const input = await canvasBlob(canvas, 'image/png');
      worker ??= new Worker(new URL('./bg-worker.js', import.meta.url), { type: 'module' });
      const result = await new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => {
          if (data.type === 'status') status(label + data.text);
          else if (data.type === 'result') resolve(data);
          else if (data.type === 'error') reject(new Error(data.message));
        };
        worker.onerror = () => reject(new Error('No se pudo cargar el modelo. Revisá tu conexión.'));
        worker.postMessage({ blob: input, model: $('bgModel').value });
      });
      const out = document.createElement('canvas'); out.width = result.width; out.height = result.height;
      out.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(result.data), result.width, result.height), 0, 0);
      let blob, name;
      if ($('bgBackground').value === 'white') {
        const white = document.createElement('canvas'); white.width = out.width; white.height = out.height;
        const w = white.getContext('2d'); w.fillStyle = '#fff'; w.fillRect(0, 0, out.width, out.height); w.drawImage(out, 0, 0);
        blob = await canvasBlob(white, 'image/jpeg', 0.92); name = withExtension(file.name, 'jpg', '-sin-fondo'); white.width = 0;
      } else { blob = await canvasBlob(out, 'image/png'); name = withExtension(file.name, 'png', '-sin-fondo'); }
      out.width = 0;
      return { blob, name };
    } finally { if (canvas) canvas.width = canvas.height = 0; }
  }
  $('bgGo').onclick = async () => {
    if (!files.length || running) return;
    running = true; $('bgGo').disabled = true; $('bgCancel').hidden = false; clearDownload($('bgDownload')); $('bgPreviewWrap').hidden = true;
    const results = [];
    try {
      for (let i = 0; i < files.length; i++) {
        results.push(await removeBackground(files[i], files.length > 1 ? 'Imagen ' + (i + 1) + ' de ' + files.length + ' · ' : ''));
      }
      const last = results[results.length - 1];
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(last.blob); $('bgPreview').src = previewUrl; $('bgPreviewWrap').hidden = false;
      await deliver($('bgDownload'), results, 'sin-fondo.zip');
      status('Listo' + (results.length > 1 ? ' · ' + results.length + ' imágenes en un ZIP' : ' · ' + formatBytes(last.blob.size)) + '. Revisá los bordes: el pelo y los objetos transparentes pueden quedar imperfectos.');
    } catch (error) {
      if (worker || !/Cancel/.test(error.message)) status(error.message || 'No se pudo quitar el fondo.');
      stop();
    } finally {
      running = false; $('bgCancel').hidden = true; $('bgGo').disabled = !files.length;
    }
  };
}
