import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tools, validRecents, pushRecent, quickTools, MAX_RECENTS } from '../navigation-core.js';
import { kindOf, dominantKind, suggestTools, inputFor, FILE_INPUT, MULTIPLE } from '../share-core.js';

const file = (name, type = '') => ({ name, type });
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('Los recientes quedan sin repetidos, con las herramientas más nuevas primero y un máximo', () => {
  assert.deepEqual(pushRecent([], 'photo'), ['photo']);
  assert.deepEqual(pushRecent(['photo', 'merge'], 'merge'), ['merge', 'photo']);
  let list = [];
  for (const id of ['photo', 'merge', 'split', 'edit', 'compress']) list = pushRecent(list, id);
  assert.equal(list.length, MAX_RECENTS);
  assert.deepEqual(list, ['compress', 'edit', 'split', 'merge']);
  assert.deepEqual(validRecents(['nada', 'photo', 'photo']), ['photo']);
  assert.deepEqual(validRecents('roto'), []);
});

test('Los accesos rápidos ponen primero los favoritos y no repiten las herramientas', () => {
  const ids = quickTools(['merge', 'photo'], ['photo', 'split', 'edit']).map(t => t.id);
  assert.deepEqual(ids, ['merge', 'photo', 'split', 'edit']);
  assert.equal(quickTools(['merge', 'photo'], ['split', 'edit', 'zip', 'qr'], 3).length, 3);
  assert.deepEqual(quickTools([], []), []);
});

test('Se reconoce el tipo de cada archivo compartido', () => {
  assert.equal(kindOf(file('a.PDF')), 'pdf');
  assert.equal(kindOf(file('foto.HEIC', 'image/heic')), 'heic');
  assert.equal(kindOf(file('foto.jpg', 'image/jpeg')), 'image');
  assert.equal(kindOf(file('nota.m4a', 'audio/mp4')), 'audio');
  assert.equal(kindOf(file('video.mov', 'video/quicktime')), 'video');
  assert.equal(kindOf(file('todo.zip', 'application/zip')), 'zip');
  assert.equal(kindOf(file('libro.epub')), 'doc');
  assert.equal(kindOf(file('rar.bin')), 'other');
  assert.equal(dominantKind([file('a.pdf'), file('b.pdf'), file('c.jpg')]), 'pdf');
});

test('Las sugerencias dependen del tipo y de cuántos archivos llegan', () => {
  assert.equal(suggestTools([file('a.pdf')])[0], 'compress');
  assert.equal(suggestTools([file('a.pdf'), file('b.pdf')])[0], 'merge');
  assert.equal(suggestTools([file('a.jpg', 'image/jpeg')])[0], 'photo');
  assert.ok(!suggestTools([file('a.jpg', 'image/jpeg')]).slice(0, 4).includes('scan'));
  assert.equal(suggestTools([file('a.jpg', 'image/jpeg'), file('b.jpg', 'image/jpeg')]).includes('images'), true);
  assert.equal(suggestTools([file('a.heic')])[0], 'heic');
  assert.equal(suggestTools([file('a.mp3', 'audio/mpeg')])[0], 'speech');
  assert.deepEqual(suggestTools([file('x.bin')]), []);
  for (const id of ['compress', 'merge', 'photo', 'heic', 'speech', 'zip', 'document']) assert.ok(tools.some(t => t.id === id));
});

test('Cada herramienta sugerida existe y tiene su campo de archivo en la página', () => {
  for (const [toolId, inputId] of Object.entries(FILE_INPUT)) {
    assert.ok(tools.some(t => t.id === toolId), 'herramienta desconocida ' + toolId);
    assert.ok(html.includes('id="' + inputId + '"'), 'falta el campo ' + inputId);
  }
  for (const id of MULTIPLE) assert.ok(new RegExp('id="' + FILE_INPUT[id] + '"[^>]*multiple').test(html) || new RegExp('<input[^>]*multiple[^>]*id="' + FILE_INPUT[id] + '"').test(html), id + ' debería aceptar varios archivos');
});

test('Los archivos se reparten según si la herramienta acepta uno o varios', () => {
  const three = [file('a.pdf'), file('b.pdf'), file('c.pdf')];
  assert.equal(inputFor('merge', three).files.length, 3);
  assert.equal(inputFor('compress', three).files.length, 1);
  assert.equal(inputFor('zip', [file('x.zip', 'application/zip')]).inputId, 'unzipFile');
  assert.equal(inputFor('zip', [file('x.jpg', 'image/jpeg'), file('y.pdf')]).inputId, 'zipFile');
});

test('El uso cuenta aperturas y sube las herramientas más usadas', async () => {
  const { bumpUsage, validUsage, topUsed } = await import('../navigation-core.js');
  let usage = {};
  for (const id of ['merge', 'merge', 'merge', 'qr', 'qr', 'zip', 'nada']) usage = bumpUsage(usage, id);
  assert.deepEqual(usage, { merge: 3, qr: 2, zip: 1 });
  assert.deepEqual(topUsed(usage).map(t => t.id), ['merge', 'qr']);
  assert.deepEqual(topUsed(usage, ['merge']).map(t => t.id), ['qr']);
  assert.deepEqual(validUsage({ merge: -1, qr: 'x', zip: 2.5, split: 4 }), { split: 4 });
  assert.deepEqual(validUsage(null), {});
});
