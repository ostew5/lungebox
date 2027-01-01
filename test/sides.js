// Left and right logged apart: one tick when they match, one set everywhere else, and nothing counted twice.
const A=require('assert'),fs=require('fs'),W=require('../core/workout.js');
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick'),R=__dirname+'/../core/',vm=require('vm');
const {app}=eval('(()=>{'+src.slice(i,j)+';return{app}})()'),J=x=>JSON.parse(JSON.stringify(x)),D=864e5,now=Date.now();
const side=(kg,reps,secs=null)=>({kg,reps,secs}),two=(l,r)=>({type:'normal',done:1,...W.joinSides(l,r)});
// what's stored: the weaker side is the set, and l and r are there only while they differ
A.deepEqual(J(W.joinSides(side(20,8),side(20,10))),{kg:20,reps:8,secs:null,l:side(20,8),r:side(20,10)});A.deepEqual(J(W.joinSides(side(20,8),side(20,8))),side(20,8));
for(const[l,r,want]of[[side(22,8),side(20,8),20],[side(20,12),side(22,4),22],[side(20,8),side(20,0),20],[side(null,8),side(5,8),null]])A.equal(W.weakerSide(l,r).kg,want);
A.equal(W.weakerSide(side(20,8),side(10,8),true).kg,20,'more help is weaker');A.equal(W.weakerSide(side(null,null,40),side(null,null,30)).secs,30);
// totals: each side once, and the same as before when they match
const ex='Bulgarian Split Squat',wk=(sets,o={})=>({id:'x'+Math.random(),start:now-3*D,end:now-3*D+36e5,from:'forkcast',blocks:[{id:'b',ex,side:true,sets,...o}]});
A.equal(W.setVolume(two(side(20,8),side(22,10)),true),380);A.equal(W.setVolume({kg:20,reps:8},true),320);A.equal(W.setVolume(two(side(20,8),side(20,8)),true),320);
A.equal(W.exerciseHistory([wk([two(side(20,8),side(22,10))])],ex)[0].volume,380);A.equal(W.muscleSets([wk([two(side(20,8),side(22,10))])],0,now,()=>({muscle:'Quads'})).Quads,1,'one set, not two');
// a damaged or hostile file
for(const bad of[{l:5,r:3},{l:side(20,8)},{l:null,r:null},{l:side(20,8),r:side(20,8)}])A(!('l' in W.tidySet({kg:20,reps:8,...bad})));
A.deepEqual(W.tidySet({kg:20,reps:8,l:{kg:'x',reps:8,evil:1},r:side(20,9)}).l,side(null,8));
// which exercises: one side at a time, not both dumbbells together
for(const n of['Bulgarian Split Squat','Single Arm Row','Alternating Dumbbell Curl','Walking Lunge (Dumbbell)'])A(W.oneSided(n),n);for(const n of['Bench Press (Dumbbell)','Farmers Walk','Bicep Curl (Dumbbell)'])A(!W.oneSided(n),n);
const a=app({settings:'{"rest":90}'}),b0="active.blocks[0]",set=n=>J(a.run(`${b0}.sets[${n}]`)),hint=n=>{const h=J(a.run(`hintFor(${b0},${n})`));return[h.l||side(h.kg,h.reps,h.secs),h.r||side(h.kg,h.reps,h.secs)].map(x=>[x.kg,x.reps])};
a.run("gear.since=0;addGear({...fromLibrary(LIBRARY.find(e=>e.name==='Bulgarian Split Squat'))});addGear({...fromLibrary(LIBRARY.find(e=>e.name==='Bench Press (Dumbbell)'))});startWorkout(null);saveActive({...active,blocks:[newBlock('Bulgarian Split Squat'),newBlock('Bench Press (Dumbbell)')]})");
A.equal(a.run(b0+'.split'),true);A.equal(a.run('active.blocks[1].split'),undefined);
const put=(n,l,r)=>a.run(`setSet(0,${n},joinSides(${JSON.stringify(l)},${JSON.stringify(r)}))`),no=side(null,null);
// typing one side fills in the other, and one tick logs both
put(0,side(20,8),no);A.deepEqual(hint(0),[[20,8],[20,8]]);A.equal(a.run('logSet(0,0)'),true);A.equal(set(0).l,undefined);A.deepEqual([set(0).kg,set(0).reps],[20,8]);
put(1,side(20,8),side(20,10));A.equal(a.run('logSet(0,1)'),true);A.equal(set(1).reps,8);A.equal(set(1).r.reps,10);
// the next set keeps the gap
{const[l,r]=hint(2);A.equal(r[0],l[0]);A.equal(r[1]-l[1],2);}put(2,side(20,7),no);A.deepEqual(hint(2),[[20,7],[20,9]]);
A.match(JSON.parse(a.g.wo).next[0].plan,/^L 20 kg × 7, R 20 kg × 9$/);
// from the notification, one number is for both sides
a.g.logs=[{at:now,said:'20 x 6'}];a.run('onLogged()');A.equal(set(2).l,undefined);A.equal(set(2).reps,6);
// unticking and turning it off leaves what was done
a.run(`saveActive({...active,blocks:active.blocks.map((x,i)=>i?x:splitBlock(x,false))})`);A.equal(set(1).r.reps,10);
a.run(`saveActive({...active,blocks:active.blocks.map((x,i)=>i?x:splitBlock(x,true))})`);
const id=a.run('finishWorkout(false)'),w=JSON.parse(a.F.workouts).list.find(x=>x.id===id);A.equal(w.blocks[0].sets[1].l.reps,8);A.equal(a.run(`volume(training.list[0])`),20*(16+18+12));
A.equal(a.run(`setText(training.list[0].blocks[0].sets[1],'w')`),'L 20 kg × 8, R 20 kg × 10');A.match(a.run('briefSets({blocks:[{...training.list[0].blocks[0],sets:[training.list[0].blocks[0].sets[1]]}]})[0]'),/left 8 at 20 kg, right 10 at 20 kg/);A.match(a.run('setShort(training.list[0].blocks[0].sets[1])'),/^L 20×8 R 20×10/);
{const s=J(a.run("tables().find(t=>t.name==='Sets')")),c=n=>s.cols.findIndex(x=>x.h===n);A.equal(s.rows[1][c('right_reps')],10);A.equal(s.rows[0][c('right_reps')],null);A.equal(s.rows[1].length,s.cols.length);}
// it carries through a restart, an edit, and a routine; and stays off once turned off
const again=app(a.F);A.equal(again.run('training.list[0].blocks[0].sets[1].r.reps'),10);again.run('editWorkout(training.list[0]);finishWorkout(false)');A.equal(again.run('training.list[0].blocks[0].sets[1].r.reps'),10);
again.run("startWorkout({id:null,name:'R',blocks:toRoutine(training.list[0].blocks)})");A.equal(again.run(b0+'.split'),true);A.equal(again.run(b0+'.sets[1].l'),undefined);again.run('discardWorkout()');
again.run("saveTraining(training.list.map(w=>({...w,blocks:w.blocks.map(b=>({...b,split:false}))})));startWorkout(null);saveActive({...active,blocks:[newBlock('Bulgarian Split Squat')]})");A.equal(again.run(b0+'.split'),false);
// how far apart they are
const h=[1,2,3].map(()=>wk([two(side(20,8),side(20,11))],{split:true})),bal=W.balance(h,ex,'w');A.equal(bal.weak,'left');A.equal(bal.pct,7);A.equal(bal.r.reps,11);A.equal(W.balance(h.slice(1),ex,'w'),null);
A.equal(W.balance([1,2,3].map(()=>wk([{type:'normal',kg:20,reps:8,done:1}],{split:true})),ex,'w').weak,'');A.equal(W.balance([1,2,3].map(()=>wk([{type:'normal',kg:20,reps:8,done:1}])),ex,'w'),null,'older workouts say nothing about sides');
// the switch on the Edit page reaches the workout under way and the routines, and a name that says one arm turns it on
{const e=app({settings:'{"rest":90}'}),side=()=>e.run('[active.blocks[0].side,active.blocks[0].split,routines.list[0].blocks[0].side].join()');
e.run("gear.since=0;addGear({name:'Bicep Curl (Machine)',equip:'Machine',kind:'w',main:['Biceps'],help:[]});saveRoutines([{id:'r',name:'R',blocks:[{id:'b',ex:'Bicep Curl (Machine)',note:'',rest:0,ss:'',side:false,sets:[{type:'normal',kg:20,reps:8}]}]}]);startWorkout(routines.list[0])");
A.match(side(),/^false,(false)?,false$/);e.run('editGear(gear.list[0].id,{side:true})');A.equal(side(),'true,true,true');e.run('editGear(gear.list[0].id,{side:false})');A.match(side(),/^false,(false)?,false$/);
e.run("editGear(gear.list[0].id,{side:undefined});editGear(gear.list[0].id,{name:'Single Arm Bicep Curl (Machine)'})");A.equal(side(),'true,true,true');
e.run("addGear({name:'Chest Press (Machine)',equip:'Machine',kind:'w',main:['Chest'],help:[],side:true})");A.equal(e.run("sideFor('Chest Press (Machine)')"),true);}
console.log('sides ok');
