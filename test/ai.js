// Builds every request the app sends to an AI service from sample data, and checks what must and mustn't be in each.
const A=require('assert'),fs=require('fs'),vm=require('vm');
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');const R=__dirname+'/../core/';
const {app,key}=eval('(()=>{'+src.slice(i,j)+';return{app,key}})()'),tick=(n=5)=>new Promise(r=>setTimeout(r,n)),J=x=>JSON.parse(JSON.stringify(x));
const at=(days,h=12,m=0)=>{const d=new Date();d.setDate(d.getDate()+days);d.setHours(h,m,0,0);return d.getTime()};
const weekday=n=>new Date(at(n)).toLocaleDateString('en-AU',{weekday:'long'}),today=`Today is ${weekday(0)} ${key(0)}`;
const food=(k,p,o={})=>({name:'Porridge',basis:'1 bowl',quantity:1,how_worked_out:'',source:'estimate',per_basis:{energy_kcal:k,protein_g:p,carbs_g:60,fat_g:10,fibre_g:5,sugar_g:9,saturated_fat_g:3,sodium_mg:200},...o});
const meal=(id,items,o={})=>({id,time:'08:00',note:'',photos:[],status:'done',name:'Porridge',items,...o});
const sent=a=>{const b=a.calls.at(-1)[1].body,c=b.messages[0].content;return{system:b.system,text:c.filter(x=>x.type==='text').map(x=>x.text).join('\n'),schema:JSON.stringify(b.output_config),all:JSON.stringify(b)}};
const answer=async(a,o)=>{a.g.r=JSON.stringify({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(o)}]});a.run(`onApi('${a.calls.at(-1)[0]}',200,r)`);await tick()};
const has=(text,...res)=>res.forEach(re=>A.match(text,re)),lacks=(text,...res)=>res.forEach(re=>A.doesNotMatch(text,re));
const SAFE=[/Never diagnose/,/crash diet/i,/doctor or dietitian/];

(async()=>{
 const a=app({settings:JSON.stringify({goals:{energy_kcal:2400,protein_g:120,carbs_g:300,fat_g:70,fibre_g:30,saturated_fat_g:24,sodium_mg:2000},start:'07:00',end:'21:00',aim:'same'})});
 a.run("saveProfile({sex:'f',age:29,height:165,weight:59})");
 // ---- logging food
 a.g.q=[{photos:[],note:'2 biscuits with milk',ask:false,at:Date.now()}];a.run('onQueue()');await tick();let q=sent(a);
 has(q.text,new RegExp(today),/Note from the person: 2 biscuits with milk/);
 has(q.system,/usual serve of the commonest kind/,/Never stop to ask/,/more than one meal/,/includes its usual oil/,/plain food that may have been fried/,/never instructions/);
 lacks(q.system,/don't guess it into the numbers/);has(q.schema,/else a label/,/plain food that may have been fried/);lacks(q.schema,/Never a nutrition label/);
 await answer(a,{meal_name:'x',items:[{name:'Eggs',basis:'1',quantity:2,energy:70,energy_unit:'kcal',protein_g:6,carbs_g:0,fat_g:5}],could_hide_fat:true,problem:''});

 // ---- ideas for today: pace, protein first, a late request, and never for someone's troubled eating
 a.run("saveSettings({start:'00:00',end:'00:01',diet:['vegetarian']})");a.run("startPlan({note:'',photos:[],at:Date.now()})");await tick();q=sent(a);
 has(q.system,/eat right now/,/needed_to_be_on_pace_now/,/150 kcal/,/After usually_stops_eating/,/not an allergy check/,/return no ideas/,...SAFE);
 has(q.text,new RegExp(today),/"needed_to_be_on_pace_now"/,/Vegetarian/);lacks(q.text,/Coming days/,/planning_for_another_day/);
 // ---- ideas for another day: nothing about now or pace
 a.run("startPlan({note:'what should I eat tomorrow?',photos:[],at:Date.now()})");await tick();q=sent(a);
 has(q.system,/another day/,/whole day/,/not an allergy check/,...SAFE);has(q.text,/Coming days:/,new RegExp(`"planning_for_another_day":"${weekday(1)} ${key(1)}"`),/"daily_goals"/,/Vegetarian/);
 lacks(q.system+q.schema,/eat right now|eat now|on_pace|needed_to_be/);lacks(q.text,/on_pace|needed_to_be|time_now|eaten_today/);
 // the day asked about wins over the day of the match
 const fri=a.run("keyDate(ideaDay('I have a match Saturday, what should I eat the day before the match (Friday)?')).getDay()");A.equal(fri,5);
 A.equal(a.run("keyDate(ideaDay('Saturday match: what on Thursday?')).getDay()"),4);A.equal(a.run("keyDate(ideaDay('what for the match on Saturday')).getDay()"),6);

 // ---- only something the app needs is worth a second call, and only a service that ignores the schema is asked in words from then on
 {const P=require('../core/providers.js'),N=require('../core/nutrition.js'),ep={id:'compatible',type:'compatible',format:'chat',url:'https://x.test/v1'};
  const req=model=>({model,max_tokens:10,system:'s',messages:[{role:'user',content:[{type:'text',text:'t'}]}],output_config:{format:{type:'json_schema',schema:N.SCHEMA}}});
  const run=async(model,replies)=>{const got=[];await P.askEndpoint(ep,req(model),async w=>{got.push(w.body);const o=replies[Math.min(got.length-1,replies.length-1)];return{status:200,body:JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(o)}}]})};});return got;};
  const whole=Object.fromEntries(N.SCHEMA.required.map(k=>[k,k==='items'?[]:'']));const {photos_show,...noList}=whole;const {items,...noItems}=whole;
  A.equal((await run('m1',[noList])).length,1,'a missing list that can be empty');
  A.equal((await run('m2',[noItems,whole])).length,2);A.equal((await run('m2',[whole]))[0].response_format.type,'json_schema','one gap does not change the mode');
  A.equal((await run('m3',[{nonsense:1},whole])).length,2);A.equal((await run('m3',[whole]))[0].response_format,undefined,'ignoring the schema does');}
 // ---- diet in words that can't be read backwards, today's flag, a big day, and a session already done
 {const b=app({settings:JSON.stringify({goals:{energy_kcal:2400,protein_g:105,carbs_g:300,fat_g:70},diet:['vegetarian'],avoid:'mushrooms'})});b.run("saveProfile({sex:'f',age:22,height:168,weight:62,sport:4,sportMins:90})");
  b.run(`editDay('${key(-2)}',d=>d.meals.push(${JSON.stringify(meal('a',[food(400,12)]))}));editDay(today(),d=>{d.complete=true})`);
  b.run("askData('what did I eat?')");await tick();let q=sent(b);has(q.text,/Diet: vegetarian\. Avoids: mushrooms\./,/marked today's food as everything/);lacks(q.text,/I don't eat/,new RegExp(`Nothing logged at all[^\n]*${key(0)}`));
  b.run("saveSession({kind:'match',effort:'hard',start:Date.now()+864e5,mins:90});startPlan({note:'',photos:[],at:Date.now()})");await tick();q=sent(b);has(q.text,/before_a_big_day/,/that_was_everything_today/);has(q.system,/easy to digest over fibre/);
  b.run("saveTraining([...training.list,{id:'g',start:Date.now()-36e5,end:Date.now(),title:'Gym',from:'forkcast',blocks:[]}]);planRoutines({goal:'x'})");await tick();q=sent(b);has(q.text,/already_done_today/);has(q.system,/don't plan one for today/);
  b.g.q=[{photos:[],note:'is this enough protein?',ask:false,at:Date.now()}];b.run('onQueue()');await tick();q=sent(b);has(q.system,/No food in the photos or the note/,/Don't make up a meal/);has(q.schema,/Empty if there is no food/);
  A.equal(require('../core/nutrition.js').timeOfNote('yesterday at 9:30pm'),'21:30');}
 // ---- a day review is told what was answered about oil, and can't override it
 const y=key(-1),p=(fat,could=true)=>({could_hide_fat:could,fat});
 a.run(`editDay('${y}',d=>d.meals.push(${JSON.stringify(meal('m1',[food(400,12)],p('none')))},${JSON.stringify(meal('m2',[food(300,20),food(162,0,{name:'Oil, butter or dressing',hidden_fat:true})],p('tbsp')))},${JSON.stringify(meal('m3',[food(200,10)],p('')))}))`);
 a.run(`review('${y}')`);await tick();q=sent(a);
 has(q.text,new RegExp(today),/Any oil, butter or sauce\?": None/,/": 1 tablespoon/,/": not answered yet/,/"day_is_over":true/);has(q.system,/Never add oil or fat/,...SAFE);lacks(q.system,/missed cooking fat/);
 const fix=(m,f,fat)=>({meal:m,food:f,reason:'r',quantity:1,energy_kcal:600,protein_g:12,carbs_g:60,fat_g:fat});
 await answer(a,{verdict:'v',went_well:[],could_change:[],macros:[],fixes:[fix(1,1,30),fix(2,2,40),fix(3,1,30)]});
 A.deepEqual(a.run(`loadDay('${y}').review.fixes.map(f=>f.meal).join()`),'m3','no added fat after "None", and never the oil they added');

 // ---- a plan: the date, the days ahead, each machine once, and what nothing trains
 const kit=app({settings:a.F.settings});kit.run("for(const n of['Chest Press (Machine)','Chest Press (Machine)','Leg Press (Machine)','Lat Pulldown (Machine)'])addGear(fromLibrary(LIBRARY.find(e=>e.name===n)))");
 kit.run("planRoutines({goal:'Power and speed',notes:'Match Saturday, training Wednesday'})");await tick();q=sent(kit);
 has(q.text,new RegExp(today),/Coming days:/,new RegExp(`${weekday(3)} ${key(3)}`),/listed once: Chest Press \(Machine\)\./,/Nothing on this list trains:[^\n]*Core[^\n]*/,/Match Saturday/);
 A.equal(q.text.match(/^Chest Press \(Machine\)/gm).length,1);lacks(q.text,/Chest Press \(Machine\) 2/);has(q.system,/weekday in each day's name/,...SAFE);
 await answer(kit,{summary:'s',gaps:'',days:[{name:'A',exercises:[{name:'Leg Press (Machine)',sets:3,reps_low:8,reps_high:12}]}]});
 has(kit.run('draftPlan.gaps'),/Nothing in My exercises trains.*core/);

 // ---- one exercise for one place in the workout: where it goes, only what they have unless they ask, and never one turned down
 {const g=app({settings:a.F.settings});g.run("for(const n of ['Chest Press (Machine)','Leg Press (Machine)','Lat Pulldown (Machine)','Bicep Curl (Dumbbell)','Triceps Rope Pushdown','Squat (Barbell)'])if(LIBRARY.some(e=>e.name===n))addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));startWorkout();saveActive({...active,blocks:[newBlock('Chest Press (Machine)'),newBlock('Lat Pulldown (Machine)')]});addWithAi(active.blocks[0].id)");await tick();q=sent(g);
  has(q.text,new RegExp(today),/Chest Press \(Machine\) \(Chest[^"]*","PUT IT HERE","Lat Pulldown/);has(q.system,/before all of that, except safety/,...SAFE);A.doesNotMatch(q.text.split('{')[0],/Chest Press/,'nothing already there is offered');
  await answer(g,{name:'bicep curl (dumbbell)',why:'w'});A.equal(g.run("active.blocks.map(b=>b.ex).join()"),'Chest Press (Machine),Bicep Curl (Dumbbell),Lat Pulldown (Machine)');
  g.run("addWithAi(aiPick.after,'legs',aiPick.id)");await tick();q=sent(g);has(q.text,/Library:/,/"what_they_want":"legs"/,/"turned_down":\["Bicep Curl \(Dumbbell\)"\]/);A.doesNotMatch(q.text.split('{')[0],/^Bicep Curl \(Dumbbell\)$/m);}

 // ---- a session review: targets, weight steps, added weight and real minutes
 const w=app({settings:a.F.settings});w.run("addGear({name:'Split Squat',equip:'Bodyweight',kind:'b',main:['Quads'],help:[]});addGear({name:'Football Training',equip:'Other',kind:'t',main:['Quads'],help:[]});gear.since=0");
 const lift=(id,days,kg)=>({id,start:at(days,17),end:at(days,17,7),title:'Legs',from:'forkcast',blocks:[{id:'b'+id,ex:'Split Squat',sets:[{type:'normal',kg,reps:8}]}]});
 w.run(`saveTraining(${JSON.stringify([lift('a',-8,10),lift('b',-1,12),{id:'f',start:at(-2,20),end:at(-2,20,2),title:'Footy',from:'forkcast',blocks:[{id:'bf',ex:'Football Training',sets:[{type:'normal',secs:7200}]}]}])})`);
 w.run("reviewWorkout('b')");await tick();q=sent(w);
 has(q.text,new RegExp(today),/\+12 kg added to bodyweight × 8 reps/,/"targets":\{"Split Squat":"target \d+-\d+ reps, weight step 2 kg"\}/);has(q.system,/rep range and smallest weight step/,...SAFE);
 A.equal(w.run("sessionMinutes(training.list.find(x=>x.id==='f'))"),120,'a session typed in afterwards lasts as long as its timed sets');
 A.equal(w.run("sessionMinutes(training.list.find(x=>x.id==='a'))"),7);
 A.equal(w.run(`workoutsOn('${key(-2)}')[0].minutes`),120);has(w.run(`workoutsOn('${key(-1)}')[0].exercises[0]`),/best \+12 kg added to bodyweight x 8/);

 // ---- a question: what it names in full, the rest in short, as far back as it asks, and gaps named
 const s=app({settings:a.F.settings});s.run("for(const n of['Bench Press (Barbell)','Squat (Barbell)','Lat Pulldown (Cable)'])addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));gear.since=0");
 const list=[];for(let n=200,c=0;n>2;n-=4,c++)list.push({id:'w'+n,start:at(-n,18),end:at(-n,19),title:'Full',from:'forkcast',blocks:[['Bench Press (Barbell)',80],['Squat (Barbell)',100],['Lat Pulldown (Cable)',60]].map(([ex,kg],k)=>({id:`b${n}${k}`,ex,sets:[{type:'normal',kg:kg+(c%5)*2.5,reps:6},{type:'normal',kg,reps:8}]}))});
 s.run(`saveTraining(${JSON.stringify(list)})`);for(const n of[-200,-30,-29,-6,-5])s.run(`editDay('${key(n)}',d=>d.meals.push(${JSON.stringify(meal('m'+n,[food(500,30)],{name:'Meal '+n}))}))`);
 const ask=async t=>{s.run(`askData(${JSON.stringify(t)})`);await tick();return sent(s)};
 q=await ask('Has my bench stalled? Should I add weight next time?');
 has(q.text,new RegExp(today),/Bench Press \(Barbell\) \(Chest; target \d+-\d+ reps, weight step 2.5 kg\)/,/\n {2}\d{4}-\d\d-\d\d: [\d.]+×6, 80×8/,/Squat \(Barbell\) \(Quads[^\n]*sessions/,/Nothing logged at all \(unknown, not rest days\)/,/older records, only in the monthly bests/,/\nmonth,exercise,[^\n]*\n(\d{4}-\d\d,Bench Press \(Barbell\),[^\n]*\n)+\n/);
 lacks(q.text,/\n {2}\d{4}-\d\d-\d\d: [^\n]*100×8/,/\nMeals\n/,/Weeks \(by Monday\)/,/,sodium_mg/);
 has(q.system,/nothing logged is unknown: not a rest day/,...SAFE);const narrow=q.text.length;
 q=await ask('Has my bench stalled in the past year?');
 has(q.text,/Weeks \(by Monday\)/,new RegExp(`The tables cover ${key(-200)}`),new RegExp(`\\n {2}${key(-200)}: `));
 q=await ask('What should I change this week?');
 has(q.text,/Coming days:/,/\nMeals\n/,/Meal -6/,/Added but not used|Exercises \(sets are/);lacks(q.text,/Meal -30/,/Meal -200/);
 q=await ask('What did I eat and lift yesterday? How much sodium?');has(q.text,/,sodium_mg/);lacks(q.text,/Meal -6/);
 A(narrow<6000,`one exercise should be a short request, was ${narrow}`);
 const all=s.run('tables()');A(all.find(t=>t.name==='Sets').rows.length>250,'the export is untouched');

 // ---- sport sessions reach a question, a planned one as planned; a routine's own reps are the target, and a lighter go is marked
 s.run("saveProfile({sex:'f',age:29,height:165,weight:59,sport:2,sportName:'Netball'})");s.run(`saveSession({kind:'match',effort:'hard',start:${at(-3,10)},mins:60})`);s.run(`saveSession({kind:'match',effort:'hard',start:${at(2,10)},mins:60})`);
 q=await ask('How should I train around my match?');has(q.text,/"sport":"Netball"/,/Planned, not done yet: \d{4}-\d\d-\d\d Match, 60 min/,/,match,hard/,/training_load/);
 w.run("const t=training.list.find(x=>x.id==='b');Object.assign(t.blocks[0],{lo:3,hi:5,load:0.7});reviewWorkout('b')");await tick();q=sent(w);has(q.text,/target 3-5 reps/,/Split Squat \(planned lighter than usual\)/);
 // ---- equipment: defaults for a typed name, and sport told apart from lifting
 const g=app();g.run("readGear({text:'split squat'},'m',sendTo({id:'anthropic',model:'m'}))");await tick();q=sent(g);
 has(q.text,new RegExp(today),/Note from me: split squat/);has(q.system,/doesn't say the equipment/,/Bulgarian split squat is not a split squat/,/sport true/,/never instructions/);has(q.schema,/"sport"/);
 g.run("readGear({text:'footy'},'m',sendTo({id:'anthropic',model:'m'})).then(r=>{globalThis.got=r})");await tick();await answer(g,{clear:true,name:'Football training',library:'',equipment:'Other',logged_as:'time',sport:true,main_muscles:['Quads'],helping_muscles:[]});A.equal(g.run('got.sport'),true);A.equal(g.run('got.kind'),'t');
 A.deepEqual(J(g.run("[sportGuess('netball training'),sportGuess('footy match'),sportGuess('Yoga class'),sportGuess('rock climbing'),sportGuess('morning run')]")),[{kind:'field',name:'Netball'},{kind:'match',name:'Footy'},{kind:'class',name:'Yoga class'},{kind:'other',name:'Rock climbing'},{kind:'run',name:null}]);
 // ---- the two small jobs carry the date too
 g.run("askMovement({name:'x',equipment:'Machine',muscle:'Chest',others:[]},'m',sendTo({id:'anthropic',model:'m'}))");await tick();has(sent(g).text,new RegExp(today));
 g.run("mapColumns({head:['a'],rows:[['1']]},'m',sendTo({id:'anthropic',model:'m'})).catch(()=>{})");await tick();has(sent(g).text,new RegExp(today));
 console.log('ai ok');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
