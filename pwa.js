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

// Aviso de versión nueva: el service worker nuevo toma el control solo, pero la página abierta sigue con el
// código viejo. En vez de recargar sin avisar (se perdería lo que estás haciendo), se ofrece un botón.
function showUpdateBanner() {
  if (document.getElementById('updateBanner')) return;
  const banner = document.createElement('div');
  banner.id = 'updateBanner';
  banner.className = 'update-banner';
  banner.setAttribute('role', 'status');
  const text = document.createElement('span');
  text.textContent = 'Hay una versión nueva de Cajito';
  const update = document.createElement('button');
  update.type = 'button';
  update.id = 'updateNow';
  update.textContent = 'Actualizar';
  update.addEventListener('click', () => location.reload());
  const later = document.createElement('button');
  later.type = 'button';
  later.className = 'secondary';
  later.textContent = 'Ahora no';
  later.addEventListener('click', () => banner.remove());
  banner.append(text, update, later);
  document.body.append(banner);
}

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // La primera toma de control (primera visita) no es una actualización.
    if (hadController) showUpdateBanner();
    hadController = true;
  });
  navigator.serviceWorker.register('./sw.js', { scope: './' })
    .then(registration => {
      if (isInstalled()) prepareOffline();
      // Busca versiones nuevas cada vez que volvés a la app (como máximo una vez cada 10 minutos).
      let lastCheck = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 10 * 60 * 1000) return;
        lastCheck = Date.now();
        registration.update().catch(() => {});
      });
    })
    .catch(() => { /* sin service worker: la app sigue funcionando en línea */ });
  addEventListener('appinstalled', prepareOffline);
}
