// Cálculos de firmar, numerar y marca de agua, sin DOM.

// Texto del número de página.
export function pageLabel(format, number, total) {
  if (format === 'of') return number + ' de ' + total;
  if (format === 'page') return 'Página ' + number + ' de ' + total;
  return String(number);
}

// Convierte un punto tal como se ve la página (origen abajo a la izquierda, ya girada)
// a las coordenadas sin girar que usa pdf-lib. width/height son las de la página sin girar.
export function visualToPage(vx, vy, width, height, rotation = 0) {
  const r = ((rotation % 360) + 360) % 360;
  if (r === 90) return { x: width - vy, y: vx };
  if (r === 180) return { x: width - vx, y: height - vy };
  if (r === 270) return { x: vy, y: height - vx };
  return { x: vx, y: vy };
}

// Tamaño de la página tal como se ve.
export function visualSize(width, height, rotation = 0) {
  const r = ((rotation % 360) + 360) % 360;
  return r === 90 || r === 270 ? { width: height, height: width } : { width, height };
}

// Dónde va el número: posición del inicio del texto en coordenadas visuales.
export function numberPosition(position, pageWidth, pageHeight, textWidth, fontSize, margin = 28) {
  const bottom = margin, top = pageHeight - margin - fontSize;
  const left = margin, right = pageWidth - margin - textWidth, center = (pageWidth - textWidth) / 2;
  const table = {
    'bottom-center': [center, bottom], 'bottom-right': [right, bottom], 'bottom-left': [left, bottom],
    'top-center': [center, top], 'top-right': [right, top], 'top-left': [left, top]
  };
  const [x, y] = table[position] || table['bottom-center'];
  return { x, y };
}

// Marca de agua en diagonal, centrada: inicio del texto y ángulo, en coordenadas visuales.
export function diagonalWatermark(pageWidth, pageHeight, textWidth, fontSize) {
  const angle = Math.atan2(pageHeight, pageWidth) * 180 / Math.PI;
  const rad = angle * Math.PI / 180;
  const cx = pageWidth / 2, cy = pageHeight / 2;
  // Se corre el inicio para que el centro del texto quede en el centro de la página.
  const x = cx - (textWidth / 2) * Math.cos(rad) + (fontSize / 3) * Math.sin(rad);
  const y = cy - (textWidth / 2) * Math.sin(rad) - (fontSize / 3) * Math.cos(rad);
  return { x, y, angle };
}

// Tamaño de letra para que la diagonal ocupe ~70 % del largo de la página.
export function diagonalFontSize(pageWidth, pageHeight, widthAtSize1) {
  const diagonal = Math.hypot(pageWidth, pageHeight);
  return Math.max(12, Math.min(160, (diagonal * 0.7) / Math.max(widthAtSize1, 0.01)));
}

// Puntos de una grilla en mosaico, para repetir la marca de agua.
export function tiledPositions(pageWidth, pageHeight, stepX, stepY) {
  const points = [];
  for (let y = -stepY / 2; y < pageHeight + stepY; y += stepY) {
    const row = Math.round((y + stepY / 2) / stepY);
    for (let x = -stepX + (row % 2 ? stepX / 2 : 0); x < pageWidth + stepX; x += stepX) points.push({ x, y });
  }
  return points;
}

// Firma: el clic en la vista previa (px, origen arriba a la izquierda) es el centro de la firma.
// Devuelve el rectángulo en coordenadas visuales del PDF (origen abajo a la izquierda), dentro de la página.
export function signatureRect(clickX, clickY, previewWidth, previewHeight, pageWidth, pageHeight, sigWidth, sigHeight) {
  const scale = pageWidth / previewWidth;
  const cx = clickX * scale, cyTop = clickY * (pageHeight / previewHeight);
  let x = cx - sigWidth / 2, y = pageHeight - cyTop - sigHeight / 2;
  x = Math.min(Math.max(0, x), Math.max(0, pageWidth - sigWidth));
  y = Math.min(Math.max(0, y), Math.max(0, pageHeight - sigHeight));
  return { x, y, width: sigWidth, height: sigHeight };
}

// Solo caracteres que entran en la fuente estándar (WinAnsi): letras latinas, tildes, ñ, signos comunes.
export function unsupportedCharacters(text) {
  const bad = new Set();
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    const ok = (code >= 32 && code <= 126) || (code >= 160 && code <= 255) || '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ'.includes(ch);
    if (!ok) bad.add(ch);
  }
  return [...bad];
}

// Después de abrir un PDF con contraseña, quedan objetos del cifrado viejo (el diccionario /Encrypt,
// flujos de referencias y de objetos). Se borran para que la copia abra sin clave en cualquier lector.
export function stripEncryptionLeftovers(doc, { PDFName, PDFInvalidObject }) {
  const name = n => PDFName.of(n);
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    const dict = obj.dict || obj, get = key => dict?.get?.(name(key))?.toString();
    const type = get('Type');
    const encryptDict = get('Filter') === '/Standard' && dict.has?.(name('O')) && dict.has?.(name('U'));
    if (obj instanceof PDFInvalidObject || type === '/XRef' || type === '/ObjStm' || encryptDict) doc.context.delete(ref);
  }
  delete doc.context.trailerInfo.Encrypt;
}

