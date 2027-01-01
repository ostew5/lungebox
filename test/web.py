import asyncio,json,http.server,threading,functools,os,re,shutil
from playwright.async_api import async_playwright
R=__import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__))); W='/tmp/pages'; shutil.rmtree(W,ignore_errors=True); os.makedirs(W); shutil.copytree(R+'/dist/web',W+'/servings')
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8765),functools.partial(H,directory=W)); threading.Thread(target=srv.serve_forever,daemon=True).start()
U='http://127.0.0.1:8765/servings/'
item=dict(name='Weet-Bix',count_seen=4,how_worked_out='4 on the plate',basis='1 biscuit (15 g)',quantity=4,energy=224,energy_unit='kJ',protein_g=1.9,carbs_g=10,fat_g=.2,saturated_fat_g=.1,sugar_g=.4,fibre_g=1.7,sodium_mg=41,source='label',source_detail='Photo 2',confidence='high')
seen=[]
async def until(g,js):
  for _ in range(80):
    if await g.evaluate(js): return
    await asyncio.sleep(.1)
  raise AssertionError('never: '+js)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    c=await b.new_context(viewport=dict(width=384,height=780),device_scale_factor=2,permissions=['camera'],locale='en-AU',timezone_id='Australia/Brisbane',accept_downloads=True)
    async def api(r):
      if r.request.method=='OPTIONS': return await r.fulfill(status=200,headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'})
      
      if r.request.method=='GET': return await r.fulfill(status=200,headers={'access-control-allow-origin':'*'},json=dict(data=[dict(id='claude-haiku-5-5',display_name='Claude Haiku 5.5')]))
      j=r.request.post_data_json; seen.append((r.request.headers,j)); props=j['output_config']['format']['schema']['properties']; plan='ideas' in props
      if 'logged_as' in props: return await r.fulfill(status=200,headers={'access-control-allow-origin':'*'},json=dict(stop_reason='end_turn',usage={},content=[dict(type='text',text=json.dumps(dict(clear=True,name='Chest Press',brand='',model='',library='Chest Press (Machine)',equipment='Machine',logged_as='weight and reps',main_muscles=[],helping_muscles=[],weight_step_kg=None,setup='Seat so the handles are at mid chest.')))]))
      o=dict(summary='You need protein.',foods_seen=['eggs'],problem='',ideas=[dict(title='Egg Scramble',portions=['3 eggs'],how='Scramble.',why='Quick protein.',to_buy=[],energy_kcal=300,protein_g=24,carbs_g=2,fat_g=21,fibre_g=0)]) if plan else dict(meal_name='Weet-Bix Stack',description='Four Weet-Bix',items=[item],meal_photo=1,creatine_g=None,problem='')
      await r.fulfill(status=200,headers={'access-control-allow-origin':'*'},json=dict(stop_reason='end_turn',usage={},content=[dict(type='text',text=json.dumps(o))]))
    await c.route('https://api.anthropic.com/**',api)
    g=await c.new_page(); E=[]
    def hook(g): g.on('pageerror',lambda e:E.append('page '+str(e))); g.on('console',lambda m:E.append(m.text) if m.type=='error' else None)
    hook(g); await g.goto(U); await g.wait_for_selector('text=Before you start'); assert await g.evaluate("!!mustAccept()"),'nothing else until it is accepted'; await g.click('text=I understand'); await g.wait_for_selector('text=Your aim'); await g.click('text=Skip'); await g.wait_for_selector('.dock'); assert await g.get_attribute('main.home','data-page')=='train' and not await g.is_visible('#nav'); await g.click('[aria-label="You and settings"]'); await g.click('.sheet >> text="Food"'); await g.fill('#protein_g','150'); await g.fill('#energy_kcal','2800'); await g.press('#energy_kcal','Tab'); await g.go_back(); await g.wait_for_timeout(100); await g.click('.sheet >> text="AI"'); await g.click('.choice >> text=Anthropic >> nth=0')
    await g.fill('input[type=password]','sk-ant-secret123'); await g.click('text=Connect'); await g.wait_for_selector('text=Key saved')
    # each sheet is one step back
    await g.go_back(); await g.wait_for_timeout(100); assert await g.locator('.sheet').count()==2; await g.go_back(); await g.wait_for_timeout(100); assert await g.locator('.sheet').count()==1; await g.go_back(); await g.wait_for_timeout(100); assert not await g.locator('.sheet').count() and g.url==U
    await g.click('.logf'); await until(g,"document.querySelector('#video').videoWidth>0"); await g.wait_for_timeout(300)
    await g.click('#shutter'); await until(g,"!document.querySelector('#shutter').disabled"); await g.click('#shutter'); await until(g,"document.querySelectorAll('#thumbs img').length==2")
    await g.fill('#cnote','I ate 4'); await g.screenshot(path='test/w1.png'); await g.click('#clog')
    await g.wait_for_selector('.mrow >> text=Weet-Bix Stack'); h,j=seen[0]; con=j['messages'][0]['content']
    assert h['x-api-key']=='sk-ant-secret123' and h['anthropic-dangerous-direct-browser-access']=='true'; assert [x['type'] for x in con]==['text','image','text','image','text'] and con[1]['source']['data'].startswith('/9j/')
    assert not await g.evaluate("document.querySelector('#video').srcObject")
    async def pics(): return await g.eval_on_selector_all('#app img','x=>x.map(i=>i.complete&&i.naturalWidth>0)')
    await g.wait_for_timeout(400); a=await pics(); assert a and all(a),a; await g.screenshot(path='test/w2.png')
    # key is not stored readable
    raw=await g.evaluate("""async()=>{const d=await dbReady;const o={};for(const s of['data','vault'])o[s]=await new Promise(r=>{const q=d.transaction(s).objectStore(s).getAll();q.onsuccess=()=>r(q.result)});let ex='no';try{await crypto.subtle.exportKey('raw',await secret());ex='yes'}catch(e){}
      return {ls:JSON.stringify(localStorage),data:JSON.stringify(o.data),v:o.vault.map(x=>x.data?new TextDecoder('latin1').decode(x.data):'').join(''),ex}}"""); assert 'sk-ant' not in raw['ls']+raw['data']+raw['v'] and raw['ex']=='no'
    # back button closes a sheet, stays in the app
    await g.click('.mrow >> text=Weet-Bix Stack'); await g.wait_for_selector('.sheet'); await g.go_back(); await g.wait_for_timeout(100); assert not await g.locator('.sheet').count() and g.url==U
    await g.click('.mrow >> text=Weet-Bix Stack'); await g.click('.sheet [aria-label=Back]'); await g.wait_for_timeout(150); assert not await g.locator('.sheet').count(); assert not await g.evaluate('!!(history.state&&history.state.sheet)')
    # ideas
    await g.click('.logf'); await g.click('#mask'); await g.wait_for_timeout(200); assert await g.inner_text('#clog')=='Ask'; await g.click('#clog'); await g.wait_for_selector('.sheet >> text=Egg Scramble'); await g.click('text=I ate this'); await g.wait_for_selector('#ctag >> text=Egg Scramble'); assert await g.is_enabled('#clog'); await g.screenshot(path='test/w4.png'); await g.click('#clog'); await g.wait_for_selector('.mrow >> text=Egg Scramble')
    # offline reload: opens on Train, diary kept, photos still show
    srv.shutdown(); srv.server_close(); await g.reload(); await g.wait_for_selector('main.home[data-page=train]'); await g.click('.pill3 >> text=Eat'); await g.wait_for_selector('text=Egg Scramble'); await g.wait_for_timeout(500); a=await pics(); assert a and all(a),a; await g.screenshot(path='test/w3.png'); print('offline ok')
    # second tab sees changes
    await g.evaluate("saveSettings({creatine:5,creatineChosen:true})"); await g.wait_for_timeout(100)  # creatine is off until turned on
    k=await c.new_page(); hook(k); await k.goto(U+'?open=diary'); await k.wait_for_selector('.creatine'); await k.click('.creatine'); await k.wait_for_timeout(100); await g.click('.pill3 >> text=Eat'); assert await g.is_visible('text=5 g taken'); await k.close()
    # a tap on a page that's still sliding in counts
    for w in (120,250,350,450): await g.click('.pill3 >> text=Eat'); await g.wait_for_timeout(w); await g.click('.pill3 >> text=Train'); await g.click('text="Check in"'); await g.wait_for_selector('#kg',timeout=3000); await g.go_back(); await g.wait_for_timeout(300)
    await g.click('.pill3 >> text=Train'); await g.click('text="Check in"'); await g.fill('#kg','81.2'); await g.click('text=Save check-in'); await g.wait_for_timeout(100); assert await g.is_visible('text=81.2 kg')
    # export, wipe, restore
    await g.click('[aria-label="You and settings"]'); await g.click('.sheet >> text="Your data"')
    async with g.expect_download() as d: await g.click('text=Back up everything')
    f=await (await d.value).path(); import zipfile; z=zipfile.ZipFile(f); assert z.testzip() is None; x=json.loads(z.read('data.json')); shots=[n for n in z.namelist() if n!='data.json']; assert len(x['days'])==1 and x['body']['days'] and 'sk-ant' not in json.dumps(x) and len(shots)==2 and all(z.read(n)[:2]==b'\xff\xd8' for n in shots); shutil.copy(f,'/tmp/e.zip')
    # the same squeezed, as another program would save it, with one photo's name made unsafe and one that isn't a picture
    with zipfile.ZipFile('/tmp/e2.zip','w',zipfile.ZIP_DEFLATED) as o:
      for n in z.namelist(): o.writestr(n,z.read(n))
      o.writestr('photos/../../x.jpg',b'\xff\xd8'); o.writestr('photos/00000000-0000-4000-8000-000000000000.jpg',b'<script>'); o.writestr('photos/00000000-0000-4000-8000-000000000001.jpg',z.read(shots[0]))
    open('/tmp/e3.zip','wb').write(open(f,'rb').read()[:-3000])
    c2=await b.new_context(service_workers='allow',timezone_id='Australia/Brisbane',viewport=dict(width=384,height=780)); 
    s2=http.server.ThreadingHTTPServer(('127.0.0.1',8766),functools.partial(H,directory=W)); threading.Thread(target=s2.serve_forever,daemon=True).start()
    q=await c2.new_page(); hook(q); await q.goto('http://127.0.0.1:8766/servings/'); await q.click('text=I understand'); await q.click('text=Skip'); await q.wait_for_selector('.dock'); await q.set_input_files('#fjson','/tmp/e3.zip'); await q.wait_for_selector("text=Couldn't read that file"); assert await q.evaluate('!have.size&&!allDays().length')
    await q.set_input_files('#fjson','/tmp/e2.zip'); await q.wait_for_selector('text=/Restored 2 entries and 1 check-in.*2 photos/'); assert await q.evaluate("tx('photos','readonly',s=>s.getAllKeys())")==sorted(n[7:-4] for n in shots),'only the photos something shows'
    await q.click('.pill3 >> text=Eat'); await q.wait_for_selector('.mrow >> text=Weet-Bix Stack'); await q.wait_for_timeout(600); a=await q.eval_on_selector_all('#app img','x=>x.map(i=>i.complete&&i.naturalWidth>0)'); assert a and all(a),a
    await q.set_input_files('#fjson','/tmp/e.zip'); await q.wait_for_selector('text=already here')
    # camera refused
    c3=await b.new_context(viewport=dict(width=384,height=780)); r=await c3.new_page(); await r.goto('http://127.0.0.1:8766/servings/'); await r.click('text=I understand'); await r.click('text=Skip'); await r.evaluate("()=>{navigator.mediaDevices.getUserMedia=()=>Promise.reject(Object.assign(new Error('x'),{name:'NotAllowedError'}))}"); await r.click('.logf'); await r.wait_for_selector('text=Camera access is off')
    # with no key a photo and a note are still kept, and searching is on the same screen
    assert await r.inner_text('#clog')=='Find food' and await r.is_visible('#cfind'); await r.set_input_files('#fphotos',R+'/test/a.jpg'); await r.wait_for_selector('#clog >> text=Save it'); await r.fill('#cnote','Coles pasta'); await r.click('#clog'); await r.wait_for_selector('text=Saved, not read yet'); assert await r.input_value('.sheet [aria-label=Note]')=='Coles pasta' and await r.locator('.photos img').count()==1
    async with g.expect_download() as d: await g.click('text=Export to Excel')
    import openpyxl; wb=openpyxl.load_workbook(open(await (await d.value).path(),'rb')); assert 'Foods' in wb.sheetnames and wb['Foods'].max_row>=3
    # a 1.x key, saved before services existed, still works, and a key is never sent to another address
    await g.evaluate("async()=>{const v=await tx('vault','readonly',s=>s.get('key:anthropic'));await tx('vault','readwrite',s=>{s.delete('key:anthropic');s.put({iv:v.iv,data:v.data},'key')})}"); assert await g.evaluate("apiKey('anthropic','https://api.anthropic.com')")=='sk-ant-secret123'
    assert 'different address' in await g.evaluate("apiKey('anthropic','https://evil.example').catch(e=>e.message)")
    # a workout survives a reload and opens straight back up, once the browser has finished saving it
    await g.evaluate("go({sheets:[]})"); await g.wait_for_timeout(200); await g.click('.pill3 >> text=Train'); await g.click('.go >> text=Start exercise'); await g.click('text="Start an empty workout"'); await g.click('text="Add exercise"'); await g.click('text=Type an exercise'); await g.fill('[aria-label=Exercise]','incline db press'); await g.click('.sheet >> nth=-1 >> .ex >> nth=0'); await g.click('.sheet >> nth=-1 >> .btn.main'); await g.click('text=Add 1 exercise'); await g.wait_for_function("async()=>JSON.parse(await tx('data','readonly',s=>s.get('active'))||'{\"blocks\":[]}').blocks.length===1"); await g.reload(); await g.wait_for_selector('.live .block'); await g.click('[aria-label=Minimise]'); await g.click('.logf'); await g.wait_for_selector('#cresume >> text=Resume'); await g.screenshot(path='test/resume.png'); await g.click('#cresume'); await g.wait_for_selector('.live .block'); await g.click('[aria-label="Workout menu"]'); await g.wait_for_timeout(650); await g.click('text=Discard workout'); await g.wait_for_timeout(650); await g.click('text=Tap again to confirm'); await g.click('.logf'); assert not await g.is_visible('#cresume'),'nothing to resume'; await g.click('#cclose'); await g.click('.pill3 >> text=Train')
    # a machine photo says what it is and calling it off goes back to where it was asked for, by the button or the phone's back
    photo="text=Photograph a machine's sticker"
    await g.click('.pill3 >> text=Train'); await g.click('text=My exercises'); await g.click(photo); await g.wait_for_selector('#ctag >> text=Photo of a machine'); assert not await g.is_visible('#mfood')
    await g.click('[aria-label="Cancel this"]'); await g.wait_for_selector('.sheet >> text=My exercises'); assert await g.get_attribute('.pill3 button >> nth=0','aria-current')=='page'
    await g.click(photo); await g.wait_for_selector('#ctag >> text=Photo of a machine'); await g.go_back(); await g.wait_for_selector('.sheet >> text=My exercises'); assert await g.locator('.sheet').count()==1 and g.url==U
    # adding one from its card on Train closes a sheet and shows a notice at once, which used to step back twice and leave a blank page
    await g.click(photo); await until(g,"document.querySelector('#video').videoWidth>0"); await g.click('#shutter'); await until(g,"document.querySelectorAll('#thumbs img').length==1 && !document.querySelector('#shutter').disabled"); await g.click('#clog')
    await g.wait_for_selector('.sheet >> text=Check this is right'); await g.wait_for_timeout(200); await g.go_back(); await g.click('text=Check Chest Press (Machine)'); await g.click('.sheet .btn.main >> text=Add'); await g.wait_for_timeout(700)
    assert g.url==U and await g.is_visible('text=Added Chest Press (Machine)') and await g.is_visible('text=My exercises'),g.url
    # the same quick close and open from anywhere stays in the app, with one step back for the sheet
    await g.evaluate("openSheet('settings');closeSheet();openSheet('settings');closeSheet();notice('x');openSheet('settings')"); await g.wait_for_timeout(500); assert g.url==U and await g.locator('.sheet').count()==1
    await g.go_back(); await g.wait_for_timeout(200); assert g.url==U and not await g.locator('.sheet').count()
    await g.evaluate("openSheet('exercise',{name:'Chest Press (Machine)'})"); await g.wait_for_selector('.sheet >> text=Seat so the handles are at mid chest.'); await g.go_back(); await g.wait_for_timeout(200)
    for w,hh in((320,568),(384,780),(1024,1366)):
      await g.set_viewport_size(dict(width=w,height=hh))
      for t in('me','train','camera'):
        if w<1000 and await g.is_visible('#cclose'): await g.click('#cclose')
        await g.click(f'[data-tab={t}]' if w>=1000 else {'me':'.pill3 >> text=Eat','train':'.pill3 >> text=Train','camera':'.logf'}[t]); await g.wait_for_timeout(60); assert await g.evaluate('document.documentElement.scrollWidth')<=w,(w,t)
    # installable
    cdp=await c2.new_cdp_session(q); m=await cdp.send('Page.getAppManifest'); print('manifest errors',m['errors']); print('install',(await cdp.send('Page.getInstallabilityErrors')))
    print('errors',E); print('crash',await g.evaluate('Native.crash()'))
asyncio.run(main())
