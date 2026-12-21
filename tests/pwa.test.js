import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
const url = name => new URL('../' + name, import.meta.url);
const read = name => readFileSync(url(name), 'utf8');

function pngSize(name) {
  const data = readFileSync(url(name));
  assert.equal(data.toString('ascii', 1, 4), 'PNG', name + ' no es PNG');
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

function listFrom(source, name) {
  const block = (source.match(new RegExp('const ' + name + ' = \\[([\\s\\S]*?)\\];')) || [])[1];
  assert.ok(block, 'falta la lista ' + name + ' en sw.js');
  return [...block.matchAll(/'([^']+)'/g)].map(m => m[1]);
}

test('El manifest permite instalar Cajito como app', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.name, 'Cajito');
  assert.equal(manifest.short_name, 'Cajito');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');
  assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  const png = manifest.icons.filter(i => i.type === 'image/png');
  for (const need of ['192x192', '512x512']) assert.ok(png.some(i => i.sizes === need && i.purpose === 'any'), 'falta ícono ' + need);
  assert.ok(png.some(i => i.purpose === 'maskable'), 'falta ícono maskable');
  for (const icon of manifest.icons) {
    const file = icon.src.replace(/^\.\//, '');
    assert.ok(existsSync(url(file)), file);
    if (icon.type === 'image/png') assert.deepEqual(pngSize(file).join('x'), icon.sizes, file);
  }
  assert.deepEqual(pngSize('icons/apple-touch-icon.png'), [180, 180]);
});

test('La página enlaza el manifest y registra el service worker', () => {
  const html = read('index.html');
  assert.match(html, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
  assert.match(html, /<link rel="apple-touch-icon" href="\.\/icons\/apple-touch-icon\.png">/);
  assert.match(html, /<meta name="theme-color" content="#[0-9a-f]{6}">/i);
  assert.match(html, /<script type="module" src="\.\/pwa\.js"><\/script>/);
  assert.match(read('pwa.js'), /serviceWorker\.register\('\.\/sw\.js', \{ scope: '\.\/' \}\)/);
});

test('El service worker guarda todo lo que la app necesita para abrir sin conexión', () => {
  const sw = read('sw.js');
  const shell = listFrom(sw, 'SHELL');
  const vendor = listFrom(sw, 'VENDOR');
  for (const file of [...shell, ...vendor]) if (file !== './') assert.ok(existsSync(url(file)), 'no existe ' + file);
  const cached = new Set([...shell, ...vendor]);
  const html = read('index.html');
  for (const [, ref] of html.matchAll(/(?:src|href)="\.\/([^"?#]+)/g)) assert.ok(cached.has(ref), 'index.html usa ' + ref + ' y no está en la caché');
  const code = readdirSync(url('.')).filter(f => f.endsWith('.js') && f !== 'sw.js');
  for (const file of code) {
    const source = read(file);
    for (const [, ref] of source.matchAll(/['"]\.\/([\w./-]+\.(?:m?js|css|svg|png))(?:\?[^'"]*)?['"]/g)) {
      if (ref === 'sw.js') continue; // el propio service worker lo maneja el navegador
      assert.ok(cached.has(ref), file + ' usa ' + ref + ' y no está en la caché');
    }
  }
  for (const file of readdirSync(url('vendor')).filter(f => /\.m?js$/.test(f))) assert.ok(vendor.includes('vendor/' + file), 'vendor/' + file + ' no está en VENDOR');
});

test('El service worker solo intercepta lecturas y no guarda modelos ni datos del usuario', () => {
  const sw = read('sw.js');
  assert.match(sw, /const VERSION = 'cajito-pwa-\d+';/);
  assert.match(sw, /request\.method !== 'GET'/);
  assert.match(sw, /headers\.has\('range'\)/);
  assert.doesNotMatch(sw, /huggingface\.co'/, 'los modelos los guarda transformers.js, no el service worker');
  assert.doesNotMatch(sw, /\b(eval|importScripts)\s*\(/);
});
