// The app icon: every name the app can ask for exists on the phone, none ever goes away, and the plates always show the rank.
const fs=require('fs'),vm=require('vm'),A=require('assert'),R=__dirname+'/../',read=f=>fs.readFileSync(R+f,'utf8');
// People's home screens hold these. One that goes missing leaves whoever has it with no way to open the app, so only ever add to this list.
const EVER=['classic','pop','lava','thermal','holo','rank'].flatMap(m=>[0,1,2,3,4,5].map(n=>`${m}_${n}`));
for(const kind of['full','pill']){const have=fs.readdirSync(R+'connectors/android/icons/'+kind);for(const n of EVER)A(have.includes(`bar_${n}.webp`),`${kind} ${n} is gone`);
  for(let i=0;i<6;i++)A(have.includes(`mono_${i}.webp`));A.equal(have.length,EVER.length+6,'an icon that Icons.java and this list may not know')}
const java=read('connectors/android/src/app/servings/Icons.java'),made=JSON.parse('['+java.match(/MADE_OF = \{(.*?)\}/)[1]+']');
A.deepEqual(made.flatMap(m=>[0,1,2,3,4,5].map(n=>`${m}_${n}`)),EVER);
const std=java.match(/DEFAULT = "(\w+)"/)[1];A.equal(std,read('build.py').match(/DEFAULT_ICON = '(\w+)'/)[1]);
// ".MainActivity" and the others all open Home, so nothing may open MainActivity itself: it's off when another icon is on.
for(const f of fs.readdirSync(R+'connectors/android/src/app/servings'))A(!/MainActivity\.class/.test(read('connectors/android/src/app/servings/'+f)),f+' opens MainActivity, which may be off. Use Home');
const g=vm.createContext({});vm.runInContext(read('core/glance.js').match(/\/\*\* Overall rank[\s\S]*?\n}\n/)[0],g);const icon=(p,l)=>vm.runInContext(`iconFor(${JSON.stringify(p)},${JSON.stringify(l)})`,g);
A.equal(icon('','lava'),std);A.equal(icon('look','lava'),'lava_3');A.equal(icon('rank','lava'),'lava_3');A.equal(icon('look','statue'),'classic_3');
const looks=[...read('ui/looks.js').matchAll(/^  (\w+): \{name: '/gm)].map(m=>m[1]);A(looks.length>4);
for(const r of[null,0,1,2,3,4,5]){g.overallRank=()=>r;for(const l of[...looks,undefined,'x'])for(const p of['','look','rank']){const n=icon(p,l);A(EVER.includes(n),n);if(p&&r!==null)A(n.endsWith('_'+r));if(p==='rank'&&r!==null)A.equal(n,'rank_'+r)}}
console.log('icon ok');
