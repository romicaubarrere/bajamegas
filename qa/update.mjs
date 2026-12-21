// Comprueba el aviso de versión nueva: no aparece en la primera visita, aparece cuando cambia el service worker
// y el botón Actualizar recarga la página.
import { chromium, devices } from 'playwright';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, execSync } from 'node:child_process';

const dir = mkdtempSync(join(tmpdir(), 'cajito-update-'));
execSync(`tar --exclude=node_modules --exclude=.git --exclude=qa-artifacts --exclude=vendor -cf - . | tar -xf - -C ${dir}`);
const server = spawn('python3', ['-m', 'http.server', '4175', '--bind', '127.0.0.1', '--directory', dir], { stdio: 'ignore' });
const url = 'http://127.0.0.1:4175/';
let browser;
const failures = [];
let clock = Math.floor(Date.now() / 1000) + 10;
// El servidor de prueba responde 304 si el archivo no es más nuevo (resolución de 1 s): se avanza la fecha en cada cambio.
const setVersion = n => {
  const file = join(dir, 'sw.js');
  writeFileSync(file, readFileSync(file, 'utf8').replace(/cajito-pwa-\d+/, 'cajito-pwa-' + n));
  utimesSync(file, ++clock, clock);
};
const step = async (label, fn) => {
  try { await fn(); console.log('PASS update ' + label); } catch (e) { failures.push(label + ': ' + e.message.split('\n')[0]); }
};
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });

  await step('sin aviso en la primera visita', async () => {
    await page.waitForTimeout(500);
    assert.equal(await page.locator('#updateBanner').count(), 0);
  });

  await step('aparece cuando hay una versión nueva', async () => {
    setVersion(99);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.locator('#updateBanner').waitFor({ state: 'visible', timeout: 15000 });
    assert.match(await page.locator('#updateBanner').innerText(), /versión nueva/);
    const box = await page.locator('#updateNow').boundingBox();
    assert.ok(box.height >= 40, 'botón muy chico');
  });

  await step('Ahora no cierra el aviso', async () => {
    await page.getByRole('button', { name: 'Ahora no' }).click();
    assert.equal(await page.locator('#updateBanner').count(), 0);
  });

  await step('Actualizar recarga con la versión nueva', async () => {
    setVersion(100);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.locator('#updateNow').waitFor({ state: 'visible', timeout: 15000 });
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }), page.locator('#updateNow').click()]);
    assert.equal(await page.locator('#updateBanner').count(), 0);
    const names = await page.evaluate(() => caches.keys());
    assert.ok(names.some(n => n.startsWith('cajito-pwa-100')), 'cachés: ' + names.join(','));
  });

  await step('el aviso se traduce al inglés', async () => {
    setVersion(101);
    await page.evaluate(() => localStorage.setItem('cajito-lang', 'en'));
    await page.reload({ waitUntil: 'load' });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    await page.locator('#updateBanner').waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(300);
    assert.match(await page.locator('#updateBanner').innerText(), /new version/i);
    assert.match(await page.locator('#updateNow').innerText(), /Update/);
  });

  await step('sin errores de consola', async () => assert.deepEqual(errors, []));
} finally {
  await browser?.close();
  server.kill();
}
if (failures.length) { console.error('FAIL\n' + failures.join('\n')); process.exit(1); }
console.log('Aviso de actualización: todo bien.');
