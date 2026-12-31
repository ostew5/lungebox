# The feature tips on the real screens: where they sit, what a tap and the cross do, and where they never show.
import asyncio,json
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
ERR=[]
async def main():
  async with async_playwright() as p:
    BR=await p.chromium.launch()
    async def page(files,tab='train',w=390,h=844,key='false',at='2026-12-28T15:30:00+10:00'):
      c=await BR.new_context(viewport=dict(width=w,height=h),device_scale_factor=2,timezone_id='Australia/Brisbane',locale='en-AU'); g=await c.new_page()
      g.on('pageerror',lambda e:ERR.append(str(e))); g.on('console',lambda m:ERR.append(m.text) if m.type=='error' else None)
      async def serve(r):
        u=r.request.url.split('servings.invalid/')[1]
        if u[:6] in('photo/','thumb/'): return await r.fulfill(path=f"{R}/test/{u[6:]}.jpg")
        await r.fulfill(path=f'{R}/dist/android/assets/{u}')
      await g.route('https://servings.invalid/**',serve); await g.clock.install(time=at)
      await g.add_init_script(MOCK%(json.dumps(files),key,tab)); await g.goto('https://servings.invalid/index.html'); await g.wait_for_timeout(500); return g
    J=lambda g,k: g.evaluate(f"JSON.parse(F['{k}'])")
    async def tick(g,ms=700): await g.clock.run_for(ms); await g.wait_for_timeout(150)
    async def tomorrow(g): await g.clock.run_for(1000); await g.evaluate("()=>{tips={...tips,day:{...tips.day,k:shift(today(),-1)}};redraw()}"); await tick(g)
    F=sample(); F['settings']=json.dumps({**json.loads(F['settings']),'aiCardOff':True,'look':'thermal'})
    # ---- on Train, above the button, on every size, without covering anything
    for w,h in((390,844),(360,640),(320,568)):
      g=await page(F,w=w,h=h); await tick(g,1500); t=g.locator('.slotrow.tip'); assert await t.count()==1
      assert await t.locator('b').inner_text()=="You've done Push 13 times without a routine",await t.inner_text()
      hero=await g.locator('.p0 .hero').bounding_box(); act=await g.locator('.p0 .act').bounding_box(); dock=await g.locator('.dock').bounding_box()
      assert act['y']+act['height']<=dock['y']+1 and hero['height']>=h*.24,(w,hero,act,dock); assert await g.evaluate('document.documentElement.scrollWidth')<=w
      for b in await t.locator('button').all(): x=await b.bounding_box(); assert x['width']>=43.5 and x['height']>=43.5,x
      await g.screenshot(path=f'test/t_train{w}.png')
      if w<390: await g.context.close()
    # ---- seen counts once; a tap opens it, saving a routine does it, and nothing else comes that day
    g=await page(F); await tick(g,1500); s=await J(g,'tips'); assert s['day']==dict(k='2026-12-28',id='routine') and s['on']['routine']['n']==1,s
    await g.click('.slotrow.tip >> text=/Push 13 times/'); await tick(g); assert await g.is_visible('.menu >> text=Save as a routine'); await g.screenshot(path='test/t_routine.png')
    await g.click('[aria-label="Save Push"]'); await tick(g); assert [r['name'] for r in (await J(g,'routines'))['list']]==['Push'] and not await g.locator('.sheet').count() and not await g.locator('.slotrow.tip').count()
    await tomorrow(g); t=g.locator('.slotrow.tip'); assert await t.count()==1 and 'Push' not in await t.inner_text(); was=await J(g,'tips')
    # ---- the cross puts one away for good
    await g.click('.slotrow.tip .x'); await tick(g); assert not await t.count() and (await J(g,'tips'))['on'][was['day']['id']]['off']==1
    # ---- never in a workout, and off means off
    await tomorrow(g); await tick(g); shown=await t.count(); await g.evaluate("startWorkout(null);openLive()"); await tick(g); assert not await t.count()
    await g.evaluate("go({sheets:[]})"); await tick(g); assert not await t.count(); await g.evaluate("discardWorkout()"); await tick(g)
    await g.evaluate("openSheet('setgroup',{id:'units'})"); await tick(g); await g.screenshot(path='test/t_setting.png'); await g.click('#tips'); await tick(g); assert (await J(g,'settings'))['tips'] is False; await g.evaluate("go({sheets:[]})"); await tick(g); assert not await t.count()
    # ---- a tip for Eat waits there and isn't used up by looking at Train
    E={**F,'tips':json.dumps(dict(on=dict(report=dict(off=1)))),'settings':json.dumps({**json.loads(F['settings']),'goingSeen':'2026-12-28'}),'routines':json.dumps(dict(list=[dict(id='r',name='Push',blocks=[])]))}; g=await page(E,key='true'); await tick(g,1500); assert not await g.locator('.p0 .tip').count() and (await J(g,'tips')).get('day') is None and (await J(g,'tips'))['up']['id']=='ideas'
    await g.click('.pill3 >> text=Eat'); await tick(g,900); await g.wait_for_timeout(500); t=g.locator('.p1 .tip'); assert await t.count()==1,await g.inner_text('.p1 .act'); assert (await J(g,'tips'))['day']['id']=='ideas'; await g.screenshot(path='test/t_eat.png')
    await t.locator('button >> nth=0').click(); await tick(g); assert ['ask'] in await g.evaluate('calls')
    # ---- every tip opens something, with no errors
    for i in await g.evaluate("TIPS.map(t=>t.id)"):
      await g.evaluate("go({sheets:[]})"); ok=await g.evaluate("id=>{const t=tipById(id);if(id==='week'||!t.ready())return false;const [k,o]=t.open();TIP_ACTS[k]?TIP_ACTS[k]():openSheet(k,o);return TIP_ACTS[k]?'act':'sheet'}",i); await tick(g,200)
      if ok=='sheet': assert await g.locator('.sheet').count()>=1,i
    for i in('super','drops','sides','next'):
      await g.evaluate("id=>{go({sheets:[]});openSheet('tip',{id})}",i); await tick(g,200); assert await g.locator('.menu p').count()==1
    await g.screenshot(path='test/t_how.png')
    # ---- the report and the ranks count as used once they've been on the screen, however they were reached
    await g.evaluate("go({sheets:[]});tips={...tips,used:{}};openSheet('muscles',{})"); await tick(g,200); assert not await g.evaluate("!!tips.used.ranks"); await g.click('.sheet .seg >> text="Rank"'); await tick(g,200); assert await g.evaluate("!!tips.used.ranks")
    await g.evaluate("go({sheets:[]});openSheet('report')"); await tick(g,200); assert await g.evaluate("!!tips.used.report")
    # ---- a new person sees none on day one
    g=await page({'settings':json.dumps(dict(setupDone=True))}); await tick(g,1000); assert not await g.locator('.tip').count()
  assert not ERR,ERR
  print('tips screens ok')
asyncio.run(main())
