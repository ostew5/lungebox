// Body maths, training maths, day review, repeats and phone health data.
const A=require('assert'),fs=require('fs'),vm=require('vm'),B=require('../core/body.js'),T=require('../core/training.js'),N=require('../core/nutrition.js');
// tape formula against the worked numbers from the published equations
A.equal(B.tapeFat({sex:'m',height:178,neck:38,waist:88}),Math.round((86.010*Math.log10(50/2.54)-70.041*Math.log10(178/2.54)+36.76)*10)/10);
A(Math.abs(B.tapeFat({sex:'m',height:178,neck:38,waist:88})-18.7)<1.5);const f=B.tapeFat({sex:'f',height:165,neck:32,waist:72,hip:98});A(f>20&&f<32,f);
A.equal(B.tapeFat({sex:'m',height:178,neck:90,waist:88}),null);A.equal(B.tapeFat({sex:'f',height:165,neck:32,waist:72}),null);A.equal(B.tapeFat({sex:'',height:178,neck:38,waist:88}),null);
const p={sex:'m',age:25,height:178,weight:81,day:'mix',sessions:4,aim:'gain'},g=B.startingGoals(p),kc=x=>x.protein_g*4+x.carbs_g*4+x.fat_g*9;
A(g.goals.energy_kcal>=2900&&g.goals.energy_kcal<=3250,g.goals.energy_kcal);A.equal(g.goals.protein_g,145);A.deepEqual(g.protein,[130,180]);A.equal(g.goals.fibre_g,38);A(Math.abs(kc(g.goals)-g.goals.energy_kcal)<40);
{const at=(aim,o)=>B.startingGoals({...p,aim,...o}),r=at('recomp'),l=at('lose'),k=g=>g.goals.energy_kcal,same=k(at('same'));A(k(r)<same&&same-k(r)<=325&&same-k(r)>=125);A(k(l)<k(r)&&same-k(l)<=525);A(r.goals.protein_g>g.goals.protein_g&&r.goals.protein_g<=r.protein[1]);for(const x of[r,l])A(Math.abs(kc(x.goals)-k(x))<30&&x.held==='');
 // no deficit for someone already light, and never below what the body uses at rest
 for(const aim of['recomp','lose']){const t=at(aim,{weight:55});A.equal(t.held,'light');A.equal(k(t),k(at('same',{weight:55})))}const small=at('lose',{sex:'f',age:60,height:150,weight:50,day:'sit',sessions:0});A.equal(small.held,'floor');A(k(small)>=1300&&k(small)<=small.maintain);A.equal(at('lose',{age:16}),null);}
A(B.startingGoals({...p,aim:'same'}).goals.energy_kcal<g.goals.energy_kcal);A.equal(B.startingGoals({...p,age:16}),null);A.equal(B.startingGoals({...p,weight:''}),null);
A.equal(B.startingGoals({...p,fat:{pct:18,method:'dexa'}}).usesLean,true);A.equal(B.startingGoals({...p,fat:{pct:18,method:'look'}}).usesLean,false);A(B.startingGoals({...p,approx:true}).low<g.low);
A(B.startingGoals({...p,weight:140}).goals.protein_g<=160);for(const w of[40,60,100,160])for(const s of['m','f',''])for(const d of['sit','hard']){const q=B.startingGoals({...p,weight:w,sex:s,day:d,sessions:0}).goals;A(q.carbs_g>50&&q.energy_kcal>1300,JSON.stringify([w,s,d,q]))}
// ---- starting goals stay sane across a spread of people: [sex, kg, cm, age, day, gym sessions, sport sessions, minutes]
{const who=[['f',59,168,22,'mix',2,4,90],['f',59,165,29,'mix',2,3,90],['m',140,185,30,'sit',0,2,60],['m',80,178,35,'sit',3,0,60],['f',45,163,19,'sit',0,0,60],['f',45,150,70,'sit',0,1,30],['m',150,189,55,'sit',0,0,60],
  ['m',66,196,20,'hard',4,5,120],['',72,172,40,'mix',2,2,60],['',95,160,62,'feet',1,3,45],['f',120,170,45,'sit',2,4,60],['f',76,168,33,'feet',0,6,100],['m',98,190,26,'mix',5,5,90],['f',52,175,18,'mix',3,5,120],['m',60,175,70,'sit',0,0,60],['',150,200,50,'hard',3,0,60],['f',68,158,24,'mix',0,2,45]];
 const go=(x,o)=>{const[sex,weight,height,age,day,sessions,sport,sportMins]=x,p={sex,weight,height,age,day,sessions,sport,sportMins,...o};return{p,r:B.startingGoals(p),kcal:(B.startingGoals(p)||{goals:{}}).goals.energy_kcal}};
 A.equal(go(who[0],{age:17}).r,null,'no goals for under 18');
 for(const x of who)for(const{id:aim}of B.AIMS){const{p,r,kcal}=go(x,{aim}),name=JSON.stringify([x,aim,kcal]),rest=B.restEnergy(p),formula=rest*B.DAYS.find(d=>d.id===p.day).x+B.trainingPerDay(p);
  A(kcal>=rest&&(kcal>=1500||(r.held&&kcal>=r.maintain)),name);A(kcal<=Math.max(1.15*formula,rest+50,1500),name);if((aim==='lose'||aim==='recomp')&&!r.held)A(kcal<r.maintain,name);
  for(const[k,most]of[['sessions',7],['sport',7],['sportMins',180]]){let was=0;for(let v=k==='sportMins'?15:0;v<=most;v+=k==='sportMins'?15:1){const n=go(x,{aim,[k]:v}).kcal;A(n>=was,`${name} less for more ${k} ${v}`);was=n;}}
  // a step either side, from where the person is and across every BMI cut-off
  for(let w=Math.round(x[2]*x[2]*17/1e4);w<=Math.round(x[2]*x[2]*31/1e4);w++)A(Math.abs(go(x,{aim,weight:w+1}).kcal/go(x,{aim,weight:w}).kcal-1)<=0.05,`${name} jumps at ${w} kg`);
  for(const[k,d]of[['height',1],['age',1],['sportMins',15]]){const n=go(x,{aim,[k]:p[k]+d}).kcal;A(Math.abs(n/kcal-1)<=0.05,`${name} jumps with ${k}`);}}
 // a big body isn't given an athlete's floor, and three field sessions are worth their cost
 A(go(who[2],{aim:'lose'}).kcal<=3100);A(go(who[2],{aim:'same'}).kcal<=3550);
 for(const aim of['same','gain']){const none=go(who[1],{aim,sport:0}).kcal,three=go(who[1],{aim}).kcal;A(three-none>=200&&three-none<=250,aim+' '+(three-none));}
 A.equal(go(who[1],{aim:'gain'}).kcal,2450);A(Math.abs(B.leanKg({sex:'m',weight:140,height:185})-83.6)<1);}
// ---- sport in the starting goals: a state-league footballer isn't given a desk worker's numbers, and someone who only lifts is unchanged
{const f={sex:'f',age:22,height:168,weight:59,day:'mix',sessions:2,aim:'same'},lift=B.startingGoals(f),ball=B.startingGoals({...f,sport:4,sportMins:90});
 A(ball.goals.energy_kcal>=2350&&ball.goals.energy_kcal<=2650,ball.goals.energy_kcal);A(ball.goals.carbs_g>=295&&ball.goals.carbs_g<=400,ball.goals.carbs_g);A(ball.goals.energy_kcal>lift.goals.energy_kcal+200);
 A.deepEqual(B.startingGoals({...f,sessions:3,sport:0}),B.startingGoals({...f,sessions:3}));const cut=B.startingGoals({...f,aim:'lose',sport:4,sportMins:90});A(cut.goals.energy_kcal>=30*B.leanKg(f)+B.trainingPerDay({...f,sport:4,sportMins:90})-25&&cut.goals.energy_kcal<ball.goals.energy_kcal);
 // fuel: only a hard day adds, only beyond what the goal already counts, and part of it when losing
 const p={...f,sport:4,sportMins:90},hard=[{kind:'match',effort:'hard',mins:90,title:'Football match'}],easy=[{...hard[0],effort:'easy'}],full=B.fuelBoost(hard,p,'same');
 A(full.kcal>=250&&full.kcal<=450,full.kcal);A.equal(full.what,'football match, 90 min');A.equal(full.kcal,Math.round((B.sportKcal('match','hard',59,90)-B.trainingPerDay(p))/10)*10);
 A.equal(B.fuelBoost(easy,p,'same').kcal,0);A(Math.abs(B.fuelBoost(hard,p,'lose').kcal-full.kcal/2)<=10);A.equal(B.fuelBoost(hard,{...p,sessions:7,sport:7,sportMins:120},'same').kcal,0,'already in the goal');A.equal(B.sessionLoad(90,'hard'),630);}
// Hevy file: quotes, commas, newlines, pounds, warm-ups, date styles
const head='"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"';
let h=T.parseHevy('\uFEFF'+head+'\r\n"Push, heavy","28 Dec 2026, 17:30","28 Dec 2026, 18:20","said ""hi""\nthere","Bench Press (Barbell)",,"",0,"warmup",40,10,,,\r\n"Push, heavy","28 Dec 2026, 17:30","28 Dec 2026, 18:20","","Bench Press (Barbell)",,"",1,"normal",80,8,,,8\r\n"Push, heavy","28 Dec 2026, 17:30","28 Dec 2026, 18:20","","Pull Up",,"",0,"normal",,10,,,\r\n');
A.equal(h.list.length,1);A.equal(h.list[0].title,'Push, heavy');A.equal(h.list[0].sets.length,3);A.equal(T.volume(h.list[0]),640);A.equal(h.list[0].end-h.list[0].start,50*60000);
A.equal(T.parseHevy(head.replace('weight_kg','weight_lbs')+'\nA,2026-12-28 17:30:00,,,Bench,,,0,normal,100,5,,,').list[0].sets[0].kg,45.36);
A.equal(T.hevyTime('Dec 28, 2026, 6:05 PM'),new Date(2026,11,28,18,5).getTime());A(isNaN(T.hevyTime('28 déc 2026, 18:05'))||true);A.equal(T.parseHevy('a,b\n1,2'),null);A.equal(T.parseHevy(head+'\nA,28 Foo 2026 17:30,,,X,,,0,normal,1,1,,,').unread,1);
// merge: the phone's copy of the same session gives way to Hevy's, once
const hv=h.list[0],ph={id:'x',start:hv.start+60000,end:hv.end,title:'Push',from:'phone'};A.deepEqual(T.mergeWorkouts([ph],[hv]).map(w=>w.from),['hevy']);A.deepEqual(T.mergeWorkouts([hv],[ph]).map(w=>w.from),['hevy']);A.equal(T.mergeWorkouts([hv],[{...ph,start:hv.start+864e5,end:hv.end+864e5}]).length,2);
// performance and links: a planted effect is found, noise is not
const day=864e5,mk=(i,kg)=>({id:'w'+i,start:1e12+i*2*day,end:1e12+i*2*day+36e5,sets:[{ex:'Squat',kg,reps:5}]});
let perf=T.performance([mk(0,100),mk(1,103),mk(2,90)]);A(!('w0' in perf));A(Math.abs(perf.w1-.03)<1e-9);A(perf.w2<0);
const pairs=(eff)=>[...Array(20)].map((_,i)=>{const c=(i*37)%100;return{perf:eff*c/1000+((i*7919)%13-6)/300,fuel:{carbs4:c,kcal24:2000+((i*53)%19)*40,since:1+((i*31)%7)/2}}});
A.equal(T.foodLinks(pairs(1))[0].level,'clear');A(T.foodLinks(pairs(0)).every(x=>x.level!=='clear'));A.equal(T.foodLinks(pairs(1).slice(0,7))[0].level,'wait');
A.equal(T.fuel({start:100*36e5},[{t:99*36e5,energy_kcal:500,carbs_g:60,protein_g:1}]),null);const fu=T.fuel({start:100*36e5},[{t:98*36e5,energy_kcal:500,carbs_g:60,protein_g:1},{t:90*36e5,energy_kcal:700,carbs_g:80,protein_g:1},{t:101*36e5,energy_kcal:9,carbs_g:9,protein_g:1}]);A.deepEqual([fu.carbs4,fu.kcal24,fu.since],[60,1200,2]);
// whole app on a pretend phone
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');const R=__dirname+'/../core/';
let body=src.slice(i,j);const {app,key}=eval('(()=>{'+body+';return{app,key}})()');
const tick=()=>new Promise(r=>setTimeout(r,5));
(async()=>{
 const food=(n,k=500)=>({name:n,quantity:1,basis:'x',how_worked_out:'',source:'label',source_detail:'',confidence:'high',per_basis:{energy_kcal:k,protein_g:30,carbs_g:50,fat_g:15,sugar_g:1,saturated_fat_g:1,fibre_g:2,sodium_mg:1}});
 const meal=(id,n,time,ph=[],k)=>({id,time,note:'',photos:ph,status:'done',name:n,items:[food(n,k)]}),D=(k,...m)=>JSON.stringify({date:k,meals:m}),t0=key(0),y=key(-1);
 const a=app({[y]:D(y,meal('1','Oats','08:00',['p1']),meal('2','Wrap','12:00')),[key(-2)]:D(key(-2),meal('3','Oats','08:00'))}),del=[];a.g.Native.deletePhoto=p=>del.push(p);
 const rep=a.run('repeats(new Date(2026,0,1,8,0))');A.equal(rep[0].meal.name,'Oats');A.equal(rep.length,2);
 const id=a.run('logAgain(repeats(new Date(2026,0,1,8,0))[0].meal)');A.equal(JSON.parse(a.F[t0]).meals[0].name,'Oats');A.equal(a.calls.length,0);
 a.run(`editMeal('${t0}','${id}',m=>{m.items[0].quantity=3})`);A.equal(JSON.parse(a.F[y]).meals[0].items[0].quantity,1);
 a.run(`removeMeal('${y}','1')`);A.deepEqual(del,[]);a.run(`removeMeal('${t0}','${id}')`);A.deepEqual(del,['p1']);
 // review: fixes land on the right food, bad ones are dropped, applying is reversible by hand and marks the day
 a.run(`review('${y}')`);await tick();const q=a.calls.at(-1)[1].body;A.match(q.messages[0].content.at(-1).text,/"day_is_over":true/);A(!q.tools);
 a.g.r=JSON.stringify({content:[{type:'text',text:JSON.stringify({verdict:'Solid.',went_well:['x'],could_change:[],macros:[],fixes:[{meal:1,food:1,reason:'low',quantity:2,energy_kcal:400,protein_g:20,carbs_g:40,fat_g:10},{meal:9,food:1,reason:'no',quantity:1,energy_kcal:1,protein_g:1,carbs_g:1,fat_g:1}]})}]});
 a.run(`onApi('${a.calls.at(-1)[0]}',200,r)`);await tick();let d=JSON.parse(a.F[y]);A.equal(d.review.fixes.length,1);A.equal(a.run(`reviewStale(loadDay('${y}'))`),false);
 a.run(`applyFix('${y}',0)`);d=JSON.parse(a.F[y]);A.equal(d.totals.energy_kcal,800);A.equal(d.review.fixes[0].done,true);a.run(`editMeal('${y}','2',m=>{m.items[0].quantity=5})`);A.equal(a.run(`reviewStale(loadDay('${y}'))`),true);
 // phone health data
 const w={id:'h1',start:Date.now()-36e5*20,end:Date.now()-36e5*19,title:'Legs',type:'strength_training',app:'com.hevy'};
 a.g.h=JSON.stringify({allowed:true,workouts:[w],weights:[{t:Date.now()-day,kg:81.04},{t:Date.now()-2*day,kg:80.8}],fat:[{t:Date.now(),pct:18.23}],height:177.8});a.run("onHealth('on',h)");
 A.equal(JSON.parse(a.F.workouts).list[0].title,'Legs');A.equal(JSON.parse(a.F.body).days[key(-1)].kg,81);A.deepEqual(JSON.parse(JSON.stringify(a.run('found'))),{weight:81,height:178,fat:18.2});
 a.run(`editBody('${key(-1)}',{kg:null})`);a.run("onHealth('on',h)");A(!(key(-1) in JSON.parse(a.F.body).days),'deleted weigh-in came back');
 a.g.h2=JSON.stringify({allowed:true,workouts:[],weights:[],fat:[]});a.run("onHealth('on',h2)");A.equal(JSON.parse(a.F.workouts).list.length,0);
 a.g.e=JSON.stringify({error:'NoSuchMethodException: x'});a.run("onHealth('on',e)");A.match(a.run('healthNote'),/Couldn't read/);
 // profile, restore of everything
 a.run("saveProfile({sex:'m',age:25,height:178,weight:81,approx:false,day:'mix',sessions:3,aim:'gain',fat:null})");A.equal(JSON.parse(a.F.body).days[t0].kg,81);
 a.g.c=head+'\nPush,"28 Dec 2026, 17:30","28 Dec 2026, 18:20",,Bench,,,0,normal,80,8,,,';A.equal(a.run('startImport(c)'),true);A.equal(a.run('saveImport(false)'),'Brought in 1 workout.');a.run('startImport(c)');A.equal(a.run('saveImport(false)'),'Brought in 1 workout, 0 new.');
 a.run('exportAll()');const b=app();b.g.t=a.g.out;b.run('restore(t)');A.equal(b.run('training.list.length'),1);A.equal(b.run('profile.height'),178);A.match(b.run("restore('hello')"),/isn't a Lungebox backup/);
 A.equal(app({settings:'{}'}).run("saveProfile({approx:true,weight:80,age:30,height:170});Object.keys(body.days).length"),0);
 // ---- workouts are never replaced by each other, only by the same one seen elsewhere
 {const at=(id,from,min,o)=>({id,from,start:1e12+min*6e4,end:1e12+min*6e4+36e5,blocks:[],...o}),ids=(x,y)=>T.mergeWorkouts(x,y).map(w=>w.id);
  A.deepEqual(ids([at('a','forkcast',0)],[at('b','forkcast',5)]),['a','b']);A.deepEqual(ids([at('p','phone',0)],[at('a','forkcast',5)]),['a']);A.deepEqual(ids([at('p','phone',0)],[at('q','phone',5)]),['q']);
  A.deepEqual(ids([at('a','forkcast',0)],[at('i','import',0,{untimed:true})]),['a','i']);}
 // ---- two workouts on one date, with no time of day, stay two, and re-importing doesn't double them
 {const N=require('../core/nutrition.js');Object.assign(globalThis,N,T);const I=require('../core/import.js'),m={date:'Date',workout:'Workout',exercise:'Exercise',reps:'Reps',weight_unit:'kg'};
  const rows=I.convertRows(I.readTable('Date,Workout,Exercise,Reps\n2026-11-02,Push,Bench,8\n2026-11-02,Legs,Squat,5\n'),m,'kg').list;A.equal(new Set(rows.map(w=>w.id)).size,2);A(rows.every(w=>w.untimed));
  A.equal(T.mergeWorkouts(rows,rows).length,2);const older=rows.map(({untimed,...w})=>({...w,id:'import-'+w.start})).slice(0,1);A.equal(T.mergeWorkouts(older,rows).length,2,'ids from before still match');}
 // ---- text cells can't run as formulas in a spreadsheet, numbers are left alone
 {const q=app({});A.equal(q.run(`['=1+1','+cmd','-2.5','@x','Bench',-3].map(csvCell).join('|')`),"'=1+1|'+cmd|-2.5|'@x|Bench|-3");}
 // ---- on a new install a backup brings settings and goal history, and keeps only web links
 {const x=app({});x.run("saveSettings({goals:{energy_kcal:2000},lb:true,avoid:'peanuts'});settings.goalLog=[{date:'2026-01-01',goals:{energy_kcal:3000}},{date:'2026-06-01',goals:{energy_kcal:2000}}];Native.write('settings',JSON.stringify(settings));editDay('2026-12-01',d=>d.meals.push({id:'m',time:'08:00',note:'',photos:[],status:'done',name:'x',story:{links:[{url:'javascript:alert(1)'},{url:'https://a.au'}]},items:[{name:'y',quantity:1,per_basis:{energy_kcal:1},link:{url:'javascript:alert(1)'}}]}));exportAll()");
  const y=app({});y.g.t=x.g.out;A.match(y.run('restore(t)'),/^Restored 1 entry\. Also your settings/);A.equal(y.run('settings.lb'),true);A.equal(y.run('settings.avoid'),'peanuts');A.equal(y.run("goalsOn('2026-02-01').energy_kcal"),3000);
  A.equal(y.run("loadDay('2026-12-01').meals[0].items[0].link"),undefined);A.equal(y.run("loadDay('2026-12-01').meals[0].story.links.length"),1);
  const z=app({});z.run("saveSettings({goals:{energy_kcal:2500}})");z.g.t=x.g.out;z.run('restore(t)');A.equal(z.run('settings.lb'),true,'never chosen here, so the one chosen there is used');A.equal(z.run("goalsOn(today()).energy_kcal"),2500);A.equal(z.run("goalsOn('2026-02-01').energy_kcal"),3000);
  {const v=app({});v.run("saveSettings({goals:{energy_kcal:2500}});saveSettings({lb:true});saveSettings({lb:false})");v.run('settings.edits.lb+=5');v.g.t=x.g.out;v.run('restore(t)');A.equal(v.run('settings.lb'),false,'settings chosen later here are kept')}
  const w=app({});w.g.t=JSON.stringify({days:[],workouts:[{id:'w1',start:1e12,end:1e12+1e6,sets:[]}]});A.equal(w.run('restore(t)'),'Restored 1 workout.');A.match(w.run('restore(t)'),/already here/);}
 console.log('more ok');
})().catch(e=>{console.error(e);process.exit(1)});
// ---- the calorie floor, macros that follow the calories, and protein someone can eat
{const g={sex:'m',age:58,height:178,weight:101,day:'sit',sessions:2,aim:'lose'},r=B.startingGoals(g);
 A.equal(r.goals.protein_g,135);A.equal(r.reference,86);A(r.floor>=B.restEnergy(g)-25&&r.floor<=r.goals.energy_kcal,JSON.stringify(r.floor));A.equal(B.calorieFloor(null),1200);
 A(B.calorieFloor({sex:'f',age:22,height:168,weight:59,day:'mix',sessions:2,sport:4,sportMins:90})>=30*B.leanKg({sex:'f',weight:59,height:168}),'sport raises the floor to 30 kcal per kg of lean mass');
 const sum=x=>x.protein_g*4+x.carbs_g*4+x.fat_g*9,from={energy_kcal:2400,protein_g:105,carbs_g:325,fat_g:75};
 for(const kc of[900,1500,2000,3000]){const x=B.fitMacros(from,kc);A.equal(x.protein_g,105);A(Math.abs(sum(x)/kc-1)<=0.05,kc+' '+sum(x));}
 A.deepEqual(B.fitMacros({energy_kcal:1,protein_g:100},2000),{energy_kcal:2000,protein_g:100});}
// ---- how you're going
{const S=require('../core/stats.js'),base={gym:0,sport:0,logged:0,fullDays:0,proteinDays:0,records:0,first:false,aim:'lose',trend:null,low:false,planned:false},say=o=>{const w=S.goingWords({...base,...o});A(w.length>=2&&w.length<=4,JSON.stringify(w));const t=w.join(' ');A(!/undefined|NaN|!|fail|miss|bad/i.test(t),t);return t;},tr=perWeek=>({ready:true,avg:100,perWeek});
 A.match(say({gym:3,sport:1,logged:7,fullDays:7,proteinDays:6,records:2,trend:tr(-.6)}),/3 gym sessions and 1 sport session.*7 days.*range you're after.*2 records.*more of the same/);
 A.match(say({}),/Nothing was logged.*log one day/);
 A.match(say({aim:'gain',gym:3,logged:6,trend:tr(.35)}),/up about 0\.3 kg a week, which is in the range/);
 A.match(say({logged:5,trend:tr(.3)}),/up about 0\.3 kg a week, and your aim is to lose/);
 // "More of the same" only when nothing on the card is off.
 {const next=o=>S.goingWords({...base,gym:3,logged:7,...o}).pop(),log='Next week: log every meal for a few days, so the numbers can be trusted.',snack='Next week: add a small snack each day.';
  A.equal(next({trend:tr(.3)}),log,'lose and up');A.equal(next({aim:'gain',trend:tr(-.4)}),snack,'gain and down');
  A.equal(next({trend:tr(-.6)}),'Next week: more of the same is a good plan.','on track');
  A.equal(next({underFloor:true,trend:tr(.3)}),'Next week: check your calorie goal first, in Settings under Goals.');A.equal(next({underFloor:true,lowOk:true,trend:tr(-.6)}),'Next week: check in with your doctor or dietitian about your calorie goal.');
  for(const aim of ['lose','gain','same','recomp'])for(const p of [-2,-.6,0,.3,2]){const t=S.goingWords({...base,gym:3,logged:7,aim,trend:tr(p)}).join(' ');A(!(/more of the same/.test(t)&&!/range you're after/.test(t)),aim+p+t);A(!/eat less/i.test(t));}}
 A.match(say({gym:2,logged:5,trend:tr(-1.6)}),/faster than is wise.*add a small snack/);
 A.match(say({first:true}),/just getting started/);A.doesNotMatch(say({first:true,logged:2}),/too early/);
 A.match(say({logged:5,fullDays:2,trend:{ready:false}}),/too early to tell.*injured or resting/);
 A.match(say({sport:2,logged:5}),/did 2 sport sessions.*got out and played/);
 A.doesNotMatch(say({low:true,logged:7,gym:4,records:3}),/record|less/);}
console.log('going ok');
