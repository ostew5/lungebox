// Runs the whole shared core with no screen, on a pretend platform.
const fs=require('fs'),vm=require('vm'),A=require('assert'),R=__dirname+'/../core/',W=require('../core/weight.js'),N=require('../core/nutrition.js');
const key=n=>{const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
function app(files={}){
  const F={...files},calls=[],g={console,URL,TextEncoder,TextDecoder,btoa,atob,Intl,Date,Math,JSON,setTimeout,Promise};g.window=g;
  g.Native={read:n=>F[n]??null,write:(n,j)=>(F[n]=j,true),list:()=>JSON.stringify(Object.keys(F)),hasKey:()=>true,setKey:()=>true,api:(i,j)=>calls.push([i,JSON.parse(j)]),takeQueue:()=>{const q=JSON.stringify(g.q||[]);g.q=[];return q},hasPhoto:()=>true,deletePhoto(){},tab:()=>'diary',tabBar(){},lit(){},go(){},ask(){},dictate(){},backup:(n,j)=>{g.out=j},restore(){},locate:()=>{g.located=(g.located||0)+1},country:()=>'AU',assist(){},matches:j=>{g.matched=j},used:()=>{g.used=(g.used||0)+1},crash:()=>null,wipe(){},compose:(...a)=>{g.composed=a},exportFile:(n,t,b)=>{g.file=b},workout:j=>{g.wo=j},};
  g.NativeReminders={takeLogged:()=>{const q=JSON.stringify(g.logs||[]);g.logs=[];return q}};g.NativeHealth={name:()=>'Health Connect',status:()=>'none',ask(){},read(){}};
  vm.createContext(g);for(const f of['connector','nutrition','providers','stats','weight','carry','body','exercises','strength','reps','gear','clips','clip-match','moves','checks','newmove','workout','training','import','coach','xlsx','diary','stages','stages-net','record','sleep','sport','gym','logged','readout','report','ranks','history','place','next','glance','data', 'backup'])vm.runInContext(fs.readFileSync(R+f+'.js','utf8').replace("if (typeof module !== 'undefined') module.exports = {CONNECTOR, EXTRAS, missingFromConnector, missingFromExtras, findExtras};\nelse if","if"),g);
  return {F,calls,g,run:c=>vm.runInContext(c,g)};
}
const tick=()=>new Promise(r=>setTimeout(r,5));
const raw=(o={})=>({name:'Stir fry',count_seen:null,how_worked_out:'',basis:'1 plate',quantity:1,energy:500,energy_unit:'kcal',protein_g:40,carbs_g:50,fat_g:15,saturated_fat_g:3,sugar_g:5,fibre_g:5,sodium_mg:600,source:'estimate',source_detail:'',confidence:'medium',...o});
const ans=(fat,it=raw())=>JSON.stringify({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({meal_name:'Stir Fry',description:'',items:[it],meal_photo:null,creatine_g:null,could_hide_fat:fat,problem:''})}]});
(async()=>{
 // hidden fat: asked once, added once, kept through a re-check, dropped if Claude counts it itself
 let a=app(),T=key(0);a.g.q=[{photos:[],note:'stir fry',ask:false,at:Date.now()}];a.run('onQueue()');await tick();
 A.equal(a.calls[0][1].headers['anthropic-version'],'2026-10-21');A(a.calls[0][1].body.model);
 a.g.r=ans(true);a.run(`onApi('${a.calls[0][0]}',200,r)`);await tick();
 const meal=()=>JSON.parse(a.F[T]).meals[0];A.equal(a.run(`asksFat(loadDay('${T}').meals[0])`),true);
 a.run(`answerFat('${T}',loadDay('${T}').meals[0].id,FATS[2])`);A.equal(meal().items.length,2);A(Math.abs(JSON.parse(a.F[T]).totals.fat_g-33.4)<.01);A.equal(a.run(`asksFat(loadDay('${T}').meals[0])`),false);
 a.run(`work('${T}','${meal().id}')`);await tick();a.run(`onApi('${a.calls[1][0]}',200,r)`);await tick();A.equal(meal().items.length,2);A.equal(meal().fat,'tbsp');
 a.run(`work('${T}','${meal().id}')`);await tick();a.g.r=ans(false,raw({fat_g:30,energy:640}));a.run(`onApi('${a.calls[2][0]}',200,r)`);await tick();A.equal(meal().items.length,1);A.equal(meal().fat,'');
 A.deepEqual(N.faults(N.fatItem(N.FATS[1])),[]);
 for(const [b,re] of [['offline',/No internet/],['nokey',/AI service in Settings/],['timeout',/timed out/]]){a.run(`work('${T}','${meal().id}')`);await tick();a.run(`onApi('${a.calls.at(-1)[0]}',0,'${b}')`);await tick();A.match(meal().error,re)}
 // photos taken with no AI service wait on an entry, and are read once each when there is one. Words alone go to the food list
 {const o=app();o.run('var ok=false;Native.hasKey=()=>ok;var seen=[];showWaiting=(k,id)=>seen.push(id);showFind=x=>seen.push(x.q)');o.g.q=[{photos:['p1','p2'],note:'Coles pasta',at:Date.now()},{photos:['p3'],note:'',at:Date.now()},{photos:[],note:'toast',at:Date.now()}];o.run('onQueue()');await tick();
  const ms=()=>JSON.parse(o.F[key(0)]).meals;A.equal(ms().length,2);A(ms().every(m=>m.wait&&m.status==='failed'));A.deepEqual(ms()[0].photos,['p1','p2']);A.equal(ms()[0].note,'Coles pasta');A.equal(o.run('seen.length'),2);A.equal(o.run('seen[1]'),'toast');A.equal(o.calls.length,0);
  o.run('readWaiting()');await tick();A.equal(o.calls.length,0);
  o.run(`editMeal('${key(0)}','${ms()[1].id}',m=>{m.items=[];m.status='done'})`);
  o.run('ok=true;readWaiting()');await tick();o.run('readWaiting()');await tick();A.equal(o.calls.length,1);A(!ms()[0].wait&&ms()[0].status==='working');}
 // an emoji whose bytes were read as Chinese text is put back, in saved names and new ones. Real Chinese is left alone
 {const F={workouts:JSON.stringify({list:[{id:'w1',start:Date.now()-9e7,end:Date.now()-8e7,title:'Evening workout \u9983\u5f38\u9514\ufffd',type:'strength',from:'hevy',sets:[{ex:'Leg Press',kg:50,reps:8}]}]})},o=app(F);
  A.equal(JSON.parse(o.F.workouts).list[0].title,'Evening workout \u{1f3cb}\ufe0f');
  const u=s=>{o.g.s=s;return o.run('unscramble(s)')},bad=s=>new TextDecoder('gbk').decode(new TextEncoder().encode(s));
  for(const s of ['Leg day \u{1f4aa}','\u{1f525} Push \u{1f4aa} heavy','Morning workout \u2600\ufe0f \u{1f3cb}\ufe0f'])A.equal(u(bad(s)),s);
  for(const s of ['\u80f8\u90e8\u8bad\u7ec3','\u9983','Push \u{1f4aa}','Caf\u00e9 \u9983','']) A.equal(u(s),s);}
 // calmer pace
 const P=(k,h,g,f)=>{const p=N.pace(k,h,g,f);return p.state+' '+p.tone};
 A.equal(P('reach',40,160,.5),'behind grey');A.equal(P('reach',40,160,.8),'behind warn');A.equal(P('flex',100,360,.9),'togo grey');A.equal(P('flex',420,360,.9),'over grey');A.equal(P('flex',340,360,null),'hit good');A.equal(P('limit',70,90,.5),'under grey');A.equal(P('limit',95,90,.5),'over warn');A.equal(P('target',1800,2800,.5),'ahead grey');
 const st=N.paceStatus({energy_kcal:0,protein_g:0,carbs_g:100,fat_g:0,fibre_g:0,sugar_g:0,saturated_fat_g:0,sodium_mg:0},{carbs_g:360},.5);A.deepEqual(st.carbs_g,{eaten:100,flexible_guide_for_the_day:360});
 // weight trend and advice
 const E=(per,n=28,every=2)=>{const e={};for(let i=0;i<n;i+=every)e[key(-i)]=81-per/7*i+(i%4?.3:-.3);return e};
 A.equal(W.weightTrend({},key(0)).ready,false);A.equal(W.weightTrend(E(.3,10),key(0)).ready,false);
 let t=W.weightTrend(E(.3),key(0));A(t.ready&&Math.abs(t.perWeek-.3)<.06,t.perWeek);A.equal(W.weightTrend(E(.3),key(0),key(-5)).ready,false);
 const v=(per,o)=>W.weightAdvice({trend:W.weightTrend(E(per),key(0)),aim:'gain',goal:2800,eaten:2800,days:14,creatineNew:false,...o});
 {const L=(per,o)=>v(per,{aim:'lose',goal:2100,eaten:2100,...o}),C=(per,o)=>v(per,{aim:'recomp',goal:2300,eaten:2300,...o});A.equal(L(-.5).kind,'good');A.deepEqual(L(0),{kind:'lower',to:1950});A.deepEqual(L(-1.2),{kind:'raise',to:2250});A.equal(L(-1.2,{eaten:1700}).kind,'eat');A.equal(L(0,{goal:1600,eaten:1600}).kind,'fast','never cut below 1500');A.equal(C(-.2).kind,'good');A.equal(C(0).kind,'good');A.equal(C(-.8).kind,'raise');A.equal(C(.4).kind,'lower')}
 A.equal(v(.3).kind,'good');A.deepEqual(v(0),{kind:'raise',to:2950});A.equal(v(0,{eaten:2300}).kind,'eat');A.equal(v(0,{days:4}).kind,'log');A.equal(v(1,{creatineNew:true}).kind,'water');A.deepEqual(v(1),{kind:'lower',to:2650});A.equal(v(1,{eaten:3200}).kind,'over');A.equal(v(1,{goal:1850,eaten:1850}).kind,'fast');A.equal(v(0,{goal:0}).kind,'slow');A.equal(v(0,{aim:'same'}).kind,'good');
 // weight storage, goal change restarts the trend, backup round trip, old data opens
 const e=E(0),b=app({settings:JSON.stringify({goals:{energy_kcal:2800}}),weight:JSON.stringify({entries:e})});
 for(let i=1;i<15;i++)b.run(`editDay('${key(-i)}',d=>d.meals.push({id:'m${i}',time:'12:00',note:'',photos:[],status:'done',name:'x',items:[{name:'x',quantity:1,basis:'',per_basis:{energy_kcal:2800,protein_g:160,carbs_g:300,fat_g:80}}]}))`);
 A.equal(b.run('weightStatus().advice.kind'),'raise');b.run('setCalories(2950)');A.equal(b.run('weightStatus().advice.kind'),'wait');A.equal(JSON.parse(b.F.settings).goals.energy_kcal,2950);
 b.run(`editBody('${key(0)}',{kg:81.26})`);A.equal(JSON.parse(b.F.body).days[key(0)].kg,81.3);
 b.run('exportAll()');const c=app();c.g.t=b.g.out;A.match(c.run('restore(t)'),/14 entries and 14 check-ins/);A.match(c.run('restore(t)'),/already here/);
 const old=app({settings:'{"goals":{"protein_g":160},"model":"claude-haiku-5-5"}',[T]:JSON.stringify({date:T,creatine:5,meals:[{id:'o',time:'08:00',note:'',photos:[],status:'done',name:'Old',items:[raw()].map(i=>({...i,per_basis:{energy_kcal:500,protein_g:40,carbs_g:50,fat_g:15}}))}]})});A.equal(old.run(`loadDay('${T}').meals[0].name`),'Old');A.equal(old.run('settings.weight'),true);A.equal(old.run(`asksFat(loadDay('${T}').meals[0])`),false);A.equal(old.run('weightStatus().advice.kind'),'wait');
 // ---- nobody under 18 or light for their height is told to eat less
 {const flat={ready:true,perWeek:0,avg:48},say=(profile,o)=>W.weightAdvice({trend:flat,aim:'lose',goal:2100,eaten:2100,days:14,profile,...o});
  A.deepEqual(say({age:25,height:170,sex:'f'}),{kind:'held',why:'light'});A.deepEqual(say({age:16,height:150,sex:'f'}),{kind:'held',why:'young'});A.equal(say({age:25,height:170,sex:'f'},{eaten:2400}).kind,'held');
  A.equal(say({age:25,height:190,sex:'m'},{trend:{...flat,avg:110},goal:2200,eaten:2200}).kind,'fast','not under what the body uses at rest');}
 // offline: says so, and has another go when the connection is back
 {const o=app();o.g.q=[{photos:[],note:'toast',ask:false,at:Date.now()}];o.run('onQueue()');await tick();o.run(`onApi('${o.calls[0][0]}',0,'offline')`);await tick();const m=()=>JSON.parse(o.F[key(0)]).meals[0];
  A.equal(m().error,"No internet. It will try again when you're back online");A.equal(m().status,'failed');o.run('onOnline()');await tick();A.equal(o.calls.length,2);A.equal(m().status,'working');o.run(`onApi('${o.calls[1][0]}',200,${JSON.stringify(ans(false))})`);await tick();A.equal(m().status,'done');o.run('onOnline()');await tick();A.equal(o.calls.length,2);}
 console.log('core ok');
})().catch(e=>{console.error(e);process.exit(1)});
