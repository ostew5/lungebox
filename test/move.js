// Moving between two copies of the app (beta to release): everything comes across, the newest version of each entry stays, and nothing is lost whichever way it goes.
const fs=require('fs'),vm=require('vm'),A=require('assert'),R=__dirname+'/../core/';
const FILES=['connector','nutrition','providers','stats','weight','carry','body','exercises','strength','reps','gear','clips','clip-match','moves','checks','newmove','workout','training','import','coach','xlsx','diary','stages','stages-net','record','sleep','sport','gym','logged','place','next','glance','tips','data','backup'];
const DAY=86400000,T0=new Date(2026,11,20,12).getTime(),key=n=>{const d=new Date(T0+n*DAY);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const clock={now:T0};class D extends Date{constructor(...a){a.length?super(...a):super(clock.now)}static now(){return clock.now}}
const later=(ms=60000)=>{clock.now+=ms};
/** photos: the ids this copy of the app has a picture for. */
function app(files={},photos=[]){
  const F={...files},P=new Set(photos),g={console,URL,TextEncoder,TextDecoder,btoa,atob,Intl,Date:D,Math,JSON,setTimeout,Promise};g.window=g;
  g.Native={read:n=>F[n]??null,write:(n,j)=>(F[n]=j,true),list:()=>JSON.stringify(Object.keys(F)),hasKey:()=>false,setKey:()=>true,api(){},takeQueue:()=>'[]',hasPhoto:p=>P.has(p),deletePhoto:p=>P.delete(p),tab:()=>'train',tabBar(){},lit(){},go(){},ask(){},dictate(){},backup:(n,j,p)=>{g.out={n,j,p:JSON.parse(p)}},exportFile(){},restore(){},locate(){},compose(){},country:()=>'AU',crash:()=>null,wipe(){},workout(){},assist(){},matches(){},used(){}};
  vm.createContext(g);for(const f of FILES)vm.runInContext(fs.readFileSync(R+f+'.js','utf8').replace(/^if \(typeof module !== 'undefined'\) module.exports = [^\n]*(\n(?:else ))?/gm,''),g);
  const run=c=>vm.runInContext(c,g),J=c=>JSON.parse(run(`JSON.stringify(${c})`));
  const file=()=>{run('exportAll()');return g.out};
  /** What the platform does: photos not here yet are saved first, then the text is handed over. */
  const bring=o=>{const came=o.p.filter(p=>!P.has(p));came.forEach(p=>P.add(p));g.t=o.j;g.came=came;return run('restore(t,came)')};
  return {F,P,g,run,J,file,bring};
}
const id=n=>`${String(n).padStart(8,'0')}-0000-4000-8000-000000000000`,copy=a=>app(a.F,[...a.P]);
const food=(kcal=400)=>`items:[{name:'Toast',quantity:1,per_basis:{energy_kcal:${kcal}},basis:'1 serve'}]`;
function filled(){
  const a=app({},[1,2,3,4,5,6,7,8].map(id));
  a.run(`saveSettings({setupDone:true,goals:{energy_kcal:2500},look:'thermal'});saveProfile({age:24,height:178,sex:'m'});
  editDay('${key(-3)}',d=>{d.meals.push({id:'m1',time:'08:00',note:'',photos:['${id(1)}','${id(2)}'],status:'done',name:'Toast',${food()}},{id:'m2',time:'12:00',note:'curry',photos:['${id(3)}'],status:'failed',error:'x',wait:true});d.creatine=5});
  editBody('${key(-3)}',{kg:80,energy:4,at:Date.now()});editNight('${key(-3)}',{h:8});
  addGear({name:'My Press',equip:'Machine',kind:'w',main:['Chest'],gym:'Local',photo:'${id(4)}'});saveGear({pending:[{id:'p1',photos:['${id(5)}'],note:'',status:'working'}]});
  saveRoutines([{id:'r1',name:'Push',blocks:[{id:'b',ex:'My Press',note:'',rest:0,ss:'',sets:[{type:'normal',kg:50,reps:8}]}]}]);
  saveTraining([{id:'w1',start:${T0-3*DAY},end:${T0-3*DAY+3e6},title:'Push',type:'strength',from:'forkcast',photos:['${id(6)}'],blocks:[{id:'b',ex:'My Press',note:'',rest:0,ss:'',sets:[{type:'normal',kg:50,reps:8,done:1}]}]}]);
  gear.since=${T0-9*DAY};Native.write('gear',JSON.stringify(gear));saveAsks([{id:'q1',q:'How am I going?',at:${T0-DAY},status:'done',answer:'Well'}]);null`);
  return a;
}
const core=a=>{const s=a.J('{days:allDays().map(k=>({k,m:loadDay(k).meals,c:loadDay(k).creatine})),body:body.days,nights:sleepLog.nights,w:training.list,r:routines.list,g:gear.list,gyms:gear.gyms,asks:asks.list,goals:settings.goals,look:settings.look,profile}');return s};

// ---- into an empty copy: everything, photos and chats included, and only photos that something shows
{const a=filled(),b=app();a.P.add(id(99));const f=a.file();
 A.match(f.n,/^Lungebox backup .*\.zip$/);A.deepEqual(f.p.sort(),[1,2,3,4,5,6].map(id),'only photos in use');A(!/sk-/.test(f.j));
 const said=b.bring(f);A.match(said,/^Restored 2 entries and 1 check-in\./);A.match(said,/6 photos/);A.match(said,/1 saved chat/);
 A.deepEqual(core(b),core(a));A.deepEqual([...b.P].sort(),f.p);A.equal(b.J('gear.pending')[0].status,'typed');A.equal(b.J("loadDay('"+key(-3)+"').meals[1].wait"),true,'still waits to be read');
 const was=JSON.stringify(b.F);A.equal(b.bring(f),'Everything in that file is already here.');A.equal(JSON.stringify(b.F),was,'a second time changes nothing');
 A.equal(app(b.F,[...b.P]).run('training.list.length'),1,'and it opens again');}

// ---- the newer version of each entry stays, both ways round
const edits=a=>{a.run(`editMeal('${key(-3)}','m1',m=>{m.name='Edited';m.photos=['${id(1)}']});Native.deletePhoto('${id(2)}');editBody('${key(-3)}',{kg:81});editNight('${key(-3)}',{h:6});
  editSaved('w1',w=>{w.title='Edited'});saveRoutines(routines.list.map(r=>({...r,name:'Edited'})));editGear(gear.list[0].id,{brand:'Edited'});editGym(gear.gyms[0].id,{name:'Edited'});saveSettings({look:'lava',goals:{energy_kcal:2900}});saveProfile({...profile,height:180});editDay('${key(-3)}',d=>{d.creatine=3});null`)};
{const a=filled(),b=copy(a);later();edits(a);const f=a.file();later();const said=b.bring(f);
 A.match(said,/were older, so they were brought up to date\.$/);A.deepEqual(core(b),core(a));A(!b.P.has(id(2)),'a photo removed there goes here too');A.equal(b.run("goalsOn(today()).energy_kcal"),2900);
 const was=JSON.stringify(b.F);A.equal(b.bring(f),'Everything in that file is already here.');A.equal(JSON.stringify(b.F),was);}
{const a=filled(),old=a.file(),b=copy(a);later();edits(b);const want=core(b);A.equal(b.bring(old),'Everything in that file is already here.');A.deepEqual(core(b),want,'an older file never undoes a later change');}
// each side changed something different: both changes end up in both
{const a=filled(),b=copy(a);later();a.run("editSaved('w1',w=>{w.title='From a'})");later();b.run(`editMeal('${key(-3)}','m1',m=>{m.name='From b'});editBody('${key(-3)}',{soreness:2})`);later();
 a.run(`editBody('${key(-3)}',{energy:1})`);const fa=a.file(),fb=b.file();a.bring(fb);b.bring(fa);
 for(const x of[a,b]){A.equal(x.run('training.list[0].title'),'From a');A.equal(x.run(`loadDay('${key(-3)}').meals[0].name`),'From b');const c=x.J(`body.days['${key(-3)}']`);A.equal(c.energy,1);A.equal(c.soreness,2);A.equal(c.kg,80);}}

// ---- things that move or get a new name
{const a=filled(),b=copy(a);later();a.run(`moveMeal('${key(-3)}','m1','${key(-1)}')`);b.bring(a.file());A.deepEqual(core(b).days,core(a).days,'moved to another day, not doubled');
 later();a.run("editGear(gear.list[0].id,{name:'New Press'})");b.run(`saveTraining([...training.list,{...training.list[0],id:'w2',start:${T0-DAY},end:${T0-DAY+3e6}}])`);later();b.bring(a.file());
 A.equal(b.run('gear.list[0].name'),'New Press');A.deepEqual(b.J('training.list.map(w=>w.blocks[0].ex)'),['New Press','New Press'],'the name is carried through a workout only this one has');A.equal(b.run('routines.list[0].blocks[0].ex'),'New Press');A.equal(b.run('gear.list.length'),1);}
// something deleted in one copy is still in the other: a move never deletes
{const a=filled(),b=copy(a);later();a.run("removeWorkout('w1')");b.bring(a.file());A.equal(b.run('training.list.length'),1);}

// ---- changed before 2.30, when nothing said when: the file's version is used, and the photos of both are kept
{const strip=o=>JSON.parse(JSON.stringify(o,(k,v)=>(k==='edited'||k==='edits'||k==='creatineEdited'?undefined:v))),bare=a=>app(Object.fromEntries(Object.entries(a.F).map(([k,v])=>[k,JSON.stringify(strip(JSON.parse(v)))])),[...a.P]);
 let a=filled(),b=bare(a);edits(a);a=bare(a);a.P.add(id(7));a.run(`editDay('${key(-3)}',d=>{d.meals[0].photos.push('${id(7)}')},true)`);b.bring(a.file());
 A.equal(b.run('training.list[0].title'),'Edited');A.equal(b.run('routines.list[0].name'),'Edited');A.deepEqual(b.J(`loadDay('${key(-3)}').meals[0].photos`).sort(),[1,2,7].map(id));A(b.P.has(id(2)));A.equal(b.run('settings.look'),'thermal','settings are asked about instead');A(b.J('otherSettings(t)').settings.goals);
 // but one from the old kind of backup only adds
 const c=bare(filled()),v2={...JSON.parse(a.g.out.j),version:2};c.bring({j:JSON.stringify(v2),p:[]});A.equal(c.run('training.list[0].title'),'Push');}

// ---- bad files: nothing is lost, nothing left behind
{const a=filled(),want=core(a);for(const j of['','null','[]','{}','{"days":5}','PK'])A.match(a.bring({j,p:[id(8),id(50)]}),/^That file isn't/),A(!a.P.has(id(50)),'its photos go again');A.deepEqual(core(a),want);
 const odd=[null,5,'x',[],{},{id:'m1'},{id:'w1',name:5},[null]],junk=()=>odd[Math.floor(Math.random()*odd.length)];
 for(let i=0;i<400;i++){const f=JSON.parse(a.file().j),k=Object.keys(f).filter(x=>x!=='version'),at=k[i%k.length];let o=f[at];if(i%2&&o&&typeof o==='object'&&Object.keys(o).length){const q=Object.keys(o);o[q[i%q.length]]=junk()}else if(at!=='days')f[at]=junk();
  if(i%5===0&&f.days[0]&&f.days[0].meals)f.days[0].meals.push(junk());const b=copy(a);b.bring({j:JSON.stringify(f),p:[]});A.equal(b.run('training.list.length')>=1&&loadOk(b),true);app(b.F,[...b.P])}
 function loadOk(b){return b.run(`loadDay('${key(-3)}').meals.length`)>=2&&b.run('gear.list.length')>=1&&b.run('routines.list.length')>=1}
 // a clock that was years ahead can't make an entry win for ever
 const b=copy(a),f=JSON.parse(a.file().j);f.workouts[0]={...f.workouts[0],title:'Future',edited:T0+9e12};b.bring({j:JSON.stringify(f),p:[]});later();b.run("editSaved('w1',w=>{w.title='Mine'})");b.bring({j:JSON.stringify(f),p:[]});A.equal(b.run('training.list[0].title'),'Mine');}
console.log('move ok');
