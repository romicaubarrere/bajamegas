// Qué hacer con archivos que llegan desde "Compartir" del celular. Lógica pura, sin DOM.
const EXT = {
  pdf: ['pdf'], heic: ['heic', 'heif'], image: ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'avif'],
  audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'opus', 'flac'], video: ['mp4', 'mov', 'webm', 'mkv', 'm4v', '3gp'],
  zip: ['zip'], doc: ['epub', 'docx', 'md', 'markdown', 'txt', 'html', 'htm']
};
export const extensionOf = name => { const match = /\.([a-z0-9]+)$/i.exec(String(name || '')); return match ? match[1].toLowerCase() : ''; };

export function kindOf(file) {
  const ext = extensionOf(file.name), type = String(file.type || '').toLowerCase();
  if (EXT.heic.includes(ext) || /heic|heif/.test(type)) return 'heic';
  if (type === 'application/pdf' || EXT.pdf.includes(ext)) return 'pdf';
  if (type.startsWith('image/') || EXT.image.includes(ext)) return 'image';
  if (type.startsWith('audio/') || EXT.audio.includes(ext)) return 'audio';
  if (type.startsWith('video/') || EXT.video.includes(ext)) return 'video';
  if (/zip/.test(type) || EXT.zip.includes(ext)) return 'zip';
  if (EXT.doc.includes(ext)) return 'doc';
  return 'other';
}

// Herramientas posibles según el tipo de archivo, la más probable primero.
const BY_KIND = {
  pdf: ['compress', 'forms', 'sign', 'split', 'edit', 'merge', 'protect', 'numbers', 'watermark', 'raster', 'document'],
  image: ['photo', 'exif', 'imgtext', 'bg', 'images', 'scan'],
  heic: ['heic', 'photo', 'exif', 'imgtext', 'bg'],
  audio: ['speech', 'trim'],
  video: ['speech', 'video', 'audio', 'trim', 'gif'],
  zip: ['zip'],
  doc: ['document']
};
// Herramientas que aceptan varios archivos a la vez.
export const MULTIPLE = new Set(['merge', 'images', 'photo', 'exif', 'heic', 'scan', 'zip']);
export const FILE_INPUT = {
  document: 'docFile', merge: 'mergeFile', split: 'splitFile', edit: 'editFile', compress: 'compressFile', images: 'imagesFile',
  raster: 'rasterFile', speech: 'speechFile', video: 'file', photo: 'photoFile', exif: 'exifFile', heic: 'heicFile', imgtext: 'imgtextFile',
  bg: 'bgFile', sign: 'signFile', scan: 'scanFile', protect: 'protectFile', numbers: 'numbersFile', watermark: 'watermarkFile', forms: 'formsFile',
  audio: 'audioFile', trim: 'trimFile', gif: 'gifFile', zip: 'zipFile'
};

export function dominantKind(files) {
  const counts = new Map();
  for (const file of files) { const kind = kindOf(file); counts.set(kind, (counts.get(kind) || 0) + 1); }
  let best = 'other', max = 0;
  for (const [kind, count] of counts) if (kind !== 'other' && count > max) { best = kind; max = count; }
  return best;
}

export function suggestTools(files) {
  const kind = dominantKind(files), list = [...(BY_KIND[kind] || [])];
  const same = files.filter(file => kindOf(file) === kind);
  // Con varios PDF, unir va primero; con una sola imagen, unir imágenes no tiene sentido.
  if (kind === 'pdf' && same.length > 1) return ['merge', ...list.filter(id => id !== 'merge')];
  if (kind === 'image' && same.length === 1) return list.filter(id => id !== 'images' && id !== 'scan').concat(['images']);
  return list;
}

// Archivos que llevan a una herramienta y el id del campo donde van.
export function inputFor(toolId, files) {
  const id = toolId === 'zip' && files.length && files.every(file => kindOf(file) === 'zip') ? 'unzipFile' : FILE_INPUT[toolId];
  const usable = MULTIPLE.has(toolId) && id !== 'unzipFile' ? files : files.slice(0, 1);
  return { inputId: id, files: usable };
}
