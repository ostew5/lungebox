// Sleep: a made-up phone log, nights from a watch, and the old typed hours moving over without a loss.
const A=require('assert'),fs=require('fs');
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');const R=__dirname+'/../core/',vm=require('vm');
const {app,key}=eval('(()=>{'+src.slice(i,j)+';return{app,key}})()'),J=x=>JSON.parse(JSON.stringify(x));
const a=app({}),K='2026-12-28',at=(day,h,m=0)=>{const d=new Date(2026,11,day,h,m);return d.getTime()};
const use=(d,h,m,len,unlocked=true)=>{const t=at(d,h,m);return[[t,'on'],...(unlocked?[[t+2000,'unlock']]:[]),[t+len*6e4,'off'],[t+len*6e4+1000,'lock']]};
const night=(ev,usual=null)=>{a.g.ev=ev.flat();a.g.us=usual;return J(a.run(`nightFrom('${K}',screenUses(ev,${at(28,12)}),us)`))};
// phone down 10:40 pm, up 6:30 am
const eve=[...[17,18,19,20,21].map(h=>use(27,h,0,20)),use(27,22,10,30)],day=[use(28,6,30,15),use(28,8,0,10),use(28,11,30,5)];
let n=night([...eve,...day]);A.equal(n.h,7.83);A.equal(n.from,at(27,22,40));A.equal(n.to,at(28,6,30));A.equal(n.woke,0);
// messages lighting a locked screen don't break it, a real check does, and the time awake isn't counted
n=night([...eve,use(28,1,0,.2,false),use(28,4,0,.2,false),...day]);A.equal(n.h,7.83);
n=night([...eve,use(28,3,0,20),...day]);A.equal(n.woke,1);A.equal(n.h,7.5);A.equal(n.to,at(28,6,30));
// breakfast with the phone in another room isn't sleep, nor is a locker all day longer than a short night
n=night([...eve,use(28,6,30,10),use(28,8,30,5),use(28,11,0,5)]);A.equal(n.to,at(28,6,30));
n=night([use(27,20,0,30),use(27,23,0,130),use(28,1,30,60),use(28,7,30,30),use(28,14,45,5)]);A.equal(n.from,at(28,2,30));A.equal(n.to,at(28,7,30));
// a film with the phone away, ten minutes on it, then bed
n=night([use(27,18,0,60),use(27,21,30,10),...day]);A.equal(n.from,at(27,21,40));
// no evening before it in the log, an all-nighter, and a phone left off for days say nothing
A.equal(night(day),null);A.equal(night([...eve,use(28,0,0,30),use(28,2,0,30),use(28,4,0,30),...day]),null);A.equal(night([use(27,17,0,5),use(28,14,0,5)]),null);
A.equal(night([]),null);
// it died overnight with the screen on, and was started in the morning
n=night([...eve.slice(0,5),[[at(27,22,10),'on'],[at(27,22,11),'unlock'],[at(28,6,20),'up']],...day]);A.equal(n.from,at(27,22,11));
// someone with no lock screen: every use counts
n=night([[[at(27,22,0),'on'],[at(27,22,30),'off'],[at(28,6,0),'on'],[at(28,6,5),'off']]]);A.equal(n.h,7.5);
// late sleepers are learned from their own nights
const late=Object.fromEntries([1,2,3,4,5,6].map(d=>[`2026-12-2${d+1}`,{h:8,from:at(21+d,2),to:at(21+d,10),by:'phone'}]));a.g.late=late;const us=J(a.run(`usualNight(late,'${K}')`));A.deepEqual(us,{bed:120,wake:600});
A.equal(night([use(27,23,0,30),use(28,1,30,30),use(28,10,0,30)],us).from,at(28,2));
// a watch: the fuller app wins, awake time comes off, naps don't count
const h=J(a.run(`nightsFromHealth([{start:${at(27,23)},end:${at(28,7)},awake:1800000,app:'watch'},{start:${at(28,0)},end:${at(28,6)},awake:0,app:'other'},{start:${at(28,14)},end:${at(28,15)},awake:0,app:'nap'}])`));
A.deepEqual(h,{[K]:{h:7.5,from:at(27,23),to:at(28,7),by:'health'}});
// typed hours leave the check-in for the sleep file, everything else stays, and it only happens once
const old={body:JSON.stringify({days:{[key(-1)]:{kg:80,sleep:7.5,energy:4,at:1},[key(-2)]:{sleep:6,at:1}},skip:{}})},b=app(old);
A.equal(b.run(`sleptOn('${key(-1)}')`),7.5);A.equal(b.run(`sleptOn('${key(-2)}')`),6);A.deepEqual(JSON.parse(b.F.body).days,{[key(-1)]:{kg:80,energy:4,at:1}});
A.equal(app(b.F).F.sleep,b.F.sleep);A.equal(b.run(`checkInBrief('${key(-1)}').sleep_hours`),7.5);A.equal(b.run(`dayOf(keyDate('${key(-1)}').getTime()+36e5).sleep`),7.5);
// what you typed or removed stays that way; a watch beats the phone
b.g.x={[key(-1)]:{h:9,from:1,to:2,by:'health'},[key(-3)]:{h:8,from:1,to:2,by:'phone'}};b.run('addNights(x)');A.equal(b.run(`sleptOn('${key(-1)}')`),7.5);A.equal(b.run(`sleptOn('${key(-3)}')`),8);
b.g.x={[key(-3)]:{h:7,from:1,to:2,by:'health'}};A.equal(b.run('addNights(x)'),true);b.g.x={[key(-3)]:{h:6,from:1,to:2,by:'phone'}};A.equal(b.run('addNights(x)'),false);
b.run(`editNight('${key(-3)}',null)`);b.run('addNights(x)');A.equal(b.run(`sleptOn('${key(-3)}')`),undefined,'removed stays removed');b.run(`bringBack('${key(-3)}')`);A.equal(b.run(`sleptOn('${key(-3)}')`),7,"the watch's night comes back, not the phone's");
// a correction survives later reads, and what was found is there to go back to
b.run(`editNight('${key(-3)}',{h:5,from:1,to:18000001})`);b.g.x={[key(-3)]:{h:7.2,from:1,to:2,by:'health'}};b.run('addNights(x)');A.equal(b.run(`sleptOn('${key(-3)}')`),5);b.run(`bringBack('${key(-3)}')`);A.equal(b.run(`sleptOn('${key(-3)}')`),7.2);
// even typed hours can be brought back once removed
b.run(`editNight('${key(-2)}',null)`);b.run(`bringBack('${key(-2)}')`);A.equal(b.run(`sleptOn('${key(-2)}')`),6);
// deleting a check-in leaves the night
b.run(`editBody('${key(-1)}',{kg:null,energy:null,at:null})`);A.equal(b.run(`sleptOn('${key(-1)}')`),7.5);
// backups: a new one round trips, and one from before still has its hours
b.run('exportAll()');const c=app({});c.g.f=b.g.out;c.run('restore(f)');A.equal(c.run(`sleptOn('${key(-2)}')`),6);
const d=app({});d.g.f=JSON.stringify({version:2,days:[],body:{days:{[key(-1)]:{kg:80,sleep:7.5}}}});d.run('restore(f)');A.equal(d.run(`sleptOn('${key(-1)}')`),7.5);A(!('sleep' in JSON.parse(d.F.body).days[key(-1)]));
// the export has the nights, with times
const s=J(b.run('tables()')).find(x=>x.name==='Sleep');A(s.rows.some(r=>r[0]===key(-2)&&r[1]===6&&r[5]==='typed'));
// reading: only when allowed, only every ten minutes, a week first and then two days
const e=app({}),reads=[];let st='ask';e.g.NativeSleep={status:()=>st,ask(){},details(){},read:t=>reads.push(t)};e.g.NativeSleep.strict=()=>true;e.run('EXTRA.sleep=NativeSleep;syncSleep()');A.equal(reads.length,0);const state=(h=9)=>e.run(`sleepState(new Date(new Date().setHours(${h},0,0,0)))`),step=()=>e.run('settings.sleepStep');
A.equal(state(),'off');e.run('askUsage()');A.equal(step(),'asking');e.run('syncSleep()');A.equal(step(),'denied');A.equal(state(),'unfinished');e.run("askUsage('info')");
// Android can close the app while its settings are open
const e2=app(e.F);A.equal(e2.run('settings.sleepStep'),'unlocked');e.run('syncSleep()');A.equal(step(),'unlocked');e.run('askUsage()');
st='on';e.run('syncSleep();syncSleep()');A.equal(step(),'done');A.equal(reads.length,1);A.equal(reads[0],new Date(new Date().setHours(0,0,0,0)).setDate(new Date().getDate()-6));A.equal(state(),'waiting');A.equal(state(3),null,'nothing new in the middle of the night');
e.run("onSleep('[]')");e.run('syncSleep(Date.now()+11*6e4)');A.equal(reads.length,2);A(reads[1]>reads[0]);e.run('onSleep(null)');A.equal(e.run('readingScreen'),false);
e.run(`saveSettings({sleepSince:'${key(-3)}'});addNights({'${key(-1)}':{h:8,from:1,to:2,by:'phone'}})`);A.equal(state(),'missing');e.run(`addNights({'${key(0)}':{h:8,from:1,to:2,by:'phone'}})`);A.equal(state(),'phone');e.run(`editNight('${key(0)}',null)`);A.equal(state(),'removed');e.run(`editNight('${key(0)}',{h:8,from:1,to:28800001})`);A.equal(state(),'typed');
const e3=app(e.F);e3.run(`sleepLog={...sleepLog,nights:{},skip:{}};EXTRA.sleep={status:()=>'ask'}`);A.equal(e3.run('sleepState()'),'lost');
e.run("saveSettings({sleepFrom:'type'});syncSleep(Date.now()+9e9)");A.equal(reads.length,2,'off means off');
// a watch: allowed with nothing there, refused, and found without being asked
const w=app({});w.run("saveSettings({sleepStep:'watch'});healthSleep(true,[])");A.equal(w.run('settings.sleepFrom+settings.sleepStep'),'watchdone');const w2=app({});w2.run("saveSettings({sleepStep:'watch'});healthSleep(false)");A.equal(w2.run('settings.sleepFrom+settings.sleepStep'),'');
// a 2.29 backup in a new app: old hours become nights, a day with only hours isn't counted as a check-in again and again
{const old={app:'lungebox',version:2,goals:{energy_kcal:2800},settings:{goals:{energy_kcal:2800},rest:95,avoid:'nuts',model:'x',sleepSince:'2026-01-01'},profile:{age:24,height:178,weight:81,sex:'m'},body:{days:{[key(-1)]:{kg:80,sleep:7,at:1},[key(-2)]:{sleep:5,at:1}},skip:{}},workouts:[],days:[]};
const x=app({});x.g.t=JSON.stringify(old);A.match(x.run('restore(t)'),/1 check-in\. Also 2 nights of sleep/);A.equal(x.run(`sleptOn('${key(-2)}')`),5);A.match(x.run('restore(t)'),/already here/);A.equal(x.run('settings.rest'),95);A.equal(x.run('otherSettings(t)'),null,'nothing left to ask');
// one that was already set up keeps its own goals until you say
const y=app({});y.run("saveSettings({goals:{energy_kcal:2500}})");y.g.t=x.g.t;y.run('restore(t)');A.equal(y.run('settings.goals.energy_kcal'),2500);A.deepEqual(J(y.run('otherSettings(t).settings')),{avoid:'nuts',rest:95,goals:{energy_kcal:2800}});A.equal(y.run("otherSettings('nope')"),null);
// what the beta recorded comes home beside what's there
x.run(`editNight('${key(0)}',{h:8})`);x.run('exportAll()');y.g.t=x.g.out;A.match(y.run('restore(t)'),/1 night of sleep/);A.equal(y.run(`sleptOn('${key(0)}')`),8)}
// A fan that sweeps beats as slowly as breathing. It has to be found and taken out, real breathing has to be left alone, and a night that's heard in part has to show that part.
{const f={Float32Array,Uint8Array,Int8Array,Math,atob,EXTRA:{},MINUTE:6e4,HOUR:36e5,isObj:Boolean,storedNum:x=>x};const V=require('vm'),F=require('fs'),Z=require('assert');V.createContext(f);
V.runInContext(['stages','stages-net','record'].map(n=>F.readFileSync(__dirname+'/../core/'+n+'.js','utf8')).join('\n').replace(/'use strict';/g,'')+';globalThis.go=b=>readNight(b,STAGE_NET);globalThis.tot=lineTotals;globalThis.most=mostHeard;globalThis.bre=breathHeard',f);
let z=7;const r=()=>(z=z*16807%2147483647)/2147483647,night=(hours,fan,air)=>{let ph=0,slow=0;return Uint8Array.from({length:hours*36000},(_,i)=>{if(i%40===0)slow=slow*.97+(r()-.5)*.35;ph+=.1/(4*(1+slow*.25));return Math.round((45+fan(i)*Math.sin(i/56*6.2832)+air(i)*Math.max(0,Math.sin(ph*6.2832))+(r()+r()+r()-1.5)*2)*2)+2})};
const all=()=>1,none=()=>0,h=x=>x*36000;
const onlyFan=f.go(night(6,all,none));Z.equal(onlyFan.line,'','a fan is not breathing');Z.ok(onlyFan.fan.length===1&&onlyFan.fan[0][0]===0&&onlyFan.fan[0][1]>=350,'the fan is named: '+JSON.stringify(onlyFan.fan));
const only=f.go(night(6,none,()=>5));Z.ok(only.line&&f.most(only)&&only.fan.length===0,'breathing is not a fan: '+JSON.stringify(only));
const part=f.go(night(6,i=>i<h(3)?1:0,i=>i<h(3.2)?0:5)),t=f.tot(part.line);Z.ok(part.line&&!f.most(part)&&t.x>150&&t.x<220,'the part that was heard: '+part.line);Z.ok(part.fan.length===1&&Math.abs(part.fan[0][1]-180)<=15,JSON.stringify(part.fan));
Z.equal(f.go(night(6,none,none)).line,'','noise alone shows nothing');}
console.log('sleep ok');
