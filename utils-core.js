// Funciones puras compartidas por las herramientas nuevas (sin DOM), para poder probarlas en Node.

export function formatBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toLocaleString('es-UY', { maximumFractionDigits: 0 }) + ' KB';
  return (n / 1024 / 1024).toLocaleString('es-UY', { maximumFractionDigits: n < 100 * 1024 * 1024 ? 1 : 0 }) + ' MB';
}

// "−42 %" si bajó, "+5 %" si subió.
export function sizeChange(before, after) {
  if (!before) return '';
  const pct = Math.round((1 - after / before) * 100);
  return pct > 0 ? '−' + pct + ' %' : '+' + Math.abs(pct) + ' %';
}

export function baseName(name) {
  const clean = String(name || '').split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
  return clean.trim() || 'archivo';
}

export function withExtension(name, ext, suffix = '') {
  return baseName(name) + suffix + '.' + ext.replace(/^\./, '');
}

// Nombres únicos para un ZIP: "foto.jpg", "foto (2).jpg"…
export function uniqueNames(names) {
  const used = new Set();
  return names.map(original => {
    const name = String(original || 'archivo').split(/[\\/]/).pop() || 'archivo';
    if (!used.has(name.toLowerCase())) { used.add(name.toLowerCase()); return name; }
    const dot = name.lastIndexOf('.');
    const stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
    for (let i = 2; ; i++) {
      const candidate = stem + ' (' + i + ')' + ext;
      if (!used.has(candidate.toLowerCase())) { used.add(candidate.toLowerCase()); return candidate; }
    }
  });
}

// Texto que entienden las cámaras de Android e iPhone para conectarse a una red wifi.
export function wifiPayload({ ssid, password = '', security = 'WPA', hidden = false }) {
  const escape = value => String(value).replace(/([\\;,:"])/g, '\\$1');
  if (!String(ssid || '').trim()) throw new Error('Escribí el nombre de la red.');
  const type = security === 'nopass' ? 'nopass' : security;
  if (type !== 'nopass' && !password) throw new Error('Escribí la contraseña de la red o elegí «Sin contraseña».');
  return 'WIFI:T:' + type + ';S:' + escape(ssid) + ';' + (type === 'nopass' ? '' : 'P:' + escape(password) + ';') + (hidden ? 'H:true;' : '') + ';';
}

// SVG de un código QR a partir de su matriz (qr.getModuleCount / qr.isDark).
export function qrSvg(qr, { margin = 4, dark = '#000000', light = '#ffffff' } = {}) {
  const count = qr.getModuleCount(), size = count + margin * 2;
  let path = '';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) if (qr.isDark(row, col)) path += 'M' + (col + margin) + ' ' + (row + margin) + 'h1v1h-1z';
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" shape-rendering="crispEdges">'
    + '<rect width="' + size + '" height="' + size + '" fill="' + light + '"/><path fill="' + dark + '" d="' + path + '"/></svg>';
}

// Entrada de un ZIP: solo el nombre del archivo (nunca rutas), y si es una carpeta.
export function zipEntryLabel(path) {
  const parts = String(path).split('/').filter(Boolean);
  return { name: parts.pop() || String(path), folder: parts.join('/') };
}
