// Idioma de Cajito: español por defecto; el inglés y el portugués se cargan solo si se eligen.
// Traduce los textos de la página (y los mensajes que aparecen mientras se usa) con un diccionario,
// y guarda el texto original para poder volver al español sin recargar.
import { makeTranslator, validLang } from './i18n-core.js';

const KEY = 'cajito-lang';
const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']);
let lang = 'es';
try { lang = validLang(localStorage.getItem(KEY)); } catch { /* sin almacenamiento */ }

let translate = text => text;
let observer = null, active = false;
window.cajitoI18n = { get lang() { return lang; }, t: text => translate(text) };

const skipped = node => {
  for (let el = node.nodeType === 1 ? node : node.parentElement; el; el = el.parentElement) {
    if (SKIP.has(el.tagName) || el.id === 'enviar-kobo' || el.hasAttribute('data-i18n-skip')) return true;
  }
  return false;
};

function textNode(node) {
  if (node.__en === node.data || skipped(node)) return;
  const out = translate(node.data);
  if (out !== node.data) { node.__es = node.data; node.data = out; node.__en = out; }
}
function attributes(el) {
  for (const name of ATTRS) {
    const value = el.getAttribute?.(name);
    if (!value || el.__enAttr?.[name] === value) continue;
    const out = translate(value);
    if (out !== value) { (el.__esAttr ??= {})[name] = value; (el.__enAttr ??= {})[name] = out; el.setAttribute(name, out); }
  }
}
function tree(root) {
  if (root.nodeType === 3) { textNode(root); return; }
  if (root.nodeType !== 1 || skipped(root)) return;
  attributes(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === 3) textNode(node); else if (!skipped(node)) attributes(node);
  }
}
function revert(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let node = walker.currentNode; node; node = walker.nextNode()) {
    if (node.nodeType === 3 && node.__es !== undefined) { node.data = node.__es; delete node.__es; delete node.__en; }
    else if (node.nodeType === 1 && node.__esAttr) {
      for (const [name, value] of Object.entries(node.__esAttr)) node.setAttribute(name, value);
      delete node.__esAttr; delete node.__enAttr;
    }
  }
}

const original = { title: document.title };
const HTML_LANG = { es: 'es-UY', en: 'en', pt: 'pt-BR' };
const TITLES = { en: 'Cajito | Convert, transcribe and organize your files', pt: 'Cajito | Converta, transcreva e organize seus arquivos' };
const LABELS = { es: 'Idioma', en: 'Language', pt: 'Idioma' };
function chrome() {
  document.documentElement.lang = HTML_LANG[lang];
  document.title = lang === 'es' ? original.title : translate(original.title) !== original.title ? translate(original.title) : TITLES[lang];
  const select = document.getElementById('langToggle');
  if (select) { select.value = lang; select.setAttribute('aria-label', LABELS[lang]); }
}

function start() {
  if (active) return;
  active = true;
  tree(document.body);
  observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'childList') for (const node of record.addedNodes) tree(node);
      else if (record.type === 'characterData') textNode(record.target);
      else if (record.type === 'attributes') attributes(record.target);
    }
    observer.takeRecords();
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  observer.takeRecords();
}
function stop() {
  if (!active) return;
  active = false; observer.disconnect(); observer = null;
  revert(document.body);
}

async function setLang(next) {
  lang = validLang(next);
  try { localStorage.setItem(KEY, lang); } catch { /* sin almacenamiento */ }
  stop();
  if (lang === 'es') translate = text => text;
  else {
    const module = await import('./i18n-' + lang + '.js');
    translate = makeTranslator(module[lang.toUpperCase()], module.PATTERNS);
    start();
  }
  chrome();
  // Para que la lista de herramientas y los accesos rápidos se redibujen en el idioma nuevo.
  dispatchEvent(new CustomEvent('cajito-lang', { detail: lang }));
}

function init() {
  document.getElementById('langToggle')?.addEventListener('change', event => setLang(event.target.value));
  chrome();
  if (lang !== 'es') setLang(lang);
}
if (document.readyState === 'loading') addEventListener('DOMContentLoaded', init); else init();
