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
  if(!r.width||!r.height||st.visibility==='hidden'||e.closest('svg,.trend'))continue; // a chart's columns are as wide as the days allow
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
    # ---- Train: a new person gets one thing to do
    g=await page({},'train'); await g.evaluate('go({sheets:[]})'); await tick(g,100); assert await g.is_visible('.card.first >> text=Your first workout') and await g.is_visible('.card.first .btn.main >> text=Start here') and await g.is_visible('text=Start an empty workout') and not await g.locator('button:has-text("Repeat")').count(); await look(g,'train_new')
    g=await page(F,'train'); assert await g.is_visible('.btn.main >> text=Start a workout') and await g.is_visible('text=Repeat Push') and await g.locator('.two >> text=Log sport').count() and await g.locator('.two >> text=Add past workout').count(); await look(g,'train')
    # ---- Me: the figure near the top, the calorie card on the first screen (less the tab bar), and offers that go away
    for w,h,fig in((390,844,220),(360,640,180)):
      g=await page(F,'me',w,h-66,key='false'); await tick(g,1500)
      assert abs((await g.locator('.hero-me canvas, .hero-me .bodies').first.bounding_box())['height']-fig)<2 or not await g.locator('.hero-me canvas').count()
      card=await g.locator('.card.today').bounding_box(); number=await g.locator('.card.today .big b').bounding_box()
      assert (card['y']+card['height']<=h-66) if w==390 else (number['y']+number['height']<=h-66),(w,card,number)
      said=await g.inner_text('.card.today'); assert re.search(r'of 2,520\s*kcal',said) and '280 kcal less today' in said,(said,'the goal for today, and why it moved')
      assert (await g.locator('.card.morning').bounding_box())['height']==56
      await look(g,f'me{w}')
    await g.click('[aria-label="Don\'t show this again"]'); await tick(g); assert not await g.locator('text=Add an AI service').count() and (await J(g,'settings'))['aiCardOff']
    await g.evaluate("go({undo:{id:loadDay(today()).meals[0]?.id||(logAgain(repeats()[0].meal)),name:'Toast'}})"); await tick(g); assert await g.is_visible('.undo'); await tick(g,8500); assert not await g.locator('.undo').count(),'Undo goes after 8 seconds'
    await g.evaluate("go({undo:{id:loadDay(today()).meals[0].id,name:'Toast'}})"); await tick(g,100); await g.evaluate("openSheet('food');closeSheet()"); await tick(g,100); assert not await g.locator('.undo').count(),'or on leaving'
    await g.click('.card.morning'); await g.click('text=Save check-in'); await tick(g,100); assert await g.is_visible('text=Check-in saved'); assert (await g.locator('.notice').bounding_box())['y']>400,'clear of the header'
    # ---- which tab is lit, and no tabs during setup
    await g.evaluate("onAgain()"); await tick(g,100); assert await g.evaluate('litTab')=='camera'; await g.evaluate('onBack()'); await tick(g,100); assert await g.evaluate('tabName')=='camera','back to Eat'; await g.evaluate("go({tab:'me',sheets:[]})"); await tick(g,100); assert await g.evaluate('litTab')=='me'
    await g.evaluate("openSheet('setup')"); await tick(g,100); assert await g.evaluate('barShown')==False; await g.evaluate("go({sheets:[]})"); await tick(g,100); assert await g.evaluate('barShown')==True
    # ---- the rest of the screens, for contrast and targets
    g=await page(F,'me')
    for n,s in(('food',"'food'"),('training',"'training'"),('body',"'body'"),('sleep',"'sleep'"),('night',"'night',{k:today()}"),('sleepsetup',"'sleepsetup'"),('settings',"'settings'"),('you',"'you'"),('week',"'week'"),('exercise',"'exercise',{name:'Bench Press (Barbell)'}"),('exercises',"'exercises'"),('past',"'past'"),('sport',"'sport'"),('checkin',"'checkin',{k:today()}"),('wsettings',"'wsettings'"),('routine',"'routine',{id:'p'}")):
      await g.evaluate(f"go({{sheets:[]}});openSheet({s})"); await tick(g,100); await look(g,n)
  for n,m in BAD.items(): print(n,json.dumps(m,indent=1))
  assert not BAD,'contrast or targets'
  assert not ERR,ERR
  print('clear ok')
asyncio.run(main())
