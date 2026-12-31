# Cheat days on the real screens: switching Eat off for the day and back, marking an earlier day, and what it did.
import asyncio,json,datetime
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
ERR=[]; OUT=sys.argv[1] if len(sys.argv)>1 else ''
async def main():
  async with async_playwright() as p:
    BR=await p.chromium.launch()
    async def page(files,tab='eat',w=390,h=844):
      c=await BR.new_context(viewport=dict(width=w,height=h),device_scale_factor=2 if OUT else 1,timezone_id='Australia/Brisbane',locale='en-AU'); g=await c.new_page()
      g.on('pageerror',lambda e:ERR.append(str(e))); g.on('console',lambda m:ERR.append(m.text) if m.type=='error' else None)
      async def serve(r):
        u=r.request.url.split('servings.invalid/')[1]
        await r.fulfill(path=f"{R}/test/{u[6:]}.jpg" if u[:6] in('photo/','thumb/') else f'{R}/dist/android/assets/{u}')
      await g.route('https://servings.invalid/**',serve); await g.clock.install(time='2026-12-28T15:30:00+10:00')
      await g.add_init_script(MOCK%(json.dumps(files),'true',tab)); await g.goto('https://servings.invalid/index.html'); await g.wait_for_timeout(500); await tick(g,1500); return g
    async def tick(g,ms=700): await g.clock.run_for(ms); await g.wait_for_timeout(200)
    async def shot(g,n):
      assert await g.evaluate('document.documentElement.scrollWidth<=innerWidth'),n
      if OUT: await g.screenshot(path=f'{OUT}/{n}.png')
    F=sample(); F['settings']=json.dumps({**json.loads(F['settings']),'aiCardOff':True,'goingSeen':'2026-12-28','creatine':5,'creatineChosen':True}); F['tips']=json.dumps(dict(on={}))
    F['2026-12-28']=json.dumps({**json.loads(F['2026-12-26']),'date':'2026-12-28'})
    day=lambda k:g.evaluate(f"JSON.parse(F['{k}']||'{{}}')")
    for w,h in((390,844),(320,568)):
      g=await page(F,w=w,h=h); n=len((await day('2026-12-28'))['meals'])
      await g.click('text=Make today a cheat day'); await tick(g,900); await g.wait_for_timeout(300)
      assert (await day('2026-12-28'))['cheat'] is True and await g.inner_text('.p1 .hh b')=='Cheat day, enjoy!'
      off=g.locator('.p1 .off, .below > div:not([hidden]) .off'); assert await off.count()==2 and all([await off.nth(i).evaluate('e=>e.inert') for i in(0,1)]); await shot(g,f'eat-off-{w}')
      assert json.loads(await g.evaluate('glanced'))['cheat'] is True
      # Log food has nothing to open the camera for; creatine still ticks
      await g.click('.logf'); await tick(g); assert await g.locator('.sheet >> text="Cheat day, enjoy!"').count()==1 and await g.evaluate('tabName')!='camera'; await shot(g,f'sheet-today-{w}')
      await g.evaluate('go({sheets:[]})'); await tick(g); await g.click('.below >> .creatine'); await tick(g); assert (await day('2026-12-28')).get('creatine') is not None
      await g.evaluate("homeTo('train')"); await tick(g,900); await g.wait_for_timeout(300); assert 'Cheat day' in await g.inner_text('.hn.tr'); await shot(g,f'train-{w}')
      await g.evaluate("homeTo('eat')"); await tick(g,900); await g.evaluate('scrollTo(0,0)')
      await g.click("text=Today isn't a cheat day"); await tick(g); d=await day('2026-12-28'); assert 'cheat' not in d and len(d['meals'])==n and not await g.locator('.off').count()
      # ---- an earlier day, and what it did
      await g.click('text=Mark an earlier cheat day'); await tick(g); await g.click('text=Show earlier days'); await tick(g,300)
      for k in('2026-12-27','2026-12-12'): await g.click(f'#cheat{k}'); await tick(g,300)
      assert (await day('2026-12-12'))['cheat'] is True; t=await g.inner_text('.sheet'); assert 'Too early to tell' in t and 'over a usual day' in t,t
      await g.evaluate("document.querySelector('.sheet').scrollTo(0,0)"); await shot(g,f'sheet-{w}')
      for k in('week','diary'): await g.evaluate(f"go({{sheets:[]}});openSheet('{k}',{{}})"); await tick(g); assert 'Cheat day' in await g.inner_text('.sheet'); await shot(g,f'{k}-{w}')
      await g.evaluate("go({sheets:[],range:'30',metric:'energy_kcal'});openSheet('food')"); await tick(g); assert await g.locator('.sheet .trend .cheat').count()==2; await g.locator('.sheet .trend').scroll_into_view_if_needed(); await shot(g,f'chart-{w}')
      await g.context.close()
    # ---- on a laptop
    g=await page(F,tab='me',w=1280,h=800); await g.click('.card.today >> text=Cheat days'); await tick(g); await g.click('text=Make today a cheat day'); await tick(g)
    assert 'Cheat day, enjoy!' in await g.inner_text('.card.today'); await shot(g,'laptop')
  assert not ERR,ERR
  print('cheat screens ok')
asyncio.run(main())
