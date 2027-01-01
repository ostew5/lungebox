import asyncio,json,re
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
ERR=[]
async def main():
  async with async_playwright() as p:
    BR=await p.chromium.launch(); E=ERR
    async def page(files,tab,w=384,key='true'):
      c=await BR.new_context(viewport=dict(width=w,height=760),device_scale_factor=2,timezone_id='Australia/Brisbane',locale='en-AU'); g=await c.new_page()
      g.on('pageerror',lambda e:E.append(str(e))); g.on('console',lambda m:E.append(m.text) if m.type=='error' else None)
      async def h(r):
        u=r.request.url.split('servings.invalid/')[1]
        if u[:6] in('photo/','thumb/'): return await r.fulfill(path=f"{R}/test/{u[6:]}.jpg")
        await r.fulfill(path=f'{R}/dist/android/assets/{u}')
      await g.route('https://servings.invalid/**',h); await g.clock.install(time='2026-12-28T15:30:00+10:00')
      await g.add_init_script(MOCK%(json.dumps(files),key,tab)); await g.goto('https://servings.invalid/index.html'); await g.wait_for_timeout(200); return g
    F=sample()
    async def shot(g,n,h=None,full=True):
      if h: await g.set_viewport_size(dict(width=384,height=h))
      await g.wait_for_timeout(80); await g.screenshot(path=f'test/{n}.png',full_page=full)
      if h: await g.set_viewport_size(dict(width=384,height=760))
    J=lambda g,k: g.evaluate(f"JSON.parse(F['{k}'])")
    top=lambda g:g.locator('.sheet').last
    async def begin(g,what='Start an empty workout'): # everything that can be started is behind one button
      await g.click('.go >> text=Start exercise'); await g.click(f'.sheet >> nth=-1 >> text="{what}"')
    async def setting(g,name): # You, then a group
      await g.evaluate("go({sheets:[]});openSheet('settings')"); await g.wait_for_timeout(50); await g.click(f'.sheet >> nth=-1 >> text="{name}"'); await g.wait_for_timeout(50)
    async def asked(g,u): # waits for the newest call to be to this address
      for _ in range(100):
        c=await g.evaluate('calls.at(-1)')
        if c and len(c)>1 and isinstance(c[1],dict) and c[1].get('url','').startswith(u): return c
        await g.wait_for_timeout(50)
      raise AssertionError(('never asked',u,c))
    async def answer(g,o,n=-1):
      c=await g.evaluate(f'calls.filter(c=>c[1]&&c[1].url).at({n})'); await g.evaluate('([i,r])=>onApi(i,200,r)',[c[0],json.dumps(o if 'content' in o else dict(stop_reason='end_turn',content=[dict(type='text',text=json.dumps(o))]))]); await g.wait_for_timeout(100); return c

    # ---- today: upgrade, check-in, carry-over
    g=await page(F,'me'); await shot(g,'s01'); assert await g.locator('.p1 .radar').count() and await g.is_visible('.pill3 [aria-current=page] >> text=Eat') and await g.is_visible('.logf'); assert await g.is_visible('text=/less today/')
    await g.click('.rng'); assert await top(g).locator('text=/after a big day yesterday/').is_visible(); await shot(g,'s02',1500); assert await g.evaluate('onBack()')
    await g.click('.pill3 >> text=Train'); await g.click('text="Check in"'); await g.fill('#kg','812'); assert await g.is_disabled('text=Save check-in'); await g.fill('#kg','81,4'); assert not await top(g).locator('text=/slept|sleep/i').count(),'sleep has a page of its own'; await g.click('.feel >> text=Good'); await g.click('text=A little')
    await shot(g,'s03',900,False); await g.click('.part >> text=Body fat'); await g.click('text=Tape measure'); await g.fill('#pn','38.5'); await g.fill('#pw','85'); await g.wait_for_timeout(50); assert await g.is_visible('text=/About 1\\d/'); await shot(g,'s04',1900)
    await g.click('text=Save check-in'); await g.wait_for_timeout(50); b=(await J(g,'body'))['days']['2026-12-28']; assert b['kg']==81.4 and 'sleep' not in b and b['energy']==4 and b['soreness']==2 and b['fat']['method']=='tape' and b['tape']=={'neck':38.5,'waist':85},b
    assert await g.is_visible('text="Edit check-in"')

    # ---- sleep: offered, set up through both of Android's pages, a night read from the phone's log, corrected, removed and brought back
    async def pic(n): await g.wait_for_timeout(120); await g.screenshot(path=f'test/{n}.png')
    said=lambda: g.inner_text('.p2'); bed='.p2 .go'; night='text=/^(Fix the times|Add when you slept)$/'
    await g.evaluate("window.ss='ask';window.hs='ask';window.strict=true;window.scrollTo(0,0);go({tab:'sleep'})"); await g.wait_for_timeout(400); assert 'Set up sleep' in await said(); await pic('sl1')
    await g.click(bed); await pic('sl2'); assert await top(g).locator('text=I wear a watch or ring to bed').count(); await g.click('text=Use my phone'); assert await g.is_visible('text=/setting is restricted/'); await pic('sl3')
    await g.click('text=Open Android settings'); assert await g.evaluate("calls.some(c=>c[0]==='sleepAsk')"); await g.evaluate('onResumeApp()'); await g.wait_for_timeout(50); assert await g.is_visible('text=/Did Android say/'); await pic('sl4')
    await g.click('button >> text=Open app info'); assert await g.evaluate("calls.some(c=>c[0]==='sleepDetails')"); await g.evaluate('onResumeApp()'); await g.wait_for_timeout(50); assert await g.is_visible('text=Now turn on usage access'); await pic('sl5')
    await g.click('text=Not now'); await g.wait_for_timeout(50); assert 'Finish sleep setup' in await said(); await g.click('.p2 .slotrow button'); await g.click('text=Open Android settings'); await g.evaluate("window.ss='on';onResumeApp()"); assert await g.evaluate("calls.some(c=>c[0]==='sleepRead')"); await g.wait_for_timeout(50); assert await g.is_visible('text=Looking for past nights')
    log="""()=>{const t=(d,h,m)=>+new Date(2026,11,d,h,m),ev=[];for(let d=22;d<=27;d++)ev.push([t(d,21,0),'on'],[t(d,21,0)+1,'unlock'],[t(d,22,d-18+(d%3)*20),'off'],[t(d,22,d-18+(d%3)*20)+1,'lock'],[t(d+1,6,d),'on'],[t(d+1,6,d)+1,'unlock'],[t(d+1,7,0),'off'],[t(d+1,7,0)+1,'lock']);onSleep(JSON.stringify(ev))}"""
    await g.evaluate(log); await g.wait_for_timeout(100); n=(await J(g,'sleep'))['nights']; assert len(n)==6 and n['2026-12-28']['by']=='phone' and n['2026-12-28']['h']==8.3,n
    assert await g.is_visible('text=Does this look right?') and await g.is_visible('text=About 8 h 20 min'); await pic('sl6'); await g.click('text=Looks right'); await g.wait_for_timeout(50); assert not await g.locator('.sheet').count() and '8 h 20' in await said() and 'About 10:10 pm to 6:25 am' in await said(),await said(); await pic('sl7')
    await g.click(night); assert await g.is_disabled('text="Save"') and not await g.locator('#nk').count(); await g.click('[aria-label="Fell asleep 15 minutes later"]'); await g.wait_for_timeout(50); assert await g.is_visible('text="8 h"'); await pic('sl8'); await g.fill('#nu','20:00'); await g.wait_for_timeout(50); assert await g.is_disabled('text="Save"') and await g.locator('.hint.warn[role=alert]').count(); await g.fill('#nu','06:25'); await g.click('text="Save"'); await g.wait_for_timeout(50); assert '8 h\n' in await said() and '10:25 pm to 6:25 am' in await said() and 'About' not in await said(),await said()
    await g.evaluate(log); await g.click(night); await pic('sl9'); await g.click('text=/Go back to the phone/'); await g.wait_for_timeout(50); assert '8 h 20' in await said()
    await g.click(night); await g.click('text=/remove it/'); await g.wait_for_timeout(50); assert 'Last night removed' in await said(); await g.evaluate(log); assert 'Last night removed' in await said(); await g.click('.p2 .slotrow button'); await g.click('text=/Go back to the phone/')
    await g.evaluate("openSheet('sleep')"); await g.wait_for_timeout(50); assert await top(g).locator('text=How sleep is tracked').count(); await pic('sl10'); await top(g).locator('text=Add a night').click(); await g.wait_for_timeout(50); assert await g.locator('#nk').count()
    await g.evaluate("window.hs='none';sleepLog={nights:{},auto:{},skip:{},at:0};window.ss='none';saveSettings({sleepFrom:''});go({sheets:[]})"); await g.wait_for_timeout(50); assert "Add last night's sleep" in await said()
    # ---- recording a night: setup, the microphone refused and then allowed, the dark screen, cancelling, holding to stop, and the morning
    await g.evaluate("saveSettings({sleepFrom:'',sleepMic:false,sleepCardOff:false});sleepLog={nights:{},auto:{},skip:{},at:0};window.rs='ask';redraw()"); await g.wait_for_timeout(50); assert 'Start sleep' in await said() and 'REM' in await said() and 'Sound is never saved' in await said()
    await g.click(bed); await pic('sr1'); assert await g.is_visible('text=Sound is never saved'); await g.click('text="Continue"'); assert await g.evaluate("calls.some(c=>c[0]==='micAsk')")
    await g.evaluate('onMic()'); await g.wait_for_timeout(50); assert await g.is_visible('text=The microphone is off') and await g.is_visible('text=Just track my times'); await pic('sr2')
    await g.click('text="Allow the microphone"'); await g.evaluate("window.rs='on';window.lv=20;onMic()"); await g.wait_for_timeout(300); await g.evaluate('window.lv=40'); await g.wait_for_timeout(300); assert await g.is_visible('text=We can hear you'); await pic('sr3')
    await g.evaluate('window.free=false'); await g.click('.sheet >> text="Continue"'); await g.wait_for_timeout(50); assert await g.is_visible('text=Let it run all night'); await pic('sf1'); await g.click('.sheet >> text="Allow"'); assert await g.evaluate("calls.some(c=>c[0]==='askFree')"); await g.evaluate('window.free=true;onResumeApp()'); await g.wait_for_timeout(50); assert await g.is_visible('text="Allowed."'); await g.click('.sheet >> text="Continue"'); await g.wait_for_timeout(50); assert await g.is_visible('text=Wake me by') and await g.is_visible('text=/It rings from 6:00 am, when you seem closest to waking, and never later than 6:30 am/'); await g.click('[aria-label="Wake me by 15 minutes later"]'); await g.wait_for_timeout(50); assert await g.is_visible('text=/never later than 6:45 am/'); await pic('al1'); await g.evaluate('window.vol=0;redraw()'); await g.wait_for_timeout(50); assert await g.is_visible('text=/alarm volume is off/'); await g.evaluate('window.vol=.7'); await g.click('text="Exact time"'); await g.wait_for_timeout(50); assert await g.is_visible('text=Wake me at'); await pic('al2'); await g.click('.seg >> text="No alarm"'); await g.wait_for_timeout(50); assert await g.is_visible('text=Nothing will wake you.'); await pic('al3'); await g.click('text="Easy wake-up"')
    await g.evaluate('window.alNo=1'); await g.click('.sheet >> .foot >> text="Start sleep"'); await g.wait_for_timeout(50); assert await g.is_visible("text=/Android wouldn't set the alarm/") and not await g.evaluate('window.rec&&rec.running'),'no night without the alarm that was asked for'; await g.evaluate('window.alNo=0')
    await g.click('.sheet >> .foot >> text="Start sleep"'); await g.wait_for_timeout(100); a=await g.evaluate('al'); assert a['window']==30 and a['snooze']==9 and a['at']==1798490700000,a; c=await g.evaluate("calls.map(c=>c[0])"); assert max(i for i,x in enumerate(c) if x=='alarm')<c.index('recStart'),'the alarm comes first'; assert await g.is_visible('text="Alarm by 6:45 am"') and await g.evaluate('rec.running') and await g.is_visible('text=Recording. Leave this screen on'); assert (await g.evaluate("calls.filter(c=>c[0]==='listen').at(-1)"))[1] is False; await pic('sr4')
    assert await g.evaluate('lit===true'),'the screen stays on'; await g.click('text="Cancel"'); await g.wait_for_timeout(50); assert await g.evaluate('lit===false&&rec===null&&al===null') and not await g.locator('.sheet').count()
    await g.clock.set_system_time('2026-12-28T22:40:00+10:00'); await g.evaluate('redraw()'); await g.wait_for_timeout(50); assert 'Easy wake-up by 6:45 am' in await said(),await said(); await pic('sr5'); await g.evaluate('window.bat=24'); await g.click(bed); await g.wait_for_timeout(100); assert not await g.locator('text=Wake me by').count() and (await g.evaluate('al'))['window']==30,'one tap once the alarm has been chosen'; assert await g.is_visible('text=Battery is at 24%. Plug in, or the screen may turn off before morning')
    await g.evaluate('onBack()'); await g.wait_for_timeout(50); assert await g.locator('.sleeping').count() and await g.is_visible('text=Go back again to leave the night screen') and await g.evaluate('lit===true'),'one stray swipe stays on the night screen'; await pic('sn3')
    await g.evaluate('onBack()'); await g.wait_for_timeout(50); assert 'Recording since 10:40 pm' in await said() and not await g.locator('.sleeping').count(); await g.evaluate('touched=Date.now()-61000'); await g.wait_for_timeout(10500); assert await g.locator('.sleeping').count() and await g.evaluate('lit===true'),'back to the night screen after a minute without a touch'; await g.evaluate('onBack();onBack()'); await g.wait_for_timeout(50); await g.clock.set_system_time('2026-12-29T03:10:00+10:00'); await g.evaluate('onResumeApp()'); await g.wait_for_timeout(50); assert await g.is_visible('text=Recording since 10:40 pm') and not await g.locator('.sleeping >> text="Cancel"').count(); await pic('sr6'); await g.evaluate('window.rec.battery=12;redraw()'); await g.wait_for_timeout(100); assert await g.evaluate('lit===false') and await g.is_visible('text=/Recording carries on/'); await g.evaluate('window.rec.battery=60;redraw()'); await g.wait_for_timeout(100); assert await g.evaluate('lit===true')
    await g.evaluate("()=>{window.mk=swing=>{let s=7,r=()=>(s=s*16807%2147483647)/2147483647,o='';for(let i=0;i<3000;i++)o+=String.fromCharCode(Math.round((30+swing*Math.max(0,Math.sin(i/38*6.283))+r()*2)*2)+2);return btoa(o)};window.st0=rec.start;window.heardB64=mk(0);rec.start=Date.now()-5*6e4;redraw()}"); await g.wait_for_timeout(100); assert await g.is_visible("text=/Can't hear you breathing yet/"); await pic('sn1'); await g.evaluate('window.heardB64=mk(4);rec.start-=6e4;redraw()'); await g.wait_for_timeout(100); assert await g.is_visible('text=It can hear you breathing'); await g.evaluate('rec.start=st0;redraw()')
    await g.evaluate("window.rec.running=false;window.was=calls.length;NativeRecorder.start=(f=>()=>{calls.push(['again']);window.rec.running=true;return true})(NativeRecorder.start)"); await g.wait_for_timeout(5600); assert await g.evaluate("calls.slice(was).some(c=>c[0]==='again')&&rec.running"),'a recording that was stopped starts again'
    await g.evaluate("""()=>{let s=7,r=()=>(s=s*16807%2147483647)/2147483647,ph=0,o='';for(let i=0;i<8*36000;i++){ph+=.1/(3.8+(r()-.5)*(Math.floor(i/54000)%2?1.6:.3));o+=String.fromCharCode(i>90000&&i<96000?0:Math.round((30+4*Math.max(0,Math.sin(ph*6.283))+r()*2)*2)+2)}window.heardB64=btoa(o)}""")
    await g.clock.set_system_time('2026-12-29T06:40:00+10:00'); await g.click('.wake'); await g.wait_for_timeout(100); assert await g.evaluate('rec.running'),'a tap is not enough'
    b=await g.locator('.wake').bounding_box(); await g.mouse.move(b['x']+99,b['y']+20); await g.mouse.down(); await g.wait_for_timeout(500); await pic('sr7'); await g.wait_for_timeout(700); await g.mouse.up(); await g.wait_for_selector('.bignight',timeout=20000); assert await g.evaluate('al===null'),'up, so it no longer rings'; n=(await J(g,'sleep'))['nights']['2026-12-29']; assert n['by']=='sound' and n['sound']['line'],n
    await g.evaluate("""()=>{const n=sleepLog.nights['2026-12-29'];n.h=7.2;n.sound.line='a12l28d45l20r12l50d25l35x20l25r30a3l40r35l45d10l20r25';n.from=n.sound.at+12*6e4;saveSleep({});redraw()}"""); await g.wait_for_timeout(100); assert await g.is_visible('text=/often wrong for part of the night/') and await g.is_visible('text=/Not clear for about/'); await pic('sr8'); assert await g.evaluate('lit===false'); await g.evaluate("window.nlog=[[rec.start+60000,'exit3','lmk'],[rec.start,'start'],[rec.start+120000,'again'],[rec.start+125000,'dark button 43',''],[rec.start+130000,'exit13','[ISOLATED NOT NEEDED] isolated not needed'],[rec.end+60000,'exit16','update']];redraw()"); await g.wait_for_timeout(50); assert await g.is_visible('text=App closed: the phone was low on memory') and await g.is_visible('text=Recording started again') and await g.is_visible('text=Screen went off. You or your phone turned it off') and await g.is_visible('text=Battery 43%') and await g.locator('text=/App closed/').count()==1; await g.locator('text="What happened"').scroll_into_view_if_needed(); await pic('sf2'); assert '\n0\n' not in await top(g).inner_text()
    b=await top(g).locator('.stages').bounding_box(); await g.mouse.click(b['x']+b['width']*.4,b['y']+60); await g.wait_for_timeout(50); assert await g.locator('.pt b').inner_text() in('Awake','REM','Light','Deep','Not clear'); await pic('sr9'); await g.click('text="Fix the times"'); await g.wait_for_timeout(50); assert await g.locator('#nb').count(); await g.evaluate('onBack()'); await g.evaluate('onBack()'); await g.wait_for_timeout(50); assert '7 h 10' in await said() or '7 h 12' in await said(),await said(); assert await g.locator('.p2 .stages').count(); await pic('sr10')
    await g.evaluate("window.keep0=JSON.stringify(sleepLog);Object.assign(sleepLog.nights['2026-12-29'].sound,{line:'x90l8r5x70d1l20x19l10r11x9r19l13x26l5x23',fan:[[0,170]]});saveSleep({});redraw()"); await g.wait_for_timeout(300); await pic('sn4'); await g.evaluate("openNight('2026-12-29')"); await g.wait_for_timeout(200); assert await top(g).locator('text=/Not clear for about 4 h/').count() and await top(g).locator('text=/From 10:40 pm to 1:30 am there was a steady beat/').count(); await pic('sn5'); await g.evaluate('onBack()')
    await g.evaluate("Object.assign(sleepLog.nights['2026-12-29'].sound,{line:'',say:'noise',at:rec.start});saveSleep({});saveSettings({recRead:rec.start,recRule:0});syncRecorder()"); 
    for _ in range(40):
        if await g.evaluate("!!sleepLog.nights['2026-12-29'].sound.line"): break
        await g.wait_for_timeout(500)
    assert await g.evaluate("!!sleepLog.nights['2026-12-29'].sound.line"),'read again'; assert await g.evaluate('settings.recRule===REC.rule'),'a newer version reads the last night again'
    await g.evaluate("saveSleep(JSON.parse(keep0));redraw()"); await g.wait_for_timeout(100)
    await g.evaluate("window.keep=JSON.stringify(sleepLog);Object.assign(sleepLog.nights['2026-12-29'].sound,{line:'',say:'noise'});saveSleep({});redraw()"); await g.wait_for_timeout(300); await pic('sn2'); await g.click('text=/No stages for last night/'); await g.wait_for_timeout(100); assert await top(g).locator('text=/too quiet to pick out/').count(); await g.evaluate('onBack()'); await g.evaluate("saveSleep(JSON.parse(keep));redraw()"); await g.wait_for_timeout(100)
    await g.evaluate("sleepLog.nights['2026-12-29'].sound={...sleepLog.nights['2026-12-29'].sound,line:'',say:'noise'};saveSleep({});openNight()"); await g.wait_for_timeout(50); assert await g.is_visible('text=Times only'); await pic('sr11'); await g.evaluate('onBack()')
    await g.evaluate("openSheet('sleep')"); await g.wait_for_timeout(50); assert await g.is_visible('.sheet >> text="Start sleep"') and await g.is_visible('text=Screen times') is False; await pic('sr12'); await setting(g,'Sleep and check-in'); await g.click('text="Try the alarm"'); assert (await g.evaluate('al'))['window']==0; await g.wait_for_timeout(50); await top(g).locator('text="Turn off"').click(); assert await g.evaluate('al===null'); await top(g).locator('text="Try the alarm"').scroll_into_view_if_needed(); await pic('al4'); await g.evaluate("go({sheets:[]});window.rs='none';window.rec=null;sleepLog={nights:{},auto:{},skip:{},at:0};saveSettings({sleepFrom:'',sleepMic:false,sleepCardOff:true});go({tab:'eat'})"); await g.clock.set_system_time('2026-12-28T15:30:00+10:00'); await g.evaluate('redraw()'); await g.wait_for_timeout(50)
    # ---- meal story
    await g.evaluate("queue=[{photos:['b','a'],note:'three servings and my creatine',at:Date.now()-6*36e5}];onQueue()"); await g.wait_for_timeout(50)
    rep=json.loads(reply([it('Weet-Bix',3,'1 serving (30 g)',107,3.7,20,.4),it('Full cream milk',1,'250 ml',160,8.3,12,8.8,src='web',how='A cup, going by the bowl')],'Weet-Bix with Cold Milk',2)); o=json.loads(rep['content'][0]['text']); o.update(description='Three serves of Weet-Bix with a cup of full cream milk',creatine_g=5,could_hide_fat=True,photos_show=['Nutrition panel, Weet-Bix','Bowl of cereal with milk']); o['items'][0]['source_photo']=1; o['items'][1]['source_url']='https://www.woolworths.com.au/milk'; o['items'][1]['sodium_mg']=None; rep['content'][0]['text']=json.dumps(o)
    rep['content']=[dict(type='server_tool_use',input=dict(query='full cream milk nutrition per 250 ml')),dict(type='web_search_tool_result',content=[dict(url='https://www.woolworths.com.au/milk',title='Full Cream Milk 2L | Woolworths'),dict(url='https://www.calorieking.com/x',title='Milk')])]+rep['content']
    await answer(g,rep); assert await g.is_visible('text=5 g taken'); await g.click('.fatask >> text=None'); await g.click('.mrow >> text=Weet-Bix with Cold Milk'); await g.wait_for_timeout(50)
    for t in ('Nutrition panel, Weet-Bix','Read from the label','See the label photo','Found on the web','Full Cream Milk 2L','A cup, going by the bowl','full cream milk nutrition per 250 ml','/Haiku, Today/'): assert await top(g).locator(f'text={t}').count(),t
    await shot(g,'s05',2300); await g.click('text=See the label photo'); await g.wait_for_timeout(50); assert await g.locator('.sheet').count()==2; await g.evaluate('onBack()'); await g.wait_for_timeout(50); assert await g.locator('.sheet').count()==1
    await g.click('text=See and fix all numbers >> nth=0'); await g.wait_for_timeout(50); await shot(g,'s06',1500); await g.fill('[id$="0-sugar_g"]','6'); await g.press('[id$="0-sugar_g"]','Enter'); await g.wait_for_timeout(50); assert (await J(g,'2026-12-28'))['meals'][0]['items'][0]['per_basis']['sugar_g']==6; await g.evaluate('onBack()')

    # ---- suggestion to the add screen
    await g.evaluate("queue=[{photos:['a'],note:'',ask:true,at:Date.now()}];onQueue()"); await g.wait_for_timeout(50)
    await answer(g,dict(summary='You mostly need protein.',foods_seen=['eggs'],problem='',ideas=[dict(title=t,portions=['200 g Greek yoghurt','1 banana'],how='Mix.',why='Quick.',to_buy=[],energy_kcal=480,protein_g=30,carbs_g=45,fat_g=18,fibre_g=5) for t in('Banana Yoghurt Bowl','Egg Rice')]))
    await g.click('text=I ate this >> nth=0'); c=await g.evaluate('calls.at(-1)'); assert c[0]=='compose' and c[1]=='Banana Yoghurt Bowl'; await g.evaluate("t=>{queue=[{photos:[],note:'',at:Date.now(),tag:t}];onQueue()}",c[3]); await g.wait_for_timeout(50); assert len((await J(g,'2026-12-28'))['meals'])==2; await g.evaluate('onBack()')

    # ---- a workout
    await g.evaluate("go({tab:'train'})"); await g.wait_for_timeout(50); await shot(g,'s07'); await begin(g); await g.click('text="Add exercise"'); await g.wait_for_timeout(50); await g.click('.ex >> text=Bench Press (Barbell)'); await shot(g,'s08',None,False); await g.click('.ex >> text=Bicep Curl (Dumbbell)'); await g.click('text=Add 2 exercises'); await g.wait_for_timeout(50)
    assert await g.locator('.block').count()==2; assert await g.input_value('.set input >> nth=0')==''; assert await g.get_attribute('.set input >> nth=2','placeholder')in('80','82.5','85')
    await g.click('[aria-label="Log warm-up"] >> nth=0'); await g.fill('[aria-label="Weight, set 1"] >> nth=0','85'); await g.fill('[aria-label="Reps, set 1"] >> nth=0','8'); await g.wait_for_timeout(550); await g.click('[aria-label="Log set 1"] >> nth=0'); await g.wait_for_timeout(80); a=await J(g,'active'); assert a['blocks'][0]['sets'][0]['kg']==40 and a['blocks'][0]['sets'][1]['kg']==85 and a['blocks'][0]['sets'][1]['reps']==8,a['blocks'][0]
    assert await g.is_visible('.restbar'); assert await g.locator('.live .figure').count()==1 and await g.locator('.small').count()==1
    await g.click('[aria-label="Workout menu"]'); await g.click('text=Workout settings'); await g.click('#rpe'); await g.wait_for_timeout(50); await g.evaluate('onBack()'); await g.wait_for_timeout(50); assert await g.locator('.set .rp').count()==4; await g.click('.rate >> text="8.5"'); assert await g.is_visible('text=/Definitely 1 more. Maybe 2./'); await g.wait_for_timeout(50); await shot(g,'s09',1000,False)
    await g.click('.ty >> nth=2'); await g.wait_for_timeout(50); await shot(g,'s10',None,False); await g.click('text=Drop set'); await g.wait_for_timeout(50); assert (await J(g,'active'))['blocks'][0]['sets'][2]['type']=='drop'
    await g.click('[aria-label^="Options for Bench"]'); await g.click('text=Superset with'); await g.wait_for_timeout(50); a=await J(g,'active'); assert [b['ss'] for b in a['blocks']]==['A','A']
    await g.click('[aria-label^="Options for Bench"]'); await g.click('text=Plate calculator'); await g.wait_for_timeout(50); await shot(g,'s11',None,False); await g.evaluate('onBack()')
    await g.click('[aria-label=Minimise]'); await g.wait_for_timeout(50); assert not await g.is_visible('.livebar') and await g.is_visible('.p0 .go'),'Train has its own button back'; await g.evaluate("onTab('eat')"); await g.wait_for_timeout(50); assert await g.is_visible('.livebar'); await shot(g,'s12',None,False)
    await g.evaluate("logs=[{at:Date.now(),said:'70 x 10'}];onLogged()"); a=await J(g,'active'); assert a['blocks'][1]['sets'][0]['kg']==70,a['blocks'][1]
    await g.evaluate('onWorkoutOpen()'); await g.wait_for_timeout(50); await g.click('.live >> text=Finish'); await g.wait_for_timeout(50); await shot(g,'s13',None,False); await g.click('.menu .btn.main'); await g.wait_for_selector('text=/New records on 1 exercise/'); await g.click('text=Add a photo (optional)'); c=await g.evaluate('calls.at(-1)'); assert c[0]=='compose' and c[5]=='Save'; await g.evaluate("t=>{onTab('eat');queue=[{photos:['a','b'],note:'Felt strong',at:Date.now(),tag:t}];onQueue()}",c[3]); await g.wait_for_timeout(80); assert await top(g).locator('.photos img').count()==2 and await g.is_visible('text=Felt strong'); await g.click('.photos img >> nth=1'); await g.wait_for_timeout(650); await g.click('text=Remove photo'); await g.wait_for_timeout(650); await g.click('text=Tap again to confirm'); await g.wait_for_timeout(50); assert (await J(g,'workouts'))['list'][-1]['photos']==['a']; assert await g.is_visible('text=/New records on 1 exercise/'); assert await g.is_visible('text=RPE 8.5'); await shot(g,'s14',1500)
    w=(await J(g,'workouts'))['list'][-1]; assert [len(b['sets']) for b in w['blocks']]==[2,1]; assert w['blocks'][0]['sets'][1]['sug']['kg']>0
    await g.click('text=Save as a routine'); await g.wait_for_timeout(50); await g.click('text=How did this session go?'); await answer(g,dict(verdict='Good session, bench is up.',points=['85 kg x 8 beats your last three.'],next_time=[dict(exercise='Bench Press (Barbell)',advice='Stay at 85 kg and aim for 9.')])); assert await g.is_visible('text=Stay at 85 kg'); await g.click('.exl >> nth=0'); await g.wait_for_timeout(50); await shot(g,'s15',1100)
    await g.evaluate("go({tab:'train',sheets:[]})"); await g.wait_for_timeout(50); assert await g.is_visible('.routine'); await g.click('.routine .l'); await g.click('[aria-label^="Options for Bench"]'); await g.wait_for_timeout(50); await shot(g,'s16',900); await g.evaluate('onBack()')
    await g.click('text=Create a plan'); await g.wait_for_timeout(50); await g.click('text=Make it with AI'); await g.wait_for_timeout(50); await shot(g,'s17',1200); await g.click('text=Make my plan'); await answer(g,dict(summary='Three full-body days.',gaps='Nothing here trains your calves, so add a calf raise.',days=[dict(name='Full body A',exercises=[dict(name='Squat (Barbell)',sets=3,reps_low=6,reps_high=10,rest_seconds=150,superset_with_next=False,note='Brace first')])])); assert await top(g).locator('text=Nothing here trains your calves').count(); await shot(g,'s18'); await g.click('text=Save 1 routine'); await g.wait_for_timeout(50); assert await top(g).locator('.routine').count()==2; await g.evaluate('onBack()'); await g.wait_for_timeout(50); assert await g.locator('.routine').count()==2
    await g.click('[aria-label="Start Full body A"]'); await g.wait_for_timeout(50); assert 5<=int(await g.get_attribute('.set input >> nth=1','placeholder'))<=10; await g.click('[aria-label="Workout menu"]'); await g.wait_for_timeout(650); await g.click('text=Discard workout'); await g.wait_for_timeout(650); await g.click('text=Tap again to confirm'); await g.wait_for_timeout(50); assert await g.evaluate('F.active')=='null' and await g.evaluate('wo')==''

    # ---- feed, progress, ask
    await g.evaluate("go({tab:'eat',sheets:[]})"); await g.click('text=Every meal and workout'); await g.wait_for_timeout(100); assert await g.locator('.post >> text=Evening workout').count()+await g.locator('.post >> text=Afternoon workout').count(); await shot(g,'s19',1500,False); await g.click('.pills >> text=Workouts'); await g.wait_for_timeout(50); assert await g.locator('.swipe').count()==1; await g.click('.pills >> text=Photos'); await g.wait_for_timeout(50); assert await g.locator('.grid img').count()
    await g.evaluate("openSheet('food')"); await shot(g,'s20'); await top(g).locator('text=30 days').click(); await top(g).locator('.lk >> text=Protein').click(); await g.wait_for_timeout(50); await top(g).locator('.trend button >> nth=20').click(); await shot(g,'s21'); await g.evaluate("go({sheets:[]});openSheet('training')"); await shot(g,'s22'); await g.evaluate("go({sheets:[]});openSheet('body')"); await shot(g,'s23'); await top(g).locator('.plot >> nth=0').click(); await g.wait_for_timeout(50); assert not await g.locator('text=Tap the chart').nth(2).count()
    await g.evaluate("go({sheets:[]});onAgain()"); await g.wait_for_timeout(50); await shot(g,'ag1',900,False); n0=len((await J(g,'2026-12-28'))['meals']); await g.click('.again button >> nth=0'); await g.wait_for_timeout(50); assert await g.is_visible('.slotrow >> text=/^Logged /') and len((await J(g,'2026-12-28'))['meals'])==n0+1; await g.click('.slotrow >> text=Undo'); await g.wait_for_timeout(50); assert len((await J(g,'2026-12-28'))['meals'])==n0; await g.click('[aria-label="Ask about your data"]'); await g.click('text=Which lifts have stalled?'); await answer(g,dict(answer='None. Bench is up 5%.',points=['82.5 to 85 kg'],caution='Only 13 sessions.')); assert await g.is_visible('text=Bench is up 5%'); await shot(g,'s24',None,False)

    # ---- settings, AI services, export
    await g.evaluate("go({sheets:[]});openSheet('settings')"); await g.wait_for_timeout(50); await shot(g,'s25',3300); await setting(g,'Your data'); await shot(g,'s25b'); await g.click('text=Export to Excel'); c=await g.evaluate('calls.at(-1)'); assert re.fullmatch(r'Lungebox data \d{4}-\d\d-\d\d\.xlsx',c[1]) and c[3].startswith('UEsD')
    await setting(g,'AI'); await g.wait_for_timeout(50); await shot(g,'s26'); await g.click('.choice >> text=OpenAI >> nth=0'); await g.fill('[aria-label="API key"]','nope'); await g.click('.sheet:last-of-type .btn.main'); assert await g.is_visible('text=OpenAI keys start with sk-'); await g.fill('[aria-label="API key"]','sk-abc'); await g.click('.sheet:last-of-type .btn.main'); await g.wait_for_timeout(50); assert ['setKey','openai','https://api.openai.com'] in await g.evaluate('calls')
    c=await g.evaluate('calls.at(-1)'); assert c[1]['url']=='https://api.openai.com/v1/models' and c[1]['method']=='GET'; await g.evaluate('([i,r])=>onApi(i,200,r)',[c[0],json.dumps(dict(data=[dict(id='gpt-6-astra'),dict(id='gpt-6-mini')]))]); await g.wait_for_timeout(50); await g.click('.sheet:last-of-type .lk >> text=Rapid model'); await g.wait_for_timeout(50); await g.click('text=gpt-6-mini'); await g.wait_for_timeout(50); await shot(g,'s27'); s=await J(g,'settings'); assert s['rapid']['id']=='openai' and s['rapid']['model']=='gpt-6-mini' and s['review']=={'same':True} and 'sk-abc' not in json.dumps(await g.evaluate('F'))
    await g.evaluate('onBack()'); await g.click('text=Review model'); await g.wait_for_timeout(50); await g.click('.pills >> text=Anthropic'); c=await asked(g,'https://api.anthropic.com/v1/models'); await g.evaluate('([i,r])=>onApi(i,200,r)',[c[0],json.dumps(dict(data=[dict(id='claude-haiku-5-5',display_name='Claude Haiku 5.5'),dict(id='claude-opus-5-6',display_name='Claude Opus 5.6')]))]); await g.wait_for_timeout(50); await shot(g,'s27b'); await g.click('text=Claude Opus 5.6'); await g.wait_for_timeout(50); s=await J(g,'settings'); assert s['rapid']['model']=='gpt-6-mini' and s['review']['id']=='anthropic' and s['review']['model']=='claude-opus-5-6'; await shot(g,'s27c',1000)
    await g.click('text=OpenAI-compatible'); await g.fill('#su','http://evil.com/v1'); await g.click('.sheet:last-of-type .btn.main'); assert await g.is_visible('text=/Use https unless/'); await g.fill('#su','192.168.1.20:11434/v1'); await g.click('.sheet:last-of-type .btn.main'); await g.wait_for_timeout(50); s=await J(g,'settings'); own=[k for k in s['endpoints'] if k.startswith('own-')][0]; assert s['endpoints'][own]['url']=='http://192.168.1.20:11434/v1' and s['endpoints'][own]['keyless']; await shot(g,'s28',900)

    # ---- blank start: snap a sticker mid-workout, type an exercise, answer how hard it was
    x=await page({'settings':F['settings'],'profile':F['profile'],'routines':json.dumps(dict(list=[dict(id='r',name='Old push',blocks=[])]))},'train'); assert not await x.locator('.routine').count(); await shot(x,'g1')
    await begin(x); await x.click('text="Add exercise"'); await x.wait_for_timeout(50); await shot(x,'g2'); await x.click("text=Photograph a machine's sticker"); c=await x.evaluate('calls.at(-1)'); assert c[0]=='compose' and c[5]=='Next',c
    await x.evaluate("t=>{onTab('eat');queue=[{photos:['a'],note:'',at:Date.now(),tag:t}];onQueue()}",c[3]); await x.wait_for_timeout(80); assert await x.is_visible('text=Reading the sticker')
    await answer(x,dict(clear=True,name='Leg Extension',brand='Matrix',model='G3',library='Leg Extension (Machine)',equipment='Machine',logged_as='weight and reps',main_muscles=['Quads'],helping_muscles=[],weight_step_kg=5)); assert await x.is_visible('text=/Recognised as Leg Extension/'); await x.click('text=/^More:/'); await x.fill('#gg','Goodlife'); await shot(x,'g3',900)
    await x.click('text=Change the muscles or type'); t=await x.evaluate("[...document.querySelectorAll('.sheet:last-of-type main>*')].map(e=>e.textContent)"); t=[next(i for i,v in enumerate(t) if v.startswith(w)) for w in('Name','Muscles it starts on','Equipment','What you log')]; assert t==sorted(t),('what opens goes where it belongs, not above the name',t); await x.click('.pill >> text=Core'); await x.click('.pill >> text=Core'); await x.wait_for_timeout(50); await shot(x,'g4',1500); await x.click('text=Add to workout'); await x.wait_for_timeout(80); assert await x.locator('.live .block').count()==1; g0=(await J(x,'gear'))['list'][0]; assert g0['photo']=='a' and g0['start']=={'Quads':.769,'Core':.231},g0
    await x.click('text="Add exercise"'); await x.click('text=Type an exercise'); await x.fill('[aria-label=Exercise]','incline db pres'); await x.wait_for_timeout(50); await shot(x,'g5'); await x.click('.sheet >> nth=-1 >> .ex >> nth=0'); await x.wait_for_timeout(50); await x.click('text=/^More:/'); assert not await x.locator('#gg').count(); await x.click('.sheet >> nth=-1 >> .btn.main'); await x.wait_for_timeout(50); await x.click('text=Add 1 exercise'); await x.wait_for_timeout(50); assert await x.locator('.live .block').count()==2
    await x.click('[aria-label="Log set 1"] >> nth=0'); await x.wait_for_timeout(50); assert await x.is_visible('text=How many more could you have done?'); await shot(x,'g6',1100,False); before=await x.inner_text('.adv >> nth=0 >> b'); await x.click('.left >> text="0"'); await x.wait_for_timeout(50); assert not await x.locator('.left').count(); assert await x.inner_text('.adv >> nth=0 >> b')!=before
    await x.click('.live .block header .l >> nth=0'); await x.wait_for_timeout(50); await shot(x,'g7',1300); await x.click('.sheet >> nth=-1 >> .tb'); await x.fill('#gn','Leg ext'); await x.click('.sheet >> nth=-1 >> .btn.main'); await x.wait_for_timeout(80); assert (await J(x,'active'))['blocks'][0]['ex']=='Leg ext'
    # typing something unknown, with no AI service, is set up by hand
    y=await page({'settings':F['settings']},'train',key='false'); await y.click('text=My exercises'); await y.click('text=Type an exercise'); await y.fill('[aria-label=Exercise]','zercher carry thing'); await y.click('text=Set it up yourself'); await y.wait_for_timeout(50); assert await y.is_visible('text=Pick at least one main muscle'); await y.click('.pill >> text=Core'); await y.click('.sheet >> nth=-1 >> .btn.main'); await y.wait_for_timeout(50); assert (await J(y,'gear'))['list'][0]['name']=='zercher carry thing'
    await y.context.close()
    # a typed sport is offered as a session, not as a machine
    v=await page({'settings':F['settings']},'train'); await v.click('text=My exercises'); await v.click('text=Type an exercise'); await v.fill('[aria-label=Exercise]','netball training'); await v.click('text=Work out what it uses')
    await answer(v,dict(clear=True,name='Netball training',brand='',model='',library='',equipment='Other',logged_as='time',sport=True,main_muscles=['Quads'],helping_muscles=[],weight_step_kg=None)); assert await v.is_visible("text=Netball training isn't a lift."); await shot(v,'g5b',760,False)
    await v.click('.sheet >> nth=-1 >> text="Log sport"'); await v.wait_for_timeout(60); assert await v.input_value('[aria-label="Which sport"]')=='Netball'; assert await v.locator('.pill.on >> text=Field session').count()
    await v.click('.pill >> text=60 min'); await v.click('.pill >> text="Moderate"'); await shot(v,'g5c',900,False); await v.click('.foot >> text=Save'); await v.wait_for_timeout(60)
    w=(await J(v,'workouts'))['list'][-1]; assert w['sport']=={'kind':'field','effort':'moderate','name':'Netball'} and w['title']=='Netball training',w; assert not (await J(v,'gear'))['pending']
    await v.context.close()
    # importing from another app: the unit is asked for, then you choose
    i=await page({'settings':F['settings']},'me'); await i.click('.pill3 >> text=Train'); await i.click('text=Import from another app'); await i.click('.sheet button:has-text("StrongLifts")'); assert await i.is_visible('text=/then Export Data/') and not await i.is_visible('text=/tap the gear/'); await i.evaluate("onImport('when;what;load;times\\n01/12/2026;Bench Press;60;8\\n03/12/2026;Lat Pulldown;50;10')"); await i.wait_for_timeout(50); assert await i.is_visible('text=Working out what each column means')
    await answer(i,dict(has_sets=True,app='GymX',date='when',time=None,end=None,workout=None,exercise='what',weight='load',weight_unit_column=None,weight_unit='unknown',reps='times',sets=None,rpe=None,reps_left=None,seconds=None,distance=None,distance_unit='unknown',set_type=None,day_first=True)); await i.click('text=Kilograms'); await i.wait_for_timeout(50); await shot(i,'g8',1100); await i.click('text=Learn from these'); await i.wait_for_timeout(150); assert len((await J(i,'gear'))['list'])==2; assert (await J(i,'workouts'))['list'][0]['learn']; await shot(i,'g9',1800)
    for z in(x,): await z.set_viewport_size(dict(width=320,height=640))
    async def fit2(x,n):
      r=await x.evaluate("()=>{const s=[...document.querySelectorAll('.sheet')].pop()||document.documentElement;return [s.scrollWidth,s.clientWidth]}"); assert r[0]<=r[1],(n,r)
    for q in("'muscles'","'live'","'exercises'","'newgear'","'import'","'exercise',{name:'Leg ext'}","'editgear',{id:gear.list[0].id}"): await x.evaluate(f"go({{sheets:[]}});openSheet({q})"); await x.wait_for_timeout(60); await fit2(x,q)

    # ---- the radar: smooth, readable with one huge value, amounts and a line for this time of day, and the muscle viewer
    r=await page(F,'me'); await r.wait_for_timeout(100)
    radar=lambda pct,prev,frac,names: r.evaluate("([pct,prev,frac,names])=>{let el=document.getElementById('rt');if(!el){el=document.createElement('div');el.id='rt';document.querySelector('main').prepend(el)}const row=(p,i)=>{const n=NUTRIENTS.find(x=>x.k===SPOKES[i]);return {n,pct:p,goal:100,avg:p*100}};render(html`<${Radar} rows=${pct.map(row)} prev=${prev.map(row)} names=${names} frac=${frac}/>`,el)}",[pct,prev,frac,names])
    await radar([.5,.61,0,3,.28],[],.39,['Eaten','']); q=await r.evaluate("()=>[...document.querySelectorAll('#rt .dot')].map(c=>Math.hypot(c.getAttribute('cx')-175,c.getAttribute('cy')-160)/94)"); assert [round(x,2) for x in q]==[.5,.61,0,1.12,.28],q
    assert abs(await r.evaluate("()=>document.querySelector('#rt .paced').getAttribute('r')/94")-.39)<.01 and await r.locator('#rt >> text=/On pace, 3:30/').count(); t=await r.locator('#rt svg').text_content(); assert 'Protein 50%50 of 100 g' in t and 'Calories 28%28 of 100' in t and 'Fat 300%' in t,t
    q=await r.evaluate("()=>{const P=document.querySelector('#rt .eaten').getAttribute('points').split(' ').map(p=>p.split(',').map(Number));return [P.length,Math.max(...P.map((p,i)=>Math.hypot(p[0]-P[(i+1)%P.length][0],p[1]-P[(i+1)%P.length][1])))]}"); assert q[0]==90 and q[1]<14,('a smooth line, not straight edges',q)
    await r.locator('#rt').screenshot(path=R+'/test/r1.png')
    await radar([1.29,.92,.84,.93,1.01],[.9,.8,.7,.8,.9],None,['Last 7 days','7 days before']); assert not await r.locator('#rt .paced').count() and await r.locator('#rt .before').count(); await r.locator('#rt').screenshot(path=R+'/test/r2.png'); await r.evaluate("()=>document.getElementById('rt').remove()")
    await r.click('.pill3 >> text=Train'); await r.click('.hn.tl'); await r.wait_for_timeout(100); await r.wait_for_selector('.sheet .guy canvas'); await shot(r,'mu1',1500)
    await r.click('.sheet .lk >> text=Chest'); await r.wait_for_timeout(50); assert await r.is_visible('text=Exercises that use it'); await shot(r,'mu2',1200)
    await r.click('text=All muscles'); await top(r).locator('.seg >> text=Last trained').click(); await r.wait_for_timeout(50); await shot(r,'mu3',1200); await top(r).locator('.seg >> text=Rank').click(); await r.wait_for_timeout(50); await shot(r,'mu4',1200)
    u=await page({'settings':F['settings']},'me'); await u.click('.pill3 >> text=Train'); await u.click('.hn.tl'); await top(u).locator('.seg >> text=Rank').click(); await u.wait_for_timeout(50); assert not await top(u).locator('.rkhead').count(); await u.evaluate("openSheet('muscles',{on:'Glutes'})"); await top(u).locator('text=Nothing in My exercises trains this yet.').wait_for(); await top(u).locator('.seg >> text=Rank').click(); await top(u).locator('.rkcard >> text=/Not trained yet. One working set/').wait_for(); assert await top(u).locator('h2 >> text=Glutes').is_visible() and await u.is_visible('text=Nothing in My exercises trains this yet.')
    for z in(r,u): await z.context.close() # each has 3D figures that would slow down everything after

    # ---- which gym
    k=await page({'settings':F['settings']},'train'); await begin(k); await k.click('text=Set your gym'); await k.wait_for_timeout(50); assert not await k.evaluate("calls.some(c=>c[0]==='locate')")
    await k.check('#loc'); assert await k.evaluate("calls.some(c=>c[0]==='locate')"); assert await k.is_visible('text=Finding where you are'); await k.evaluate("onPlace('ok','{\"lat\":-27.47,\"lon\":153.02,\"acc\":15}')"); await k.fill('[aria-label="New gym"]','Goodlife'); await k.click('.gadd .btn'); await k.wait_for_timeout(50); assert await k.is_visible('text=Recognised by location'); await shot(k,'gy1',900)
    await k.click('[aria-label="Edit Goodlife"]'); await k.wait_for_timeout(50); await shot(k,'gy2',800); await k.evaluate("history.length;closeSheet(2)"); await k.wait_for_timeout(50); assert await k.is_visible('text=At Goodlife'); await shot(k,'gy3',600)
    await k.set_viewport_size(dict(width=320,height=640))
    for q in("'gyms'","'gym',{id:gear.gyms[0].id}","'live'"): await k.evaluate(f"go({{sheets:[]}});openSheet({q})"); await k.wait_for_timeout(60); await fit2(k,q)
    await k.context.close()

    # ---- the gym box when adding a machine: a button to locate, then it fills itself in
    v=await page({'settings':F['settings']},'train'); await begin(v); add="openSheet('newgear',{});"
    async def machine():
      await v.evaluate("openSheet('newgear',{})"); await v.fill('[aria-label=Exercise] >> nth=-1','seated row machine'); await v.click('.sheet >> nth=-1 >> .ex >> nth=0'); await v.wait_for_timeout(60); assert not await v.locator('#gg').count() and not await v.locator('#gs').count(); await v.click('text=/^More:/')
    await machine(); await v.click('text=Use my location'); assert await v.evaluate("calls.filter(c=>c[0]==='locate').length")==1; await v.evaluate("onPlace('ok','{\"lat\":-27.47,\"lon\":153.02,\"acc\":15}')"); await v.wait_for_timeout(50); await shot(v,'gy4',1000); await v.fill('#gg','Goodlife'); await v.click('.sheet >> nth=-1 >> .btn.main'); await v.wait_for_timeout(60)
    assert (await J(v,'gear'))['gyms'][0]['spot']; assert await v.is_visible('text=At Goodlife'); await machine(); assert await v.input_value('#gg')=='Goodlife' and not await v.is_visible('text=Use my location')
    await v.fill('#gg',''); await v.wait_for_timeout(50); assert await v.input_value('#gg')==''
    await v.context.close()

    # ---- training goal, rep ranges and what next
    o=await page(F,'train'); await o.evaluate("()=>{for(const n of ['Shoulder Press (Machine Plates)','Lateral Raise (Dumbbell)','Lat Pulldown (Cable)','Leg Press (Machine)'])addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));if(active)discardWorkout();startWorkout(null);saveActive({...active,blocks:[newBlock('Bench Press (Barbell)')]});go({sheets:[]});openSheet('live')}"); await o.wait_for_timeout(80)
    assert await o.is_visible('.rr >> text=/reps/'); await shot(o,'rp1',900); await o.click('.rr button >> nth=0'); await o.wait_for_timeout(50); assert await o.is_visible('text=/Within what the research/'); await o.click('.sheet >> nth=-1 >> .pill >> text="4 to 6"'); await o.click('[aria-label="Lower from"]'); await o.wait_for_timeout(50); assert await o.is_visible('text=Outside the usual range for your goal'); await shot(o,'rp2',1500); await o.click('text=Use it anyway'); await o.wait_for_timeout(80); assert (await J(o,'gear'))['list'][0]['range']['lo']==3; assert await o.is_visible('text=Outside the usual range for your goal')
    await o.evaluate("setRange('Bench Press (Barbell)',null)"); await o.fill('[aria-label^="Weight, set"] >> nth=-1','110'); await o.press('[aria-label^="Weight, set"] >> nth=-1','Tab'); await o.wait_for_timeout(80); assert await o.is_visible('.rr.off'); await shot(o,'rp3',900)
    await o.click('[aria-label="Workout menu"]'); await o.click('text=What should I do next?'); await o.click('.pill >> text="45 min"'); await o.wait_for_timeout(50); await shot(o,'rp4',1200); await o.click('.sheet >> nth=-1 >> .btn.main'); await o.wait_for_timeout(50); assert len((await J(o,'active'))['blocks'])>=3
    await o.evaluate("openSheet('traingoal')"); await o.click('.goalc >> text=Get stronger'); await o.wait_for_timeout(50); assert (await J(o,'settings'))['trainGoal']=='strength'; await shot(o,'rp5',1300)
    await o.set_viewport_size(dict(width=320,height=640))
    for q in("'live'","'next'","'traingoal'","'reps',{name:'Bench Press (Barbell)',bi:0}","'exercise',{name:'Bench Press (Barbell)'}","'wsettings'"): await o.evaluate(f"go({{sheets:[]}});openSheet({q})"); await o.wait_for_timeout(60); await fit2(o,q)
    await o.context.close()

    # ---- aims: chosen in setup, changed in settings, with goals to match
    w=await page({},'me',key='false'); assert await w.is_visible('text=Gain muscle and lose weight'); await w.click('text=Gain muscle and lose weight'); await shot(w,'am1',1000); await w.click('text=Next'); await w.click('text=Male >> nth=0'); await w.click('text=Next'); await w.click('text=Next'); await w.click('text=Next'); await w.wait_for_timeout(50); assert await w.is_visible('text=/regular lifting/'); await shot(w,'am2',1500); await w.click('text=Use these goals'); await w.wait_for_timeout(80); one=(await J(w,'settings')); assert one['aim']=='recomp' and one['goals']['protein_g']>=160
    await w.evaluate("openSheet('settings')"); assert await w.is_visible('text=Gain muscle and lose weight'); await w.click('.sheet >> text="Body and goal"'); await w.click('.sheet >> nth=-1 >> text="Lose weight"')
    await w.wait_for_timeout(50); assert (await J(w,'settings'))['aim']=='lose'
    # everything on this page keeps what you put in, however you leave it
    await w.fill('#page','31'); await w.press('#page','Tab'); await w.fill('#pht','181'); await w.press('#pht','Tab'); await w.fill('#pwt','79.5'); await w.press('#pwt','Tab'); await w.click('.sheet >> nth=-1 >> text=Male >> nth=0'); await w.wait_for_timeout(50); await shot(w,'you',2200); await w.evaluate("go({sheets:[]});openSheet('you')"); await w.wait_for_timeout(50)
    assert [await w.input_value(x) for x in('#page','#pht','#pwt')]==['31','181','79.5'] and (await J(w,'profile'))['sex']=='m' and (await J(w,'body'))['days']['2026-12-28']['kg']==79.5; await w.fill('#page','900'); await w.press('#page','Tab'); assert await w.input_value('#page')=='31'
    await w.click('text=Switch to these goals'); await w.wait_for_timeout(80); assert await w.is_visible("text=These are the goals you're using"); two=(await J(w,'settings')); assert two['goals']['energy_kcal']<one['goals']['energy_kcal'] and two['aim']=='lose'
    for a in('gain','recomp','lose','same'): await w.evaluate(f"go({{sheets:[]}});saveSettings({{aim:'{a}'}});Native.go('me')"); await w.wait_for_timeout(50)
    await w.context.close()

    # ---- widgets, the glow, and things done from the lock screen
    z=await page({**F,'routines':json.dumps(dict(list=[dict(id='p',name='Push',blocks=[dict(id='b',ex='Bench Press (Barbell)',note='',rest=90,ss='',sets=[dict(type='normal',kg=None,reps=8)]*2)]),dict(id='q',name='Pull',blocks=[])]))},'me'); await z.clock.run_for(500)
    gl=json.loads(await z.evaluate('glanced')); assert gl['next']=='Push' and gl['kcal']==0 and gl['kcalGoal']>2000 and gl['takesCreatine'] and not gl['creatine'] and not gl['checked'],gl
    await z.evaluate("queue=[{photos:[],note:'',at:Date.now(),tag:'{\"creatine\":true}'}];onQueue()"); await z.clock.run_for(500); assert (await J(z,'2026-12-28'))['creatine']==5 and not (await J(z,'2026-12-28')).get('meals') and json.loads(await z.evaluate('glanced'))['creatine']
    await z.evaluate("onStart('checkin')"); await z.wait_for_timeout(50); assert await z.locator('#kg').count(); await z.evaluate("onStart('p')"); await z.wait_for_timeout(50); a=await J(z,'active'); assert a['title']=='Push' and await z.locator('.live .block').count()==1
    await z.click('[aria-label="Log set 1"]'); await z.wait_for_timeout(50); assert (await J(z,'active'))['restUntil']>0; await z.evaluate("logs=[{rest:0}];onLogged()"); assert (await J(z,'active'))['restUntil']==0; assert json.loads(await z.evaluate('wo'))['glow']
    await z.evaluate("window.gl='blocked';openSheet('wsettings')"); await z.wait_for_timeout(50); assert await z.is_visible('text=/blocking this/'); await shot(z,'gl1',1300); await z.click('text=Show me the glow'); assert (await z.evaluate('calls.at(-1)'))==['glowTry']; await z.uncheck('#gl'); assert not json.loads(await z.evaluate('wo'))['glow']

    # ---- animated exercises: by name, by AI for anything else, and flat pictures in lists
    kit=lambda n,**o:dict(id=n[:3],name=n,type=None,equip='Machine',kind='w',gym=None,photo=None,brand='',model='',start={'Chest':1},step=5,added=1,by='text',**o)
    q=await page({**F,'gear':json.dumps(dict(list=[{**kit('Leg Extension'),'type':'Leg Extension (Machine)','start':{'Quads':1}},kit('Iso Converge 3000'),{**kit('Treadmill'),'type':'Treadmill','kind':'d'}],gyms=[],pending=[]))},'train'); await q.evaluate("openSheet('exercise',{name:'Leg Extension'})"); await q.wait_for_timeout(900); assert await q.locator('.figure canvas').count()==1
    # read from a screenshot, as WebGL clears its own buffer once a frame is shown. The bottom quarter is left out, as the pause button is there
    async def drawn(g):
      from PIL import Image; import io
      for _ in range(20):
        i=Image.open(io.BytesIO(await top(g).locator('.figure canvas').screenshot())).convert('RGB'); n=len(set(i.crop((0,0,i.width,i.height*3//4)).resize((40,40)).tobytes()))
        if n>20: break
        await g.wait_for_timeout(250)
      return n
    assert await drawn(q)>20,'the figure is blank'; await shot(q,'mv1',760); await q.click('[aria-label=Pause]'); assert await q.locator('[aria-label=Play]').count(); await q.evaluate("go({sheets:[]});openSheet('exercise',{name:'Iso Converge 3000'})"); await q.wait_for_timeout(60); assert not await q.locator('.figure').count()
    await g.context.close()
    await i.context.close()
    # an exercise nothing matches: AI picks the nearest known movement, it's checked here and shown for a look
    async def respond(x,o,n0):
      for _ in range(200):
        if await x.evaluate('calls.filter(c=>c[1]&&c[1].url).length')>n0: break
        await x.wait_for_timeout(50)
      r=await x.evaluate('calls.filter(c=>c[1]&&c[1].url).at(-1)'); await x.evaluate("([i,t])=>onApi(i,200,t)",[r[0],json.dumps(dict(stop_reason='end_turn',content=[dict(type='text',text=json.dumps(o))]))]); return r
    asked_=lambda x:x.evaluate('calls.filter(c=>c[1]&&c[1].url).length')
    # after an answer the figure is drawn and sent back to be looked at, as one picture
    async def look(x,n0,verdict='yes'):
      for _ in range(600):
        if await asked_(x)>n0+1: break
        await x.wait_for_timeout(50)
      r=await respond(x,dict(verdict=verdict,wrong=''),n0+1); assert 'correct picture' in json.dumps(r[1]) and len(json.dumps(r[1]))>9000, 'no picture was sent'
    picked=dict(how_used='You sit and push the handles.',base='m:machine_chest_press',support='seat_back',trunk_start=None,feet='keep',hands='keep',grip='keep',width='keep',sides='keep',hand_start=None,hand_end=None,elbow='keep',range=None,lift_secs=None,lower_secs=None)
    n0=await asked_(q); await q.click('text=Make an animation'); r=await respond(q,picked,n0); await look(q,n0); assert 'Iso Converge 3000' in json.dumps(r[1]) and r[1]['url'].startswith('https://api.anthropic.com')
    await q.wait_for_selector('text=Looks right'); assert await q.is_visible('text=/Made from Machine chest press/') and await q.is_visible('text=AI-made') and not await q.is_visible('text=/check it looks right/'); assert await drawn(q)>20; await shot(q,'mv3',760,False)
    p_=(await J(q,'gear'))['list'][1]['pose']; assert p_['spec']['movement']=='machine_chest_press' and p_['check'] and p_['fits']=='made',p_
    await q.click('text=Looks right'); await q.wait_for_timeout(80); assert 'check' not in (await J(q,'gear'))['list'][1]['pose']
    # not quite: one more round with their words, on the review model
    await q.click('text=Change this animation'); await q.click('text=Not quite'); await q.fill("[aria-label=\"What's wrong\"]",'my elbows flare out'); await shot(q,'mv4',760,False); n0=await asked_(q); await q.click('text=Try again')
    side=dict(hip=90,hip_out=8,knee=90,ankle=0,arm_raise=70,arm_plane=20,arm_rotation=20,elbow=110,forearm_turn=-90,wrist=0); key=lambda **o:dict(trunk=-10,curl=0,twist=0,side_bend=0,other_side=None,**{**side,**o})
    r=await respond(q,dict(how_used='Seated press.',possible=True,support='seat_back',feet='floor',hands='free',grip='over',hold=False,lift_secs=1.5,lower_secs=2,start=key(),middle=None,end=key(arm_raise=85,arm_plane=80,elbow=15,arm_rotation=0)),n0); await look(q,n0); assert 'my elbows flare out' in json.dumps(r[1])
    await q.wait_for_timeout(700); p_=(await J(q,'gear'))['list'][1]['pose']; assert p_['spec']['made'] and p_['check'],p_; assert await drawn(q)>20; await shot(q,'mv5',760,False)
    await q.click('text=Looks right'); await q.wait_for_timeout(300); assert await q.locator('.figure canvas').count()==1; await shot(q,'mv6',760)
    # it can be removed, and asked for again later. Offline it waits, and is made when the connection is back
    await q.click('text=Change this animation'); await q.wait_for_selector('.sheet .figure canvas'); await q.wait_for_timeout(600); await q.click('button.bad:has-text("Looks wrong")'); await q.wait_for_timeout(120); assert not await q.locator('.figure').count() and await q.is_visible('text=/No animation moves like this one/')
    n0=await asked_(q); await q.click('.sheet >> text=Try again')
    for _ in range(100):
      if await asked_(q)>n0: break
      await q.wait_for_timeout(50)
    r=await q.evaluate('calls.filter(c=>c[1]&&c[1].url).at(-1)'); await q.evaluate("i=>onApi(i,0,'offline')",r[0]); await q.wait_for_timeout(150); assert (await J(q,'gear'))['list'][1]['poseWait']; assert await q.is_visible("text=/offline/")
    n0=await asked_(q); await q.evaluate('onOnline()'); await respond(q,{**picked,'question':'Do you face the weights?'},n0); await look(q,n0); await q.wait_for_selector('text=Looks right'); assert not (await J(q,'gear'))['list'][1].get('poseWait')
    assert await q.is_visible('text=Do you face the weights?') and await q.is_visible("[aria-label=\"What's wrong\"]") and await q.is_visible('button:has-text("Answer")'); await shot(q,'mv8',760,False)
    await q.evaluate("go({sheets:[]});openSheet('exercise',{name:'Treadmill'})"); await q.wait_for_timeout(60); assert not await q.locator('.figure').count() and not await q.is_visible('text=Make an animation')
    # a second photo, of the whole machine, from the edit screen
    await q.evaluate("go({sheets:[]});openSheet('editgear',{id:'Iso'})"); await q.wait_for_timeout(100); await shot(q,'mv7',1200); await q.click('text=Photograph the whole machine'); c=await q.evaluate("calls.filter(c=>c[0]==='compose').at(-1)"); assert c[1]=='The whole machine' and c[5]=='Next',c
    await q.evaluate("t=>{queue=[{photos:['a'],note:'',at:Date.now(),tag:t}];onQueue()}",c[3]); await q.wait_for_timeout(100); assert (await J(q,'gear'))['list'][1]['whole']=='a'
    await q.evaluate("setPose('Iso',{fits:'none'});go({sheets:[]})")
    await q.evaluate("go({sheets:[]});openSheet('exercises')"); await q.wait_for_timeout(500); assert await q.locator('canvas.still').count()==1; await shot(q,'mv2',760)
    # a still is drawn once and kept on the phone: opened again it comes back without any drawing surface being made
    inked="(()=>{const c=document.querySelector('canvas.still');return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v>0)})()"
    await q.wait_for_timeout(900); assert await q.evaluate(inked)
    assert await q.evaluate("new Promise(ok=>{const r=indexedDB.open('lungebox-stills');r.onsuccess=()=>{const n=r.result.transaction('p').objectStore('p').count();n.onsuccess=()=>ok(n.result)}})")==1
    await q.evaluate("go({sheets:[]});stills.clear();stillPen=null"); await q.wait_for_timeout(60); await q.evaluate("openSheet('exercises')"); await q.wait_for_timeout(600); assert await q.evaluate(inked) and await q.evaluate("stillPen===null")
    # nothing is drawn under a sheet or while paused, and a lift that's playing draws no more than 30 pictures a second
    await q.evaluate("(()=>{window.drawn3d=0;const f=WebGLRenderingContext.prototype.drawElements;WebGLRenderingContext.prototype.drawElements=function(...a){drawn3d++;return f.apply(this,a)}})();go({sheets:[]});openSheet('exercise',{name:'Leg Extension'})"); await q.wait_for_timeout(1500)
    async def pictures(ms): await q.evaluate("drawn3d=0"); await q.wait_for_timeout(ms); return await q.evaluate("drawn3d")
    assert 0<await pictures(1000)<=34
    await q.evaluate("openSheet('wsettings')"); await q.wait_for_timeout(400); assert await pictures(600)==0
    await q.evaluate("closeSheet()"); await q.wait_for_timeout(400); assert await pictures(600)>0
    await q.click('[aria-label=Pause]'); await q.wait_for_timeout(200); assert await pictures(600)==0
    await q.context.close()

    # ---- good to know: comes first, once, and stays in Settings
    c=await BR.new_context(viewport=dict(width=384,height=760),device_scale_factor=2); o=await page({**F,'settings':F['settings'].replace('"notice": 1','"notice": 0')},'me'); assert await o.is_visible('text=Before you start'); await shot(o,'no1',1100); await o.click('text=I understand'); await o.wait_for_timeout(50); assert not await o.is_visible('text=Before you start') and (await J(o,'settings'))['notice']==1; await setting(o,'Safety and about'); assert await o.is_visible('text=Muscle anatomy adapted from models by Ruslan Gadzhiev, CC BY 4.0'); await o.click('text=Safety and accuracy'); await o.wait_for_timeout(50); assert await o.is_visible('text=/Never use Lungebox to check for allergens/')
    await o.context.close()

    # ---- the first screen can't be walked past, and its button is on screen without scrolling
    c=await BR.new_context(viewport=dict(width=390,height=844),device_scale_factor=2); o=await page({**F,'settings':F['settings'].replace('"notice": 1','"notice": 0')},'me')
    await o.set_viewport_size(dict(width=390,height=844)); await o.wait_for_timeout(100); r=await o.locator('text=I understand').bounding_box(); assert r['y']+r['height']<=844,r; assert await o.evaluate('barShown')==False; await o.screenshot(path='test/no2.png')
    for go in("onTab('train')","onTab('eat')","onStart('checkin')","onAgain()","openSheet('settings')","closeSheet()"):
      await o.evaluate(go); await o.wait_for_timeout(30); assert await o.is_visible('text=Before you start'),go
    assert await o.evaluate('onBack()')==False and (await J(o,'settings'))['notice']==0; await o.click('text=I understand'); await o.wait_for_timeout(50); assert await o.evaluate('barShown')==True
    # ---- a very low calorie goal is pointed out, naming both units, and only kept on a second, deliberate tap
    await setting(o,'Food'); await o.fill('#energy_kcal','900'); await o.press('#energy_kcal','Tab'); await o.wait_for_timeout(60); assert await o.is_visible('text=/900 kcal \\(3,766 kJ\\) a day is very low/') and (await J(o,'settings'))['goals'].get('energy_kcal')!=900
    assert await o.is_visible('.low >> text=/^Use 1,[0-9]{3} kcal$/'), await o.locator('.low').inner_text()
    await o.click('text=My doctor or dietitian set this'); await o.wait_for_timeout(60); assert (await J(o,'settings'))['goals']['energy_kcal']==900 and await o.is_visible('text=/kept because your doctor/')
    await o.locator('#energy_kcal').scroll_into_view_if_needed(); await o.screenshot(path='test/low.png')
    # ---- a weight typed far too high is asked about once, without blocking
    await o.evaluate("go({tab:'train',sheets:[]});startWorkout(null);saveActive({...active,blocks:[newBlock('Bench Press (Barbell)')]});saveGear({since:0});openSheet('live')"); await o.wait_for_timeout(80)
    await o.fill('[aria-label="Weight, set 1"]','600'); await o.press('[aria-label="Weight, set 1"]','Tab'); await o.wait_for_timeout(80); assert await o.is_visible('text=/600 kg is far above your usual [\\d.]+\\. Is that right/'); assert not await o.is_visible('text=Change rep range?'); await o.screenshot(path='test/slip.png')
    await o.click('text=Fix it'); await o.wait_for_timeout(80); assert await o.input_value('[aria-label="Weight, set 1"]')=='' and not await o.locator('.slip').count()
    await o.fill('[aria-label="Weight, set 1"]','600'); await o.press('[aria-label="Weight, set 1"]','Tab'); await o.wait_for_timeout(80); await o.click('text=It\'s right'); await o.wait_for_timeout(80); assert not await o.locator('.slip').count() and (await J(o,'active'))['blocks'][0]['sets'][1]['sure']
    # ---- the feed puts "PR" beside the set that made it, not just the biggest one
    rw=await page({**F,'workouts':json.dumps(dict(list=[dict(id='q',start=1798230000000,end=1798233000000,title='Before',type='strength',**{'from':'forkcast'},blocks=[dict(id='b',ex='Bench Press (Barbell)',sets=[dict(type='normal',kg=85,reps=5)])]),dict(id='r',start=1798430000000,end=1798433000000,title='Record day',type='strength',**{'from':'forkcast'},blocks=[dict(id='b',ex='Bench Press (Barbell)',sets=[dict(type='normal',kg=87.5,reps=8),dict(type='normal',kg=90,reps=5)])],records=[dict(ex='Bench Press (Barbell)',kind='weight',value=90,old=85)])]))},'me')
    await rw.click('text=Every meal and workout'); t=await rw.locator('.post >> text=Record day').locator('xpath=ancestor::article').locator('.hl .hr').first.inner_text(); assert 'PR' in t and '90 kg' in t,t
    await rw.context.close()

    # ---- assisted exercises say help
    await o.evaluate("go({sheets:[]});discardWorkout();addGear({name:'Pull Up (Assisted)',equip:'Machine',kind:'w',main:['Lats'],help:[]});startWorkout(null);saveActive({...active,blocks:[newBlock('Pull Up (Assisted)')]});setSet(0,0,{kg:40,reps:8});logSet(0,0);openSheet('live')"); await o.wait_for_timeout(80); assert await o.is_visible('text=Help kg'); await o.screenshot(path='test/help.png')
    await o.context.close()

    # ---- nothing overflows, on any tab or sheet, at a narrow width
    v=await page({**F,'active':json.dumps(dict(id='x',start=1798434000000,title='A long workout name that goes on',note='',routine=None,last=1798434000000,restUntil=0,blocks=[dict(id='b',ex='Chest Supported Incline Row (Dumbbell)',note='',rest=0,ss='',lo=8,hi=12,sets=[dict(type='normal',kg=100.25,reps=12,rpe=8.5,secs=None,km=None)])])),'settings':json.dumps({**json.loads(F['settings']),'rpe':True})},'train'); assert await v.locator('.live').count(); await v.set_viewport_size(dict(width=320,height=640)); await v.wait_for_timeout(50); await shot(v,'s29',None,False)
    async def fits(x,n):
      r=await x.evaluate("()=>{const s=[...document.querySelectorAll('.sheet')].pop()||document.documentElement;return [s.scrollWidth,s.clientWidth]}"); assert r[0]<=r[1],(n,r)
    await fits(v,'live')
    for t in('me','train'):
      await v.evaluate(f"onTab('{t}')"); await v.wait_for_timeout(60); await fits(v,t)
    for q in("'food'","'training'","'body'","'again'","'settings'","'checkin',{k:today()}","'week'","'ask'","'coach'","'routine'","'exercises'","'ai'","'setup'","'you'","'workout',{id:'w1'}","'exercise',{name:'Bench Press (Barbell)'}","'meal',{k:'2026-12-27',id:'1Chicken wrap'}","'finish'","'settype',{bi:0,si:0}","'block',{bi:0}","'service',{id:'anthropic'}","'service',{id:'own-z',type:'compatible'}"):
      await v.evaluate(f"go({{sheets:[]}});openSheet({q})"); await v.wait_for_timeout(60); await fits(v,q)
    # brand new user: setup, tape, goals; under 18 is stopped
    await v.context.close()
    o=await page({},'me',key='false'); assert await o.is_visible('text=Your aim'); await o.click('text=Next'); await o.click('text=Male >> nth=0'); await o.click('.seg >> text=Exact'); await o.fill('#pwt','81.5'); await o.fill('#pht','178'); await o.fill('#page','24'); await o.click('text=Next'); await o.click('text=On my feet'); await o.click('.num >> text=4'); await o.click('text=Next'); await o.click('text=Tape measure'); await o.fill('#pn','38'); await o.fill('#pw','86'); await o.wait_for_timeout(50); assert await o.is_visible('text=/About 1\\d/'); await o.click('text=Next'); await o.click('text=Use these goals'); await o.wait_for_timeout(50)
    assert (await J(o,'settings'))['goals']['fibre_g']==38; b=(await J(o,'body'))['days']['2026-12-28']; assert b['kg']==81.5 and b['fat']['method']=='tape' and b['tape']['waist']==86; assert await o.is_visible('text=Add an AI service'); await shot(o,'s30')
    await o.context.close()
    # goals typed in by hand, so the app was never told sex or height: the tape method asks for them itself
    # rather not say: pick who shows the workouts
    o=await page({},'me',key='false'); await o.click('text=Next'); assert await o.is_visible('text=Who should show your workouts?'); assert await o.evaluate('bodyKind()')=='male'; await o.wait_for_timeout(2500); await o.click('text=Jane'); await o.wait_for_timeout(300); await shot(o,'av1',1100); assert await o.evaluate('bodyKind()')=='female'; await o.click('text="Male"'); await o.wait_for_timeout(50); assert not await o.is_visible('text=Who should show your workouts?')
    await o.context.close()
    # stopping the first run halfway keeps the answers so far
    o=await page({},'me',key='false'); await o.click('text="Lose weight"'); await o.click('text=Next'); await o.click('text=Female'); await o.click('.seg >> text=Exact'); await o.fill('#pwt','64'); await o.fill('#pht','168'); await o.fill('#page','29'); await o.click('text=Next'); await o.click('text=Skip'); await o.evaluate("openSheet('you')"); await o.wait_for_timeout(50); assert [await o.input_value(x) for x in('#page','#pht','#pwt')]==['29','168','64'] and (await J(o,'settings'))['aim']=='lose' and (await J(o,'profile'))['sex']=='f'
    await o.context.close()
    h=await page({'settings':json.dumps(dict(goals=dict(energy_kcal=2800,protein_g=150)))},'me'); await h.click('.pill3 >> text=Train'); await h.click('text="Check in"'); await h.click('.part >> text=Body fat'); await h.click('text=Tape measure'); await h.wait_for_timeout(50); assert not await h.locator('#pn').count(); await h.click('.inset >> text=Male >> nth=0'); await h.fill('#pn','38'); await h.fill('#pw','86'); await h.fill('#pth','178'); await h.wait_for_timeout(50); assert await h.is_visible('text=/About 1\\d/'); assert await h.is_visible('.inset .seg'); await shot(h,'s31',1700)
    await h.click('text=Save check-in'); await h.wait_for_timeout(50); pr=await J(h,'profile'); assert pr['sex']=='m' and pr['height']==178 and pr['fat']['method']=='tape',pr; assert (await J(h,'body'))['days']['2026-12-28']['tape']=={'neck':38,'waist':86}
    await h.click('[aria-label="You and settings"]'); await h.wait_for_timeout(50); assert await h.is_visible('text="Body and goal"'); await h.click('.sheet >> text="Safety and about"'); await h.wait_for_timeout(50); assert await h.is_visible('text=devteamdrew (MIT licence)'), 'the imported movements and machines are credited'; assert 'undefined' not in await h.inner_text('body'); await h.evaluate("go({sheets:[]});openSheet('checkin',{k:shift(today(),1)})"); await h.wait_for_timeout(50); await h.click('.part >> text=Body fat'); await h.click('text=Tape measure'); await h.wait_for_timeout(50); assert await h.locator('#pn').count() and not await h.locator('.inset .seg').count()
    await h.context.close()
    y=await page({},'me',key='false'); await y.click('text=Next'); await y.click('.seg >> text=Exact'); await y.fill('#page','15'); await y.wait_for_timeout(50); assert await y.is_visible('text=These formulas are for adults'); assert await y.is_disabled('text=Next')
    await y.context.close()
    n=await page({'plan':json.dumps(dict(id='x',at=1798000000000,photos=[],note='',status='working',eaten=[])),'2026-12-20':json.dumps(dict(date='2026-12-20',meals=[]))},'me'); assert (await J(n,'plan'))['status']=='failed'; await n.evaluate("openSheet('training')"); await n.wait_for_timeout(50); await n.evaluate("go({sheets:[]});openSheet('body')"); await n.wait_for_timeout(50)
    await n.context.close()
    # ---- where you'd be by now: a marker on each bar and one line for calories
    def fed(q,**day): return json.dumps(dict(date='2026-12-28',meals=[dict(id='b',time='08:00',note='',photos=[],status='done',name='Toast',items=[dict(name='Toast',basis='1',quantity=q,how_worked_out='',source='manual',source_detail='',confidence='high',per_basis=dict(energy_kcal=100,protein_g=5,carbs_g=15,fat_g=2,fibre_g=1,sugar_g=1,saturated_fat_g=0,sodium_mg=100))])],**day))
    def sets(**k): return json.dumps(dict(dict(goals=dict(energy_kcal=2800,protein_g=150,carbs_g=330,fat_g=85,sodium_mg=2300),start='07:00',end='21:00'),**k))
    ln=lambda g:g.locator('.bynow'); mk=lambda g:g.locator('.today .bar u')
    k=await page({'settings':sets(),'2026-12-28':fed(3)},'me',w=390); await k.set_viewport_size(dict(width=390,height=844)); assert await ln(k).inner_text()=="About 1,700 kcal by now. You're 1,400 behind."; await ln(k).scroll_into_view_if_needed(); await shot(k,'bn1',None,False)
    await ln(k).click(); await k.wait_for_timeout(100); assert await k.locator('#eating').is_visible() and (await k.locator('#st').bounding_box())['y']<844; await k.evaluate('onBack()'); await k.context.close()
    # the bars with their markers are on a laptop, the radar shows the same thing on a phone
    k=await page({'settings':sets(),'2026-12-28':fed(3)},'me',w=1280)
    assert await ln(k).inner_text()=="About 1,700 kcal by now. You're 1,400 behind." and await mk(k).count()==4
    assert await k.evaluate("getComputedStyle(document.querySelector('.bynow')).color")=='rgb(152, 152, 159)'
    bars=await k.evaluate("[...document.querySelectorAll('.today .bar')].map(b=>{const u=b.querySelector('u').getBoundingClientRect(),r=b.getBoundingClientRect();return [(u.x+u.width/2-r.x)/r.width,u.width,u.height-r.height]})"); assert all(abs(a-8.5/14)<.02 and w>=3 and h>=6 for a,w,h in bars),bars
    assert await k.locator('.today').get_by_role('img',name="Marker for where you'd be by now, protein").count()==1
    await k.clock.fast_forward('01:00:00'); await k.clock.run_for(61000); await k.wait_for_timeout(100); assert (await ln(k).inner_text()).startswith('About 1,900 kcal')
    await k.wait_for_timeout(50)
    await k.click('text=That was everything today'); await k.wait_for_timeout(50); assert not await ln(k).count() and not await mk(k).count()
    await k.context.close()
    for name,files,line,marks in (('early',{'settings':sets(start='16:00')},0,0),('ended',{'settings':sets(end='15:00')},0,0),('low',{'settings':sets(goals=dict(energy_kcal=900,protein_g=150))},0,0),('nocal',{'settings':sets(goals=dict(protein_g=150,sodium_mg=2300))},0,1),('nogoal',{'settings':sets(goals={})},0,0),('losing',{'settings':sets(aim='lose'),'2026-12-28':fed(12)},'About 1,700 kcal by now. No need to catch up.',4),('late',{'settings':sets(aim='lose',end='17:00'),'2026-12-28':fed(3)},'About 2,380 kcal by now. If that was all, add a meal or a snack.',4),('over',{'settings':sets(),'2026-12-28':fed(34)},"About 1,700 kcal by now. You're 1,700 ahead.",4)):
     for wide in(390,1280):
      k=await page(files,'me',w=wide); assert wide<1000 or await mk(k).count()==marks,(name,await mk(k).count())
      assert (await ln(k).inner_text()==line) if line else not await ln(k).count(),(name,await k.inner_text('.card'))
      if name in('late','over'): await shot(k,'bn-'+name,None,False)
      await k.context.close()
    w=await page({'settings':sets(),'2026-12-28':fed(3)},'me',w=1280); assert await ln(w).count()==1 and await mk(w).count()==4; await shot(w,'bn-wide',None,False); await w.context.close()
    # ---- no AI: find food in the list, or type the numbers in
    f=await page({'settings':json.dumps(dict(goals=dict(energy_kcal=1800,protein_g=155),aim='lose'))},'me',key='false'); await f.evaluate("queue=[{photos:[],note:'spaghetti bolognese',at:Date.now()}];onQueue()"); await f.wait_for_timeout(100)
    assert await f.input_value('.find')=='spaghetti bolognese' and await f.is_visible('text=/With an AI service added/') and not await f.evaluate('F["2026-12-28"]||null'); await shot(f,'f1',None,False)
    await f.click('[aria-label="Add Spaghetti bolognese"]'); await f.fill('.find','white rice'); await f.click('.found .l >> nth=0'); await f.click('.portion >> text=Grams'); await f.fill('#pg','150'); await f.click('.portion .btn')
    await f.click('text=Enter calories myself'); await f.fill('#tn','Garlic butter'); await f.fill('#te','300'); await f.click('.typed .seg >> text=kJ'); await f.click('.typed .btn'); await f.wait_for_timeout(50); await shot(f,'f2',None,False); await f.click('.save'); await f.wait_for_timeout(100)
    m=(await J(f,'2026-12-28'))['meals']; assert len(m)==1 and [i['source'] for i in m[0]['items']]==['usda','usda','manual'] and '150 g' in m[0]['description'],m
    assert await f.is_visible('.hh >> text=/kcal to go/'); await shot(f,'f3'); await f.click('text=Every meal and workout'); await f.wait_for_timeout(50); assert await f.is_visible('text=from USDA food data and your numbers'); await f.evaluate('onBack()')
    await f.evaluate("openSheet('food')"); await f.wait_for_timeout(100); assert await top(f).locator('.lead >> text=/So far today: [\\d,]+ kcal to go/').count(); assert await f.evaluate("()=>{const s=[...document.querySelectorAll('.sheet h2')].map(x=>x.textContent);return s.includes('Today so far')&&!s.includes('All goals at once')}"); await shot(f,'f4')
    # ---- a light day counts once said to be all of it; ideas are for a day; what you don't eat; goals you set yourself
    await f.evaluate("go({sheets:[]})"); await f.click('text=That was everything today'); await f.wait_for_timeout(50); assert (await J(f,'2026-12-28'))['complete'] and await f.is_visible('text=Marked as everything you ate today')
    await f.evaluate("savePlan({id:'p',at:Date.now(),photos:[],note:'',status:'done',eaten:[],result:{summary:'Try this.',problem:'',foods_seen:[],ideas:[{title:'Tofu bowl',portions:['150 g tofu'],how:'Fry.',why:'Protein.',to_buy:[],energy_kcal:1200,protein_g:40,carbs_g:50,fat_g:20,fibre_g:5}]}});openSheet('plan')"); await f.wait_for_timeout(50); assert await top(f).locator('text=/kcal over/').count()
    await top(f).locator('.seg >> text=Tomorrow').click(); await f.wait_for_timeout(50); assert await top(f).locator('text=/With this on/').count() and not await top(f).locator('text=/kcal over/').count(); await shot(f,'f5')
    await f.evaluate("savePlan({...plan,result:{...plan.result,ideas:[{title:'Match eve',portions:['Breakfast: 80 g oats','Dinner: 120 g pasta'],how:'Across the day.',why:'Fuel.',to_buy:[],energy_kcal:1750,protein_g:100,carbs_g:200,fat_g:40,fibre_g:20}]}})"); await f.wait_for_timeout(50); assert await top(f).locator('text=/plan for the whole day/').count() and not await top(f).locator('.btn >> text=/eating this today/').count(); await shot(f,'f5b',900,False)
    await f.context.close()
    o=await page({},'me',key='false'); await o.click('text=Next'); await o.click('.pill >> text=Vegetarian'); await shot(o,'f6',1100)
    for _ in range(3): await o.click('.btn >> text=Next')
    await o.click('.btn >> text=set my own'); await o.wait_for_timeout(200); assert await o.is_visible('#goals') and await o.is_visible('#energy_kcal') and (await J(o,'settings'))['diet']==['vegetarian']; await shot(o,'f7',None,False)
    await o.context.close()
    # ---- a first day: nothing set up, no AI, and no dead ends
    d=await page({},'train',key='false'); await d.evaluate("saveSettings({burst:false});go({sheets:[]})"); await d.click('text=Create a plan'); await d.wait_for_timeout(50); await d.click('text=Make it with AI'); await top(d).locator('text=/A plan is written by an AI service/').first.wait_for()
    box=await d.locator('.foot .btn').bounding_box(); assert box['y']+box['height']<=760 and await d.is_visible('.why-not') and await d.is_disabled('.foot .btn'),box
    assert await top(d).locator('.pill.on >> text=New to it').count(); await shot(d,'fd1',None,False); await d.evaluate("go({sheets:[]})")
    await begin(d); await d.click('[aria-label="Workout menu"]'); await d.click('text=What should I do next?'); await top(d).locator('text=Add exercise').wait_for(); await top(d).locator('text=First time? Start here').click()
    for n in('chest','pulldown','legpress','dumbbells'): await d.check(f'#st-{n}')
    await shot(d,'fd2',None,False); await d.click('text=Add to workout'); await d.wait_for_timeout(100); assert await d.locator('.block').count()==6 and await d.locator('.sheet').count()==1; await shot(d,'fd3',None,False)
    await d.evaluate("discardWorkout();go({sheets:[]});saveGear({list:[]})"); await d.wait_for_timeout(100); await begin(d,'A first workout'); await d.check('#st-legpress'); await d.click('text=Start session'); await d.wait_for_timeout(150); assert await d.locator('.block').count()==5; await d.evaluate("goTo(active.blocks.find(b=>/Leg Press/.test(b.ex)).id)"); await d.wait_for_timeout(100); assert await d.is_visible('text=/not the sled/'); await d.evaluate("goTo(active.blocks[0].id)"); await d.wait_for_timeout(100)
    await d.click('[aria-label="Log set 1"] >> nth=0'); await d.wait_for_timeout(60); assert await d.is_visible('text=Type how many you did, then tick')
    await d.fill('[aria-label="Reps, set 1"] >> nth=0','10'); await d.click('[aria-label="Log set 1"] >> nth=0'); await d.wait_for_timeout(60); assert await d.is_visible('text=How many more could you have done?')
    await d.click('.small .l >> text=Leg Press'); await d.wait_for_timeout(100); await d.click('.block header .l >> text=Leg Press'); await d.wait_for_timeout(100); assert await top(d).locator('.cues >> text=Set up').count()==1 and await top(d).locator('.cues >> text=Avoid').count()==1; await top(d).locator("text=Where's that?").click(); assert await top(d).locator('text=The front of your thigh.').count(); await shot(d,'fd4',1400)
    # ---- the same machine again: offered the one already there, and the shares add up
    await d.evaluate("go({sheets:[]});addGear(fromLibrary(LIBRARY.find(e=>e.name==='Chest Press (Machine)')));openSheet('newgear',{})"); n0=len((await J(d,'gear'))['list']); await d.fill('[aria-label=Exercise]','chest press machine'); await d.click('.sheet .ex >> nth=0'); await d.wait_for_timeout(60)
    assert await top(d).locator('text=/You already have Chest Press/').count(); pc=[int(t[:-1]) for t in await top(d).locator('.hb .grey').all_inner_texts()]; assert sum(pc)==100,pc; await shot(d,'fd5',1100)
    await d.click('button:text-is("Use that one")'); await d.wait_for_timeout(100); assert len((await J(d,'gear'))['list'])==n0 and await d.is_visible('text=Using Chest Press')
    # ---- a finished workout says it's saved, and why there's no review yet
    await d.evaluate("go({sheets:[]});openSheet('live')"); await d.click('.live >> text=Finish'); await d.click('.sheet.menu >> text=Finish >> nth=-1'); await d.wait_for_timeout(150); assert await d.is_visible('text=Add a photo (optional)') and not await d.locator('text=How did this session go?').count() and await d.is_visible('.foot >> text=Done') and await d.is_visible('text=First one done.'); await shot(d,'fd6',1100)
    # ---- something sent off shows where you land, at the top
    h=await page(F,'me'); await h.evaluate("queue=[{photos:[],note:'two eggs on toast',at:Date.now()}];onQueue()"); await h.wait_for_timeout(60); b=await h.locator('.p1 .slotrow >> text=Working it out').bounding_box(); assert b['y']<660,b; assert await h.locator('.mrow .spin').count(); await shot(h,'fd7',None,False)
    await h.evaluate("queue=[{photos:[],note:'',ask:true,at:Date.now()}];onQueue();go({sheets:[]})"); await h.wait_for_timeout(60); await h.evaluate("editDay(today(),d=>{d.meals=[]});redraw()"); await h.wait_for_timeout(60); b=await h.locator('.p1 .slotrow >> text=Finding ideas').bounding_box(); assert b['y']<660,b
    for z in(d,h): await z.context.close()
    # ---- a routine is only changed if you say so, a best shows on its set line, and replacing lists similar lifts first
    G1=json.loads(F['gear']); G1['list']+=[dict(G1['list'][0],id='chest',name='Chest Press (Machine)',type='Chest Press (Machine)',equip='Machine')]
    rt=dict(list=[dict(id='p',name='Push',blocks=[dict(id='b1',ex='Bench Press (Barbell)',note='Bar at pin 3',rest=0,ss='A',sets=[dict(type='warmup',kg=40,reps=10)]+[dict(type='normal',kg=80,reps=8)]*3),dict(id='b2',ex='Triceps Rope Pushdown',note='',rest=0,ss='A',sets=[dict(type='normal',kg=25,reps=12)]*3)])])
    v=await page({'settings':F['settings'],'profile':F['profile'],'workouts':F['workouts'],'gear':json.dumps(G1),'routines':json.dumps(rt)},'train',w=390); await v.set_viewport_size(dict(width=390,height=844))
    await v.click('text=/^13 workouts, latest/'); await v.wait_for_timeout(50); assert await top(v).locator('h1 >> text=History').count() and await top(v).locator('.rec').count()==13; await v.screenshot(path='test/u0.png'); await v.evaluate('onBack()')
    await v.click('[aria-label="Start Push"]'); await v.wait_for_timeout(80); await v.fill('[aria-label="Weight, set 2"] >> nth=0','100'); await v.fill('[aria-label="Reps, set 2"] >> nth=0','6'); await v.click('[aria-label="Log set 2"] >> nth=0'); await v.wait_for_timeout(600)
    assert await v.locator('.pr >> text=New best: 100 kg × 6').count()==1; [await v.wait_for_timeout(250) for _ in range(40) if await v.evaluate("document.querySelector('.live [data-block=\"1\"]').getBoundingClientRect().top>=300")]; assert await v.evaluate("document.querySelector('.live [data-block=\"1\"]').getBoundingClientRect().top")<300,'moved to the partner'; await v.screenshot(path='test/u1.png')
    await v.evaluate("document.querySelector('.live').scrollTo(0,0)"); await v.wait_for_timeout(50); await v.screenshot(path='test/u2.png'); await v.click('[aria-label^="Options for Bench"]'); assert await v.input_value('#bpin')=='Bar at pin 3' and await v.input_value('#bnote')==''; await v.screenshot(path='test/u3.png')
    assert not await v.locator('.menu >> text=Turn RPE on').count(); await v.evaluate('onBack()'); await v.click('[aria-label="Workout menu"]'); await v.click('text=Turn RPE on'); await v.wait_for_timeout(50); assert await v.locator('[aria-label="RPE, set 1"]').count()==2
    await v.click('[aria-label^="Options for Bench"]'); await v.fill('#bnote','bench taken'); await v.press('#bnote','Tab'); await v.click('text=Replace exercise'); await v.wait_for_timeout(50); rows=await top(v).locator('.ex b').all_inner_texts(); assert rows[0]=='Chest Press (Machine)' and 'Bench Press (Barbell)' not in rows,rows; await v.screenshot(path='test/u4.png')
    await top(v).locator('.ex >> nth=0').click(); await v.wait_for_timeout(50); await v.fill('[aria-label="Weight, set 2"] >> nth=0','60'); await v.fill('[aria-label="Reps, set 2"] >> nth=0','8'); await v.click('[aria-label="Log set 2"] >> nth=0'); await v.click('.live >> text=Finish'); await v.wait_for_timeout(50)
    assert await v.locator('.menu >> text=Swapped Bench Press (Barbell) for Chest Press (Machine)').count(); assert await v.get_attribute('.menu .choice >> text=Keep Push as it was','class') is None or await v.get_attribute('.menu button:has-text("Keep Push as it was")','aria-pressed')=='true'; await v.screenshot(path='test/u5.png')
    await v.click('.menu .btn.main'); await v.wait_for_timeout(80); assert [b['ex'] for b in (await J(v,'routines'))['list'][0]['blocks']]==['Bench Press (Barbell)','Triceps Rope Pushdown']
    await v.evaluate("go({sheets:[]});openSheet('exercise',{name:'Bench Press (Barbell)'})"); await v.wait_for_timeout(80); assert await top(v).locator('text=Best session total').count() and await top(v).locator('.plot .day').count()==3; await top(v).locator('.plot').scroll_into_view_if_needed(); await v.screenshot(path='test/u6.png')
    await v.context.close()
    # ---- the first questions, once skipped, stay skipped and never cover a workout
    q0=await page({},'train'); await q0.click('.sheet >> text=Skip'); await q0.wait_for_timeout(50); saved=await q0.evaluate('F'); assert json.loads(saved['settings'])['setupDone']
    await q0.context.close()
    q1=await page(saved,'train'); assert not await q1.locator('text=Your aim').count()
    await q1.context.close()
    q2=await page({'active':json.dumps(dict(id='a',start=1798430000000,title='Push',note='',routine=None,last=1798430000000,restUntil=0,blocks=[]))},'train'); assert await q2.locator('.sheet.live').count() and not await q2.locator('text=Your aim').count()
    await q2.context.close()

    # ---- sport: setup asks, four taps log a match, the day is fuelled, times can be set, one side at a time
    s=await page({},'me',key='false'); await s.click('text=Next'); await s.click('.seg >> text=Exact'); await s.fill('#page','22'); await s.fill('#pht','168'); await s.fill('#pwt','59'); await s.click('.pill >> text=Female'); await s.click('text=Next'); await s.wait_for_timeout(50)
    assert await s.is_visible('text=Do you play a sport or do other training?'); await s.click('[aria-label="Sport sessions a week"] >> text="4"'); await s.click('[aria-label="Usual minutes"] >> text=90 min'); await s.fill('[aria-label="Your sport"]','Football'); await s.press('[aria-label="Your sport"]','Tab'); await shot(s,'sp1',900); await s.click('text=Next'); await s.click('text=Next'); await s.click('text=Use these goals'); await s.wait_for_timeout(50)
    pr=await J(s,'profile'); assert pr['sport']==4 and pr['sportMins']==90 and pr['sportName']=='Football',pr; base=(await J(s,'settings'))['goals']['energy_kcal']; assert base>=2300,base
    await s.evaluate("go({tab:'train',sheets:[]})"); await shot(s,'sp2'); await begin(s,'Log a sport, run or class'); await s.click('.pill >> text=Match'); await s.click('.pill >> text=90 min'); await s.click('.pill >> text="Hard"'); await shot(s,'sp3',1500); await s.click('.foot >> text=Save'); await s.wait_for_timeout(80)
    w=(await J(s,'workouts'))['list'][0]; assert w['title']=='Football match' and w['sport']['effort']=='hard' and w['end']-w['start']==5400000 and w['blocks']==[],w
    await s.evaluate("go({tab:'eat',sheets:[]})"); await s.wait_for_timeout(80); assert await s.is_visible('text=/\\+\\d+ kcal for football match, 90 min/'); await shot(s,'sp4'); await s.click('.rng'); await shot(s,'sp5',1500); assert await top(s).locator('#fuel').is_checked(); await s.click('#fuel'); await s.evaluate('onBack()'); await s.wait_for_timeout(50); assert not await s.locator('.fuelled').count()
    await s.click('.pill3 >> text=Train'); await s.click('.below >> text=Past workouts'); await s.click('.rec >> text=Football match'); await s.wait_for_timeout(50); assert await top(s).locator('text=630').count(); await shot(s,'sp6',900); await s.click('.sheet >> text="Edit"'); await s.fill('#wd','2026-12-27'); await s.fill('#wt','09:30'); await s.fill('#wm','95'); await s.click('.foot >> text=Save'); await s.wait_for_timeout(80); w=(await J(s,'workouts'))['list'][0]; assert w['end']-w['start']==5700000 and w['start']==1798327800000,w
    await s.evaluate("go({tab:'train',sheets:[]})"); await begin(s,'Add a past workout'); await s.fill('#wd','2026-12-26'); await s.fill('#wt','16:00'); await s.fill('#wm','50'); await shot(s,'sp7'); await s.click('text=Add the exercises'); await s.wait_for_timeout(50)
    await s.evaluate("()=>{addGear(fromLibrary(LIBRARY.find(e=>e.name==='Bulgarian Split Squat')));addGear(fromLibrary(LIBRARY.find(e=>e.name==='Cycling')));addGear({name:'Nordic curl',equip:'Bodyweight',kind:'b',main:['Hamstrings'],help:[]});saveActive({...active,blocks:[newBlock('Bulgarian Split Squat'),newBlock('Nordic curl'),newBlock('Cycling',{sets:[newSet()]})]})}"); await s.wait_for_timeout(80)
    assert await s.is_visible('text=As many as feel good, stop with 2 left'); assert await s.is_visible('text=Each side'); assert await s.is_visible('text=Time (min)'); await s.fill('[aria-label="Time in minutes, set 1"]','20'); await s.press('[aria-label="Time in minutes, set 1"]','Tab'); await s.wait_for_timeout(50); assert (await J(s,'active'))['blocks'][2]['sets'][0]['secs']==1200; await shot(s,'sp8',1300,False)
    await s.fill('[aria-label="Weight, left, set 1"]','12'); await s.fill('[aria-label="Reps, left, set 1"]','10'); await s.wait_for_timeout(50)
    # left and right: one side typed fills in the other, what can't be read isn't logged, and one tap makes it one entry
    right=s.locator('[aria-label="Reps, right, set 1"]'); assert await right.get_attribute('placeholder')=='10' and await s.get_attribute('[aria-label="Weight, right, set 1"]','placeholder')=='12'
    await right.fill('x'); await s.click('[aria-label="Log set 1"] >> nth=0'); await s.wait_for_timeout(50); assert not (await J(s,'active'))['blocks'][0]['sets'][0].get('done'); await right.fill('')
    lr=s.locator('[aria-label="Log left and right separately"]').first; await lr.click(); await s.wait_for_timeout(50); assert not await right.count() and await lr.get_attribute('aria-pressed')=='false'; await lr.click(); await s.wait_for_timeout(550); assert await right.count()
    await s.fill('[aria-label="Weight, left, set 1"]','12'); await s.fill('[aria-label="Reps, left, set 1"]','10'); await s.click('[aria-label="Log set 1"] >> nth=0'); await s.click('[aria-label="Log set 1"] >> nth=2'); await s.click('.live .top >> text=Finish'); await s.click('.menu .btn.main'); await s.wait_for_timeout(80); w=[x for x in (await J(s,'workouts'))['list'] if not x.get('sport')][0]; assert w['end']-w['start']==3000000 and w['blocks'][0]['side'],w; assert await s.is_visible('text=/10 each side/'); await shot(s,'sp9',1300)
    await s.click('text=Change date, time or length'); await s.fill('#wm','65'); await s.click('.foot >> text=Save'); await s.wait_for_timeout(50); assert await s.is_visible('text=65 min')
    # the plan shows time as time, and a lighter day says so
    await s.evaluate("()=>{draftPlan={status:'done',summary:'S',ask:{},days:[{name:'Primer',blocks:[{ex:'Cycling',note:'',rest:0,ss:'',lo:480,hi:600,sets:[{type:'normal',kg:null,reps:600}]},{ex:'Bulgarian Split Squat',note:'Fast',rest:90,ss:'',lo:4,hi:4,load:0.7,sets:[{type:'normal',kg:null,reps:4}]}]}]};go({sheets:[]});openSheet('coach')}"); await s.wait_for_timeout(50); assert await s.is_visible('text=/8 to 10 min, 2:00 rest/'); assert await s.is_visible('text=/4 reps each side, 1:30 rest, about 70% of your usual weight/'); await shot(s,'sp10')
    # cycle notes: off until asked for
    await s.evaluate("go({sheets:[]});openSheet('checkin',{k:today()})"); assert not await s.locator('#per').count(); await s.evaluate("saveSettings({cycle:true})"); await s.click('#per'); await s.fill('#cd1','1'); await shot(s,'sp11',1500); await s.click('text=Save check-in'); await s.wait_for_timeout(50); d=(await J(s,'body'))['days']['2026-12-28']; assert d['period'] and d['cycleDay']==1,d
    await s.evaluate("go({sheets:[]});openSheet('you')"); await shot(s,'sp12',2200); await s.evaluate("go({sheets:[]});openSheet('settings')"); await shot(s,'sp13',2600)
    await s.set_viewport_size(dict(width=320,height=640))
    for q in("'sport'","'logpast'","'past',{view:'train'}","'times',{id:training.list[0].id}","'week'","'you'","'coach'"): await s.evaluate(f"go({{sheets:[]}});openSheet({q})"); await s.wait_for_timeout(60); r=await s.evaluate("(x=>[x.scrollWidth,x.clientWidth])([...document.querySelectorAll('.sheet')].pop())"); assert r[0]<=r[1],(q,r)
    await x.context.close()
    await s.context.close()

    # ---- hard to break: quick double taps, taps as things move, and typed nonsense
    t=await page({'settings':F['settings'],'gear':F['gear'],'workouts':F['workouts']},'train')
    await t.evaluate("startWorkout(null);saveActive({...active,blocks:[newBlock('Plank'),newBlock('Bench Press (Barbell)')]});openSheet('live')"); await t.wait_for_timeout(100)
    await t.evaluate("goTo(active.blocks[1].id)"); await t.wait_for_timeout(100)
    tick=t.locator('[data-block="1"] [aria-label="Log set 1"]'); await t.fill('[data-block="1"] [aria-label="Weight, set 1"]','80'); await t.fill('[data-block="1"] [aria-label="Reps, set 1"]','0')
    await tick.dblclick(); await t.wait_for_timeout(60); x=(await J(t,'active'))['blocks'][1]['sets'][1]; assert x['done'] and x['reps']==0 and x['kg']==80,x # a double tap is one tick, and 0 stays 0
    await t.evaluate("goTo(active.blocks[0].id)"); await t.wait_for_timeout(100)
    box='[data-block="0"] [aria-label$="set 1"] >> nth=0'; secs=t.locator('[data-block="0"] input').first
    await secs.fill('abc'); await secs.press('Tab'); await t.wait_for_timeout(60); assert await t.is_visible('text=Type a time like 45s') and await secs.input_value()=='abc'
    await t.click('[data-block="0"] [aria-label="Log set 1"]'); await t.wait_for_timeout(600); assert not (await J(t,'active'))['blocks'][0]['sets'][0].get('done')
    for typed,n in(('1h',3600),('1h30',5400),('90m',5400),('45s',45),('1:30',90),('1:02:03',3723)):
      await secs.fill(typed); await secs.press('Tab'); await t.wait_for_timeout(60); v=(await J(t,'active'))['blocks'][0]['sets'][0]['secs']; assert v==n,(typed,v)
    # a button that removes something ignores a tap just as it turns up, or just as it arms
    await t.evaluate("goTo(active.blocks[1].id)"); await t.wait_for_timeout(100)
    await t.click('[data-block="1"] .ty >> nth=3'); await t.click('text=Delete set'); assert len((await J(t,'active'))['blocks'][1]['sets'])==4
    await t.wait_for_timeout(700); await t.click('text=Delete set'); await t.wait_for_timeout(60); assert len((await J(t,'active'))['blocks'][1]['sets'])==3
    await t.evaluate("go({sheets:[]});openSheet('live')"); await t.click('.live >> text=Finish'); note=t.locator('[aria-label="Workout note"]'); a=(await note.bounding_box())['height']; await note.fill('one\ntwo\nthree\nfour'); assert (await note.bounding_box())['height']>a+40
    await t.evaluate("discardWorkout();go({sheets:[],tab:'me'});editDay(today(),d=>d.meals.push({id:'dt',time:'12:00',note:'',photos:[],status:'done',name:'Toast',items:[{name:'Toast',quantity:1,basis:'1 slice',source:'manual',per_basis:{energy_kcal:80}}]}));openSheet('meal',{k:today(),id:'dt'})"); await t.wait_for_timeout(700)
    await t.click('text=Delete entry'); await t.click('text=Tap again to confirm'); await t.wait_for_timeout(60); assert len((await J(t,'2026-12-28'))['meals'])==1
    await t.wait_for_timeout(700); await t.click('text=Tap again to confirm'); await t.wait_for_timeout(60); assert not (await J(t,'2026-12-28'))['meals']
    # goals and amounts that can't be right say so beside the box
    await setting(t,'Food'); was=(await J(t,'settings'))['goals']['energy_kcal']
    for typed in('0','-500','99999999'):
      await t.fill('#energy_kcal',typed); await t.press('#energy_kcal','Tab'); await t.wait_for_timeout(60); assert await t.is_visible('text=Not saved') and (await J(t,'settings'))['goals']['energy_kcal']==was,typed
    await setting(t,'Units and widgets'); await t.click('#lbu'); await t.wait_for_timeout(60); assert (await J(t,'settings'))['lb']
    # adding food keeps the list still, repeat taps add more, and what's picked waits until it's saved or cleared
    await t.evaluate("go({sheets:[]});saveSettings({lb:false});openSheet('find',{photos:[]})"); await t.wait_for_timeout(100); plus=t.locator('.found .plus').first; a=await plus.bounding_box(); name=await plus.get_attribute('aria-label')
    for _ in range(3): await t.mouse.click(a['x']+a['width']/2,a['y']+a['height']/2); await t.wait_for_timeout(80)
    b=await plus.bounding_box(); assert abs(a['y']-b['y'])<1 and await plus.get_attribute('aria-label')==name,(a,b)
    assert await t.locator('.basket .f').count()==1; d=(await J(t,'draft'))['new']['items']; assert len(d)==1 and d[0]['quantity']>=3*0.5,d
    await t.evaluate("go({sheets:[],tab:'train'})"); await t.wait_for_timeout(60); await t.evaluate("go({tab:'me'})"); await t.click('text=1 food picked, not saved'); await t.wait_for_timeout(100); assert await t.locator('.basket .f').count()==1; await shot(t,'h1',844,False)
    await t.click('text=Clear these'); await t.wait_for_timeout(100); assert not (await J(t,'draft')) and not await t.locator('.basket').count()
    # the You page shows the latest weigh-in, and an open app rolls over at midnight, within a second or two
    await t.evaluate("go({sheets:[]});editBody(today(),{kg:80.5});openSheet('you')"); await t.wait_for_timeout(100); assert await t.input_value('#pwt')=='80.5'
    await t.evaluate("go({sheets:[],tab:'me'});editDay(today(),d=>d.meals.push({id:'mn',time:'12:00',note:'',photos:[],status:'done',name:'Late toast',items:[{name:'Toast',quantity:1,basis:'1 slice',source:'manual',per_basis:{energy_kcal:80}}]}))"); await t.clock.pause_at('2026-12-28T23:59:30+10:00'); await t.clock.run_for(29000); assert await t.inner_text('h1 .day')=='Monday' and await t.locator('.mrow >> text=Late toast').count(); await t.clock.run_for(2500); assert await t.inner_text('h1 .day')=='Tuesday' and not await t.locator('.mrow >> text=Late toast').count()
    await t.context.close()
    # ---- how you're going, a planned session, a goal under the floor, amounts in the food's units, and another day
    G=sample(); st=json.loads(G['settings']); st.update(aim='lose'); st['goals'].update(energy_kcal=900); G['settings']=json.dumps(st)
    n=await page(G,'me',390); await n.set_viewport_size(dict(width=390,height=844))
    await n.evaluate("saveProfile({...profile,sport:2,sportMins:90}); saveSession({kind:'match',effort:'hard',start:Date.now()+864e5,mins:90}); saveTraining([...training.list,{id:'pl',planned:true,start:Date.now()-864e5,end:Date.now()-864e5+54e5,title:'Football match',type:'sport',from:'forkcast',blocks:[],note:'',sport:{kind:'match',effort:'moderate'}}].sort((a,b)=>a.start-b.start))"); await n.wait_for_timeout(100)
    # one line at a time, the most pressing first, and a dot on the page that has something waiting
    line=lambda k:n.text_content(f'.p{k} .slotrow'); assert await n.locator('.slotrow').count()==2 and 'Your calorie goal is very low' in await line(1) and 'Did you play?' in await line(0) and await n.locator('.pill3 button >> nth=0 >> u').count()
    await n.screenshot(path='test/n01.png'); await n.screenshot(path='test/n02.png',full_page=True)
    await n.click('.pill3 >> text=Train'); await n.wait_for_timeout(500); await n.click('.p0 .slotrow button'); await n.click('.didyou button >> text="Hard"'); await n.wait_for_timeout(60); assert not await n.locator('.didyou').count() and not await n.locator('.sheet').count()
    await n.evaluate("openSheet('week')"); await n.wait_for_timeout(80); assert await n.is_visible("text=How you're going"); await n.screenshot(path='test/n03.png')
    await n.evaluate("go({sheets:[]});openSheet('settings',{at:'goals'})"); await n.wait_for_timeout(150); await n.screenshot(path='test/n04.png'); await n.click('.low >> text=/^Use /'); await n.wait_for_timeout(80)
    g=(await J(n,'settings'))['goals']; assert g['energy_kcal']>=1500 and abs((g['protein_g']*4+g['carbs_g']*4+g['fat_g']*9)/g['energy_kcal']-1)<0.05,g; assert await n.is_visible('text=/Carbs and fat changed/')
    await n.evaluate("go({sheets:[],tab:'eat'})"); await n.wait_for_timeout(500); assert "How you're going" in await line(1),await line(1); await n.click('.p1 .slotrow button'); await n.click('.going >> text=OK'); await n.wait_for_timeout(100); assert not await n.locator('.sheet').count() and 'Match tomorrow' in await line(1),(await n.locator('.sheet').count(),await line(1)); await n.click('.p1 .slotrow button'); await n.wait_for_selector('.sheet >> text=/Build today/')
    await n.evaluate("go({sheets:[],range:'7'});openSheet('food')"); await n.wait_for_timeout(100); assert await n.is_visible('text=/your goal on each day/') and await top(n).locator('.trend b').count()==7; await n.screenshot(path='test/n05.png',full_page=True)
    await n.evaluate("go({sheets:[]});openSheet('find',{q:'yesterday lamb chop',photos:[]})"); await n.wait_for_timeout(100); assert await n.input_value('#fd')=='2026-12-27'
    await n.fill('.find','lamb chop'); await n.click('.found .l >> text=Lamb chop'); await n.click('.portion >> text=2 chops'); assert await n.input_value('[aria-label="How many"]')=='2'
    await n.fill('[aria-label="How many"]','3'); await n.wait_for_timeout(50); assert await n.is_visible('.portion >> text=Add, 616 kcal'), await n.locator('.portion').inner_text()
    await n.click('.portion >> text=/^Add,/'); await n.wait_for_timeout(60); assert await n.is_visible('.basket >> text=/3 chops \\(195 g\\)/'); await n.click('.basket [aria-label="More"]'); await n.wait_for_timeout(60); assert await n.is_visible('.basket >> text=/4 chops \\(260 g\\)/')
    await n.locator('.basket').scroll_into_view_if_needed(); await n.screenshot(path='test/n06.png'); await n.click('.foot >> text=/^Save/'); await n.wait_for_timeout(80)
    y=await J(n,'2026-12-27'); m=next(x for x in y['meals'] if 'chop' in x['name'].lower())
    await n.evaluate(f"openMeal('2026-12-27','{m['id']}')"); await n.wait_for_timeout(80); assert await n.input_value('[aria-label="How many"]')=='4'; await n.screenshot(path='test/n07.png')
    await n.fill('#md','2026-12-26'); await n.wait_for_timeout(80); assert any(x['id']==m['id'] for x in (await J(n,'2026-12-26'))['meals'])
    await n.evaluate("go({sheets:[]});openSheet('checkin',{k:today()})"); await n.fill('#ck','2026-12-27'); await n.wait_for_timeout(80); assert await n.is_visible('text=Check-in, Yesterday'); await n.screenshot(path='test/n08.png')
    await n.evaluate("go({sheets:[]});openSheet('you')"); await n.wait_for_timeout(80); assert await n.is_visible('text=/Protein is about/'); await n.locator('.why').last.scroll_into_view_if_needed(); await n.screenshot(path='test/n09.png')
    await n.context.close()

    # ---- the tick logs what the boxes say, without leaving the box
    B='Overhead Press (Barbell)'; DB='Lateral Raise (Dumbbell)'
    m=await page({'settings':json.dumps(dict(notice=1,rpe=True,autoRest=False)),'profile':F['profile']},'train')
    assert await m.is_visible('text=Import from another app')
    await m.evaluate("([B,D])=>{for(const n of [B,D])addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));startWorkout(null);saveActive({...active,blocks:[newBlock(B),newBlock(D)]});openSheet('live')}",[B,DB]); await m.wait_for_timeout(150)
    assert await m.is_visible('text=/Start with 5 minutes easy/')
    tk=m.locator('[data-block="0"] [aria-label="Log set 1"]'); kg=m.locator('[data-block="0"] [aria-label="Weight, set 1"]'); reps=m.locator('[data-block="0"] [aria-label="Reps, set 1"]')
    await kg.click(); await m.keyboard.type('52.5'); assert await kg.input_value()=='52.5' and await kg.evaluate('e=>e===document.activeElement') and not await m.locator('.logbar').count()
    said=await reps.get_attribute('placeholder'); await tk.click(); await m.wait_for_timeout(100); x=(await J(m,'active'))['blocks'][0]['sets'][0]; assert x['done'] and x['reps']==int(said) and x['kg']==52.5,(said,x)
    # reps changed on a logged set are already saved, box still focused
    await reps.click(); await m.keyboard.press('Control+A'); await m.keyboard.type('11'); x=(await J(m,'active'))['blocks'][0]['sets'][0]; assert x['reps']==11 and x['done'],x
    await m.click('[data-block="0"] [aria-label="RPE 7"]'); await m.wait_for_timeout(60); assert await m.is_visible('text=/Definitely 3 more/'); await m.click('[data-block="0"] [aria-label="RPE 8.5"]'); await m.wait_for_timeout(60); assert (await J(m,'active'))['blocks'][0]['sets'][0]['rpe']==8.5
    await m.set_viewport_size(dict(width=390,height=844)); await m.screenshot(path='test/coach-log.png')
    await m.click('.small .l'); await m.wait_for_timeout(100); assert await m.is_visible('text=kg each hand') and await m.is_visible('text=/Try .* kg each hand/')
    # a warm-up ramp in one tap, and skipped in one
    await m.evaluate("saveActive({...active,blocks:[newBlock('Overhead Press (Barbell)'),active.blocks[1]]});goTo(active.blocks[0].id)"); await m.wait_for_timeout(100); await kg.click(); await m.keyboard.type('152.5')
    await m.click('text=/^Add warm-up: 60 × 8, 100 × 5, 130 × 2 kg/'); await m.wait_for_timeout(100); s=(await J(m,'active'))['blocks'][0]['sets']; assert [(x['type'],x['kg']) for x in s[:3]]==[('warmup',60),('warmup',100),('warmup',130)],s
    await m.screenshot(path='test/coach-ramp.png'); await m.click('text=Skip warm-ups'); await m.wait_for_timeout(100); assert all(x['type']!='warmup' for x in (await J(m,'active'))['blocks'][0]['sets'])
    # replacing searches the library, similar movements first
    await m.evaluate("saveActive({...active,blocks:[newBlock('Lateral Raise (Dumbbell)')]});openSheet('exercises',{one:true,like:'Incline Bench Press (Barbell)',pick:([n])=>saveActive({...active,blocks:[newBlock(n)]})})"); await m.wait_for_timeout(150)
    await m.screenshot(path='test/coach-replace.png'); await m.fill('[aria-label="Search all exercises"]','incline'); await m.wait_for_timeout(80); assert await m.locator('.sheet').last.locator('.ex >> text=Incline Bench Press (Dumbbell)').count()
    await m.locator('.sheet').last.locator('.ex >> text=Incline Bench Press (Dumbbell)').click(); await m.wait_for_timeout(100); assert (await J(m,'active'))['blocks'][0]['ex']=='Incline Bench Press (Dumbbell)'
    # a walk, with any number of minutes, before the workout it would overlap
    await m.evaluate("discardWorkout();saveTraining([{id:'g',start:Date.now()-40*6e4,end:Date.now()-2*6e4,title:'Gym',from:'forkcast',type:'strength',blocks:[]}]);go({sheets:[]});openSheet('sport')"); await m.wait_for_timeout(100)
    await m.click('.pill >> text="Walk"'); await m.fill('#wm','35'); await m.click('.pill >> text="Easy"'); await m.wait_for_timeout(80); await m.screenshot(path='test/coach-walk.png',full_page=True); assert await m.is_visible('text=/Set just before your gym/'); await m.click('.foot .btn.main'); await m.wait_for_timeout(100)
    w=[x for x in (await J(m,'workouts'))['list'] if x.get('sport')][0]; g0=[x for x in (await J(m,'workouts'))['list'] if x['id']=='g'][0]; assert w['end']<=g0['start'] and w['end']-w['start']==35*60000 and w['title']=='Walk',w
    await m.context.close()
    print('errors',E)
try: asyncio.run(main())
except BaseException as e:
  import traceback; print('PAGE',ERR[-4:]); traceback.print_exc(); sys.exit(1)
