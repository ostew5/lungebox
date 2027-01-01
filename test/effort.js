// Learning how close to failure someone trains, and suggestions once that's all the way: a simulated lifter who logs what really happened.
const A=require('assert'),fs=require('fs'),vm=require('vm'),Curve=require('../core/strength.js');
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');const R=__dirname+'/../core/';const {app}=eval('(()=>{'+src.slice(i,j)+';return{app}})()'),J=x=>JSON.parse(JSON.stringify(x)),D=864e5;
const rand=n=>()=>{n=(n*1103515245+12345)%2147483648;return n/2147483648};
const KIT=[['Bench Press (Barbell)',100,2.5],['Lat Pulldown (Cable)',95,2.5],['Seated Row (Machine)',90,5],['Bicep Curl (Dumbbell)',22,1],['Triceps Rope Pushdown',38,2.5]];
/** A gym-goer. stop(w) = reps they stop short by in workout w, 0 being failure. Reps really fall set to set after a hard one. rpe = do they log it. */
function lifter({seed=1,days,stop,rpe=true,gain=0.004,sets=3,goal='muscle',log=null}){
 const r=rand(seed),a=app({settings:JSON.stringify({rpe,trainGoal:goal,search:false}),profile:JSON.stringify({sex:'m',weight:80,height:180,age:24})}),out=[];let off=0;
 for(const[n]of KIT){a.g.n=n;a.run("addGear(fromLibrary(LIBRARY.find(e=>e.name===n)))")}
 a.run('gear={...gear,since:0}');
 const form=Object.fromEntries(KIT.map(([n])=>[n,1+(r()-.5)*.3]));
 days.forEach((ago,w)=>{const start=Date.now()-ago*D,today=1+(r()-.5)*.08;let nth=0;
  a.g.S=start;a.run(`startWorkout(null);saveActive({...active,start:S,blocks:[${KIT.map(([n])=>`newBlock('${n}')`)}]})`);
  KIT.forEach(([n,max],b)=>{let worn=1;for(let k=0;k<sets;k++){
   a.g.b=b;if(a.run('active.blocks[b].sets.length')<=k)a.run('saveActive({...active,blocks:active.blocks.map((x,i)=>i===b?{...x,sets:[...x.sets,newSet()]}:x)})');
   let adv=J(a.run('adviceFor(active.blocks[b])'));
   // The model steps aside where repeating last time has been the better guide. The screen then goes by suggest1.
   if(!adv){off++;adv=J(a.run("(()=>{const x=active.blocks[b],e=findExercise(x.ex),rest=restFor(e.gear,12),t=suggest1(lastTime(tracked(),x.ex),x,{...e,step:stepOf(e.gear),fail:rest===0}),h=hintFor(x,x.sets.length-1);return{kg:t&&t.up&&x.sets.length===1?t.kg:h.kg,reps:h.reps,rest,lo:8,hi:12}})()"))}
   const kg=adv.kg||KIT[b][2],can=Curve.repsFor(max*form[n]*today*(1+gain*(days[0]-ago)/7),kg)*worn,left=stop(w,k,r),reps=Math.max(0,Math.min(40,Math.floor(can-left)));
   const real=Math.max(0,can-reps),said=left<1?(r()<.5?0:.5):Math.min(5,Math.round(real*2)/2);
   nth++;out.push({w,b,k,nth,ex:n,kg,sug:adv.reps,rest:adv.rest,lo:adv.lo,hi:adv.hi,reps,real:can,said,max:max*form[n]*(1+gain*(days[0]-ago)/7),why:a.run('adviceFor(active.blocks[b])?adviceWhy(active.blocks[b],adviceFor(active.blocks[b])):""')});
   a.g.s={kg,reps,...(rpe?{rpe:10-said}:{}),done:start+nth*2e5};a.g.k=k;a.run('logSet(b,k);setSet(b,k,s)');
   if(!rpe&&a.run('asksLeft(active.blocks[b],k)'))a.g.L=[0,1,2,3,5].reduce((m,x)=>Math.abs(x-said)<Math.abs(m-said)?x:m),a.run('setSet(b,k,{left:L})');
   worn*=1-.17*Math.max(0,1-left/3)*(.8+.4*r());}});
  a.run('finishWorkout(false)');});
 return{a,out,off};}
/** Working sets at the new effort before the next suggestion aims for it. */
const lag=(out,from,ok)=>{const x=out.filter(s=>s.w>=from),i=x.findIndex(s=>ok(s.rest));return i<0?99:i};

// ---- weeks at RPE 8, three weeks off, an easy week, then every set to failure
const days=[58,56,54,51,49,47,44,42,40, 14,12,10, 7,5,3,1],plan=(w,k,r)=>w<9?2:w<12?3+r():r()*.5;
const lags=[];let easy=[],share=[];
for(let s=1;s<=20;s++){const{a,out}=lifter({seed:s*77,days,stop:plan});lags.push(lag(out,12,x=>x===0));easy.push(Math.max(...out.filter(x=>x.w===11).map(x=>x.rest)));
 const later=out.filter(x=>x.w===13);share.push(later.filter(x=>x.rest===0).length/later.length);
 if(s===1){const e=J(a.run('effortLearned()'));A(e.left<.6&&e.n>200&&e.start>e.left&&e.by.big.aim===0&&e.by.small.aim===0,JSON.stringify(e))}}
if(process.argv[2])console.log(share.join());A(share.filter(x=>x===1).length>=18,'the next workout aims at failure all through: '+share);
lags.sort((x,y)=>x-y);
A(lags[10]<=6&&lags.at(-1)<=15,'sets to notice: '+lags);A(easy.filter(x=>x>=2).length>=18,'the easy week is followed too: '+easy);
// not rating sets, only answering the question after the last one
const asked=[];for(let s=1;s<=6;s++)asked.push(lag(lifter({seed:s*31,days,stop:plan,rpe:false}).out,12,x=>x===0));asked.sort((x,y)=>x-y);A(asked.at(-1)<=15,'without RPE it takes a workout at most: '+asked);

// ---- one all-out set, or a last set to failure on each exercise, doesn't change the plan. Steady training never does
for(let s=1;s<=3;s++){const{out}=lifter({seed:s*13,days:days.slice(0,9),stop:(w,k,r)=>1.5+r()});A(out.filter(x=>x.w>1&&x.rest===0).length===0,'about two left stays that way')}
const M=require('../core/reps.js'),S=(l,own=true,t=0)=>l.map(left=>({t,big:true,left,own}));
A.equal(M.learnEffort([...S(Array(20).fill(2)),...S([0])],[2,1]).big.aim,2);A.equal(M.learnEffort([],[2,1]).small.aim,1);A.equal(M.learnEffort(S(Array(20).fill(2)),[2,1]).big.aim,2);
A(M.learnEffort(S(Array(8).fill(0)),[2,1]).small.left<.4,'what you do on big lifts teaches the small ones');

// ---- three months of failure: the weight keeps going up, reps fall from set to set, and the rep range stays where it was
const long=[];for(let d=90;d>0;d-=3)long.push(d);
let show='';
for(const s of[1,5,6]){const{a,out,off}=lifter({seed:s*991,days:long,stop:(w,k,r)=>r()*.5,gain:.008});
 for(const[ex]of KIT){const x=out.filter(q=>q.ex===ex&&q.w>5),f=x.filter(q=>!q.k),end=f.at(-1),grew=end.max/f[0].max,moved=end.kg/f[0].kg;
  const err=f.reduce((t,q)=>t+Math.abs(q.sug-q.reps),0)/f.length,bias=k=>{const l=x.filter(q=>q.k===k);return l.reduce((t,q)=>t+q.sug-q.reps,0)/l.length};
  A(end.kg>=f[0].kg&&moved>grew-.1,`${s} ${ex} got stuck: ${f[0].kg} to ${end.kg}`);A(err<2.3,`${s} ${ex} is off by ${err}`);for(const k of[0,1,2])A(Math.abs(bias(k))<1.6,`${s} ${ex} set ${k+1} is off by ${bias(k)}`);
  A(Math.sqrt(end.lo*end.hi)<15&&Math.sqrt(end.lo*end.hi)>6,`${s} ${ex} range ran off to ${end.lo}-${end.hi}`);
  show+=`${s} off${off} ${ex}: ${f[0].kg}->${end.kg} (x${moved.toFixed(2)} vs x${grew.toFixed(2)}), range ${end.lo}-${end.hi}, err ${err.toFixed(1)}, bias ${[0,1,2].map(k=>bias(k).toFixed(1))}\n`;
 }}

// ---- the rules one at a time: bench, 8 to 12, someone who has been going to failure
{const BP='Bench Press (Barbell)',a=app({settings:JSON.stringify({rpe:true,trainGoal:'muscle',search:false}),profile:JSON.stringify({sex:'m',weight:80,height:180,age:24})});a.g.n=BP;a.run("addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));gear={...gear,since:0};setRange(n,[8,12],true)");
 const go=(last,today=[],rpe=10)=>{a.g.H=[9,6,3].map((d,k)=>({id:'w'+d,start:Date.now()-d*D,end:Date.now()-d*D+36e5,from:'forkcast',title:'t',type:'strength',blocks:[{id:'b',ex:BP,note:'',ss:'',rest:120,sets:(k===2?last:[10,8,7]).map(reps=>({type:'normal',kg:80,reps,rpe,done:1}))}]}));a.g.T=today;
  a.run("if(active)discardWorkout();saveTraining(H);startWorkout(null);saveActive({...active,blocks:[newBlock(n)]});T.forEach(([kg,reps,rpe],i)=>{logSet(0,i);setSet(0,i,{kg,reps,rpe,done:Date.now()+i})})");
  return J(a.run('({...adviceFor(active.blocks[0]),why:adviceWhy(active.blocks[0],adviceFor(active.blocks[0]))})'))};
 const top=go([12,10,8]);A.deepEqual([top.kg,top.rest],[82.5,0],'top of the range at RPE 10 goes up: '+JSON.stringify(top));A(top.reps>=9&&top.reps<=11);A.match(top.why,/top of your range last time.*train to failure/);
 {const r=J(a.run('[0,1,2].map(i=>hintFor(active.blocks[0],i).reps)'));A(r[0]===top.reps&&r[1]<r[0]&&r[2]<r[1]&&r[2]>=6,'falls over the sets still to do: '+r);}
 const same=go([11,9,8]);A.deepEqual([same.kg,same.reps],[80,11],'not there yet, so match it');
 const two=go([11,9,8],[[80,11,10]]);A.equal(two.kg,80);A(two.reps>=8&&two.reps<=10,'fewer on set 2: '+two.reps);A.match(two.why,/expect fewer reps/);const three=go([11,9,8],[[80,11,10],[80,9,10]]);A(three.reps<two.reps&&three.kg===80,`and on set 3: ${three.reps}`);
 A.equal(go([12,10,8],[[80,12,9.5]]).kg,80,'no jump in the middle of a workout after a set at 9.5');A(go([11,9,8],[[80,12,7]]).kg>80,'but an easy one still goes up');
 A.equal(go([12,12,12],[],8).rest,2);A.equal(a.run("nextTime(n).rest"),2);
 // where the model steps aside, the simple rule goes up at failure too
 const W=require('../core/workout.js'),l={block:{sets:[12,10,8].map(reps=>({type:'normal',kg:80,reps,rpe:10}))}},e={name:BP,kind:'w',step:2.5};A.equal(W.suggest1(l,{lo:8,hi:12},{...e,fail:true}).kg,82.5);A.equal(W.suggest1(l,{lo:8,hi:12},e).kg,80);}
// ---- reps left first, RPE once that's second nature, and what each RPE means
{const{a}=lifter({seed:9,days:[9,6,3],stop:()=>2,rpe:false});A.equal(a.run('readyForRpe()'),true);a.run('saveSettings({rpeSaid:true})');A.equal(a.run('readyForRpe()'),false,'only ever once');
 A.equal(lifter({seed:9,days:[3],stop:()=>2,rpe:false}).a.run('readyForRpe()'),false,'not on day two');
 A.deepEqual([6.5,7,7.5,9,9.5,10].map(v=>a.run(`rpeTip(${v})`)),['Definitely 3 more. Maybe 4.','Definitely 3 more.','Definitely 2 more. Maybe 3.','Definitely 1 more.','Maybe 1 more, but not for sure.','Nothing left. Not one more rep.']);}
// ---- a machine the model doesn't know yet (Oliver, 31 Dec): their own Chest Press, 30 kg x 8 with 4 left, then 40 kg typed
{const X='Chest Press (Machine)',{a}=lifter({seed:77,days:[21,18,15],stop:(w,k,r)=>1.5+r()});a.g.X=X;a.run("addGear(fromLibrary(LIBRARY.find(e=>e.name===X)));editGear(gearOf(X).id,{step:2.5,stepSet:true})");
 const begin=ago=>{a.g.S=Date.now()-ago*D;a.run('startWorkout(null);saveActive({...active,start:S,blocks:[newBlock(X)]})')},set=(i,kg,reps,rpe)=>{a.g.i=i;a.g.s={kg,reps,rpe};a.run("while(active.blocks[0].sets.length<=i)saveActive({...active,blocks:active.blocks.map(x=>({...x,sets:[...x.sets,newSet()]}))});setSet(0,i,s);logSet(0,i)")},adv=()=>J(a.run('adviceFor(active.blocks[0])')),ripe=()=>J(a.run('maturity(X)'));
 begin(12);A.deepEqual([ripe().known,ripe().fresh,ripe().score,ripe().sessions],[false,true,0,0]);
 a.g.K=400;A(a.run('slip(active.blocks[0],{kg:K,type:"normal",reps:null})')>0,'a typo is still caught');a.g.K=40;A.equal(a.run('slip(active.blocks[0],{kg:K,type:"normal",reps:null})'),null);
 const range=J(a.run('rangeFor(X)'));set(0,30,8,6);const up=adv();A(up.fresh&&up.kg>=35,'more than one step up: '+up.kg);
 a.run('setSet(0,1,{kg:40})');A.equal(a.run('offRange(active.blocks[0])'),null,'no popup');const n=a.run('repsWith(active.blocks[0],40)');A(n>=up.lo&&n<=up.hi,'reps within the range: '+n);
 A(up.kg<=40,'but not out of reach: '+up.kg);set(1,40,8,7);A.equal(J(a.run('active.blocks[0].sets[0].sug.fresh')),true);A.equal(a.run('offRange(active.blocks[0])'),null,'nor after doing it');A(adv().kg>=40,'the next one starts from where you went');
 a.run('finishWorkout(false)');const after=J(a.run('rangeFor(X)'));A.deepEqual([after.lo,after.hi],[range.lo,range.hi],'going heavier is not a new rep range');
 // a couple of workouts later it's known, and an odd weight is worth asking about again
 const s1=ripe();for(const d of[9,6]){begin(d);for(const i of[0,1,2]){const q=adv();set(i,q.kg,q.reps,8)}a.run('finishWorkout(false)')}
 begin(3);const m=ripe();A(m.known&&!m.fresh&&m.score>s1.score&&m.sd<s1.sd,JSON.stringify([s1,m]));const q=adv();set(0,q.kg,q.reps,8);a.g.K=q.kg*1.25;a.run('setSet(0,1,{kg:K})');A(a.run('offRange(active.blocks[0])')>0,'the popup is back');
 const chest=J(a.run("muscleMaturity('Chest')")),none=J(app({}).run("muscleMaturity('Chest')"));A(chest.known&&chest.score>.5,JSON.stringify(chest));A.deepEqual([none.known,none.score,none.trained],[false,0,null]);
 // sets logged before this was noted go by how many workouts came before
 A.deepEqual(J(a.run("[[{sug:{kg:30}},0],[{sug:{kg:30}},2],[{sug:{kg:30,fresh:false}},0],[{},0]].map(([s,n])=>wasFresh(s,n))")),[true,false,false,false]);}
if(process.argv[2])console.log(show,lags.join(),'|',asked.join(),'|',easy.join());
console.log(`effort ok. Failure noticed after ${lags[5]} sets (most ${lags.at(-1)}), or ${asked[3]} when only answering how many were left`);
module.exports={lifter,KIT};
