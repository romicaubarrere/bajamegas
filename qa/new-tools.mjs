// Prueba en Chromium las 14 herramientas nuevas con archivos sintéticos.
// Los motores que se descargan de internet (OCR y quitar fondo) se prueban solo con REAL_ENGINES=1 (en CI).
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const server = spawn('python3', ['-m', 'http.server', '4176', '--bind', '127.0.0.1'], { stdio: 'ignore' });
const url = 'http://127.0.0.1:4176/';
const real = process.env.REAL_ENGINES === '1' || process.env.CI === 'true';
const require = createRequire(import.meta.url);
const lib = await import('../vendor/pdf-lib-cantoo.mjs');
const failures = [];
let browser, page;

const step = async (label, fn) => {
  try { await fn(); console.log('PASS ' + label); }
  catch (e) {
    failures.push(label + ': ' + e.message.split('\n')[0]);
    await page?.screenshot({ path: 'qa-artifacts/tools-' + label.replaceAll(' ', '-') + '-failure.png', fullPage: true }).catch(() => {});
  }
};
const open = async id => { await page.evaluate(h => location.hash = h, id); await page.locator('#panel-' + id).waitFor({ state: 'visible' }); };
const download = async locator => {
  await locator.waitFor({ state: 'visible', timeout: 60000 });
  const [d] = await Promise.all([page.waitForEvent('download'), locator.click()]);
  const out = { name: d.suggestedFilename(), bytes: await readFile(await d.path()) };
  await writeFile('qa-artifacts/out-' + out.name, out.bytes); // resultados para revisar a ojo
  return out;
};
// Texto de un PDF, leído con PDF.js en la página.
const pdfText = bytes => page.evaluate(async data => {
  const pdfjs = await import('./vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise, out = [];
  for (let i = 1; i <= pdf.numPages; i++) out.push((await (await pdf.getPage(i)).getTextContent()).items.map(t => t.str).join(' '));
  return out;
}, Array.from(bytes));
const image = (w, h, type = 'image/png', text = '') => page.evaluate(async ({ w, h, type, text }) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#d8c39a'); g.addColorStop(1, '#2f5d50'); x.fillStyle = g; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 400; i++) { x.fillStyle = `hsl(${i * 37 % 360} 60% 50%)`; x.fillRect((i * 97) % w, (i * 57) % h, 18, 18); }
  if (text) { x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#000'; x.font = '64px Arial'; x.fillText(text, 40, h / 2); }
  const blob = await new Promise(r => c.toBlob(r, type, 0.95)); return Array.from(new Uint8Array(await blob.arrayBuffer()));
}, { w, h, type, text }).then(a => Buffer.from(a));
const wav = seconds => {
  const rate = 44100, n = rate * seconds, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF'); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { const v = Math.round(Math.sin(2 * Math.PI * 440 * i / rate) * 12000); b.writeInt16LE(v, 44 + i * 4); b.writeInt16LE(v, 46 + i * 4); }
  return b;
};
const video = () => page.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 320; c.height = 240; const x = c.getContext('2d');
  const audio = new AudioContext(), osc = audio.createOscillator(), dest = audio.createMediaStreamDestination(); osc.connect(dest); osc.start();
  const stream = new MediaStream([...c.captureStream(15).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' }), chunks = []; rec.ondataavailable = e => chunks.push(e.data);
  const done = new Promise(r => rec.onstop = r); rec.start(); let f = 0;
  const t = setInterval(() => { x.fillStyle = f++ % 2 ? '#315c43' : '#e6d9ae'; x.fillRect(0, 0, 320, 240); x.fillStyle = '#000'; x.font = '30px Arial'; x.fillText('QA ' + f, 20, 60); }, 66);
  await new Promise(r => setTimeout(r, 3200)); rec.stop(); await done; clearInterval(t); osc.stop(); audio.close(); stream.getTracks().forEach(k => k.stop());
  return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
}).then(a => Buffer.from(a));
async function samplePdf() {
  const doc = await lib.PDFDocument.create(), font = await doc.embedFont(lib.StandardFonts.Helvetica);
  for (let i = 1; i <= 3; i++) { const p = doc.addPage([595, 842]); p.drawText('Hoja ' + i, { x: 60, y: 760, size: 24, font }); if (i === 3) p.setRotation(lib.degrees(90)); }
  return Buffer.from(await doc.save());
}
const pdfFile = async name => ({ name, mimeType: 'application/pdf', buffer: await samplePdf() });

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await mkdir('qa-artifacts', { recursive: true });
  browser = await chromium.launch({ headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) errors.push('CSP: ' + m.text().slice(0, 200)); });
  await page.goto(url, { waitUntil: 'load' });
  await page.locator('#openSearch').waitFor();

  await step('menu con las herramientas nuevas', async () => {
    await page.locator('#openSearch').click();
    for (const group of ['Imágenes', 'Utilidades']) await page.locator('#searchResults .menu-group', { hasText: group }).waitFor();
    await page.locator('#toolSearch').fill('iphone');
    await page.locator('#searchResults .search-result', { hasText: 'HEIC a JPG' }).click();
    await page.locator('#panel-heic').waitFor({ state: 'visible' });
  });

  await step('comprimir fotos', async () => {
    await open('photo');
    await page.locator('#photoFile').setInputFiles([{ name: 'grande.png', mimeType: 'image/png', buffer: await image(3000, 2000) }, { name: 'otra.png', mimeType: 'image/png', buffer: await image(1200, 900) }]);
    await page.locator('#photoGo').click();
    const zip = await download(page.locator('#photoDownload'));
    assert.match(zip.name, /\.zip$/); assert.equal(zip.bytes.subarray(0, 2).toString(), 'PK');
    assert.match(await page.locator('#photoStatus').innerText(), /En total/);
    await page.locator('#photoList .btn').first().click(); // quitar una
    await page.locator('#photoGo').click();
    const one = await download(page.locator('#photoDownload'));
    assert.match(one.name, /-liviana\.jpg$/); assert.equal(one.bytes[0], 0xff); assert.equal(one.bytes[1], 0xd8);
  });

  await step('HEIC a JPG', async () => {
    await open('heic');
    await page.locator('#heicFile').setInputFiles('qa/fixtures/sample.heic');
    await page.locator('#heicGo').click();
    const out = await download(page.locator('#heicDownload'));
    assert.equal(out.name, 'sample.jpg'); assert.equal(out.bytes[0], 0xff); assert.equal(out.bytes[1], 0xd8);
    // Una foto HEIC también entra en «Comprimir fotos».
    await open('photo'); await page.locator('#photoList .btn').first().click().catch(() => {});
    await page.locator('#photoFile').setInputFiles('qa/fixtures/sample.heic'); await page.locator('#photoGo').click();
    assert.match((await download(page.locator('#photoDownload'))).name, /sample-liviana\.jpg/);
  });

  await step('firmar PDF', async () => {
    await open('sign');
    await page.locator('#signFile').setInputFiles(await pdfFile('contrato.pdf'));
    await page.locator('#signPreviewWrap').waitFor({ state: 'visible' });
    await page.locator('#signPad').scrollIntoViewIfNeeded();
    const pad = await page.locator('#signPad').boundingBox();
    await page.mouse.move(pad.x + 40, pad.y + pad.height * 0.7); await page.mouse.down();
    for (let i = 1; i <= 20; i++) await page.mouse.move(pad.x + 40 + i * 12, pad.y + pad.height * (0.7 - Math.sin(i / 3) * 0.3));
    await page.mouse.up();
    await page.locator('#signPage').selectOption('3');
    await page.waitForFunction(() => { const c = document.getElementById('signPreview'); return c.width > c.height; });
    await page.waitForTimeout(300);
    const prev = await page.locator('#signPreview').boundingBox();
    await page.locator('#signPreview').click({ position: { x: prev.width * 0.7, y: prev.height * 0.85 } });
    await page.locator('#signStatus', { hasText: 'Firmar PDF' }).waitFor();
    await page.locator('#signGo').click();
    const out = await download(page.locator('#signDownload'));
    const doc = await lib.PDFDocument.load(out.bytes);
    assert.equal(doc.getPageCount(), 3);
    assert.ok(out.bytes.includes('/Subtype /Image') || out.bytes.toString('latin1').includes('/Image'), 'la firma es una imagen en el PDF');
  });

  await step('escanear documento', async () => {
    await open('scan');
    await page.locator('#scanFile').setInputFiles([{ name: 'hoja1.jpg', mimeType: 'image/jpeg', buffer: await image(1600, 1200, 'image/jpeg') }, { name: 'hoja2.jpg', mimeType: 'image/jpeg', buffer: await image(1200, 1600, 'image/jpeg') }]);
    await page.locator('#scanEditor').waitFor({ state: 'visible' });
    await page.locator('#scanCanvas').scrollIntoViewIfNeeded();
    const box = await page.locator('#scanCanvas').boundingBox();
    await page.mouse.move(box.x + box.width * 0.04, box.y + box.height * 0.04); await page.mouse.down(); await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.12, { steps: 4 }); await page.mouse.up();
    await page.locator('#scanFilter').selectOption('bw'); await page.locator('#scanRotate').click(); await page.locator('#scanDone').click();
    await page.locator('#scanGo').click();
    const out = await download(page.locator('#scanDownload'));
    assert.equal((await lib.PDFDocument.load(out.bytes)).getPageCount(), 2);
  });

  await step('contraseña de PDF', async () => {
    await open('protect');
    await page.locator('#protectFile').setInputFiles(await pdfFile('privado.pdf'));
    await page.locator('#protectPassword').fill('Clave-QA-1'); await page.locator('#protectConfirm').fill('otra');
    await page.locator('#protectGo').click(); await page.locator('#protectStatus', { hasText: 'no coinciden' }).waitFor();
    await page.locator('#protectConfirm').fill('Clave-QA-1'); await page.locator('#protectGo').click();
    const locked = await download(page.locator('#protectDownload'));
    await assert.rejects(lib.PDFDocument.load(locked.bytes), /encrypted/i);
    assert.equal((await lib.PDFDocument.load(locked.bytes, { password: 'Clave-QA-1' })).getPageCount(), 3);
    await page.locator('#protectMode').selectOption('unlock');
    await page.locator('#protectFile').setInputFiles({ name: 'privado-protegido.pdf', mimeType: 'application/pdf', buffer: locked.bytes });
    await page.locator('#protectPassword').fill('mal'); await page.locator('#protectGo').click(); await page.locator('#protectStatus', { hasText: 'no es correcta' }).waitFor();
    await page.locator('#protectPassword').fill('Clave-QA-1'); await page.locator('#protectGo').click();
    const open2 = await download(page.locator('#protectDownload'));
    assert.equal((await lib.PDFDocument.load(open2.bytes)).getPageCount(), 3);
    assert.match((await pdfText(open2.bytes))[0], /Hoja 1/);
    // Las demás herramientas avisan si el PDF tiene contraseña.
    await open('numbers'); await page.locator('#numbersFile').setInputFiles({ name: 'x.pdf', mimeType: 'application/pdf', buffer: locked.bytes });
    await page.locator('#numbersGo').click(); await page.locator('#numbersStatus', { hasText: 'tiene contraseña' }).waitFor();
  });

  await step('numerar páginas', async () => {
    await open('numbers');
    await page.locator('#numbersFile').setInputFiles(await pdfFile('informe.pdf'));
    await page.locator('#numbersFormat').selectOption('of'); await page.locator('#numbersPosition').selectOption('bottom-right');
    await page.locator('#numbersGo').click();
    const text = await pdfText((await download(page.locator('#numbersDownload'))).bytes);
    assert.match(text[0], /1 de 3/); assert.match(text[2], /3 de 3/);
  });

  await step('marca de agua', async () => {
    await open('watermark');
    await page.locator('#watermarkFile').setInputFiles(await pdfFile('informe.pdf'));
    await page.locator('#watermarkText').fill('😀'); await page.locator('#watermarkGo').click();
    await page.locator('#watermarkStatus', { hasText: 'no se pueden usar' }).waitFor();
    await page.locator('#watermarkText').fill('COPIA ÚNICA'); await page.locator('#watermarkGo').click();
    let text = await pdfText((await download(page.locator('#watermarkDownload'))).bytes);
    assert.ok(text.every(t => /COPIA ÚNICA/.test(t)), 'en todas las páginas');
    await page.locator('#watermarkLayout').selectOption('tiled'); await page.locator('#watermarkGo').click();
    text = await pdfText((await download(page.locator('#watermarkDownload'))).bytes);
    assert.ok((text[0].match(/COPIA/g) || []).length > 5, 'repetida');
  });

  const clip = await video();
  await step('extraer audio', async () => {
    await open('audio');
    await page.locator('#audioFile').setInputFiles({ name: 'charla.webm', mimeType: 'video/webm', buffer: clip });
    await page.locator('#audioGo').click();
    const out = await download(page.locator('#audioDownload'));
    assert.equal(out.name, 'charla.mp3'); assert.equal(out.bytes[0], 0xff); assert.ok(out.bytes.length > 20000, 'mp3 de ~3 s');
  });

  await step('recortar audio', async () => {
    await open('trim');
    await page.locator('#trimFile').setInputFiles({ name: 'tono.wav', mimeType: 'audio/wav', buffer: wav(6) });
    await page.locator('#trimEditor').waitFor({ state: 'visible' });
    await page.locator('#trimStart').fill('1'); await page.locator('#trimEnd').fill('0:03');
    await page.locator('#trimGo').click();
    const out = await download(page.locator('#trimDownload'));
    assert.equal(out.name, 'tono-recorte.mp3');
    assert.ok(out.bytes.length > 35000 && out.bytes.length < 70000, '2 s a 192 kbps ≈ 48 KB: ' + out.bytes.length);
    await page.locator('#trimEnd').fill('0:00'); await page.locator('#trimGo').click(); await page.locator('#trimStatus', { hasText: 'posterior' }).waitFor();
  });

  await step('recortar video', async () => {
    await open('trim');
    await page.locator('#trimFile').setInputFiles({ name: 'clip.webm', mimeType: 'video/webm', buffer: clip });
    await page.locator('#trimEditor').waitFor({ state: 'visible' });
    await page.locator('#trimStart').fill('0.5'); await page.locator('#trimEnd').fill('1.7');
    await page.locator('#trimGo').click();
    const out = await download(page.locator('#trimDownload'));
    assert.match(out.name, /^clip-recorte\.(webm|mp4)$/); assert.ok(out.bytes.length > 1000);
  });

  await step('video a GIF', async () => {
    await open('gif');
    await page.locator('#gifFile').setInputFiles({ name: 'clip.webm', mimeType: 'video/webm', buffer: clip });
    await page.locator('#gifEditor').waitFor({ state: 'visible' });
    await page.locator('#gifLength').selectOption('2'); await page.locator('#gifWidth').selectOption('320'); await page.locator('#gifFps').selectOption('8');
    await page.locator('#gifGo').click();
    const out = await download(page.locator('#gifDownload'));
    assert.equal(out.bytes.subarray(0, 6).toString(), 'GIF89a');
    assert.match(await page.locator('#gifStatus').innerText(), /16 cuadros/);
  });

  await step('código QR', async () => {
    await open('qr');
    await page.locator('#qrText').fill('https://romicaubarrere.github.io/bajamegas/?ñ=1');
    const png = await download(page.locator('#qrPng'));
    assert.equal(png.bytes.subarray(1, 4).toString(), 'PNG');
    const svg = await download(page.locator('#qrSvg'));
    assert.match(svg.bytes.toString(), /^<svg/);
    await page.locator('#qrType').selectOption('wifi'); await page.locator('#qrSsid').fill('Casa');
    await page.locator('#qrStatus', { hasText: 'contraseña' }).waitFor();
    await page.locator('#qrPassword').fill('secreta123'); await page.locator('#qrStatus', { hasText: 'Listo' }).waitFor();
  });

  await step('ZIP: comprimir y abrir', async () => {
    await open('zip');
    await page.locator('#zipFile').setInputFiles([{ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hola cajito '.repeat(200)) }, { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('segundo') }]);
    await page.locator('#zipName').fill('paquete'); await page.locator('#zipGo').click();
    const zip = await download(page.locator('#zipDownload'));
    assert.equal(zip.name, 'paquete.zip');
    await page.locator('#zipMode').selectOption('unpack');
    await page.locator('#unzipFile').setInputFiles({ name: 'paquete.zip', mimeType: 'application/zip', buffer: zip.bytes });
    await page.locator('#unzipList .file-item').nth(1).waitFor();
    assert.match(await page.locator('#unzipList').innerText(), /a \(2\)\.txt/);
    const [d] = await Promise.all([page.waitForEvent('download'), page.locator('#unzipList .file-item').nth(1).locator('a').click()]);
    assert.equal(await readFile(await d.path(), 'utf8'), 'segundo');
  });

  if (real) {
    await step('texto de una foto (OCR real)', async () => {
      await open('imgtext');
      await page.locator('#imgtextFile').setInputFiles({ name: 'cartel.png', mimeType: 'image/png', buffer: await image(1200, 300, 'image/png', 'HOLA MUNDO') });
      await page.locator('#imgtextLanguage').selectOption('spa'); await page.locator('#imgtextGo').click();
      await page.locator('#imgtextResult').waitFor({ state: 'visible', timeout: 120000 });
      assert.match(await page.locator('#imgtextOutput').inputValue(), /hola\s+mundo/i);
    });
    await step('quitar fondo (modelo real)', async () => {
      await open('bg');
      await page.locator('#bgFile').setInputFiles({ name: 'foto.png', mimeType: 'image/png', buffer: await image(640, 480) });
      await page.locator('#bgGo').click();
      const out = await download(page.locator('#bgDownload').filter({ hasText: 'Descargar' }));
      assert.equal(out.name, 'foto-sin-fondo.png'); assert.equal(out.bytes.subarray(1, 4).toString(), 'PNG');
    });
  } else console.log('SKIP OCR y quitar fondo: necesitan descargar motores (REAL_ENGINES=1)');

  await step('sin errores de página ni de CSP', async () => assert.deepEqual(errors, []));

  // Celular: sin desborde horizontal y sin problemas de accesibilidad en los paneles nuevos.
  const axe = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');
  for (const theme of ['light', 'dark']) {
    const mobile = await browser.newContext({ viewport: { width: 360, height: 760 }, colorScheme: theme, isMobile: true, hasTouch: true });
    page = await mobile.newPage(); await page.goto(url, { waitUntil: 'load' });
    for (const id of ['photo', 'heic', 'imgtext', 'bg', 'sign', 'scan', 'protect', 'numbers', 'watermark', 'audio', 'trim', 'gif', 'qr', 'zip']) {
      await step('celular ' + theme + ' ' + id, async () => {
        await open(id);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'desborde horizontal');
        await page.evaluate(axe);
        const audit = await page.evaluate(() => window.axe.run(document.querySelector('main'), { preload: false, runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }));
        assert.equal(audit.violations.length, 0, audit.violations.map(v => v.id + ' ' + v.nodes[0]?.target).join(', '));
      });
    }
    await mobile.close();
  }
} finally { await browser?.close(); server.kill(); }
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
