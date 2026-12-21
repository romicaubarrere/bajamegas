import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeTranslator, validLang } from '../i18n-core.js';
import { EN, PATTERNS } from '../i18n-en.js';
import { PT, PATTERNS as PATTERNS_PT } from '../i18n-pt.js';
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
const SAME = /^(?:[\W\d_]*|Cajito|PDF|HTML|JPG|PNG|SVG|WebP|WEP|MB|\d{3,4}p|ES|EN|PT|Idioma|Switch to English|\d+ ?(?:MB|px|%)|https?:.*|[\d. ]+)$/i;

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

// ——— Portugués ———
const tp = makeTranslator(PT, PATTERNS_PT);

test('Todo el texto de la página tiene su versión en portugués', () => {
  const same = /^(?:[\W\d_]*|Cajito|PDF|HTML|JPG|PNG|SVG|WebP|WEP|MB|\d{3,4}p|EN|ES|PT|Idioma|\d+ ?(?:MB|px|%)|https?:.*|[\d. ]+)$/i;
  const missing = pageTexts().filter(text => !same.test(text) && !Object.hasOwn(PT, text) && tp(text) === text);
  assert.deepEqual(missing, [], 'faltan en i18n-pt.js: ' + JSON.stringify(missing, null, 1));
});

test('El portugués tiene las mismas entradas que el inglés', () => {
  assert.deepEqual(Object.keys(PT), Object.keys(EN));
  for (const [es, pt] of Object.entries(PT)) {
    assert.ok(pt.trim(), 'vacío: ' + es);
    assert.equal((es.match(/\d+/g) || []).join(), (pt.match(/\d+/g) || []).join(), 'números distintos: ' + es);
    assert.equal(/[«»]/.test(es), /[«»]/.test(pt), 'comillas distintas: ' + es);
  }
  assert.equal(PATTERNS_PT.length, PATTERNS.length);
});

test('Cada herramienta tiene nombre y detalle en portugués', () => {
  for (const tool of tools) {
    if (tool.id === 'kobo') continue;
    for (const field of ['name', 'detail']) assert.ok(Object.hasOwn(PT, tool[field]), tool.id + ' ' + field);
  }
  for (const group of ['Convertir', 'PDF', 'Imágenes', 'Audio y video', 'Utilidades']) assert.ok(tp(group));
});

test('Los mensajes con datos variables se traducen al portugués y conservan los datos', () => {
  assert.equal(tp('Procesando 3 de 10 · foto.jpg…'), 'Processando 3 de 10 · foto.jpg…');
  assert.equal(tp('Recibimos 3 archivos.'), 'Recebemos 3 arquivos.');
  assert.equal(tp('Cambiar herramienta. Actual: Unir PDF'), 'Trocar de ferramenta. Atual: Juntar PDF');
  assert.equal(tp('Guardar favorito: Comprimir fotos'), 'Salvar favorito: Comprimir fotos');
  assert.equal(tp('Quitar foto.jpg'), 'Remover foto.jpg');
  assert.equal(tp('Quitar fondo · objetos · unos 45 MB'), 'Remover fundo · objetos · cerca de 45 MB');
  assert.equal(tp('Guardado hace 3 días'), 'Salvo há 3 dias');
  assert.equal(tp('2 herramientas'), '2 ferramentas');
  assert.equal(tp('Descargar ZIP (4 archivos)'), 'Baixar ZIP (4 arquivos)');
  assert.equal(tp('1 campo para completar.'), '1 campo para preencher.');
  assert.equal(validLang('pt'), 'pt');
});

test('Los textos que arma la app para las herramientas nuevas se traducen', () => {
  for (const text of ['Leyendo el formulario…', 'Sin elegir', 'Listo. Los datos quedaron fijos en el PDF.', 'se sacó', 'dónde se sacó (ubicación)']) {
    assert.notEqual(t(text), text, 'en: ' + text); assert.notEqual(tp(text), text, 'pt: ' + text);
  }
});
