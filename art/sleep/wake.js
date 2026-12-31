// How well an early alarm can pick its moment, hearing only what came before. For each held-out night it sets an alarm for a time the person was really asleep, and compares the lab's stage
// at that time with the stage when the alarm would ring instead.   node wake.js DIR [part of]
const fs=require('fs'),vm=require('vm'),D=process.argv[2],[K,M]=(process.argv[3]||'0/1').split('/').map(Number),C=__dirname+'/../../core/',g={Float32Array,Uint8Array,Int8Array,Math,atob,EXTRA:{},MINUTE:6e4,HOUR:36e5,isObj:Boolean,storedNum:x=>x};vm.createContext(g);
vm.runInContext(['stages','stages-net','record'].map(f=>fs.readFileSync(C+f+'.js','utf8')).join('\n').replace(/'use strict';/g,'')+';globalThis.go=l=>{const b=breathing(l);return{p:stageChances(STAGE_NET,b),n:b.n,clear:b.clear,have:b.have}}',g);
let s=1234+K;const rnd=()=>(s=s*16807%2147483647)/2147483647;
fs.readdirSync(D).filter(f=>f.endsWith('.f32')).sort().filter((f,i)=>i%M===K).forEach(f=>{
  const b=fs.readFileSync(D+'/'+f),l=new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),st=new Int8Array(fs.readFileSync(D+'/'+f.replace(/\.\d+\.f32$/,'.stage')));
  let end=Math.min(st.length,Math.floor(l.length/300))-1;while(end>0&&st[end]<1)end--; // last lab sleep
  for(let r=0;r<2;r++){let T=0;for(let k=0;k<40&&!T;k++){const x=end-Math.floor(rnd()*180);if(x>400&&st[x]>0)T=x}if(!T)continue;
    const looks=[];for(let e=T-60;e<=T;e+=4){const c=g.go(l.subarray(0,e*300)),q=[0,0,0,0];for(let j=c.n-4;j<c.n;j++)for(let i=0;i<4;i++)q[i]+=c.p[j*4+i]/4;
      let mv=0,h=0;{const w=l.subarray((e-10)*300,e*300),z=[...w].filter(v=>v===v).sort((a,b)=>a-b),mid=z[z.length>>1];for(let i=(e-4)*300;i<e*300;i++)if(l[i]>mid+10)mv++}for(let j=c.n-20;j<c.n;j++)if(c.clear[j]>.27)h++;
      looks.push([e,...q.map(v=>+v.toFixed(3)),mv,h,st[e]])}
    console.log(JSON.stringify({f,T,at:st[T],looks}))}});
