// History: every workout's records in one pass match the slow way, standing PRs point at the right set, and fixing or deleting a set updates everything.
const A=require('assert'),fs=require('fs'),vm=require('vm'),D=864e5,now=Date.now();
const src=fs.readFileSync(__dirname+'/core.js','utf8'),{app}=eval('(()=>{const R=__dirname+"/../core/";'+src.slice(src.indexOf('const key='),src.indexOf('const tick'))+';return{app}})()');
const J=x=>JSON.parse(JSON.stringify(x)),set=(kg,reps,o={})=>({type:'normal',kg,reps,secs:null,km:null,rpe:null,done:1,...o}),wk=(id,ago,lifts,o={})=>({id,start:now-ago*D,end:now-ago*D+36e5,from:'forkcast',title:id,blocks:lifts.map(([ex,...sets],n)=>({id:'b'+n,ex,ss:'',sets})),...o});
const load=l=>{const a=app();a.g.L=l;a.run('gear.since=0;training={...training,list:L}');return a};
const B='Bench Press (Barbell)',P='Pull Up',H='Assisted Pull Up (Machine)',K='Plank';
// one pass gives what records() gives workout by workout
{let r=7;const rnd=n=>(r=r*16807%2147483647)%n,l=[];for(let i=0;i<120;i++)l.push(wk('w'+i,130-i,[B,P,H,K].filter(()=>rnd(3)).map(ex=>[ex,...Array.from({length:1+rnd(4)},()=>ex===K?set(null,null,{secs:20+rnd(60)}):set(ex===P?(rnd(2)?null:rnd(4)*5):20+rnd(30)*2.5,rnd(16),{type:['normal','normal','warmup','drop'][rnd(4)]}))])));
 const a=load(l);A(a.run(`assisted('${H}')`));const fast=J(a.run('prs().made')),slow=J(a.run('Object.fromEntries(L.map((w,i)=>[w.id,records(w,L.slice(0,i))]))'));A.deepEqual(fast,slow);A(Object.values(slow).flat().length>20);
 A(new Set(Object.values(slow).flat().map(x=>x.kind)).size>=6);}
// standing PRs: the heaviest, the best estimated max, and one row when it's the same set. Warm-ups and missed sets never count, ties stay with the first
{const a=load([wk('a',30,[[B,set(200,5,{type:'warmup'}),set(100,1),set(90,8)]]),wk('b',20,[[B,set(150,0),set(100,1),set(90,8)]]),wk('c',10,[[P,set(null,12),set(20,5)]])]),b=J(a.run('prs().best'));
 A.deepEqual(b.map(x=>x.ex),[P,B]);const [h,e]=b[1].rows;A.deepEqual([h.w.id,h.at,h.kinds],['a',[0,1],['weight']]);A.deepEqual([e.w.id,e.at,e.kinds],['a',[0,2],['e1rm']]);
 A.deepEqual(b[0].rows.map(x=>x.kinds),[['weight','e1rm'],['reps']]);}
// imported workouts have PRs too, though none were ever saved on them
{const imp=(id,ago,kg)=>({id,start:now-ago*D,end:now-ago*D+36e5,from:'hevy',type:'strength',title:id,learn:true,sets:[{ex:B,kg,reps:5,warm:false}]}),a=load([imp('a',9,80),imp('b',5,85)]);A.equal(a.run('prsIn(training.list[1]).length')>0,true);A.deepEqual(J(a.run('[...prSets(training.list[1],blocksOf(training.list[1])[0])]')),[0]);
 // fixing one keeps the rest of it, and it's then ours
 A.equal(a.run('fixSet("b",[0,0],{kg:75,reps:5})'),'fixed');const w=J(a.run('training.list[1]'));A.equal(w.blocks[0].sets[0].kg,75);A.equal(w.sets,undefined);A.equal(w.title,'b');A.equal(a.run('prs().best[0].rows[0].w.id'),'a');A.equal(a.run('prsIn(training.list[1]).length'),0);}
// a slip of the thumb: found, fixed, and later workouts get their records back
{const l=()=>[wk('a',30,[[B,set(80,5)]]),wk('b',20,[[B,set(800,5),set(80,6)],[P,set(null,8)]]),wk('c',10,[[B,set(85,5)]])];let a=load(l());A.equal(a.run('prsIn(training.list[2]).length'),0);
 const s=J(a.run('whereSet(L[1].blocks[0].ex,L[1].start,flatSets(L[1])[0])'));A.deepEqual(s,{id:'b',at:[0,0]});
 A.equal(a.run('fixSet("b",[0,0],{kg:80})'),'fixed');A(a.run('training.list[2].records.length')>0);A.equal(a.run('prs().best.find(x=>x.ex===L[0].blocks[0].ex).rows[0].w.id'),'c');A.equal(a.run('whereSet(L[1].blocks[0].ex,L[1].start,flatSets(L[1])[0])'),null);
 // deleting: the set, then its exercise, then the whole workout
 a=load(l());A.equal(a.run('fixSet("b",[0,0],null)'),'fixed');A.equal(a.run('training.list[1].blocks[0].sets.length'),1);A.equal(a.run('fixSet("b",[0,0],null)'),'fixed');A.equal(a.run('training.list[1].blocks.length'),1);A.equal(a.run('fixSet("b",[0,0],null)'),'gone');A.equal(a.run('training.list.length'),2);
 // not under an edit that's open, and not a set that isn't there
 a=load(l());a.run('editWorkout(training.list[1])');A.equal(a.run('fixSet("b",[0,0],null)'),'');A.equal(a.run('fixSet("a",[0,9],null)'),'');}
// quick with years of training
{const l=[];for(let n=0;n<1000;n++)l.push(wk('w'+n,2000-n*2,[B,P,H,K,'Squat (Barbell)'].map((ex,i)=>[ex,...[1,2,3,4].map(k=>set(40+n%60+k,5+k))])));const a=load(l),t=Date.now();a.run('prs()');const ms=Date.now()-t;console.log(ms+' ms for 1000 workouts');A(ms<1500,ms+' ms');}
console.log('history ok');
