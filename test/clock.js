// 12 or 24-hour times: the phone's way unless one is picked, and typed times read either way.
const fs=require('fs'),vm=require('vm'),A=require('assert'),R=__dirname+'/../core/';
const FILES=['connector','nutrition','providers','stats','weight','carry','body','exercises','strength','reps','gear','clips','clip-match','moves','checks','newmove','workout','training','import','coach','xlsx','diary','stages','stages-net','record','sleep','sport','gym','logged','ranks','history','readout','report','place','next','glance','tips','data','backup'];
function app(settings={},phone=null,lang='en-AU'){
  const F={settings:JSON.stringify(settings)},told=[],g={console,URL,TextEncoder,TextDecoder,btoa,atob,Date,Math,JSON,setTimeout,Promise};g.window=g;
  g.Intl={...Intl,DateTimeFormat:function(l,o){return new Intl.DateTimeFormat(l||lang,o)}};
  g.Native={read:n=>F[n]??null,write:(n,j)=>(F[n]=j,true),list:()=>JSON.stringify(Object.keys(F)),hasKey:()=>false,setKey:()=>true,api(){},takeQueue:()=>'[]',hasPhoto:()=>true,deletePhoto(){},tab:()=>'eat',tabBar(){},lit(){},go(){},ask(){},dictate(){},backup(){},exportFile(){},restore(){},locate(){},compose(){},country:()=>'AU',crash:()=>null,wipe(){},workout(){},assist(){},matches(){},used(){}};
  if(phone)g.NativeClock={is24:()=>phone.h24,set:x=>told.push(x),pick(){}};
  vm.createContext(g);for(const f of FILES)vm.runInContext(fs.readFileSync(R+f+'.js','utf8').replace(/^if \(typeof module !== 'undefined'\) module.exports = [^\n]*(\n(?:else ))?/gm,''),g);
  return {told,F,run:c=>vm.runInContext(c,g)};
}
const all=a=>['00:05','07:00','12:00','18:05'].map(t=>a.run(`clock('${t}')`)),H12=['12:05 am','7:00 am','12:00 pm','6:05 pm'],H24=['00:05','07:00','12:00','18:05'];
// the phone decides, and a change to it shows the next time the app draws
const p={h24:true},a=app({},p);A.deepEqual(all(a),H24);A.equal(a.run('clockHour(18)'),'18:00');p.h24=false;a.run('readClock()');A.deepEqual(all(a),H12);A.equal(a.run('clockHour(18)'),'6 pm');
// unless one is picked, which the alarm and notifications are told once
a.run("saveSettings({clock:'24'});readClock();readClock()");A.deepEqual(all(a),H24);A.deepEqual(a.told,['','24']);A.equal(JSON.parse(a.F.settings).clock,'24');
A.deepEqual(all(app({clock:'12'},{h24:true})),H12);
// a browser goes by its language
A.deepEqual(all(app({},null,'en-AU')),H12);A.deepEqual(all(app({},null,'de-DE')),H24);A.deepEqual(all(app({clock:'12'},null,'de-DE')),H12);
// the AI is given 24-hour times, and asked to write them the person's way
A.match(a.run("snapshot('how am I going?')"),/write it like 18:05/);a.run("saveSettings({clock:'12'})");A.match(a.run("snapshot('how am I going?')"),/write it like 6:05 pm/);A.match(a.run('todayStatus().writing_times'),/6:05 pm/);
// typed times
const read=(x,t,was='')=>x.run(`typedTime(${JSON.stringify(t)},'${was}')`),h12=app({clock:'12'}),h24=app({clock:'24'});
for(const[t,was,w]of[['6:45 pm','','18:45'],['6:45PM','','18:45'],['6.45 p.m.','','18:45'],['12 am','','00:00'],['12:30 pm','','12:30'],['7','07:00','07:00'],['9:30','21:00','21:30'],['12:15','21:00','12:15'],['12:15','07:00','00:15'],['18:05','07:00','18:05'],['06:45','21:00','06:45'],['645 pm','','18:45'],['13 pm','','' ],['25:00','',''],['7:75','',''],['soon','',''],['','07:00','']])A.equal(read(h12,t,was),w,t);
for(const[t,was,w]of[['6:45','21:00','06:45'],['1845','','18:45'],['0:05','','00:05'],['6:45 pm','','18:45'],['24:00','','']])A.equal(read(h24,t,was),w,t);
console.log('clock ok');
