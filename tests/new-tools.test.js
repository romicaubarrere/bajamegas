import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBytes, sizeChange, withExtension, uniqueNames, wifiPayload, qrSvg, zipEntryLabel } from '../utils-core.js';
import { fitSize, isHeicBytes, isHeicName, sameFormat, quality, whiteToTransparent, opaqueBounds } from '../image-core.js';
import { pageLabel, visualToPage, visualSize, numberPosition, diagonalWatermark, signatureRect, unsupportedCharacters, tiledPositions, stripEncryptionLeftovers } from '../pdf-extra-core.js';
import { homography, project, outputSize, orderQuad, warp, enhance, defaultQuad } from '../scan-core.js';
import { parseTime, formatTime, checkRange, gifFrameTimes, gifSize, sliceChannels, toInt16, encodeMp3, recordingBitrate } from '../media-core.js';
import { tools, searchTools } from '../navigation-core.js';
import { readFileSync } from 'node:fs';

test('Formatos de tamaño y nombres', () => {
  assert.equal(formatBytes(500), '500 B');
  assert.equal(formatBytes(2048), '2 KB');
  assert.equal(formatBytes(1.5 * 1024 * 1024), '1,5 MB');
  assert.equal(sizeChange(100, 40), '−60 %');
  assert.equal(sizeChange(100, 120), '+20 %');
  assert.equal(withExtension('IMG_001.HEIC', 'jpg'), 'IMG_001.jpg');
  assert.equal(withExtension('carpeta/foto.png', 'webp', '-liviana'), 'foto-liviana.webp');
  assert.deepEqual(uniqueNames(['a.jpg', 'A.jpg', 'a.jpg', 'b']), ['a.jpg', 'A (2).jpg', 'a (3).jpg', 'b']);
  assert.deepEqual(zipEntryLabel('docs/2026/acta.pdf'), { name: 'acta.pdf', folder: 'docs/2026' });
});

test('QR: wifi y SVG', async () => {
  assert.equal(wifiPayload({ ssid: 'Casa;1', password: 'a:b"c', security: 'WPA' }), 'WIFI:T:WPA;S:Casa\\;1;P:a\\:b\\"c;;');
  assert.equal(wifiPayload({ ssid: 'Libre', security: 'nopass', hidden: true }), 'WIFI:T:nopass;S:Libre;H:true;;');
  assert.throws(() => wifiPayload({ ssid: '', password: 'x' }), /nombre de la red/);
  assert.throws(() => wifiPayload({ ssid: 'Casa', security: 'WPA' }), /contraseña/);
  const { default: qrcode } = await import('../vendor/qrcode.mjs');
  const qr = qrcode(0, 'M'); qr.addData('https://rominacaubarrere.com/cajito/'); qr.make();
  const svg = qrSvg(qr);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 (\d+) \1"/);
  assert.ok((svg.match(/h1v1h-1z/g) || []).length > 100);
});

test('Imágenes: tamaño, HEIC y firma', () => {
  assert.deepEqual(fitSize(4000, 3000, 1920), { width: 1920, height: 1440 });
  assert.deepEqual(fitSize(800, 600, 1920), { width: 800, height: 600 });
  assert.deepEqual(fitSize(800, 600, 0), { width: 800, height: 600 });
  const heic = new Uint8Array([0, 0, 0, 24, ...'ftypheic'].map(c => typeof c === 'string' ? c.charCodeAt(0) : c));
  assert.equal(isHeicBytes(heic), true);
  assert.equal(isHeicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), false);
  assert.equal(isHeicName('IMG_1.HEIC'), true);
  assert.equal(isHeicName('x', 'image/heif'), true);
  assert.equal(sameFormat('image/png'), 'png');
  assert.equal(sameFormat('image/heic'), 'jpeg');
  assert.equal(quality(200), 0.95);
  assert.equal(quality('x'), 0.8);
  const px = new Uint8ClampedArray([255, 255, 255, 255, 10, 10, 10, 255]);
  whiteToTransparent(px);
  assert.equal(px[3], 0); assert.equal(px[7], 255);
  const data = new Uint8ClampedArray(5 * 4 * 4); data[(2 * 5 + 1) * 4 + 3] = 255; data[(3 * 5 + 3) * 4 + 3] = 255;
  assert.deepEqual(opaqueBounds(data, 5, 4), { x: 1, y: 2, width: 3, height: 2 });
  assert.equal(opaqueBounds(new Uint8ClampedArray(16), 2, 2), null);
});

test('PDF: números, rotación, marca de agua y firma', () => {
  assert.equal(pageLabel('plain', 3, 10), '3');
  assert.equal(pageLabel('of', 3, 10), '3 de 10');
  assert.equal(pageLabel('page', 3, 10), 'Página 3 de 10');
  // Página A4 (595×842) girada: las esquinas visuales caen en las esquinas reales correctas.
  assert.deepEqual(visualToPage(0, 0, 595, 842, 0), { x: 0, y: 0 });
  assert.deepEqual(visualToPage(0, 0, 595, 842, 90), { x: 595, y: 0 });
  assert.deepEqual(visualToPage(0, 0, 595, 842, 180), { x: 595, y: 842 });
  assert.deepEqual(visualToPage(0, 0, 595, 842, 270), { x: 0, y: 842 });
  assert.deepEqual(visualToPage(842, 595, 595, 842, 90), { x: 0, y: 842 });
  assert.deepEqual(visualSize(595, 842, 270), { width: 842, height: 595 });
  assert.deepEqual(numberPosition('bottom-center', 600, 800, 20, 10), { x: 290, y: 28 });
  assert.deepEqual(numberPosition('top-right', 600, 800, 20, 10), { x: 552, y: 762 });
  const w = diagonalWatermark(600, 800, 300, 40);
  assert.ok(Math.abs(w.angle - 53.13) < 0.01);
  const rad = w.angle * Math.PI / 180;
  const cx = w.x + 150 * Math.cos(rad) - (40 / 3) * Math.sin(rad), cy = w.y + 150 * Math.sin(rad) + (40 / 3) * Math.cos(rad);
  assert.ok(Math.abs(cx - 300) < 1e-6 && Math.abs(cy - 400) < 1e-6, 'centrada');
  assert.ok(tiledPositions(600, 800, 200, 200).length > 12);
  // Clic en el centro de una vista previa de 300×400 de una página de 600×800.
  assert.deepEqual(signatureRect(150, 200, 300, 400, 600, 800, 100, 40), { x: 250, y: 380, width: 100, height: 40 });
  // Clic fuera del borde: la firma queda dentro de la página.
  assert.deepEqual(signatureRect(0, 0, 300, 400, 600, 800, 100, 40), { x: 0, y: 760, width: 100, height: 40 });
  assert.deepEqual(unsupportedCharacters('Página ñandú €'), []);
  assert.deepEqual(unsupportedCharacters('ok 😀 ő'), ['😀', 'ő']);
});

test('Escáner: perspectiva y mejora', () => {
  const quad = [{ x: 10, y: 20 }, { x: 90, y: 10 }, { x: 100, y: 90 }, { x: 5, y: 80 }];
  const H = homography([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], quad);
  quad.forEach((p, i) => {
    const q = project(H, [0, 1, 1, 0][i], [0, 0, 1, 1][i]);
    assert.ok(Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6);
  });
  assert.deepEqual(orderQuad([quad[2], quad[0], quad[3], quad[1]]), quad);
  assert.deepEqual(outputSize([{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }], 2000), { width: 2000, height: 1500 });
  // Una imagen 4×4 con la mitad izquierda negra: enderezar el cuadro completo la conserva.
  const src = { width: 4, height: 4, data: new Uint8ClampedArray(64) };
  for (let i = 0; i < 16; i++) { const v = i % 4 < 2 ? 0 : 255; src.data.set([v, v, v, 255], i * 4); }
  const out = warp(src, [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 3 }, { x: 0, y: 3 }], 4, 4);
  assert.equal(out[0], 0); assert.equal(out[3 * 4], 255); assert.equal(out[3], 255);
  const doc = new Uint8ClampedArray(64);
  for (let i = 0; i < 16; i++) doc.set(i === 5 ? [40, 40, 40, 255] : [200, 200, 200, 255], i * 4);
  enhance(doc, 4, 4, 'bw');
  assert.equal(doc[5 * 4], 0); assert.equal(doc[0], 255);
  assert.deepEqual(defaultQuad(100, 50, 0.1)[2], { x: 90, y: 45 });
});

test('Audio y video: tiempos, GIF y MP3', async () => {
  assert.equal(parseTime('83'), 83);
  assert.equal(parseTime('1:23'), 83);
  assert.equal(parseTime('1:02:03'), 3723);
  assert.equal(parseTime('0:05,5'), 5.5);
  assert.ok(Number.isNaN(parseTime('1 minuto')));
  assert.equal(formatTime(3723), '1:02:03');
  assert.equal(formatTime(65.25, true), '1:05.3');
  assert.deepEqual(checkRange(5, 100, 60), { start: 5, end: 60, length: 55 });
  assert.throws(() => checkRange(10, 5, 60), /posterior/);
  assert.throws(() => checkRange(70, 80, 60), /supera/);
  assert.throws(() => checkRange(0, 30, 60, 15), /15 segundos/);
  assert.deepEqual(gifFrameTimes(2, 0.5, 4), [2, 2.25]);
  assert.deepEqual(gifSize(1920, 1080, 480), { width: 480, height: 270 });
  assert.deepEqual(gifSize(320, 240, 480), { width: 320, height: 240 });
  assert.equal(sliceChannels([new Float32Array(100)], 10, 2, 5)[0].length, 30);
  assert.deepEqual([...toInt16(new Float32Array([1, -1, 0, 2]))], [32767, -32768, 0, 32767]);
  assert.equal(recordingBitrate(0, 0), 5750000);
  const { Mp3Encoder } = await import('../vendor/lamejs.mjs');
  const rate = 44100, tone = new Float32Array(rate);
  for (let i = 0; i < rate; i++) tone[i] = Math.sin(2 * Math.PI * 440 * i / rate) * 0.5;
  let progress = 0;
  const parts = await encodeMp3(Mp3Encoder, [tone, tone], rate, 128, p => { progress = p; });
  const bytes = Buffer.concat(parts.map(p => Buffer.from(p)));
  assert.equal(progress, 1);
  assert.ok(bytes.length > 10000 && bytes.length < 30000, 'un segundo a 128 kbps pesa ~16 KB: ' + bytes.length);
  assert.equal(bytes[0], 0xff); assert.equal(bytes[1] & 0xe0, 0xe0); // cabecera de cuadro MP3
});

test('PDF con contraseña: se protege y se desbloquea', async () => {
  const lib = await import('../vendor/pdf-lib-cantoo.mjs'), { PDFDocument, StandardFonts } = lib;
  const doc = await PDFDocument.create();
  doc.addPage().drawText('Cajito secreto', { x: 50, y: 700, font: await doc.embedFont(StandardFonts.Helvetica) });
  doc.encrypt({ userPassword: 'clave123', ownerPassword: 'clave123' });
  const locked = await doc.save();
  await assert.rejects(PDFDocument.load(locked), /encrypted/i);
  await assert.rejects(PDFDocument.load(locked, { password: 'otra' }), /incorrect/i);
  const open = await PDFDocument.load(locked, { password: 'clave123' });
  assert.equal(open.getPageCount(), 1);
  stripEncryptionLeftovers(open, lib);
  const reopened = await PDFDocument.load(await open.save());
  assert.equal(reopened.getPageCount(), 1);
});

test('Las herramientas nuevas están en el menú y se encuentran', () => {
  const ids = tools.map(t => t.id);
  for (const id of ['photo', 'exif', 'heic', 'imgtext', 'bg', 'sign', 'scan', 'forms', 'protect', 'numbers', 'watermark', 'audio', 'trim', 'gif', 'qr', 'zip']) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length, 'ids repetidos');
  assert.equal(searchTools('iphone')[0].id, 'heic');
  assert.ok(searchTools('firma').some(t => t.id === 'sign'));
  assert.ok(searchTools('wifi').some(t => t.id === 'qr'));
  assert.ok(searchTools('mp3').some(t => t.id === 'audio'));
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const tool of tools) {
    const target = (html.match(new RegExp('id="tab-' + tool.id + '"[^>]*aria-controls="([^"]+)"')) || [])[1];
    assert.ok(target, 'falta el botón oculto tab-' + tool.id);
    assert.ok(html.includes('id="' + target + '"'), 'falta el panel ' + target);
  }
});
