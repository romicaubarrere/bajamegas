// Cálculos de las herramientas de imágenes, sin DOM.

// Tamaño final para que el lado más largo no supere maxSide (0 = sin límite). Nunca agranda.
export function fitSize(width, height, maxSide = 0) {
  const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height));
  if (!maxSide || Math.max(w, h) <= maxSide) return { width: w, height: h };
  const scale = maxSide / Math.max(w, h);
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)) };
}

// Reconoce HEIC/HEIF por la cabecera del archivo (las fotos de iPhone a veces llegan sin extensión).
export function isHeicBytes(bytes) {
  if (!bytes || bytes.length < 12) return false;
  const box = String.fromCharCode(...bytes.slice(4, 8));
  if (box !== 'ftyp') return false;
  const brand = String.fromCharCode(...bytes.slice(8, 12));
  return ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(brand);
}

export function isHeicName(name = '', type = '') {
  return /\.(heic|heif)$/i.test(name) || /image\/hei[cf]/i.test(type);
}

export const OUTPUT_TYPES = {
  jpeg: { mime: 'image/jpeg', ext: 'jpg', label: 'JPG' },
  webp: { mime: 'image/webp', ext: 'webp', label: 'WebP' },
  png: { mime: 'image/png', ext: 'png', label: 'PNG' }
};

// Formato de salida cuando se elige «igual que el original».
export function sameFormat(type = '') {
  if (/png/i.test(type)) return 'png';
  if (/webp/i.test(type)) return 'webp';
  return 'jpeg';
}

// Calidad 0–1 a partir del porcentaje elegido.
export function quality(percent) {
  const n = Number(percent);
  return Math.min(0.95, Math.max(0.3, (Number.isFinite(n) ? n : 80) / 100));
}

// Cambia el canal alfa según un fondo blanco: útil para firmas escaneadas o fotografiadas.
export function whiteToTransparent(data, threshold = 225) {
  for (let i = 0; i < data.length; i += 4) {
    const light = (data[i] + data[i + 1] + data[i + 2]) / 3;
    if (light >= threshold) data[i + 3] = 0;
    else if (light > threshold - 40) data[i + 3] = Math.round(data[i + 3] * (threshold - light) / 40);
  }
  return data;
}

// Recuadro mínimo que contiene los píxeles visibles (para recortar una firma dibujada).
export function opaqueBounds(data, width, height, minAlpha = 10) {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > minAlpha) {
      if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; if (y > bottom) bottom = y;
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}
