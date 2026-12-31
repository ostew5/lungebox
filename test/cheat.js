// Cheat days: what was eaten is unknown, it touches nothing else, and what it did is worked out from the weigh-ins after it.
const fs=require('fs'),vm=require('vm'),A=require('assert'),R=__dirname+'/../core/';
const FILES=['connector','nutrition','providers','stats','weight','carry','body','exercises','strength','reps','gear','clips','clip-match','moves','checks','newmove','workout','training','import','coach','xlsx','diary','stages','stages-net','record','sleep','sport','gym','logged','place','next','glance','tips','data','backup'];
const DAY=86400000,T0=new Date(2026,11,20,12).getTime(),key=n=>{const d=new Date(T0+n*DAY);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const clock={now:T0};class D extends Date{constructor(...a){a.length?super(...a):super(clock.now)}static now(){return clock.now}}
const later=(ms=60000)=>{clock.now+=ms};
function app(files={},photos=[]){
  const F={...files},P=new Set(photos),g={console,URL,TextEncoder,TextDecoder,btoa,atob,Intl,Date:D,Math,JSON,setTimeout,Promise};g.window=g;
  g.Native={read:n=>F[n]??null,write:(n,j)=>(F[n]=j,true),list:()=>JSON.stringify(Object.keys(F)),hasKey:()=>false,setKey:()=>true,api(){},takeQueue:()=>'[]',hasPhoto:p=>P.has(p),deletePhoto:p=>P.delete(p),tab:()=>'train',tabBar(){},lit(){},go(){},ask(){},dictate(){},backup:(n,j,p)=>{g.out={n,j,p:JSON.parse(p)}},exportFile(){},restore(){},locate(){},compose(){},country:()=>'AU',crash:()=>null,wipe(){},workout(){},assist(){},matches(){},used(){}};
  vm.createContext(g);for(const f of FILES)vm.runInContext(fs.readFileSync(R+f+'.js','utf8').replace(/^if \(typeof module !== 'undefined'\) module.exports = [^\n]*(\n(?:else ))?/gm,''),g);
  const run=c=>vm.runInContext(c,g),J=c=>JSON.parse(run(`JSON.stringify(${c})`));run('span=(from,n)=>[...Array(n)].map((_,i)=>shift(from,i-n+1))');return {F,g,run,J};
}
const W=require('../core/weight.js'),C=require('../core/carry.js');
const food=kcal=>[{name:'Food',basis:'1',quantity:1,per_basis:{energy_kcal:kcal,protein_g:150,carbs_g:300,fat_g:80},source:'manual',confidence:'high'}];
const day=(k,kcal)=>JSON.stringify({date:k,meals:[['a','08:00',.3],['b','13:00',.3],['c','19:00',.4]].map(([id,time,s])=>({id:k+id,time,note:'',photos:[],status:'done',name:'Meal',items:food(kcal*s)}))});
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,gauss=()=>Math.sqrt(-2*Math.log(rnd()))*Math.cos(2*Math.PI*rnd());

/* ---------- the working out, on made-up people whose truth is known ---------- */
function person({cheats,kcal,water,after=21,every=1}){const entries={},eaten={};let kg=80,wet=0;const first=cheats[0]-28,end=cheats[cheats.length-1]+after;
  for(let d=first;d<=end;d++){if((d-first)%every===0)entries[key(d)]=kg+wet+.5*gauss();const off=300*gauss();wet*=.6;if(cheats.includes(d)){kg+=kcal/7700;wet+=water}else{eaten[key(d)]=2600+off;kg+=off/7700}kg+=.02}
  return W.cheatEffects(entries,cheats.map(key),eaten)}
const many=(n,o)=>[...Array(n)].map(()=>person(o)),mean=l=>l.reduce((a,b)=>a+b,0)/l.length;
{const big=many(150,{cheats:[-30],kcal:3000,water:1.6}).map(r=>r.days[0]),small=many(150,{cheats:[-30],kcal:300,water:.2}).map(r=>r.days[0]);
 A(big.every(x=>x.ready));A(mean(big.map(x=>x.water))-mean(small.map(x=>x.water))>.8,'a big jump is told from a small one');A(mean(big.map(x=>x.kcal))-mean(small.map(x=>x.kcal))>1000);
 for(const [l,t] of[[big,3000],[small,300]])A(mean(l.map(x=>+(Math.abs(x.kcal-t)<1.28*x.sd)))>.8,'the range holds the truth at least 4 times in 5');
 const early=many(20,{cheats:[-30],kcal:3000,water:1.6,after:2}).map(r=>r.days[0]);A(early.every(x=>!x.ready&&x.needAfter===2&&x.needDays===4&&x.sd>big[0].sd),'vague at first, then firmer');
 const often=many(60,{cheats:[-60,-50,-40,-30],kcal:3000,water:1.6});A(often.every(r=>r.usual&&r.usual.n===4));A(often[0].usual.sd<W.CHEAT.kcalShared*.85,'your own average gets surer');A(mean(often.map(r=>r.usual.kcal))>2000);}
{const none=W.cheatEffects({},[key(-3)]);A.equal(none.days[0].ready,false);A.equal(none.days[0].needBefore,4);A(Number.isFinite(none.days[0].kcal));A.deepEqual(W.cheatEffects({},[]),{days:[],usual:null});
 const e={[key(-1)]:80,[key(0)]:81,[key(1)]:80.6},x=[{k:key(-1),water:1,kcal:770}],o=W.withoutCheats(e,x);A.equal(o[key(-1)],80,'that morning was before it');A.equal(o[key(0)],80);A.equal(+o[key(1)].toFixed(3),80);A.equal(+W.withoutCheats(e,x,true)[key(0)].toFixed(3),79.9);}

/* ---------- in the app ---------- */
const files=(more={})=>{const F={settings:JSON.stringify({notice:1,setupDone:true,aim:'gain',goals:{energy_kcal:2600,protein_g:150},weight:true}),profile:JSON.stringify({sex:'m',age:24,height:180,weight:80,day:'mix',sessions:3})};for(let i=1;i<=30;i++)F[key(-i)]=day(key(-i),2600);return {...F,...more}};
{const a=app(files()),y=key(-1);
 // a big day logged, and then marked: nothing is taken off today, and it's in no average
 a.run(`editDay('${y}',d=>{for(const m of d.meals)for(const i of m.items)i.quantity=2.2})`);A(a.J('carryFor(today())').kcal<0||a.J("carryOver([{k:'x',ago:1,kcal:5720,goal:2600,whole:true}],2600).kcal")<0);
 a.run('settings.aim="lose"');A(a.J('carryFor(today())').kcal<0);a.run(`setCheat('${y}',true)`);A.equal(a.J('carryFor(today())').kcal,0,'nothing is taken off after a cheat day');
 A.equal(a.J(`fullDay(loadDay('${y}'),2600)`),false);A.equal(a.J('goingFacts()').fullDays,6);A.equal(a.J('goingFacts()').logged,7);
 a.run(`editDay('${y}',d=>{d.complete=true})`);A.equal(a.J(`looksWhole(loadDay('${y}'))`),false,'even one marked as everything');
 // taking the mark off brings it all back
 A.equal(a.J(`loadDay('${y}').meals.length`),3);a.run(`setCheat('${y}',false)`);A.equal(a.J(`'cheat' in loadDay('${y}')`),false);A(a.J('carryFor(today())').kcal<0);
 // part-logged, it isn't a small day either: nobody is told they ate too little
 a.run(`editDay('${y}',d=>{d.meals=d.meals.slice(0,1);d.complete=true});for(const n of [2,3,4,5])editDay(shift(today(),-n),d=>{d.meals=d.meals.slice(0,1);d.complete=true})`);A(a.J('lowKind()'));for(const n of[1,2,3,4,5])a.run(`setCheat('${key(-n)}',true)`);A.equal(a.J('lowKind()'),null);}
{// today, with nothing logged, and the widget
 const a=app(files());a.run('setCheat(today(),true)');A.equal(a.J('isCheat(today())'),true);A.equal(JSON.parse(a.F[key(0)]).cheat,true);A.equal(a.J('glance()').cheat,true);A.equal(a.J('cheatFacts().days.length'),1);
 // the questions and the export say what it is
 a.run(`setCheat('${key(-4)}',true)`);const s=a.run("snapshot('am I eating enough?')");A.match(s,new RegExp(`Cheat days.*unknown.*${key(-4)}, ${key(0)}`));A(!new RegExp(`Nothing logged at all[^\\n]*${key(0)}`).test(s));
 const d=a.J("tables().find(s=>s.name==='Days')"),c=d.cols.findIndex(x=>x.h==='cheat_day');A.deepEqual(d.rows.filter(r=>r[c]==='yes').map(r=>r[0]),[key(-4),key(0)]);
 A.equal(app({...files(),[key(-2)]:JSON.stringify({date:key(-2),meals:[],cheat:'maybe'})}).J(`isCheat('${key(-2)}')`),false,'only a real mark counts');}
{// a workout the day after isn't compared with food nobody knows
 const at=new Date(key(-3)+'T17:00').getTime(),w={id:'w',start:at,end:at+36e5,title:'Push',type:'strength',from:'forkcast',blocks:[{id:'b',ex:'Bench Press (Barbell)',sets:[{type:'normal',kg:80,reps:8}]}]},a=app(files({workouts:JSON.stringify({list:[w]})}));
 A(a.J('trainingLog()')[0].fuel);a.run(`setCheat('${key(-4)}',true)`);A.equal(a.J('trainingLog()')[0].fuel,null);}
{// the trend: the water isn't mistaken for gaining, and the goal for usual days isn't blamed for the cheat days
 const kg={};for(let i=27;i>=0;i--){const d=27-i;kg[key(-i)]={kg:Math.round((80+d*.03+(d>8?.35:0)+(d>15?.35:0)+(d>22?.35:0)+[9,16,23].reduce((s,c)=>s+(d>=c?1.6*.6**(d-c):0),0))*10)/10}}
 const a=app(files({body:JSON.stringify({days:kg,skip:{}})}));A.equal(a.J('weightStatus()').advice.kind,'lower');const raw=a.J('weightStatus()').trend.perWeek;
 for(const c of[-19,-12,-5])a.run(`setCheat('${key(c)}',true)`);const st=a.J('weightStatus()');A.equal(st.advice.kind,'cheat');A(st.trend.perWeek<raw);A(st.trend.perWeek>.3,'weight that stayed is still told');
 A(a.J('weights()')[key(-4)]===kg[key(-4)].kg,'the weigh-ins themselves are never changed');const f=a.J('cheatFacts()');A.deepEqual(f.days.map(x=>x.ready),[true,true,false],'five days on is too early');A.equal(f.usual,null,'an average needs three');}
{// moving between apps: the newest answer wins, both ways
 const a=app(files()),b=app(files());a.run(`setCheat('${key(-2)}',true)`);later();a.run('exportAll()');const f=a.g.out.j;b.g.f=f;b.run('restore(f)');A.equal(b.J(`isCheat('${key(-2)}')`),true);
 later();b.run(`setCheat('${key(-2)}',false)`);b.run('restore(f)');A.equal(b.J(`isCheat('${key(-2)}')`),false,'an older file never brings it back');
 b.run('exportAll()');a.g.f=b.g.out.j;a.run('restore(f)');A.equal(a.J(`isCheat('${key(-2)}')`),false);}
{// suggested once there's something to learn from, and never again after one
 const kg=Object.fromEntries([1,3,5,7,9].map(i=>[key(-i),{kg:80}])),a=app(files({body:JSON.stringify({days:kg,skip:{}})})),open=()=>a.J("tipOpen(tipById('cheat'))");A.equal(open(),true);A.match(a.J("tipById('cheat').say()")[0],/^14 of your last 14 days/);a.run(`setCheat('${key(-2)}',true)`);A.equal(open(),false);}
console.log('cheat ok');
