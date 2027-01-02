// Recorded nights: the app's own network against the one it was trained as, made-up rooms, and what happens to a night from start to morning.
const A=require('assert'),fs=require('fs');
const {app,key}=require('./app.js'),J=x=>JSON.parse(JSON.stringify(x));
const a=app({}),C=JSON.parse(fs.readFileSync(__dirname+'/stages.json'));a.g.C=C;
// the same sums as PyTorch, on half an hour from someone it never saw
const p=J(a.run('Array.from(stageChances(STAGE_NET,{n:C.x.length/FEATURES,x:C.x,wave:C.wave},C.moved))'));A.equal(p.length,C.chances.length);C.chances.forEach((v,k)=>A(Math.abs(v-p[k])<.002,[k,v,p[k]]));
// made-up rooms, the same every run
let seed=1;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,bell=()=>Math.sqrt(-2*Math.log(1-rnd()*.999))*Math.cos(6.283*rnd());
const room=(hours,f)=>Uint8Array.from({length:hours*36000},(_,k)=>f(k));
const quiet=()=>Math.round((30+bell()*.7)*2)+2;let ph=0;const breath=()=>{ph+=.1/(3.8+bell()*.3);return Math.round((30+4*Math.max(0,Math.sin(ph*6.283))+bell()*.7)*2)+2};
const read=b=>{a.g.b=b;return J(a.run('readNight(b,STAGE_NET)'))};
let n=read(room(5,quiet));A.equal(n.line,'');A.equal(n.say,'noise');A.equal(n.h,5);
n=read(room(5,()=>1));A.equal(n.say,'mic');n=read(room(2,breath));A.equal(n.say,'short');n=read(new Uint8Array(0));A.equal(n.line,'');
const night=room(7,breath);for(let k=72000;k<72000+12*600;k++)night[k]=0;n=read(night);A(n.line,'steady breathing gives stages');
const tot=J(a.run(`lineTotals('${n.line}')`));A.equal(Object.values(tot).reduce((s,v)=>s+v,0),420,'every minute is somewhere');A(tot.x>=9&&tot.x<=40,['the gap is blank',tot]);
let past=0;for(const[c,m]of J(a.run(`lineParts('${n.line}')`))){if(past<=125&&past+m>=127)A.equal(c,'x');past+=m}
const n0=n;
// flickers go, short wakings stay, blanks are never filled in
A.equal(a.run(`packLine(evenOut('l'.repeat(20)+'d'+'l'.repeat(20)+'aa'+'l'.repeat(20)+'x'+'d'.repeat(9)))`),'l41a2l20x1d9');A.equal(a.run(`okLine('l12<b>')`),false);
// movement: out of the recorder's own file, and into numbers for each half minute
const file=(loud,moves)=>{const h=Buffer.alloc(20);h.write('LBN3');[loud.length,0,moves.length*2,0].forEach((v,i)=>h.writeInt32BE(v,4+i*4));return Buffer.concat([h,Buffer.from(loud),Buffer.from(moves.buffer)])};
const still=(hours,at)=>{const m=new Int16Array(hours*108000);for(let i=0;i<m.length;i++)m[i]=Math.round(bell()*3);for(const k of at)for(let i=k*900;i<k*900+150;i++)m[i]=Math.round(bell()*200);return m};
const turns=[];for(let k=5;k<7*120;k+=17+k%23)turns.push(k);const mv=still(7,turns);a.g.f=file(night,mv).toString('base64');A.deepEqual(J(a.run('Array.from(movesOf(f).subarray(0,9))')),[...mv.subarray(0,9)]);A.equal(a.run("movesOf(btoa('old numbers'))"),null);
const mo=J(a.run('Array.from(movedOf(movesOf(f),840))'));A.equal(mo.length,4200);A(mo[5*5]>.5&&mo[6*5]===0&&mo[6*5+2]<.1&&mo[7*5+4]===1,mo.slice(25,40));
a.g.f=file(night,still(7,[])).toString('base64');A.equal(a.run('movedOf(movesOf(f),840)'),null,'a phone on a table feels nothing');
a.g.f=file(night,mv).toString('base64');a.g.b=room(7,quiet);n=J(a.run('readNight(b,STAGE_NET,movesOf(f))'));for(const[,m]of J(a.run(`lineParts('${n.line||'x420'}')`)))A(m>0);A.equal(J(a.run('readNight(b,STAGE_NET)')).line,'','movement is what made the difference');
// from start to morning, with a pretend recorder
const at=(d,h,m=0)=>new Date(2026,11,d,h,m).getTime();
const phone=(st,bytes)=>{const g={NativeRecorder:{status:()=>'on',ask(){},start(){g.started=1;return true},state:()=>JSON.stringify(st),stop(end,why){Object.assign(st,{end,why,running:false})},drop(){},read:()=>Buffer.from(bytes).toString('base64'),listen(){},level:()=>-1}};return g};
const b=app({});b.g.rec=phone({start:at(27,23),end:at(28,6),why:'you'},night).NativeRecorder;b.run('EXTRA.recorder=rec');
const k=b.run('keepNight(recorderState())');A.equal(k,'2026-12-28');let s=J(b.run('sleepLog.nights'))[k];A.equal(s.by,'sound');A(s.h>5&&s.h<=7,s.h);n=n0;A.equal(s.sound.line,n.line);A(JSON.stringify(s).length<2500,'small enough to keep for years');
A.equal(JSON.parse(b.F.sleep).nights[k].sound.line,n.line);A.deepEqual(J(app(b.F).run('sleepLog.nights'))[k],s,'the same after a restart');
// a new version reads the last night again, and says so only if it came out differently
b.g.setTimeout=f=>f();b.g.said=[];b.run("notice=t=>said.push(t)");b.run("sleepLog.nights['"+k+"'].sound.line='l420';settings={...settings,recRule:1};syncRecorder()");A.equal(J(b.run('sleepLog.nights'))[k].sound.line,n0.line);A.equal(b.g.said.length,1);b.run('settings={...settings,recRule:1};syncRecorder()');A.equal(b.g.said.length,1);
// a watch's times win and the stages stay; the screen log never wins; your own times win over all of it and keep the stages too
b.g.x={[k]:{h:5,from:1,to:2,by:'phone'}};b.run('addNights(x)');A.equal(b.run(`sleptOn('${k}')`),s.h);b.g.x={[k]:{h:6.1,from:1,to:2,by:'health'}};b.run('addNights(x)');let w=J(b.run('sleepLog.nights'))[k];A.equal(w.h,6.1);A.equal(w.sound.line,n.line);
b.run(`editNight('${k}',{h:6.5,from:${at(27,23)},to:${at(28,5,30)}})`);w=J(b.run('sleepLog.nights'))[k];A.equal(w.by,'you');A.equal(w.sound.line,n.line);
// stopped by mistake at 3 and started again: one night, awake in between
const two=(x,y)=>{b.g.p=x;b.g.q=y;return J(b.run('joinNights(p,q)'))},part=(f,t,line)=>({h:(t-f)/36e5,from:f,to:t,by:'sound',sound:{at:f,end:t,line,why:'you',say:line?'':'short'}});
let o=two(part(at(27,23),at(28,3),'l240'),part(at(28,3,20),at(28,6),''));A.equal(o.sound.line,'l240a20x160');A.equal(o.h,6.67);A.equal(o.from,at(27,23));A.equal(o.to,at(28,6));
// a nap in the day isn't the night, nor is ten minutes
for(const[f,t]of[[at(28,14),at(28,15,30)],[at(27,23),at(27,23,10)]]){const c=app({});c.g.rec=phone({start:f,end:t,why:'you'},night).NativeRecorder;c.run('EXTRA.recorder=rec');A.equal(c.run('keepNight(recorderState())'),null);A.deepEqual(J(c.run('sleepLog.nights')),{})}
// cut short: carries on in the night, ends in the morning, and then takes its wake time from the screen log
for(const[h,go]of[[2,1],[8,0]]){const c=app({}),st={start:at(27,23),end:0,why:'',running:false,last:at(28,1)},f=phone(st,night);c.g.rec=f.NativeRecorder;c.run('EXTRA.recorder=rec');c.run(`syncRecorder(${at(28,h)})`);A.equal(!!f.started,!!go);if(!go){A.equal(st.why,'lost');A.equal(st.end,at(28,1))}}
const c=app({});c.g.x={[k]:{...part(at(27,23),at(28,3),''),h:4}};c.g.x[k].sound.why='lost';c.run('addNights(x)');c.g.x={[k]:{h:7,from:at(27,22,50),to:at(28,6),by:'phone'}};c.run('addNights(x)');c.run('addNights(x)');w=J(c.run('sleepLog.nights'))[k];A.equal(w.h,7);A.equal(w.to,at(28,6));A.equal(w.by,'sound');
// what other parts of the app see is hours, never stages
A(!JSON.stringify(J(b.run(`checkInBrief('${k}')`))).includes('l'+n.line.match(/l(\d+)/)[1]));A.equal(b.run('typeof bedtime()'),'boolean');
A.equal(b.run(`bedtime(new Date(2026,11,28,21))`),true);A.equal(b.run(`bedtime(new Date(2026,11,28,3))`),true);A.equal(b.run(`bedtime(new Date(2026,11,28,14))`),false);
// the alarm: the next time the clock says it, and what the phone is told
A.equal(b.run(`nextAt('06:30',${at(27,23)})`),at(28,6,30));A.equal(b.run(`nextAt('23:30',${at(27,23)})`),at(27,23,30));A.equal(b.run(`nextAt('06:30',${at(28,6,30)})`),at(29,6,30));
b.g.told=[];b.run("EXTRA.alarm={set:j=>{told.push(j);return true},state:()=>'{\"at\":5,\"next\":9}'};setAlarm(5);settings={...settings,alarmMode:'exact'};setAlarm(6);stopAlarm()");A.deepEqual(J(b.g.told).map(x=>x&&JSON.parse(x).window),[30,0,'']);A.equal(b.run('alarmSet()'),9);
console.log('stages ok');
