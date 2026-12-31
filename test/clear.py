# One clear thing on each screen: the live workout's log bar, Train, Me and the finish screen, plus contrast and touch targets, measured.
import asyncio,json,re
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
def lum(h):
    c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; c=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]
    return .2126*c[0]+.7152*c[1]+.0722*c[2]
def ratio(a,b): x,y=sorted((lum(a),lum(b)),reverse=True); return (x+.05)/(y+.05)
css=open(R+'/ui/app.css').read(); web=open(R+'/connectors/web/web.css').read()
var={k:(v if len(v)==6 else ''.join(x*2 for x in v)) for k,v in re.findall(r'--(\w+):#([0-9a-f]{6}|[0-9a-f]{3})\b',css)}
BUTTON=re.search(r'\.btn\.main\{background:#(\w{6})',css).group(1)
assert var['blue']=='0a8cff','the accent stays'
assert ratio('ffffff',BUTTON)>=4.5,ratio('ffffff',BUTTON)
for back in('bg','card','raise'): assert ratio(var['link'],var[back])>=4.5,('small blue text',back)
for name,back in(('edge','card'),('edge','raise'),('track','card')): assert ratio(var[name],var[back])>=1.6,(name,back)
assert ratio(var['off'],var['raise'])>=3,'disabled buttons'
assert '#nav{' in web and ratio(var['blue'],var['card'])>=4.5,'the active tab label'
java=open(R+'/connectors/android/src/app/servings/CaptureScreen.java').read()
assert BUTTON.upper() in java and BUTTON.upper() in open(R+'/connectors/android/res/drawable/w_blue.xml').read(),'Android uses the same button blue'
assert ratio(re.search(r'BLUE = 0xFF(\w{6})',java).group(1),var['bg'])>=4.5
# Every piece of text on the screen against what's behind it, and every control's size.
MEASURE='''()=>{
 const rgb=s=>{const m=s.match(/[\\d.]+/g).map(Number);return [m[0],m[1],m[2],m[3]===undefined?1:m[3]]};
 const lum=c=>{const f=x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};
 const behind=e=>{const layers=[];for(;e;e=e.parentElement){const c=rgb(getComputedStyle(e).backgroundColor);if(c[3]>0){layers.push(c);if(c[3]===1)break}}let out=[0,0,0];for(const c of layers.reverse())out=out.map((v,i)=>v*(1-c[3])+c[i]*c[3]);return out};
 const scope=[...document.querySelectorAll('.sheet')].pop()||document.querySelector('main'),dim=[],small=[];
 for(const e of scope.querySelectorAll('*')){
  const r=e.getBoundingClientRect(),st=getComputedStyle(e);
  if(!r.width||!r.height||st.visibility==='hidden'||e.closest('svg,.trend,[inert]'))continue; // a chart's columns are as wide as the days allow
  if([...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())){
   const a=lum(rgb(st.color)),b=lum(behind(e)),k=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),need=e.closest(':disabled')?3:4.5;
   if(k<need)dim.push(`${e.tagName}.${e.className} "${e.textContent.trim().slice(0,30)}" ${k.toFixed(2)}`)}
  if(e.matches('button,a[href],input:not([type=checkbox]):not([type=file]),select')){
   const w=r.width+(e.matches('.ty')?16:0);
   if(w<43.5||r.height<43.5)small.push(`${e.tagName}.${e.className} "${(e.getAttribute('aria-label')||e.textContent).trim().slice(0,30)}" ${Math.round(w)}x${Math.round(r.height)}`)}
 }
 return {dim:[...new Set(dim)],small:[...new Set(small)]}}'''
ERR=[]; BAD={}
async def main():
  async with async_playwright() as p:
    BR=await p.chromium.launch()
    async def page(files,tab,w=390,h=844,key='true'):
      c=await BR.new_context(viewport=dict(width=w,height=h),timezone_id='Australia/Brisbane',locale='en-AU'); g=await c.new_page()
      g.on('pageerror',lambda e:ERR.append(str(e))); g.on('console',lambda m:ERR.append(m.text) if m.type=='error' else None)
      async def serve(r):
        u=r.request.url.split('servings.invalid/')[1]
        if u[:6] in('photo/','thumb/'): return await r.fulfill(path=f"{R}/test/{u[6:]}.jpg")
        await r.fulfill(path=f'{R}/dist/android/assets/{u}')
      await g.route('https://servings.invalid/**',serve); await g.clock.install(time='2026-12-28T15:30:00+10:00')
      await g.add_init_script(MOCK%(json.dumps(files),key,tab)); await g.goto('https://servings.invalid/index.html'); await g.wait_for_timeout(300); return g
    J=lambda g,k: g.evaluate(f"JSON.parse(F['{k}'])")
    async def look(g,name):
      await g.wait_for_timeout(120); await g.screenshot(path=f'test/c_{name}.png'); m=await g.evaluate(MEASURE)
      if m['dim'] or m['small']: BAD[name]=m
    async def tick(g,ms=600): await g.clock.run_for(ms); await g.wait_for_timeout(80)
    F=sample()
    sets=lambda kg,n,warm=None: ([dict(type='warmup',kg=warm,reps=10)] if warm else [])+[dict(type='normal',kg=kg,reps=8) for _ in range(n)]
    block=lambda i,ex,s: dict(id=i,ex=ex,note='',rest=120,ss='',sets=s)
    F['routines']=json.dumps(dict(list=[dict(id='p',name='Push',blocks=[block('a','Bench Press (Barbell)',sets(87.5,2,43.75)),block('b','Bicep Curl (Dumbbell)',sets(14,3))])]))
    # ---- live workout: one button logs the next set, and becomes the rest timer
    for w,h in((390,844),(360,640)):
      g=await page(F,'train',w,h); await g.click('[aria-label="Start Push"]'); await tick(g)
      row=lambda n:g.locator('.live .cur .set:not(.head)').nth(n); tk=lambda n:row(n).locator('.tk')
      assert not await g.locator('.logbar').count() and await g.locator('.live .figure').count()==1 and await g.locator('.live .block.small').count()==1,'no log button, one animation, a small picture for the rest'
      box=await tk(0).bounding_box(); assert box['height']>=44 and box['width']>=40,box
      assert await row(0).locator('input').evaluate_all('l=>l.map(x=>x.placeholder)')==['42.5','10'],'a warm-up is rounded to what the bar can hold'
      assert await g.locator('.live .block >> nth=0').locator('.adv').count()+await g.locator('text=/estimate from your logs|starting guess/i').count()<=2
      await look(g,f'live{w}')
      await tk(0).click(); await tick(g)
      assert await g.is_visible('.restbar >> text=Rest') and await g.is_visible('.restbar >> text=Skip') and not await g.locator('.logbar .btn').count(),'the tick logs it and starts the rest'
      a=await J(g,'active'); assert a['blocks'][0]['sets'][0]['done'] and a['blocks'][0]['sets'][0]['kg']==42.5 and 55e3<a['restUntil']-a['last']<=60e3,'a warm-up gets a minute'
      assert await row(1).evaluate("e=>e.classList.contains('up')")
      await look(g,f'rest{w}')
      await tk(1).click(); await tick(g); await tk(2).click(); await tick(g)
      assert await g.is_visible('.left'); await g.click('.left >> text="2"'); await tick(g)
      go=g.locator('.logbar .btn.main'); assert await go.inner_text()=='Next: Bicep Curl (Dumbbell)' and await g.locator('.live .cur .set.done').count()==3,'every planned set ticked, and still here'
      await g.click('.live .cur >> text="Add set"'); await tick(g); assert not await go.count(),'one more set to do'
      await tk(3).click(); await tick(g); await look(g,f'more{w}'); await go.click(); await tick(g)
      small=g.locator('.live .block.small'); assert await small.count()==1 and '3 of 3 sets done' in await small.inner_text() and await small.locator('.did').count()==4,await small.inner_text()
      assert await g.inner_text('.live .cur header')=='Bicep Curl (Dumbbell)' and await g.locator('.live .figure').count()==1
      await look(g,f'shut{w}')
      await small.locator('.l').click(); await tick(g); assert await g.locator('.live .set.done').count()==4,'and open again'
      await g.click('.logbar .btn.main'); await tick(g)
      if w==390:
        assert await g.locator('.live >> text="Add exercise"').count()==1 and await g.locator('.live .add >> text=Add set').count()==1
        for t in('What should I do next?','Workout settings','Discard workout'): assert not await g.locator(f'.live main >> text={t}').count(),t
        await g.click('[aria-label="Workout menu"]'); await tick(g)
        for t in('What should I do next?','Workout settings','Turn RPE on','Discard workout'): assert await g.is_visible(f'.menu >> text={t}'),t
        await look(g,'menu'); await g.evaluate('onBack()'); await tick(g)
        await small.locator('.l').click(); await tick(g); await g.click('[aria-label="Options for Bench Press (Barbell)"]'); await g.click('text=Plate calculator'); await tick(g); v=await g.input_value('#pk'); assert float(v)==(await J(g,'active'))['blocks'][0]['sets'][2]['kg'],v; await g.evaluate('onBack()'); await tick(g)
        await go.click(); await tick(g)
        for n in range(3): await tk(n).click(); await tick(g)
        assert await go.inner_text()=='Finish workout'; await go.click(); await tick(g); await look(g,'finishask'); await g.click('.menu .btn.main'); await tick(g)
        assert await g.is_visible('.foot >> text=Done') and await g.is_visible('.total.big') and await g.locator('.lead').inner_text(),'totals, a line and Done'
        assert (await g.locator('.total.big').bounding_box())['y']<200; await look(g,'finish'); await g.click('.foot >> text=Done'); await tick(g); assert not await g.locator('.sheet').count()
    # ---- Train: one button, and a new person is offered a first workout behind it
    g=await page({},'train'); await g.evaluate('go({sheets:[]})'); await tick(g,100); await look(g,'train_new'); await g.click('.go >> text=Start exercise'); await tick(g,100); await look(g,'start_new')
    for t in('A first workout','Start an empty workout','Log a sport, run or class','Add a past workout','Create a plan'): assert await g.is_visible(f'.sheet >> text="{t}"'),t
    # a plan can be built by hand
    await g.click('.sheet >> text="Create a plan"'); await tick(g,100); await look(g,'plan_new')
    await g.evaluate("onBack()"); await tick(g)
    # with no AI service a photo waits on its entry, with its note and both ways on
    e=await page({'settings':json.dumps(dict(goals=dict(energy_kcal=2000)))},'me',key='false'); await e.evaluate("go({sheets:[]});queue=[{photos:['a'],note:'Coles pasta',at:Date.now()}];onQueue()"); await tick(e,150); await look(e,'waiting'); assert await e.is_visible('text="Add an AI service"') and await e.is_visible('text="Pick from the food list"') and await e.input_value('[aria-label=Note]')=='Coles pasta'
    await e.evaluate("go({sheets:[]})"); await tick(e,900); await e.wait_for_timeout(500); assert await e.is_visible('text="Saved, not read yet"'); await look(e,'waiting_eat'); await e.context.close()
    await g.click('text="A first workout"'); assert await g.is_visible('text=Start session')
    g=await page(F,'train'); await look(g,'train'); await g.click('.go >> text=Start exercise'); await tick(g,100); assert await g.is_visible('[aria-label^="Start Push"]') and await g.is_visible('.sheet >> text="Log a sport, run or class"') and await g.is_visible('.sheet >> text="Add a past workout"') and not await g.is_visible('text="A first workout"'); await look(g,'start')
    await g.click('.sheet >> text="Create a plan"'); await tick(g,100); had=[r['name'] for r in (await J(g,'routines'))['list']]
    await g.click('text=Add another workout'); await g.fill('[aria-label="Routine name"]','Arms'); await g.click('text="Add exercises"'); await tick(g); await g.click('.sheet >> nth=-1 >> .ex >> nth=0'); await g.click('text=Add 1 exercise'); await tick(g); await g.click('.sheet >> nth=-1 >> text="Save"'); await tick(g); await look(g,'plan_made')
    assert await g.is_visible('text=Make it with AI') and await g.is_visible(f'text="{len(had)+1}. Arms"'); await g.click('[aria-label="Move Arms up"]'); await tick(g); assert [r['name'] for r in (await J(g,'routines'))['list']]==had[:-1]+['Arms',had[-1]]
    await g.evaluate("saveRoutines(routines.list.filter(r=>r.name!=='Arms'));onBack();onBack()")
    # ---- the three pages: everything above the bar on the first screen, nothing on top of anything else, and the same bar on each
    for w,h in((390,844),(360,640),(320,568)):
      g=await page(F,'train',w,h,key='false'); await tick(g,1500)
      for k,name in enumerate(('Train','Eat','Sleep')):
        await g.click(f'.pill3 >> text={name}'); await tick(g,900); await g.wait_for_timeout(500)
        assert await g.get_attribute('main.home','data-page')==name.lower() and await g.locator('.logf').is_visible() and await g.locator('[aria-label="You and settings"]').is_visible() and await g.locator('[aria-label="Ask about your data"]').is_visible()
        dock=await g.locator('.dock').bounding_box(); act=await g.locator(f'.p{k} .act').bounding_box(); hero=await g.locator(f'.p{k} .hero').bounding_box()
        assert abs(dock['y']+dock['height']-h)<2 and act['y']+act['height']<=dock['y']+1 and hero['height']>=h*.24,(w,name,dock,act,hero)
        await look(g,f'{name.lower()}{w}')
        await g.evaluate("window.scrollTo(0,500)"); await tick(g,200); await g.wait_for_timeout(350); assert await g.locator('.logf').is_visible() and await g.locator('.pname').evaluate('e=>+getComputedStyle(e).opacity')>.9,'the page is named once you scroll'
        assert await g.evaluate(f"[...document.querySelectorAll('.hero')].every((x,i)=>i==={k}||+x.style.opacity<.02)"),'the neighbours are gone'
        await g.evaluate("window.scrollTo(0,0)"); await tick(g,200); await g.wait_for_timeout(350)
      assert await g.evaluate('document.documentElement.scrollWidth')<=w
    # ---- the face at the top right really loads, under the phone app's own rules on where pictures may come from
    page_rules=re.search(r'Content-Security-Policy\" content=\"([^"]+)',open(R+'/build.py').read()).group(1); assert page_rules in open(R+'/dist/android/assets/index.html').read(),'the screens are checked under the real rules'
    g=await page({**F,'settings':json.dumps({**json.loads(F['settings']),'look':'thermal'})},'train'); await g.evaluate("d=>{homeFace.url=d;redraw()}",'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='); await g.wait_for_timeout(300); assert await g.locator('.me img').evaluate('i=>i.complete&&i.naturalWidth>0')
    await g.evaluate("()=>{homeFace.url='data:image/png;base64,AAAA';redraw()}"); await g.wait_for_timeout(300); assert not await g.locator('.me img').count() and await g.locator('.me svg').count(),'never a broken picture'
    # ---- a swipe changes the page, a drag up doesn't, and there is no page past the last
    g=await page(F,'train'); await tick(g,300)
    async def drag(x0,y0,x1,y1):
      await g.mouse.move(x0,y0); await g.mouse.down(); await g.mouse.move((x0+x1)/2,(y0+y1)/2,steps=4); await g.mouse.move(x1,y1,steps=4); await g.mouse.up(); await tick(g,200)
    at=lambda:g.get_attribute('main.home','data-page')
    await drag(300,560,120,565); assert await at()=='eat'; await drag(300,300,120,300); assert await at()=='sleep'; await drag(300,300,120,300); assert await at()=='sleep'; await drag(120,300,300,305); assert await at()=='eat'; await drag(200,500,210,300); assert await at()=='eat'
    # let go of, the part below comes in from the side the swipe is heading from, like the part above
    await g.evaluate("go({tab:'train'})"); await tick(g,500); await g.wait_for_timeout(500)
    for x0,x1,way in((300,120,1),(120,300,-1)):
      await g.evaluate("()=>{window.X=[];const run=window.RUN={},p=document.querySelector('main.home').dataset.page,b=document.querySelector('.below'),f=()=>{if(RUN!==run)return;if(document.querySelector('main.home').dataset.page!==p)X.push(new DOMMatrix(getComputedStyle(b).transform).e);requestAnimationFrame(f)};f()}")
      await drag(x0,560,x1,560); await g.wait_for_timeout(600); X=await g.evaluate('X'); assert X and all(x*way>=0 for x in X) and any(abs(x)>5 for x in X) and X[-1]==0,(way,X)
    # a finger slows before it lifts: the page still turns, carries on from the finger's speed and never runs past. Dragging back says no
    async def swipe(xs):
      await g.evaluate("go({tab:'train'})"); await g.wait_for_timeout(700)
      await g.evaluate("()=>{window.X=[];window.LET=false;addEventListener('pointerup',()=>{LET=true},{once:true,capture:true});const run=window.RUN={},t=document.querySelector('.thumb'),f=()=>{if(RUN!==run)return;if(LET)X.push([document.timeline.currentTime,new DOMMatrix(getComputedStyle(t).transform).e/t.offsetWidth]);requestAnimationFrame(f)};f()}")
      await g.mouse.move(330,560); await g.mouse.down()
      for x in xs: await g.mouse.move(330-x,560); await g.wait_for_timeout(8)
      await g.mouse.up(); await g.wait_for_timeout(1000); return await at(),await g.evaluate('X')
    ease=lambda far,n=20:[far*(1-(1-i/n)**2) for i in range(1,n+1)]
    for far in(190,95):
      page_,X=await swipe(ease(far)); d=[b[1]-a[1] for a,b in zip(X,X[1:])]; assert page_=='eat' and abs(X[-1][1]-1)<.01 and max(x[1] for x in X)<=1.005 and min(d)>=-.002,(far,X)
      went=[x for x in X if x[0]-X[0][0]<=50]; assert went[-1][1]-X[0][1]<.55*(1-X[0][1]),('no lurch as the finger lifts',far,X[:6])
    back,X=await swipe(ease(200)+[200-x for x in ease(110)]); assert back=='train' and abs(X[-1][1])<.01,'dragged back'
    back,X=await swipe([x*3 for x in range(1,17)]+[48]*20); assert back=='train','a small slow nudge'
    await g.evaluate("go({tab:'train'})"); await g.wait_for_timeout(600)
    # ---- food: the goal for today and why it moved, and offers that go away
    g=await page(F,'eat',key='false'); await tick(g,300); said=await g.inner_text('.notes'); assert '280 kcal less today' in said and re.search(r'2,520',await g.inner_text('main')),(said,'the goal for today, and why it moved')
    await g.click('[aria-label="Don\'t show this again"]'); await tick(g); assert not await g.locator('text=Add an AI service').count() and (await J(g,'settings'))['aiCardOff']
    await g.evaluate("go({undo:{id:loadDay(today()).meals[0]?.id||(logAgain(repeats()[0].meal)),name:'Toast'}})"); await tick(g); undo=g.locator('.slotrow >> text=Undo'); assert await undo.is_visible(); await tick(g,8500); assert not await undo.count(),'Undo goes after 8 seconds'
    await g.evaluate("go({undo:{id:loadDay(today()).meals[0].id,name:'Toast'}})"); await tick(g,100); await g.evaluate("openSheet('food');closeSheet()"); await tick(g,100); assert not await undo.count(),'or on leaving'
    await g.click('.pill3 >> text=Train'); await tick(g,500); await g.click('text="Check in"'); await g.click('text=Save check-in'); await tick(g,100); assert await g.is_visible('text=Check-in saved'); assert (await g.locator('.notice').bounding_box())['y']>400,'clear of the header'
    # ---- the page the phone is told about, and no way past setup
    await g.evaluate("onAgain()"); await tick(g,100); assert await at()=='eat' and await g.locator('.sheet').count()==1; await g.evaluate('onBack()'); await tick(g,100); assert not await g.locator('.sheet').count(); await g.evaluate("go({tab:'sleep',sheets:[]})"); await tick(g,100); assert await g.evaluate('litTab')=='sleep'
    await g.evaluate("openSheet('setup')"); await tick(g,100); assert await g.evaluate('barShown')==False; await g.evaluate("go({sheets:[]})"); await tick(g,100); assert await g.evaluate('barShown')==True
    # ---- a backup from an older version: into a new app from its first screen, or into one already set up, which asks whose goals to use
    old=json.dumps(dict(app='lungebox',version=2,goals=dict(energy_kcal=2800),settings=dict(goals=dict(energy_kcal=2800),rest=95),profile=json.loads(F['profile']),body=dict(days={'2026-12-27':dict(kg=80,sleep=7,at=1)}),workouts=[],days=[]))
    g=await page({},'train'); await g.click('text=I have a backup'); await g.evaluate('t=>onImport(t)',old); await tick(g,100); assert not await g.locator('.sheet').count() and await g.is_visible('text=/^Restored 1 check-in/') and (await J(g,'settings'))['rest']==95 and (await J(g,'sleep'))['nights']['2026-12-27']['h']==7
    g=await page({'settings':json.dumps(dict(goals=dict(energy_kcal=2500),setupDone=True))},'train'); await g.evaluate('t=>onImport(t)',old); await tick(g,100); await look(g,'restored'); assert (await J(g,'settings'))['goals']['energy_kcal']==2500; await g.click('text=Use the ones from the backup'); await tick(g,100); x=await J(g,'settings'); assert x['goals']['energy_kcal']==2800 and x['rest']==95 and '2026-12-28' not in (await J(g,'body'))['days']
    # ---- the rest of the screens, for contrast and targets
    g=await page(F,'me')
    for n,s in(('food',"'food'"),('training',"'training'"),('body',"'body'"),('sleep',"'sleep'"),('night',"'night',{k:today()}"),('sleepsetup',"'sleepsetup'"),('settings',"'settings'"),*[(f'set-{x}',f"'setgroup',{{id:'{x}'}}") for x in('food','training','sleep','units','data','about')],('ai',"'ai'"),('diary',"'diary'"),('you',"'you'"),('week',"'week'"),('exercise',"'exercise',{name:'Bench Press (Barbell)'}"),('exercises',"'exercises'"),('past',"'past'"),('sport',"'sport'"),('checkin',"'checkin',{k:today()}"),('wsettings',"'wsettings'"),('routine',"'routine',{id:'p'}")):
      await g.evaluate(f"go({{sheets:[]}});openSheet({s})"); await tick(g,100); await look(g,n)
  for n,m in BAD.items(): print(n,json.dumps(m,indent=1))
  assert not BAD,'contrast or targets'
  assert not ERR,ERR
  print('clear ok')
asyncio.run(main())
