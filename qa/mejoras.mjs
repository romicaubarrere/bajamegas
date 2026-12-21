// Prueba compartir archivos al celular, accesos rápidos, barras de progreso y descarga sin conexión.
import { chromium, webkit, devices } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
const PORT = 4175, url = 'http://127.0.0.1:' + PORT + '/';
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { stdio: 'ignore' });
const failures = [];
let page;
const step = async (label, fn) => {
  try { await fn(); console.log('PASS mejoras ' + label); }
  catch (e) { failures.push(label + ': ' + e.message.split('\n').slice(0, 6).join(' | ')); await page?.screenshot({ path: 'qa-artifacts/mejoras-' + label.replaceAll(/\W+/g, '-') + '.png' }).catch(() => {}); }
};
// Un PDF mínimo válido (una página en blanco).
const PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R/Size 4>>\n%%EOF';

async function shareFiles(p, files) {
  await p.evaluate(files => {
    const form = document.createElement('form');
    form.method = 'POST'; form.action = './share-target'; form.enctype = 'multipart/form-data';
    const input = document.createElement('input'); input.type = 'file'; input.name = 'files'; input.multiple = true;
    const transfer = new DataTransfer();
    for (const f of files) transfer.items.add(new File([f.body], f.name, { type: f.type }));
    input.files = transfer.files; form.appendChild(input); document.body.appendChild(form); form.submit();
  }, files);
}
const ready = async p => { await p.goto(url, { waitUntil: 'load' }); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 }); await p.locator('#openSearch').waitFor({ state: 'visible' }); };

try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await mkdir('qa-artifacts', { recursive: true });
  const engine = process.env.ENGINE === 'webkit' ? webkit : chromium;
  const profile = process.env.ENGINE === 'webkit' ? 'iPhone 13' : 'Pixel 7';
  const browser = await engine.launch({ headless: true });
  const context = await browser.newContext({ ...devices[profile], acceptDownloads: true });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) errors.push('CSP: ' + m.text().slice(0, 200)); });
  await ready(page);

  await step('compartir un PDF abre la lista de herramientas', async () => {
    await shareFiles(page, [{ name: 'contrato.pdf', type: 'application/pdf', body: PDF }]);
    await page.locator('#shareDialog[open]').waitFor({ timeout: 10000 });
    assert.match(await page.locator('#shareSummary').innerText(), /contrato\.pdf/);
    const first = await page.locator('#shareChoices button strong').first().innerText();
    assert.equal(first, 'Comprimir PDF');
    assert.ok(!page.url().includes('compartido'), 'la dirección quedó con ?compartido');
    await page.locator('#shareChoices button', { hasText: 'Comprimir PDF' }).click();
    await page.waitForFunction(() => location.hash === '#compress');
    await page.waitForFunction(() => /contrato\.pdf/.test(document.getElementById('compressName').textContent));
    assert.equal(await page.evaluate(async () => (await (await caches.open('cajito-share')).keys()).length), 0, 'quedaron archivos compartidos guardados');
  });

  await step('compartir dos PDF propone unir primero', async () => {
    await ready(page);
    await shareFiles(page, [{ name: 'a.pdf', type: 'application/pdf', body: PDF }, { name: 'b.pdf', type: 'application/pdf', body: PDF }]);
    await page.locator('#shareDialog[open]').waitFor({ timeout: 10000 });
    assert.equal(await page.locator('#shareChoices button strong').first().innerText(), 'Unir PDF');
    await page.locator('#shareChoices button').first().click();
    await page.waitForFunction(() => location.hash === '#merge');
    await page.waitForFunction(() => document.querySelectorAll('#mergeList li, #panel-merge li').length >= 2);
  });

  await step('compartir un ZIP lo abre directo', async () => {
    await ready(page);
    await shareFiles(page, [{ name: 'todo.zip', type: 'application/zip', body: 'PK' }]);
    await page.waitForFunction(() => location.hash === '#zip', null, { timeout: 10000 });
    assert.equal(await page.locator('#shareDialog[open]').count(), 0);
  });

  await step('compartir algo desconocido avisa en vez de fallar', async () => {
    await ready(page);
    await shareFiles(page, [{ name: 'raro.bin', type: 'application/octet-stream', body: 'x' }]);
    await page.locator('#shareDialog[open]').waitFor({ timeout: 10000 });
    assert.equal(await page.locator('#shareEmpty').isVisible(), true);
  });

  await step('los accesos rápidos guardan los últimos usados y los favoritos', async () => {
    await page.evaluate(() => localStorage.clear());
    await ready(page);
    assert.equal(await page.locator('#quickTools').isHidden(), true, 'sin uso no debería mostrarse');
    await page.goto(url + '#photo'); await page.goto(url + '#merge'); await page.reload();
    await page.locator('#quickTools .quick-chip').first().waitFor();
    const names = await page.locator('#quickTools .quick-chip').allInnerTexts();
    assert.ok(names.includes('Unir PDF'), 'falta Unir PDF: ' + names);
    await page.evaluate(() => localStorage.setItem('bajamegas-favorites', JSON.stringify(['qr'])));
    await page.reload();
    assert.equal((await page.locator('#quickTools .quick-chip').first().innerText()), 'Crear código QR');
    await page.locator('#quickTools .quick-chip', { hasText: 'Crear código QR' }).click();
    await page.waitForFunction(() => location.hash === '#qr');
  });

  await step('la barra de progreso sigue al texto de estado', async () => {
    await page.goto(url + '#photo');
    const result = await page.evaluate(async () => {
      const status = document.getElementById('photoStatus'), cancel = document.getElementById('photoCancel');
      const bar = status.nextElementSibling;
      cancel.hidden = false; status.textContent = 'Procesando 3 de 10 · foto.jpg…'; await new Promise(r => setTimeout(r, 50));
      const during = { hidden: bar.hidden, now: bar.getAttribute('aria-valuenow') };
      status.textContent = 'Leyendo el texto · 45%'; await new Promise(r => setTimeout(r, 50));
      const percent = bar.getAttribute('aria-valuenow');
      status.textContent = 'Listo. 120 KB → 60 KB (-50 %)'; await new Promise(r => setTimeout(r, 50));
      const done = bar.hidden;
      status.textContent = 'Procesando 5 de 10…'; cancel.hidden = true; await new Promise(r => setTimeout(r, 50));
      return { during, percent, done, idle: bar.hidden };
    });
    assert.deepEqual(result.during, { hidden: false, now: '20' });
    assert.equal(result.percent, '45');
    assert.equal(result.done, true); assert.equal(result.idle, true);
  });

  await step('sin conexión: se descargan las herramientas y se recuerda', async () => {
    await page.goto(url);
    await page.locator('#offlineBtn').click();
    await page.locator('#offlineDialog[open]').waitFor();
    assert.equal(await page.locator('#offlineList li').count(), 5);
    for (const box of await page.locator('#offlineList input').all()) await box.setChecked(box.getAttribute('value') ? (await box.getAttribute('value')) === 'app' : false);
    await page.locator('#offlineGo').click();
    await page.waitForFunction(() => /^Listo/.test(document.getElementById('offlineStatus').textContent), null, { timeout: 60000 });
    const flag = await page.evaluate(() => JSON.parse(localStorage.getItem('cajito-offline') || '{}'));
    assert.ok(flag.app, 'no quedó marcado como guardado');
    assert.match(await page.locator('#offlineList li').first().innerText(), /Guardado hoy/);
    const vendor = await page.evaluate(async () => (await (await caches.open('cajito-pwa-7-vendor')).keys()).length);
    assert.ok(vendor >= 13, 'faltan librerías en la caché: ' + vendor);
    await page.locator('#offlineClose').click();
  });

  await step('sin internet avisa en vez de quedarse esperando', async () => {
    await page.locator('#offlineBtn').click();
    await context.setOffline(true);
    await page.locator('#offlineList input[value="speech"]').check();
    await page.locator('#offlineGo').click();
    await page.waitForFunction(() => /Conectate a internet/.test(document.getElementById('offlineStatus').textContent), null, { timeout: 5000 });
    await context.setOffline(false);
    await page.locator('#offlineClose').click();
  });

  await step('quitar fondo e imágenes con texto aceptan varias imágenes (motor simulado)', async () => {
    const plain = await browser.newContext({ ...devices[profile], serviceWorkers: 'block', acceptDownloads: true });
    await plain.route('**/bg-worker.js', route => route.fulfill({ contentType: 'text/javascript', body: `self.onmessage = async ({ data }) => {
      self.postMessage({ type: 'status', text: 'Quitando el fondo…' });
      const bitmap = await createImageBitmap(data.blob), pixels = new Uint8ClampedArray(bitmap.width * bitmap.height * 4).fill(180);
      self.postMessage({ type: 'result', data: pixels.buffer, width: bitmap.width, height: bitmap.height }, [pixels.buffer]);
    };` }));
    const p = await plain.newPage();
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await p.goto(url + '#bg');
    await p.locator('#bgFile').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: png }, { name: 'b.png', mimeType: 'image/png', buffer: png }]);
    assert.match(await p.locator('#bgName').innerText(), /2 imágenes elegidas/);
    await p.locator('#bgGo').click();
    await p.waitForFunction(() => /^Listo/.test(document.getElementById('bgStatus').textContent), null, { timeout: 30000 });
    assert.match(await p.locator('#bgDownload').innerText(), /ZIP \(2 archivos\)/);
    await p.goto(url + '#imgtext');
    await p.locator('#imgtextFile').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: png }, { name: 'b.png', mimeType: 'image/png', buffer: png }]);
    assert.match(await p.locator('#imgtextName').innerText(), /2 imágenes elegidas/);
    assert.equal(await p.locator('#imgtextGo').isEnabled(), true);
    await plain.close();
  });

  await step('el inglés traduce la página, los mensajes y la búsqueda, y se puede volver al español', async () => {
    await page.evaluate(() => localStorage.clear());
    await page.goto(url + '#merge'); await page.reload();
    await page.locator('#langToggle').selectOption('en');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    assert.equal(await page.locator('#themeToggle').innerText(), '☾ Dark mode');
    assert.equal(await page.locator('#title-merge').innerText(), 'Merge several PDFs');
    assert.match(await page.locator('#openSearch').getAttribute('aria-label'), /^Change tool\. Current: Merge PDF$/);
    // Mensajes que escribe la app mientras trabaja.
    await page.evaluate(() => { document.getElementById('mergeStatus').textContent = 'Procesando 2 de 5 · a.pdf…'; });
    await page.waitForFunction(() => document.getElementById('mergeStatus').textContent === 'Processing 2 of 5 · a.pdf…');
    // Buscador en inglés.
    await page.locator('#openSearch').click();
    await page.locator('#toolSearch').fill('merge');
    await page.locator('#searchResults .search-result').first().waitFor();
    assert.match(await page.locator('#searchResults .search-result').first().innerText(), /Merge PDF/);
    await page.locator('#closeSearch').click();
    // Se recuerda al recargar.
    await page.reload();
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    assert.equal(await page.locator('#langToggle').inputValue(), 'en');
    await page.evaluate(() => { document.getElementById('mergeStatus').textContent = 'Procesando 2 de 5 · a.pdf…'; });
    await page.waitForFunction(() => document.getElementById('mergeStatus').textContent === 'Processing 2 of 5 · a.pdf…');
    // Y se vuelve al español sin recargar.
    await page.locator('#langToggle').selectOption('es');
    await page.waitForFunction(() => document.documentElement.lang === 'es-UY');
    assert.equal(await page.locator('#title-merge').innerText(), 'Uní varios PDF');
    assert.equal(await page.locator('#themeToggle').innerText(), '☾ Modo oscuro');
    assert.equal(await page.locator('#mergeStatus').innerText(), 'Procesando 2 de 5 · a.pdf…');
  });

  await step('el portugués traduce la página y los mensajes, se pasa de un idioma a otro sin recargar y se recuerda', async () => {
    await page.evaluate(() => localStorage.clear());
    await page.goto(url + '#merge'); await page.reload();
    await page.locator('#langToggle').selectOption('pt');
    await page.waitForFunction(() => document.documentElement.lang === 'pt-BR');
    assert.equal(await page.locator('#themeToggle').innerText(), '☾ Modo escuro');
    assert.equal(await page.locator('#title-merge').innerText(), 'Junte vários PDF');
    assert.match(await page.locator('#openSearch').getAttribute('aria-label'), /^Trocar de ferramenta\. Atual: Juntar PDF$/);
    await page.evaluate(() => { document.getElementById('mergeStatus').textContent = 'Procesando 2 de 5 · a.pdf…'; });
    await page.waitForFunction(() => document.getElementById('mergeStatus').textContent === 'Processando 2 de 5 · a.pdf…');
    await page.locator('#openSearch').click();
    await page.locator('#toolSearch').fill('juntar');
    assert.match(await page.locator('#searchResults .search-result').first().innerText(), /Juntar PDF/);
    await page.locator('#closeSearch').click();
    // De portugués a inglés directo, sin pasar por el español.
    await page.locator('#langToggle').selectOption('en');
    await page.waitForFunction(() => document.documentElement.lang === 'en');
    assert.equal(await page.locator('#title-merge').innerText(), 'Merge several PDFs');
    await page.locator('#langToggle').selectOption('pt');
    await page.waitForFunction(() => document.documentElement.lang === 'pt-BR');
    await page.reload();
    await page.waitForFunction(() => document.documentElement.lang === 'pt-BR');
    assert.equal(await page.locator('#langToggle').inputValue(), 'pt');
    assert.equal(await page.locator('#title-merge').innerText(), 'Junte vários PDF');
    await page.locator('#langToggle').selectOption('es');
    await page.waitForFunction(() => document.documentElement.lang === 'es-UY');
    assert.equal(await page.locator('#title-merge').innerText(), 'Uní varios PDF');
  });

  await step('sin errores de consola ni de CSP', async () => assert.deepEqual(errors, []));
  await browser.close();
} catch (error) { failures.push('general: ' + error.message); }
finally { server.kill(); }
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
