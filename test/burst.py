# What shows after a set is ticked: it comes at once, says and shows the right muscles, and never gets in the way of the RPE row, the rest timer or the page.
import asyncio,json,sys
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
ERR=[]
B='Bench Press (Barbell)'; T='Triceps Rope Pushdown'
async def main():
  async with async_playwright() as p:
    BR=await p.chromium.launch()
    async def page(set={},w=390,h=844,calm=False,blocks=((B,3),(T,2)),scale=1):
      F=sample(); F['settings']=json.dumps({**json.loads(F['settings']),'aiCardOff':True,'look':'thermal','autoRest':True,'rest':90,'rpe':True,'rpeSaid':True,'burst':True,**set})
      c=await BR.new_context(viewport=dict(width=w,height=h),device_scale_factor=scale,timezone_id='Australia/Brisbane',locale='en-AU',reduced_motion='reduce' if calm else 'no-preference'); g=await c.new_page()
      g.on('pageerror',lambda e:ERR.append(str(e))); g.on('console',lambda m:ERR.append(m.text) if m.type=='error' else None)
      async def serve(r):
        u=r.request.url.split('servings.invalid/')[1]; await r.fulfill(path=f'{R}/test/a.jpg' if u[:6] in('photo/','thumb/') else f'{R}/dist/android/assets/{u}')
      await g.route('https://servings.invalid/**',serve); await g.add_init_script(MOCK%(json.dumps(F),'false','train')); await g.goto('https://servings.invalid/index.html'); await g.wait_for_timeout(500)
      await g.evaluate("""bs=>{startWorkout();saveActive({...active,blocks:bs.map(([n,k])=>newBlock(n,{sets:Array.from({length:k},()=>newSet('normal'))}))});active.blocks.forEach((b,i)=>b.sets.forEach((s,j)=>setSet(i,j,{kg:40,reps:8})));if(!document.querySelector('.live'))openLive()}""",[list(b) for b in blocks]); await g.wait_for_timeout(600); return g
    tick=lambda g,n=0: g.locator('.live .set .tk').nth(n).click()
    lit=lambda g: g.wait_for_selector('.burst.land',timeout=15000)
    g=await page(scale=2); assert not await g.locator('.burst').count()
    await tick(g,0); await lit(g); await g.wait_for_timeout(250); await g.screenshot(path='test/b1.png'); await g.wait_for_timeout(2500); await g.screenshot(path='test/b2.png')
    assert 'Chest' in await g.locator('.burst').get_attribute('aria-label') and not await g.locator('.burst .words').count()
    # the set being rated is there too and can be fixed. While you're typing in it, it stays
    row=g.locator('.burst .bq .set.done'); assert await row.locator('input').evaluate_all('l=>l.map(x=>x.value)')==['40','8']; await row.locator('[aria-label^="Reps"]').fill('9')
    assert await g.evaluate('active.blocks[0].sets[0].reps')==9 and await g.evaluate('!!active.blocks[0].sets[0].done'); u=await g.evaluate('active.restUntil'); await g.evaluate('saveActive({...active,restUntil:Date.now()-1})'); await g.wait_for_timeout(1300); assert await g.locator('.burst').count()
    await g.evaluate('u=>saveActive({...active,restUntil:u})',u); await row.locator('input').first.evaluate('()=>document.activeElement.blur()')
    # the rest timer is running and works on top of it, and rating the set there saves it and puts it away
    assert await g.evaluate('restLeft()')>60; a=await g.evaluate('active.restUntil'); await g.click('.restbar >> text=+15'); assert await g.evaluate('active.restUntil')-a==15000 and await g.locator('.burst').count()
    await g.click('.burst [aria-label="RPE 8"]'); assert await g.evaluate('active.blocks[0].sets[0].rpe')==8; await g.wait_for_selector('.burst',state='detached',timeout=4000)
    # a tap anywhere hides it, and the row is still there to rate on the page. So does the back button, and skipping the rest
    await tick(g,1); await lit(g); await g.mouse.click(200,200); await g.wait_for_selector('.burst',state='detached'); assert await g.locator('.live .left.rate').count()==1 and await g.locator('.live').count()
    await g.evaluate("setSet(0,1,{done:null})"); await g.wait_for_timeout(100); assert not await g.locator('.burst').count(); await tick(g,1); await lit(g); assert await g.evaluate('onBack()') and await g.evaluate("!!document.querySelector('.live')"); await g.wait_for_selector('.burst',state='detached')
    await tick(g,2); await lit(g); await g.wait_for_timeout(1500); await g.screenshot(path='test/b3.png'); await g.wait_for_timeout(1500)
    # the whole exercise: names that fill towards the plan, chest done, triceps with more to come
    w=await g.evaluate("[...document.querySelectorAll('.words p')].map(p=>[p.querySelector('b').textContent,p.querySelector('small').textContent,p.querySelector('b').style.getPropertyValue('--k')])"); assert w[0]==['Chest','3/3 sets','100%'],w
    t=[x for x in w if x[0]=='Triceps'][0]; assert t[2]!='100%',w; assert await g.is_visible('.logbar >> text=Next: '+T); await g.screenshot(path='test/b4.png')
    for q in ('.burst .words','.burst .bq','.burst .hide'):
      b=await g.locator(q).bounding_box(); bar=await g.locator('.logbar').bounding_box(); assert b['y']+b['height']<=bar['y']+1,(q,b,bar)
    # moving on puts it away. The unrated set keeps its row and its RPE on the page until it's rated or the next one is ticked
    await g.click('.logbar >> text=Next: '+T); await g.wait_for_selector('.burst',state='detached',timeout=4000); old=g.locator('.block.small'); assert await old.locator('.set.done').count()==1 and await old.locator('.left.rate').count()==1
    await old.locator('[aria-label="RPE 9"]').click(); assert await g.evaluate('active.blocks[0].sets[2].rpe')==9 and 'RPE 9' in await old.locator('.left.rate p').inner_text()
    await tick(g,1); await lit(g); assert not await old.locator('.set').count() and await old.locator('.did').count()==3
    await g.click('.restbar >> text=Skip'); await g.wait_for_selector('.burst',state='detached',timeout=4000); await g.context.close()
    # small phone: nothing runs off, and the body keeps some room
    g=await page(w=320,h=568,blocks=((B,1),)); await tick(g); await lit(g); await g.wait_for_timeout(2500); await g.screenshot(path='test/b5.png'); assert (await g.locator('.burst canvas').bounding_box())['height']>100; assert await g.evaluate('document.documentElement.scrollWidth')<=320; await g.context.close()
    # no rest and no question: it goes by itself. A warm-up and a slip don't bring it, and it can be turned off
    g=await page({'autoRest':False,'rest':0,'rpe':False,'askLeft':False},calm=True); await g.evaluate("setSet(0,0,{type:'warmup'})"); await tick(g,0); await g.wait_for_timeout(500); assert not await g.locator('.burst').count()
    await tick(g,1); await lit(g); await g.wait_for_selector('.burst',state='detached',timeout=9000); await g.evaluate("setSet(0,2,{kg:400})"); await tick(g,2); await g.wait_for_timeout(500); assert not await g.locator('.burst').count() and await g.locator('.slip').count(); await g.context.close()
    g=await page({'burst':False}); await tick(g); await g.wait_for_timeout(800); assert not await g.locator('.burst').count()
    # finishing the workout that lifts your overall rank gives it the screen last, once, with the way to the app icon
    g=await page(); await g.evaluate("""()=>{window.R0=overallRank;const w=training.list.length;overallRank=()=>training.list.length>w?3:2}"""); await tick(g,0); await lit(g); await g.mouse.click(200,200); await g.wait_for_selector('.burst',state='detached')
    await g.click('.live .pill.on >> text=Finish'); await g.locator('.sheet').last.locator('.btn.main').click()
    for i in range(6):
      await g.wait_for_selector('.rise.land h1',timeout=15000)
      if await g.is_visible('.rise >> text=Your overall rank'): break
      await g.click('.rise .btn.main')
    assert await g.inner_text('.rise h1')=='Gold'; await g.wait_for_timeout(2500); await g.screenshot(path='test/b6.png'); await g.click('.rise >> text=Put it on your app icon'); await g.wait_for_timeout(600); await g.screenshot(path='test/b7.png'); assert await g.evaluate("ui.sheets[ui.sheets.length-1].kind")=='icon'
    await g.evaluate('onBack()'); await g.wait_for_timeout(300); await g.click('.rise >> text=Done'); await g.wait_for_timeout(300); assert await g.evaluate("ui.sheets[ui.sheets.length-1].kind")=='workout'; await g.context.close()
    print('errors',ERR); assert not ERR
asyncio.run(main())
