// Registro de la app instalable (PWA) y color de la barra del sistema.
const themeMeta = document.querySelector('meta[name="theme-color"]');

function syncThemeColor() {
  if (!themeMeta) return;
  const color = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  if (color) themeMeta.setAttribute('content', color);
}

syncThemeColor();
new MutationObserver(syncThemeColor).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', syncThemeColor);

const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

async function prepareOffline() {
  try {
    const registration = await navigator.serviceWorker.ready;
    registration.active?.postMessage({ type: 'warm-vendor' });
    await navigator.storage?.persist?.();
  } catch { /* sin soporte: la app sigue funcionando en línea */ }
}

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('./sw.js', { scope: './' })
    .then(() => { if (isInstalled()) prepareOffline(); })
    .catch(() => { /* sin service worker: la app sigue funcionando en línea */ });
  addEventListener('appinstalled', prepareOffline);
}
