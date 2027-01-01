# 12 or 24-hour times on the real screens: the phone's setting, the one in Settings, and the boxes that ask for a time.
import asyncio,json,re
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
ERR=[]; PHONE="window.NativeClock={is24:()=>!!window.p24,set:x=>{window.toldClock=x},pick:j=>{window.picked=JSON.parse(j)}};"
async def main():
  async with async_playwright() as p:
    BR=await p.chromium.launch()
    async def page(phone=True,w=390,**s):
      c=await BR.new_context(viewport=dict(width=w,height=844),device_scale_factor=2,timezone_id='Australia/Brisbane',locale='en-AU'); g=await c.new_page()
      g.on('pageerror',lambda e:ERR.append(str(e))); g.on('console',lambda m:ERR.append(m.text) if m.type=='error' else None)
      async def serve(r):
        u=r.request.url.split('servings.invalid/')[1]
        if u[:6] in('photo/','thumb/'): return await r.fulfill(path=f"{R}/test/{u[6:]}.jpg")
        await r.fulfill(path=f'{R}/dist/android/assets/{u}')
      await g.route('https://servings.invalid/**',serve); await g.clock.install(time='2026-12-28T15:30:00+10:00')
      F=sample(); F['settings']=json.dumps({**json.loads(F['settings']),**s})
      F['2026-12-28']=json.dumps(dict(date='2026-12-28',meals=[dict(id='m1',time='13:20',note='',photos=[],status='done',name='Toast',items=[dict(name='Toast',quantity=1,basis='1 slice',source='manual',per_basis=dict(energy_kcal=80))])]))
      await g.add_init_script(MOCK%(json.dumps(F),'true','eat')+(PHONE if phone else '')); await g.goto('https://servings.invalid/index.html'); await tick(g); return g
    async def tick(g,ms=700): await g.clock.run_for(ms); await g.wait_for_timeout(100)
    async def open_(g,kind,o={}): await g.evaluate("([k,o])=>{go({sheets:[]});openSheet(k,o)}",[kind,o]); await tick(g)
    async def saved(g): return await g.evaluate("JSON.parse(F['settings'])")
    words=lambda g: g.evaluate("document.querySelector('#app').innerText")
    AMPM=re.compile(r'\d ?[ap]m\b',re.I)
    # ---- the phone decides, and changing the phone shows on coming back
    g=await page(); assert '1:20 pm' in await words(g); await g.evaluate('window.p24=true;onResumeApp()'); await tick(g); t=await words(g); assert '13:20' in t and not AMPM.search(t),AMPM.findall(t)
    # a day logged only in part still doesn't count as a full one
    assert await g.evaluate("(()=>{const k=shift(today(),-2),n=fullDays().length;editDay(k,d=>{d.meals=d.meals.slice(0,1)});return n-fullDays().length})()")==1
    # no screen with times on it still says am or pm
    for kind,o in(('meal',dict(k='2026-12-28',id='m1')),('diary',{}),('workout',dict(id='w1')),('night',dict(k='2026-12-28')),('sleep',{}),('setgroup',dict(id='food')),('setgroup',dict(id='sleep')),('bedtime',{}),('sport',{})):
      await open_(g,kind,o); t=await words(g); v=await g.eval_on_selector_all('#app input','x=>x.map(i=>i.value).join(" ")'); assert not AMPM.search(t+v),(kind,AMPM.findall(t+v)); assert not await g.locator('input[type=time]').count(),kind
    # ---- the phone's own picker opens the right way, and what it says is saved
    await open_(g,'setgroup',dict(id='food')); assert await g.input_value('#en')=='21:00'; await g.click('#en'); assert await g.evaluate('picked')==dict(time='21:00',h24=True)
    await g.evaluate("onTime('20:15')"); await tick(g); assert await g.input_value('#en')=='20:15' and (await saved(g))['end']=='20:15'; await g.evaluate("onTime('01:00')"); assert (await saved(g))['end']=='20:15','nothing was asked'
    # an empty box opens on the usual time
    await open_(g,'night',dict(k='2026-12-20')); assert await g.input_value('#nb')==''; await g.click('#nb'); assert (await g.evaluate('picked'))['time']=='22:30'; await g.evaluate("onTime('23:10')"); await tick(g); assert await g.input_value('#nb')=='23:10'
    # ---- picked in Settings, it wins over the phone
    await open_(g,'setgroup',dict(id='units')); assert await g.is_visible('text=Times look like 18:05.'); await g.click('text="12-hour"'); await tick(g); assert await g.is_visible('text=Times look like 6:05 pm.') and (await saved(g))['clock']=='12' and await g.evaluate('toldClock')=='12'
    for w in(390,320): await g.set_viewport_size(dict(width=w,height=844)); assert await g.evaluate('document.documentElement.scrollWidth')<=w; assert await g.eval_on_selector_all('.seg button','x=>x.every(b=>b.scrollWidth<=b.clientWidth+1)'),w; await g.screenshot(path=f'test/c_units{w}.png')
    await open_(g,'night',dict(k='2026-12-20')); await g.screenshot(path='test/c_night320.png'); await g.set_viewport_size(dict(width=390,height=844))
    await open_(g,'setgroup',dict(id='food')); await g.click('#st'); assert await g.input_value('#st')=='7:00 am' and await g.evaluate('picked')==dict(time='07:00',h24=False)
    # ---- a browser keeps its own boxes until one is picked, then they're typed
    g=await page(False); await open_(g,'setgroup',dict(id='food')); assert await g.get_attribute('#st','type')=='time'; await g.fill('#st','06:30'); await tick(g); assert (await saved(g))['start']=='06:30'
    g=await page(False,clock='24'); await open_(g,'setgroup',dict(id='food')); assert await g.input_value('#en')=='21:00'
    for typed,now in(('19:45','19:45'),('8:10 pm','20:10'),('later','20:10'),('','20:10')): await g.fill('#en',typed); await g.press('#en','Tab'); await tick(g); assert await g.input_value('#en')==now and (await saved(g))['end']==now,(typed,await g.input_value('#en'))
    await open_(g,'meal',dict(k='2026-12-28',id='m1')); await g.fill('#tm','14:05'); await g.press('#tm','Tab'); await tick(g); assert await g.evaluate("loadDay('2026-12-28').meals[0].time")=='14:05' and '14:05' in await words(g)
    assert not ERR,ERR; print('clock ok'); await BR.close()
asyncio.run(main())
