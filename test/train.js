// The workout tracker, body log, AI services, Excel file and data tables, with no screen.
const A=require('assert'),fs=require('fs'),P=require('../core/providers.js'),W=require('../core/workout.js');
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');const R=__dirname+'/../core/',vm=require('vm');
const {app,key}=eval('(()=>{'+src.slice(i,j)+';return{app,key}})()'),tick=()=>new Promise(r=>setTimeout(r,5)),J=x=>JSON.parse(JSON.stringify(x));
(async()=>{
 // ---- upgrade from 1.4: weigh-ins, body fat, tape and flat workouts all carry over, and the old files are left alone
 const D=864e5,old={weight:JSON.stringify({entries:{[key(-2)]:81.2,[key(-9)]:80.6},skip:{[key(-3)]:1}}),profile:JSON.stringify({sex:'m',age:24,height:178,weight:81,tape:{neck:38,waist:86},fatLog:{[key(-9)]:{pct:17,method:'tape'}}}),settings:JSON.stringify({goals:{energy_kcal:2800,protein_g:150}}),
  gear:JSON.stringify({since:0,gyms:[],gym:null,list:[],pending:[]}),workouts:JSON.stringify({list:[{learn:true,id:'h',start:Date.now()-7*D,end:Date.now()-7*D+36e5,title:'Push',type:'strength',from:'hevy',sets:[{ex:'Bench Press (Barbell)',kg:40,reps:10,warm:true},{ex:'Bench Press (Barbell)',kg:80,reps:12,warm:false},{ex:'Bench Press (Barbell)',kg:80,reps:12,warm:false},{ex:'Plank',kg:null,reps:null,secs:60}]}]})};
 const a=app(old),b=JSON.parse(a.F.body);A.equal(b.days[key(-2)].kg,81.2);A.deepEqual(b.days[key(-9)],{kg:80.6,approx:false,fat:{pct:17,method:'tape'},tape:{neck:38,waist:86}});A.equal(b.skip[key(-3)],1);A.equal(a.F.weight,old.weight);
 a.run(`editBody('${key(0)}',{kg:85,approx:true,energy:4})`);A(!(key(0) in a.run('weights()')),'an approximate weight must not touch the trend');
 a.run(`editBody('${key(0)}',{kg:null,approx:null,energy:null})`);A(!(key(0) in JSON.parse(a.F.body).days));
 // ---- a workout, start to finish
 a.run("startWorkout(null);saveActive({...active,blocks:[newBlock('Bench Press (Barbell)'),newBlock('Plank')]})");
 A.deepEqual(J(a.run("active.blocks[0].sets.map(s=>s.type)")),['warmup','normal','normal']);const h=J(a.run('hintFor(active.blocks[0],1)'));A.equal(h.kg,80);A.equal(h.reps,12);
 A.deepEqual(J(a.run("suggest1(lastTime(training.list,'Bench Press (Barbell)'),{},findExercise('Bench Press (Barbell)'))")),{kg:82.5,reps:8,up:true});
 let w=JSON.parse(a.g.wo);A.equal(w.next.length,4);A.equal(w.next[0].set,'Warm-up 1 of 1');A.equal(w.next[1].set,'Set 1 of 2');A.equal(w.next[0].rest,60);A.equal(w.next[1].plan,'80 kg × 12');A.equal(w.next[1].ok,true);A.equal(w.next[3].reps,false);A.equal(w.nudge,true);A.equal(w.minutes,3);
 A.equal(a.run('logSet(0,0)'),true);A.equal(a.run('active.blocks[0].sets[0].kg'),40);A(a.run('active.restUntil')>Date.now()+50e3&&a.run('active.restUntil')<=Date.now()+60e3,'a warm-up gets a minute');A.equal(JSON.parse(a.g.wo).next.length,3);
 // logged from the notification: as planned, with typed reps, with typed weight, and nonsense
 a.g.logs=[{at:Date.now()-60000,said:'82.5 x 9'},{at:Date.now(),said:'10'}];a.run('onLogged()');A.deepEqual(J(a.run('active.blocks[0].sets.slice(1).map(s=>[s.kg,s.reps])')),[[82.5,9],[82.5,10]]);
 a.g.logs=[{at:1,said:'what'}];a.run('onLogged()');A.equal(a.run('active.blocks[1].sets[0].done'),undefined);
 for(const[t,v]of[['8',{reps:8}],['60kg x 8',{reps:8,kg:60}],['60,5 × 8 reps',{reps:8,kg:60.5}],['0',null],['',null],['x8',null]])A.deepEqual(J(a.run(`readReply(${JSON.stringify(t)})`)),v,t);
 // survives the app being killed mid-workout
 const a2=app(a.F);A.equal(a2.run('active.blocks[0].sets[2].reps'),10);
 const id=a.run('finishWorkout(false)');A.equal(a.F.active,'null');A.equal(a.g.wo,'');const saved=JSON.parse(a.F.workouts).list.find(x=>x.id===id);A.equal(saved.blocks.length,1,'unticked sets are dropped');A.deepEqual(saved.records.map(r=>r.kind).sort(),['weight']);A.equal(a.run('startWorkout(null);finishWorkout()'),null);a.run('discardWorkout()');
 // the first time an exercise is done isn't a record
 A.deepEqual(W.records({blocks:[{ex:'New',sets:[{type:'normal',kg:50,reps:5}]}]},[]),[]);
 // supersets take turns, and rest waits for the round to end
 a.run("startWorkout({id:null,name:'SS',blocks:[{ex:'Bicep Curl (Dumbbell)',note:'',rest:90,ss:'A',sets:[{type:'normal',kg:12,reps:10},{type:'normal',kg:12,reps:10}]},{ex:'Triceps Pushdown',note:'',rest:90,ss:'A',sets:[{type:'normal',kg:20,reps:10},{type:'normal',kg:20,reps:10}]}]})");
 A.deepEqual(JSON.parse(a.g.wo).next.map(n=>[n.exercise.split(' ')[0],n.rest]),[['Bicep',0],['Triceps',90],['Bicep',0],['Triceps',90]]);a.run('logSet(0,0)');A.equal(a.run('active.restUntil'),0);a.run('logSet(1,0)');A(a.run('active.restUntil')>0);
 // editing an old workout keeps its times, and can't be started over a live one
 A.equal(a.run(`editWorkout(training.list[0])`),false);a.run('discardWorkout()');const was=J(a.run('training.list[0]'));a.run('editWorkout(training.list[0]);setSet(0,1,{kg:85});finishWorkout()');const now=J(a.run('training.list[0]'));A.equal(now.id,was.id);A.equal(now.start,was.start);A.equal(now.end,was.end);A.equal(now.blocks[0].sets[1].kg,85);A.equal(now.blocks[0].sets[0].type,'warmup');A(!now.sets);
 // plates, muscles, a deleted phone workout stays deleted
 A.deepEqual(W.plates(100).each,[25,15]);A.equal(W.plates(61).short,1);A.equal(W.plates(15).under,true);A.deepEqual(W.plates(135,45,[45,35,25,10,5,2.5]).each,[45]);
 A.deepEqual(J(a.run(`muscleSets([{start:5,blocks:[{ex:'Bench Press (Barbell)',sets:[{type:'warmup'},{type:'normal'},{type:'failure'}]}]}],0,9,findExercise)`)),{Chest:2,Triceps:1,Shoulders:1});
 a.g.h=JSON.stringify({allowed:true,workouts:[{id:'p1',start:Date.now()-3*D,end:Date.now()-3*D+36e5,title:'Run',type:'running'}],weights:[],fat:[]});a.run("onHealth('on',h)");A(a.run("training.list.some(w=>w.id==='p1')"));a.run("removeWorkout('p1')");a.run("onHealth('on',h)");A(!a.run("training.list.some(w=>w.id==='p1')"));
 A.equal(a.run('settings.goalLog.length'),0);a.run("saveSettings({goals:{energy_kcal:3000}})");A.deepEqual(J(a.run('settings.goalLog')),[{date:key(0),goals:{energy_kcal:3000}}]);

 // ---- a suggestion: logged as is with no request, or read with the photos and the plan
 const idea={title:'Yoghurt Bowl',portions:['200 g yoghurt','1 banana'],how:'',why:'',to_buy:[],energy_kcal:480,protein_g:30,carbs_g:50,fat_g:12,fibre_g:4};
 a.g.pl=JSON.stringify({id:'P',at:Date.now(),photos:[],note:'',status:'done',eaten:[],result:{summary:'',foods_seen:[],problem:'',ideas:[idea]}});a.run('savePlan(JSON.parse(pl));eatIdea(0)');A.equal(a.g.composed[0],'Yoghurt Bowl');const tag=a.g.composed[2];
 let n=a.calls.length;a.g.q=[{photos:[],note:'',ask:false,at:Date.now(),tag}];a.run('onQueue()');await tick();let ms=JSON.parse(a.F[key(0)]).meals;A.equal(a.calls.length,n);A.equal(ms.at(-1).items[0].per_basis.energy_kcal,480);A.deepEqual(J(a.run('plan.eaten')),[0]);
 a.g.q=[{photos:['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'],note:'two bananas',ask:false,at:Date.now(),tag}];a.run('onQueue()');await tick();let c=a.calls.at(-1)[1];A.match(JSON.stringify(c.body.messages),/Yoghurt Bowl/);A.match(JSON.stringify(c.body.messages),/two bananas/);A.match(JSON.stringify(c.body.messages),/photo-base64:aaaaaaaa/);

 // ---- meal story: only pages that really came back are linked
 const it=o=>({name:'Bar',count_seen:1,how_worked_out:'one',basis:'1 bar',quantity:1,energy:200,energy_unit:'kcal',protein_g:20,carbs_g:15,fat_g:6,saturated_fat_g:2,sugar_g:3,fibre_g:4,sodium_mg:90,source:'web',source_detail:'d',source_photo:null,source_url:'',confidence:'high',...o});
 const meal=(items,x={})=>JSON.stringify({meal_name:'Bars',description:'',items,photos_show:['A bar'],meal_photo:1,creatine_g:null,could_hide_fat:false,problem:'',...x});
 const web=[{type:'server_tool_use',name:'web_search',input:{query:'bar nutrition'}},{type:'web_search_tool_result',content:[{type:'web_search_result',url:'https://www.shop.com.au/bar/',title:'Bar | Shop'}]}];
 a.g.r=JSON.stringify({stop_reason:'end_turn',usage:{server_tool_use:{web_search_requests:1}},content:[...web,{type:'text',text:meal([it({source_url:'https://shop.com.au/bar'}),it({name:'Fake',source_url:'https://made-up.com'}),it({name:'L',source:'label',source_photo:1})])}]});
 a.run(`onApi('${a.calls.at(-1)[0]}',200,r)`);await tick();let m=JSON.parse(a.F[key(0)]).meals.at(-1);A.equal(m.status,'done',m.error);A.deepEqual(m.items[0].link,{url:'https://www.shop.com.au/bar/',title:'Bar | Shop'});A(!m.items[1].link);A.equal(m.items[2].label_photo,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');A.deepEqual(m.story.queries,['bar nutrition']);A.deepEqual(m.story.photos_show,['A bar']);A.equal(m.reads[0].model,'claude-haiku-5-5');

 // ---- AI services: right shape out, right shape back, for each format
 const photo='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',text=meal([it({source_url:'https://shop.com.au/bar'})]);
 const reply={openai:{status:'completed',output:[{type:'web_search_call',action:{type:'search',query:'bar',sources:[{type:'url',url:'https://shop.com.au/bar'}]}},{type:'message',content:[{type:'output_text',text,annotations:[]}]}]},
  gemini:{candidates:[{finishReason:'STOP',content:{parts:[{text:'hmm',thought:true},{text}]},groundingMetadata:{webSearchQueries:['bar'],groundingChunks:[{web:{uri:'https://vertexaisearch.cloud.google.com/x',title:'shop.com.au'}}]}}]},
  openrouter:{choices:[{finish_reason:'stop',message:{content:'```json\n'+text+'\n```',annotations:[{type:'url_citation',url_citation:{url:'https://shop.com.au/bar',title:'Bar'}}]}}],usage:{}}};
 for(const id of Object.keys(reply)){
  const s=app({settings:JSON.stringify({endpoint:id,endpoints:{[id]:{model:'m1',smart:'m2'}}})});s.g.q=[{photos:[photo],note:'a bar',at:Date.now()}];s.run('onQueue()');await tick();const[cid,q]=s.calls[0],B=JSON.stringify(q.body);
  A.equal(q.auth.key,id);A(q.url.startsWith(P.PROVIDERS[id].url+'/'),q.url);A.match(B,new RegExp(id==='gemini'?'photo-base64:'+photo:'photo-dataurl:'+photo));A(!/"type":"photo"|output_config|cache_control/.test(B),B.slice(0,300));A.match(B,/a bar/);A.match(B,/web_search|googleSearch/);A(!('anthropic-version' in q.headers));
  s.g.r=JSON.stringify(reply[id]);s.run(`onApi('${cid}',200,r)`);await tick();const x=JSON.parse(s.F[key(0)]).meals[0];A.equal(x.status,'done',id+' '+x.error);A.equal(x.items[0].source,'web');A(x.items[0].link,id+' link');A.equal(x.reads[0].model,'m1');A.equal(s.calls.length,1);A.equal(s.run('review1().model'),'m2');A.equal(s.run("stronger({model:'m1'}).model"),'m2');A.equal(x.service,id);
 }
 // own server: no key, falls back to asking in words when it can't take a schema, and stops at real failures
 const o=app({settings:JSON.stringify({endpoint:'own-1',endpoints:{'own-1':{type:'compatible',name:'Home',url:'http://192.168.1.9:11434/v1',model:'qwen3-vl',keyless:true}}})});o.g.q=[{photos:[photo],note:'',at:Date.now()}];o.run('onQueue()');await tick();
 A.equal(o.calls[0][1].auth,null);A.equal(o.calls[0][1].url,'http://192.168.1.9:11434/v1/chat/completions');A(!o.calls[0][1].body.tools);A(o.calls[0][1].body.response_format);
 o.run(`onApi('${o.calls[0][0]}',400,'{"error":{"message":"response_format unsupported"}}')`);await tick();A(!o.calls[1][1].body.response_format);A.match(o.calls[1][1].body.messages[0].content,/JSON Schema/);
 o.g.r=JSON.stringify({choices:[{finish_reason:'stop',message:{content:'<think>{maybe}</think>Here you go: '+text}}]});o.run(`onApi('${o.calls[1][0]}',200,r)`);await tick();let x=JSON.parse(o.F[key(0)]).meals[0];A.equal(x.status,'done',x.error);A.equal(x.items[0].source,'estimate','no search happened, so it cannot claim one');
 o.run(`work('${key(0)}','${x.id}')`);await tick();n=o.calls.length;o.run(`onApi('${o.calls.at(-1)[0]}',500,'oops')`);await tick();A.equal(o.calls.length,n);A.match(JSON.parse(o.F[key(0)]).meals[0].error,/Home is having trouble/);
 // addresses
 for(const[t,u]of[['192.168.1.20:11434/v1','http://192.168.1.20:11434/v1'],['api.groq.com/openai/v1/','https://api.groq.com/openai/v1'],['https://x.com/v1/chat/completions','https://x.com/v1'],['localhost:1234/v1','http://localhost:1234/v1']])A.equal(P.checkUrl(t).url,u);
 for(const t of['http://evil.com/v1','javascript:alert(1)','','https://a:b@x.com','file:///etc'])A(P.checkUrl(t).error,t);
 const lists={openai:{data:[{id:'gpt-6-astra'},{id:'text-embedding-3'}]},gemini:{models:[{name:'models/gemini-3.6-flash',displayName:'Flash',supportedGenerationMethods:['generateContent']},{name:'models/embed',supportedGenerationMethods:['embedContent']}]},openrouter:{data:[{id:'a/see',architecture:{input_modalities:['text','image'],output_modalities:['text']}},{id:'a/blind',architecture:{input_modalities:['text']}}]}};
 for(const[id,want]of[['openai',['gpt-6-astra']],['gemini',['gemini-3.6-flash']],['openrouter',['a/see','a/blind']]])A.deepEqual((await P.listModels({...P.PROVIDERS[id],id,type:id},async q=>{A.equal(q.method,'GET');A.equal(q.body,null);return{status:200,body:JSON.stringify(lists[id])}})).map(m=>m.id),want);

 // two models from two services: each request goes to its own address with its own key
 const mix=app({settings:JSON.stringify({endpoints:{ds:{type:'compatible',name:'DeepSeek',url:'https://api.deepseek.com'}},rapid:{id:'ds',model:'deepseek-flash'},review:{id:'anthropic',model:'claude-opus-5-6'}})});mix.g.q=[{photos:[photo],note:'',at:Date.now()}];mix.run('onQueue()');await tick();
 A.equal(mix.calls[0][1].url,'https://api.deepseek.com/chat/completions');A.equal(mix.calls[0][1].auth.key,'ds');A.equal(mix.calls[0][1].body.model,'deepseek-flash');
 mix.run(`onApi('${mix.calls[0][0]}',400,'{"error":{"message":"This response_format type is unavailable now"}}')`);await tick();mix.g.r=JSON.stringify({choices:[{finish_reason:'stop',message:{content:text}}]});mix.run(`onApi('${mix.calls[1][0]}',200,r)`);await tick();let mm=JSON.parse(mix.F[key(0)]).meals[0];A.equal(mm.status,'done',mm.error);A.equal(mm.service,'ds');A.equal(mm.reads[0].by,'DeepSeek');
 A.equal(mix.run(`stronger(${JSON.stringify(mm)},true).model`),'claude-opus-5-6');mix.run(`work('${key(0)}','${mm.id}')`);await tick();A(!mix.calls[2][1].body.response_format,'it remembers the schema was refused');mix.run(`onApi('${mix.calls[2][0]}',200,r)`);await tick();
 mix.run(`review('${key(0)}')`);await tick();const rq=mix.calls.at(-1)[1];A.equal(rq.url,'https://api.anthropic.com/v1/messages');A.equal(rq.auth.key,'anthropic');A.equal(rq.body.model,'claude-opus-5-6');
 // a service that takes a schema and ignores it gets asked again in words
 const gl=app({settings:JSON.stringify({endpoints:{z:{type:'compatible',name:'Z',url:'https://api.z.ai/api/paas/v4'}},rapid:{id:'z',model:'glm-5.4'},review:{same:true}})});gl.g.q=[{photos:[],note:'toast',at:Date.now()}];gl.run('onQueue()');await tick();gl.g.r=JSON.stringify({choices:[{finish_reason:'stop',message:{content:'{"food":"toast"}'}}]});gl.run(`onApi('${gl.calls[0][0]}',200,r)`);await tick();A.equal(gl.calls.length,2);A.match(gl.calls[1][1].body.messages[0].content,/JSON Schema/);A.equal(gl.run('review1().model'),'glm-5.4');
 // a review model that can't see is never offered for photos, and removing its service falls back to the rapid one
 mix.run("setPick('review',{id:'ds',model:'deepseek-v4-pro',blind:true})");A.equal(mix.run("stronger({model:'deepseek-flash',service:'ds'},true)"),null);A.equal(mix.run("stronger({model:'deepseek-flash',service:'ds'}).model"),'deepseek-v4-pro');
 // from 2.9: the first change to one model leaves the other where it was
 const up=app({settings:JSON.stringify({endpoint:'anthropic',model:'claude-haiku-5-5',endpoints:{anthropic:{smart:'claude-opus-5-6'},ds:{type:'compatible',url:'https://api.deepseek.com'}}})});A.deepEqual([up.run('rapid().model'),up.run('review1().model')],['claude-haiku-5-5','claude-opus-5-6']);up.run("setPick('rapid',{id:'ds',model:'deepseek-flash'})");A.deepEqual([up.run('rapid().id'),up.run('review1().model')],['ds','claude-opus-5-6']);

 // ---- coach: made-up exercises are dropped, joined ones share a letter
 const k=app(old);k.run("for(const n of['Bench Press (Barbell)','Dumbbell Row'])addGear(fromLibrary(LIBRARY.find(e=>e.name===n)))");k.run("planRoutines({goal:'x'})");await tick();const ex=(name,o={})=>({name,sets:3,reps_low:8,reps_high:12,rest_seconds:90,superset_with_next:false,note:'',...o});
 k.g.r=JSON.stringify({content:[{type:'text',text:JSON.stringify({summary:'S',days:[{name:'A',exercises:[ex('bench press (barbell)',{superset_with_next:true}),ex('Dumbbell Row'),ex('Moon Press')]}]})}]});k.run(`onApi('${k.calls.at(-1)[0]}',200,r)`);await tick();const dp=J(k.run('draftPlan'));A.equal(dp.status,'done');A.deepEqual(dp.days[0].blocks.map(b=>[b.ex,b.ss]),[['Bench Press (Barbell)','A'],['Dumbbell Row','A']]);
 k.run("askData('how much bench?')");await tick();A.match(k.calls.at(-1)[1].body.messages[0].content[0].text,/Bench Press \(Barbell\) \(Chest[^\n]*\n {2}\d{4}-\d\d-\d\d: [^\n]*×/);k.run("reviewWorkout('h')");await tick();A.match(JSON.stringify(k.calls.at(-1)[1].body.messages),/80 kg × 12/);

 // ---- backup round trip, and the Excel file
 a.run("saveRoutines([{id:'r1',name:'Push',blocks:[]}]);addExercise({name:'My Press',muscle:'Chest',equip:'Machine',kind:'w'});exportAll();exportXlsx()");const z=app();z.g.t=a.g.out;z.run('restore(t)');
 A.equal(z.run('training.list.length'),a.run('training.list.length'));A.equal(z.run('routines.list[0].name'),'Push');A.equal(z.run("findExercise('My Press').equip"),'Machine');A.equal(z.run(`body.days['${key(-9)}'].fat.pct`),17);A.equal(z.run('training.list[0].blocks[0].sets[1].kg'),85);
 // ---- finishing two close together keeps both, and records follow edits and deletes of earlier ones
 {const r=app();r.run("addGear({name:'Bench',equip:'Barbell',kind:'w',main:['Chest'],help:[]});gear.since=0");
  const done=(min,kg)=>r.run(`startWorkout(null);saveActive({...active,start:Date.now()-${min}*60000,blocks:[newBlock('Bench')]});setSet(0,0,{kg:${kg},reps:8});logSet(0,0);finishWorkout(false)`);
  const one=done(20,60),two=done(2,70);A.equal(r.run('training.list.length'),2);const rec=()=>r.run(`training.list.find(w=>w.id==='${two}').records.length`);A(rec()>0);
  r.run(`editWorkout(training.list.find(w=>w.id==='${one}'));setSet(0,0,{kg:100});finishWorkout(false)`);A.equal(rec(),0);r.run(`removeWorkout('${one}')`);A.equal(rec(),0);
  r.run(`training={...training,list:[{id:'f',start:1,end:2,from:'forkcast',blocks:[{ex:'Bench',sets:[{type:'normal',kg:50,reps:8}]}]},...training.list]};gear={...gear,since:0};rerecord(0)`);A(rec()>0);}
 // ---- raising an earlier weight takes away a later record it beats, and the feed names the set that made a record
 {const r=app();r.run("addGear({name:'Bench',equip:'Barbell',kind:'w',main:['Chest'],help:[]});gear.since=0");
  const done=(daysAgo,sets)=>r.run(`startWorkout(null);saveActive({...active,start:Date.now()-${daysAgo}*864e5,blocks:[{...newBlock('Bench'),sets:${JSON.stringify(sets)}.map(([kg,reps])=>({...newSet(),kg,reps,done:Date.now()}))}]});finishWorkout(false)`);
  done(9,[[80,8]]);const two=done(5,[[85,8]]),four=done(3,[[87.5,8],[90,5]]),find=id=>`training.list.find(w=>w.id==='${id}')`,heavy=()=>r.run(`${find(four)}.records.some(x=>x.kind==='weight')`);
  A(heavy());A.equal(r.run(`recordSet(blocksOf(${find(four)})[0],${find(four)}.records).kg`),90);
  r.run(`editWorkout(${find(two)});setSet(0,0,{kg:92.5});finishWorkout(false)`);A(!heavy());}
 // ---- sport sessions: saved as workouts with no sets, joined to the phone's copy, never doubled
 {const s=app({settings:JSON.stringify({goals:{energy_kcal:2400,carbs_g:300,fat_g:70},aim:'same'}),profile:JSON.stringify({sex:'f',age:22,height:168,weight:59,sessions:2,sport:4,sportMins:90})});
  const start=new Date().setHours(0,5,0,0),ph={id:'ph1',start:start+6e4,end:start+91*6e4,title:'Soccer',type:'soccer'},health=()=>{s.g.h=JSON.stringify({allowed:true,workouts:[ph],weights:[],fat:[]});s.run("onHealth('on',h)")},n=()=>s.run('training.list.length');
  health();s.run(`saveSession({kind:'match',effort:'hard',start:${start},mins:90,name:'Football'})`);A.equal(n(),1,'linked, not doubled');A.equal(s.run('training.list[0].phone'),'ph1');A.equal(s.run('training.list[0].title'),'Football match');health();A.equal(n(),1);
  const f=s.run('fuelFor(today())');A(f.kcal>0);A.equal(s.run('dayGoals(today()).energy_kcal'),2400+f.kcal);A(s.run('dayGoals(today()).carbs_g')>300);s.run('saveSettings({fuel:false})');A.equal(s.run('dayGoals(today()).energy_kcal'),2400);
  A.equal(s.run('workoutsOn(today())[0].session_load'),630);const sheet=s.run("tables().find(x=>x.name==='Workouts')"),col=h=>sheet.rows[0][sheet.cols.findIndex(c=>c.h===h)];A.equal(col('kind'),'match');A.equal(col('session_load'),630);
  // moved by hand, it stays moved when the phone syncs again
  s.run(`setTimes(training.list[0].id,${start-864e5},75)`);health();A.equal(n(),1);A.equal(s.run('training.list[0].start'),start-864e5);s.run('removeWorkout(training.list[0].id)');health();A.equal(n(),0);
  // the phone can also be second
  s.run(`training={list:[]};saveSession({kind:'match',effort:'easy',start:${start},mins:90})`);health();A.equal(n(),1);A.equal(s.run('training.list[0].phone'),'ph1');
  // a past gym workout takes the time you say, not the time spent typing
  s.run(`training={list:[]};startPast(${start-2*864e5},50);saveActive({...active,blocks:[newBlock('Split Squat')]});setSet(0,0,{kg:10,reps:10});logSet(0,0);finishWorkout(false)`);const w=J(s.run('training.list[0]'));A.equal(w.start,start-2*864e5);A.equal(w.end-w.start,50*6e4);A.equal(w.blocks[0].side,true,'split squats are one side at a time');
  A.equal(s.run('volume({blocks:[{ex:"x",side:true,sets:[{type:"normal",kg:10,reps:8}]}]})'),160);A.equal(s.run('volume({blocks:[{ex:"Split Squat",sets:[{type:"normal",kg:10,reps:8}]}]})'),80,'old data keeps its meaning');
  // cycle notes are exported, and reach AI only with a question about training or energy, and only while turned on
  s.run("editBody(today(),{cycleDay:14,period:true})");A(!/cycle_day/.test(s.run("snapshot('why is my energy low?')")));s.run('saveSettings({cycle:true})');A(/cycle_day/.test(s.run("snapshot('why is my energy low?')")));A(!/cycle_day/.test(s.run("snapshot('what should I cook?')")));A(!/cycle|period/.test(JSON.stringify(s.run('checkInBrief(today())'))));
  // far under for four full days: said once
  const meals=()=>`[{id:'a',time:'08:00',photos:[],items:[{quantity:1,per_basis:{energy_kcal:300}}]},{id:'b',time:'12:00',photos:[],items:[{quantity:1,per_basis:{energy_kcal:300}}]},{id:'c',time:'18:00',photos:[],items:[{quantity:1,per_basis:{energy_kcal:300}}]}]`;
  for(const i of[1,2,3])s.run(`editDay('${key(-i)}',d=>d.meals.push(...${meals()}))`);A.equal(s.run('lowFuel()'),false);s.run(`editDay('${key(-4)}',d=>d.meals.push(...${meals()}))`);A.equal(s.run('lowFuel()'),true);s.run('saveSettings({lowFuelSeen:today()})');A.equal(s.run('lowFuel()'),false);}
 // ---- planned sessions, match day, a goal under the floor, another day
 {const D=864e5,pro={sex:'f',age:22,height:168,weight:62,day:'mix',sessions:2,sport:4,sportMins:90},goals={energy_kcal:2400,protein_g:105,carbs_g:325,fat_g:75};
  const s=app({settings:JSON.stringify({goals,aim:'gain'}),profile:JSON.stringify(pro)});
  s.run("saveSession({kind:'match',effort:'hard',start:Date.now()+864e5,mins:90})");A.equal(s.run('training.list[0].planned'),true);A.equal(s.run('toConfirm().length'),0);
  A(s.run('fuelledGoals(today()).carbs_g')>325,'the day before a match leans to carbs');A.equal(s.run('fuelledGoals(today()).energy_kcal'),2400);
  s.run(`editDay('${key(-1)}',d=>d.meals.push({id:'x',time:'18:00',photos:[],items:[{quantity:1,per_basis:{energy_kcal:442}}]}));editDay('${key(-1)}',d=>d.complete=true)`);
  A.equal(s.run('carryFor(today()).kcal'),240);A.equal(s.run("carryFor(shift(today(),1)).kcal"),0,'never on top of match day');
  s.run('saveTraining(training.list.map(w=>({...w,start:Date.now()-2*36e5,end:Date.now()-36e5})))');A.equal(s.run('toConfirm().length'),1);s.run("confirmPlanned(training.list[0].id,'allout')");A.equal(s.run('toConfirm().length'),0);A.equal(s.run('training.list[0].sport.effort'),'allout');
  A.equal(s.run("carbForward({energy_kcal:900,protein_g:105,carbs_g:325,fat_g:75}).carbs_g"),325,'macros already over the calories are left alone');
  s.run("saveSession({kind:'walk',effort:'easy',start:Date.now()-10*864e5,mins:120})");A.equal(s.run('bigSession(shift(today(),-10))'),undefined,'a long walk is not a big day');
  // a calorie goal: carbs and fat follow; under the floor it is never lowered or praised
  s.run('setCalories(2000)');const g=J(s.run('settings.goals'));A.equal(g.protein_g,105);A(Math.abs((g.protein_g*4+g.carbs_g*4+g.fat_g*9)/2000-1)<0.05,JSON.stringify(g));
  s.run('setCalories(900)');A(s.run('myFloor()')>1400);A.equal(s.run("goalRange('energy_kcal',900).low"),true);
  // one very low day with hard training is said once
  const t=app({settings:JSON.stringify({goals,aim:'gain'}),profile:JSON.stringify(pro)});
  t.run(`saveSession({kind:'field',effort:'hard',start:Date.now()-864e5,mins:90});editDay('${key(-1)}',d=>{d.complete=true;d.meals.push({id:'y',time:'20:00',photos:[],items:[{quantity:1,per_basis:{energy_kcal:442}}]})})`);
  A.equal(t.run('lowKind().kind'),'hard');t.run('saveSettings({lowFuelSeen:today()})');A.equal(t.run('lowKind()'),null);
  // an entry moves to another day, and "yesterday" in a note is read
  t.run(`moveMeal('${key(-1)}','y','${key(-3)}')`);A.equal(t.run(`loadDay('${key(-3)}').meals.length`),1);A.equal(t.run(`loadDay('${key(-1)}').meals.length`),0);
  t.run("queue=[{photos:[],note:'yesterday lunch, a pie',at:Date.now()}];Native.takeQueue=()=>JSON.stringify(queue.splice(0));onQueue()");A.equal(t.run(`loadDay('${key(-1)}').meals[0].time`),'12:30');}
 // ---- a fortnight of following the app, as asked, and with a big and a small rest day: training fuel plus carry-over lands within 5% of what was meant
 for(const aim of['lose','same','gain']){const p={sex:'f',age:22,height:168,weight:59,day:'mix',sessions:2,sport:4,sportMins:90,aim},B=require('../core/body.js'),base=B.startingGoals(p).goals;
  for(const [hard,mins] of[[3,90],[4,90],[5,90],[4,120],[2,60]])for(const blips of[{},{9:1.4,2:0.7}]){const s=app({settings:JSON.stringify({goals:base,aim}),profile:JSON.stringify(p)});let ate=0,meant=0;
   for(let ago=14;ago>=1;ago--){const k=key(-ago),n=(14-ago)%7;if(n<hard)s.run(`saveSession({kind:'match',effort:'hard',start:new Date('${k}T10:00').getTime(),mins:${mins}})`);
    const g=s.run(`dayGoals('${k}').energy_kcal`),kcal=Math.round(g*(blips[ago]||1));ate+=kcal;A(g>=base.energy_kcal*0.9-10,'never cut hard');
    s.run(`editDay('${k}',d=>d.meals.push(...['08:00','12:00','18:00'].map((time,i)=>({id:'${k}'+i,time,photos:[],items:[{quantity:1,per_basis:{energy_kcal:${kcal}/3}}]}))))`);}
   // meant: the goal each day, plus the share of training the goal didn't assume: what each session costs over a usual one, and whole sessions over the usual number
   const usual=B.netKcal(7,59,p.sportMins),beyond=2*(hard*Math.max(0,B.sportKcal('match','hard',59,mins)-usual)+Math.max(0,hard-p.sport)*usual);meant=14*base.energy_kcal+beyond*(aim==='lose'?0.5:1);
   A(Math.abs(ate/meant-1)<=0.05,JSON.stringify([aim,hard,mins,blips,Math.round(ate),Math.round(meant)]));}}
 // ---- a routine's own targets come before the model's
 {const s=app();s.run("addGear(fromLibrary(LIBRARY.find(e=>e.name==='Bulgarian Split Squat')));addGear({name:'Box Jump',equip:'Bodyweight',kind:'b',main:['Quads'],help:['Glutes']});addGear({name:'Nordic',equip:'Bodyweight',kind:'b',main:['Hamstrings'],help:[]});gear.since=0");
  const bl=(ex,o)=>({ex,note:'',rest:60,ss:'',sets:[{type:'normal',kg:null,reps:o.hi||null},{type:'normal',kg:null,reps:o.hi||null}],...o}),go=b=>s.run(`discardWorkout();startWorkout({id:null,name:'P',blocks:${JSON.stringify(b)}})`);
  go([bl('Box Jump',{lo:3,hi:3}),bl('Nordic',{})]);A.equal(s.run('hintFor(active.blocks[0],0).reps'),3,'planned reps');A.equal(s.run('hintFor(active.blocks[1],0).reps'),null,'no number before a first go');A.equal(s.run('adviceFor(active.blocks[1]).open'),true);
  s.run('setSet(1,0,{reps:6,left:2});logSet(1,0)');A.equal(s.run('hintFor(active.blocks[1],1).reps'),6,'then it builds from that');
  s.run("discardWorkout();startWorkout(null);saveActive({...active,blocks:[newBlock('Bulgarian Split Squat')]});setSet(0,0,{kg:20,reps:8});logSet(0,0);finishWorkout(false)");
  go([bl('Bulgarian Split Squat',{lo:4,hi:4,load:0.7,note:'Fast'})]);const h=J(s.run('hintFor(active.blocks[0],0)'));A.equal(h.reps,4);A.equal(h.kg,15,'about 70% of 20, on a 2.5 step');
  A.equal(s.run('loadOf({note:"Per leg, fast, lighter than Day 1"})'),0.8);
  // started from a routine, its note is the pinned one and still counts
  go([bl('Bulgarian Split Squat',{lo:4,hi:4,note:'Lighter than Day 1'})]);A.equal(s.run('hintFor(active.blocks[0],0).kg'),15,'80% of 20, on a 2.5 step');A.equal(s.run('offRangeFine("Box Jump","w")'),true);A.equal(s.run('offRangeFine("Bench Press (Barbell)","w")'),false);}
 // ---- routines stay yours: weights and reps are kept without asking, anything else only if you say so
 {const r=app({gear:JSON.stringify({since:0,gyms:[],gym:null,list:[],pending:[]})}),blocks=[['Bench Press (Barbell)',['warmup','normal','normal']],['Bicep Curl (Dumbbell)',['normal','normal']]].map(([ex,t],i)=>({id:'r'+i,ex,note:i?'':'Seat 3',rest:0,ss:'',sets:t.map(type=>({type,kg:40,reps:8}))}));
  r.run(`saveRoutines([{id:'p',name:'Push',blocks:${JSON.stringify(blocks)}}])`);const start=()=>r.run("startWorkout(routines.list[0])"),changes=()=>J(r.run("routineChanges(routines.list[0],active.blocks)")),saved=()=>J(r.run('routines.list[0].blocks'));
  start();A.equal(r.run('active.blocks[0].note'),'');A.equal(r.run('active.blocks[0].pin'),'Seat 3');r.run("setSet(0,1,{kg:50,reps:6});logSet(0,1);setSet(0,0,{kg:20,reps:10});logSet(0,0)");A.deepEqual(changes(),[]);r.run('finishWorkout(false)');
  A.deepEqual(saved()[0].sets.map(s=>[s.kg,s.reps]),[[20,10],[50,6],[40,8]],'new weights are kept, unticked sets as they were');A.equal(saved()[0].note,'Seat 3');A.equal(saved()[0].id,'r0');
  // a swap, an added drop set and a one-off note, then keep it as it was
  const was=saved();start();r.run("saveActive({...active,blocks:active.blocks.map((b,i)=>i?b:{...b,ex:'Chest Press (Machine)',note:'bench taken',pin:'',sets:[...b.sets,newSet('drop')]})});setSet(0,1,{kg:60,reps:8});logSet(0,1)");
  A.deepEqual(changes(),['Swapped Bench Press (Barbell) for Chest Press (Machine)','Chest Press (Machine): 3 sets, not 2']);r.run('finishWorkout(false)');A.deepEqual(saved(),was);A.equal(r.run("training.list.at(-1).blocks[0].note"),'bench taken');
  start();r.run("saveActive({...active,blocks:[active.blocks[1],{...active.blocks[0],note:'today only'},newBlock('Plank')]});setSet(1,1,{kg:50,reps:8});logSet(1,1)");A.deepEqual(changes(),['Changed the order'],'an added exercise that was never done is left out');
  r.run('finishWorkout(true)');A.deepEqual(saved().map(b=>[b.ex,b.note,b.id]),[['Bicep Curl (Dumbbell)','','r1'],['Bench Press (Barbell)','Seat 3','r0']]);
  start();r.run("saveActive({...active,blocks:[active.blocks[0]]});setSet(0,0,{kg:10,reps:8});logSet(0,0)");A.deepEqual(changes(),['Removed Bench Press (Barbell)']);r.run('discardWorkout()');
  // ---- rest: nothing chosen means the usual rest, longer for heavy barbell lifts. Only picking Off is off
  const rest=b=>{r.g.b=b;return r.run('restOf(b)')};A.equal(rest({ex:'Bicep Curl (Dumbbell)',rest:0}),120);A.equal(rest({ex:'Bench Press (Barbell)',rest:0}),180);A.equal(rest({ex:'Bench Press (Barbell)',rest:0,off:true}),0);A.equal(rest({ex:'Bench Press (Barbell)',rest:90}),90);
  r.run('saveSettings({rest:90})');A.equal(rest({ex:'Bench Press (Barbell)'}),90);r.run('saveSettings({autoRest:false,rest:120})');A.equal(rest({ex:'Bench Press (Barbell)',rest:0}),0);r.run('saveSettings({autoRest:true})');
  start();r.run("setSet(0,0,{kg:10,reps:8});logSet(0,0)");A(r.run('active.restUntil')>Date.now()+110e3,'a routine with nothing chosen starts the timer');r.run('discardWorkout()');}
 // ---- the set line shows a best as soon as it's logged, the same one the summary names
 {const before=[{blocks:[{ex:'Deadlift (Barbell)',sets:[{type:'normal',kg:152.5,reps:6}]}]}],live=[{ex:'Deadlift (Barbell)',sets:[{type:'warmup',kg:200,reps:1,done:1},{type:'normal',kg:160,reps:6,done:2},{type:'normal',kg:160,reps:6,done:3},{type:'normal',kg:170,reps:2}]}];
  const best=()=>[...W.bestSets(live,before)].map(s=>live[0].sets.indexOf(s));A.deepEqual(best(),[1]);live[0].sets[3].done=4;A.deepEqual(best().sort(),[1,3]);A.deepEqual([...W.bestSets(live,[])],[],'the first time is no record');}
 // ---- the export has the note typed on an exercise, and questions can see every month
 {const t=Date.now()-200*864e5,r=app({workouts:JSON.stringify({list:[{id:'o',start:t,end:t+36e5,title:'Pull',type:'strength',from:'forkcast',blocks:[{id:'b',ex:'Deadlift (Barbell)',note:'mixed grip',ss:'',sets:[{type:'normal',kg:100,reps:5},{type:'normal',kg:100,reps:5}]}]}]})});
  const sets=J(r.run("tables().find(s=>s.name==='Sets')")),n=sets.cols.findIndex(c=>c.h==='note');A.deepEqual(sets.rows.map(x=>x[n]),['mixed grip','']);
  A.match(r.run('snapshot()'),/Monthly bests over the whole history[^]*\d{4}-\d\d,Deadlift \(Barbell\),1,116\.7,1000/);}
 // ---- one number, one name: set names as the table shows them, loadable weights, one best and latest max, commas
 {const sets=['warmup','warmup','normal','drop','failure'].map(type=>({type}));A.deepEqual(sets.map((x,i)=>W.setName(sets,i).name),['warm-up 1','warm-up 2','set 1','drop set','set 2']);
  A.equal(W.setName([{type:'warmup'},{type:'normal'}],0).name,'warm-up');A.equal(W.loadable(43.75),42.5);A.equal(W.loadable(12),20);A.equal(W.loadable(97,true),95);
  A.equal(W.maxes([]),null);A.deepEqual(W.maxes([{e1rm:116.7},{e1rm:110.8}]),{best:116.7,latest:110.8});A.equal(W.countText([{type:'warmup'},{type:'normal'}]),'1 set, plus 1 warm-up');
  const blocks=[{sets:[{done:1},{done:null}]},{sets:[{done:2},{done:null}]},{sets:[{done:null}]}];A.deepEqual(W.nextSet(blocks),[1,1],'stays with what you last logged');
  blocks[1].sets[1].done=3;A.deepEqual(W.nextSet(blocks),[2,0],'then down');blocks[2].sets[0].done=4;A.deepEqual(W.nextSet(blocks),[0,1],'and back to what was skipped');
  const two=[{id:'a',sets:[{done:10},{done:null}]},{id:'b',sets:[{done:null}]}];A.equal(W.currentBlock(two),0);A.equal(W.currentBlock(two,{id:'b',t:11}),1,'opening another exercise makes it the current one');
  A.deepEqual(W.nextSet(two,{id:'b',t:11}),[1,0]);A.equal(W.currentBlock(two,{id:'b',t:5}),0,'until a later set is logged elsewhere');A.equal(W.currentBlock(two,{id:'gone',t:11}),0);}
 // ---- the finish line, what to repeat, and a warm-up's shorter rest
 {const t=Date.now(),day=864e5,w=(id,ago,title,kg,more={})=>({id,start:t-ago*day,end:t-ago*day+36e5,title,type:'strength',from:'forkcast',blocks:[{id:'b',ex:title==='Pull'?'Deadlift (Barbell)':'Bench Press (Barbell)',note:'',rest:120,ss:'',sets:[{type:'normal',kg,reps:5,done:1}]}],...more});
  const list=[w('1',9,'Push',100),w('2',8,'Pull',150),w('3',5,'Push',110),w('4',4,'Pull',150),w('5',0,'Push',75)],r=app({workouts:JSON.stringify({list})}),line=(x,l=list)=>r.run(`finishLine(${JSON.stringify(x)},${JSON.stringify(l)})`);
  A.equal(line(list[4]),'175 kg less than last Push.');A.equal(line(list[0],[list[0]]),'First one done.');A.equal(line({...list[4],records:[{ex:'Bench Press (Barbell)'}]}),'New records on 1 exercise.');
  A.equal(r.run('likelyNext().name'),'Pull','Push was done today');A.equal(r.run('kgText(1234.5)'),'1,234.5 kg');
  A.equal(r.run("warmupKg('Bench Press (Barbell)',43.75)"),42.5);A.equal(r.run("warmupKg('Bicep Curl (Dumbbell)',7)"),7);
  A.equal(r.run("restAfter({rest:180},{type:'warmup'})"),60);A.equal(r.run("restAfter({rest:30},{type:'warmup'})"),30);A.equal(r.run("restAfter({rest:180},{type:'normal'})"),180);}
 // ---- a typed 0 is a missed set: kept as 0, no volume or record, and the weight comes down
 {const gear=JSON.stringify({since:0,gyms:[],gym:null,pending:[],list:[{id:'g',name:'Squat (Barbell)',type:'Squat (Barbell)',kind:'w',equip:'Barbell',start:{Quads:1},step:2.5}]}),m=app({gear,settings:'{}'}),B=(reps,o={})=>({type:'normal',kg:100,reps,done:1,...o});
  m.run("startWorkout(null);saveActive({...active,blocks:[newBlock('Squat (Barbell)')]})");m.run('Object.assign(active.blocks[0].sets[0],{kg:100,reps:0})');A.equal(m.run('logSet(0,0)'),true);A.equal(m.run('active.blocks[0].sets[0].reps'),0);
  A(m.run('hintFor(active.blocks[0],1).kg<100'),'the next set asks for less');A.notEqual(m.run('hintFor(active.blocks[0],1).reps'),0);A.equal(m.run('asksLeft(active.blocks[0],0)'),false);
  A.equal(m.run("setText(active.blocks[0].sets[0],'w')"),'100 kg × 0');A.equal(W.complete({kg:0,reps:0},'w'),true);A.equal(W.complete({secs:0},'t'),true);A.equal(W.complete({reps:null},'b'),false);A.equal(W.complete({reps:5,bad:{reps:'x'}},'b'),false);
  m.run('finishWorkout(false)');A.equal(m.run('volume(training.list[0])'),0);A.equal(m.run('Object.keys(bests(training.list[0])).length'),0);A.equal(m.run('training.list[0].blocks[0].sets[0].reps'),0);
  const last={block:{sets:[B(0)]}};A(W.suggest1(last,{hi:8},{kind:'w',name:'Squat'}).kg<100);A(W.suggest1({block:{sets:[B(0,{kg:20})]}},{hi:8},{kind:'w',name:'Assisted Pull Up'}).kg>20);}
 fs.writeFileSync('/tmp/f.xlsx',Buffer.from(a.g.file,'base64'));console.log('train ok');
})().catch(e=>{console.error(e);process.exit(1)});
