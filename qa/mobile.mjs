// Pruebas en celulares emulados: ninguna herramienta debe desbordar la pantalla ni tener botones imposibles de tocar,
// en español e inglés, y un lote grande de fotos tiene que terminar sin trabarse. (Es emulación: no reemplaza un celular real.)
import { chromium, webkit, devices } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tools } from '../navigation-core.js';
const PORT = 4177, url = 'http://127.0.0.1:' + PORT + '/';
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { stdio: 'ignore' });
const failures = [];
const engines = process.env.ENGINE === 'webkit' ? [[webkit, ['iPhone SE', 'iPhone 13']]] : [[chromium, ['Pixel 5', 'Galaxy S9+', 'iPhone SE']]];
try {
  for (let i = 0; i < 50; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
  await mkdir('qa-artifacts', { recursive: true });
  for (const [engine, profiles] of engines) {
    const browser = await engine.launch({ headless: true });
    for (const profile of profiles) for (const lang of ['es', 'en', 'pt']) {
      const context = await browser.newContext({ ...devices[profile], serviceWorkers: 'block' });
      await context.addInitScript(l => localStorage.setItem('cajito-lang', l), lang);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(url, { waitUntil: 'load' });
      if (lang !== 'es') await page.waitForFunction(l => document.documentElement.lang === (l === 'en' ? 'en' : 'pt-BR'), lang);
      for (const tool of tools) {
        const label = profile + ' ' + lang + ' ' + tool.id;
        try {
          await page.evaluate(id => { location.hash = id === 'document' ? '#convertir' : id === 'kobo' ? '#enviar-kobo' : '#' + id; }, tool.id);
          await page.waitForFunction(id => { const b = document.getElementById('tab-' + id); const p = document.getElementById(b.getAttribute('aria-controls')); return p && !p.hidden; }, tool.id);
          const report = await page.evaluate(() => {
            const width = innerWidth, over = [];
            for (const el of document.querySelectorAll('main *')) {
              if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') continue;
              const r = el.getBoundingClientRect();
              if (r.width && r.right > width + 1 && !el.closest('pre,textarea,.checker,.quick-tools,[style*="overflow"],canvas')) over.push((el.id || el.className || el.tagName).toString().slice(0, 40));
            }
            const small = [...document.querySelectorAll('main button, main a.btn, main select, main input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=range]):not([hidden])')]
              .filter(el => el.offsetParent && el.getBoundingClientRect().height && el.getBoundingClientRect().height < 40 && !el.closest('[hidden]'))
              .map(el => (el.id || el.textContent.trim() || el.tagName).slice(0, 30));
            return { scroll: document.documentElement.scrollWidth - width, over: over.slice(0, 5), small: small.slice(0, 5) };
          });
          assert.ok(report.scroll <= 1, 'la página se desborda ' + report.scroll + ' px · ' + report.over.join(', '));
          assert.deepEqual(report.over, [], 'elementos fuera de la pantalla');
          assert.deepEqual(report.small, [], 'botones de menos de 40 px de alto');
          console.log('PASS móvil ' + label);
        } catch (e) { failures.push(label + ': ' + e.message.split('\n')[0]); await page.screenshot({ path: 'qa-artifacts/movil-' + label.replaceAll(' ', '-') + '.png' }).catch(() => {}); }
      }
      if (errors.length) failures.push(profile + ' ' + lang + ': errores de página ' + errors.join(' | '));
      await context.close();
    }

    // Lote grande de fotos en un celular emulado, con el procesador frenado.
    const context = await browser.newContext({ ...devices[profiles[0]], serviceWorkers: 'block' });
    const page = await context.newPage();
    try {
      if (engine === chromium) { const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 }); }
      await page.goto(url + '#photo');
      const files = await page.evaluate(async () => {
        const out = [];
        for (let i = 0; i < 12; i++) {
          const canvas = document.createElement('canvas'); canvas.width = 4000; canvas.height = 3000;
          const ctx = canvas.getContext('2d');
          for (let y = 0; y < 3000; y += 150) for (let x = 0; x < 4000; x += 200) { ctx.fillStyle = `hsl(${(x + y + i * 40) % 360} 70% 50%)`; ctx.fillRect(x, y, 200, 150); }
          const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.95));
          out.push({ name: 'foto' + i + '.jpg', type: 'image/jpeg', data: [...new Uint8Array(await blob.arrayBuffer())].length });
          window.__photos = (window.__photos || []).concat(new File([blob], 'foto' + i + '.jpg', { type: 'image/jpeg' }));
        }
        return out.length;
      });
      assert.equal(files, 12);
      const started = Date.now();
      await page.evaluate(() => { const t = new DataTransfer(); for (const f of window.__photos) t.items.add(f); const input = document.getElementById('photoFile'); input.files = t.files; input.dispatchEvent(new Event('change', { bubbles: true })); });
      await page.locator('#photoGo').click();
      await page.waitForFunction(() => /^Listo/.test(document.getElementById('photoStatus').textContent), null, { timeout: 240000 });
      const seconds = Math.round((Date.now() - started) / 1000);
      const heap = await page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576));
      assert.match(await page.locator('#photoDownload').innerText(), /ZIP \(12 archivos\)/);
      console.log('PASS móvil lote de 12 fotos de 12 MP (' + profiles[0] + ', CPU x4): ' + seconds + ' s' + (heap ? ', memoria JS ' + heap + ' MB' : ''));
    } catch (e) { failures.push('lote de fotos: ' + e.message.split('\n')[0]); }
    await browser.close();
  }
} catch (error) { failures.push('general: ' + error.message); }
finally { server.kill(); }
if (failures.length) { console.error(failures.join('\n')); process.exitCode = 1; }
