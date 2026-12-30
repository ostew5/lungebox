// Animated exercises: every movement solves, hands and feet land where they should, and AI answers can only pick from the lists.
const A=require('assert'),P=require('../core/moves.js'),{LIBRARY}=require('../core/exercises.js'),{GROUPS}=require('../core/strength.js');
for(const m in P.MOVES){const sp=P.cleanSpec({movement:m,load:'none',main:['Chest']});for(const t of[0,.5,1]){const J=P.solvePose(sp,t),b=P.bodyShapes(J),g=P.gearShapes(sp,J),M=P.MOVES[m],w=t?{...M.base,...M,...M.s,...M.e}:{...M.base,...M,...M.s};
 A(!/null|NaN/.test(JSON.stringify([J,b,g])),m);A(b.length<=44&&g.length<=34,m+' has too many shapes');
 if(t!==.5)for(const s of J.side)for(const[k,e,tol]of[['hw','hand',.03],['f','foot',.02]]){const v=(s.x<0&&w[k+'2'])||w[k];if(v)A(P.VEC.len(P.VEC.sub(s[e],[v[0]*s.x,v[1],v[2]]))<=tol,`${e} misses in ${m}`)}
 for(const q of b)A(Math.min(q.a[1]-q.ra,q.b[1]-q.rb)>-.035,m+' goes through the floor');}}
const of=(name,equipment,muscle)=>P.matchSpec({name,equipment,muscle}),lib=LIBRARY.map(e=>of(e.name,e.equip,e.muscle));A(lib.filter(Boolean).length>=126);
A.equal(of('Bench Press (Barbell)','Barbell','Chest').movement,'bench_press');A.equal(of('Seated Leg Curl (Machine)','Machine','Hamstrings').movement,'seated_leg_curl');A.equal(of('Running','None','Cardio'),null);
A.equal(P.cleanSpec({movement:'constructor'}),null);A.equal(P.cleanSpec({movement:'bench_press',load:'__proto__',main:['Chest','x']}).load,'none');
global.obj=p=>({type:'object',properties:p});
(async()=>{let asked;const run=out=>{global.converse=async r=>{asked=r;return{out}};return P.askMovement({name:'Hammer Strength thing',equipment:'Machine',muscle:'Chest',others:['Triceps']},'m')};
 let r=await run({fits:'close',movement:'machine_chest_press',load:'handles',bench:'default',grip:'normal',palms_in:false,main:['Quads']});
 A.equal(r.fits,'close');A.deepEqual(r.spec.main,['Chest'],'muscles come from the app, not the AI');A.deepEqual(r.spec.helping,['Triceps']);
 A.deepEqual(await run({fits:'none',movement:'none'}),{fits:'none'});A.deepEqual(await run({fits:'exact',movement:'flying'}),{fits:'none'});A(JSON.stringify(asked).includes('Hammer Strength thing'));
 const {MOVES:M,MOVE_CUES:C}=require('../core/moves.js');A.deepEqual(Object.keys(C).sort(),Object.keys(M).sort(),'every movement has words');for(const[k,v]of Object.entries(C)){A.equal(v.length,3,k);for(const l of v)A(l.length<90&&!/!|\u2014/.test(l),k+': '+l)}
 console.log('moves ok');})();
// a rep under load: paused at the bottom, up in about a second and a half, held, then down more slowly, never past either end
{ const at = c => P.repAt('bench_press', c).lifted; A.equal(at(0.2), 0); A(at(1.86) > 0.998); A(at(2.2) > 0.98); A(at(P.REP_SECS - 0.05) < 0.05); A(P.REP.lower > P.REP.lift);
  for (let c = 0; c < P.REP_SECS * 2; c += 1 / 30) { const r = P.repAt('squat', c); A(r.lifted >= 0 && r.lifted <= 1 && r.t >= 0 && r.t <= 1); A(Math.abs(at(c + 1 / 30) - at(c)) < 0.06, 'a rep jumps at ' + c); }
  A.equal(P.repAt('squat', 0.2).t, 1); A.equal(P.repAt('bench_press', 0.2).t, 0); }
