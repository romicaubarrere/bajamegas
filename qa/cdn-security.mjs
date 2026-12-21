import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
const expected = {'jszip':'3.10.1','pdfjs-dist':'4.10.38','pdfmake':'0.2.20','tesseract.js':'6.0.1','tesseract.js-core':'6.0.0','@huggingface/transformers':'4.3.2','pdf-lib':'1.17.1','heic-to':'1.6.7','@breezystack/lamejs':'1.2.7','gifenc':'1.0.3','qrcode-generator':'2.0.4','@cantoo/pdf-lib':'2.11.1'};
const actual = {};
for (const file of await readdir('.')) {
  if (!/\.(js|html)$/.test(file)) continue;
  const content = await readFile(file,'utf8');
  for (const match of content.matchAll(/https:\/\/cdn\.jsdelivr\.net\/npm\/((?:@[^/]+\/)?[^@/]+)@([^/'"\x60\s]+)/g)) {
    const [,name,version] = match;
    if (actual[name] && actual[name] !== version) throw Error('Mixed CDN versions: '+name);
    actual[name] = version;
  }
}
// Librerías copiadas en vendor/: se auditan igual, por la versión registrada en vendor/README.md.
for (const match of (await readFile('vendor/README.md','utf8')).matchAll(/^\| [^|]+ \| ((?:@[^/@ ]+\/)?[^@ |]+)@([0-9][^ |]*)/gm)) {
  const [,name,version] = match;
  if (actual[name] && actual[name] !== version) throw Error('Mixed versions: '+name);
  actual[name] = version;
}
if (Object.keys(actual).length !== Object.keys(expected).length || Object.entries(expected).some(([n,v])=>actual[n]!==v)) throw Error('CDN inventory drift: '+JSON.stringify(actual));
await mkdir('cdn-security-evidence',{recursive:true});
const evidence=[];
for(const [name,version] of Object.entries(actual)){
  const response=await fetch('https://api.osv.dev/v1/query',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({package:{name,ecosystem:'npm'},version}),signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('OSV lookup blocked '+name+': '+response.status);
  const result=await response.json();
  const findings=(result.vulns??[]).filter(v=>!v.withdrawn).map(v=>({id:v.id,aliases:v.aliases??[],summary:v.summary}));
  evidence.push({name,version,findings});
  console.log(name,version,JSON.stringify(findings));
}
await writeFile('cdn-security-evidence/osv.json',JSON.stringify({checkedAt:new Date().toISOString(),source:'OSV exact npm package versions',evidence},null,2));
if(evidence.some(e=>e.findings.length))process.exitCode=1;
