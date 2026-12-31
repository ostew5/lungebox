// The feature tips: one a day at most, true, never about something already used, and slower when they're ignored.
const fs=require('fs'),vm=require('vm'),A=require('assert'),R=__dirname+'/../core/';
const FILES=['connector','nutrition','providers','stats','weight','carry','body','exercises','strength','reps','gear','clips','clip-match','moves','checks','newmove','workout','training','import','coach','xlsx','diary','stages','stages-net','record','sleep','sport','gym','logged','ranks','history','readout','report','place','next','glance','tips','data', 'backup'];
const DAY=86400000,T0=new Date(2026,11,1,12).getTime();
function app(files={},at=T0,o={}){
  const F={...files},clock={now:at};class D extends Date{constructor(...a){a.length?super(...a):super(clock.now)}static now(){return clock.now}}
  const g={console,URL,TextEncoder,TextDecoder,btoa,atob,Intl,Date:D,Math,JSON,setTimeout,Promise};g.window=g;
  g.Native={read:n=>F[n]??null,write:(n,j)=>(F[n]=j,true),list:()=>JSON.stringify(Object.keys(F)),hasKey:()=>!!o.ai,setKey:()=>true,api(){},takeQueue:()=>'[]',hasPhoto:()=>true,deletePhoto(){},tab:()=>'diary',tabBar(){},lit(){},go(){},ask(){},dictate(){},backup(){},exportFile(){},restore(){},locate(){},compose(){},country:()=>'AU',crash:()=>null,wipe(){},workout(){},assist(){},matches(){},used(){}};
  if(o.phone){g.NativeRecorder={status:()=>'on',state:()=>JSON.stringify({running:!!g.night}),...Object.fromEntries(['ask','start','stop','drop','read','all','awake','log','free','askFree','listen','level'].map(k=>[k,()=>''])),};g.NativeHealth={name:()=>'Health Connect',status:()=>g.hs||'ask',ask(){},read(){}};g.NativeWidgets={show(){},canAdd:()=>true,add(){}};}
  vm.createContext(g);for(const f of FILES)vm.runInContext(fs.readFileSync(R+f+'.js','utf8').replace(/^if \(typeof module !== 'undefined'\) module.exports = [^\n]*(\n(?:else ))?/gm,''),g);
  const run=c=>vm.runInContext(c,g),day=n=>{clock.now=at+n*DAY};
  return {F,g,run,day,clock,tip:()=>JSON.parse(run('JSON.stringify(todayTip())')),see:id=>run(`tipSeen('${id}')`)};
}
const gearOf=(name,start,equip)=>({id:name.slice(0,9),name,type:name,kind:'w',equip,gym:null,photo:null,brand:'',model:'',start,step:2.5,added:1,by:'text'});
const lifts=[gearOf('Bench Press (Barbell)',{Chest:.6,Triceps:.2,Shoulders:.2},'Barbell'),gearOf('Bicep Curl (Dumbbell)',{Biceps:.8,Forearms:.2},'Dumbbell'),gearOf('Squat (Barbell)',{Quads:.6,Glutes:.2,'Lower back':.2},'Barbell'),gearOf('Leg Extension (Machine)',{Quads:1},'Machine'),gearOf('Triceps Rope Pushdown',{Triceps:1},'Cable')];
const workout=(i,ago,o={},s={})=>({id:'w'+i,start:T0-ago*DAY,end:T0-ago*DAY+3e6,title:'Push',type:'strength',from:'forkcast',blocks:[{id:'b'+i,ex:'Bench Press (Barbell)',note:'',rest:0,ss:'',sets:[1,2,3].map(()=>({type:'normal',kg:82.5,reps:8,rpe:null,secs:null,km:null,done:1,...s}))}],...o});
const files=(list,more={})=>({settings:JSON.stringify({notice:1,setupDone:true}),workouts:JSON.stringify({list}),gear:JSON.stringify({since:1,gyms:[],gym:null,pending:[],list:lifts}),...more});
const many=(n,o,s)=>Array.from({length:n},(_,i)=>workout(i,(n-i)*2,o,s));

{ // a new app: nothing on the first day, and nothing until there's something to go on
  const a=app(files([]));A.equal(a.tip(),null);a.day(1);A.equal(a.tip(),null);
  a.run(`saveTraining(${JSON.stringify([workout(1,0)])})`);const t=a.tip();A.equal(t.id,'import');A.match(t.say[0],/only 1 workout$/)}
{ // someone with history: the first one comes straight away, from their own numbers
  const a=app(files(many(12)));let t=a.tip();A.equal(t.id,'routine');A.equal(t.say[0],"You've done Push 12 times without a routine");
  a.see('routine');A.equal(a.tip().id,'routine','it stays for the day');A.equal(JSON.parse(a.F.tips).on.routine.n,1);a.see('plates');A.equal(JSON.parse(a.F.tips).day.id,'routine','one a day');A.equal(a.run("claimTip('other')"),false);
  // done another way: it's gone, and nothing takes its place today
  a.run("saveRoutines([{id:'r',name:'Push',blocks:[]}])");A.equal(a.tip(),null);a.day(1);t=a.tip();A(t&&t.id!=='routine');
  // in a workout, overnight or turned off: nothing
  a.run('startWorkout(null)');A.equal(a.tip(),null);A.equal(a.run("claimTip('other')"),false);a.run("active=null");A(a.tip());a.run('saveSettings({tips:false})');A.equal(a.tip(),null);a.run('saveSettings({tips:true})');
  a.see(a.tip().id);const id=a.tip().id;a.run(`tipDone('${id}')`);A.equal(a.tip(),null,'closed');A.equal(JSON.parse(a.F.tips).on[id].off,1);a.day(5);
  // another part of the app takes the day's turn
  A.equal(a.run("claimTip('other')"),true);A.equal(a.tip(),null);A.equal(a.run("claimTip('other')"),false);a.run("tipDone('other')");a.day(20);A.equal(a.run("claimTip('other')"),false,'closed for good');A(a.tip())}
{const a=app(files(many(12)),T0,{phone:true});A(a.tip());a.g.night=1;a.clock.now+=60000;A.equal(a.tip(),null,'not while a night is being recorded')}
{ // things already used are never suggested
  const used=many(12,{sport:undefined},{l:{kg:80,reps:8},r:{kg:82.5,reps:8}}).map((w,i)=>({...w,review:{status:'done'},blocks:[{...w.blocks[0],ss:'A'},{...w.blocks[0],id:'x'+i,ss:'A',sets:[{...w.blocks[0].sets[0],type:'drop'}]}]}));
  const a=app(files(used,{routines:JSON.stringify({list:[{id:'r',name:'Push',blocks:[]}]}),plan:JSON.stringify({id:'p',photos:[],status:'done',eaten:[],result:{ideas:[]}})}),T0,{ai:true,phone:true});a.run("gear.gyms=[{id:'g',name:'G'}];noteUse('plates');noteUse('plates')");
  for(const id of['routine','super','drops','sides','workreview','gyms','ideas','plates'])A.equal(a.run(`tipOpen(tipById('${id}'))`),false,id);A.equal(a.run("tipOpen(tipById('traingoal'))"),true);A(!('nonsense' in JSON.parse(a.F.tips).used));a.g.hs='on';A.equal(a.run("tipUsed(tipById('watch'))"),true)}
{ // screens that leave no trace: two weeks of watching first for someone who was here before, none for someone new
  const a=app(files(many(12)));for(const n of[0,13]){a.day(n);A.equal(a.run("tipOpen(tipById('plates'))"),false)}a.day(14);A.equal(a.run("tipOpen(tipById('plates'))"),true);a.run("noteUse('plates')");A.equal(a.run("tipOpen(tipById('plates'))"),false);
  const b=app(files([]));b.day(2);b.run(`saveTraining(${JSON.stringify([workout(1,-1)])})`);A.equal(b.run("tipOpen(tipById('plates'))"),true)}
{ // the report and ranks came with the tips, so nobody can have seen them before: no two weeks of watching. The report's line is its own nearest lock
  const a=app(files(many(12))),say=()=>JSON.parse(a.run("JSON.stringify(tipById('report').say())")),n=JSON.parse(a.run('JSON.stringify(reportState().next)'));for(const id of['report','ranks'])A.equal(a.run(`tipOpen(tipById('${id}'))`),true,id);
  A.equal(n.unit,'sets');A.deepEqual(say(),[n.q,`It needs effort logged on ${n.need-n.have} more sets`]);a.run("reportState=()=>({next:{q:'Q?',have:2,need:3,unit:'sets'}})");A.equal(say()[1],'It needs effort logged on 1 more set');a.run('reportState=()=>({next:null})');A.match(say()[0],/verdict/);
  for(const id of['report','ranks']){a.run(`noteUse('${id}')`);A.equal(a.run(`tipOpen(tipById('${id}'))`),false)}}
/** Plays n days. act(id, day) does something with what's shown. */
const play=(a,n,act)=>{const out=[];for(let d=0;d<n;d++){a.day(d);const t=a.tip();if(!t)continue;a.run(`tipWaits('${t.id}')`);a.see(t.id);A.equal(a.tip().id,t.id);out.push([d,t.id]);act&&act(t.id,d)}return out};
{ // left alone every time: further and further apart, never more than weekly in the end, and nothing more than twice
  const a=app(files(many(16)),T0,{ai:true,phone:true}),l=play(a,150),gaps=l.slice(1).map((x,i)=>x[0]-l[i][0]);A.deepEqual(gaps.slice(0,7),[1,2,3,4,5,6,7]);A(gaps.slice(7).every(x=>x>=7),gaps.join());
  const n={};for(const [d,id] of l){(n[id]=n[id]||[]).push(d)}for(const v of Object.values(n)){A(v.length<=2);A(v.length<2||v[1]-v[0]>=14)}}
{ // tapped every time: one a day, each once
  const a=app(files(many(16)),T0,{ai:true,phone:true}),l=play(a,60,id=>{a.run(`tipDone('${id}',true)`);A.equal(a.tip(),null)});A.equal(new Set(l.map(x=>x[1])).size,l.length);A(l.length>=14,l.length);A.deepEqual(l.slice(0,6).map(x=>x[0]),[0,1,2,3,4,5]);
  console.log('tapped:',l.map(x=>x.join(' ')).join(', '))}
{ // one for a page that's never opened moves to Train
  const meals=Object.fromEntries([1,2,3,4].map(n=>{const k=`2026-11-2${n}`;return[k,JSON.stringify({date:k,meals:[0,1,2].map(i=>({id:k+i,time:'12:00',name:'Rice',photos:[],status:'done',items:[{name:'Rice',basis:'1',quantity:1,per_basis:{energy_kcal:300}}]}))})]}));
  const a=app(files([workout(1,3)],meals),T0,{ai:true});let t=a.tip();A.equal(t.id,'ideas');A.equal(t.page,'eat');a.run("tipWaits('ideas')");a.day(1);A.equal(a.tip().page,'eat');a.day(2);A.equal(a.tip().page,'train')}
{ // every line can be said, is short, and never touches weight, fat or eating less
  const meals=JSON.stringify({date:'2026-12-01',meals:Array.from({length:12},(_,i)=>({id:'m'+i,time:'12:00',name:'Rice',photos:[],status:'done',items:[{name:'Rice',basis:'1',quantity:1,per_basis:{energy_kcal:300}}]}))});
  const l=many(20);l[19].blocks[0].side=true;const a=app(files(l,{'2026-12-01':meals}),T0,{ai:true,phone:true});a.run('var readyForRpe=()=>true');
  for(const t of JSON.parse(a.run('JSON.stringify(TIPS.map(t=>({id:t.id,ready:!!t.ready(),say:t.say(),open:t.open()})))'))){A(t.say.length===2&&t.say[0].length<=66&&t.say[1].length<=48,t.id+t.say.map(x=>x.length));A(!/undefined|NaN|null|\b1 (nights|workouts|meals|sets)|body fat|lose weight|fewer cal/.test(t.say.join(' ')),t.say);A(t.open.length);console.log(t.id.padEnd(11),t.ready?' ':'-',t.say.join(' | '))}
  A.equal(a.run('new Set(TIPS.map(t=>t.id)).size===TIPS.length'),true)}
{ // damaged or odd saved state can't stop the app
  for(const x of['[]','{"day":5,"on":[],"used":"x","idle":"2"}','{"since":"x"}','{"since":"2026-11-01","day":{"k":"2026-12-01","id":"gone"}}']){const a=app(files(many(3),{tips:x}));a.tip();a.day(3);a.tip()}}
console.log('tips ok');
