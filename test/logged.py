# "How was this logged?" on real screens: asked from Train, rewritten, undone, and offered again on the exercise's page.
import http.server,threading,functools,subprocess
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=R+'/dist/web')); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'
F=json.loads(subprocess.check_output(['node',R+'/test/logged.js','files'])); OUT=sys.argv[1] if len(sys.argv)>1 else ''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/opt/pw-browsers/chromium') if os.path.exists('/opt/pw-browsers/chromium') else await p.chromium.launch(); E=[]
    c=await b.new_context(viewport=dict(width=390,height=844),timezone_id='Australia/Brisbane',locale='en-AU',device_scale_factor=2 if OUT else 1); g=await c.new_page()
    g.on('pageerror',lambda e:E.append(str(e))); g.on('console',lambda m:E.append(m.text) if m.type=='error' and '404' not in m.text else None)
    async def shot(n):
      await g.wait_for_timeout(350)
      for w in(320,390):
        await g.set_viewport_size(dict(width=w,height=844)); over=await g.evaluate("[...document.querySelectorAll('.sheet,.sheet .card,.sheet .choice,.slotrow')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className+e.innerText.slice(0,40))"); assert not over,(n,w,over)
      if OUT: await g.wait_for_timeout(300); await g.screenshot(path=f'{OUT}/{n}.png')
    kg=lambda ex,i=1:g.evaluate('([ex,i])=>{const s=blocksOf(training.list[23]).find(b=>b.ex===ex).sets[i];return[s.kg,s.reps]}',[ex,i])
    await g.goto(U); await g.click('text=I understand'); await g.evaluate('f=>tx("data","readwrite",s=>{for(const k in f)s.put(f[k],k)})',{**F,'body':json.dumps(dict(days={}))}); await g.goto(U)
    await g.wait_for_selector('.slot'); await g.evaluate("saveSettings({weight:false})"); await g.wait_for_selector('text=Check how 3 exercises were logged'); await shot('1-train')
    await g.click('text=Check how 3 exercises were logged'); assert await g.locator('.foot .btn.main').is_disabled(); await shot('2-ask')
    for i in range(3):
      ex=await g.inner_text('.sheet h2 >> nth=0')
      if 'Curl' in ex:
        await g.click('text=Both hands together'); await shot('3-curl'); await g.click('.foot >> text=Rewrite 24 workouts'); assert await kg(ex)==[22.5,10]
      elif 'Row' in ex:
        await g.click('text=Both arms together'); await shot('4-row'); await g.click('.foot >> text=Rewrite 24 workouts'); assert await kg(ex)==[30,10]
      else:
        await g.click('.choice >> nth=0'); await shot('5-squat'); await g.click('.foot >> text=Keep these numbers'); assert await kg(ex,0)==[40,10]
    await g.wait_for_selector('text=Past sets checked'); await shot('6-done')
    await g.click('[aria-label="Undo Bicep Curl (Dumbbell)"]'); assert await kg('Bicep Curl (Dumbbell)')==[45,10]
    await g.click('.foot >> text=Done'); await g.wait_for_selector('text=Check how 1 exercise was logged')
    await g.evaluate("openSheet('exercise',{name:'Single Arm Row (Cable)'})"); r=g.locator('text=How older sets were logged'); await r.scroll_into_view_if_needed(); await shot('7-page')
    await r.click(); await shot('8-change'); await g.click('text=Undo and put back the first numbers'); assert await kg('Single Arm Row (Cable)')==[30,21]
    await g.wait_for_selector('text=Were these for one arm or both?')
    await g.evaluate("go({sheets:[]})"); await g.click('[aria-label="Don\'t show this again"]'); await g.wait_for_timeout(200); assert not await g.locator('text=Check how').count()
    # one side at a time, from the Edit page
    await g.evaluate("openSheet('exercise',{name:'Bench Press (Barbell)'});openSheet('editgear',{id:gearOf('Bench Press (Barbell)').id})"); assert not await g.is_checked('#g1'); await g.check('#g1'); await shot('9-edit'); await g.click('text=/^Save$/'); await g.wait_for_timeout(200); assert await g.evaluate("sideFor('Bench Press (Barbell)')")
    await g.click('text=Were these for one arm or both?'); await g.wait_for_selector('text=I used both arms at once, or not sure')
    print('errors',E); assert not E; await b.close()
asyncio.run(main())
