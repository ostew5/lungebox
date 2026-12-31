// The training read-out: what's kept about skipped sets, and whether what the strength model says about itself holds up on lifters whose truth is known.
const A=require('assert'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');const R=__dirname+'/../core/';const {app}=eval('(()=>{'+src.slice(i,j)+';return{app}})()'),J=x=>JSON.parse(JSON.stringify(x)),tick=(n=5)=>new Promise(r=>setTimeout(r,n));
(async()=>{
 // ---- skipped sets: unticked ones and an exercise taken out both count, warm-ups and extra sets don't, and a swap stands in for what it replaced
 const a=app(),names=['Bench Press (Barbell)','Lat Pulldown (Cable)','Leg Press (Machine)','Lying Leg Curl (Machine)'];
 for(const n of names){a.g.n=n;a.run('addGear(fromLibrary(LIBRARY.find(e=>e.name===n)))')}
 a.g.names=names;a.run("saveRoutines([{id:'r',name:'Full body',blocks:names.map((ex,i)=>({id:'b'+i,ex,note:'',rest:0,ss:null,sets:[{type:'warmup',kg:20,reps:8},...[1,2,3].map(()=>({type:'normal',kg:40,reps:8}))]}))}]);startWorkout(routines.list[0])");
 a.run("saveActive({...active,blocks:active.blocks.filter(b=>b.ex!==names[3]).map((b,i)=>({...b,ex:i===1?names[0]:b.ex,sets:[...b.sets.map((s,k)=>({...s,kg:40,reps:8,done:i===0||k<2?Date.now():null})),...(i===0?[{...b.sets[1],kg:40,reps:8,done:Date.now()}]:[])]}))})");
 const id=a.run('finishWorkout(false)');await tick(50);const w=J(a.run('training.list')).find(x=>x.id===id);
 A.deepEqual(w.plan,[{ex:names[0],sets:3,did:3},{ex:names[1],sets:3,did:1},{ex:names[2],sets:3,did:1},{ex:names[3],sets:3,did:0}]);
 A.deepEqual(J(app(a.F).run('training.list')).find(x=>x.id===id).plan,w.plan,'still there after a restart');
 a.run('startWorkout(null);saveActive({...active,blocks:[newBlock(names[0])]});logSet(0,0)');const free=a.run('finishWorkout(false)');await tick(50);A(!('plan'in J(a.run('training.list')).find(x=>x.id===free)),'no routine, so nothing was skipped');

 // ---- the model's own word on itself, against lifters whose true strength is known
 const g={console,Math};vm.createContext(g);for(const f of['strength','readout'])vm.runInContext(fs.readFileSync(R+f+'.js','utf8'),g);
 const {lifter}=require('./strength.js');
 for(const weeks of[8,26]){const z=[];let wrong=0;for(let k=1;k<=15;k++){const l=lifter(k,{weeks});Object.assign(g,{l,now:l.hist.at(-1).t});
  vm.runInContext('muscleChange(l.ex,{},l.hist,now-12*WEEK,now)',g).forEach((x,m)=>{if(!x)return;const s=Math.max(0,l.hist.findIndex(h=>h.t>=x.since)),real=l.real.at(-1)[m]-l.real[s][m];z.push((x.by-real)/x.sd);if(Math.abs(x.by)>=x.sd&&x.by*real<0)wrong++})}
  const near=z.filter(v=>Math.abs(v)<1).length/z.length;A(near>.55&&near<.85,`give or take should hold about two times in three, held ${near.toFixed(2)} at ${weeks} weeks`);A(wrong<=z.length*.03,`${wrong} changes said the wrong way round`)}
 // sleep: a real effect is found, and no effect isn't called clear
 const sleep=(by,weeks)=>[...Array(12)].map((_,k)=>{g.l=lifter(k+1,{weeks,sleepBy:by});return J(vm.runInContext('(()=>{const m=strengthNow(l.ex,{},l.hist);return dayRead(m.L,m.s,l.hist)[0]})()',g))});
 A(sleep(.03,26).every(x=>x.state==='clear'&&x.by<-.015));A(sleep(1e-9,26).filter(x=>x.state==='clear').length<=1);
 const none=lifter(1,{weeks:4});g.l=none;const d=J(vm.runInContext('(()=>{const m=strengthNow(l.ex,{},l.hist);return dayRead(m.L,m.s,l.hist)})()',g));A.equal(d[0].state,'start');A.match(d[0].text,/starting guess/);
 console.log('readout ok');
})().catch(e=>{console.error(e);process.exit(1)});
