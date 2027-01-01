// Both connectors must offer exactly what core/connector.js asks for, with the same number of arguments.
const fs=require('fs'),A=require('assert'),R=__dirname+'/../',{CONNECTOR,EXTRAS}=require('../core/connector.js');
const java=fs.readFileSync(R+'connectors/android/src/app/servings/MainActivity.java','utf8'),jm={};
for(const m of java.matchAll(/@JavascriptInterface public (?:synchronized )?\w+ (\w+)\(([^)]*)\)/g))jm[m[1]]=m[2].trim()?m[2].split(',').length:0;
A.deepEqual(jm,CONNECTOR);
const web=fs.readFileSync(R+'connectors/web/web.js','utf8'),b=web.slice(web.indexOf('window.Native = {'),web.indexOf('\n};',web.indexOf('window.Native = {'))),wm={};
for(const m of b.matchAll(/^  (\w+): (?:async )?(?:\(([^)]*)\)|(\w+)) =>/gm))wm[m[1]]=m[3]?1:m[2].trim()?m[2].split(',').length:0;
wm.go=wm.go??1;wm.api=wm.api??2;
A.match(web,/function show\(name\)/);A.match(web,/async function callApi\(id, json\)/);
for(const m of b.matchAll(/ (hasPhoto|deletePhoto): (\w+) =>/g))wm[m[1]]=1;
A.deepEqual(wm,CONNECTOR);
// Extras: Android has every one in full. The website has none, not even an empty stand-in.
const ex=fs.readFileSync(R+'connectors/android/src/app/servings/Extras.java','utf8'),classes={},on={};
for(const m of ex.matchAll(/new (\w+)\(\), "Native(\w+)"/g))on[m[2]]=m[1];
for(const m of ex.matchAll(/final class (\w+) \{([\s\S]*?)\n    \}\n/g))classes[m[1]]=Object.fromEntries([...m[2].matchAll(/@JavascriptInterface public \w+ (\w+)\(([^)]*)\)/g)].map(x=>[x[1],x[2].trim()?x[2].split(',').length:0]));
A.deepEqual(Object.fromEntries(Object.entries(on).map(([k,v])=>[k,classes[v]])),EXTRAS);
for(const k in EXTRAS)A(!web.includes('Native'+k),'the website pretends to have '+k);
const asks=Object.fromEntries(Object.entries(EXTRAS).map(([k,v])=>[k.toLowerCase(),v]));
// The shared code may only use what is in the contract, and core must stay free of screens.
const ls=d=>fs.readdirSync(R+d).filter(f=>f.endsWith('.js')&&!['preact.js','connector.js','person.js'].includes(f)).map(f=>d+'/'+f);
for(const f of[...ls('core'),...ls('ui')])for(const m of[...fs.readFileSync(R+f,'utf8').matchAll(/Native\.(\w+)/g)].map(m=>m[1]))A(m in CONNECTOR||m==='web',f+' uses '+m);
for(const f of[...ls('core'),...ls('ui')])for(const m of fs.readFileSync(R+f,'utf8').matchAll(/EXTRA\.(\w+)(?:\.(\w+))?/g))A(asks[m[1]]&&(!m[2]||m[2] in asks[m[1]]),f+' uses '+m[0]);
for(const f of ls('core'))A(!/\bdocument\.|html`|htmPreact/.test(fs.readFileSync(R+f,'utf8')),f+' touches the screen');
// One file that can't be read leaves the whole app blank.
for(const f of[...ls('core'),...ls('ui')])new(require('vm').Script)(fs.readFileSync(R+f,'utf8'),{filename:f});
// Load order lists every file once.
const py=fs.readFileSync(R+'build.py','utf8'),order=[...py.slice(py.indexOf('SCRIPTS = ['),py.indexOf(']',py.indexOf('SCRIPTS = ['))).matchAll(/'([\w-]+\.js)'/g)].map(m=>m[1]);
A.deepEqual([...order].sort(),[...ls('core'),...ls('ui'),'x/preact.js','x/connector.js'].map(f=>f.split('/')[1]).sort());
// Both sides agree on what counts as the local network.
const {isLocalHost}=require('../core/providers.js'),re=new RegExp('^(?:'+java.match(/LOCAL = "\(\?i\)(.*)";/)[1].replace(/\\\\/g,'\\')+')$','i');
for(const h of['localhost','192.168.1.4','10.0.0.2','172.16.0.1','172.32.0.1','100.64.1.1','100.128.0.1','mac.local','evil.com','192.168.1.4.evil.com','8.8.8.8','a.b.local'])A.equal(re.test(h),isLocalHost(h),h);
for(const f of['connectors/web/web.js','connectors/android/src/app/servings/MainActivity.java'])A(!/2026-10-21|claude-haiku/.test(fs.readFileSync(R+f,'utf8')),f+' duplicates core');
// Everything loads into one page, so no two files may use the same top-level name, web.js included.
const seen={};for(const f of[...ls('core'),...ls('ui'),'core/connector.js','connectors/web/web.js'])for(const m of fs.readFileSync(R+f,'utf8').matchAll(/^(?:const|let|function|async function) (?:\{([^}]+)\}|([\w$]+))/gm))for(const n of(m[1]?m[1].split(','):[m[2]]).map(x=>x.trim())){A(!seen[n]||n==='R',`${n} is in ${seen[n]} and ${f}`);seen[n]=f}
console.log('connectors ok');
