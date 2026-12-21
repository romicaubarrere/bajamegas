// Utilidades: códigos QR y archivos ZIP.
import { $, setDownload, clearDownload, zipLib, canvasBlob, renderFiles } from './tool-kit.js';
import { wifiPayload, qrSvg, formatBytes, uniqueNames, zipEntryLabel } from './utils-core.js';

// Código QR: se regenera al escribir.
{
  const status = text => $('qrStatus').textContent = text;
  let timer = null;
  const payload = () => $('qrType').value === 'wifi'
    ? wifiPayload({ ssid: $('qrSsid').value, password: $('qrPassword').value, security: $('qrSecurity').value })
    : $('qrText').value.trim();

  async function render() {
    clearDownload($('qrPng')); clearDownload($('qrSvg'));
    let data;
    try { data = payload(); } catch (error) { $('qrResult').hidden = true; status(error.message); return; }
    if (!data) { $('qrResult').hidden = true; status(''); return; }
    const { default: qrcode } = await import('./vendor/qrcode.mjs');
    let qr;
    try { qr = qrcode(0, 'M'); qr.addData(String.fromCharCode(...new TextEncoder().encode(data)), 'Byte'); qr.make(); }
    catch { $('qrResult').hidden = true; status('Es demasiado texto para un código QR. Acortalo (por ejemplo, con un enlace más corto).'); return; }
    const modules = qr.getModuleCount(), margin = 4, total = modules + margin * 2, size = Number($('qrSize').value);
    const canvas = $('qrCanvas'), cell = Math.max(1, Math.floor(size / total));
    canvas.width = canvas.height = cell * total;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.fillStyle = '#000';
    for (let r = 0; r < modules; r++) for (let c = 0; c < modules; c++) if (qr.isDark(r, c)) ctx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
    $('qrResult').hidden = false;
    const name = $('qrType').value === 'wifi' ? 'qr-wifi' : 'codigo-qr';
    setDownload($('qrPng'), await canvasBlob(canvas, 'image/png'), name + '.png'); $('qrPng').textContent = 'Descargar PNG';
    setDownload($('qrSvg'), new Blob([qrSvg(qr, { margin })], { type: 'image/svg+xml' }), name + '.svg'); $('qrSvg').textContent = 'Descargar SVG';
    status(data.length > 300 ? 'Listo. Es mucho texto: el código queda denso y puede costar leerlo desde lejos.' : 'Listo. Probalo con la cámara de tu celular.');
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(render, 250); };
  for (const id of ['qrText', 'qrSsid', 'qrPassword']) $(id).addEventListener('input', later);
  for (const id of ['qrSecurity', 'qrSize']) $(id).addEventListener('change', render);
  $('qrType').onchange = () => { const wifi = $('qrType').value === 'wifi'; $('qrTextWrap').hidden = wifi; $('qrWifiWrap').hidden = !wifi; render(); };
}

// ZIP: comprimir y abrir
{
  let files = [];
  const status = text => $('zipStatus').textContent = text;
  const sync = () => {
    const pack = $('zipMode').value === 'pack';
    $('zipPackWrap').hidden = !pack; $('zipUnpackWrap').hidden = pack; status('');
  };
  $('zipMode').onchange = sync; sync();
  const refresh = () => {
    renderFiles($('zipList'), files, i => { files.splice(i, 1); clearDownload($('zipDownload')); refresh(); }, f => f.name + ' · ' + formatBytes(f.size));
    $('zipGo').disabled = !files.length;
  };
  $('zipFile').onchange = () => { files = [...files, ...$('zipFile').files]; $('zipFile').value = ''; clearDownload($('zipDownload')); status(''); refresh(); };
  $('zipGo').onclick = async () => {
    const total = files.reduce((t, f) => t + f.size, 0);
    if (total > 1024 * 1024 * 1024) { status('Elegí hasta 1 GB en total.'); return; }
    $('zipGo').disabled = true; clearDownload($('zipDownload'));
    try {
      const JSZip = await zipLib(), zip = new JSZip(), names = uniqueNames(files.map(f => f.name));
      files.forEach((f, i) => zip.file(names[i], f, { date: new Date(f.lastModified || Date.now()) }));
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } }, meta => status('Comprimiendo · ' + Math.round(meta.percent) + '%'));
      const name = ($('zipName').value.trim().replace(/[\\/:*?"<>|]+/g, '-').replace(/\.zip$/i, '') || 'archivos') + '.zip';
      setDownload($('zipDownload'), blob, name);
      status('Listo: ' + files.length + (files.length === 1 ? ' archivo' : ' archivos') + ' · ' + formatBytes(total) + ' → ' + formatBytes(blob.size) + '.');
    } catch (error) { status(error.message || 'No se pudo crear el ZIP.'); }
    finally { $('zipGo').disabled = !files.length; }
  };

  const links = [];
  $('unzipFile').onchange = async () => {
    const file = $('unzipFile').files[0]; $('unzipFile').value = '';
    links.splice(0).forEach(clearDownload); $('unzipList').replaceChildren();
    if (!file) return;
    if (file.size > 500 * 1024 * 1024) { status('Elegí un ZIP de hasta 500 MB.'); return; }
    try {
      status('Abriendo ' + file.name + '…');
      const JSZip = await zipLib(), zip = await JSZip.loadAsync(file);
      const entries = Object.values(zip.files).filter(e => !e.dir && !/(^|\/)(__MACOSX|\.DS_Store)/.test(e.name));
      if (!entries.length) { status('El ZIP está vacío.'); return; }
      for (const entry of entries.slice(0, 1000)) {
        const li = document.createElement('li'); li.className = 'file-item';
        const label = zipEntryLabel(entry.name), size = entry._data?.uncompressedSize;
        const text = document.createElement('span'); text.className = 'grow';
        text.textContent = (label.folder ? label.folder + '/' : '') + label.name + (Number.isFinite(size) ? ' · ' + formatBytes(size) : '');
        const link = document.createElement('a'); link.className = 'btn'; link.textContent = 'Preparar'; link.setAttribute('role', 'button'); link.tabIndex = 0;
        link.setAttribute('aria-label', 'Preparar descarga de ' + label.name);
        link.onclick = async e => {
          if (link.href) return;
          e.preventDefault();
          if (Number.isFinite(size) && size > 500 * 1024 * 1024) { status(label.name + ' es demasiado grande para abrirlo acá.'); return; }
          try {
            link.textContent = 'Abriendo…';
            setDownload(link, await entry.async('blob'), label.name); links.push(link);
            link.textContent = 'Descargar'; link.setAttribute('aria-label', 'Descargar ' + label.name); link.click();
          } catch { link.textContent = 'Preparar'; status('No se pudo sacar ' + label.name + '. Si el ZIP tiene contraseña, este navegador no puede abrirlo.'); }
        };
        link.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); link.click(); } };
        li.append(text, link); $('unzipList').appendChild(li);
      }
      status(entries.length + (entries.length === 1 ? ' archivo' : ' archivos') + ' adentro' + (entries.length > 1000 ? ' (se muestran los primeros 1000)' : '') + '. Tocá «Preparar» en el que quieras sacar.');
    } catch { status('No se pudo abrir el ZIP. Puede estar dañado o no ser un ZIP.'); }
  };
}
