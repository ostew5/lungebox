// Rep ranges, RPE rules and "what next", with no screen.
const A=require('assert'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');const R=__dirname+'/../core/';const {app}=eval('(()=>{'+src.slice(i,j)+';return{app}})()'),J=x=>JSON.parse(JSON.stringify(x)),D=864e5;
const M=require('../core/reps.js');const T={big:true,lower:false,free:true},S={big:false,lower:false,free:false},t0=1.8e12;
const seq=(ex,reps,own=true,k0=0)=>reps.map((r,k)=>({t:t0+(k0+k)*3*D,items:[{ex,z:Math.log(r),own}]})),muscle=()=>[8,12],run=(s,traits={},start=muscle,picks={})=>M.learnReps({sessions:[...s].sort((a,b)=>a.t-b.t),traits,start,picks});
// starts at the goal, and following suggestions doesn't move it
A.deepEqual(run([]).get('x').range,[8,12]);A.deepEqual(run(seq('x',[10,9,10,11,10,10],false)).get('x').range,[8,12]);
// quick at first: two sessions of 5s is nearly all the way there
const two=run(seq('x',[5,5])).get('x');A(two.range[1]<=7,two.range.join());A.equal(two.how,'learned');
// settled: one odd day barely moves it, but a real change is followed within three sessions
const long=[...Array(12)].map((_,k)=>10+(k%3)-1),odd=run(seq('x',[...long,5])).get('x'),back=run(seq('x',[...long,5,10])).get('x'),change=run(seq('x',[...long,5,5,5])).get('x');A.deepEqual(odd.range,run(seq('x',long)).get('x').range);A.deepEqual(back.range,odd.range);A(change.range[1]<=8,change.range.join());
const m1=run(seq('x',long));A.equal(m1.settled('x'),true);A.equal(run(seq('x',[...long,5,5])).settled('x'),false);
// styles: heavy big lifts and light small ones are told apart, and new exercises start on the right one
const tr={};const all=[];for(const n of['Bench','Squat','Row'])tr[n]=T,all.push(...seq(n,[5,5,6,5]));for(const n of['Curl','Raise','Pushdown'])tr[n]=S,all.push(...seq(n,[15,14,16,15]));tr.Press=T;tr.Fly=S;
const m=run(all,tr);A.equal(m.styles.length,2);A.deepEqual(m.styles[0].names.sort(),['Bench','Row','Squat']);A(m.get('Press').range[1]<=7);A(m.get('Fly').range[0]>=11);A.equal(m.get('Fly').how,'style');A.equal(run(seq('a',[10,9,10]).concat(seq('b',[11,10,10]),seq('c',[9,10,11]),seq('d',[10,12,10])),{a:T,b:T,c:S,d:S}).styles.length,1,'no groups where there are none');
// by hand: used at once, still learns after, and research warnings only appear outside the studied range
const P={x:{lo:3,hi:5,t:t0+20*D}};A.deepEqual(run(seq('x',long.slice(0,5)),{},muscle,P).get('x').range,[3,5]);
for(const g of M.TRAIN_GOALS){A.equal(M.rangeWarning(g,true,...g.pick),'',g.id);A(g.pick[0]>=g.ok[0]&&g.pick[1]<=g.ok[1]);A(g.from.every(x=>/^https:/.test(x[1])))}
A.match(M.rangeWarning(M.goalById('strength'),true,8,12),/80%/);A.match(M.rangeWarning(M.goalById('muscle'),true,3,5),/joint/);A.match(M.rangeWarning(M.goalById('muscle'),true,25,40),/30%/);A.equal(M.leftFor(M.goalById('muscle'),false,12),1);A.equal(M.leftFor(M.goalById('strength'),true,6),2);
// speed on a phone-sized history
const big=[];for(let k=0;k<200;k++)big.push({t:t0+k*D,items:[...Array(6)].map((_,q)=>({ex:'e'+((k*5+q*7)%40),z:Math.log(6+(q*3+k)%12),own:true}))});let z=Date.now();run(big,Object.fromEntries([...Array(40)].map((_,q)=>['e'+q,q%2?T:S])));z=Date.now()-z;A(z<150,`${z} ms`);

(async()=>{
 const a=app({settings:JSON.stringify({rpe:true,trainGoal:'muscle',search:false}),profile:JSON.stringify({sex:'m',weight:80,height:180,age:24})});const add=n=>{a.g.n=n;a.run("addGear(fromLibrary(LIBRARY.find(e=>e.name===n)))")};
 ['Bench Press (Barbell)','Bicep Curl (Dumbbell)','Squat (Barbell)','Lat Pulldown (Cable)','Seated Row (Machine)','Triceps Rope Pushdown','Shoulder Press (Machine Plates)','Lying Leg Curl (Machine)','Leg Extension (Machine)','Plank'].forEach(add);
 const BP='Bench Press (Barbell)',past=(d,ex,kg,reps,rpe,n=3)=>{a.g.w={id:'p'+d+ex,start:Date.now()-d*D,end:Date.now()-d*D+36e5,title:'W',type:'strength',from:'forkcast',blocks:[].concat(ex).map((e,k)=>({id:'b'+k,ex:e,note:'',rest:120,ss:'',sets:[...Array(n)].map(()=>({type:'normal',kg:[].concat(kg)[k],reps,rpe,done:1}))}))};a.run('gear={...gear,since:0};saveTraining([...training.list,w].sort((x,y)=>x.start-y.start))')};
 // ---- RPE decides when the weight moves
 for(const d of[21,17,14,10,7])past(d,BP,80,10,8);
 const go=(sets,goal='muscle')=>{a.g.s=sets;a.g.gl=goal;a.run(`if(active)discardWorkout();startWorkout(null);saveActive({...active,blocks:[newBlock('${BP}')]});s.forEach((x,i)=>{logSet(0,i);setSet(0,i,x)})`);return J(a.run('({...adviceFor(active.blocks[0]),why:adviceWhy(active.blocks[0],adviceFor(active.blocks[0]))})'))};
 const mid=go([{kg:80,reps:10,rpe:8}]);A.equal(mid.kg,80);A.match(mid.why,/on target/);
 const easy=go([{kg:80,reps:12,rpe:6},{kg:80,reps:12,rpe:6}]);A(easy.kg>80,JSON.stringify(easy));A.match(easy.why,/RPE 6.*Time to go up/);
 const fail=go([{kg:80,reps:12,rpe:10}]);A(fail.kg<=80,'never up from a set at failure inside the range');const short=go([{kg:80,reps:5,rpe:10}]);A(short.kg<80);A.match(short.why,/come down/);
 // ---- choosing an odd weight offers a new range, and a new range is used at once
 go([{kg:80,reps:10,rpe:8}]);a.run('setSet(0,1,{kg:95})');const off=a.run('offRange(active.blocks[0])');A(off>=2&&off<=6,off);a.run(`setRange('${BP}',around(Math.log(4)))`);A.deepEqual(J(a.run(`(r=>[r.lo,r.hi,r.how])(rangeFor('${BP}'))`)),[3,5,'you']);A.equal(a.run('offRange(active.blocks[0])'),null);
 a.run(`setRange('${BP}',[8,12],true)`);A.equal(a.run(`rangeFor('${BP}').how`),'lock');a.run(`setRange('${BP}',null)`);
 // ---- goals: a new one restarts the ranges, and power is light, quick and leaves the strength estimate alone
 a.run("setTrainGoal('strength')");A.deepEqual(J(a.run(`(r=>[r.lo,r.hi])(rangeFor('${BP}'))`)),[4,6]);const st=go([]);A(st.kg>80&&st.reps<=6,JSON.stringify(st));
 a.run("setTrainGoal('power')");const pw=go([]);A(pw.fast&&pw.kg>=40&&pw.kg<=65&&pw.reps===4,JSON.stringify(pw));a.run("setSet(0,0,{});logSet(0,0)");A.equal(a.run('active.blocks[0].sets[0].fast'),true);A(Math.abs(a.run('adviceFor(active.blocks[0]).max')-pw.max)<pw.max*.03);A.deepEqual(J(a.run("(r=>[r.lo,r.hi])(rangeFor('Bicep Curl (Dumbbell)'))")),[8,12]);
 a.run("discardWorkout();setTrainGoal('muscle')");
 // ---- what next: fills the time with what today is about, and skips what's done, doubled up or trained yesterday
 a.run(`startWorkout(null);saveActive({...active,blocks:[newBlock('${BP}')]});[0,1,2].forEach(i=>logSet(0,i))`);let p=J(a.run('planNext(45)'));const names=p.items.map(x=>x.name);A(names.length>=2&&names.length<=6,names.join());A(!names.includes(BP));A.deepEqual(p.focus,['push']);A(/Shoulder|Triceps/.test(names.join()));A(!/Squat|Leg/.test(names[0]));A(p.mins<=52,p.mins);A.deepEqual(J(a.run('planNext(45)')).items.map(x=>x.name),names,'same answer every time');
 A(J(a.run('planNext(15)')).items.length<names.length);a.run('addNext(planNext(45).items)');A.equal(a.run('active.blocks.length'),1+names.length);p=J(a.run('planNext(45)'));A.equal(p.finish.length,names.length);A(p.items.every(x=>!names.includes(x.name)));a.run('discardWorkout()');
 past(1,['Squat (Barbell)','Leg Extension (Machine)'],[80,40],10,8,4);a.run('startWorkout(null)');p=J(a.run('planNext(60)'));A(!/Squat|Leg Ext/.test(p.items.map(x=>x.name).join()),'legs were yesterday: '+p.items.map(x=>x.name));A.notDeepEqual(p.focus,['legs']);a.run('discardWorkout()');
 // reopening the app in the middle of a workout
 a.run(`startWorkout(null);saveActive({...active,blocks:[newBlock('${BP}')]});logSet(0,0)`);const re=app(a.F);A.equal(re.run('active.blocks.length'),1);A(re.run('adviceFor(active.blocks[0]).kg')>0);a.run('discardWorkout()');
 const e=app();e.run('startWorkout(null)');A.equal(J(e.run('planNext(60)')).items.length,0);
 for(const s of J(a.run('tables()')))for(const r of s.rows)A.equal(r.length,s.cols.length,s.name);
 // a learned range takes in what you usually do, not only the middle of it, and isn't warned about for a set or two at one end
 {const s=[...Array(8)].map((_,k)=>({t:t0+k*3*D,items:[{ex:'x',z:Math.log(4.5),own:true,reps:[7,4,4,5,6,4]}]})),r=run(s).get('x').range;A(r[0]<=4&&r[1]>=6,`${r}`);}
 // ---- reps to weight and back: there and back again, more weight is always more strength, and light lifts bend more
{const C=require('../core/strength.js');for(const w of[1,2.5,4.9,5,12,40,200])for(const n of[0,1,2,5,12,30]){const m=C.liftOnce(w,n);A(Math.abs(C.loadFor(m,n)-w)<1e-6,`load ${w}x${n}`);A(Math.abs(C.repsFor(m,w)-n)<1e-6,`reps ${w}x${n}`)}
 for(let w=.5;w<250;w+=.5)for(const n of[1,8,20,40])A(C.liftOnce(w+.5,n)>C.liftOnce(w,n),`${w}x${n}`);
 const swap=(w,r,to)=>C.loadFor(C.liftOnce(w,r),to);A(Math.abs(swap(12,15,8)-16.4)<.1);A(swap(80,12,5)>96&&swap(80,12,5)<99);
 // a starting guess still gives the same weight for a usual set
 for(const kg of[10,40,120])A(Math.abs(C.loadFor(Math.exp(C.onCurve(Math.log(kg))),12)-kg/1.4)<1e-6)}
console.log('reps ok');
})().catch(e=>{console.error(e);process.exit(1)});
