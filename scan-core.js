// Escáner: corrección de perspectiva y mejora de la imagen, sin DOM (trabaja sobre arreglos RGBA).

// Resuelve A·x = b (Gauss con pivoteo parcial).
function solve(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    if (Math.abs(M[pivot][col]) < 1e-12) throw new Error('Las esquinas no forman un cuadrilátero válido.');
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

// Homografía que lleva los 4 puntos from[] a los 4 puntos to[] (cada uno {x, y}).
export function homography(from, to) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = from[i], { x: u, y: v } = to[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
  }
  const h = solve(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function project(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return { x: (H[0] * x + H[1] * y + H[2]) / w, y: (H[3] * x + H[4] * y + H[5]) / w };
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Tamaño del documento enderezado; quad en orden: arriba-izq, arriba-der, abajo-der, abajo-izq.
export function outputSize(quad, maxSide = 2000) {
  let width = Math.max(dist(quad[0], quad[1]), dist(quad[3], quad[2]));
  let height = Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

// Ordena 4 puntos en arriba-izq, arriba-der, abajo-der, abajo-izq (por si el usuario los cruzó).
export function orderQuad(points) {
  const bySum = [...points].sort((a, b) => (a.x + a.y) - (b.x + b.y));
  const byDiff = [...points].sort((a, b) => (a.y - a.x) - (b.y - b.x));
  return [bySum[0], byDiff[0], bySum[3], byDiff[3]];
}

// Endereza: src es {data, width, height} RGBA; devuelve Uint8ClampedArray RGBA de outW×outH.
export function warp(src, quad, outW, outH) {
  const corners = [{ x: 0, y: 0 }, { x: outW - 1, y: 0 }, { x: outW - 1, y: outH - 1 }, { x: 0, y: outH - 1 }];
  const H = homography(corners, quad); // de la salida a la foto
  const out = new Uint8ClampedArray(outW * outH * 4), { data, width, height } = src;
  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const p = project(H, x, y);
      const fx = Math.min(Math.max(p.x, 0), width - 1), fy = Math.min(Math.max(p.y, 0), height - 1);
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(x0 + 1, width - 1), y1 = Math.min(y0 + 1, height - 1);
      const dx = fx - x0, dy = fy - y0, o = (y * outW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const a = data[(y0 * width + x0) * 4 + c], b = data[(y0 * width + x1) * 4 + c];
        const d = data[(y1 * width + x0) * 4 + c], e = data[(y1 * width + x1) * 4 + c];
        out[o + c] = (a * (1 - dx) + b * dx) * (1 - dy) + (d * (1 - dx) + e * dx) * dy;
      }
      out[o + 3] = 255;
    }
  }
  return out;
}

// Mejora: 'color' estira el contraste, 'gray' pasa a grises, 'bw' blanco y negro con umbral adaptativo.
export function enhance(data, width, height, mode = 'color') {
  if (mode === 'original') return data;
  const n = width * height, gray = new Float32Array(n);
  for (let i = 0; i < n; i++) gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  if (mode === 'bw') {
    // Umbral de Bradley: compara cada píxel con el promedio de su vecindario (tolera sombras).
    const integral = new Float64Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
      let row = 0;
      for (let x = 0; x < width; x++) { row += gray[y * width + x]; integral[(y + 1) * (width + 1) + x + 1] = integral[y * (width + 1) + x + 1] + row; }
    }
    const s = Math.max(8, Math.round(Math.max(width, height) / 16)), half = s >> 1;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - half), x2 = Math.min(width - 1, x + half), y1 = Math.max(0, y - half), y2 = Math.min(height - 1, y + half);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum = integral[(y2 + 1) * (width + 1) + x2 + 1] - integral[y1 * (width + 1) + x2 + 1] - integral[(y2 + 1) * (width + 1) + x1] + integral[y1 * (width + 1) + x1];
      const v = gray[y * width + x] * count < sum * 0.85 ? 0 : 255, o = (y * width + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = v;
    }
    return data;
  }
  // Estiramiento de contraste usando los percentiles 2 y 98 del brillo.
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) hist[Math.min(255, gray[i] | 0)]++;
  let acc = 0, lo = 0, hi = 255;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.02) { lo = v; break; } }
  acc = 0;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= n * 0.02) { hi = v; break; } }
  const range = Math.max(1, hi - lo);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (mode === 'gray') {
      const v = Math.min(255, Math.max(0, (gray[i] - lo) * 255 / range));
      data[o] = data[o + 1] = data[o + 2] = v;
    } else {
      for (let c = 0; c < 3; c++) data[o + c] = Math.min(255, Math.max(0, (data[o + c] - lo) * 255 / range));
    }
  }
  return data;
}

// Esquinas iniciales: un pequeño margen hacia adentro de la foto.
export function defaultQuad(width, height, inset = 0.04) {
  const dx = width * inset, dy = height * inset;
  return [{ x: dx, y: dy }, { x: width - dx, y: dy }, { x: width - dx, y: height - dy }, { x: dx, y: height - dy }];
}
