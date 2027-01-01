# Adding exercises anywhere in a workout: a small Add and AI in the gaps before exercises you haven't started, and at the end.
import asyncio,json
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
ERR=[]
B,T,C,S='Bench Press (Barbell)','Triceps Rope Pushdown','Bicep Curl (Dumbbell)','Squat (Barbell)'
async def main():
  async with async_playwright() as p:
    BR=await p.chromium.launch()
    async def page(blocks=(B,T,C),key='true',w=390,h=844,scale=1):
      F=sample(); F['settings']=json.dumps({**json.loads(F['settings']),'aiCardOff':True,'look':'thermal','rpe':True,'rpeSaid':True})
      c=await BR.new_context(viewport=dict(width=w,height=h),device_scale_factor=scale,timezone_id='Australia/Brisbane',locale='en-AU'); g=await c.new_page()
      g.on('pageerror',lambda e:ERR.append(str(e))); g.on('console',lambda m:ERR.append(m.text) if m.type=='error' else None)
      async def serve(r):
        u=r.request.url.split('servings.invalid/')[1]; await r.fulfill(path=f'{R}/test/a.jpg' if u[:6] in('photo/','thumb/') else f'{R}/dist/android/assets/{u}')
      await g.route('https://servings.invalid/**',serve); await g.add_init_script(MOCK%(json.dumps(F),key,'train')); await g.goto('https://servings.invalid/index.html',timeout=8000); await g.wait_for_timeout(400)
      await g.evaluate("bs=>{startWorkout();saveActive({...active,blocks:bs.map(n=>newBlock(n,{sets:[newSet(),newSet()]}))});if(!document.querySelector('.live'))openLive()}",list(blocks)); await g.wait_for_timeout(500); return g
    names=lambda g:g.evaluate('active.blocks.map(b=>b.ex)')
    gaps=lambda g:g.locator('.live .gap [aria-label^="Add exercise"]').evaluate_all('l=>l.map(x=>x.ariaLabel)')
    async def log(g,bi): await g.evaluate("bi=>active.blocks[bi].sets.forEach((s,i)=>{setSet(bi,i,{kg:40,reps:8});logSet(bi,i)})",bi); await g.wait_for_timeout(200)
    async def look(g,n): await g.screenshot(path=f'test/add_{n}.png')
    async def answer(g,**o):
      await g.evaluate("o=>{const c=calls.filter(x=>x[1]&&x[1].body||x[1]&&x[1].messages||x[1]&&x[1].url).at(-1);onApi(c[0],200,JSON.stringify({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(o)}]}))}",o); await g.wait_for_timeout(300)
    asked=lambda g:g.evaluate('JSON.stringify(calls.at(-1))')

    # a gap before each exercise still to come and one at the end, all big enough to tap, and the old button is gone
    g=await page(); assert await gaps(g)==[f'Add exercise after {B}',f'Add exercise after {T}','Add exercise'],await gaps(g)
    assert not await g.locator('.live main > .btn').count()
    for b in await g.locator('.live .gap button').all(): x=await b.bounding_box(); assert x['height']>=44 and x['width']>=44,x
    await log(g,0); await look(g,'gaps')
    # by hand, in the middle: it lands there, and is next
    await g.click(f'[aria-label="Add exercise after {B}"]'); await g.click(f'.sheet >> nth=-1 >> .ex >> text={S}'); await g.click('text=Add 1 exercise'); await g.wait_for_timeout(400)
    assert await names(g)==[B,S,T,C]; assert await g.inner_text('.logbar .btn.main')==f'Next: {S}'
    # once you've moved on, one added in front of the exercise you're on but haven't started becomes the one you're on
    await g.click('.logbar .btn.main'); await g.wait_for_timeout(500); await g.evaluate("n=>addAfter(active.blocks[0].id,[n])",'Plank'); await g.wait_for_timeout(400)
    assert await names(g)==[B,'Plank',S,T,C] and 'Plank' in await g.inner_text('.live .cur header')
    # started, there is no gap in front of it
    await g.evaluate("setSet(1,0,{secs:30});logSet(1,0)"); await g.wait_for_timeout(200); assert f'Add exercise after {B}' not in await gaps(g)
    await g.context.close()

    # AI, one tap: it says it's choosing, then puts it there with the reason
    g=await page(); await log(g,0); await g.click(f'[aria-label="Add with AI after {T}"]'); await g.wait_for_timeout(150); assert await g.is_visible('text=Picking an exercise'); await look(g,'picking')
    q=await asked(g); assert 'PUT IT HERE' in q and q.index(T+' (')<q.index('PUT IT HERE')<q.index(C+' (')
    assert await g.locator('[aria-label^="Add with AI"]:not([disabled])').count()==0,'one at a time'
    await answer(g,name=S,why='Your quads have had nothing this week.'); assert await names(g)==[B,T,S,C]; assert await g.is_visible('text=Your quads have had nothing this week.'); await look(g,'picked')
    # something else, in words or not: swapped in the same place, and the first one isn't offered again
    await g.click('text=Something else'); await g.wait_for_timeout(200); await look(g,'else'); await g.fill('[aria-label="What would you like?"]','calves'); await g.click('text=Pick another'); await g.wait_for_timeout(200); assert await g.is_visible('text=Picking another')
    q=await asked(g); assert 'calves' in q and 'turned_down' in q and 'Library:' in q
    L='Seated Calf Raise (Machine)' if await g.evaluate("LIBRARY.some(e=>e.name==='Seated Calf Raise (Machine)')") else await g.evaluate("LIBRARY.find(e=>e.muscle==='Calves').name")
    await answer(g,name=L,why='Calves, as you asked.'); assert await names(g)==[B,T,L,C] and await g.evaluate('n=>gear.list.some(x=>x.name===n)',L)
    # one that isn't on the list leaves things as they are and says so
    await g.click('text=Something else'); await g.click('text=Pick another'); await g.wait_for_timeout(200); await answer(g,name='Moon Press',why=''); assert await names(g)==[B,T,L,C] and await g.is_visible("text=/didn't pick one you can use/")
    await g.click('.picked >> text=Remove'); await g.wait_for_timeout(200); assert await names(g)==[B,T,C] and not await g.locator('.picked').count()
    # the workout ended while it was choosing
    await g.click('[aria-label="Add with AI"]'); await g.wait_for_timeout(150); await g.evaluate("go({sheets:[]});discardWorkout();startWorkout();openLive()"); await answer(g,name=S,why='x'); assert await names(g)==[]
    await g.wait_for_timeout(200); await look(g,'empty'); assert await g.locator('.live .btn.main >> text="Add exercise"').count()==1 and await g.is_visible('text=Pick one with AI'); await g.context.close()

    # a superset stays together
    g=await page(); await g.evaluate("saveActive({...active,blocks:active.blocks.map((b,i)=>i<2?{...b,ss:'A'}:b)})"); await g.wait_for_timeout(200); assert await gaps(g)==[f'Add exercise after {T}','Add exercise']
    await g.evaluate("n=>addAfter(active.blocks[0].id,[n])",S); assert await names(g)==[B,T,S,C]; await g.context.close()
    # no AI service: the button goes to setting one up. A small phone fits it all
    g=await page(key='false',w=320,h=568); assert await g.evaluate('document.documentElement.scrollWidth')<=320; await g.click('[aria-label="Add with AI"]'); await g.wait_for_timeout(300); assert await g.evaluate("ui.sheets.at(-1).kind")=='ai'; await g.context.close()
    print('add in ok',ERR); assert not ERR
asyncio.run(main())
