// Prueba básica en Firefox y WebKit (motor de Safari): carga con la CSP, herramientas de documentos y PDF con librerías propias.
import * as pw from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
const names=(process.env.BROWSERS||'firefox,webkit').split(',');
const port=process.env.QA_PORT||'4174';
const server=spawn('python3',['-m','http.server',port,'--bind','127.0.0.1'],{stdio:'ignore'});
const url='http://127.0.0.1:'+port+'/';
const failures=[];
const loadPdfLib="await new Promise((ok,fail)=>{if(window.PDFLib)return ok();const s=document.createElement('script');s.src='./vendor/pdf-lib.min.js';s.onload=ok;s.onerror=fail;document.head.append(s);});";
try{
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 await mkdir('qa-artifacts',{recursive:true});
 for(const name of names){
  const browser=await pw[name].launch(process.env.CHROME_PATH&&name==='chromium'?{executablePath:process.env.CHROME_PATH}:{});
  try{
   for(const [label,width,height] of [['desktop',1280,800],['mobile',390,844]]){
    const context=await browser.newContext({viewport:{width,height},acceptDownloads:true});
    const page=await context.newPage();const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(/Content[- ]Security[- ]Policy|Refused to/i.test(m.text()))errors.push('CSP: '+m.text().slice(0,200));});
    try{
     await page.goto(url,{waitUntil:'domcontentloaded'});await page.locator('#openSearch').waitFor({state:'visible'});
     assert.match(await page.title(),/^Cajito/);
     assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'desborde horizontal');
     await page.locator('#openSearch').click();await page.locator('#toolSearch').waitFor({state:'visible'});
     await page.locator('#toolSearch').fill('zzzz-no-match');await page.locator('#searchCount').filter({hasText:'No encontramos'}).waitFor();
     await page.keyboard.press('Escape');
     // Documento de texto → TXT
     await page.evaluate(()=>{location.hash='#convertir'});
     await page.locator('#docFile').setInputFiles({name:'synthetic.txt',mimeType:'text/plain',buffer:Buffer.from('Cajito synthetic QA fixture')});
     await page.locator('#docFormat').selectOption('txt');await page.locator('#docConvert').click();
     await page.locator('#docDownload').waitFor({state:'visible',timeout:20000});
     const [d1]=await Promise.all([page.waitForEvent('download'),page.locator('#docDownload').click()]);
     assert.match(await readFile(await d1.path(),'utf8'),/Cajito synthetic QA fixture/);
     // PDF sintético con pdf-lib propio
     const fixture=Buffer.from(await page.evaluate(new Function('return (async()=>{'+loadPdfLib+'const d=await window.PDFLib.PDFDocument.create();d.addPage().drawText("Synthetic QA");d.addPage();return Array.from(await d.save());})()')));
     // PDF → TXT con pdf.js propio (módulo y worker)
     await page.locator('#docFile').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:fixture});
     await page.locator('#docFormat').selectOption('txt');await page.locator('#docConvert').click();
     await page.locator('#docDownload').waitFor({state:'visible',timeout:30000});
     const [d2]=await Promise.all([page.waitForEvent('download'),page.locator('#docDownload').click()]);
     assert.match(await readFile(await d2.path(),'utf8'),/Synthetic QA/);
     // Dividir PDF
     await page.evaluate(()=>location.hash='split');await page.locator('#panel-split').waitFor({state:'visible'});
     await page.locator('#splitFile').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:fixture});
     await page.locator('#splitSize').fill('1');await page.locator('#splitGo').click();
     await page.locator('#splitResults button').filter({hasText:'Descargar parte 2'}).waitFor({timeout:30000});
     // Herramientas nuevas que no dependen de descargas externas
     const take=async id=>{await page.locator(id).waitFor({state:'visible',timeout:30000});const [d]=await Promise.all([page.waitForEvent('download'),page.locator(id).click()]);return readFile(await d.path());};
     await page.evaluate(()=>location.hash='heic');await page.locator('#panel-heic').waitFor({state:'visible'});
     await page.locator('#heicFile').setInputFiles('qa/fixtures/sample.heic');await page.locator('#heicGo').click();
     const jpg=await take('#heicDownload');assert.equal(jpg[0],0xff,'HEIC a JPG');
     await page.evaluate(()=>location.hash='numbers');await page.locator('#panel-numbers').waitFor({state:'visible'});
     await page.locator('#numbersFile').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:fixture});await page.locator('#numbersGo').click();
     assert.match((await take('#numbersDownload')).subarray(0,5).toString(),/^%PDF-/);
     await page.evaluate(()=>location.hash='protect');await page.locator('#panel-protect').waitFor({state:'visible'});
     await page.locator('#protectFile').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:fixture});
     await page.locator('#protectPassword').fill('Clave-QA-1');await page.locator('#protectConfirm').fill('Clave-QA-1');await page.locator('#protectGo').click();
     assert.ok((await take('#protectDownload')).toString('latin1').includes('/Encrypt'),'PDF protegido');
     await page.evaluate(()=>location.hash='qr');await page.locator('#panel-qr').waitFor({state:'visible'});
     await page.locator('#qrText').fill('https://rominacaubarrere.com/cajito/');
     assert.equal((await take('#qrPng')).subarray(1,4).toString(),'PNG');
     await page.evaluate(()=>location.hash='zip');await page.locator('#panel-zip').waitFor({state:'visible'});
     await page.locator('#zipFile').setInputFiles([{name:'a.txt',mimeType:'text/plain',buffer:Buffer.from('uno')},{name:'b.txt',mimeType:'text/plain',buffer:Buffer.from('dos')}]);await page.locator('#zipGo').click();
     assert.equal((await take('#zipDownload')).subarray(0,2).toString(),'PK');
     assert.deepEqual(errors,[]);
     console.log('PASS',name,label);
    }catch(e){failures.push(name+' '+label+': '+e.message);await page.screenshot({path:'qa-artifacts/'+name+'-'+label+'-failure.png',fullPage:true}).catch(()=>{});}
    finally{await context.close();}
   }
  }finally{await browser.close();}
 }
}finally{server.kill();}
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
