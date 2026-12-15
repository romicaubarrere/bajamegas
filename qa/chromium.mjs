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
    assert.deepEqual(errors,[]);
    console.log('PASS',name,theme);
   }catch(e){failures.push(name+' '+theme+': '+e.message);await page.screenshot({path:'qa-artifacts/'+name+'-'+theme+'-failure.png',fullPage:true}).catch(()=>{});}
   finally{await context.close();}
  }
 }
}finally{await browser?.close();server.kill();}
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
