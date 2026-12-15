import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const server=spawn('python3',['-m','http.server','4173','--bind','127.0.0.1'],{stdio:'ignore'});
const url='http://127.0.0.1:4173/';
let browser;
const failures=[];
const require=createRequire(import.meta.url);
const axePath=require.resolve('axe-core/axe.min.js');
try {
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 await mkdir('qa-artifacts',{recursive:true});
 browser=await chromium.launch({headless:true});
 for(const [name,width,height] of [['desktop',1440,900],['tablet',768,1024],['mobile',390,844],['narrow',320,640]]){
  for(const theme of ['light','dark']){
   const context=await browser.newContext({viewport:{width,height},colorScheme:theme,acceptDownloads:true});
   const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   try{
    await page.goto(url,{waitUntil:'domcontentloaded'});await page.locator('#openSearch').waitFor({state:'visible'});
    await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
    assert.match(await page.title(),/^Cajito/);
    assert.equal(await page.locator('.cajito-brand img').evaluate(el=>el.complete&&el.naturalWidth>0),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'horizontal overflow');
    await page.screenshot({path:'qa-artifacts/'+name+'-'+theme+'.png',fullPage:true});
    await page.locator('#openSearch').focus();await page.keyboard.press('Enter');
    await page.locator('#toolSearch').waitFor({state:'visible'});
    assert.equal(await page.locator('#toolSearch').evaluate(el=>el===document.activeElement),true);
    await page.locator('#toolSearch').fill('zzzz-no-match');await page.locator('#searchCount').filter({hasText:'No encontramos'}).waitFor();
    await page.keyboard.press('Escape');assert.equal(await page.locator('#toolDialog').evaluate(el=>el.open),false);
    await page.locator('#themeToggle').click();await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForFunction(t=>document.documentElement.dataset.theme!==t,theme);
    await page.locator('#docFile').setInputFiles({name:'synthetic.txt',mimeType:'text/plain',buffer:Buffer.from('Cajito synthetic QA fixture')});
    await page.locator('#docFormat').selectOption('txt');await page.locator('#docConvert').click();
    await page.locator('#docDownload').waitFor({state:'visible',timeout:20000});
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#docDownload').click()]);
    assert.match(await readFile(await download.path(),'utf8'),/Cajito synthetic QA fixture/);
    assert.equal(await page.locator('#themeToggle').getAttribute('aria-pressed'),theme==='light'?'true':'false');
    await page.addScriptTag({path:axePath});
    const audit=await page.evaluate(()=>window.axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));
    await writeFile('qa-artifacts/axe-'+name+'-'+theme+'.json',JSON.stringify(audit,null,2));
    assert.equal(audit.violations.length,0,audit.violations.map(v=>v.id).join(', '));
    for(const [hash,panel] of [['split','split'],['merge','merge'],['speech','speech'],['video','video'],['convertir','document']]){
      await page.evaluate(h=>location.hash=h,hash);
      await page.locator('#panel-'+panel).waitFor({state:'visible'});
    }
    await page.locator('#docFile').setInputFiles({name:'invalid.bin',mimeType:'application/octet-stream',buffer:Buffer.from('invalid')});
    await page.locator('#docStatus').filter({hasText:'Formato no compatible'}).waitFor();
    assert.equal(await page.locator('#docConvert').isDisabled(),true);
    if(name==='desktop'&&theme==='light'){
      const fixture=await page.evaluate(async()=>{const p=await import('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm');const d=await p.PDFDocument.create();d.addPage().drawText('Synthetic QA');d.addPage();return Array.from(await d.save());});
      await page.evaluate(()=>location.hash='split');
      await page.locator('#splitFile').setInputFiles({name:'fixture.pdf',mimeType:'application/pdf',buffer:Buffer.from(fixture)});
      await page.locator('#splitSize').fill('1');await page.locator('#splitGo').click();
      await page.locator('#splitResults button').filter({hasText:'Descargar parte 2'}).waitFor({timeout:30000});
      const [pdf]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Descargar parte 1',exact:true}).click()]);
      assert.match((await readFile(await pdf.path())).subarray(0,5).toString(),/^%PDF-/);
      console.log('PASS synthetic PDF split');
      await page.evaluate(()=>location.hash='speech');
      const wav=Buffer.alloc(44+16000*2);wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
      await page.locator('#speechFile').setInputFiles({name:'silence.wav',mimeType:'audio/wav',buffer:wav});
      assert.equal(await page.locator('#speechGo').isEnabled(),true);
      console.log('PASS synthetic audio selection (not transcription)');
      await page.evaluate(()=>location.hash='convertir');
      await page.locator('#docAdvanced summary').click();await page.locator('#docScan').check();
      await page.locator('#docScanOptions').waitFor({state:'visible'});
      console.log('PASS OCR options (not recognition)');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',name,theme);
   }catch(e){failures.push(name+' '+theme+': '+e.message);await page.screenshot({path:'qa-artifacts/'+name+'-'+theme+'-failure.png',fullPage:true}).catch(()=>{});}
   finally{await context.close();}
  }
 }
}finally{await browser?.close();server.kill();}
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
