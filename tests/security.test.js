import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = name => readFileSync(new URL('../'+name, import.meta.url),'utf8');
test('La página declara una política de seguridad de contenido estricta',()=>{
 const html=read('index.html');
 const csp=(html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)||[])[1];
 assert.ok(csp,'falta la CSP');
 assert.match(csp,/script-src 'self' 'wasm-unsafe-eval';/);
 assert.match(csp,/connect-src 'self' blob: data:;/);
 assert.match(csp,/object-src 'none'/);
 assert.doesNotMatch(csp,/[ ;]'unsafe-eval'/,'no se permite eval');
 assert.doesNotMatch(html.replace(/<script src="[^"]+"><\/script>|<script type="module" src="[^"]+"><\/script>/g,''),/<script\b/,'no debe haber scripts en línea');
});
test('Las librerías del hilo principal se sirven desde el propio sitio',()=>{
 for(const f of ['app.js','documents.js','pdf-edit.js','pdf-split.js','pdf-tools.js','book-ocr.js','ui.js','speech.js','tool-kit.js','images.js','pdf-extra.js','scan.js','media.js','utils.js','share.js','progress.js','offline.js','i18n.js']){
  const code=read(f).replace(/corePath:\s*'https:\/\/cdn\.jsdelivr\.net\/npm\/tesseract\.js-core@6\.0\.0'/,'');
  assert.doesNotMatch(code,/https:\/\/cdn\.jsdelivr\.net/,f);
 }
 for(const f of ['pdf-lib.min.js','jszip.min.js','pdf.min.mjs','pdf.worker.min.mjs','pdfmake.min.js','vfs_fonts.js','tesseract.min.js','tesseract.worker.min.js'])
  assert.ok(existsSync(new URL('../vendor/'+f, import.meta.url)),f);
});
