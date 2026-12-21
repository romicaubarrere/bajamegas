// Herramientas de PDF: firmar, contraseña, numerar páginas y marca de agua.
import { $, setDownload, clearDownload, pdfLib, pdfJS, decodeImage, canvasBlob, loadPdf, pdfName } from './tool-kit.js';
import { pageLabel, visualToPage, visualSize, numberPosition, diagonalWatermark, diagonalFontSize, tiledPositions, signatureRect, unsupportedCharacters, stripEncryptionLeftovers } from './pdf-extra-core.js';
import { fitSize, whiteToTransparent, opaqueBounds } from './image-core.js';
import { formatBytes } from './utils-core.js';
import { MAX_FIELDS, labelFields } from './forms-core.js';

// Elegir un PDF: muestra nombre y habilita el botón.
function pickPdf(id, onPick) {
  let file = null;
  $(id + 'File').onchange = async () => {
    file = $(id + 'File').files[0] || null; $(id + 'File').value = '';
    $(id + 'Name').textContent = file ? file.name + ' · ' + formatBytes(file.size) : 'Todavía no elegiste un PDF.';
    clearDownload($(id + 'Download')); $(id + 'Status').textContent = '';
    if (onPick) await onPick(file); else $(id + 'Go').disabled = !file;
  };
  return () => file;
}

// Coordenadas visuales → página real, teniendo en cuenta el giro y el recuadro visible.
function pageGeometry(page) {
  const box = page.getCropBox(), rotation = page.getRotation().angle;
  const view = visualSize(box.width, box.height, rotation);
  const toPage = (vx, vy) => { const p = visualToPage(vx, vy, box.width, box.height, rotation); return { x: p.x + box.x, y: p.y + box.y }; };
  return { rotation, width: view.width, height: view.height, toPage };
}

async function runPdfTool(id, label, work) {
  const go = $(id + 'Go'), status = text => $(id + 'Status').textContent = text;
  go.disabled = true; clearDownload($(id + 'Download'));
  try { status(label); const { blob, name, message } = await work(); setDownload($(id + 'Download'), blob, name); status(message || 'Listo · ' + formatBytes(blob.size) + '.'); }
  catch (error) { status(error.message || 'No se pudo procesar el PDF.'); }
  finally { go.disabled = false; }
}

const save = async doc => new Blob([await doc.save()], { type: 'application/pdf' });

// Numerar páginas
const numbersFile = pickPdf('numbers');
$('numbersGo').onclick = () => runPdfTool('numbers', 'Numerando…', async () => {
  const { PDFDocument, StandardFonts, rgb, degrees } = await pdfLib();
  const file = numbersFile(), doc = await loadPdf(PDFDocument, file), font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages(), total = pages.length, size = Number($('numbersSize').value), skip = $('numbersSkipFirst').checked;
  pages.forEach((page, i) => {
    if (skip && i === 0) return;
    const text = pageLabel($('numbersFormat').value, i + 1, total), g = pageGeometry(page);
    const pos = numberPosition($('numbersPosition').value, g.width, g.height, font.widthOfTextAtSize(text, size), size);
    page.drawText(text, { ...g.toPage(pos.x, pos.y), size, font, color: rgb(0.2, 0.2, 0.2), rotate: degrees(g.rotation) });
  });
  return { blob: await save(doc), name: pdfName(file.name, '-numerado'), message: 'Listo: ' + (skip ? total - 1 : total) + ' páginas numeradas.' };
});

// Marca de agua
const watermarkFile = pickPdf('watermark');
const colors = { gray: [0.45, 0.45, 0.45], red: [0.8, 0.1, 0.1], blue: [0.1, 0.25, 0.7] };
$('watermarkGo').onclick = () => runPdfTool('watermark', 'Agregando la marca de agua…', async () => {
  const text = $('watermarkText').value.trim();
  if (!text) throw new Error('Escribí el texto de la marca de agua.');
  const bad = unsupportedCharacters(text);
  if (bad.length) throw new Error('Estos caracteres no se pueden usar en la marca de agua: ' + bad.join(' ') + '. Probá solo con letras, números y signos comunes.');
  const { PDFDocument, StandardFonts, rgb, degrees } = await pdfLib();
  const file = watermarkFile(), doc = await loadPdf(PDFDocument, file), font = await doc.embedFont(StandardFonts.HelveticaBold);
  const color = rgb(...colors[$('watermarkColor').value]), opacity = Number($('watermarkOpacity').value), tiled = $('watermarkLayout').value === 'tiled';
  for (const page of doc.getPages()) {
    const g = pageGeometry(page);
    if (!tiled) {
      const size = diagonalFontSize(g.width, g.height, font.widthOfTextAtSize(text, 1));
      const w = diagonalWatermark(g.width, g.height, font.widthOfTextAtSize(text, size), size);
      page.drawText(text, { ...g.toPage(w.x, w.y), size, font, color, opacity, rotate: degrees(w.angle + g.rotation) });
    } else {
      const size = Math.max(12, Math.min(g.width, g.height) / 22), tw = font.widthOfTextAtSize(text, size);
      for (const p of tiledPositions(g.width, g.height, tw + size * 3, size * 7)) {
        page.drawText(text, { ...g.toPage(p.x, p.y), size, font, color, opacity, rotate: degrees(30 + g.rotation) });
      }
    }
  }
  return { blob: await save(doc), name: pdfName(file.name, '-marca-de-agua') };
});

// Contraseña: proteger o quitar (pdf-lib con cifrado AES-256)
{
  const file = pickPdf('protect');
  const mode = () => $('protectMode').value;
  const sync = () => {
    const lock = mode() === 'lock';
    $('protectConfirmWrap').hidden = !lock;
    $('protectGo').textContent = lock ? 'Proteger PDF' : 'Quitar contraseña';
    $('protectPassword').autocomplete = lock ? 'new-password' : 'current-password';
    $('protectHelp').textContent = lock
      ? 'Usa cifrado AES de 256 bits. Si olvidás la contraseña, no hay forma de recuperar el PDF: guardala en un lugar seguro.'
      : 'Necesitás saber la contraseña. Si el PDF abre pero no deja imprimir o copiar, probá con la contraseña vacía. Se guarda una copia sin clave.';
    clearDownload($('protectDownload')); $('protectStatus').textContent = '';
  };
  $('protectMode').onchange = sync; sync();
  $('protectGo').onclick = () => runPdfTool('protect', mode() === 'lock' ? 'Protegiendo…' : 'Quitando la contraseña…', async () => {
    const pdf = file(), password = $('protectPassword').value;
    if (pdf.size > 200 * 1024 * 1024) throw new Error('Elegí un PDF de hasta 200 MB.');
    if (!password && mode() === 'lock') throw new Error('Escribí la contraseña.');
    const lib = await import('./vendor/pdf-lib-cantoo.mjs'), { PDFDocument } = lib;
    const bytes = await pdf.arrayBuffer();
    if (mode() === 'lock') {
      if (password.length < 4) throw new Error('Usá una contraseña de al menos 4 caracteres.');
      if (password !== $('protectConfirm').value) throw new Error('Las contraseñas no coinciden.');
      let doc;
      try { doc = await PDFDocument.load(bytes, { updateMetadata: false }); }
      catch (error) { throw new Error(/encrypt/i.test(error.message) ? 'Este PDF ya tiene contraseña. Quitala primero y después poné la nueva.' : 'No se pudo leer el PDF. Puede estar dañado.'); }
      doc.encrypt({ userPassword: password, ownerPassword: password, permissions: { printing: 'highResolution', modifying: true, copying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true } });
      $('protectPassword').value = $('protectConfirm').value = '';
      return { blob: await save(doc), name: pdfName(pdf.name, '-protegido'), message: 'Listo. El PDF pide la contraseña para abrirse. Probalo antes de borrar el original.' };
    }
    try { await PDFDocument.load(bytes, { updateMetadata: false }); throw new Error('Este PDF no tiene contraseña.'); }
    catch (error) { if (!/encrypt/i.test(error.message)) throw error.message === 'Este PDF no tiene contraseña.' ? error : new Error('No se pudo leer el PDF. Puede estar dañado.'); }
    let doc;
    try { doc = await PDFDocument.load(bytes, { password, updateMetadata: false }); }
    catch (error) { throw new Error(/password|incorrect/i.test(error.message) ? (password ? 'La contraseña no es correcta.' : 'Este PDF pide contraseña para abrirse. Escribila.') : 'No se pudo leer el PDF. Puede estar dañado.'); }
    stripEncryptionLeftovers(doc, lib);
    $('protectPassword').value = '';
    return { blob: await save(doc), name: pdfName(pdf.name, '-sin-clave'), message: 'Listo. Esta copia abre sin contraseña.' };
  });
}

// Firmar
{
  let file = null, preview = null, pageNumber = 1, spot = null, signature = null, renderTask = null;
  const status = text => $('signStatus').textContent = text;
  const pad = $('signPad'), pctx = pad.getContext('2d');
  let drawing = false, inked = false, last = null;

  const ready = () => { $('signGo').disabled = !(file && signature && spot); };
  const hint = () => {
    if (!file) return;
    status(!signature ? 'Ahora hacé tu firma.' : !spot ? 'Tocá la página donde va la firma.' : 'Si está bien ubicada, tocá «Firmar PDF».');
  };

  // Firma dibujada → imagen recortada a su contenido.
  async function padSignature() {
    if (!inked) { signature = null; return; }
    const img = pctx.getImageData(0, 0, pad.width, pad.height), b = opaqueBounds(img.data, pad.width, pad.height);
    if (!b) { signature = null; return; }
    const c = document.createElement('canvas'); c.width = b.width + 8; c.height = b.height + 8;
    c.getContext('2d').drawImage(pad, b.x, b.y, b.width, b.height, 4, 4, b.width, b.height);
    signature = { canvas: c, aspect: c.height / c.width };
  }
  const point = e => { const r = pad.getBoundingClientRect(); return { x: (e.clientX - r.left) * pad.width / r.width, y: (e.clientY - r.top) * pad.height / r.height }; };
  pad.addEventListener('pointerdown', e => { drawing = true; last = point(e); pad.setPointerCapture(e.pointerId); });
  pad.addEventListener('pointermove', e => {
    if (!drawing) return;
    const p = point(e);
    pctx.strokeStyle = '#111'; pctx.lineWidth = 5; pctx.lineCap = pctx.lineJoin = 'round';
    pctx.beginPath(); pctx.moveTo(last.x, last.y); pctx.lineTo(p.x, p.y); pctx.stroke();
    last = p; inked = true;
  });
  const end = async () => { if (!drawing) return; drawing = false; await padSignature(); renderPreview(); ready(); hint(); };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  $('signClear').onclick = () => { pctx.clearRect(0, 0, pad.width, pad.height); inked = false; signature = null; renderPreview(); ready(); hint(); };

  $('signSource').onchange = async () => {
    const image = $('signSource').value === 'image';
    $('signDrawWrap').hidden = image; $('signImageWrap').hidden = !image;
    signature = null; if (!image) await padSignature();
    renderPreview(); ready(); hint();
  };
  $('signImage').onchange = async () => {
    const chosen = $('signImage').files[0]; $('signImage').value = '';
    if (!chosen) return;
    try {
      const bitmap = await decodeImage(chosen), size = fitSize(bitmap.width, bitmap.height, 1200);
      const c = document.createElement('canvas'); c.width = size.width; c.height = size.height;
      const ctx = c.getContext('2d'); ctx.drawImage(bitmap, 0, 0, size.width, size.height); bitmap.close?.();
      const data = ctx.getImageData(0, 0, c.width, c.height); whiteToTransparent(data.data); ctx.putImageData(data, 0, 0);
      const b = opaqueBounds(data.data, c.width, c.height);
      if (!b) throw new Error('No se encontró la firma en la imagen. Probá con una foto sobre papel blanco.');
      const t = document.createElement('canvas'); t.width = b.width; t.height = b.height;
      t.getContext('2d').drawImage(c, b.x, b.y, b.width, b.height, 0, 0, b.width, b.height); c.width = 0;
      signature = { canvas: t, aspect: t.height / t.width };
      renderPreview(); ready(); hint();
    } catch (error) { status(error.message); }
  };

  async function renderPreview() {
    if (!preview) return;
    const canvas = $('signPreview');
    try {
      renderTask?.cancel();
      const page = await preview.getPage(pageNumber), base = page.getViewport({ scale: 1 });
      const width = Math.min(820, Math.max(280, $('signPreviewWrap').clientWidth || 600)) * Math.min(2, devicePixelRatio || 1);
      const viewport = page.getViewport({ scale: width / base.width });
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      const ctx = canvas.getContext('2d');
      renderTask = page.render({ canvasContext: ctx, viewport, background: 'rgb(255,255,255)' });
      await renderTask.promise; renderTask = null;
      if (signature && spot) {
        const w = canvas.width * Number($('signSize').value) / 100, h = w * signature.aspect;
        const r = signatureRect(spot.x, spot.y, 1, 1, canvas.width, canvas.height, w, h);
        ctx.drawImage(signature.canvas, r.x, canvas.height - r.y - h, w, h);
        ctx.strokeStyle = '#0d6b62'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeRect(r.x, canvas.height - r.y - h, w, h);
      }
    } catch (error) { if (error?.name !== 'RenderingCancelledException') status('No se pudo mostrar la página.'); }
  }

  pickPdf('sign', async chosen => {
    file = chosen; spot = null; await preview?.destroy(); preview = null;
    $('signPreviewWrap').hidden = true; $('signPage').disabled = true; ready();
    if (!file) return;
    if (file.size > 200 * 1024 * 1024) { status('Elegí un PDF de hasta 200 MB.'); file = null; return; }
    try {
      const pdfjs = await pdfJS();
      preview = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
      $('signPage').replaceChildren(...Array.from({ length: preview.numPages }, (_, i) => new Option(String(i + 1), String(i + 1))));
      pageNumber = preview.numPages; $('signPage').value = String(pageNumber); $('signPage').disabled = false;
      $('signPreviewWrap').hidden = false; await renderPreview(); hint();
    } catch (error) {
      file = null; status(error?.name === 'PasswordException' ? 'Este PDF tiene contraseña. Quitásela primero con «Contraseña de PDF».' : 'No se pudo leer el PDF.');
    }
  });
  $('signPage').onchange = () => { pageNumber = Number($('signPage').value); renderPreview(); };
  $('signSize').oninput = () => { $('signSizeValue').textContent = $('signSize').value + ' %'; renderPreview(); };
  $('signPreview').addEventListener('click', e => {
    const r = $('signPreview').getBoundingClientRect();
    spot = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    renderPreview(); ready(); hint();
  });
  addEventListener('resize', () => { if (!$('panel-sign').hidden) renderPreview(); });

  $('signGo').onclick = () => runPdfTool('sign', 'Firmando…', async () => {
    const { PDFDocument, degrees } = await pdfLib();
    const doc = await loadPdf(PDFDocument, file);
    const png = await doc.embedPng(await (await canvasBlob(signature.canvas, 'image/png')).arrayBuffer());
    const pages = $('signWhere').value === 'all' ? doc.getPages() : [doc.getPage(pageNumber - 1)];
    for (const page of pages) {
      const g = pageGeometry(page), w = g.width * Number($('signSize').value) / 100, h = w * signature.aspect;
      const r = signatureRect(spot.x, spot.y, 1, 1, g.width, g.height, w, h);
      page.drawImage(png, { ...g.toPage(r.x, r.y), width: w, height: h, rotate: degrees(g.rotation) });
    }
    return { blob: await save(doc), name: pdfName(file.name, '-firmado'), message: 'Listo: firmaste ' + (pages.length === 1 ? 'la página ' + pageNumber : pages.length + ' páginas') + '. Revisalo antes de mandarlo.' };
  });
}

// Completar un formulario PDF: escribir, tildar y elegir en los campos que ya trae el archivo.
{
  const box = $('formsFields');
  let controls = [], loadId = 0;
  const file = pickPdf('forms', async chosen => {
    const id = ++loadId;
    box.replaceChildren(); controls = []; $('formsGo').disabled = true; $('formsOptions').hidden = true;
    if (!chosen) return;
    $('formsStatus').textContent = 'Leyendo el formulario…';
    try {
      const lib = await pdfLib(), doc = await loadPdf(lib.PDFDocument, chosen);
      if (id !== loadId) return;
      const all = doc.getForm().getFields().filter(f => !f.isReadOnly());
      const kind = f => f instanceof lib.PDFTextField ? 'text' : f instanceof lib.PDFCheckBox ? 'check' : f instanceof lib.PDFDropdown ? 'select' : f instanceof lib.PDFOptionList ? 'select' : f instanceof lib.PDFRadioGroup ? 'select' : null;
      const fields = all.filter(kind), labels = labelFields(fields.map(f => f.getName()));
      if (!fields.length) { $('formsStatus').textContent = 'Este PDF no tiene campos para completar. Si es un formulario escaneado, usá «Firmá un PDF» o imprimilo.'; return; }
      fields.slice(0, MAX_FIELDS).forEach((field, i) => {
        const type = kind(field), wrap = document.createElement('div'), inputId = 'formsField' + i;
        wrap.className = 'field';
        const label = document.createElement('label'); label.htmlFor = inputId; label.textContent = labels[i];
        let el;
        if (type === 'text') {
          el = document.createElement(field.isMultiline() ? 'textarea' : 'input');
          if (el.tagName === 'INPUT') el.type = 'text'; else el.rows = 3;
          const max = field.getMaxLength(); if (max) el.maxLength = max;
          el.value = field.getText() ?? '';
        } else if (type === 'check') {
          el = document.createElement('input'); el.type = 'checkbox'; el.checked = field.isChecked();
          label.removeAttribute('for'); label.prepend(el, ' ');
        } else {
          el = document.createElement('select');
          const none = document.createElement('option'); none.value = ''; none.textContent = 'Sin elegir'; el.appendChild(none);
          for (const option of field.getOptions()) { const o = document.createElement('option'); o.value = o.textContent = option; el.appendChild(o); }
          const picked = field.getSelected(); el.value = (Array.isArray(picked) ? picked[0] : picked) ?? '';
        }
        el.id = inputId;
        wrap.appendChild(label); if (type !== 'check') wrap.appendChild(el);
        box.appendChild(wrap); controls.push({ name: field.getName(), label: labels[i], type, el });
      });
      $('formsOptions').hidden = false; $('formsGo').disabled = false;
      $('formsStatus').textContent = fields.length > MAX_FIELDS ? 'El formulario tiene ' + fields.length + ' campos. Se muestran los primeros ' + MAX_FIELDS + '.' : fields.length + (fields.length === 1 ? ' campo para completar.' : ' campos para completar.');
    } catch (error) { if (id === loadId) $('formsStatus').textContent = error.message || 'No se pudo leer el formulario.'; }
  });
  $('formsGo').onclick = () => runPdfTool('forms', 'Completando el formulario…', async () => {
    const lib = await pdfLib(), pdf = file(), doc = await loadPdf(lib.PDFDocument, pdf), form = doc.getForm();
    for (const c of controls) {
      const field = form.getField(c.name);
      if (c.type === 'text') {
        const bad = unsupportedCharacters(c.el.value);
        if (bad.length) throw new Error('«' + c.label + '» tiene caracteres que el PDF no admite: ' + bad.join(' ') + '. Probá solo con letras, números y signos comunes.');
        if (c.el.value) field.setText(c.el.value); else field.setText(undefined);
      } else if (c.type === 'check') { if (c.el.checked) field.check(); else field.uncheck(); }
      else if (c.el.value) field.select(c.el.value);
      else if (field.clear) field.clear();
    }
    if ($('formsFlatten').checked) form.flatten();
    return { blob: await save(doc), name: pdfName(pdf.name, '-completado'), message: $('formsFlatten').checked ? 'Listo. Los datos quedaron fijos en el PDF.' : 'Listo. Podés volver a abrirlo y seguir completándolo.' };
  });
}
