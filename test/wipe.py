# Delete everything, in the real web app: a slip doesn't do it, holding does, nothing comes back after a restart or from another tab, and it opens on the first screen.
import asyncio,json,zipfile,http.server,threading,functools,tempfile,shutil,os
from playwright.async_api import async_playwright
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W=tempfile.mkdtemp(); shutil.copytree(R+'/dist/web',W+'/servings')
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=W)); threading.Thread(target=srv.serve_forever,daemon=True).start()
U=f'http://127.0.0.1:{srv.server_port}/servings/'
PIC='00000000-0000-4000-8000-000000000001'
SEED="""async()=>{
  saveSettings({setupDone:true,notice:NOTICE,goals:{energy_kcal:2500}});saveProfile({age:24,height:178,sex:'m'});editBody(today(),{kg:80});
  saveTraining([{id:'w1',start:Date.now()-9e6,end:Date.now()-8e6,title:'Push',from:'forkcast',sets:[]}]);editDay(today(),d=>{d.meals.push({id:'m1',time:'08:00',note:'',photos:['PIC'],status:'done',name:'Toast',items:[]})});
  await tx('photos','readwrite',s=>s.put(new Blob([new Uint8Array([255,216,255,217])]),'PIC'));await storeKey('anthropic','sk-not-a-real-key','https://api.anthropic.com');localStorage.setItem('servings.queue','[]');localStorage.setItem('someone.else','stays');
  const d=await stillStore();await new Promise(ok=>{const t=d.transaction('p','readwrite');t.objectStore('p').put({at:1,png:new Blob(['x'])},'k');t.oncomplete=ok});await new Promise(r=>setTimeout(r,400))}""".replace('PIC',PIC)
LEFT="""async()=>{const n={};for(const s of['data','photos','vault'])n[s]=await tx(s,'readonly',x=>x.getAllKeys());const d=await stillStore();n.stills=await new Promise(ok=>{const r=d.transaction('p').objectStore('p').count();r.onsuccess=()=>ok(r.result)});n.local=Object.keys(localStorage);return n}"""
async def until(g,js):
  for _ in range(200):
    try:
      if await g.evaluate(js): return
    except Exception: pass  # it's between pages
    await asyncio.sleep(.1)
  raise AssertionError('never: '+js)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); E=[]
    async def fresh():
      c=await b.new_context(viewport=dict(width=390,height=820),accept_downloads=True); g=await c.new_page(); g.on('pageerror',lambda e:E.append(str(e))); await g.goto(U); await until(g,"window.Native&&document.querySelector('.sheet')"); return c,g
    async def full(g): await g.evaluate(SEED); n=await g.evaluate(LEFT); assert len(n['data'])>=5 and n['photos']==[PIC] and n['vault'] and n['stills']==1,n; return n
    async def emptied(g):
      await until(g,"document.querySelector('.sheet')&&/I have a backup/.test(document.body.innerText)"); await g.wait_for_timeout(500); n=await g.evaluate(LEFT)
      # What a new install saves by itself is allowed; anything of the person's isn't
      kept=await g.evaluate("async()=>JSON.stringify(await tx('data','readonly',s=>s.getAll()))"); assert not any(x in kept for x in ('Toast','Push','2500','178','"kg"')),kept
      assert not n['photos'] and not [k for k in n['vault'] if k!='aes'] and n['stills']<=1 and [k for k in n['local'] if k.startswith('servings.')]==[] and 'someone.else' in n['local'],n
      assert await g.evaluate("!training.list.length&&!profile&&!allDays().length&&!Native.hasKey('anthropic')"); return n
    c,g=await fresh(); await full(g); await g.reload(); await until(g,"window.Native&&typeof training!=='undefined'&&training.list.length===1"); other=await c.new_page(); await other.goto(U); await until(other,"typeof training!=='undefined'&&training.list.length===1")
    await g.bring_to_front(); await g.evaluate("go({sheets:[]});openSheet('setgroup',{id:'data'})"); await g.click('text=Delete everything'); await g.wait_for_timeout(200); await g.screenshot(path=R+'/test/wipe.png')
    btn=g.locator('.btn.wipe'); await btn.click(); await g.wait_for_timeout(300); assert (await g.evaluate(LEFT))['photos']==[PIC],'a tap is not enough'
    x=await btn.bounding_box(); await g.mouse.move(x['x']+80,x['y']+20); await g.mouse.down(); await g.wait_for_timeout(1200); assert await btn.inner_text()=='Keep holding'; await g.mouse.up(); await g.wait_for_timeout(1200); assert (await g.evaluate(LEFT))['photos']==[PIC],'let go early'
    async with g.expect_download() as d: await g.click('text=Make a backup first')
    saved=await (await d.value).path(); assert set(zipfile.ZipFile(saved).namelist())=={'data.json',f'photos/{PIC}.jpg'}
    await g.mouse.move(x['x']+80,x['y']+20); await g.mouse.down(); await g.wait_for_timeout(2300); await g.mouse.up()
    await emptied(g); await other.wait_for_timeout(500); await emptied(other); await g.reload(); await emptied(g)
    # the backup made on the way brings it back
    shutil.copy(saved,W+'/b.zip'); await g.set_input_files('#fjson',W+'/b.zip'); await g.wait_for_timeout(600); assert await g.evaluate('Native.hasPhoto(training&&loadDay(today()).meals[0].photos[0])'); assert await g.evaluate("training.list.length===1&&loadDay(today()).meals.length===1")
    # in dev one tap does it
    c,g=await fresh(); await full(g); await g.evaluate("window.APP_VERSION='2.30.0-dev.1';go({sheets:[]});openSheet('wipe')"); assert await g.is_visible('text=/everything in Lungebox Dev/') and not await g.locator('text=Make a backup first').count(); await g.click('.btn.wipe'); await emptied(g)
    print('errors',E); assert not E; print('wipe ok')
asyncio.run(main())
