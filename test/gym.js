// Equipment, typed exercises, stickers, importing from any app, and suggestions, with no screen.
const A=require('assert'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');const R=__dirname+'/../core/';
const {app,key}=eval('(()=>{'+src.slice(i,j)+';return{app,key}})()'),tick=(n=5)=>new Promise(r=>setTimeout(r,n)),J=x=>JSON.parse(JSON.stringify(x)),D=864e5;
const answer=async(a,o)=>{a.g.r=JSON.stringify({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(o)}]});a.run(`onApi('${a.calls.at(-1)[0]}',200,r)`);await tick()};
(async()=>{
 // ---- blank start: old routines and exercises are set aside, old workouts stay in the feed but teach nothing
 const old={routines:JSON.stringify({list:[{id:'r',name:'Push',blocks:[]}]}),exercises:JSON.stringify({list:[{name:'Mine',muscle:'Chest',equip:'Machine',kind:'w',more:[]}]}),workouts:JSON.stringify({list:[{id:'o',start:Date.now()-9*D,end:Date.now()-9*D+36e5,title:'Old',type:'strength',from:'forkcast',blocks:[{id:'b',ex:'Leg Extension (Machine)',sets:[{type:'normal',kg:50,reps:10}]}]}]})};
 const a=app(old);A.equal(a.run('routines.list.length'),0);A.equal(a.run('allExercises().length'),0);A.equal(JSON.parse(a.F['before-gear']).routines[0].name,'Push');A.equal(a.run('training.list.length'),1);A.equal(a.run('tracked().length'),0);
 A.equal(app(a.F).run('gear.since'),a.run('gear.since'),'only ever starts blank once');

 // ---- typed exercises find their match with no AI
 for(const[t,want]of[['incline db press','Incline Bench Press (Dumbbell)'],['rdl','Romanian Deadlift (Barbell)'],['Barbell Row','Bent Over Row (Barbell)'],['Upright Barbell Row','Upright Row (Barbell)'],['Back Squat','Squat (Barbell)'],['V-Bar Push Down','Triceps Pushdown'],['Triceps Pushdown (Cable - Straight Bar)','Triceps Pushdown'],['Pec Deck','Chest Fly (Machine)'],['dumbell rows','Dumbbell Row'],['skull crushers','Skullcrusher (Barbell)'],['lat pulldown','Lat Pulldown (Cable)'],['leg extention','Leg Extension (Machine)'],['side raises','Lateral Raise (Dumbbell)'],['tricep pushdown','Triceps Pushdown'],['pullups','Pull Up'],['bench press','Bench Press (Barbell)'],['cable fly','Cable Fly Crossovers'],['ohp','Overhead Press (Barbell)'],['hamstring curl','Lying Leg Curl (Machine)'],['bulgarian split squats','Bulgarian Split Squat'],['bicep curls','Bicep Curl (Barbell)']]){a.g.t=t;const m=J(a.run('matchText(t).map(e=>e.name)'));A.equal(m[0],want,`${t}: ${m}`)}
 for(const t of['zercher carry thing','','underwater basket']){a.g.t=t;A.equal(a.run('matchText(t).length'),0,t)}

 // ---- a sticker: one request, then the library decides the muscles
 a.run("startWorkout(null);snapMachine()");A.equal(a.g.composed[4],'Next');const tag=a.g.composed[2],photo='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';let n=a.calls.length;
 a.g.q=[{photos:[photo],note:'',ask:false,at:Date.now(),tag}];a.run('onQueue()');await tick();A.equal(a.calls.length,n+1);A.match(JSON.stringify(a.calls.at(-1)[1].body),new RegExp(photo));A(!a.F[key(0)],'a machine is not a meal');
 await answer(a,{clear:true,name:'Leg Extension',brand:'Matrix',model:'G3-S71',library:'Leg Extension (Machine)',equipment:'Machine',logged_as:'weight and reps',main_muscles:['Glutes'],helping_muscles:[],weight_step_kg:null});
 let p=J(a.run('gear.pending[0]'));A.equal(p.status,'read');A.deepEqual(p.read.main,['Quads'],'library beats the AI on muscles');A.equal(p.live,true);
 a.g.p=p;A.equal(a.run("addGear({...p.read,photo:p.photos[0],gym:'Goodlife',by:'photo'})"),'Leg Extension (Machine)');a.run("dropPending(p.id,p.photos[0])");A.equal(a.run('gear.pending.length'),0);
 A.equal(a.run("addGear({...p.read,gym:'Snap'})"),'Leg Extension (Machine), Matrix');A.equal(a.run("addGear({...p.read,gym:'Snap'})"),'Leg Extension (Machine), Snap');A.equal(a.run("addGear({...p.read,gym:'Snap'})"),'Leg Extension (Machine) 2');A.equal(a.run('gear.gyms.length'),2);
 a.run("removeGear(gear.list[3].id);removeGear(gear.list[2].id)");
 A.equal(a.run("addGear({...fromLibrary(LIBRARY.find(e=>e.name==='Bench Press (Dumbbell)')),gym:'Snap'})"),'Bench Press (Dumbbell)');A.equal(a.run("gearOf('Bench Press (Dumbbell)').gym"),null,'dumbbells are the same everywhere');
 A.deepEqual(J(a.run("startMap(['Chest'],['Triceps','Shoulders'])")),{Chest:.625,Triceps:.187,Shoulders:.187});

 // ---- suggestions: careful first, then your own sets take over within the session
 a.run("saveProfile({sex:'m',weight:80,height:180,age:24});saveActive({...active,blocks:[newBlock('Leg Extension (Machine)')]})");
 const adv=()=>J(a.run('adviceFor(active.blocks[0])')),one=adv();A(one.kg>=10&&one.kg<=30&&one.kg%5===0,JSON.stringify(one));A.equal(one.before,0);
 a.run('logSet(0,0)');{const q=adv();A(q.kg<=one.kg+5&&q.reps>=7,'one unanswered set is no reason for a big jump: '+JSON.stringify(q))}A.equal(a.run('asksLeft(active.blocks[0],0)'),true);A.deepEqual(J(a.run('active.blocks[0].sets[0].sug.kg')),one.kg);a.run('setSet(0,0,{left:12})');A.equal(a.run('asksLeft(active.blocks[0],0)'),false);
 const two=adv();A(two.kg>one.kg,'an easy set moves the next one up');a.run('logSet(0,1);setSet(0,1,{left:5});logSet(0,2);setSet(0,2,{left:2})');A(adv().sd<one.sd/2,'three sets set the factor');
 const w=JSON.parse(a.g.wo);A(w);const id=a.run('finishWorkout(false)');await tick(50);A.equal(a.run('tracked().length'),1);A.equal(JSON.parse(a.F.workouts).list.at(-1).blocks[0].sets[1].left,5);
 // the same kind of machine at another gym starts from what this one taught
 a.run("startWorkout(null);saveActive({...active,blocks:[newBlock('Leg Extension (Machine), Matrix')]})");const other=adv();A(other.sd<one.sd*.7&&other.before===0,`${other.sd} vs ${one.sd}`);a.run('discardWorkout()');
 // renaming carries history, and the same input gives the same answer
 a.run("editGear(gear.list[0].id,{name:'Leg Ext'})");A.equal(a.run("exerciseHistory(tracked(),'Leg Ext').length"),1);const b2=app(a.F);A.equal(b2.run("strengthHistory().at(-1).by[0].index"),a.run("strengthHistory().at(-1).by[0].index"));
 // backup and Excel
 a.run('exportAll();exportXlsx()');const z=app();z.g.t=a.g.out;z.run('restore(t)');A.equal(z.run('gear.list.length'),3);A.equal(z.run('tracked().length'),1);const T=J(a.run('tables()'));for(const s of['Equipment','Muscle maps','Strength'])A(T.find(x=>x.name===s).rows.length,s);for(const s of T)for(const r of s.rows)A.equal(r.length,s.cols.length,s.name);

 // ---- which gym: off by default, learns a spot when you name it, recognises it later, never overrules you
 const h=app();const here=(lat,lon,acc=20)=>{h.g.j=JSON.stringify({lat,lon,acc});h.run("onPlace('ok',j)")};h.run('startWorkout(null)');A.equal(h.g.located,undefined,'no location unless turned on');h.run("discardWorkout();saveSettings({locate:true});startWorkout(null)");A.equal(h.g.located,1);
 here(-27.4698,153.0251);A.equal(h.run('active.gym'),null);h.run("pickGym(gymNamed('Goodlife'))");A.deepEqual(J(h.run('gear.gyms[0].spot')),{lat:-27.4698,lon:153.0251});h.run('discardWorkout()');
 h.run('startWorkout(null)');here(-27.4801,153.0251);A.equal(h.run('active.gym'),null,'a kilometre away is somewhere else');h.run("addGear({...fromLibrary(LIBRARY.find(e=>e.name==='Leg Press (Machine)')),gym:'Snap'})");A.equal(h.run('gymName(active.gym)'),'Snap');A(h.run('!!gear.gyms[1].spot'));h.run('discardWorkout()');
 h.run('startWorkout(null)');A.equal(h.run('gymName(active.gym)'),'Snap','starts on the last one');here(-27.4699,153.0258);A.equal(h.run('gymName(active.gym)'),'Goodlife','70 m from the saved spot');h.run('pickGym(gear.gyms[1].id)');here(-27.4699,153.0258);A.equal(h.run('gymName(active.gym)'),'Snap','your choice stands');A.equal(h.run('gear.gyms[1].spot.lat'),-27.4801,'and does not move its spot');
 h.run("onPlace('denied',null)");A.match(h.run('placeNote'),/isn't allowed/);here(-27.4699,153.0258,2500);A.match(h.run('placeNote'),/rough/);
 // a machine from the other gym offers the one here, and the gym is saved with the workout but the spot isn't in anything for AI or Excel
 h.run("pickGym(gear.gyms[0].id);addGear({...fromLibrary(LIBRARY.find(e=>e.name==='Leg Press (Machine)')),gym:'Goodlife'})");A.equal(h.run("sameHere('Leg Press (Machine)').name"),'Leg Press (Machine), Goodlife');A.equal(h.run("sameHere('Leg Press (Machine), Goodlife')"),undefined);
 h.run("saveActive({...active,blocks:[newBlock('Leg Press (Machine), Goodlife')]});logSet(0,0);finishWorkout(false)");A.equal(h.run('gymName(training.list[0].gym)'),'Goodlife');A(!/27\.4|153\.0/.test(JSON.stringify(h.run('tables()'))));
 h.run('removeGym(gear.gyms[0].id)');A.equal(h.run('gear.list.length'),2);A.equal(h.run('gear.gyms.length'),1);

 // ---- RPE already says how many reps were left, so it's never asked twice, and it teaches the model the same thing
 const rp=app();const go=(rpe,after)=>{rp.run(`saveSettings({rpe:${rpe}});startWorkout(null)`);if(!rp.run('gear.list.length'))rp.run("addGear(fromLibrary(LIBRARY.find(e=>e.name==='Leg Press (Machine)')))");rp.run("saveActive({...active,blocks:[newBlock('Leg Press (Machine)')]});setSet(0,0,{kg:60,reps:10});logSet(0,0)");const q=rp.run('asksLeft(active.blocks[0],0)');rp.run(`setSet(0,0,${after})`);const k=rp.run('adviceFor(active.blocks[0]).max'),q2=rp.run('asksLeft(active.blocks[0],0)');rp.run('discardWorkout()');return[q,q2,k]};
 const byRpe=go(true,'{rpe:8}'),byLeft=go(false,'{left:2}');A.deepEqual(byRpe.slice(0,2),[false,false]);A.deepEqual(byLeft.slice(0,2),[true,false]);A.equal(byRpe[2],byLeft[2]);

 // outside a workout a gym's spot is only saved right after you ask to be located, so naming one at home doesn't save your home
 const o=app();o.g.j=JSON.stringify({lat:-27.5,lon:153,acc:20});o.run("locateGym();onPlace('ok',j);pickGym(gymNamed('A'))");A.equal(o.run('!!gear.gyms[0].spot'),false);o.run("locateGym(true);onPlace('ok',j);pickGym(gymNamed('B'))");A.equal(o.run('!!gear.gyms[1].spot'),true);

 // ---- importing: dates, numbers and odd shapes
 const at=(s,d)=>{a.g.t=s;a.g.d=!!d;const r=a.run('anyTime(t,d)');return isFinite(r.t)?new Date(r.t).toString().slice(4,21):null};
 A.equal(at('2026-03-04 17:05:00'),'Mar 04 2026 17:05');A.equal(at('03/04/2026',true),'Apr 03 2026 12:00');A.equal(at('03/04/2026'),'Mar 04 2026 12:00');A.equal(at('25/12/26 6:30 PM'),'Dec 25 2026 18:30');A.equal(at('4 Mar 2026, 07:10'),'Mar 04 2026 07:10');A.equal(at('March 4, 2026 7:10 AM'),'Mar 04 2026 07:10');A.equal(at('31/02/2026',true),null);A.equal(at('soon'),null);
 for(const[t,v]of[['82,5 kg',82.5],['1,250',1250],['',null],['-',null]]){a.g.t=t;A.equal(a.run('looseNum(t)'),v,t)}
 // a semicolon file in pounds from an unknown app, one row per exercise with a sets column
 const f=app();f.g.t='Datum;Uhrzeit;Uebung;Gewicht;Wdh;Saetze;Notiz\n03.04.2026;18:00;Bench Press;100;8;3;ok\n03.04.2026;18:20;Lat Pulldown;80,5;10;2;\n05.04.2026;18:00;Zottman Thing;20;12;1;\nkaputt;;Bench Press;1;1;1;';
 A.equal(f.run('startImport(t)'),true);await tick();const c=f.calls.at(-1)[1];A.match(JSON.stringify(c.body.messages),/Uebung/);
 const map={has_sets:true,app:'GymX',date:'Datum',time:'Uhrzeit',end:null,workout:null,exercise:'Uebung',weight:'Gewicht',weight_unit_column:null,weight_unit:'unknown',reps:'Wdh',sets:'Saetze',rpe:null,reps_left:null,seconds:null,distance:null,distance_unit:'unknown',set_type:'Made up',day_first:true};
 await answer(f,map);A.equal(f.run('incoming.status'),'unit','asks rather than guessing the unit');f.run("finishRead(incoming.table,incoming.map,'lb')");
 let L=J(f.run('incoming'));A.equal(L.unread,1);A.equal(L.list.length,2);A.equal(L.list[0].sets.length,5);A.equal(L.list[0].sets[0].kg,45.36);A.equal(new Date(L.list[0].start).toString().slice(4,21),'Apr 03 2026 18:00');
 A.match(f.run('saveImport(true)'),/Brought in 2 workouts\./);await tick(50);A.equal(f.run('tracked().length'),2);A.deepEqual(J(f.run("[gearOf('Bench Press').type,gearOf('Zottman Thing').type,modelled(gearOf('Zottman Thing'))]")),['Bench Press (Barbell)',null,false]);
 f.run("startWorkout(null);saveActive({...active,blocks:[newBlock('Bench Press')]})");const s=J(f.run('adviceFor(active.blocks[0])'));A(s.kg>=30&&s.kg<=42.5,'near the imported 45 kg, less eight months off: '+s.kg);f.run('discardWorkout()');
 // nested JSON, with a set list inside exercises inside workouts
 f.g.t=JSON.stringify({workouts:[{date:'2026-05-01T08:00:00',name:'A',exercises:[{name:'Squat',sets:[{weight:100,reps:5},{weight:105,reps:5}]}]}]});const tb=J(f.run('readTable(t)'));A.equal(tb.rows.length,2);A(tb.head.some(h=>/weight/.test(h))&&tb.head.some(h=>/reps/.test(h)),tb.head.join());
 f.run('startImport("just some words")');A.equal(f.run('incoming.status'),'failed');A.equal(f.run("startImport('{\"days\":[]}')"),false);
 // ---- files from known apps, and any with plain headings, are read with no AI at all
 {const k=app(),read=(t,unit)=>{k.g.t=t;k.run('incoming=null;startImport(t)');if(unit){A.equal(k.run('incoming.status'),'unit',t);k.run(`finishRead(incoming.table,incoming.map,'${unit}')`)}const r=J(k.run('incoming'));A.equal(r.status,'ready',t.slice(0,60)+' '+r.error);return r},sent=k.calls.length;
 const at=w=>new Date(w.start).toString().slice(4,21),mins=w=>(w.end-w.start)/6e4,brief=w=>w.sets.map(s=>[s.ex,s.kg,s.reps,s.type]);
 // Strong, in its three layouts: no unit, a unit on each row, and semicolons with rests as rows
 let r=read('Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n2026-07-24 10:37:18,"Legs, core",1h 9m,"Squat (Barbell)",W,135,5,0,0,,,\n2026-07-24 10:37:18,"Legs, core",1h 9m,"Squat (Barbell)",1,225,5,0,0,,,8.5\n2026-07-24 10:37:18,"Legs, core",1h 9m,Plank,1,0,0,0,60,,,\n2026-07-24 10:37:18,"Legs, core",1h 9m,Running,1,0,0,2,900,,,\n2026-07-24 18:00:00,"Legs, core",30m,"Squat (Barbell)",D,100,5,0,0,,,\n','lb');
 A.equal(r.app,'Strong');A.equal(r.unread,0);A.equal(r.list.length,2,'the same routine twice in a day is two workouts');A.equal(r.list[0].title,'Legs, core');A.equal(at(r.list[0]),'Jul 24 2026 10:37');A.deepEqual(r.list.map(mins),[69,30]);
 A.deepEqual(brief(r.list[0]).slice(0,2),[['Squat (Barbell)',61.23,5,'warmup'],['Squat (Barbell)',102.06,5,'normal']]);A.equal(r.list[0].sets[1].rpe,8.5);A.equal(r.list[0].sets[2].secs,60);A.equal(r.list[0].sets[2].reps,null);A(Math.abs(r.list[0].sets[3].km-3.219)<.001,'pounds go with miles');A.equal(r.list[1].sets[0].type,'drop');A(!('t' in r.list[0].sets[0])&&!('e' in r.list[0].sets[0]));
 r=read('Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration\n2026-07-30 16:49:28;"Arms";"Bench Press (Dumbbell)";1;14;kg;8;;;;0;"";"";44m\n2026-07-30 16:49:28;"Arms";"Bench Press (Dumbbell)";2;30;lbs;8;;;;0;;;44m\n');A.deepEqual(r.list[0].sets.map(s=>s.kg),[14,13.61]);A.equal(mins(r.list[0]),44);
 r=read('"Workout #";"Date";"Workout Name";"Duration (sec)";"Exercise Name";"Set Order";"Weight (kg)";"Reps";"RPE";"Distance (meters)";"Seconds";"Notes";"Workout Notes"\n"1";"2026-09-01 07:00:00";"Push";"3600";"Bench Press (Barbell)";"1";"82.5";"6";"";"";"";"";""\n"1";"2026-09-01 07:00:00";"Push";"3600";"Bench Press (Barbell)";"Rest Timer";"";"";"";"";"120";"";""\n"1";"2026-09-01 07:00:00";"Push";"3600";"Rowing";"1";"";"";"";"500";"110";"";""\n');
 A.equal(r.unread,0);A.deepEqual(brief(r.list[0])[0],['Bench Press (Barbell)',82.5,6,'normal']);A.equal(r.list[0].sets.length,2,'a rest is not a set');A.equal(r.list[0].sets[1].km,.5);A.equal(mins(r.list[0]),60);
 // FitNotes: one weight column or both, dates with no time, and Time is how long the set took
 r=read('Date,Exercise,Category,Weight (kgs),Reps,Distance,Distance Unit,Time,Comment\n2026-08-03,Flat Barbell Bench Press,Chest,45.0,12,,,,\n2026-08-03,Plank,Abs,,,,,0:01:30,\n2026-08-05,Rowing Machine,Cardio,,,2000,m,0:08:00,\n');A.equal(r.app,'FitNotes');A.equal(r.list.length,2);A(r.list[0].untimed);A.equal(r.list[0].sets[1].secs,90);A.equal(r.list[1].sets[0].km,2);
 r=read('Date,Exercise,Category,Weight (kg),Weight (lbs),Reps,Distance,Distance Unit,Time,Notes,Kind\n2026-08-03,Deadlift,Back,100,220.5,5,,,,,\n2026-08-03,Deadlift,Back,,225,5,,,,,\n');A.deepEqual(r.list[0].sets.map(s=>s.kg),[100,102.06]);
 r=read('Date,Exercise,Category,Weight (lbs),Reps,Distance,Distance Unit,Time,Comment\n2026-08-03,Deadlift,Back,225,5,,,,\n');A.equal(r.list[0].sets[0].kg,102.06);
 // Fitbod writes its times in UTC
 r=read('Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier\n2026-12-27 10:02:51 +0000,Dumbbell Bench Press,10,20,0,0,0,0,true,,2\n2026-12-27 10:02:51 +0000,Dumbbell Bench Press,8,30,0,0,0,0,false,,2\n');A.equal(r.app,'Fitbod');A.equal(r.list[0].start,Date.UTC(2026,11,27,10,2,51));A.deepEqual(brief(r.list[0]),[['Dumbbell Bench Press',20,10,'warmup'],['Dumbbell Bench Press',30,8,'normal']]);
 // StrongLifts has every set on one row, Jefit has them in one cell
 r=read('Date (yyyy/mm/dd),Workout,Workout Name,Body Weight (KG),Exercise,Set 1 (Reps),Set 1 (KG),Set 2 (Reps),Set 2 (KG),Set 3 (Reps),Set 3 (KG)\n2026/11/02,1,Workout A,80,Squat,5,60,5,60,4,60\n2026/11/02,1,Workout A,80,Bench Press,5,50,5,50,,\n');A.equal(r.app,'StrongLifts');A.equal(r.list.length,1);A.equal(r.list[0].title,'Workout A');A.deepEqual(brief(r.list[0]).map(x=>x.slice(0,3)),[['Squat',60,5],['Squat',60,5],['Squat',60,4],['Bench Press',50,5],['Bench Press',50,5]]);
 const jefit='### WORKOUT SESSIONS ###\n_id,starttime,endtime,total_time\n7,1782900000,1782903600,3600\n### EXERCISE LOGS ###\n_id,belongsession,ename,logs,mydate\n1,7,Barbell Bench Press,"60x10,62.5x8",2026-07-01\n2,7,Barbell Squat,"100x5,oops",2026-07-01\n';
 r=read(jefit,'kg');A.equal(r.app,'Jefit');A.equal(r.list.length,1);A.equal(r.list[0].start,1782900000000);A.deepEqual(brief(r.list[0]).map(x=>x.slice(0,3)),[['Barbell Bench Press',60,10],['Barbell Bench Press',62.5,8],['Barbell Squat',100,5]]);A.equal(r.unread,1);
 A.equal(read('### SETTING ###\n_id,mass\n1,lbs\n'+jefit).list[0].sets[0].kg,27.22);
 r=read('date,time,workout_name,workout_duration_min,exercise_name,exercise_category,exercise_display_name,exercise_order,superset,set_number,set_type,target_type,reps,weight,unit,duration_sec,rpe\n2026-09-26,18:30,Pull,50,Lat Pulldown,Back,Lat Pulldown,1,,1,warmup,reps,10,40,kg,,\n');A.equal(r.app,'LiftTrack');A.equal(at(r.list[0]),'Sep 26 2026 18:30');A.equal(mins(r.list[0]),50);A.equal(r.list[0].sets[0].type,'warmup');
 // no app at all, just plain headings
 r=read('Exercise,Date,Weight (lb),Reps,Set\nBench Press,2026-05-01,135,8,1\n');A.equal(r.app,'');A.equal(r.list[0].sets[0].kg,61.23);read('Date,Exercise,Weight,Reps\n2026-05-01,Pull Up,0,8\n');A.equal(read('Date,Exercise,Weight,Reps\n2026-05-01,Squat,100,8\n','kg').list.length,1);
 A.equal(k.calls.length,sent,'nothing was sent');
 // a heading that could mean two things still goes to the AI
 for(const t of['Date,Exercise,Reps,Kg lifted\n2026-05-01,Squat,8,100\n','Date,Exercise,Weight,Reps,Time\n2026-05-01,Squat,100,8,90\n','Date,Exercise,Reps,Reps done\n2026-05-01,Squat,8,8\n','Date,Exercise,Weight,Target\n2026-05-01,Squat,100,8\n']){k.g.t=t;A.equal(k.run('knownFile(t)'),null,t)}
 // the same file twice, and the phone's own copy of a session, don't double up
 k.g.t='Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;Workout Duration\n2026-07-30 16:49:28;Arms;Squat (Barbell);1;14;kg;8;44m\n';k.run("training={list:[{id:'p',start:new Date(2026,6,30,16,50).getTime(),end:new Date(2026,6,30,17,30).getTime(),title:'x',type:'strength',from:'phone'}]};startImport(t)");k.run('saveImport(true)');k.run('startImport(t)');A.match(k.run('saveImport(true)'),/0 new/);A.deepEqual(J(k.run('training.list.map(w=>w.from)')),['import']);}
 // ---- reps left: more left is easier, and never a reason to come down
 {const m=app(),st=(model,kg,reps,lf)=>J(m.run(`steady({kg:${model},reps:10,low:${model},high:${model}},{kg:${kg},reps:${reps}},${lf},{lo:8,hi:12,rest:2,step:5})`));
 A.equal(st(10,15,8,3).kg,15,'3 left when aiming for 2 is easier, so the weight stays');A.equal(st(10,15,8,2).kg,15,'on target');A.equal(st(10,15,9,1).kg,15,'harder, but still in range');
 A.equal(st(5,15,8,0).kg,10,'short of the range with nothing left: one step down');A.equal(st(5,15,3,0).kg,5,'far short: as far as the model says');A.equal(st(10,15,6,null).kg,10,'unanswered and short');A.equal(st(10,15,8,null).kg,15,'unanswered and in range');
 A.equal(st(20,15,8,3).kg,15,'room, but add reps first');A.equal(st(30,15,12,4).kg,20,'top of the range with room: one step');A.equal(st(30,15,12,null).kg,20);A.equal(st(20,15,12,1).kg,15,'top of the range but hard');A.equal(st(30,15,12,8).kg,30,'very easy: the effort says jump');A.equal(st(10,15,12,8).kg,20,'very easy even if the model lags');
 for(const lf of[null,0,1,2,3,5,8,12])for(let reps=1;reps<=20;reps++)for(const model of[5,10,15,20,40]){const q=st(model,15,reps,lf),can=lf===null?reps:reps+lf-2;if(can>=8)A(q.kg>=15,`came down on an easy set ${[lf,reps,model]}`);if(lf!==null&&lf<2&&reps<12)A(q.kg<=15,`went up on a hard set ${[lf,reps,model]}`);if(lf===null||lf<5)A(q.kg<=20,`jumped ${[lf,reps,model]}`)}
 // the words match the direction on every branch
 const why=(kg,reps,left,at,extra='')=>{m.g.a={kg,lo:8,rest:2,here:true,was:{kg:15,reps,left,...JSON.parse(extra||'{}')},before:0,done:1};return m.run('adviceWhy({ex:"Chest Press (Machine)",sets:[{type:"normal",done:1,left:3}]},a)')};
 m.run("addGear(fromLibrary(LIBRARY.find(e=>e.name==='Chest Press (Machine)')))");
 A.match(why(20,12,4),/4 left on that set.*Time to go up/);A.match(why(10,5,0),/fell short of 8 reps.*come down/);A.match(why(10,8,0),/0 left.*harder than the 2 left.*Come down/);A.doesNotMatch(why(10,8,2),/harder/,'on target is never called harder');A.match(why(10,8,3),/well above.*Come down/);A.match(why(15,8,3),/3 left, so there's room/);A.match(why(15,8,1),/harder than the 2 left to aim for\. Stay here/);A.match(why(15,8,2),/right on target/);
 // and through the whole app: her sets, then the next suggestion
 m.run("startWorkout(null);saveActive({...active,blocks:[newBlock('Chest Press (Machine)')]});setSet(0,0,{kg:10,reps:12});logSet(0,0);setSet(0,0,{left:8});setSet(0,1,{kg:15,reps:8});logSet(0,1);setSet(0,1,{left:3})");
 let q=J(m.run('adviceFor(active.blocks[0])'));A.equal(q.kg,15,JSON.stringify(q));A.doesNotMatch(m.run('adviceWhy(active.blocks[0],adviceFor(active.blocks[0]))'),/harder|Come down/);
 // no flip-flop: suggested, done, and the next suggestion is the same weight
 m.run("finishWorkout(false)");await tick(50);m.run("startWorkout(null);saveActive({...active,blocks:[newBlock('Chest Press (Machine)')]})");const first=J(m.run('adviceFor(active.blocks[0])'));m.run('logSet(0,0)');const next=J(m.run('adviceFor(active.blocks[0])'));A.equal(next.kg,first.kg,JSON.stringify([first,next]));m.run('logSet(0,1)');A.equal(m.run('adviceFor(active.blocks[0]).kg'),first.kg);}

 // ---- first time: a short full-body session from what the gym has, no AI
 {const m=app(),plan=p=>J(m.run(`starterPlan(${JSON.stringify(p)})`));
 A.deepEqual(plan(['chest','pulldown','row','legpress','legcurl','shoulder']),['Chest Press (Machine)','Leg Press (Machine)','Lat Pulldown (Machine)','Seated Leg Curl (Machine)','Seated Row (Machine)','Shoulder Press (Machine Plates)']);
 const ids=['chest','legpress','pulldown','legcurl','row','shoulder','dumbbells'];for(let n=0;n<128;n++){const names=plan(ids.filter((_,i)=>n&1<<i));A(names.length>=5&&names.length<=6&&new Set(names).size===names.length,n+' '+names);for(const x of names)A(m.run(`LIBRARY.some(e=>e.name===${JSON.stringify(x)})`),x)}
 m.run("startStarter(['chest','legpress','dumbbells'])");const b=J(m.run('active.blocks'));A.equal(b.length,6);A(b.every(x=>x.sets.length===2&&x.starter&&x.lo===8&&x.hi===12));A.equal(m.run('gear.list.length'),6);A.equal(m.run("rangeFor(active.blocks[0].ex,active.blocks[0]).how"),'starter');
 const a1=J(m.run('adviceFor(active.blocks[0])'));A(a1.reps===10&&a1.kg>0&&a1.kg<=30,'starts light: '+JSON.stringify(a1));m.run('logSet(0,0)');A.equal(m.run('asksLeft(active.blocks[0],0)'),true);A.equal(m.run('adviceFor(active.blocks[0]).kg'),a1.kg);m.run('setSet(0,0,{left:8})');A.equal(m.run('adviceFor(active.blocks[0]).kg>'+a1.kg),true,'and the answer moves it');
 m.run("discardWorkout();startStarter(['chest'])");A.equal(m.run("gear.list.filter(g=>g.type==='Chest Press (Machine)').length"),1,'nothing is added twice');}

 // ---- set-up words read from a sticker are kept
 {const m=app();m.g.g=JSON;const read=async o=>{m.g.o=o;m.run("converse=async()=>({out:o})");return J(await m.run("readGear({photos:[]},'m')"))};
 const o={clear:true,name:'X',brand:'',model:'',library:'Chest Press (Machine)',equipment:'Machine',logged_as:'weight and reps',main_muscles:[],helping_muscles:[],weight_step_kg:null};
 A.equal((await read({...o,setup:' Seat so handles are at chest height. '})).setup,'Seat so handles are at chest height.');A(!('setup' in await read(o)));m.run("addGear({...fromLibrary(LIBRARY.find(e=>e.name==='Chest Press (Machine)')),setup:'Seat 4'})");A.equal(m.run('gear.list[0].setup'),'Seat 4');}

 // ---- the title printed on a machine beats the library exercise the AI picked
 {const m=app();m.g.g=JSON;const read=async o=>{m.g.o={clear:true,brand:'Panatta',model:'',equipment:'Machine',logged_as:'weight and reps',main_muscles:['Lats'],helping_muscles:[],weight_step_kg:null,...o};m.run("converse=async()=>({out:o})");return J(await m.run("readGear({photos:[]},'m')"))};
 let r=await read({printed:'PULLOVER MACHINE',name:'Chest Fly',library:'Chest Fly (Machine)'});A.equal(r.type,'Pullover (Machine)');A.deepEqual([r.main,r.help,r.brand],[['Lats'],['Chest'],'Panatta']);
 r=await read({printed:'REVERSE-HYPER ROW',name:'Chest Fly',library:'Chest Fly (Machine)'});A.notEqual(r.type,'Chest Fly (Machine)');
 r=await read({printed:'PULL-OVER',name:'Chest Fly',library:'Chest Fly (Machine)',equipment:'Kettlebell'});A.equal(r.type,null,'nothing in the library under that title');A.equal(r.name,'Pull-Over');A.deepEqual(r.main,['Lats']);
 // titles that say it another way, or name two exercises, keep the match
 for(const[t,l]of[['','Chest Fly (Machine)'],['PECTORAL','Chest Fly (Machine)'],['Rear Delt / Pec Fly','Chest Fly (Machine)'],['Leg Extension / Leg Curl','Seated Leg Curl (Machine)'],['PRONE CURL','Lying Leg Curl (Machine)'],['Triceps Press','Triceps Extension (Machine)'],['Triceps Press','Seated Dip Machine'],['Glute Press','Glute Kickback (Machine)'],['Calf Extension','Calf Press (Machine)'],['Pull-Down','Lat Pulldown (Machine)'],['Chin Dip Assist','Pull Up (Assisted)'],['Glute Bridge','Hip Thrust (Machine)'],['Vertical Traction','Lat Pulldown (Machine)'],['Low Row','Seated Row (Machine)']])A.equal((await read({printed:t,name:'X',library:l})).type,l,t);
 A.equal(m.run("matchText('pullover machine')[0].name"),'Pullover (Machine)');A.equal(m.run("matchText('assisted pull up')[0].name"),'Pull Up (Assisted)');A.equal(m.run("matchText('pull up')[0].name"),'Pull Up');A.equal(m.run("matchText('back extension')[0].name"),'Back Extension (Hyperextension)');
 A.equal(m.run("modelled({...fromLibrary(LIBRARY.find(e=>e.name==='Pull Up (Assisted)')),start:{Lats:1}})"),false,'help is not load');}

 // ---- creatine is off until turned on, and stays on where it has been logged
 A.equal(app().run('settings.creatine'),0);A.equal(app({settings:'{"creatine":5}'}).run('settings.creatine'),0,'the old default, never used');
 {const day=JSON.stringify({date:key(-30),meals:[],creatine:5});A.equal(app({[key(-30)]:day}).run('settings.creatine'),5);A.equal(app({[key(-30)]:day,settings:'{"creatine":0}'}).run('settings.creatine'),0,'turned off stays off');A.equal(app({settings:'{"creatine":3}'}).run('settings.creatine'),3);A.equal(app({settings:'{"creatine":5,"creatineChosen":true}'}).run('settings.creatine'),5);}

 // ---- a slip of the thumb doesn't become the next suggestion, pounds get pound weights, and help is not weight
 {const lifter=(sets,o)=>{const p=app(o);p.run("addGear({name:'Bench',equip:'Barbell',kind:'w',main:['Chest'],help:['Triceps'],type:'Bench Press (Barbell)'});gear.since=0");p.g.S=sets;
    p.run("training={list:S.map((s,i)=>({id:'w'+i,start:Date.now()-s[0]*86400000,end:Date.now()-s[0]*86400000+36e5,from:'forkcast',title:'t',blocks:[{id:'b',ex:'Bench',ss:'',sets:s[1].map(x=>({...newSet(),kg:x[0],reps:x[1],done:1}))}]}))}");return p};
  const at=(ago,kg)=>[ago,[[kg,10],[kg,10],[kg,10]]],base=[at(12,60),at(9,60),at(6,60)],next=s=>J(lifter(s).run("nextTime('Bench')")),max=s=>lifter(s).run("Math.exp(capacity(brain().m,'Bench',{t:Date.now(),day:{},items:[]}).y)");
  const usual=next(base);for(const typo of[[[60,10],[600,10],[60,10]],[[60,10],[60,10],[600,10]]]){const s=[...base,[2,typo]];A(next(s).kg<=usual.kg+2.5,JSON.stringify(next(s)));A(max(s)<max(base)*1.05)}
  A(max([...base,[2,[[60,10],[60,10],[69,10]]]])>max(base),'a real best still counts');A(max([...base,at(2,90)])>max(base)*1.1,'and so does a jump that every set agrees on');
  const q=lifter(base);q.run("startWorkout(null);saveActive({...active,blocks:[newBlock('Bench')]});setSet(0,0,{kg:600,reps:10})");A.equal(q.run('slip(active.blocks[0],active.blocks[0].sets[0])'),60);
  q.run('setSet(0,0,{sure:true})');A.equal(q.run('slip(active.blocks[0],active.blocks[0].sets[0])'),null);q.run('setSet(0,0,{kg:70,sure:undefined})');A.equal(q.run('slip(active.blocks[0],active.blocks[0].sets[0])'),null);
  for(const[equip,gap]of[['Barbell',5],['Dumbbell',5],['Machine',10],['Cable',10]]){const p=app({settings:'{"lb":true}'});p.run(`addGear({name:'X',equip:'${equip}',kind:'w',main:['Chest'],help:[]});startWorkout(null);saveActive({...active,blocks:[newBlock('X')]})`);const lb=p.run('adviceFor(active.blocks[0]).kg')*2.20462;A(Math.abs(lb/gap-Math.round(lb/gap))<0.01,equip+' '+lb)}
  const h=app();h.run("addGear({name:'Pull Up (Assisted)',equip:'Machine',kind:'w',main:['Lats'],help:[]});gear.since=0");h.g.old=[{id:'o',start:1e12,end:1e12+1,from:'forkcast',blocks:[{ex:'Pull Up (Assisted)',sets:[{type:'normal',kg:40,reps:8}]}]}];
  const rec=(kg,reps)=>J(h.run(`records({blocks:[{ex:'Pull Up (Assisted)',sets:[{type:'normal',kg:${kg},reps:${reps}}]}]},old)`)).map(r=>r.kind);
  A.deepEqual(rec(50,8),[]);A.deepEqual(rec(35,8),['help']);A.deepEqual(rec(40,9),['helpreps']);A.equal(h.run('volume(old[0])'),0);A.equal(h.run("modelled(gearOf('Pull Up (Assisted)'))"),false);
  A.equal(h.run("suggest1({block:{sets:[{type:'normal',kg:40,reps:12}]}},{},findExercise('Pull Up (Assisted)')).kg"),35);
  A.equal(h.run("setText({kg:40,reps:8},'w',true)"),'40 kg help × 8');}
 // ---- history with RPE turns RPE on, once; finer steps are learned; close lifts set a sensible first weight; big lifts have their own muscle shares
 {const rows=['title,start_time,end_time,exercise_title,set_type,weight_kg,reps,rpe'];[[25,'01'],[27.5,'03'],[30,'05'],[27.5,'08']].forEach(([kg,d])=>rows.push(`Push,${d} Dec 2026 18:00,${d} Dec 2026 19:00,Triceps Rope Pushdown,normal,${kg},12,8`,`Push,${d} Dec 2026 18:00,${d} Dec 2026 19:00,Bench Press (Barbell),normal,87.5,8,8`));
  const r=app({});r.g.csv=rows.join('\n');r.run('startImport(csv)');A.match(r.run('saveImport(true)'),/RPE/);A.equal(r.run('settings.rpe'),true);
  r.run('saveSettings({rpe:false})');r.run('startImport(csv)');A(!/RPE/.test(r.run('saveImport(true)')));A.equal(r.run('settings.rpe'),false);
  const step=()=>r.run("stepOf(gearOf('Triceps Rope Pushdown'))");A.equal(step(),2.5);A.equal(r.run('gapIn([20,25])'),null);A.equal(r.run('gapIn([20,30,40])'),10);
  r.run("editGear(gearOf('Triceps Rope Pushdown').id,{step:5,stepSet:true})");A.equal(step(),5,'one you set stays');
  r.run("addGear(fromLibrary(LIBRARY.find(e=>e.name==='Incline Bench Press (Barbell)')));startWorkout(null);saveActive({...active,blocks:[newBlock('Incline Bench Press (Barbell)')]})");
  const a1=J(r.run('adviceFor(active.blocks[0])'));A.equal(a1.relative,'Bench Press (Barbell)');A(a1.kg>=52.5&&a1.kg<=70,`incline starts near but under bench, got ${a1.kg}`);
  A.deepEqual(J(r.run("startMap(['Lower back'],['Quads','Glutes','Hamstrings','Traps'],'Deadlift (Barbell)')")),{'Lower back':.3,Quads:.2,Glutes:.2,Hamstrings:.2,Traps:.1});
  for(const[n,m]of Object.entries(J(r.run('SHARES')))){r.g.n=n;const e=J(r.run('LIBRARY.find(e=>e.name===n)'));A.equal(Object.keys(m)[0],e.muscle,n);A.deepEqual(Object.keys(m).slice(1).sort(),[...e.more].sort(),n);A(Math.abs(Object.values(m).reduce((x,y)=>x+y,0)-1)<.001,n);A(Object.keys(m).every(g=>r.run(`GROUPS.includes('${g}')`)),n)}
  // equipment saved with the old flat map moves to the new one, unless its muscles were changed
  const item=(id,start)=>({id,name:id,type:'Deadlift (Barbell)',kind:'w',equip:'Barbell',gym:null,start,step:2.5,added:1}),u=app({gear:JSON.stringify({since:0,gyms:[],gym:null,pending:[],list:[item('a',{'Lower back':.526,Glutes:.158,Hamstrings:.158,Traps:.158}),item('b',{Glutes:1})]})});
  A.equal(u.run("gear.list[0].start.Quads"),.2);A.deepEqual(J(u.run('gear.list[1].start')),{Glutes:1});
  // a hip adduction machine added before glutes counted gets them, one set by hand doesn't
  const add=(id,start)=>({...item(id,start),type:'Hip Adduction (Machine)',equip:'Machine'}),v=app({gear:JSON.stringify({since:0,gyms:[],gym:null,pending:[],list:[add('a',{Adductors:1}),add('b',{Adductors:.5,Quads:.5})]})});
  A.deepEqual(J(v.run('gear.list.map(g=>g.start)')),[{Adductors:.77,Glutes:.23},{Adductors:.5,Quads:.5}]);
  r.run("addGear(fromLibrary(LIBRARY.find(e=>e.name==='Chest Fly (Machine)')));addGear(fromLibrary(LIBRARY.find(e=>e.name==='Chest Press (Machine)')))");
  A.deepEqual(J(r.run("['Triceps Rope Pushdown','Chest Fly (Machine)','Chest Press (Machine)','Incline Bench Press (Barbell)'].map(n=>likeness('Bench Press (Barbell)',n))")),[2,1,0,0]);
  A.deepEqual(J(r.run("['Chest Press (Machine)','Incline Bench Press (Barbell)','Lat Pulldown (Cable)','Deadlift (Barbell)'].map(movement)")),['press','press','pulldown','hinge']);}
 // ---- within a session, a suggestion never needs more than the best set today showed
 {const r=app({gear:JSON.stringify({since:0,gyms:[],gym:null,list:[],pending:[]})});r.run("addGear(fromLibrary(LIBRARY.find(e=>e.name==='Bench Press (Barbell)')))");
  r.run("for(const d of [12,9,6,3]){startWorkout(null);saveActive({...active,start:Date.now()-d*864e5,blocks:[{...newBlock('Bench Press (Barbell)'),sets:[0,1,2].map(()=>({...newSet(),kg:82.5,reps:8,done:Date.now()}))}]});finishWorkout(false)}");
  const after=(kg,reps,left)=>{r.g.s={kg,reps,...(left===undefined?{}:{left})};r.run("discardWorkout();startWorkout(null);saveActive({...active,blocks:[{...newBlock('Bench Press (Barbell)'),lo:7,hi:10,sets:[{...newSet(),...s,done:Date.now()},newSet(),newSet()]}]})");return J(r.run('adviceFor(active.blocks[0])'))};
  const e=(kg,reps)=>a.run(`liftOnce(${kg},${reps})`);
  let p=after(100,6);A(e(p.kg,p.reps)<=e(100,6)*1.001&&p.kg<100&&p.kg>=90&&p.reps>=7,`heavier, fewer reps: ${p.kg}x${p.reps}`);
  p=after(60,15);A(e(p.kg,p.reps)<=e(60,15)*1.001,`lighter, more reps: ${p.kg}x${p.reps}`);
  p=after(82.5,8,4);A(e(p.kg,p.reps+p.rest)<=e(82.5,12)*1.001&&p.kg>=82.5,`4 left never comes down: ${p.kg}x${p.reps}`);
  p=after(82.5,8);A.equal(p.kg,82.5,'a matched set keeps the weight');A(p.reps<=8);}
 // the model maths on simulated lifters
 const {lifter,S}=require('./strength.js');let me=0,rep=0;for(let k=1;k<=6;k++){const l=lifter(k,{weeks:20}),r=S.scoreModel(S.strengthNow(l.ex,{},l.hist).first);me+=r.model;rep+=r.repeat}A(me<rep*.9,`${me} vs ${rep}`);
 // it checks itself on sets with no effort logged too, unless there are enough with it. There it has to be 5% off as well, so keeping to the same weights doesn't turn it off
 {const quiet=l=>l.map(h=>({...h,items:h.items.map(i=>({...i,sets:i.sets.map(s=>({...s,rir:null}))}))})),score=(l,h)=>S.scoreModel(S.strengthNow(l.ex,{},h).first);let kept=0;
  for(let k=1;k<=8;k++){const l=lifter(k,{weeks:20}),r=score(l,l.hist),q=score(l,quiet(l.hist));A.equal(r.quiet,false);A(q.quiet&&q.n>=12);if(!q.worse)kept++}A(kept>=7,`kept ${kept}`);
  const l=lifter(1,{weeks:20}),same=l.hist.map(h=>({...h,items:h.items.map(i=>({...i,sets:[0,1,2].map(k=>({load:40,reps:10+k,type:'normal',rir:null}))}))})),q=score(l,same);A(q.quiet&&!q.worse,JSON.stringify(q));
  const at=(said,o={})=>S.scoreModel(Array.from({length:14},(_,i)=>({ex:'x',said,was:4,seen:i,floor:true,least:false,...o})));A(at(4.1).worse,'10% off');A(!at(4.03).worse,'3% off');A(at(4.03,{floor:false}).worse,'effort logged: held to its word');A(!at(4.1,{least:true}).worse,'nothing to check on')}
 // ---- a damaged file: rows with no name, date or number are counted and left out, and nothing is called "undefined"
 {const b=app({settings:'{}'});b.g.t='title,start_time,end_time,exercise_title,set_type,weight_kg,reps,rpe\n"Broke","3 Feb 2026, 10:00","","Broken Press","normal","50","5","12"\n"Broke","4 Feb 2026, 10:00","4 Fe\n\u0000\u0001garbage,,,\n"Broke","notadate","x","Broken Press","normal","abc","-3",""\n"Broke","5 Feb 2026, 10:00","","Broken Press","normal","abc","-3",""';
  b.run('startImport(t)');A.equal(b.run('incoming.unread'),4);A.equal(b.run('incoming.list.length'),1);A.equal(b.run('incoming.list[0].sets[0].rpe'),null,'RPE over 10 is dropped');b.run('saveImport(true)');
  A.deepEqual(J(b.run('gear.list.map(g=>g.name)')),['Broken Press']);A(!/undefined/.test(b.run("snapshot('bench press progress')")));
  b.g.t='title,start_time,exercise_title,weight_kg,reps\nx,notadate,Press,50,5';b.run('startImport(t)');A.equal(b.run('incoming.status'),'failed');A.match(b.run('incoming.error'),/1 left out/);}
 // ---- what an older version saved from such a file is cleaned up on the way in
 {const b=app({gear:JSON.stringify({since:0,gyms:[],gym:null,pending:[],list:[{id:'u',name:'undefined',kind:'w',start:{}},{id:'g',name:'Squat',kind:'w',start:{},equip:'Barbell'}]}),workouts:JSON.stringify({list:[{id:'bad',start:1,end:2,from:'hevy',sets:[{kg:null,reps:-3}]},{id:'ok',start:5,end:9,from:'hevy',sets:[{ex:'Squat',kg:-5,reps:5},{reps:5}]}]})});
  A.deepEqual(J(b.run('gear.list.map(g=>g.name)')),['Squat']);const w=JSON.parse(b.F.workouts).list;A.deepEqual(w.map(x=>x.id),['ok']);A.equal(w[0].sets.length,1);A.equal(w[0].sets[0].kg,null);
  A.equal(b.run('csvCell({toString:1})'),'"{""toString"":1}"');b.run('tables()');}
 // ---- day or month first: a part over 12 settles the column, otherwise the locale, and it can be switched
 {const head='title,start_time,exercise_title,weight_kg,reps\n',rows=l=>head+l.map(d=>`x,${d} 10:00,Date Press,50,5`).join('\n'),b=app(),days=()=>J(b.run('incoming.list.map(w=>new Date(w.start).toDateString().slice(4,10))'));
  b.g.t=rows(['13/01/2026','05/02/2026','01/25/2026']);b.run('startImport(t)');A.deepEqual(days(),['Jan 13','Jan 25','Feb 05']);A.equal(b.run('incoming.order.ambiguous'),false);
  b.g.t=rows(['05/02/2026']);b.run('startImport(t)');A.equal(b.run('incoming.order.ambiguous'),true);const was=days();b.run('incoming.redo(!incoming.dayFirst)');A.notDeepEqual(days(),was);
  A.equal(b.run("dateOrder(['05/02/2026'],'en-AU').dayFirst"),true);A.equal(b.run("dateOrder(['05/02/2026'],'en-US').dayFirst"),false);}
 // ---- a workout with an exercise in it twice counts it once
 {const b=app({gear:JSON.stringify({since:0,gyms:[],gym:null,pending:[],list:[{id:'g',name:'Squat',kind:'w',start:{Quads:1},equip:'Barbell'}]}),workouts:JSON.stringify({list:[{id:'w',start:5,end:9,from:'forkcast',blocks:[{id:'a',ex:'Squat',sets:[{type:'normal',kg:50,reps:5,done:1}]},{id:'b',ex:'Squat',sets:[{type:'normal',kg:50,reps:5,done:2}]}]}]})});A.equal(b.run('allExercises()[0].used.n'),1);}
 console.log(`gym ok. Simulated lifters: off by ${(me/6*100).toFixed(1)}%, repeating last time ${(rep/6*100).toFixed(1)}%`);
})().catch(e=>{console.error(e);process.exit(1)});

// ---- what to lift next, from thirteen real sets that were suggested too timidly or moved on too little. Within a rep or a step counts.
{const {app}=(()=>{const src=require('fs').readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');return eval('(()=>{'+src.slice(i,j)+';return{app,key}})()')})();
// Each set is [kg, reps, RPE or nothing]. Earlier sessions are oldest first.
const OHP='Overhead Press (Barbell)',PUSH='Incline Chest Press (Machine)',PULL='Lat Pulldown (Cable)',CURL='Bicep Curl (Dumbbell)',RDL='Romanian Deadlift (Barbell)',PRESS='Leg Press (Machine)',BENCH='Bench Press (Barbell)';
const past={
 [OHP]:[[[50,7,7.5],[50,9,9],[50,7,8.5],[50,7,9]],[[50,10,7],[50,7,7.5],[50,9,7],[50,8,8]]],
 [PULL]:[[[70,12,7],[70,10,7.5],[70,10,8.5],[70,10,7]],[[72.5,9,9],[72.5,9,8.5],[72.5,10,8.5],[72.5,10,8]]],
 [CURL]:[[[15,11],[15,11],[15,11]],[[17.5,9],[17.5,10],[17.5,10]]],
 [RDL]:[[[102.5,10,8],[102.5,9,7],[102.5,7,9],[102.5,9,8.5]],[[102.5,7,8.5],[102.5,9,7.5],[102.5,8,9],[102.5,6,9]]],
 [PRESS]:[[[202.5,12,7.5],[202.5,9,8],[202.5,11,8.5]],[[205,10,8.5],[205,11,9],[205,8,7]]],
 [BENCH]:[[[87.5,10,7],[87.5,7,7.5],[87.5,7,9],[87.5,7,8.5]],[[87.5,9,8],[87.5,8,8.5],[87.5,7,9],[87.5,6,10]]]};
// The later rows follow one more session.
const then={[BENCH]:past[BENCH],[OHP]:[past[OHP][1],[[52.5,8,9],[52.5,7,9],[50,8,9],[50,7,9.5]]]};
const advise=(ex,hist,done)=>{const a=app();a.g.X=ex;a.g.H=hist;a.g.S=done;
 a.run("saveSettings({rpe:true,aim:'gain'});saveProfile({sex:'m',weight:80,height:180,age:28});addGear(fromLibrary(LIBRARY.find(e=>e.name===X)));gear.since=0");
 a.run("training={list:H.map((s,i)=>({id:'w'+i,start:Date.now()-(H.length-i)*5*864e5,end:Date.now()-(H.length-i)*5*864e5+36e5,from:'forkcast',title:'t',blocks:[{id:'b',ex:X,ss:'',sets:s.map(x=>({...newSet(),kg:x[0],reps:x[1],rpe:x[2]||null,done:1}))}]}))}");
 a.run("startWorkout(null);saveActive({...active,blocks:[{...newBlock(X),sets:[...S.map(x=>({...newSet(),kg:x[0],reps:x[1],rpe:x[2],done:Date.now()})),newSet(),newSet()]}]})");
 return JSON.parse(a.run('JSON.stringify(adviceFor(active.blocks[0]))'))};
// A new machine has nothing behind it, so give it the history of someone who lifts.
const other=[[[90,10,8],[90,10,8]],[[90,10,8],[90,10,8]]];
const newMachine=()=>{const a=app();a.g.H=other;a.g.X=PUSH;
 a.run("saveSettings({rpe:true,aim:'gain'});saveProfile({sex:'m',weight:80,height:180,age:28});addGear(fromLibrary(LIBRARY.find(e=>e.name==='Bench Press (Barbell)')));addGear(fromLibrary(LIBRARY.find(e=>e.name===X)));gear.since=0");
 a.run("training={list:H.map((s,i)=>({id:'w'+i,start:Date.now()-(H.length-i)*5*864e5,end:Date.now()-(H.length-i)*5*864e5+36e5,from:'forkcast',title:'t',blocks:[{id:'b',ex:'Bench Press (Barbell)',ss:'',sets:s.map(x=>({...newSet(),kg:x[0],reps:x[1],rpe:x[2],done:1}))}]}))}");
 a.run("startWorkout(null);saveActive({...active,blocks:[{...newBlock(X),sets:[{...newSet(),kg:40,reps:12,rpe:6,done:Date.now()},newSet()]}]})");return JSON.parse(a.run('JSON.stringify(adviceFor(active.blocks[0]))'))};
// [what, result, wanted kg, fewest reps, most reps, step]
const rows=[
 ['OHP first set',advise(OHP,past[OHP],[]),50,9,10,2.5],
 ['new machine after an easy 40 x 12',newMachine(),55,8,14,5],
 ['pulldown first set',advise(PULL,past[PULL],[]),72.5,10,10,2.5],
 ['pulldown after 11 at RPE 8',advise(PULL,past[PULL],[[72.5,11,8]]),72.5,10,11,2.5],
 ['curl first set',advise(CURL,past[CURL],[]),17.5,10,10,2.5],
 ['curl after 10 at RPE 9',advise(CURL,past[CURL],[[17.5,10,9]]),17.5,9,10,2.5],
 ['RDL after an easy 10',advise(RDL,past[RDL],[[102.5,10,7]]),105,8,9,2.5],
 ['RDL after 105 x 6',advise(RDL,past[RDL],[[102.5,10,7],[105,6,8],[105,6,8.5]]),105,5,8,0],
 ['leg press after 12',advise(PRESS,past[PRESS],[[205,12,7.5]]),205,11,12,2.5],
 ['bench first set',advise(BENCH,then[BENCH],[]),87.5,8,9,0],
 ['bench after an easy 10',advise(BENCH,then[BENCH],[[87.5,10,7.5]]),90,8,8,0],
 ['bench after 90 x 6',advise(BENCH,then[BENCH],[[87.5,10,7.5],[90,6,8],[90,6,8.5]]),90,5,7,0],
 ['OHP after a hard day',advise(OHP,then[OHP],[]),50,8,8,0]];
const out=rows.filter(([what,p,kg,lo,hi,step])=>!(Math.abs(p.kg-kg)<=step&&p.reps>=lo-1&&p.reps<=hi+1));
A(rows.length-out.length>=11,out.map(([what,p])=>`${what}: ${p.kg} x ${p.reps}`).join('; '));
// The directions that were complained about hold exactly.
const got=Object.fromEntries(rows.map(([what,p])=>[what,p]));
for(const w of ['RDL after 105 x 6','bench first set','bench after an easy 10','bench after 90 x 6','OHP after a hard day','curl first set'])A(got[w].kg===rows.find(r=>r[0]===w)[2],`${w}: ${got[w].kg} x ${got[w].reps}`);
A(got['RDL after an easy 10'].reps>=8,'the reps follow the set just done, not the bottom of the range');A(got['pulldown after 11 at RPE 8'].reps>=10);A(got['new machine after an easy 40 x 12'].kg>=50);
console.log(`thirteen sets: ${rows.length-out.length} within a rep or a step`);}

// ---- older or new people go up gently, however easy it felt
{const go=(age,history,kg,left,step=5)=>{const a=app();a.g.H=history;a.run(`saveProfile({sex:'m',weight:90,height:178,age:${age}});addGear({name:'M',equip:'Machine',kind:'w',main:['Chest'],help:[],step:${step}});gear.since=0`);
 a.run("training={list:H.map((k,i)=>({id:'w'+i,start:Date.now()-(9-i)*864e5,end:Date.now()-(9-i)*864e5+36e5,from:'forkcast',title:'t',blocks:[{id:'b',ex:'M',ss:'',sets:[{...newSet(),kg:k,reps:10,done:1}]}]}))}");
 a.run(`startWorkout(null);saveActive({...active,blocks:[{...newBlock('M'),sets:[{...newSet(),kg:${kg},reps:12,left:${left},done:Date.now()},newSet()]}]})`);const p=JSON.parse(a.run('JSON.stringify(adviceFor(active.blocks[0]))'));return[p,a.run('adviceWhy(active.blocks[0],adviceFor(active.blocks[0]))')]};
for(const kg of[10,15,20,50]){const[p,why]=go(30,[],kg,12);A(p.kg<=Math.max(kg+5,kg*1.2),`new: ${kg} -> ${p.kg}`);A.match(why,/^Easy is right for today\. /)}
// The reps go with the weight it is held to, not with the two steps it would otherwise have taken.
{const a=app();a.run("saveProfile({sex:'m',weight:80,height:180,age:58});addGear(fromLibrary(LIBRARY.find(e=>e.name==='Leg Press (Machine)')));gear.since=0;startWorkout(null);saveActive({...active,blocks:[{...newBlock('Leg Press (Machine)'),lo:6,hi:10,sets:[{...newSet(),kg:60,reps:10,left:4,done:Date.now()},newSet()]}]})");
 const p=JSON.parse(a.run('JSON.stringify(adviceFor(active.blocks[0]))'));A.deepEqual([p.kg,p.reps],[65,9],JSON.stringify(p));}
const[o]=go(58,[40,40,40],50,12);A.equal(o.kg,55,'one step from 50');A.equal(go(58,[],100,12)[0].kg,105);A(!go(30,[40,40,40],50,12)[0].gentle,'someone young who has lifted before is not held back');}

// ---- drop sets, to failure, half steps, warm-ups, dumbbells, walking
{const a=app();a.run("saveProfile({sex:'m',weight:80,height:180,age:28});addGear(fromLibrary(LIBRARY.find(e=>e.name==='Lateral Raise (Dumbbell)')));startWorkout(null);saveActive({...active,blocks:[{...newBlock('Lateral Raise (Dumbbell)'),sets:[{...newSet(),kg:10,reps:16,done:1},newSet('drop'),newSet('failure')]}]})");
 const drop=a.run('hintFor(active.blocks[0],1).kg');A(drop>=7&&drop<=8,'a drop set is about a quarter lighter: '+drop);A(a.run('!!hintFor(active.blocks[0],2).advice'),'to failure keeps the suggestion');
 A.equal(a.run('dropWeight(22.5,5)'),15);A.equal(a.run('dropWeight(100,2.5)'),75);A.equal(a.run('dropWeight(2.5,2.5)'),2.5);
 a.run("logSet(0,1);active.blocks[0].sets[2].kg=null");a.run("finishWorkout(false)");
 const h=a.run("JSON.stringify(exerciseHistory(tracked(),'Lateral Raise (Dumbbell)')[0])");A.equal(JSON.parse(h).e1rm,0,'a drop set of 12 is no estimate when the rest are over 15');
 A.equal(a.run("highReps(exerciseHistory(tracked(),'Lateral Raise (Dumbbell)'))"),true);A.equal(a.run("repsAtWeight(exerciseHistory(tracked(),'Lateral Raise (Dumbbell)')).kg"),10);
 A.equal(a.run('volume(training.list[0])'),2*(10*16+drop*a.run('training.list[0].blocks[0].sets[1].reps')),'both dumbbells count');
 for(const[n,v]of[['Goblet Squat',false],['Bicep Curl (Dumbbell)',true],['Dumbbell Row',true],['Triceps Extension (Dumbbell)',false],['Bench Press (Barbell)',false]]){a.g.t=n;A.equal(a.run('eachHand(t)'),v,n)}
 A.equal(a.run("setText({kg:30,reps:10},'w',false,false,true)"),'30 kg each hand × 10');
 A.equal(a.run('gapIn([22.5,25])'),2.5);A.equal(a.run('gapIn([20,25])'),null);
 for(const n of['Triceps Pushdown','Face Pull']){a.g.t=n;a.run("addGear(fromLibrary(LIBRARY.find(e=>e.name===t)));training={list:[{id:'h',start:5,end:9,from:'forkcast',learn:true,blocks:[{ex:t,sets:[{type:'normal',kg:22.5,reps:12},{type:'normal',kg:25,reps:12}]}]}]}");A.equal(a.run('stepOf(gearOf(t))'),2.5,n)}
 A.deepEqual(JSON.parse(a.run('JSON.stringify(warmupRamp(152.5,false))')),[{kg:60,reps:8},{kg:100,reps:5},{kg:130,reps:2}]);A.equal(a.run('warmupRamp(50,false).length'),0);A(JSON.parse(a.run('JSON.stringify(warmupRamp(315,true))')).every(w=>w.kg%10===0));
 A.equal(a.run("sportTitle('walk')"),'Walk');A.equal(a.run("sportKcal('walk','easy',80,60)"),160);A.equal(a.run("sportKcal('walk','allout',80,60)"),280);A.equal(a.run("sportGuess('walking the dog').kind"),'walk');
 // a walk logged just after the gym is supposed to have been before it
 const now=Date.now();a.g.L=[{id:'g',start:now-70*6e4,end:now-5*6e4}];a.g.N=now;A.equal(a.run('likelyStart(35,L,N).start'),now-105*6e4);A.equal(a.run('likelyStart(35,[],N).start'),now-35*6e4);
 // repeated workouts can become routines
 a.g.W=[1,2,3].map(i=>({id:'r'+i,start:i*864e5,end:i*864e5+36e5,title:'Push',from:'hevy',sets:[{ex:'Bench Press (Barbell)',kg:80+i,reps:8}]}));A.deepEqual(JSON.parse(a.run('JSON.stringify(toRepeat(W).map(r=>[r.name,r.times,r.blocks[0].sets[0].kg]))')),[['Push',3,83]]);A.equal(a.run('toRepeat(W.slice(0,2)).length'),0);}
