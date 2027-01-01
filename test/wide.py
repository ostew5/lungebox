# The laptop layout, on the real website with six weeks of made-up data.
import http.server,threading,functools,zipfile,io,datetime
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=R+'/dist/web')); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']); E=[]
    c=await b.new_context(viewport=dict(width=1440,height=1000),timezone_id='Australia/Brisbane',locale='en-AU',accept_downloads=True); g=await c.new_page(); await g.clock.set_fixed_time('2026-12-28T15:30:00+10:00')
    g.on('pageerror',lambda e:E.append(str(e))); g.on('console',lambda m:E.append(m.text) if m.type=='error' and '404' not in m.text else None)
    await g.goto(U); await g.click('text=I understand'); await g.wait_for_selector('text=Your aim'); F=sample()
    F['routines']=json.dumps(dict(list=[dict(id='r',name='Push day',blocks=[])])); F['gear']=F['gear'].replace('"since": 1790000000000','"since": 1700000000000')
    await g.evaluate('f=>tx("data","readwrite",s=>{for(const k in f)s.put(f[k],k)})',F); await g.goto(U+'?open=me'); await g.wait_for_selector('.dash'); await g.wait_for_timeout(700)
    async def fits(n):
      for w in(1000,1100,1440,1920):
        await g.set_viewport_size(dict(width=w,height=1000)); await g.wait_for_timeout(120); assert await g.evaluate('document.documentElement.scrollWidth')<=w,(n,w)
        over=await g.evaluate("[...document.querySelectorAll('main.wide .card')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className)"); assert not over,(n,w,over)
      await g.set_viewport_size(dict(width=1440,height=1000)); await g.wait_for_timeout(150)
    await g.screenshot(path='test/wd1.png'); await fits('me')
    nav=await g.locator('#nav').bounding_box(); assert nav['width']==200 and nav['height']==1000
    # sheets open as a panel, and clicking beside one closes it
    await g.click('.mus'); await g.wait_for_timeout(100); s=await g.locator('.sheet').bounding_box(); assert s['x']>=870 and s['width']<=570,s; await g.screenshot(path='test/wd2.png'); await g.mouse.click(500,500); await g.wait_for_timeout(100); assert not await g.locator('.sheet').count()
    await g.click('[data-tab=train]'); await g.wait_for_timeout(900); assert 'Bench Press' in await g.inner_text('.hero h2') and await g.locator('tbody tr').count()>8 and await g.is_visible('text=Next time'); await g.screenshot(path='test/wd3.png'); await fits('train')
    await g.fill('[type=search]','squat') if await g.locator('.picks [type=search]').count() else None; await g.click('.picks button >> text=Squat'); await g.wait_for_timeout(300); assert 'Squat' in await g.inner_text('.hero h2')
    await g.click('text=Start a workout'); await g.wait_for_timeout(200); await g.screenshot(path='test/wd4.png'); await g.evaluate('discardWorkout();go({sheets:[]})')
    await g.click('[data-tab=export]'); await g.wait_for_timeout(200); await g.screenshot(path='test/wd5.png'); await fits('export')
    # food off: no food columns anywhere. Dates are kept to.
    await g.uncheck('#xfood'); await g.fill('.exp [type=date] >> nth=0','2026-12-10'); await g.fill('.exp [type=date] >> nth=1','2026-12-20'); await g.click('.seg >> text=CSV')
    async with g.expect_download() as d: await g.click('text=Export CSV files')
    assert (await d.value).suggested_filename=='Lungebox data CSV 2026-12-28.zip'; z=zipfile.ZipFile(await (await d.value).path()); assert not z.testzip(); n=z.namelist(); assert 'Sets.csv' in n and 'Meals.csv' not in n and 'Foods.csv' not in n; days=z.read('Days.csv').decode().split('\n'); assert 'energy_kcal' not in days[0] and 'weight_kg' in days[0]; dates=[l.split(',')[0] for l in days[1:]]; assert min(dates)>='2026-12-10' and max(dates)<='2026-12-20' and dates,dates; assert 'carbs' not in z.read('Workouts.csv').decode().split('\n')[0]
    await g.click('.seg >> text=Excel')
    async with g.expect_download() as d: await g.click('text=Export to Excel')
    import openpyxl; wb=openpyxl.load_workbook(open(await (await d.value).path(),'rb')); assert 'Sets' in wb.sheetnames and 'Meals' not in wb.sheetnames
    # a photo dropped anywhere, or pasted, opens Eat with it attached
    drop="""t=>{const d=new DataTransfer(),c=document.createElement('canvas');c.width=c.height=50;c.getContext('2d').fillRect(0,0,50,50);return new Promise(ok=>c.toBlob(b=>{d.items.add(new File([b],'a.png',{type:'image/png'}));document.body.dispatchEvent(t==='drop'?new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}):new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}));setTimeout(ok,500)}))}"""
    await g.evaluate(drop,'drop'); assert await g.locator('#thumbs img').count()==1; await g.click('[data-tab=me]'); await g.evaluate(drop,'paste'); assert await g.locator('#thumbs img').count()==2; await g.screenshot(path='test/wd6.png')
    # narrow again: back to the phone layout
    await g.set_viewport_size(dict(width=390,height=800)); await g.click('#cclose'); await g.wait_for_timeout(200); assert await g.locator('main.home .dock').count() and not await g.is_visible('#nav') and not await g.locator('.dash').count() and not await g.is_visible('#brand') and not await g.is_visible('[data-tab=export]')
    await g.evaluate("openSheet('export')"); await g.wait_for_timeout(100); assert await g.evaluate("(s=>s.scrollWidth<=s.clientWidth)(document.querySelector('.sheet'))"); await g.screenshot(path='test/wd7.png'); print('errors',E); assert not E
asyncio.run(main())
