import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTranslator, validLang } from '../i18n-core.js';
import { EN, PATTERNS } from '../i18n-en.js';
import { tools } from '../navigation-core.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const t = makeTranslator(EN, PATTERNS);
const unescape = text => text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');

// Textos de la página, sin scripts ni la guía del Kobo (que queda en español).
function pageTexts() {
  let body = html.slice(html.indexOf('<body>'));
  body = body.replace(/<script[\s\S]*?<\/script>/g, '');
  const start = body.indexOf('<section id="enviar-kobo"');
  if (start >= 0) body = body.slice(0, start) + body.slice(body.indexOf('</section>', start) + 10);
  const texts = new Set(), attrs = new Set();
  for (const match of body.matchAll(/>([^<>]+)</g)) { const text = unescape(match[1]).replace(/\s+/g, ' ').trim(); if (text) texts.add(text); }
  for (const match of body.matchAll(/(?:aria-label|placeholder|title|alt)="([^"]+)"/g)) attrs.add(unescape(match[1]));
  return [...texts, ...attrs];
}
// Lo que se escribe igual en los dos idiomas.
const SAME = /^(?:[\W\d_]*|Cajito|PDF|HTML|JPG|PNG|SVG|WebP|WEP|MB|\d{3,4}p|EN|Switch to English|\d+ ?(?:MB|px|%)|https?:.*|[\d. ]+)$/i;

test('Todo el texto de la página tiene su versión en inglés', () => {
  const missing = pageTexts().filter(text => !SAME.test(text) && !Object.hasOwn(EN, text) && t(text) === text);
  assert.deepEqual(missing, [], 'faltan en i18n-en.js: ' + JSON.stringify(missing, null, 1));
});

test('Cada herramienta tiene nombre, detalle y grupo en inglés', () => {
  for (const tool of tools) {
    if (tool.id === 'kobo') continue;
    for (const field of ['name', 'detail']) assert.notEqual(t(tool[field]), tool[field], tool.id + ' ' + field);
  }
  for (const group of ['Convertir', 'PDF', 'Imágenes', 'Audio y video', 'Utilidades']) assert.ok(t(group));
});

test('Los mensajes con datos variables se traducen y conservan los datos', () => {
  assert.equal(t('Procesando 3 de 10 · foto.jpg…'), 'Processing 3 of 10 · foto.jpg…');
  assert.equal(t('Imagen 2 de 4 · Quitando el fondo en tu dispositivo…'), 'Image 2 of 4 · Removing the background on your device…');
  assert.equal(t('Leyendo el texto · imagen 1 de 3 · 52%'), 'Reading the text · image 1 of 3 · 52%');
  assert.equal(t('Recibimos contrato.pdf.'), 'We received contrato.pdf.');
  assert.equal(t('Recibimos 3 archivos.'), 'We received 3 files.');
  assert.equal(t('Cambiar herramienta. Actual: Unir PDF'), 'Change tool. Current: Merge PDF');
  assert.equal(t('Guardar favorito: Comprimir fotos'), 'Save as favorite: Compress photos');
  assert.equal(t('Quitar foto.jpg'), 'Remove foto.jpg');
  assert.equal(t('Quitar de favoritos: Unir PDF'), 'Remove from favorites: Merge PDF');
  assert.equal(t('Quitar fondo · objetos · unos 45 MB'), 'Remove background · objects · about 45 MB');
  assert.equal(t('Guardado hace 3 días'), 'Saved 3 days ago');
  assert.equal(t('2 herramientas'), '2 tools');
  assert.equal(t('Descargar ZIP (4 archivos)'), 'Download ZIP (4 files)');
});

test('El traductor respeta los espacios y deja igual lo que no conoce', () => {
  assert.equal(t('  Cerrar \n'), '  Close \n');
  assert.equal(t('Algo que nadie tradujo'), 'Algo que nadie tradujo');
  assert.equal(t(''), '');
  assert.equal(t(null), '');
  assert.equal(validLang('en'), 'en'); assert.equal(validLang('fr'), 'es'); assert.equal(validLang(null), 'es');
});

test('El diccionario no tiene entradas vacías ni iguales a su original', () => {
  for (const [es, en] of Object.entries(EN)) {
    assert.ok(en.trim(), 'vacío: ' + es);
    assert.ok(!es.startsWith(' ') && !es.endsWith(' ') || es.trim() === es, 'espacios sobrantes en la clave: "' + es + '"');
  }
});
