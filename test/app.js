// The whole shared core running on a pretend phone, with no screen. Every test that needs the app starts it from here.
const fs=require('fs'),path=require('path'),vm=require('vm'),ROOT=path.join(__dirname,'..'),CORE=ROOT+'/core/';
// The same files in the same order as the real app, so a new one is tested without being added to a list here.
const FILES=[...fs.readFileSync(ROOT+'/build.py','utf8').match(/^SCRIPTS = \[([\s\S]*?)\]/m)[1].matchAll(/'([\w-]+\.js)'/g)].map(m=>m[1]).filter(f=>fs.existsSync(CORE+f));
// connector.js checks the platform it's on, or hands itself to a test that asks for it by require. Here it has to do the first.
const CODE=FILES.map(f=>new vm.Script(fs.readFileSync(CORE+f,'utf8').replace(/^if \(typeof module !== 'undefined'\) module\.exports = [^\n]*\nelse /m,''),{filename:f}));
const nothing=()=>{};
/** The day n days from a time, as 2026-12-28. */
const key=(n=0,from=Date.now())=>{const d=new Date(from);d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
/** A clock that only moves when it's told to: {now, later(ms), Date}. Hand it to app() as o.clock. */
function stopped(at){
  const c={now:at,later:(ms=60000)=>{c.now+=ms}};
  c.Date=class extends Date{constructor(...a){a.length?super(...a):super(c.now)}static now(){return c.now}};
  return c;
}
/** One copy of the app. files: what's saved on it. o: {ai: is there a key, clock, native: platform functions to replace, and anything else its window has, such as NativeClock}.
 *  Returns {F: its files, calls: requests to AI as [id, request], g: its window, run(code), J(code): the same as plain data}. */
function app(files={},{ai=true,clock,native={},...more}={}){
  const F={...files},calls=[],g={console,URL,TextEncoder,TextDecoder,btoa,atob,Intl,Date:clock?clock.Date:Date,Math,JSON,setTimeout,Promise};g.window=g;
  const taken=name=>()=>{const q=JSON.stringify(g[name]||[]);g[name]=[];return q},counted=name=>()=>{g[name]=(g[name]||0)+1};
  g.Native={read:n=>F[n]??null,write:(n,j)=>(F[n]=j,true),list:()=>JSON.stringify(Object.keys(F)),hasKey:()=>ai,setKey:()=>true,api:(i,j)=>calls.push([i,JSON.parse(j)]),takeQueue:taken('q'),hasPhoto:()=>true,deletePhoto:nothing,
    tab:()=>'diary',tabBar:nothing,lit:nothing,go:nothing,ask:nothing,dictate:nothing,backup:(n,j)=>{g.out=j},restore:nothing,locate:counted('located'),country:()=>'AU',assist:nothing,matches:j=>{g.matched=j},used:counted('used'),crash:()=>null,wipe:nothing,
    compose:(...a)=>{g.composed=a},exportFile:(n,t,b)=>{g.file=b},workout:j=>{g.wo=j},...native};
  Object.assign(g,{NativeReminders:{takeLogged:taken('logs')},NativeHealth:{name:()=>'Health Connect',status:()=>'none',ask:nothing,read:nothing},...more});
  vm.createContext(g);for(const s of CODE)s.runInContext(g);
  const run=c=>vm.runInContext(c,g);
  return {F,calls,g,run,J:c=>JSON.parse(run(`JSON.stringify(${c})`))};
}
module.exports={app,key,stopped,FILES};
