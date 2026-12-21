// Barra de progreso para cualquier herramienta: lee el texto de estado ("… 45 %" o "3 de 10") y lo muestra como barra.
const PERCENT = /(\d{1,3})\s?%/;
const COUNT = /(\d+)\s+de\s+(\d+)/;
const DONE = /^(listo|cancelad|no se pudo|error|copiado|done|cancelled|couldn't|copied)/i;

export function progressFrom(text) {
  const value = String(text || '').trim();
  if (!value || DONE.test(value)) return null;
  const percent = PERCENT.exec(value);
  if (percent) return Math.min(100, Number(percent[1]));
  const count = COUNT.exec(value);
  if (count && Number(count[2]) > 1 && Number(count[1]) <= Number(count[2])) return Math.round(((Number(count[1]) - 1) / Number(count[2])) * 100);
  return null;
}

export function attachProgress(status) {
  if (!status || status.dataset.progress) return;
  status.dataset.progress = '1';
  const bar = document.createElement('div'), fill = document.createElement('div');
  bar.className = 'bar status-bar'; bar.hidden = true;
  bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Progreso');
  bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
  bar.appendChild(fill); status.after(bar);
  // Si la herramienta tiene botón Cancelar, la barra solo se ve mientras trabaja (el botón está visible).
  const cancel = document.getElementById(status.id.replace(/Status$/, 'Cancel'));
  const update = () => {
    const value = cancel && cancel.hidden ? null : progressFrom(status.textContent);
    bar.hidden = value === null;
    if (value !== null) { fill.style.width = value + '%'; bar.setAttribute('aria-valuenow', String(value)); }
  };
  new MutationObserver(update).observe(status, { childList: true, characterData: true, subtree: true });
  if (cancel) new MutationObserver(update).observe(cancel, { attributes: true, attributeFilter: ['hidden'] });
  update();
}

if (typeof document !== 'undefined') for (const status of document.querySelectorAll('p.msg[id$="Status"]')) attachProgress(status);
