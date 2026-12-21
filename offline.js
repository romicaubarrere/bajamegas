// "Usar sin conexión": descarga de antemano los modelos y motores pesados para que funcionen sin internet.
import { OFFLINE_ITEMS, STORAGE_KEY, validSaved, savedLabel } from './offline-core.js';

const $ = id => document.getElementById(id);
const dialog = $('offlineDialog');
let saved = {}, controller = null, worker = null;
try { saved = validSaved(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')); } catch { /* sin almacenamiento */ }
const remember = id => { saved[id] = new Date().toISOString(); try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch { /* sin almacenamiento */ } };
const status = text => { $('offlineStatus').textContent = text; };
const setBar = percent => {
  const bar = $('offlineBar');
  bar.hidden = percent === null;
  if (percent !== null) { bar.firstElementChild.style.width = percent + '%'; bar.setAttribute('aria-valuenow', String(percent)); }
};

function render() {
  const list = $('offlineList');
  list.replaceChildren();
  for (const item of OFFLINE_ITEMS) {
    const li = document.createElement('li'), label = document.createElement('label'), box = document.createElement('input');
    box.type = 'checkbox'; box.value = item.id; box.checked = !saved[item.id];
    const text = document.createElement('span'), name = document.createElement('strong'), detail = document.createElement('small'), state = document.createElement('small');
    name.textContent = item.name + ' · ' + item.size; detail.textContent = item.detail;
    state.className = saved[item.id] ? 'offline-state saved' : 'offline-state'; state.textContent = savedLabel(saved[item.id]);
    text.append(name, detail, state); label.append(box, text); li.appendChild(label); list.appendChild(li);
  }
}

function abortable(signal) {
  return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('Cancelado', 'AbortError')), { once: true }));
}

async function warmApp(signal) {
  const registration = await navigator.serviceWorker?.ready;
  if (!registration?.active) throw new Error('Para guardar las herramientas, abrí Cajito desde la dirección publicada.');
  const done = new Promise(resolve => {
    const listener = event => { if (event.data?.type === 'vendor-ready') { navigator.serviceWorker.removeEventListener('message', listener); resolve(); } };
    navigator.serviceWorker.addEventListener('message', listener);
  });
  registration.active.postMessage({ type: 'warm-vendor' });
  await Promise.race([done, abortable(signal)]);
}

async function warmOcr(signal) {
  const { script } = await import('./tool-kit.js');
  await script('./vendor/tesseract.min.js');
  let ocr = null;
  signal.addEventListener('abort', () => ocr?.terminate().catch(() => {}), { once: true });
  ocr = await window.Tesseract.createWorker(['spa', 'eng'], 1, {
    workerPath: new URL('./vendor/tesseract.worker.min.js', location.href).href, workerBlobURL: false,
    corePath: 'https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0',
    logger: m => { if (/loading/.test(m.status || '') && !signal.aborted) setBar(Math.round((m.progress || 0) * 100)); }
  });
  signal.throwIfAborted();
  await ocr.terminate();
}

function warmModel(id, signal) {
  return new Promise((resolve, reject) => {
    worker = new Worker(new URL('./prefetch-worker.js', import.meta.url), { type: 'module' });
    const stop = () => { worker?.terminate(); worker = null; };
    signal.addEventListener('abort', () => { stop(); reject(new DOMException('Cancelado', 'AbortError')); }, { once: true });
    worker.onmessage = ({ data }) => {
      if (data.type === 'progress') setBar(data.percent);
      else if (data.type === 'done') { stop(); resolve(); }
      else if (data.type === 'error') { stop(); reject(new Error(data.message)); }
    };
    worker.onerror = () => { stop(); reject(new Error('No se pudo cargar el modelo. Revisá tu conexión.')); };
    worker.postMessage({ model: id });
  });
}

async function download() {
  const chosen = [...$('offlineList').querySelectorAll('input:checked')].map(box => box.value);
  if (!chosen.length) { status('Elegí al menos una opción.'); return; }
  if (navigator.onLine === false) { status('Conectate a internet para descargar. Después ya no la vas a necesitar.'); return; }
  controller = new AbortController();
  $('offlineGo').disabled = true; $('offlineCancel').hidden = false;
  const { signal } = controller;
  let done = 0;
  try {
    for (const id of chosen) {
      const item = OFFLINE_ITEMS.find(entry => entry.id === id);
      status('Descargando ' + (done + 1) + ' de ' + chosen.length + ' · ' + item.name + '…'); setBar(0);
      if (id === 'app') await warmApp(signal); else if (id === 'ocr') await warmOcr(signal); else await warmModel(id, signal);
      remember(id); done++; render();
    }
    await navigator.storage?.persist?.().catch(() => {});
    status('Listo. Ya podés usar ' + (done === 1 ? 'esa herramienta' : 'esas herramientas') + ' sin conexión.');
  } catch (error) {
    status(error?.name === 'AbortError' ? 'Cancelado. Lo que ya se descargó quedó guardado.' : (error.message || 'No se pudo descargar. Probá de nuevo con buena conexión.'));
  } finally {
    controller = null; worker?.terminate(); worker = null; setBar(null);
    $('offlineGo').disabled = false; $('offlineCancel').hidden = true;
  }
}

$('offlineBtn')?.addEventListener('click', () => { if (dialog.open) return; status(''); setBar(null); render(); dialog.showModal(); });
$('offlineClose')?.addEventListener('click', () => dialog.close());
$('offlineGo')?.addEventListener('click', download);
$('offlineCancel')?.addEventListener('click', () => controller?.abort());
dialog?.addEventListener('keydown', e => { if (e.key === 'Escape' && controller) controller.abort(); });
