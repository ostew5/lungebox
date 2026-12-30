const N=require('../core/nutrition.js'),A=require('assert');
const item={name:'Weet-Bix',count_seen:5,how_worked_out:'5 biscuits, label serving is 2',basis:'1 serving (30 g)',quantity:2.5,energy:447,energy_unit:'kJ',protein_g:3.7,carbs_g:20.1,fat_g:.4,saturated_fat_g:.1,sugar_g:1,fibre_g:3.3,sodium_mg:null,source:'label',source_detail:'Photo 2',confidence:'high'};
const ok=(items,extra={})=>({status:200,body:JSON.stringify({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify({meal_name:'x',items,problem:''})}],usage:{},...extra})});
const opts={model:'claude-haiku-5-5',search:true,country:'AU',timezone:'Australia/Brisbane'},meal={photos:['a','b'],note:'I ate 3'};
(async()=>{
 let r=await N.analyse(meal,opts,async()=>ok([item])); let t=N.totals(r.items);
 A(Math.abs(t.energy_kcal-447/4.184*2.5)<1e-9); A.equal(t.protein_g,9.25); A.equal(t.sodium_mg,0); A.equal(r.items[0].per_basis.sodium_mg,null);
 // pause_turn continues with the assistant content, search count is kept
 let n=0;r=await N.analyse(meal,opts,async q=>{n++;if(n===1)return{status:200,body:JSON.stringify({stop_reason:'pause_turn',content:[{type:'server_tool_use'}],usage:{server_tool_use:{web_search_requests:1}}})};A.equal(q.messages.length,2);return ok([{...item,source:'web'}])});
 A.equal(r.items[0].source,'web');
 r=await N.analyse(meal,opts,async()=>ok([{...item,source:'web'}])); A.equal(r.items[0].source,'estimate');
 for(const [s,b,re] of [[401,'{"error":{"message":"x"}}',/API key/],[0,'No internet connection',/No internet/],[400,'{"error":{"message":"credit balance too low"}}',/credit/],[529,'<html>',/trouble/]]) await A.rejects(N.analyse(meal,opts,async()=>({status:s,body:b})),re);
 await A.rejects(N.analyse(meal,opts,async()=>ok([])),/No food/);
 const q=N.buildRequest(meal,opts); A.equal(q.messages[0].content.filter(c=>c.type==='photo').length,2);
 const s=JSON.stringify(q.output_config); A(!/minimum|oneOf|nullable/.test(s));
 const at=h=>N.dayFraction(new Date(2026,11,28,h),'07:00','21:00'); A.equal(at(14),.5);A.equal(at(5),0);A.equal(at(23),1);
 const P=(...a)=>N.pace(...a).state;
 // ---- where you'd be by now
 {const B=(h,m=0,k='target',g=2800)=>N.byNow(k,g,N.dayFraction(new Date(2026,11,28,h,m),'07:00','21:00'));
 A.equal(B(6),null);A.equal(B(7),null);A.equal(B(10,30),700);A.equal(B(14),1400);A.equal(B(17,30),2100);A.equal(B(21),null);A.equal(B(23),null);
 A.equal(B(14,0,'reach',150),75);A.equal(B(14,0,'flex',300),150);A.equal(B(14,0,'limit',2300),null);A.equal(B(14,0,'target',0),null);A.equal(N.byNow('target',2800,N.dayFraction(new Date(2026,11,28,14),'21:00','07:00')),null);
 const L=(have,by,o)=>N.byNowLine(have,by,2800,o);
 A.equal(L(280,640),"About 640 kcal by now. You're 360 behind.");A.equal(L(500,640),"About 640 kcal by now. You're on pace.");A.equal(L(1200,640),"About 640 kcal by now. You're 560 ahead.");A.equal(L(3400,1400),"About 1,400 kcal by now. You're 2,000 ahead.");
 A.equal(L(280,640,{losing:true}),'About 640 kcal by now. No need to catch up.');A.equal(L(280,640,{losing:true,quiet:true}),'About 640 kcal by now.');
 A.equal(L(500,2400,{losing:true,under:true}),'About 2,400 kcal by now. If that was all, add a meal or a snack.');A.equal(L(0,3),'');
 A.equal(L(280,640,{unit:'kJ',per:4.184}),"About 2,680 kJ by now. You're 1,510 behind.");}
 A.equal(P('reach',40,150,.5),'behind');A.equal(P('reach',75,150,.5),'on');A.equal(P('reach',150,150,.5),'hit');A.equal(P('reach',100,150,null),'short');
 A.equal(P('target',2300,2000,.5),'over');A.equal(P('target',1500,2000,.5),'ahead');A.equal(P('target',1950,2000,null),'hit');A.equal(P('limit',500,2000,.5),'under');A.equal(P('limit',2001,2000,1),'over');
 const m3={photos:['a','b','c'],note:''},rq=c=>N.analyse(m3,opts,async()=>({status:200,body:JSON.stringify({stop_reason:'end_turn',usage:{},content:[{type:'text',text:JSON.stringify({meal_name:'x',items:[item],meal_photo:c,problem:''})}]})}));
 A.equal((await rq(2)).cover,'b');A.equal((await rq(9)).cover,'a');A.equal((await rq(null)).cover,'a');A.equal((await N.analyse({photos:[],note:'x'},opts,async()=>ok([item]))).cover,null);
 // ---- answers that don't hold to the schema
 {const s=N.clean({items:[{name:'Rice',quantity:'2',energy:'1,500',energy_unit:'kcal',protein_g:'10',carbs_g:'100',fat_g:'2'}]},0).items[0];A.equal(s.quantity,2);A.equal(s.per_basis.energy_kcal,1500);
  const big=N.clean({items:[{quantity:1,energy:1e9,energy_unit:'kcal'}]},0).items[0];A.equal(big.per_basis.energy_kcal,10000);A.equal(big.name,'Food');
  A.throws(()=>N.clean({items:[{name:'Rice',quantity:1,protein_g:5,carbs_g:60,fat_g:1}]},0),/without calories/);
  await A.rejects(N.analyse(meal,opts,async()=>ok([{...item,energy:'',protein_g:10,carbs_g:60}])),/without calories/);
  const text=o=>async()=>({status:200,body:JSON.stringify({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(o)}]})});
  const i=(await N.suggest({photos:[],note:''},{},'m',text({ideas:[{title:'Eggs',energy_kcal:'300'},{title:'Nothing'}]}))).ideas;A.equal(i.length,1);A.deepEqual([i[0].portions,i[0].to_buy],[[],[]]);A.equal(N.ideaItem(i[0]).per_basis.energy_kcal,300);}
 console.log('logic ok');
})().catch(e=>{console.error(e);process.exit(1)});
// a part a touch over its whole is rounding, not a misread
{const f=b=>N.faults({per_basis:{energy_kcal:61,protein_g:3.1,fat_g:3.2,saturated_fat_g:1.9,carbs_g:4.8,...b}}).length;A.equal(f({sugar_g:5}),0);A.equal(f({sugar_g:9}),1);}
// the day a note names
{const on=s=>N.dayOfNote(s,'2027-01-11'); // a Monday
 A.equal(on('yesterday (Friday) at 9:30pm'),'2027-01-10');A.equal(on('Saturday lunch'),'2027-01-09');A.equal(on('monday toast'),'2027-01-11');A.equal(on('last Monday'),'2027-01-04');
 for(const s of["yesterday's leftovers",'leftovers from yesterday','before Saturday','Saturday match tomorrow','for Friday','two eggs'])A.equal(on(s),'',s);A.equal(N.timeOfNote('yesterday dinner'),'19:00');}
