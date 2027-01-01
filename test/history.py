# History on real screens: scroll and jump through past workouts, go from a PR or a rank to the very set, fix it, delete it.
import http.server,threading,functools,datetime
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=R+'/dist/web')); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'; OUT=sys.argv[1] if len(sys.argv)>1 else ''
def made():
  """Ten months of a made-up lifter, half of it brought in from Hevy, with one lateral raise typed wrong ten days ago."""
  now=int(datetime.datetime.now().timestamp()*1000); LR,BP,SQ,PU,CU='Lateral Raise (Dumbbell)','Bench Press (Barbell)','Squat (Barbell)','Pull Up','Bicep Curl (Dumbbell)'; L=[]
  for i in range(130):
    ago=1+(129-i)*2.4; t=int(now-ago*864e5); up=i//13; push=i%2==0
    lifts=[(BP,60+up*2.5,8+i%3),(LR,8+up//3,12+i%4)] if push else [(SQ,80+up*5,6+i%3),(PU,None,6+up//2+i%2),(CU,12+up//4,10+i%3)]
    w=dict(id=f'w{i}',start=t,end=t+3300000,title='Push' if push else 'Legs and pull',type='strength',learn=True)
    if i<65: w.update({'from':'hevy'},sets=[dict(ex=e,kg=k,reps=r,warm=False) for e,k,r in lifts for _ in range(3)])
    else: w.update({'from':'forkcast'},blocks=[dict(id=f'b{n}',ex=e,note='',rest=0,ss='',sets=[dict(type='normal',kg=k,reps=r-(j>1),rpe=None,secs=None,km=None,done=t) for j in range(3)]) for n,(e,k,r) in enumerate(lifts)])
    if i==126: w['blocks'][1]['sets'][1].update(kg=30,reps=3)
    L.append(w)
  g=lambda n,m,e,k='w':dict(id=n[:9],name=n,type=n,kind=k,equip=e,gym=None,photo=None,brand='',model='',start=m,step=2.5,added=1,by='text')
  gear=[g(BP,dict(Chest=.625,Triceps=.187,Shoulders=.187),'Barbell'),g(LR,dict(Shoulders=1),'Dumbbell'),g(SQ,dict(Quads=.625,Glutes=.375),'Barbell'),g(PU,dict(Lats=.7,Biceps=.3),'None','b'),g(CU,dict(Biceps=.77,Forearms=.23),'Dumbbell')]
  return {'settings':json.dumps(dict(notice=1,burst=False,setupDone=True,weight=False,loggedOff=True)),'profile':json.dumps(dict(sex='m',age=24,height=178,weight=81,sessions=4,aim='gain')),'workouts':json.dumps(dict(list=L)),'gear':json.dumps(dict(since=1,gyms=[],gym=None,pending=[],list=gear))}
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/opt/pw-browsers/chromium') if os.path.exists('/opt/pw-browsers/chromium') else await p.chromium.launch(); E=[]
    c=await b.new_context(viewport=dict(width=390,height=844),timezone_id='Australia/Brisbane',locale='en-AU',device_scale_factor=2 if OUT else 1); g=await c.new_page()
    g.on('pageerror',lambda e:E.append(str(e))); g.on('console',lambda m:E.append(m.text) if m.type=='error' and '404' not in m.text else None)
    async def shot(n):
      for w in(320,390):
        await g.set_viewport_size(dict(width=w,height=844)); await g.wait_for_timeout(120); over=await g.evaluate("[...document.querySelectorAll('.sheet,.sheet .card,.hr,.ds,.below .card')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className+e.innerText.slice(0,40))"); assert not over,(n,w,over)
      if OUT: await g.wait_for_timeout(900); await g.screenshot(path=f'{OUT}/{n}.png')
    top=lambda s:g.locator('.sheet').last.locator(s)
    async def here(text):
      await g.wait_for_selector('.ds.here'); await g.wait_for_timeout(700); r=g.locator('.ds.here'); assert text in await r.inner_text(),await r.inner_text(); y=(await r.bounding_box())['y']; assert 60<y<760,y
    await g.goto(U); await g.click('text=I understand'); await g.evaluate('f=>tx("data","readwrite",s=>{for(const k in f)s.put(f[k],k)})',made()); await g.goto(U)
    # ---- near the top of Train
    r=g.locator('.below >> text=Past workouts'); await r.scroll_into_view_if_needed(); await shot('1-train'); await r.click()
    assert await top('.hist').count()<40; assert await top('.hist .prt').count(); await shot('2-history')
    # ---- it goes on as you scroll, and a month is one tap
    n=await top('.hist').count(); await g.evaluate("(s=>s.scrollTo(0,s.scrollHeight))([...document.querySelectorAll('.sheet')].pop())"); await g.wait_for_timeout(300); assert await top('.hist').count()>n
    m=top('.jump .pill').last; name=await m.get_attribute('aria-label'); await m.click(); await g.wait_for_timeout(400); y=(await top('.hm').last.bounding_box())['y']; assert name in await top('.hm').last.inner_text() and 40<y<844,(name,y); await shot('3-month')
    # ---- every PR, and the typo stands out
    await top('.hviews .pill >> text=PRs').click(); await g.wait_for_timeout(100); await shot('4-prs'); await top('input[type=search]').fill('shoulders'); await g.wait_for_timeout(100); assert await top('.prh').count()<=2
    await top('text=30 kg each hand × 3').first.click(); await here('30 kg'); assert await g.locator('.ds.here .prt').count()==1; await shot('5-set')
    await g.evaluate('onBack()'); await g.wait_for_timeout(100); assert await top('input[type=search]').input_value()=='shoulders'
    # ---- from the rank to the set
    await g.evaluate("go({sheets:[]});openSheet('exercise',{name:'Lateral Raise (Dumbbell)'})"); await top('h2 >> text=PRs').scroll_into_view_if_needed(); await shot('6-exercise')
    await g.evaluate("go({sheets:[]});openSheet('muscles',{on:'Shoulders',view:'rank'})"); await top('.rkcard').scroll_into_view_if_needed(); await shot('7-rank'); await top('.rkcard .rkset').click(); await g.wait_for_selector('.ds.here')
    # ---- fix it, and everything follows
    await g.evaluate("(s=>go({sheets:[]})||openSetAt(s.id,s.at))((r=>({id:r.w.id,at:r.at}))(prs().best.find(x=>x.ex.startsWith('Lateral')).rows[0]))"); await here('30 kg'); await g.click('.ds.here'); await g.wait_for_timeout(100); assert await top('.btn.main').is_disabled(); await shot('8-fix')
    await top('#fixkg').fill('x'); await g.wait_for_timeout(50); assert await top('.btn.main').is_disabled(); await top('#fixkg').fill('10'); await top('#fixreps').fill('13'); await top('.btn.main').click(); await g.wait_for_timeout(200); assert await g.locator('.sheet').count()==1; assert '10 kg each hand × 13' in await g.inner_text('.ds.here')
    assert await g.evaluate("prs().best.find(x=>x.ex.startsWith('Lateral')).rows[0].s.kg")<30
    # ---- or delete it
    k=await g.locator('.ds').count(); await g.click('.ds.here'); await g.wait_for_timeout(750); await top('.btn.bad').click(); await g.wait_for_timeout(750); await top('text=Tap again to confirm').click(); await g.wait_for_timeout(200); assert await g.locator('.ds').count()==k-1 and not await g.locator('.ds.here').count()
    # ---- a workout from Hevy can be put right too
    await g.evaluate("go({sheets:[]});openSetAt('w3',[0,0])"); await here('kg'); await g.click('.ds.here'); await top('#fixreps').fill('5'); await top('.btn.main').click(); await g.wait_for_timeout(200); assert await g.evaluate("(w=>w.blocks[0].sets[0].reps===5&&w.blocks.length===3&&!w.sets)(training.list[3])")
    # ---- a laptop has it as well
    await g.set_viewport_size(dict(width=1280,height=800)); await g.evaluate("go({tab:'train',sheets:[]})"); await g.click('.wide .top >> text=History'); await g.wait_for_timeout(200); assert await top('.hist').count()
    print('errors',E); assert not E; await b.close(); print('history ok')
asyncio.run(main())
