// Escanear documento: fotos de papeles → esquinas ajustables → PDF derecho y legible.
import { $, tick, setDownload, clearDownload, pdfLib, decodeImage, canvasBlob } from './tool-kit.js';
import { fitSize } from './image-core.js';
import { outputSize, orderQuad, warp, enhance, defaultQuad } from './scan-core.js';
import { formatBytes } from './utils-core.js';

const pages = [];
let current = -1, dragging = -1;
const canvas = $('scanCanvas'), ctx = canvas.getContext('2d');
const status = text => $('scanStatus').textContent = text;
let view = { scale: 1 };

async function addPhotos(files) {
  clearDownload($('scanDownload'));
  const first = pages.length;
  for (const file of files) {
    try {
      status('Abriendo ' + file.name + '…');
      const bitmap = await decodeImage(file), size = fitSize(bitmap.width, bitmap.height, 2400);
      const source = document.createElement('canvas'); source.width = size.width; source.height = size.height;
      source.getContext('2d').drawImage(bitmap, 0, 0, size.width, size.height); bitmap.close?.();
      pages.push({ source, quad: defaultQuad(size.width, size.height), filter: $('scanFilter').value });
    } catch (error) { status(error.message); }
    await tick();
  }
  if (pages.length > first) { status(''); edit(first); }
  renderList();
}
$('scanCamera').onchange = () => { addPhotos([...$('scanCamera').files]); $('scanCamera').value = ''; };
$('scanFile').onchange = () => { addPhotos([...$('scanFile').files]); $('scanFile').value = ''; };

function edit(index) {
  current = index;
  const page = pages[index];
  $('scanEditor').hidden = !page;
  if (!page) return;
  $('scanEditing').textContent = 'Editando la página ' + (index + 1) + ' de ' + pages.length + '.';
  $('scanFilter').value = page.filter;
  draw();
  $('scanEditor').scrollIntoView({ block: 'nearest' });
}

function draw() {
  const page = pages[current];
  if (!page) return;
  const maxW = Math.max(260, $('scanEditor').clientWidth || 600), maxH = Math.max(300, innerHeight * 0.7);
  const scale = Math.min(maxW / page.source.width, maxH / page.source.height, 1);
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.style.width = Math.round(page.source.width * scale) + 'px';
  canvas.width = Math.round(page.source.width * scale * dpr); canvas.height = Math.round(page.source.height * scale * dpr);
  view = { scale: scale * dpr, css: scale };
  ctx.drawImage(page.source, 0, 0, canvas.width, canvas.height);
  const q = page.quad.map(p => ({ x: p.x * view.scale, y: p.y * view.scale }));
  ctx.fillStyle = 'rgba(13,107,98,.15)'; ctx.strokeStyle = '#0d6b62'; ctx.lineWidth = 3 * dpr;
  ctx.beginPath(); q.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fill(); ctx.stroke();
  for (const p of q) {
    ctx.beginPath(); ctx.arc(p.x, p.y, 13 * dpr, 0, Math.PI * 2);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 4 * dpr; ctx.stroke();
  }
}

function toImage(e) {
  const r = canvas.getBoundingClientRect(), page = pages[current];
  return {
    x: Math.min(page.source.width, Math.max(0, (e.clientX - r.left) / r.width * page.source.width)),
    y: Math.min(page.source.height, Math.max(0, (e.clientY - r.top) / r.height * page.source.height))
  };
}
canvas.addEventListener('pointerdown', e => {
  const page = pages[current]; if (!page) return;
  const p = toImage(e), reach = 36 / view.css;
  let best = -1, bestDist = Infinity;
  page.quad.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bestDist) { bestDist = d; best = i; } });
  if (bestDist <= reach) { dragging = best; canvas.setPointerCapture(e.pointerId); e.preventDefault(); }
});
canvas.addEventListener('pointermove', e => { if (dragging < 0) return; pages[current].quad[dragging] = toImage(e); draw(); });
const release = () => { if (dragging < 0) return; dragging = -1; pages[current].quad = orderQuad(pages[current].quad); draw(); clearDownload($('scanDownload')); };
canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
addEventListener('resize', () => { if (!$('panel-scan').hidden && current >= 0) draw(); });

$('scanFilter').onchange = () => { if (pages[current]) { pages[current].filter = $('scanFilter').value; clearDownload($('scanDownload')); } };
$('scanResetCorners').onclick = () => { const p = pages[current]; if (!p) return; p.quad = defaultQuad(p.source.width, p.source.height, 0); draw(); };
$('scanRotate').onclick = () => {
  const p = pages[current]; if (!p) return;
  const r = document.createElement('canvas'); r.width = p.source.height; r.height = p.source.width;
  const c = r.getContext('2d'); c.translate(r.width, 0); c.rotate(Math.PI / 2); c.drawImage(p.source, 0, 0);
  const oldH = p.source.height;
  p.quad = orderQuad(p.quad.map(q => ({ x: oldH - q.y, y: q.x })));
  p.source.width = 0; p.source = r; draw(); clearDownload($('scanDownload'));
};
$('scanDone').onclick = () => { current = -1; $('scanEditor').hidden = true; renderList(); status(pages.length + (pages.length === 1 ? ' página lista.' : ' páginas listas.') + ' Podés agregar más o crear el PDF.'); };

function renderList() {
  const list = $('scanList'); list.replaceChildren();
  pages.forEach((page, i) => {
    const li = document.createElement('li'); li.className = 'file-item';
    const label = document.createElement('span'); label.className = 'grow'; label.textContent = 'Página ' + (i + 1); li.appendChild(label);
    const actions = document.createElement('div'); actions.className = 'actions';
    const button = (text, aria, fn, disabled) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = text; b.setAttribute('aria-label', aria); b.disabled = !!disabled; b.onclick = fn; actions.appendChild(b); };
    button('Editar', 'Editar página ' + (i + 1), () => edit(i));
    button('↑', 'Subir página ' + (i + 1), () => { [pages[i - 1], pages[i]] = [pages[i], pages[i - 1]]; renderList(); clearDownload($('scanDownload')); }, i === 0);
    button('↓', 'Bajar página ' + (i + 1), () => { [pages[i + 1], pages[i]] = [pages[i], pages[i + 1]]; renderList(); clearDownload($('scanDownload')); }, i === pages.length - 1);
    button('Quitar', 'Quitar página ' + (i + 1), () => { pages[i].source.width = 0; pages.splice(i, 1); if (current >= pages.length) current = pages.length - 1; if (current === i || !pages.length) { $('scanEditor').hidden = true; current = -1; } renderList(); clearDownload($('scanDownload')); });
    li.appendChild(actions); list.appendChild(li);
  });
  $('scanGo').disabled = !pages.length;
  $('scanGo').textContent = pages.length > 1 ? 'Crear PDF de ' + pages.length + ' páginas' : 'Crear PDF';
}

$('scanGo').onclick = async () => {
  if (!pages.length) return;
  $('scanGo').disabled = true; clearDownload($('scanDownload'));
  try {
    const { PDFDocument } = await pdfLib(), doc = await PDFDocument.create();
    for (let i = 0; i < pages.length; i++) {
      status('Enderezando la página ' + (i + 1) + ' de ' + pages.length + '…'); await tick();
      const page = pages[i], src = page.source.getContext('2d').getImageData(0, 0, page.source.width, page.source.height);
      const size = outputSize(page.quad, 2000);
      const pixels = enhance(warp({ data: src.data, width: src.width, height: src.height }, page.quad, size.width, size.height), size.width, size.height, page.filter);
      const out = document.createElement('canvas'); out.width = size.width; out.height = size.height;
      out.getContext('2d').putImageData(new ImageData(pixels, size.width, size.height), 0, 0);
      const jpg = await canvasBlob(out, 'image/jpeg', page.filter === 'bw' ? 0.8 : 0.85); out.width = 0;
      const image = await doc.embedJpg(await jpg.arrayBuffer());
      const portrait = size.height >= size.width;
      const w = portrait ? 595.28 : 595.28 * size.width / size.height, h = portrait ? 595.28 * size.height / size.width : 595.28;
      doc.addPage([w, h]).drawImage(image, { x: 0, y: 0, width: w, height: h });
    }
    const blob = new Blob([await doc.save()], { type: 'application/pdf' });
    setDownload($('scanDownload'), blob, 'escaneo-' + new Date().toISOString().slice(0, 10) + '.pdf');
    status('Listo: ' + pages.length + (pages.length === 1 ? ' página' : ' páginas') + ' · ' + formatBytes(blob.size) + '.');
  } catch (error) { status(error.message || 'No se pudo crear el PDF.'); }
  finally { $('scanGo').disabled = !pages.length; }
};
renderList();
