// How one day's eating changes the next.
const C=require('../core/carry.js'),A=require('assert'),d=(ago,kcal,whole=true)=>({k:'x'+ago,ago,kcal,goal:2800,whole}),k=(...p)=>C.carryOver(p,2800).kcal;
A.equal(k(d(1,3000)),0,'inside the range');A.equal(k(d(1,4000)),-230,'beyond the range, over four days');A.equal(k(d(4,4000)),-230);A.equal(k(d(5,4000)),0);A.equal(k(d(1,9000)),-280,'capped');
A.equal(k(d(1,1800)),180);A.equal(k(d(1,900,false)),0,'a half-logged day is not a small day');A.equal(k(d(1,4000),d(2,1600)),0,'they cancel');A.equal(k(d(1,0)),0);
A.equal(C.carryOver([{...d(1,2500),goal:1500}],1500).kcal,0,'never cuts an already low goal');
A.deepEqual(C.shiftGoals({energy_kcal:2800,protein_g:150,carbs_g:330,fat_g:85},-230),{energy_kcal:2570,protein_g:150,carbs_g:290,fat_g:77});
// sticking to the lowered goal is not itself counted as a small day
A.equal(k(d(1,2570),d(2,4000)),-230);
// ---- training days: eating more is on target unless you're losing weight, and then only what the training used
const t=(ago,kcal,train)=>({...d(ago,kcal),train}),o=(past,opts)=>C.carryOver(past,2800,opts).kcal;
A.equal(o([t(1,4000,500)],{aim:'gain'}),0);A.equal(o([t(1,4000,500)],{aim:'lose'}),-100,'only past what the session used');
A.equal(o([d(1,4000)],{aim:'lose',hard:true}),0,'a hard day is never lowered');A.equal(o([d(1,1800)],{aim:'gain',hard:true}),180,'but can be raised');
// ---- the week isn't over: one big day and one short one, even a part-logged one, lowers nothing unless you're losing
A.equal(o([d(1,1900,false),d(2,3939)],{aim:'gain'}),0);A.equal(o([d(1,1900,false),d(2,3939)],{aim:'lose'}),-210);A.equal(o([d(2,3939)],{aim:'same'}),-210);
// with a goal, "to go" and "over" are counted from the goal the person sees, though on target is still the range
A.deepEqual(C.standing(165,{lo:2600,hi:3000},2800),{state:'togo',by:2635});A.deepEqual(C.standing(3100,{lo:2600,hi:3000},2800),{state:'over',by:300});A.equal(C.standing(2650,{lo:2600,hi:3000},2800).state,'in');
// a day with a meal still being worked out isn't complete yet, whatever it was marked
{const meal=(status,items)=>({time:'18:00',status,...(items?{items:[{quantity:1,per_basis:{energy_kcal:3000}}]}:{})}),done=meal('done',true);
 A.equal(C.looksWhole({complete:true,meals:[done,meal('working')]}),false);A.equal(C.fullDay({meals:[done,meal('working')]},2000),false);A.equal(C.fullDay({meals:[done,meal('failed')]},2000),false);A.equal(C.looksWhole({complete:true,meals:[done,meal('failed')]}),true);A.equal(C.fullDay({meals:[done]},2000),true);}
console.log('carry ok');
// ---- losing weight: a small gap isn't handed back, a real shortfall or a short hard day is
{const l=(past,o={})=>C.carryOver(past,2550,{aim:'lose',...o}).kcal,y=(kcal,o)=>({...d(1,kcal),goal:2550,...o});
 A.equal(l([y(1877)]),0,'26% under is what losing looks like');A.equal(l([y(1877,{hard:true})]),100);A.equal(l([y(1200)]),260);A.equal(C.carryOver([y(1877)],2550,{aim:'same'}).kcal,100);
 A.equal(C.carryOver([{...d(1,442),goal:2740}],2400,{aim:'gain'}).kcal,240,'a very short day adds at most 10% to each of the next four');}
// ---- never lowered to under the floor, and a goal under it is never "on target"
A.equal(C.carryOver([d(1,4000)],2800,{floor:2700}).kcal,-100);A.equal(C.carryOver([d(1,4000)],900,{floor:1500}).kcal,0);
{const z=C.rangeOf('energy_kcal',900,60,1500);A.equal(z.low,true);A.equal(C.standing(900,z,900).state,'low');A.equal(C.standing(1400,z,900).state,'low');A.equal(C.standing(300,z,900).state,'togo');A.equal(C.rangeOf('energy_kcal',2000,60,1500).low,undefined);}
// ---- over several days, 8% under isn't "on target" for someone who isn't losing
{const z=C.rangeOf('energy_kcal',2500);A.equal(C.standing(2300,C.averageRange(z,2500,'gain'),2500).state,'togo');A.equal(C.standing(2300,C.averageRange(z,2500,'lose'),2500).state,'in');}
