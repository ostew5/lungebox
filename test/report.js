// "Your training": the verdicts, on made-up lifters whose real effort and real strength are known.
const A=require('assert'),fs=require('fs'),vm=require('vm'),S=require('../core/strength.js'); // the made-up lifters follow the app's own reps-to-weight curve
const src=fs.readFileSync(__dirname+'/core.js','utf8'),i=src.indexOf('const key='),j=src.indexOf('const tick');const R=__dirname+'/../core/';const {app}=eval('(()=>{'+src.slice(i,j)+';return{app}})()'),J=x=>JSON.parse(JSON.stringify(x)),D=864e5;
const rand=n=>()=>{n=(n*1103515245+12345)%2147483648;return n/2147483648};
const UP=[['Bench Press (Barbell)',100,2.5],['Lat Pulldown (Cable)',95,2.5],['Seated Row (Machine)',90,5],['Lateral Raise (Dumbbell)',16,1],['Bicep Curl (Dumbbell)',22,1],['Triceps Rope Pushdown',38,2.5]],LEG=[['Leg Press (Machine)',220,5],['Leg Extension (Machine)',85,5],['Lying Leg Curl (Machine)',60,2.5],['Standing Calf Raise (Machine)',130,5]];
const isLeg=n=>LEG.some(l=>l[0]===n);
/** gain(ex, w) = real strength gained a week. real(ex) = reps really left. said(ex, real) = what gets logged, or null. days = days ago of each workout. body, nights and weights as saved. */
function lifter({seed=1,weeks=14,gain=()=>.006,real=()=>1.5,said=(n,l)=>l,sets=3,every=[2,2,3],refuse=()=>false,plan=()=>null,split=true,legs=true,goal='muscle',settings={},files={},skip=()=>false}={}){
 const r=rand(seed*7919),a=app({settings:JSON.stringify({trainGoal:goal,search:false,notice:1,...settings}),profile:JSON.stringify({sex:'m',weight:80,height:180,age:24}),...files}),kit=[...UP,...(legs?LEG:[])];
 for(const[n]of kit){a.g.n=n;a.run('addGear(fromLibrary(LIBRARY.find(e=>e.name===n)||(()=>{throw new Error("no "+n)})()))')}
 a.run('gear={...gear,since:0}');const now=Date.now(),list=[],days=[];for(let d=weeks*7,k=0;d>0;d-=every[k++%every.length])days.push(d);
 days.forEach((ago,w)=>{if(skip(ago))return;const t=now-ago*D,day=1+(r()-.5)*.05,todays=split&&legs?(w%2?LEG:UP):kit;let c=t;
  const blocks=todays.map(([n,max,step],b)=>{let worn=1;const own=max*Math.exp(gain(n,ago)*(weeks*7-ago)/7)*day,left0=real(n,ago);
   const out=[];for(let k=0;k<sets;k++){const goalReps=9,ideal=S.loadFor(own,goalReps+1.5),sug=Math.max(step,Math.round(ideal/step)*step),kg=refuse(n)&&r()<.7?Math.max(step,sug-step):Math.max(step,Math.round(S.loadFor(own,goalReps+left0)/step)*step);
    const can=S.repsFor(own*worn,kg),reps=Math.max(3,Math.min(20,Math.round(can-left0-(r()-.5)*.6))),actual=Math.max(0,can-reps),l=said(n,actual,r,ago);c+=18e4;
    out.push({type:'normal',kg,reps,rpe:null,secs:null,km:null,done:c,...(l===null?{}:{left:Math.max(0,Math.min(5,Math.round(l)))}),sug:{kg:refuse(n)?sug:kg,reps,rest:2,fresh:w<4}});worn*=1-.05*Math.max(0,1-actual/4)}
   return{id:'b'+b,ex:n,note:'',rest:120,ss:null,sets:out}});
  const p=plan(todays.map(x=>x[0]),w);list.push({id:'w'+w,start:t,end:c,title:'Workout',type:'strength',from:'forkcast',blocks,records:[],...(p?{plan:p}:{})});});
 a.g.list=list;a.run('saveTraining(list)');const rep=J(a.run('trainingReport()'));return{a,rep,list}}
const key=k=>{const d=new Date(Date.now()-k*D),p=x=>String(x).padStart(2,'0');return`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`};
const nightsOf=h=>JSON.stringify({nights:Object.fromEntries([...Array(90)].map((_,k)=>[key(k),{h,by:'you'}]))}),weights=(from,per)=>JSON.stringify({entries:Object.fromEntries([...Array(90)].map((_,k)=>[key(k),+(from-per*k/7+(k%3-1)*.2).toFixed(2)]))});
/** Sleeps enough, holds their weight, does plenty of sets: nothing left to blame. */
const KNOWN={files:{sleep:nightsOf(7.6),weight:weights(80,0)},settings:{weight:true,aim:'same'},sets:4,every:[2,2]},EASY={real:n=>isLeg(n)?4:1.2,refuse:isLeg,gain:n=>isLeg(n)?0:.006},LIE={gain:()=>0,real:()=>4,said:(n,l)=>l-3};
module.exports={lifter,isLeg,KNOWN,EASY,LIE};
if(require.main===module){
 const all=o=>[1,2,3,4,5].map(seed=>lifter({seed,...o}).rep),states=l=>l.map(r=>r.state),words=r=>JSON.stringify(r,(k,v)=>v===null?undefined:v),bad=/undefined|NaN|"[^"]*\bnull\b[^"]*"|(?<![\d.,])1 (reps|sets)\b/,said=[];
 const is=(name,o,want,more=()=>{})=>{const l=all(o);A.deepStrictEqual([...new Set(states(l))],[want],name+': '+states(l));l.forEach(r=>{said.push([name,r]);more(r)})};
 const doubt=r=>r.truth.rows.filter(x=>x.value==="Doesn't add up");
 // An honest lifter who trains hard is told so, and is never doubted, however slowly they grow.
 is('honest',{},'good',r=>A.strictEqual(doubt(r).length,0));
 is('honest and slow',{...KNOWN,gain:()=>.002},'good',r=>A.strictEqual(doubt(r).length,0));
 // Easy legs.
 is('easy legs',EASY,'slack',r=>{A.strictEqual(r.area,'Legs');A(/legs/.test(r.head)&&r.fixes.length&&r.compare.rows.some(x=>x.behind))});
 // Says hard, never grows, and nothing else explains it.
 is('lies',{...KNOWN,...LIE},'off',r=>{A(doubt(r).length>1);A(/as hard as you say/.test(r.head));A.strictEqual(r.fixTitle.startsWith('Prove it'),true)});
 // The same, when sleep and food aren't logged: a question, never an accusation or praise.
 is('lies, nothing else logged',{...LIE,sets:4,every:[2,2]},'unsure',r=>{A.strictEqual(doubt(r).length,0);A(/sleep/.test(r.lead)&&/don't log yet/.test(r.lead))});
 // Flat for a good reason: that's what gets the blame.
 const why=(name,o,re)=>is(name,{...KNOWN,...LIE,real:()=>1.2,said:(n,l)=>l,...o},'held',r=>{A.strictEqual(doubt(r).length,0,name);A(re.test(r.lead),name+': '+r.lead)});
 why('losing weight',{files:{sleep:nightsOf(7.6),weight:weights(80,-.6)}},/weight|eating/);why('short nights',{files:{sleep:nightsOf(5.6),weight:weights(80,0)}},/sle(ep|pt)/);
 for(const r of all({...KNOWN,...LIE,real:()=>1.2,said:(n,l)=>l,skip:d=>d>24&&d<44})){A(['held','good'].includes(r.state),'time off: '+r.state);A.strictEqual(doubt(r).length,0);said.push(['time off',r])}
 why('getting weaker',{gain:()=>-.004},/weaker/);
 // Not logged at all, no legs, too new, everything easy.
 is('no effort',{said:()=>null},'locked',r=>{A(/^All \d+ of your sets are a mystery/.test(r.head));A(r.locks.length&&r.locks.every(l=>l.have<l.need));A.strictEqual(Object.keys(r.levels).length,0)});
 is('no legs',{legs:false},'none');is('new',{weeks:2},'early');is('all easy',{...KNOWN,real:()=>4.2},'easy');
 // Every goal, pounds, and an empty app: real words everywhere.
 for(const goal of['strength','general','cut','endurance','power','bone'])said.push([goal,lifter({goal}).rep]);said.push(['pounds',lifter({...EASY,settings:{lb:true}}).rep]);
 const none=J(lifter({weeks:0}).a.run('trainingReport()'));A.strictEqual(none.state,'empty');
 for(const[n,r]of said){A(!bad.test(words(r)),n+': '+(words(r).match(/.{60}(undefined|NaN|\bnull\b|(?<![\d.,])1 (reps|sets)\b).{30}/)||[])[0]);A(!/\b(fat|lazy|weak|diet better)\b/i.test(r.head+r.lead),n)}
 // The same workouts always give the same words.
 const one=lifter(EASY).a;A.strictEqual(one.run('JSON.stringify(trainingReport())')??'',one.run('JSON.stringify(trainingReport())')??'');
 if(process.argv[2])for(const[n,r]of said.filter((x,k,l)=>k===l.findIndex(y=>y[0]===x[0])))console.log(`== ${n}: ${r.state}\n${r.head}\n${r.lead}\n${r.fixes.map(f=>'  - '+f.t+': '+f.s).join('\n')}\n${r.truth.rows.map(x=>`  ${x.name}: ${x.small} ${x.value}`).join('\n')}`);
 console.log('report ok');
}
