// Service worker de Cajito: permite instalarla y usarla sin conexión.
// Al cambiar archivos de vendor/ o la lista SHELL, subí VERSION para renovar la caché.
const VERSION = 'cajito-pwa-7';
const SHELL_CACHE = VERSION + '-shell';
const VENDOR_CACHE = VERSION + '-vendor';
const RUNTIME_CACHE = 'cajito-runtime';
const SHARE_CACHE = 'cajito-share'; // archivos recibidos desde "Compartir", hasta que la página los reparte
const KEEP = [SHELL_CACHE, VENDOR_CACHE, RUNTIME_CACHE, SHARE_CACHE];

// Lo mínimo para abrir la app sin conexión. Se descarga al visitar la página.
const SHELL = [
  './', 'index.html', 'ux.css', 'theme.js', 'pwa.js', 'cajito.svg', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  'app.js', 'plan.js', 'ui.js', 'navigation-core.js',
  'documents.js', 'doc-core.js', 'book-ocr.js', 'book-core.js',
  'pdf-tools.js', 'pdf-tools-core.js', 'pdf-edit.js', 'pdf-edit-core.js', 'pdf-split.js', 'pdf-split-core.js',
  'speech.js', 'speech-core.js', 'speech-worker.js',
  'tool-kit.js', 'utils-core.js', 'utils.js', 'image-core.js', 'exif-core.js', 'images.js', 'bg-worker.js',
  'pdf-extra-core.js', 'forms-core.js', 'pdf-extra.js', 'scan-core.js', 'scan.js', 'media-core.js', 'media.js',
  'share-core.js', 'share.js', 'progress.js', 'offline-core.js', 'offline.js', 'prefetch-worker.js',
  'i18n.js', 'i18n-core.js', 'i18n-en.js', 'i18n-pt.js'
];

// Librerías pesadas (unos 9 MB). Se guardan al usarlas por primera vez, o todas juntas
// cuando la app se abre instalada, para que las herramientas de PDF y documentos funcionen sin conexión.
const VENDOR = [
  'vendor/jszip.min.js', 'vendor/pdf-lib.min.js', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs',
  'vendor/pdfmake.min.js', 'vendor/vfs_fonts.js', 'vendor/tesseract.min.js', 'vendor/tesseract.worker.min.js',
  'vendor/heic-to.mjs', 'vendor/lamejs.mjs', 'vendor/gifenc.mjs', 'vendor/qrcode.mjs', 'vendor/pdf-lib-cantoo.mjs'
];

const scoped = path => new URL(path, self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(SHELL.map(path => new Request(scoped(path), { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('cajito-') && !KEEP.includes(name)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

async function warmVendor() {
  const cache = await caches.open(VENDOR_CACHE);
  for (const path of VENDOR) {
    const url = scoped(path);
    if (await cache.match(url)) continue;
    try {
      const response = await fetch(url, { cache: 'reload' });
      if (response.ok) await cache.put(url, response);
    } catch { /* sin conexión: se reintenta en la próxima apertura */ }
  }
  for (const client of await self.clients.matchAll()) client.postMessage({ type: 'vendor-ready' });
}

// Recibe archivos desde el menú "Compartir" del celular (share_target del manifest) y vuelve a la app.
async function handleShare(request) {
  try {
    const form = await request.formData();
    const files = form.getAll('files').filter(item => typeof item !== 'string');
    const cache = await caches.open(SHARE_CACHE);
    for (const old of await cache.keys()) await cache.delete(old);
    let index = 0;
    for (const file of files) {
      await cache.put(scoped('__share/' + index++), new Response(file, {
        headers: { 'content-type': file.type || 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name) }
      }));
    }
    return Response.redirect(scoped('./?compartido=' + files.length), 303);
  } catch {
    return Response.redirect(scoped('./'), 303);
  }
}

self.addEventListener('message', event => {
  if (event.data?.type === 'warm-vendor') event.waitUntil(warmVendor());
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
  });
}

// Código propio: primero la red, para que cada versión publicada llegue enseguida; sin conexión, la copia guardada.
async function networkFirst(event, cacheName) {
  const { request } = event;
  const network = fetch(request).then(async response => {
    if (response.ok && response.type === 'basic') {
      const copy = response.clone();
      event.waitUntil(caches.open(cacheName).then(cache => cache.put(request, copy)));
    }
    return response;
  });
  try {
    return await (request.mode === 'navigate' ? withTimeout(network, 4000) : network);
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true })
      || (request.mode === 'navigate' && (await caches.match(scoped('index.html')) || await caches.match(scoped('./'))));
    if (cached) return cached;
    return network.catch(() => Response.error());
  }
}

// Archivos que no cambian (vendor/ y versiones fijas del CDN): primero la copia guardada.
async function cacheFirst(request, cacheName, allowOpaque = false) {
  const cached = await caches.match(request, { ignoreSearch: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || (allowOpaque && response.type === 'opaque')) {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
  }
  return response;
}

// Tipografías: la copia guardada al instante y se actualiza en segundo plano.
async function staleWhileRevalidate(event) {
  const { request } = event;
  const cached = await caches.match(request);
  const update = fetch(request).then(async response => {
    if (response.ok || response.type === 'opaque') {
      const cache = await caches.open(RUNTIME_CACHE);
      await cache.put(request, response.clone());
    }
    return response;
  });
  if (cached) { event.waitUntil(update.catch(() => {})); return cached; }
  return update;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method === 'POST' && request.url === scoped('share-target')) { event.respondWith(handleShare(request)); return; }
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin) {
    if (!url.href.startsWith(self.registration.scope)) return;
    if (url.href.startsWith(scoped('vendor/'))) { event.respondWith(cacheFirst(request, VENDOR_CACHE)); return; }
    event.respondWith(networkFirst(event, SHELL_CACHE));
    return;
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(event));
    return;
  }
  // Motores de OCR y transcripción: solo versiones fijas (paquete@x.y.z), que no cambian.
  if (url.hostname === 'cdn.jsdelivr.net' && /@\d+\.\d+\.\d+/.test(url.pathname)) {
    event.respondWith(cacheFirst(request, RUNTIME_CACHE));
  }
  // El resto (por ejemplo, los modelos de Hugging Face) va directo a la red; transformers.js los guarda por su cuenta.
});
