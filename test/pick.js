// The built-in food list and logging with no AI: what's found, what's saved and how it adds up.
const fs=require('fs'),vm=require('vm'),A=require('assert'),R=__dirname+'/../core/';
const P=require('../core/pick.js'),C=require('../core/carry.js');
function app(files={},ai=false){
  const F={...files},g={console,URL,TextEncoder,btoa,Intl,Date,Math,JSON,setTimeout,Promise},found=[],gone=[];g.window=g;
  g.Native={read:n=>F[n]??null,write:(n,j)=>(F[n]=j,true),list:()=>JSON.stringify(Object.keys(F)),hasKey:()=>ai,api(){},takeQueue:()=>{const q=JSON.stringify(g.q||[]);g.q=[];return q},hasPhoto:()=>true,deletePhoto:p=>gone.push(p),backup:(n,j)=>{g.out=j},assist(){},matches(){},used(){},setKey:()=>true,tab:()=>'diary',tabBar(){},lit(){},go(){},ask(){},compose(){},dictate(){},exportFile(){},restore(){},workout(){},locate(){},country:()=>'AU',crash:()=>null,wipe(){}};
  g.NativeReminders={takeLogged:()=>'[]'};g.NativeHealth={name:()=>'',status:()=>'none',ask(){},read(){}};
  vm.createContext(g);for(const f of['connector','foods','nutrition','providers','stats','weight','carry','body','exercises','strength','reps','gear','clip-match','moves','workout','training','import','coach','xlsx','diary','stages','stages-net','record','sleep','sport','gym','logged','place','next','data', 'backup','pick'])vm.runInContext(fs.readFileSync(R+f+'.js','utf8').replace("if (typeof module !== 'undefined') module.exports = {CONNECTOR, EXTRAS, missingFromConnector, missingFromExtras, findExtras};\nelse if","if"),g);
  g.seen=o=>found.push(o);vm.runInContext("showFind=seen",g);
  return {F,g,found,gone,run:c=>vm.runInContext(c,g)};
}

// the list: enough foods, small enough to ship, every row whole and its energy believable
const all=P.foodList();
A(all.length>=600&&all.length<=900,all.length);A(fs.statSync(R+'foods.js').size<90000);
A.equal(new Set(all.map(f=>f.name)).size,all.length,'no name twice');
for(const f of all){A(f.per100.energy_kcal>=0&&f.per100.protein_g!==null&&f.portions.length>=1&&f.portions.every(p=>p.label&&p.g>0),f.name)}
for(const n of P.COMMON_FOODS)A(P.findFood(n),n);

// search: the everyday food first, plurals and local names, nothing for nonsense
const first=q=>(P.searchFoods(q)[0]||{}).name;
A.equal(first('spaghetti bolognese'),'Spaghetti bolognese');A.equal(first('flat white'),'Flat white');A.equal(first('bananas'),'Banana');
A.match(first('rice'),/rice, cooked/i);A(P.searchFoods('capsicum').length&&P.searchFoods('prawns').length&&P.searchFoods('mince').length);
A.deepEqual(P.searchFoods('qqqzz'),[]);A.deepEqual(P.searchFoods('   '),[]);

// amounts read as amounts, never "1.5 x 100 g"
const rice=P.findFood('White rice, cooked'),g150=P.foodItem(rice,{g:150});
A.equal(P.portionText(g150),'150 g');A(Math.abs(g150.per_basis.energy_kcal*g150.quantity-rice.per100.energy_kcal*1.5)<.01);
A.equal(P.portionText({basis:'100 g',quantity:1.5}),'150 g');A.equal(P.portionText({basis:'250 ml',quantity:2}),'500 ml');A.equal(P.portionText({basis:'1 plate',quantity:2}),'2 × 1 plate');
A.equal(g150.source,'usda');
const typed=P.typedItem({name:' ',energy:836.8,kj:true});
A.equal(typed.name,'Food');A(Math.abs(typed.per_basis.energy_kcal-200)<.01);A.equal(typed.source,'manual');A.equal(typed.per_basis.protein_g,null);A.equal(P.portionText(typed),'');

// only filler and amounts names no food, so nothing is suggested
for(const t of['I ate 4','I ate four','I had some','2','200g'])A.deepEqual(P.searchFoods(t),[],t);
// one typo is allowed for, only when nothing matched as typed
A.match(P.searchFoods('chiken')[0].name,/^Chicken/);A.match(P.searchFoods('egs')[0].name,/^Egg/);A.match(P.searchFoods('brocoli')[0].name,/^Broccoli/);A.deepEqual(P.searchFoods('zzzz'),[]);
A(P.searchFoods('rice').every(f=>/rice/i.test(f.name+' '+f.extra.join(' '))),'a word that matches is never treated as a typo');
for(const t of['maccas','Maccas lunch',"macca's"])A(P.searchFoods(t).some(f=>f.name==='Cheeseburger'),t);
A.equal(P.searchFoods('maccas').length,8,'every name on the list exists');

// part days are left out of averages, and "to go" adds up to the start of the range
const meal=(time,kcal)=>({time,items:[{quantity:1,per_basis:{energy_kcal:kcal}}]});
A.equal(C.fullDay({meals:[meal('08:00',400)]},1800),false);A.equal(C.fullDay({meals:[meal('12:00',1400)]},1800),true);A.equal(C.fullDay({meals:[meal('08:00',100),meal('12:00',100),meal('18:00',100)]},1800),true);
A.deepEqual(C.standing(612,{lo:1620,hi:1980}),{state:'togo',by:1008});A.deepEqual(C.standing(1700,{lo:1620,hi:1980}),{state:'in',by:0});A.deepEqual(C.standing(2000,{lo:1620,hi:1980}),{state:'over',by:20});A.deepEqual(C.standing(200,{lo:132,hi:null}),{state:'in',by:0});

(()=>{
 // saved like any other meal: totals, adding to it, usual portion, repeat, backup
 const a=app();a.g.items=[P.foodItem(rice,{g:150}),typed];
 const id=a.run('saveFoods(items)'),T=a.run('today()'),day=()=>JSON.parse(a.F[T]);
 A.equal(day().meals[0].status,'done');A(Math.abs(day().totals.energy_kcal-(rice.per100.energy_kcal*1.5+200))<.1);A.equal(day().meals[0].description,'White rice, cooked, 150 g; Food');
 a.g.items=[P.foodItem(P.findFood('Banana'),P.findFood('Banana').portions[0])];a.run(`saveFoods(items,{k:'${T}',id:'${id}'})`);A.equal(day().meals[0].items.length,3);A.equal(day().meals.length,1);
 A.equal(a.run(`portionText(usualItem(findFood('White rice, cooked')))`),'150 g');A.equal(a.run(`searchMeals('banana').length`),1);A.equal(a.run(`searchMeals('I ate 4').length`),0);A.equal(a.run(`searchMeals('').length`),1);
 a.run('exportAll()');const b=app();b.g.t=a.g.out;b.run('restore(t)');A.deepEqual(JSON.parse(b.F[T]).meals[0].items.map(i=>i.source),['usda','manual','usda']);
 // with no AI, words open the list: no entry that is bound to fail. A photo waits on an entry (see core.js), and one of the fridge isn't kept
 const c=app();c.g.q=[{photos:[],note:'spaghetti bolognese',at:Date.now()}];c.run('onQueue()');
 A.deepEqual(c.run('allDays()').length,0);A.equal(c.found[0].q,'spaghetti bolognese');
 c.g.q=[{photos:['x'],note:'',ask:true,at:Date.now()}];c.run('onQueue()');A.equal(c.found[1].ask,true);A.equal(c.gone.join(),'x');
 const d=app({},true);d.g.q=[{photos:[],note:'toast',at:Date.now()}];d.run('onQueue()');A.equal(d.found.length,0);A.equal(d.run('loadDay(today()).meals.length'),1);
 // preferences shape what is offered, and reach the requests as words
 A(!P.suggestedFoods(['vegetarian']).some(n=>/chicken|beef|bolognese/i.test(n)));A(P.suggestedFoods(['vegan']).includes('Tofu, firm'));A(!P.suggestedFoods(['vegan']).some(n=>/egg|milk|cheese/i.test(n)));A.equal(P.foodFits('Egg, boiled',[],'eggs'),false);
 const e=app();e.run("saveSettings({diet:['vegetarian'],avoid:'mushrooms'})");A.equal(e.run('avoidText()'),'Vegetarian, mushrooms');A.equal(e.run('todayStatus().avoid'),'Vegetarian, mushrooms');
 // ideas are for the day that was asked about
 A.equal(e.run("ideaDay('what for tomorrow?')"),e.run('shift(today(),1)'));A.equal(e.run("ideaDay('dinner')"),e.run('today()'));A.equal(e.run("ideaDay('I ate a lot last friday')"),e.run('today()'));
 A.equal(e.run("planStatus(shift(today(),1)).daily_goals!==undefined"),true);
 // a light day counts once it's said to be everything
 A.equal(C.fullDay({meals:[meal('08:00',400)],complete:true},1800),true);A.equal(C.looksWhole({meals:[],complete:true}),true);
 // past days keep the goals they were shown with, through a change of goals and into the export
 const g=app();g.run("saveSettings({goals:{energy_kcal:2000,protein_g:100},carry:false})");const y=g.run('shift(today(),-1)');
 g.run(`editDay('${y}',d=>d.meals.push({id:'y',time:'12:00',note:'',photos:[],status:'done',name:'x',items:[{name:'x',basis:'1',quantity:1,per_basis:{energy_kcal:500}}]}))`);
 g.run("saveSettings({goals:{energy_kcal:2500,protein_g:150}})");
 const days=g.run('tables().find(s=>s.name==="Days")'),col=h=>days.cols.findIndex(c=>c.h===h),row=days.rows.find(r=>r[0]===y);
 A.equal(row[col('goal_energy_kcal')],2000);A.equal(row[col('goal_protein_g')],100);
 // goals and amounts have sensible bounds, and food added again is more of it
 A.equal(P.readGoal('energy_kcal','').value,0);for(const t of ['0','-500','99999999','abc'])A(P.readGoal('energy_kcal',t).error,t);A.equal(P.readGoal('energy_kcal','900').value,900);A.equal(P.readGoal('energy_kcal','2,200').value,2200);A.equal(Math.round(P.readGoal('energy_kcal','8368',true).value),2000);A(P.readGoal('protein_g','5').error);
 A(P.readAmount('servings','0').error);A(P.readAmount('servings','-1').error);A(P.readAmount('servings','99999999').error);A(P.readAmount('servings','9999').ask);A.equal(P.readAmount('servings','2').ask,undefined);A(P.readAmount('grams','200000').error);
 {const i={name:'Banana',basis:'1',quantity:1,per_basis:{energy_kcal:90}},l=P.addItems(P.addItems([],[i]),[i]);A.equal(l.length,1);A.equal(l[0].quantity,2);A.equal(i.quantity,1);}
 console.log('pick ok');
})();
// ---- amounts in the food's own units
{const chops={basis:'2 chops (130 g)',quantity:1.5};A.equal(P.portionText(chops),'3 chops (195 g)');A.equal(P.portionText({...chops,quantity:1}),'2 chops (130 g)');A.equal(P.portionText({...chops,quantity:.5}),'1 chop (65 g)');
 A.equal(P.amountOf(chops).v,3);A.equal(P.amountOf(chops).unit,'chops (65 g each)');A.equal(P.portionText({basis:'slice (38 g)',quantity:2}),'2 slices (76 g)');A.equal(P.portionText({basis:'1 sandwich (100 g)',quantity:2}),'2 sandwiches (200 g)');
 A.equal(P.searchFoods('wholemeal toast')[0].name,'Wholemeal bread');A.equal(P.searchFoods('toast with butter and Vegemite')[0].name,'Vegemite toast');
 for(const f of P.foodList())for(const[a,b]of[['sugar_g','carbs_g'],['saturated_fat_g','fat_g']])A(!(f.per100[a]>f.per100[b]),f.name+' '+a);}
