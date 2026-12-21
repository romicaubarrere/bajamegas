import test from 'node:test';
import assert from 'node:assert/strict';
import { shortName, labelFields, MAX_FIELDS } from '../forms-core.js';

test('Deja el nombre del campo legible', () => {
  assert.equal(shortName('topmostSubform[0].Page1[0].nombre_completo[0]'), 'nombre completo');
  assert.equal(shortName('Apellido'), 'Apellido');
  assert.equal(shortName('datos.domicilio.calle'), 'domicilio · calle');
  assert.equal(shortName(''), 'Campo');
  assert.equal(shortName('form1[0]'), 'form1');
});

test('Numera los nombres repetidos', () => {
  assert.deepEqual(labelFields(['x', 'x[1]', 'y']), ['x (1)', 'x (2)', 'y']);
  assert.ok(MAX_FIELDS >= 100);
});
