// Datos ocultos de las fotos (EXIF): qué tiene una foto JPG y cómo sacárselos sin tocar la imagen. Sin DOM.

const u16 = (b, o, little) => little ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1];
const u32 = (b, o, little) => (little ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3])) >>> 0;
const ascii = (b, start, length) => { let s = ''; for (let i = start; i < start + length && i < b.length && b[i] !== 0; i++) s += String.fromCharCode(b[i]); return s.trim(); };

export const isJpeg = bytes => !!bytes && bytes.length > 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;

// Recorre los bloques del JPG hasta la imagen. Devuelve [{ marker, start, end }] (start incluye el 0xFF).
export function jpegSegments(bytes) {
  if (!isJpeg(bytes)) throw new Error('No es un JPG.');
  const out = [];
  let pos = 2;
  while (pos + 3 < bytes.length) {
    if (bytes[pos] !== 0xFF) throw new Error('El JPG está dañado.');
    while (bytes[pos + 1] === 0xFF) pos++;
    const marker = bytes[pos + 1];
    if (marker === 0xDA || marker === 0xD9) { out.push({ marker, start: pos, end: bytes.length }); break; }
    if (marker === 0x01 || (marker >= 0xD0 && marker <= 0xD7)) { out.push({ marker, start: pos, end: pos + 2 }); pos += 2; continue; }
    const length = (bytes[pos + 2] << 8) | bytes[pos + 3];
    if (length < 2 || pos + 2 + length > bytes.length) throw new Error('El JPG está dañado.');
    out.push({ marker, start: pos, end: pos + 2 + length });
    pos += 2 + length;
  }
  return out;
}

const EXIF_HEAD = [0x45, 0x78, 0x69, 0x66, 0, 0]; // "Exif\0\0"
const XMP_HEAD = 'http://ns.adobe.com/xap/1.0/';
const isExifSegment = (bytes, s) => s.marker === 0xE1 && EXIF_HEAD.every((v, i) => bytes[s.start + 4 + i] === v);
const isXmpSegment = (bytes, s) => s.marker === 0xE1 && ascii(bytes, s.start + 4, XMP_HEAD.length) === XMP_HEAD;

// Lee lo que cuenta el EXIF de un JPG: cámara, fecha, programa, orientación y si guarda la ubicación.
export function readJpegMeta(bytes) {
  const meta = { exif: false, xmp: false, gps: false, make: '', model: '', software: '', date: '', orientation: 1, other: false };
  const segments = jpegSegments(bytes);
  meta.xmp = segments.some(s => isXmpSegment(bytes, s));
  meta.other = segments.some(s => s.marker === 0xED || s.marker === 0xFE);
  const seg = segments.find(s => isExifSegment(bytes, s));
  if (!seg) return meta;
  meta.exif = true;
  const base = seg.start + 10, end = seg.end;
  const little = bytes[base] === 0x49;
  if (!(little || bytes[base] === 0x4D) || u16(bytes, base + 2, little) !== 42) return meta;
  const readIfd = offset => {
    const entries = new Map();
    let at = base + offset;
    if (at + 2 > end) return entries;
    const count = u16(bytes, at, little); at += 2;
    for (let i = 0; i < count && at + 12 <= end; i++, at += 12) {
      const tag = u16(bytes, at, little), type = u16(bytes, at + 2, little), n = u32(bytes, at + 4, little);
      entries.set(tag, { type, n, at: at + 8, value: u32(bytes, at + 8, little) });
    }
    return entries;
  };
  const text = entry => {
    if (!entry || entry.type !== 2) return '';
    const from = entry.n <= 4 ? entry.at : base + entry.value;
    return ascii(bytes, from, Math.min(entry.n, 128));
  };
  try {
    const ifd0 = readIfd(u32(bytes, base + 4, little));
    meta.make = text(ifd0.get(0x010F)); meta.model = text(ifd0.get(0x0110)); meta.software = text(ifd0.get(0x0131)); meta.date = text(ifd0.get(0x0132));
    const orientation = ifd0.get(0x0112);
    if (orientation) { const v = u16(bytes, orientation.at, little); if (v >= 1 && v <= 8) meta.orientation = v; }
    const exifPointer = ifd0.get(0x8769);
    if (exifPointer) { const original = readIfd(exifPointer.value).get(0x9003); if (original) meta.date = text(original) || meta.date; }
    const gpsPointer = ifd0.get(0x8825);
    if (gpsPointer) { const gps = readIfd(gpsPointer.value); meta.gps = gps.has(2) && gps.has(4); }
  } catch { /* EXIF incompleto: se informa lo que se alcanzó a leer */ }
  return meta;
}

// Frases para mostrar: qué se va a borrar de esa foto. `t` traduce las frases fijas (por defecto, no cambia nada).
export function describeMeta(meta, t = text => text) {
  const found = [];
  if (meta.gps) found.push(t('dónde se sacó (ubicación)'));
  const camera = [meta.make, meta.model].filter(Boolean).join(' ');
  if (camera) found.push(t('el celular o la cámara') + ' (' + camera + ')');
  if (meta.date) found.push(t('cuándo se sacó'));
  if (meta.software) found.push(t('el programa que la editó'));
  if (!found.length && (meta.exif || meta.xmp || meta.other)) found.push(t('datos técnicos y de edición'));
  return found;
}

// Saca los datos ocultos del JPG sin recomprimir la imagen. Conserva el perfil de color.
export function stripJpeg(bytes) {
  const segments = jpegSegments(bytes);
  const drop = s => isExifSegment(bytes, s) || isXmpSegment(bytes, s) || s.marker === 0xED || s.marker === 0xFE || (s.marker === 0xE1);
  const parts = [bytes.subarray(0, 2)];
  let removed = 0;
  for (const s of segments) {
    if (s.marker === 0xDA || s.marker === 0xD9) { parts.push(bytes.subarray(s.start)); break; }
    if (drop(s)) { removed += s.end - s.start; continue; }
    parts.push(bytes.subarray(s.start, s.end));
  }
  const out = new Uint8Array(parts.reduce((t, p) => t + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return { bytes: out, removed };
}

// Con la foto girada por EXIF (orientación distinta de 1), sacar el EXIF a mano la dejaría de costado.
export const needsRedraw = meta => meta.orientation > 1;
