// Ranks: where a set lands, light weights and bodyweight moves are fair, and the overall rank only ever goes up with training.
const A=require('assert'),fs=require('fs'),R=require('../core/ranks.js');
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick'),W=require('../core/weight.js'),N=require('../core/nutrition.js'),vm=require('vm'),D=864e5,now=Date.now();
const {app}=eval('(()=>{const R=__dirname+"/../core/";'+src.slice(i,j)+';return{app}})()');
// a place and the lift it needs undo each other, and more is never worse
{const l=R.LEVELS.weight?R.levelsFor({kind:'w',main:[],start:{}},'m'):null;const levels=Array.isArray(l)?l:[1,1.4,1.9,2.5,3.1];let last=-1;for(let x=.3;x<6;x+=.1){const p=R.rankAt(x,levels);A(p>=last&&p<6);last=p;}for(let p=1;p<5;p+=.3)A(Math.abs(R.rankAt(R.rankNeeds(p,levels),levels)-p)<1e-6);}
A.equal(R.rankName(2.4),'Silver 2');A.equal(R.rankName(5.999),'Diamond 3');A.equal(R.rankName(0),'Iron 1');
const wk=(ago,lifts)=>({id:'w'+ago+Math.random(),start:now-ago*D,end:now-ago*D+36e5,from:'forkcast',title:'t',blocks:lifts.map(([ex,kg,reps,o={}],n)=>({id:'b'+n,ex,ss:'',sets:[{type:'normal',kg,reps,secs:null,km:null,rpe:null,done:1,...o}]}))});
const B='Bench Press (Barbell)',Q='Squat (Barbell)',P='Pull Up',O='Overhead Press (Barbell)',ROW='Bent Over Row (Barbell)',DL='Romanian Deadlift (Barbell)',C='Bicep Curl (Dumbbell)',K='Standing Calf Raise (Machine)',T='Triceps Rope Pushdown',SH='Shrug (Barbell)';
const all=k=>[[B,80*k,8],[Q,110*k,6],[P,null,Math.round(9*k)],[O,45*k,8],[ROW,65*k,8],[DL,90*k,8],[C,14*k,10],[K,80*k,12],[T,30*k,12],[SH,80*k,10]];
const load=list=>{const a=app();a.g.X=[B,Q,P,O,ROW,DL,C,K,T,SH];a.g.L=list;a.run("saveProfile({sex:'m',weight:80,height:180,age:28});for(const n of X)addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));gear.since=0;training={...training,list:L}");return a;},top=l=>load(l).run('overallRank()');
// too little to go on: nothing at all, or only a few muscles
A.equal(top([]),null);A.equal(top([wk(1,[[C,14,10]])]),null);
const strong=top([wk(3,all(1.3))]),weak=top([wk(3,all(.7))]);A(Number.isInteger(strong)&&strong>=0&&strong<=5);A(strong>weak,`${strong} ${weak}`);
// it holds through lighter weeks and a long break, though the muscles' own ranks move on
for(const l of [[wk(200,all(1.3)),wk(3,all(.7))],[wk(200,all(1.3))],[wk(3,all(.7)),wk(200,all(1.3))]])A.equal(top(l),strong);
{const a=load([wk(200,all(1.3)),wk(3,all(.7))]);A(a.run('averageRank(ranksNow().saved)')<strong);}
// muscles add up across workouts, but not across more than 3 months
const half=n=>all(1.3).filter((x,i)=>i%2===n),few=[wk(10,[[B,100,8],[O,60,8]]),wk(8,[[Q,140,6]])];A.notEqual(top([wk(10,half(0)),wk(8,half(1))]),null);
A.equal(load([wk(200,[[B,100,8]]),wk(3,[[C,14,10]])]).run('overallRank()'),null);
// fixing a mistyped set puts it right, and warm-ups never count
// a mistyped set is ignored until a second workout backs it up or you say it's right. Fixing one puts it right too
{const k=all(.7),big=k.map(([e,w,r])=>[e,w&&w*4,w?r:r*4]),a=load([wk(5,k),wk(3,big)]);A.equal(a.run('overallRank()'),weak);
 A(top([wk(5,k),wk(3,big),wk(1,big)])>weak);const sure=[wk(5,k),wk(3,big.map(([e,w,r])=>[e,w,r,{sure:true}]))],b=load(sure);A(b.run('overallRank()')>weak);b.run('training={...training,list:training.list.slice(0,1)}');A.equal(b.run('overallRank()'),weak);}
A.equal(top([wk(3,all(1.3).map(([e,k,r])=>[e,k,r,{type:'warmup'}]))]),null);
// quick enough with years of training
{const l=[];for(let n=0;n<800;n++)l.push(wk(2+n*2,all(.7+.5*(800-n)/800)));const a=load(l),t=Date.now();A.notEqual(a.run('overallRank()'),null);const ms=Date.now()-t;A(ms<3000,ms+' ms');const u=Date.now();for(let n=0;n<1000;n++)a.run('overallRank()');A(Date.now()-u<1000);console.log('ranks ok',ms+' ms for 800 workouts, overall '+weak+' to '+strong);}
// machines: the same strength ranks about the same on a light one, a heavy one and a normal one, once other lifts have shown the difference
{const M='Chest Press (Machine)',LE='Leg Extension (Machine)',day=k=>f=>[[B,80*k,8],[Q,110*k,6],[O,48*k,8],[ROW,75*k,8],[DL,95*k,8],[P,null,Math.round(10*k)],[M,75*k*f,10,{rpe:8}],[LE,72*k*f,10,{rpe:8}]].map(([e,w,r,o])=>[e,w&&Math.round(w*2)/2,r,o||{rpe:8}]);
 const go=(f,n=12,free=true)=>{const l=[];for(let i=n;i>0;i--)l.push(wk(i*4,day(1+.004*(n-i))(f).filter(([e])=>free||e===M)));const a=load([]);a.g.L=l;a.run(`for(const n of ['${M}','${LE}'])addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));training={...training,list:L}`);return a;};
 const place=(a,m)=>a.run(`(l=>l&&putRight(l,feelAt()['${m}']))(bestLifts(tracked().map(w=>liftsIn(w,{},'m')))['${m}'])`);
 for(const m of [M,LE]){const [li,no,he]=[1.35,1,.75].map(f=>place(go(f),m)),raw=[1.35,1,.75].map(f=>place(go(f),m)).map(l=>R.rankAt(l.x*Math.exp(l.feel),l.levels));
  A(li.feel>no.feel&&no.feel>he.feel,m+' feel');A(raw[0]-raw[2]>1,'the test is about something');A(li.p-he.p<(raw[0]-raw[2])*.45,`${m} ${li.p} ${he.p} was ${raw}`);
  // what gets the next step is in this machine's own numbers
  A.equal(R.rankName(R.rankAt(li.s.kg*(1+(li.s.reps+li.left)/30)/li.own,li.levels)),R.rankName(li.p));}
 // with nothing to compare it to, a machine is taken as it is and says so
 {const a=go(1.35,12,false),r=a.run('ranksNow().saved.Chest');A.equal(a.run('machineLearned().length'),0);A.equal(r.rough,true);A.equal(r.lift.feel,undefined);}
 A.equal(go(1.35,2).run('machineLearned().length'),0,'too soon');
 // it settles: hardly any changes over a year, and the overall rank never drops as it learns
 {const l=go(1.35,80);A(l.run('machineLearned().length')<=8,l.run('machineLearned().length'));let top=-1;for(const n of [4,8,12,20,40,80]){const o=go(1.35,80);o.run(`training={...training,list:training.list.slice(0,${n})}`);const r=o.run('overallRank()');A((r??-1)>=top,`${n}: ${r} after ${top}`);top=r??-1;}}
 // free weights are never touched
 A(go(1.35).run(`machineLearned().every(c=>!isFree(gearOf(c.ex)))`));console.log('machines ok');}

// one odd set of a small lift can't make a muscle Diamond, and older dumbbell sets that may be both hands added up count as that until you say
{const L='Lateral Raise (Dumbbell)',late=Date.UTC(2026,11,29,21),add=(l,n=[L])=>{const a=load([]);a.g.L=l;a.g.N=n;a.run('for(const n of N)addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));training={...training,list:L}');return a;},sh=a=>a.run('ranksNow().saved.Shoulders');
 const here=l=>l.map(w=>({...w,start:late+36e5,end:late+72e5})),odd=add(here([wk(1,[[L,30,3],[O,45,8],[B,80,8]])])),r=sh(odd);
 A.equal(r.lift.g.name,O,'the press sets it');A.equal(r.odd.g.name,L);A.equal(r.odd.w.slice(0,2),'w1');A(r.odd.p>5,'or the test is about nothing');
 {const x=sh(add(here([wk(1,[[L,30,3]])])));A(x.p<4&&x.odd===x.lift,'alone, it stops short of Platinum');}
 {const x=sh(add(here([wk(1,[[L,21,8],[O,90,5]])])));A(x.p>=4&&!x.odd,'a strong press backs it up');}
 // imported: 30 kg may be 15 in each hand
 const imp=l=>l.map(w=>({...w,from:'hevy',learn:true})),q=sh(add(imp([wk(3,[[L,24,10]])])));A.equal(q.lift.s.kg,12);A.equal(q.lift.ask.kg,24);A.equal(q.rough,true);
 for(const [how,kg] of [['each',24],['weight',12]]){const a=add(imp([wk(3,[[L,24,10]])]));a.run(`sayLogged('${L}','${how}')`);const x=sh(a);A.equal(x.lift.s.kg,kg);A.equal(x.lift.ask,undefined);A(!x.rough);}
 console.log('odd sets ok');}
