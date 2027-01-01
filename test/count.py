# Counting reps in a workout, with a made-up phone that films a made-up set and is put down and picked up. Run test/bar.js first for the maths.
import asyncio,base64,json,struct,subprocess,sys
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
ERR=[]
# The pictures come from test/bar.js itself, so both tests look at the same lifter.
JS=f'''const fs=require('fs'),path=require('path'),B=require({json.dumps(R+"/core/bar.js")}),{{BAR}}=B;const s=fs.readFileSync({json.dumps(R+"/test/bar.js")},'utf8');
const pics=[];B.barWatcher=()=>({{add:(t,p)=>pics.push([t,p])}});B.barSet=()=>null;
const S=new Function('B','BAR',s.slice(s.indexOf('const rng'),s.indexOf('/** The other places a phone goes'))+';return film(7,{{}}).s')(B,BAR);
const out=Buffer.alloc(pics.length*(4+BAR.W*BAR.H));pics.forEach(([t,p],i)=>{{const o=i*(4+BAR.W*BAR.H);out.writeUInt32BE(Math.round(t*1000),o);Buffer.from(p).copy(out,o+4)}});
process.stdout.write(JSON.stringify({{pics:out.toString('base64'),secs:S.end}}))'''
d=json.loads(subprocess.run(['node','-e',JS],capture_output=True,text=True,check=True).stdout)
PHONE='''window.T=%s;window.recs=[];window.may=false;(()=>{const raw=atob(T.pics),one=4+96*128;let at=0,on=null;
window.NativeBar={may:()=>may,ask:()=>{may=true;onBar()},start:f=>{at=0;on={id:String(Date.now())};recs.push({id:on.id,mb:8.4,video:true,motion:true,whole:true,label:null});window.front=f;return on.id},stop:()=>{on=null},
state:()=>JSON.stringify({on:!!on,free:9000,secs:at/30,cameraWrong:''}),take:()=>{if(!on||window.blind)return'';const s=raw.slice(at*one,(at+45)*one);at+=s.length/one;window.played=!s.length;return btoa(s)},
hold:()=>JSON.stringify(window.inHand?{g:[0,5+Math.random(),8],spin:.5}:{g:[0,9.3,3],spin:.01}),info:()=>'{}',label:(i,j)=>{recs.find(r=>r.id===i).label=JSON.parse(j);return true},list:()=>JSON.stringify(recs),drop:i=>{recs=recs.filter(r=>r.id!==i)},save:n=>calls.push(['saveBars',n])}})();'''%json.dumps(d)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    async def page(w=390,h=844,ex=('Squat (Barbell)','Bicep Curl (Dumbbell)'),rpe=True):
      c=await b.new_context(viewport=dict(width=w,height=h),device_scale_factor=2); g=await c.new_page(); g.on('pageerror',lambda e:ERR.append(str(e))); g.on('console',lambda m:ERR.append(m.text) if m.type=='error' else None)
      async def serve(r):
        u=r.request.url.split('servings.invalid/')[1]; await r.fulfill(path=f"{R}/test/a.jpg" if u[:6] in('photo/','thumb/') else f'{R}/dist/android/assets/{u}')
      F=sample(); F['settings']=json.dumps({**json.loads(F['settings']),'rpe':rpe,'rpeSaid':True,'aiCardOff':True})
      await c.route('https://servings.invalid/**',serve); await g.add_init_script(MOCK%(json.dumps(F),'true','train')+PHONE+'window.inHand=true;'); await g.goto('https://servings.invalid/index.html'); await g.wait_for_timeout(500)
      await g.evaluate("l=>{startWorkout();saveActive({...active,blocks:l.map(n=>newBlock(n,{sets:[newSet(),newSet()]}))});openLive()}",list(ex)); await g.wait_for_timeout(600); return g
    st=lambda g,i:g.evaluate('i=>active.blocks[0].sets[i]',i)
    async def put(g,down): await g.evaluate('d=>{inHand=!d}',down)
    async def lift(g):
      await put(g,True); await g.wait_for_selector('text=Watching',timeout=15000); await g.screenshot(path='test/count3.png'); [await g.wait_for_timeout(300) for _ in range(90) if not await g.evaluate('!!window.played')]; await g.wait_for_timeout(1500); await put(g,False)
    g=await page(); assert await g.locator('.countpill').count()==1; await g.screenshot(path='test/count1.png')
    await g.click('text=Count reps'); await g.wait_for_selector('.sheet.count'); await g.wait_for_timeout(700); assert await g.locator('text=Put me where').count(); assert (await g.evaluate('recs.length'))==1
    await put(g,True); await g.wait_for_selector('text=ready',timeout=6000); await g.screenshot(path='test/count2.png')
    await lift(g); await g.wait_for_selector('.countrow',timeout=30000); s=await st(g,0); assert s['reps']==8 and not s.get('done') and s['seen']['n']==8 and s['seen']['rpe'],s
    await g.wait_for_timeout(300); await g.screenshot(path='test/count4.png'); [await g.wait_for_timeout(500) for _ in range(60) if not await g.evaluate("!!recs[0].label.read.others")]; l=await g.evaluate('recs[0].label'); assert len(l['read']['others'])==4 and l['read']['worker'],l; print('other ways',l['read']['others'])
    # nothing reopens while it waits for its tick, even put down; the tick logs it, with the likely RPEs outlined
    await put(g,True); await g.wait_for_timeout(5500); assert not await g.locator('.sheet.count').count(),'opened over a set waiting for its tick'; await put(g,False)
    await g.fill('.set.up input[aria-label^="Reps"]','9'); await g.click('.set.up .tk'); await g.wait_for_timeout(900); s=await st(g,0); assert s['done'] and s['reps']==9; assert await g.locator('.likely').count()==3 and await g.locator('text=likely 9 or more').count(); await g.screenshot(path='test/count5.png')
    await g.click('.rate [aria-label="RPE 9.5"]'); await g.wait_for_timeout(400); l=await g.evaluate('recs[0].label'); assert l['reps']==9 and l['rpe']==9.5 and len(l['read']['seen'])==8,l
    # put down again: it opens by itself, and picked up without a lift it closes again and leaves nothing behind
    await g.evaluate('blind=true'); await g.wait_for_timeout(1500); await put(g,True); await g.wait_for_selector('.sheet.count',timeout=9000); await g.wait_for_timeout(9000); await g.screenshot(path='test/count6.png'); await put(g,False); await g.wait_for_selector('.sheet.count',state='detached',timeout=4000); assert await g.evaluate('recs.length')==1 and (await st(g,1))['reps'] is None
    # not while it's being used
    await put(g,True)
    for _ in range(6): await g.mouse.click(200,10); await g.wait_for_timeout(900)
    assert not await g.locator('.sheet.count').count(),'opened while the screen was in use'; await put(g,False)
    # a count it isn't sure of, and one it couldn't make out
    await g.evaluate("fillCount(active.blocks[0].id,1,'',9,{rec:'x',n:9,secs:[1,1,1,1,1,1,1,1,2],ask:[8,9]})"); await g.wait_for_timeout(300); await g.screenshot(path='test/count7.png'); await g.click('.countask >> text="8"'); await g.wait_for_timeout(200); assert (await st(g,1))['reps']==8 and not await g.locator('.countask').count()
    await g.evaluate("setSet(0,1,{reps:null});fillCount(active.blocks[0].id,1,'',0,{rec:'x',n:0,secs:[],rpe:null})"); await g.wait_for_timeout(200); assert await g.locator("text=Type your reps").count() and (await st(g,1))['reps'] is None
    # the cross turns it off; what was seen isn't in the saved workout
    await g.click('.countpill'); await g.wait_for_selector('.sheet.count'); await g.click('[aria-label="Stop counting"]'); await g.wait_for_timeout(300); assert await g.locator('text="Count reps"').count() and await g.evaluate('recs.length')==1
    await put(g,True); await g.wait_for_timeout(5500); assert not await g.locator('.sheet.count').count(); await g.evaluate("finishWorkout()"); w=await g.evaluate('training.list.find(w=>w.from==="forkcast").blocks[0].sets'); assert len(w)==1 and 'seen' not in w[0] and w[0]['reps']==9,w; await g.context.close()
    # one side at a time fills the left, then the right. No RPE: reps left, outlined. A small phone.
    g=await page(320,640,rpe=False); await g.evaluate("may=true;saveActive({...active,blocks:active.blocks.map((b,i)=>i?b:{...b,side:true,split:true})})"); await g.wait_for_timeout(200); await g.click('.countpill'); await g.wait_for_selector('text=left'); await g.screenshot(path='test/count8.png'); await lift(g); await g.wait_for_selector('.countrow',timeout=30000); s=await st(g,0); assert s['l']['reps']==8 and s['r']['reps'] is None,s
    assert await g.evaluate('document.documentElement.scrollWidth')<=320; await g.screenshot(path='test/count9.png'); await g.context.close()
    # timed moves get no button
    g=await page(ex=('Plank',)); assert not await g.locator('.countpill').count()
    assert not ERR,ERR; print('counting in a workout ok'); await b.close()
asyncio.run(main())
