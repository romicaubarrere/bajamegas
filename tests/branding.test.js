import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => readFileSync(new URL('../'+name, import.meta.url),'utf8');
test('Cajito identity and local asset are wired',()=>{
 const html=read('index.html');
 assert.match(html,/<title>Cajito/);
 assert.match(html,/rel="icon"[^>]*href="\.\/cajito\.svg"/);
 assert.match(html,/class="cajito-brand"/);
 assert.match(read('cajito.svg'),/<svg\b/);
 assert.match(read('ux.css'),/\.cajito-brand/);
});
test('Existing storage compatibility and controls are retained',()=>{
 const html=read('index.html');
 assert.match(html,/<script src="\.\/theme\.js"><\/script>/);
 assert.match(read('theme.js'),/bajamegas-theme/);
 for(const id of ['themeToggle','openSearch','panel-video','panel-document']) assert.ok(html.includes('id="'+id+'"'),id);
});
