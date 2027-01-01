// Older sets logged for both arms together: asked about once, rewritten everywhere, and put back exactly as they were.
const A=require('assert'),fs=require('fs'),src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick'),R=__dirname+'/../core/',vm=require('vm');
const {app}=eval('(()=>{'+src.slice(i,j)+';return{app}})()'),J=x=>JSON.parse(JSON.stringify(x)),D=864e5,now=Date.now(),wait=()=>new Promise(r=>setTimeout(r,60));
const CURL='Bicep Curl (Dumbbell)',ROW='Single Arm Row (Cable)',SQ='Bulgarian Split Squat',BP='Bench Press (Barbell)';
const set=(ex,kg,reps,o={})=>({ex,kg,reps,warm:false,...o});
// Three months from Hevy, twice a week. Curls as both dumbbells added up, rows as the reps of both arms.
const hist=Array.from({length:24},(_,n)=>({id:'h'+n,start:now-(90-n*3.5)*D,end:now-(90-n*3.5)*D+36e5,title:'Pull',type:'strength',from:'hevy',learn:true,sets:[set(CURL,20,10,{warm:true}),...[0,1,2].map(()=>set(CURL,35+Math.floor(n/8)*5,10)),...[0,1].map(()=>set(ROW,30,21)),set(SQ,40,10),set(BP,80,8)]}));
const G=(name,start,equip)=>({id:name.slice(0,9),name,type:name,kind:'w',equip,gym:null,photo:null,brand:'',model:'',start,step:2.5,added:1,by:'import'});
const gear=[G(CURL,{Biceps:.8,Forearms:.2},'Dumbbell'),G(ROW,{Lats:.5,'Upper back':.3,Biceps:.2},'Cable'),G(SQ,{Quads:.6,Glutes:.4},'Dumbbell'),G(BP,{Chest:.6,Triceps:.2,Shoulders:.2},'Barbell')];
const files=(list=hist)=>({settings:JSON.stringify({notice:1,setupDone:true}),profile:JSON.stringify({sex:'m',weight:80,height:178,age:24}),workouts:JSON.stringify({list}),gear:JSON.stringify({since:1,gyms:[],gym:null,pending:[],list:gear})});
if(process.argv[2]==='files')console.log(JSON.stringify(files()));else (async()=>{
const a=app(files()),q=c=>J(a.run(c)),list=()=>JSON.parse(a.F.workouts).list,of=(w,ex)=>w.blocks.filter(b=>b.ex===ex).flatMap(b=>b.sets),bare=l=>l.map(({edited,...w})=>w);
const shape=()=>q('training.list.map(w=>blocksOf(w))'),first=shape();
// who is asked: one side at a time, and pairs of dumbbells from a file. Never a barbell
A.deepEqual(q('toAsk()').map(x=>[x.ex,x.n]).sort(),[[SQ,24],[CURL,24],[ROW,24]].sort());
// the preview is what happens
const p=q(`saidPreview('${CURL}','weight')`);A.equal(p.n,24);A.equal(p.sets,96);A.equal(p.rows.length,3);A.equal(p.rows[0].was.kg,45);A.equal(p.rows[0].now.kg,22.5);A.equal(p.now*2,p.was);A.deepEqual(shape(),first,'looking changes nothing');
const best=()=>q(`exerciseHistory(training.list,'${CURL}')`).at(-1),vol=q('volume(training.list[23])'),e0=best().e1rm,cap=()=>a.run(`(()=>{const c=capacity(brain().m,'${CURL}',{t:Date.now(),day:dayOf(Date.now()),items:[]});return Math.exp(c.y)})()`),c0=cap(),bp0=JSON.stringify(q(`exerciseHistory(training.list,'${BP}').map(x=>x.e1rm)`));
const rank=()=>q('muscleRanks(training.list).Biceps').p,k0=rank(),reads=()=>q('trainingReport()'),rep0=JSON.stringify(reads());
A.equal(a.run(`sayLogged('${CURL}','weight')`),24);await wait();
A.deepEqual(of(list()[23],CURL).map(s=>s.kg),[10,22.5,22.5,22.5]);A.deepEqual(of(list()[23],CURL)[1].was,{kg:45,reps:10,secs:null});A(!q('toAsk()').some(x=>x.ex===CURL));
// records, the model and totals follow, and other lifts don't move
A(Math.abs(best().e1rm-e0/2)<.01);A(cap()/c0>.47&&cap()/c0<.6,`${cap()} ${c0}`/* light weights bend more, so a bit over half */);A.equal(q('volume(training.list[23])'),vol-1350);A.equal(JSON.stringify(q(`exerciseHistory(training.list,'${BP}').map(x=>x.e1rm)`)),bp0);
A.equal(a.run(`maturity('${CURL}').sessions`),24);
// reps of both arms: halved and rounded down, now counted for each arm, and nothing is claimed about left against right
a.run(`sayLogged('${ROW}','reps')`);const r=list()[23].blocks.find(b=>b.ex===ROW);A.deepEqual(r.sets.map(s=>[s.kg,s.reps]),[[30,10],[30,10]]);A.equal(r.side,true);A.equal(r.split,undefined);A.equal(a.run(`balance(training.list,'${ROW}','w')`),null);
A.equal(a.run(`splitFor('${ROW}')`),true,'the next one opens left and right');A.equal(a.run(`setText(${JSON.stringify(r.sets[0])},'w',false,true)`),'30 kg × 10 each side');
// already each leg: numbers stay, both legs are counted
const v1=q('volume(training.list[23])');a.run(`sayLogged('${SQ}','each')`);A.equal(q('volume(training.list[23])'),v1+(a.run(`eachHand('${SQ}')`)?0:400));A.deepEqual(of(list()[23],SQ).map(s=>[s.kg,s.reps,s.was]),[[40,10,undefined]]);
A.equal(q('toAsk()').length,0);
// report, ranks and the spreadsheet all run on it and read the new numbers
A.notEqual(JSON.stringify(reads()),rep0);A(rank()>=k0,`a set in doubt already counted as the lower reading: ${rank()} ${k0}`);A.equal(q("tables().find(t=>t.name==='Sets')").rows.filter(x=>x.includes(CURL)&&x.includes(22.5)).length,24);
// another answer starts from the first numbers, not the halved ones
a.run(`sayLogged('${ROW}','both')`);A.deepEqual(of(list()[0],ROW)[0].was,{kg:30,reps:21,secs:null});A.deepEqual([of(list()[0],ROW)[0].kg,of(list()[0],ROW)[0].reps],[15,10]);
// a restart and a backup keep it, and a later import of the same file doesn't bring the old numbers back
const b=app(a.F);A.equal(b.run(`saidOf('${CURL}')`),'weight');A.equal(b.run('toAsk().length'),0);
b.run(`incoming={status:'ready',list:${JSON.stringify(hist.map(({learn,...w})=>w))},app:'Hevy'};saveImport(true)`);A.equal(b.run(`training.list[23].blocks.find(b=>b.ex==='${CURL}').sets[1].kg`),22.5);A.equal(b.run('toAsk().length'),0);
b.run(`incoming={status:'ready',list:${JSON.stringify([{...hist[0],learn:undefined,id:'new',start:now-D/2,end:now-D/2+36e5}])},app:'Hevy'};saveImport(true)`);A.equal(b.run('toAsk().length'),3,'a new workout is asked about');b.run(`sayLogged('${CURL}','weight')`);A.equal(b.run(`exerciseHistory(training.list,'${CURL}')[5].top`),17.5,'and what was halved is not halved again');
// undo: exactly as first logged
for(const ex of[CURL,ROW,SQ])a.run(`sayLogged('${ex}','')`);await wait();A.deepEqual(shape(),first);A.equal(q('toAsk()').length,3);A(Math.abs(cap()/c0-1)<1e-6);A.equal(rank(),k0);
// a set edited after the rewrite keeps the edit
a.run(`sayLogged('${CURL}','weight')`);a.run(`saveTraining(training.list.map((w,i)=>i?w:{...w,blocks:w.blocks.map(b=>b.ex!=='${CURL}'?b:{...b,sets:b.sets.map((s,n)=>n!==1?s:{...s,kg:99})})}))`);a.run(`sayLogged('${CURL}','')`);A.deepEqual(q(`training.list[0].blocks.find(b=>b.ex==='${CURL}').sets.map(s=>s.kg)`),[20,99,35,35]);
// "not sure" changes nothing and isn't asked again
const u=app(files());u.run(`sayLogged('${CURL}','unsure')`);A.equal(JSON.stringify(u.run('volume(training.list[23])')),JSON.stringify(vol));A(!J(u.run('toAsk()')).some(x=>x.ex===CURL));
// logged in the app: records are worked out again; sets the app already labelled aren't asked about
const mine=(n,t,o={})=>({id:'m'+n,start:t,end:t+36e5,title:'Arms',type:'strength',from:'forkcast',blocks:[{id:'b',ex:ROW,note:'',rest:0,ss:'',...o,sets:[{type:'normal',kg:30,reps:20+n,rpe:null,secs:null,km:null,done:1,sug:{kg:30,reps:20}}]}]});
const m=app(files([mine(0,now-9*D),mine(1,now-6*D),mine(2,now-3*D)]));m.run('rerecord(0)');const rec=()=>J(m.run('training.list[2].records'));const r0=rec();A(r0.length);m.run(`sayLogged('${ROW}','reps')`);A.notDeepEqual(rec(),r0);A.equal(m.run('training.list[2].blocks[0].sets[0].sug'),undefined);m.run(`sayLogged('${ROW}','')`);A.deepEqual(rec(),r0);A.deepEqual(J(m.run('training.list[2].blocks[0].sets[0].sug')),{kg:30,reps:20});
A.equal(app(files([mine(0,now-9*D,{side:true}),mine(1,now-6*D,{side:true,split:true})])).run('toAsk().length'),0);
// time, and small numbers
A.deepEqual(J(a.run("saidNumbers({secs:61},'reps')")),{kg:null,reps:null,secs:30});A.equal(a.run("halfReps(1)"),1);A.equal(a.run('halfReps(0)'),0);A.equal(a.run('halfKg(7.5)'),3.75);
// a damaged file
const bad=J(a.run(`tidyShape({blocks:[{ex:'x',said:'<b>',sets:[{kg:5,reps:5,was:7},{kg:5,reps:5,was:{kg:'9',reps:-1,evil:1}}]}]})`)).blocks[0];A.equal(bad.said,undefined);A.equal(bad.sets[0].was,undefined);A.deepEqual(bad.sets[1].was,{kg:null,reps:null,secs:null});
console.log('logged ok');
})().catch(e=>{console.error(e);process.exit(1)});
