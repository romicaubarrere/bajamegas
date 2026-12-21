// Recibe los archivos que se comparten a Cajito desde el celular (menú "Compartir").
// El service worker los guarda en la caché 'cajito-share' y esta página los reparte a la herramienta elegida.
import { tools } from './navigation-core.js';
import { suggestTools, inputFor, kindOf } from './share-core.js';

const $ = id => document.getElementById(id);
const SHARE_CACHE = 'cajito-share';

async function readShared() {
  if (!('caches' in window)) return [];
  const cache = await caches.open(SHARE_CACHE), requests = await cache.keys(), files = [];
  requests.sort((a, b) => a.url.localeCompare(b.url, undefined, { numeric: true }));
  for (const request of requests) {
    const response = await cache.match(request);
    if (!response) continue;
    const name = decodeURIComponent(response.headers.get('x-file-name') || 'archivo');
    files.push(new File([await response.blob()], name, { type: response.headers.get('content-type') || '' }));
  }
  for (const request of requests) await cache.delete(request);
  return files;
}

function loadInto(toolId, files) {
  const { inputId, files: usable } = inputFor(toolId, files), input = $(inputId);
  if (!input || !usable.length) return false;
  location.hash = toolId === 'document' ? '#convertir' : '#' + toolId;
  const transfer = new DataTransfer();
  for (const file of usable) transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  const panel = input.closest('[role="region"]');
  panel?.scrollIntoView({ block: 'start', behavior: 'instant' });
  return true;
}

function choose(files) {
  const dialog = $('shareDialog'), list = $('shareChoices'), ids = suggestTools(files);
  $('shareSummary').textContent = files.length === 1
    ? 'Recibimos ' + files[0].name + '.'
    : 'Recibimos ' + files.length + ' archivos.';
  list.replaceChildren();
  for (const id of ids) {
    const tool = tools.find(t => t.id === id);
    if (!tool) continue;
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'search-result';
    const text = document.createElement('span'), name = document.createElement('strong'), detail = document.createElement('small');
    name.textContent = tool.name; detail.textContent = tool.detail; text.append(name, detail); button.appendChild(text);
    button.onclick = () => { dialog.close(); loadInto(id, files); };
    list.appendChild(button);
  }
  $('shareEmpty').hidden = list.children.length > 0;
  dialog.showModal();
}

async function run() {
  const params = new URLSearchParams(location.search);
  if (!params.has('compartido')) return;
  history.replaceState(null, '', location.pathname + location.hash);
  let files = [];
  try { files = await readShared(); } catch { /* sin caché: no hay nada que repartir */ }
  if (!files.length) return;
  const ids = suggestTools(files);
  // Un solo camino posible, sin dudas: se abre directo.
  if (ids.length === 1 && kindOf(files[0]) !== 'other') { loadInto(ids[0], files); return; }
  choose(files);
}

$('shareClose')?.addEventListener('click', () => $('shareDialog').close());
run();
