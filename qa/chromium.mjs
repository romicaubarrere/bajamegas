import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const server=spawn('python3',['-m','http.server','4173','--bind','127.0.0.1'],{stdio:'ignore'});
const url='http://127.0.0.1:4173/';
let browser;
const failures=[];
// Egress gate: real engines may download code and models (GET), but user files must never leave the device.
const egress=[];
const require=createRequire(import.meta.url);
const axePath=require.resolve('axe-core/axe.min.js');
try {
 for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,200));}
 await mkdir('qa-artifacts',{recursive:true});
 browser=await chromium.launch({headless:true});
 for(const [name,width,height] of [['desktop',1440,900],['tablet',768,1024],['mobile',390,844],['narrow',320,640]]){
  for(const theme of ['light','dark']){
   const context=await browser.newContext({viewport:{width,height},colorScheme:theme,acceptDownloads:true});
   context.on('request',req=>{const u=new URL(req.url());if(!/^https?:$/.test(u.protocol))return;const body=req.postDataBuffer();egress.push({run:name+'-'+theme,method:req.method(),host:u.host,bytes:body?body.length:0});});
   const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(/Content Security Policy|Refused to/i.test(m.text()))errors.push('CSP: '+m.text().slice(0,200));});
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
    await page.evaluate(()=>{location.hash='#convertir'});
    await page.locator('#docFile').setInputFiles({name:'synthetic.txt',mimeType:'text/plain',buffer:Buffer.from('Cajito synthetic QA fixture')});
    await page.locator('#docFormat').selectOption('txt');await page.locator('#docConvert').click();
    await page.locator('#docDownload').waitFor({state:'visible',timeout:20000});
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#docDownload').click()]);
    assert.match(await readFile(await download.path(),'utf8'),/Cajito synthetic QA fixture/);
    assert.equal(await page.locator('#themeToggle').getAttribute('aria-pressed'),theme==='light'?'true':'false');
    await page.evaluate(await readFile(axePath,'utf8'));
    const audit=await page.evaluate(()=>window.axe.run({preload:false,runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));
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
      const fixture=await page.evaluate(async()=>{await new Promise((ok,fail)=>{if(window.PDFLib)return ok();const s=document.createElement('script');s.src='./vendor/pdf-lib.min.js';s.onload=ok;s.onerror=fail;document.head.append(s);});const p=window.PDFLib;const d=await p.PDFDocument.create();d.addPage().drawText('Synthetic QA');d.addPage();return Array.from(await d.save());});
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
      // Exercise real engines independently so one failure does not hide the others.
      for (const [label,check] of [
        ['OCR recognition',async()=>{
          const bytes=await page.evaluate(async()=>{
            await new Promise((ok,fail)=>{if(window.PDFLib)return ok();const s=document.createElement('script');s.src='./vendor/pdf-lib.min.js';s.onload=ok;s.onerror=fail;document.head.append(s);});const {PDFDocument}=window.PDFLib;
            const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=450;
            const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,1400,450);ctx.fillStyle='black';ctx.font='72px Arial';ctx.fillText('HELLO WORLD',100,210);
            const d=await PDFDocument.create();const image=await d.embedPng(canvas.toDataURL('image/png'));d.addPage([700,225]).drawImage(image,{x:0,y:0,width:700,height:225});return Array.from(await d.save());
          });
          await page.locator('#docFile').setInputFiles({name:'scan.pdf',mimeType:'application/pdf',buffer:Buffer.from(bytes)});
          await page.locator('#docAdvanced').evaluate(el=>el.open=true);
          await page.locator('#docScan').check();await page.locator('#docLanguage').selectOption('eng');await page.locator('#docForceOCR').check();await page.locator('#docFormat').selectOption('txt');
          await page.locator('#docConvert').click();await page.locator('#docDownload').waitFor({timeout:120000});
          const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#docDownload').click()]);
          assert.match(await readFile(await d.path(),'utf8'),/hello\s+world/i);
        }],
        ['speech recognition',async()=>{
          const result=await new Promise((resolve,reject)=>{const p=spawn('espeak-ng',['-v','en-us','-s','135','-w','qa-artifacts/synthetic-voice.wav','Hello world. This is a test.']);p.on('error',reject);p.on('exit',code=>code===0?resolve():reject(Error('espeak exit '+code)));});
          await page.evaluate(()=>location.hash='speech');await page.locator('#panel-speech').waitFor({state:'visible'});
          await page.locator('#speechFile').setInputFiles('qa-artifacts/synthetic-voice.wav');await page.locator('#speechLanguage').selectOption('english');await page.locator('#speechGo').click();
          await page.locator('#speechResult').waitFor({timeout:180000});assert.match(await page.locator('#speechText').inputValue(),/hello|world|test/i);
        }],
        ['video compression',async()=>{
          const bytes=await page.evaluate(async()=>{
            const c=document.createElement('canvas');c.width=320;c.height=240;const ctx=c.getContext('2d');const stream=c.captureStream(15);const recorder=new MediaRecorder(stream,{mimeType:'video/webm'});const chunks=[];recorder.ondataavailable=e=>chunks.push(e.data);
            const done=new Promise(resolve=>recorder.onstop=resolve);recorder.start();let frame=0;const timer=setInterval(()=>{ctx.fillStyle=frame++%2?'#315c43':'#e6d9ae';ctx.fillRect(0,0,320,240);ctx.fillStyle='black';ctx.fillText('QA '+frame,20,40);},65);await new Promise(r=>setTimeout(r,2200));recorder.stop();await done;clearInterval(timer);stream.getTracks().forEach(t=>t.stop());return Array.from(new Uint8Array(await new Blob(chunks,{type:'video/webm'}).arrayBuffer()));
          });
          await page.evaluate(()=>location.hash='video');await page.locator('#panel-video').waitFor({state:'visible'});
          await page.locator('#file').setInputFiles({name:'fixture.webm',mimeType:'video/webm',buffer:Buffer.from(bytes)});await page.locator('#setup').waitFor({timeout:30000});await page.locator('#target').fill('0.5');await page.locator('#go').click();await page.locator('#done').waitFor({timeout:90000});
          const [d]=await Promise.all([page.waitForEvent('download'),page.locator('#dl').click()]);assert.ok((await readFile(await d.path())).length>0);
        }]
      ]){try{await check();console.log('PASS real '+label);}catch(e){failures.push(label+': '+e.message);await page.screenshot({path:'qa-artifacts/'+label.replaceAll(' ','-')+'-failure.png'}).catch(()=>{});await page.reload({waitUntil:'domcontentloaded'});}}

    }
    assert.deepEqual(errors,[]);
    console.log('PASS',name,theme);
   }catch(e){failures.push(name+' '+theme+': '+e.message);await page.screenshot({path:'qa-artifacts/'+name+'-'+theme+'-failure.png',fullPage:true}).catch(()=>{});}
   finally{await context.close();}
  }
 }
}finally{await browser?.close();server.kill();}
const external=egress.filter(r=>r.host!=='127.0.0.1:4173');
const hosts={};for(const r of external){const k=r.method+' '+r.host;hosts[k]=(hosts[k]||0)+1;}
const sent=external.filter(r=>!['GET','HEAD','OPTIONS'].includes(r.method)||r.bytes>0);
await writeFile('qa-artifacts/egress.json',JSON.stringify({requests:external.length,hosts,sent},null,2));
console.log('EGRESS external requests by method and host:',JSON.stringify(hosts));
if(sent.length)failures.push('egress: '+sent.length+' external request(s) carried data or used a write method: '+JSON.stringify(sent.slice(0,5)));
else console.log('PASS egress: no external request carried data or used a write method');
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
