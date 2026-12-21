// Qué se puede dejar descargado para usar sin conexión. Lógica pura, sin DOM.
export const OFFLINE_ITEMS = [
  { id: 'app', name: 'Herramientas de PDF y documentos', detail: 'Las librerías de PDF, Word, ZIP, QR, HEIC, MP3 y GIF', size: 'unos 9 MB' },
  { id: 'ocr', name: 'Texto de fotos y PDF escaneados', detail: 'Motor de lectura de texto en español e inglés', size: 'unos 20 MB' },
  { id: 'bg-person', name: 'Quitar fondo · personas', detail: 'Modelo MODNet, pensado para retratos', size: 'unos 7 MB' },
  { id: 'bg-object', name: 'Quitar fondo · objetos', detail: 'Modelo RMBG-1.4 de BRIA AI. Su licencia permite solo uso no comercial', size: 'unos 45 MB' },
  { id: 'speech', name: 'Transcribir audio y video', detail: 'Modelo de voz Whisper tiny', size: 'unos 75 MB' }
];

export const STORAGE_KEY = 'cajito-offline';

export function validSaved(value) {
  const saved = {};
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const item of OFFLINE_ITEMS) if (typeof value[item.id] === 'string' && !Number.isNaN(Date.parse(value[item.id]))) saved[item.id] = value[item.id];
  }
  return saved;
}

export function savedLabel(iso, now = new Date()) {
  if (!iso) return 'Sin descargar';
  const date = new Date(iso), days = Math.floor((now - date) / 86400000);
  if (days <= 0) return 'Guardado hoy';
  if (days === 1) return 'Guardado ayer';
  return 'Guardado hace ' + days + ' días';
}
