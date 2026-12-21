// Ayudas compartidas por las herramientas nuevas: descargas, imágenes y carga de librerías.
import { script } from './documents.js?v=usability-1';
import { isHeicBytes, isHeicName } from './image-core.js';

export const $ = id => document.getElementById(id);
export const tick = () => new Promise(resolve => setTimeout(resolve, 0));
export const isAbort = error => error?.name === 'AbortError';
export { script };

// Enlace de descarga: libera el anterior para no acumular memoria.
const urls = new WeakMap();
export function setDownload(link, blob, name) {
  clearDownload(link);
  const url = URL.createObjectURL(blob);
  urls.set(link, url);
  link.href = url; link.download = name; link.hidden = false;
}
export function clearDownload(link) {
  const url = urls.get(link);
  if (url) URL.revokeObjectURL(url);
  urls.delete(link); link.hidden = true; link.removeAttribute('href');
}

export async function zipLib() { await script('./vendor/jszip.min.js'); return window.JSZip; }
export async function pdfLib() { await script('./vendor/pdf-lib.min.js'); return window.PDFLib; }
export async function pdfJS() {
  const lib = await import('./vendor/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
  return lib;
}

export async function looksHeic(file) {
  if (isHeicName(file.name, file.type)) return true;
  return isHeicBytes(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
}

// HEIC a otro formato con libheif (Safari también lo abre solo, pero así funciona en todos).
export async function heicToBlob(file, type = 'image/png', quality = 0.92) {
  const { heicTo } = await import('./vendor/heic-to.mjs');
  return heicTo({ blob: file, type, quality });
}

// Abre cualquier imagen (también HEIC) respetando la orientación de la foto.
export async function decodeImage(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch (error) {
    if (!(await looksHeic(file))) throw new Error('No se pudo abrir ' + file.name + '. Probá con JPG, PNG, WebP o HEIC.');
  }
  const { heicTo } = await import('./vendor/heic-to.mjs');
  return heicTo({ blob: file, type: 'bitmap' });
}

export function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('El navegador no pudo crear la imagen.')), type, quality));
}

// Lista simple de archivos elegidos (nombre y peso), con botón para quitar.
export function renderFiles(list, files, onRemove, describe) {
  list.replaceChildren();
  files.forEach((file, index) => {
    const li = document.createElement('li'); li.className = 'file-item';
    const label = document.createElement('span'); label.className = 'grow';
    label.textContent = describe ? describe(file, index) : file.name;
    li.appendChild(label);
    if (onRemove) {
      const remove = document.createElement('button'); remove.className = 'btn'; remove.type = 'button';
      remove.textContent = 'Quitar'; remove.setAttribute('aria-label', 'Quitar ' + file.name);
      remove.onclick = () => onRemove(index);
      li.appendChild(remove);
    }
    list.appendChild(li);
  });
}

// Lee un PDF con pdf-lib y traduce los errores habituales.
export async function loadPdf(PDFDocument, file, options = {}) {
  if (file.size > 200 * 1024 * 1024) throw new Error('Elegí un PDF de hasta 200 MB.');
  try { return await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false, ...options }); }
  catch (error) {
    if (/encrypt/i.test(error.message)) throw new Error('Este PDF tiene contraseña. Quitásela primero con «Contraseña de PDF».');
    throw new Error('No se pudo leer el PDF. Puede estar dañado.');
  }
}

export function pdfName(name, suffix) {
  return (String(name).replace(/\.pdf$/i, '') || 'documento') + suffix + '.pdf';
}
