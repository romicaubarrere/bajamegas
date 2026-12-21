import test from 'node:test';
import assert from 'node:assert/strict';
import { buildJpeg } from '../qa/fixtures/exif-jpeg.mjs';
import { isJpeg, jpegSegments, readJpegMeta, describeMeta, stripJpeg, needsRedraw } from '../exif-core.js';

test('Reconoce un JPG y recorre sus bloques', () => {
  const bytes = buildJpeg();
  assert.equal(isJpeg(bytes), true);
  assert.equal(isJpeg(new Uint8Array([0x89, 0x50, 0x4E, 0x47])), false);
  assert.deepEqual(jpegSegments(bytes).map(s => s.marker.toString(16)), ['e0', 'e1', 'fe', 'da']);
});

test('Lee cámara, fecha, orientación y ubicación', () => {
  const meta = readJpegMeta(buildJpeg({ orientation: 6 }));
  assert.equal(meta.exif, true); assert.equal(meta.gps, true);
  assert.equal(meta.make, 'Apple'); assert.equal(meta.model, 'iPhone 14');
  assert.equal(meta.date, '2026:12:01 10:20:30'); assert.equal(meta.orientation, 6);
  assert.equal(needsRedraw(meta), true);
  assert.equal(needsRedraw(readJpegMeta(buildJpeg())), false);
});

test('Sin ubicación no avisa de ubicación', () => {
  const meta = readJpegMeta(buildJpeg({ gps: false }));
  assert.equal(meta.exif, true); assert.equal(meta.gps, false);
  assert.ok(!describeMeta(meta).some(line => /ubicación/.test(line)));
});

test('Cuenta qué se va a borrar', () => {
  const lines = describeMeta(readJpegMeta(buildJpeg()));
  assert.ok(lines.some(l => /ubicación/.test(l)));
  assert.ok(lines.some(l => /iPhone 14/.test(l)));
  assert.ok(describeMeta(readJpegMeta(buildJpeg()), x => x.toUpperCase()).some(l => /^EL CELULAR O LA CÁMARA \(Apple iPhone 14\)$/.test(l)));
  assert.ok(lines.some(l => /cuándo/.test(l)));
  assert.deepEqual(describeMeta(readJpegMeta(new Uint8Array([0xFF, 0xD8, 0xFF, 0xDA, 0, 2, 0xFF, 0xD9]))), []);
});

test('Saca el EXIF y los comentarios sin tocar la imagen', () => {
  const original = buildJpeg();
  const { bytes, removed } = stripJpeg(original);
  assert.ok(removed > 0); assert.equal(bytes.length, original.length - removed);
  assert.deepEqual(jpegSegments(bytes).map(s => s.marker.toString(16)), ['e0', 'da']);
  const meta = readJpegMeta(bytes);
  assert.equal(meta.exif, false); assert.equal(meta.gps, false); assert.equal(meta.make, '');
  assert.deepEqual([...bytes.slice(-5)], [0x12, 0x34, 0x56, 0xFF, 0xD9]);
  assert.deepEqual(describeMeta(meta), []);
});

test('Un EXIF cortado no rompe la lectura', () => {
  const bytes = buildJpeg();
  const cut = bytes.slice(0, 60);
  assert.throws(() => readJpegMeta(cut), /dañado/);
  assert.throws(() => jpegSegments(new Uint8Array([1, 2, 3, 4])), /No es un JPG/);
});
