// Comprueba que Cajito se puede instalar y que abre y convierte documentos sin conexión.
import { chromium, devices } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
const server = spawn('python3', ['-m', 'http.server', '4174', '--bind', '127.0.0.1'], { stdio: 'ignore' });
const url = 'http://127.0.0.1:4174/';
let browser;
const failures = [];
let page;
const step = async (label, fn) => {
  try { await fn(); console.log('PASS pwa ' + label); }
  catch (e) {
    const status = await page?.locator('#docStatus').innerText().catch(() => '');
    failures.push(label + ': ' + e.message.split('\n')[0] + (status ? ' | estado: ' + status : ''));
    await page?.screenshot({ path: 'qa-artifacts/pwa-' + label.replaceAll(' ', '-') + '-failure.png' }).catch(() => {});
  }
};
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await mkdir('qa-artifacts', { recursive: true });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ ...devices['Pixel 7'], acceptDownloads: true });
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) errors.push('CSP: ' + m.text().slice(0, 200)); });
  await page.goto(url, { waitUntil: 'load' });
  await page.locator('#openSearch').waitFor({ state: 'visible' });

  await step('service worker activo y controlando la página', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
    const shell = await page.evaluate(async () => (await (await caches.open('cajito-pwa-7-shell')).keys()).length);
    assert.ok(shell >= 43, 'app shell incompleta: ' + shell);
  });

  await step('instalable según Chromium', async () => {
    const cdp = await context.newCDPSession(page);
    const manifest = await cdp.send('Page.getAppManifest');
    assert.deepEqual(manifest.errors, [], JSON.stringify(manifest.errors));
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(installabilityErrors, [], JSON.stringify(installabilityErrors));
  });

  await step('guarda las librerías al abrirse instalada', async () => {
    await page.evaluate(async () => (await navigator.serviceWorker.ready).active.postMessage({ type: 'warm-vendor' }));
    const vendorCount = () => page.evaluate(async () => (await (await caches.open('cajito-pwa-7-vendor')).keys()).length);
    for (let i = 0; i < 90 && await vendorCount() < 13; i++) await page.waitForTimeout(500);
    assert.equal(await vendorCount(), 13, 'faltan librerías en la caché');
  });

  await context.setOffline(true);
  await step('abre sin conexión', async () => {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#openSearch').waitFor({ state: 'visible' });
    assert.match(await page.title(), /^Cajito/);
    assert.equal(await page.locator('.cajito-brand img').evaluate(el => el.complete && el.naturalWidth > 0), true);
    for (const [hash, panel] of [['merge', 'merge'], ['split', 'split'], ['convertir', 'document']]) {
      await page.evaluate(h => location.hash = h, hash);
      await page.locator('#panel-' + panel).waitFor({ state: 'visible' });
    }
    await page.screenshot({ path: 'qa-artifacts/pwa-offline-mobile.png' });
  });

  await step('convierte un documento a PDF sin conexión', async () => {
    await page.evaluate(()=>{location.hash='#convertir'});
    await page.locator('#docFile').setInputFiles({ name: 'offline.txt', mimeType: 'text/plain', buffer: Buffer.from('Cajito sin conexión') });
    await page.locator('#docFormat').selectOption('pdf');
    await page.locator('#docConvert').click();
    await page.locator('#docDownload').waitFor({ state: 'visible', timeout: 30000 });
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#docDownload').click()]);
    assert.equal((await readFile(await download.path())).subarray(0, 5).toString(), '%PDF-');
  });

  await step('herramientas nuevas sin conexión (QR y HEIC)', async () => {
    await page.evaluate(() => location.hash = 'qr'); await page.locator('#panel-qr').waitFor({ state: 'visible' });
    await page.locator('#qrText').fill('Cajito sin conexión');
    await page.locator('#qrResult').waitFor({ state: 'visible' });
    await page.evaluate(() => location.hash = 'heic'); await page.locator('#panel-heic').waitFor({ state: 'visible' });
    await page.locator('#heicFile').setInputFiles('qa/fixtures/sample.heic'); await page.locator('#heicGo').click();
    await page.locator('#heicDownload').waitFor({ state: 'visible', timeout: 30000 });
  });

  await step('sin errores de página ni de CSP', async () => assert.deepEqual(errors, []));
  await context.close();
} finally { await browser?.close(); server.kill(); }
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
