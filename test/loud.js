// The recorder's loudness, on made-up steady noise with and without breathing in it. It has to find quiet breathing under a low hum, and find none where there is none.
const A=require('assert'),fs=require('fs'),os=require('os'),path=require('path'),vm=require('vm'),{execFileSync:run}=require('child_process'),R=__dirname+'/../',T=fs.mkdtempSync(path.join(os.tmpdir(),'loud-'));
const g={Float32Array,Uint8Array,Int8Array,Math,atob};vm.createContext(g);vm.runInContext(fs.readFileSync(R+'core/stages.js','utf8')+';globalThis.go=b=>{const r=breathing(Float32Array.from(b,v=>v<2?NaN:(v-2)/2));return [...r.clear].filter(c=>c>.27).length/r.n}',g);
const env={...process.env};delete env.JAVA_TOOL_OPTIONS;run('javac',['-nowarn','-d',T,R+'connectors/android/src/app/servings/Loud.java',R+'test/android/LoudTest.java'],{env,stdio:'pipe'});
const N=8000*600;
/** level: the hum's size. breath: the breathing's. Breath is plain hiss, the hum falls away steeply with pitch. */
const heard=(level,breath)=>{let seed=5,hum=0,air=0,d=0;const rnd=()=>(seed=seed*16807%2147483647)/2147483647*2-1,s=new Int16Array(N);
  for(let i=0;i<N;i++){hum=hum*.95+rnd()*level;const t=i/8000%4,e=t<1.5?Math.sin(Math.PI*t/1.5):0,w=rnd();air=w-d;d=w;s[i]=Math.max(-32768,Math.min(32767,Math.round(hum+rnd()*2+air*breath*e)))}
  fs.writeFileSync(T+'/s',Buffer.from(s.buffer));run('java',['-cp',T,'app.servings.LoudTest',T+'/s',T+'/o'],{env,stdio:'pipe'});return go(fs.readFileSync(T+'/o'))};
const go=g.go,none=heard(12,0),quiet=heard(12,3),loud=heard(12,60);
if(process.argv[2])console.log({none,quiet,loud});
A.ok(none<.05,'no breathing, none found: '+none);A.ok(quiet>.8,'quiet breathing under a hum: '+quiet);A.ok(loud>.95,'loud breathing: '+loud);
A.equal((()=>{fs.writeFileSync(T+'/s',Buffer.alloc(16000));run('java',['-cp',T,'app.servings.LoudTest',T+'/s',T+'/o'],{env,stdio:'pipe'});return fs.readFileSync(T+'/o')[3]})(),1,'pure silence is marked');
fs.rmSync(T,{recursive:true});console.log('loud ok');
