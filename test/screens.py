import asyncio,json,re
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
import random; random.seed(4); ERR=[]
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
    F={'settings':json.dumps(dict(goals=dict(energy_kcal=2800,protein_g=150,carbs_g=330,fat_g=85,fibre_g=30,sodium_mg=2300),start='07:00',end='21:00',kj=False,search=True,model='claude-haiku-5-5'))}
    import datetime
    foods=[('Weet-Bix with milk','08:00',420,18,60,9,7),('Chicken wrap','12:30',610,42,58,20,5),('Protein shake','16:00',240,32,14,5,1),('Beef stir fry with rice','19:00',820,48,95,24,6)]
    for i in range(1,45):
      if i in(6,17,18): continue
      d=(datetime.date(2026,12,28)-datetime.timedelta(i)); k=d.isoformat(); ms=[]
      for n,t,*v in foods:
        s=random.uniform(.7,1.25)*(1.25 if d.weekday()>4 else 1)
        ms.append(dict(id=f'{i}{n}',time=t,note='I ate this',photos=['a'],status='done',name=n,items=[dict(name=n,basis='1 serve',quantity=round(s,2),how_worked_out='',source='label',source_detail='',confidence='high',per_basis=dict(energy_kcal=v[0],protein_g=v[1],carbs_g=v[2],fat_g=v[3],fibre_g=v[4],sugar_g=8,saturated_fat_g=3,sodium_mg=520))]))
      F[k]=json.dumps(dict(date=k,meals=ms,**({'creatine':5} if i not in(4,11) else {})))
    F['weight']=json.dumps(dict(entries={(datetime.date(2026,12,28)-datetime.timedelta(i)).isoformat():round(81.4-i*.3/7+random.uniform(-.4,.4),1) for i in range(1,40,2)}))
    F['profile']=json.dumps(dict(sex='m',age=24,height=178,weight=81,approx=False,day='mix',sessions=4,aim='gain',fat=dict(pct=17,method='tape'),tape=dict(neck=38,waist=86),fatLog={'2026-11-02':dict(pct=18.1,method='tape'),'2026-12-01':dict(pct=17,method='tape')}))
    big=json.loads(F['2026-12-27']); big['meals'][3]['items'][0]['quantity']=3; F['2026-12-27']=json.dumps(big)
    for k in('24','25'): x=json.loads(F['2026-12-'+k]); x['meals'][3]['items'][0]['quantity']=2; F['2026-12-'+k]=json.dumps(x)
    W=[]
    for i in range(1,40,3):
      t=int(datetime.datetime(2026,12,28,7,30).timestamp()*1000)-i*86400000; W.append(dict(id=f'w{i}',start=t,end=t+3300000,title='Push',type='strength',learn=True,**{'from':'hevy'},sets=[dict(ex='Bench Press (Barbell)',kg=40,reps=10,warm=True)]+[dict(ex='Bench Press (Barbell)',kg=82.5-i//6*2.5,reps=8,warm=False)]*3+[dict(ex='Triceps Rope Pushdown',kg=25,reps=12,warm=False)]*3+[dict(ex='Plank',kg=None,reps=None,secs=60,warm=False)]))
    F['workouts']=json.dumps(dict(list=sorted(W,key=lambda w:w['start'])))
    G0=lambda name,m,e,**k:dict(id=name[:9],name=name,type=name,kind='w',equip=e,gym=None,photo=None,brand='',model='',start=m,step=2.5,added=1790000000000,by='text',**k)
    F['gear']=json.dumps(dict(since=1790000000000,gyms=[],gym=None,pending=[],list=[G0('Bench Press (Barbell)',dict(Chest=.625,Triceps=.187,Shoulders=.187),'Barbell'),G0('Bicep Curl (Dumbbell)',dict(Biceps=.77,Forearms=.23),'Dumbbell'),G0('Triceps Rope Pushdown',dict(Triceps=1),'Cable'),G0('Squat (Barbell)',dict(Quads=.625,Glutes=.187,**{'Lower back':.187}),'Barbell')]))
    async def shot(g,n,h=None,full=True):
      if h: await g.set_viewport_size(dict(width=384,height=h))
      await g.wait_for_timeout(80); await g.screenshot(path=f'test/{n}.png',full_page=full)
      if h: await g.set_viewport_size(dict(width=384,height=760))
    J=lambda g,k: g.evaluate(f"JSON.parse(F['{k}'])")
    top=lambda g:g.locator('.sheet').last
    async def answer(g,o,n=-1):
      c=await g.evaluate(f'calls.filter(c=>c[1]&&c[1].url).at({n})'); await g.evaluate('([i,r])=>onApi(i,200,r)',[c[0],json.dumps(o if 'content' in o else dict(stop_reason='end_turn',content=[dict(type='text',text=json.dumps(o))]))]); await g.wait_for_timeout(100); return c

    # ---- today: upgrade, check-in, carry-over
    g=await page(F,'me'); await shot(g,'s01'); assert await g.is_visible('text=Start'); assert await g.is_visible('text=/less today/')
    await g.click('.rng'); assert await top(g).locator('text=/after a big day yesterday/').is_visible(); await shot(g,'s02',1500); assert await g.evaluate('onBack()')
    await g.click('.morning'); await g.fill('#kg','812'); assert await g.is_disabled('text=Save check-in'); await g.fill('#kg','81,4'); await g.click('[aria-label="More sleep"]'); await g.click('.feel >> text=Good'); await g.click('text=A little')
    await shot(g,'s03',900,False); await g.click('.part >> text=Body fat'); await g.click('text=Tape measure'); await g.fill('#pn','38.5'); await g.fill('#pw','85'); await g.wait_for_timeout(50); assert await g.is_visible('text=/About 1\\d/'); await shot(g,'s04',1900)
    await g.click('text=Save check-in'); await g.wait_for_timeout(50); b=(await J(g,'body'))['days']['2026-12-28']; assert b['kg']==81.4 and b['sleep']==7.5 and b['energy']==4 and b['soreness']==2 and b['fat']['method']=='tape' and b['tape']=={'neck':38.5,'waist':85},b
    assert not await g.locator('.morning').count(); assert await g.locator('.tile >> text=Body').count()

    # ---- meal story
    await g.evaluate("queue=[{photos:['b','a'],note:'three servings and my creatine',at:Date.now()-6*36e5}];onQueue()"); await g.wait_for_timeout(50)
    rep=json.loads(reply([it('Weet-Bix',3,'1 serving (30 g)',107,3.7,20,.4),it('Full cream milk',1,'250 ml',160,8.3,12,8.8,src='web',how='A cup, going by the bowl')],'Weet-Bix with Cold Milk',2)); o=json.loads(rep['content'][0]['text']); o.update(description='Three serves of Weet-Bix with a cup of full cream milk',creatine_g=5,could_hide_fat=True,photos_show=['Nutrition panel, Weet-Bix','Bowl of cereal with milk']); o['items'][0]['source_photo']=1; o['items'][1]['source_url']='https://www.woolworths.com.au/milk'; o['items'][1]['sodium_mg']=None; rep['content'][0]['text']=json.dumps(o)
    rep['content']=[dict(type='server_tool_use',input=dict(query='full cream milk nutrition per 250 ml')),dict(type='web_search_tool_result',content=[dict(url='https://www.woolworths.com.au/milk',title='Full Cream Milk 2L | Woolworths'),dict(url='https://www.calorieking.com/x',title='Milk')])]+rep['content']
    await answer(g,rep); assert await g.is_visible('text=5 g taken'); await g.click('.fatask >> text=None'); await g.click('.posthead >> text=Weet-Bix with Cold Milk'); await g.wait_for_timeout(50)
    for t in ('Nutrition panel, Weet-Bix','Read from the label','See the label photo','Found on the web','Full Cream Milk 2L','A cup, going by the bowl','full cream milk nutrition per 250 ml','/Haiku, Today/'): assert await top(g).locator(f'text={t}').count(),t
    await shot(g,'s05',2300); await g.click('text=See the label photo'); await g.wait_for_timeout(50); assert await g.locator('.sheet').count()==2; await g.evaluate('onBack()'); await g.wait_for_timeout(50); assert await g.locator('.sheet').count()==1
    await g.click('text=See and fix all numbers >> nth=0'); await g.wait_for_timeout(50); await shot(g,'s06',1500); await g.fill('[id$="0-sugar_g"]','6'); await g.press('[id$="0-sugar_g"]','Enter'); await g.wait_for_timeout(50); assert (await J(g,'2026-12-28'))['meals'][0]['items'][0]['per_basis']['sugar_g']==6; await g.evaluate('onBack()')

    # ---- suggestion to the add screen
    await g.evaluate("queue=[{photos:['a'],note:'',ask:true,at:Date.now()}];onQueue()"); await g.wait_for_timeout(50)
    await answer(g,dict(summary='You mostly need protein.',foods_seen=['eggs'],problem='',ideas=[dict(title=t,portions=['200 g Greek yoghurt','1 banana'],how='Mix.',why='Quick.',to_buy=[],energy_kcal=480,protein_g=30,carbs_g=45,fat_g=18,fibre_g=5) for t in('Banana Yoghurt Bowl','Egg Rice')]))
    await g.click('text=I ate this >> nth=0'); c=await g.evaluate('calls.at(-1)'); assert c[0]=='compose' and c[1]=='Banana Yoghurt Bowl'; await g.evaluate("t=>{queue=[{photos:[],note:'',at:Date.now(),tag:t}];onQueue()}",c[3]); await g.wait_for_timeout(50); assert len((await J(g,'2026-12-28'))['meals'])==2; await g.evaluate('onBack()')

    # ---- a workout
    await g.evaluate("go({tab:'train'})"); await g.wait_for_timeout(50); await shot(g,'s07'); await g.click('text=Start an empty workout'); await g.click('text=Add exercises'); await g.wait_for_timeout(50); await g.click('.ex >> text=Bench Press (Barbell)'); await shot(g,'s08',None,False); await g.click('.ex >> text=Bicep Curl (Dumbbell)'); await g.click('text=Add 2 exercises'); await g.wait_for_timeout(50)
    assert await g.locator('.block').count()==2; assert await g.input_value('.set input >> nth=0')==''; assert await g.get_attribute('.set input >> nth=2','placeholder')in('80','82.5','85')
    await g.click('[aria-label="Log set 1"] >> nth=0'); await g.fill('[aria-label="Weight, set 2"] >> nth=0','85'); await g.fill('[aria-label="Reps, set 2"] >> nth=0','8'); await g.click('[aria-label="Log set 2"] >> nth=0'); await g.wait_for_timeout(80); a=await J(g,'active'); assert a['blocks'][0]['sets'][0]['kg']==40 and a['blocks'][0]['sets'][1]['kg']==85 and a['blocks'][0]['sets'][1]['reps']==8,a['blocks'][0]
    assert await g.is_visible('.restbar'); assert await g.is_visible('text=/First time here/')
    await g.click('text=Workout settings'); await g.click('#rpe'); await g.wait_for_timeout(50); await g.evaluate('onBack()'); await g.wait_for_timeout(50); assert await g.locator('.set select').count()==7; await g.select_option('[aria-label="RPE, set 2"] >> nth=0','8.5'); await g.wait_for_timeout(50); await shot(g,'s09',1000,False)
    await g.click('.ty >> nth=2'); await g.wait_for_timeout(50); await shot(g,'s10',None,False); await g.click('text=Drop set'); await g.wait_for_timeout(50); assert (await J(g,'active'))['blocks'][0]['sets'][2]['type']=='drop'
    await g.click('[aria-label^="Options for Bench"]'); await g.click('text=Superset with'); await g.wait_for_timeout(50); a=await J(g,'active'); assert [b['ss'] for b in a['blocks']]==['A','A']
    await g.click('[aria-label^="Options for Bench"]'); await g.click('text=Plate calculator'); await g.wait_for_timeout(50); await shot(g,'s11',None,False); await g.evaluate('onBack()')
    await g.click('[aria-label=Minimise]'); await g.wait_for_timeout(50); assert await g.is_visible('.livebar'); await g.evaluate("onTab('me')"); await g.wait_for_timeout(50); await shot(g,'s12',None,False)
    await g.evaluate("logs=[{at:Date.now(),said:'70 x 10'}];onLogged()"); a=await J(g,'active'); assert a['blocks'][1]['sets'][0]['kg']==70,a['blocks'][1]
    await g.evaluate('onWorkoutOpen()'); await g.wait_for_timeout(50); await g.click('.live >> text=Finish'); await g.wait_for_timeout(50); await shot(g,'s13',None,False); await g.click('.menu .btn.main'); await g.wait_for_timeout(80); assert await g.is_visible('text=/New records on 1 exercise/'); await g.click('text=Take a photo to finish'); c=await g.evaluate('calls.at(-1)'); assert c[0]=='compose' and c[5]=='Save'; await g.evaluate("t=>{onTab('me');queue=[{photos:['a','b'],note:'Felt strong',at:Date.now(),tag:t}];onQueue()}",c[3]); await g.wait_for_timeout(80); assert await top(g).locator('.photos img').count()==2 and await g.is_visible('text=Felt strong'); await g.click('.photos img >> nth=1'); await g.click('text=Remove photo'); await g.click('text=Tap again to confirm'); await g.wait_for_timeout(50); assert (await J(g,'workouts'))['list'][-1]['photos']==['a']; assert await g.is_visible('text=/New records on 1 exercise/'); assert await g.is_visible('text=RPE 8.5'); await shot(g,'s14',1500)
    w=(await J(g,'workouts'))['list'][-1]; assert [len(b['sets']) for b in w['blocks']]==[2,1]; assert w['blocks'][0]['sets'][1]['sug']['kg']>0
    await g.click('text=Save as a routine'); await g.wait_for_timeout(50); await g.click('text=How did this session go?'); await answer(g,dict(verdict='Good session, bench is up.',points=['85 kg x 8 beats your last three.'],next_time=[dict(exercise='Bench Press (Barbell)',advice='Stay at 85 kg and aim for 9.')])); assert await g.is_visible('text=Stay at 85 kg'); await g.click('.exl >> nth=0'); await g.wait_for_timeout(50); await shot(g,'s15',1100)
    await g.evaluate("go({tab:'train',sheets:[]})"); await g.wait_for_timeout(50); assert await g.is_visible('.routine'); await g.click('.routine .l'); await g.click('[aria-label^="Options for Bench"]'); await g.wait_for_timeout(50); await shot(g,'s16',900); await g.evaluate('onBack()')
    await g.click('text=Make me a plan'); await g.wait_for_timeout(50); await shot(g,'s17',1200); await g.click('text=Make my plan'); await answer(g,dict(summary='Three full-body days.',days=[dict(name='Full body A',exercises=[dict(name='Squat (Barbell)',sets=3,reps_low=6,reps_high=10,rest_seconds=150,superset_with_next=False,note='Brace first')])])); await shot(g,'s18'); await g.click('text=Save 1 routine'); await g.wait_for_timeout(50); assert await g.locator('.routine').count()==2
    await g.click('[aria-label="Start Full body A"]'); await g.wait_for_timeout(50); assert 5<=int(await g.get_attribute('.set input >> nth=1','placeholder'))<=10; await g.click('text=Discard workout'); await g.click('text=Tap again to confirm'); await g.wait_for_timeout(50); assert await g.evaluate('F.active')=='null' and await g.evaluate('wo')==''

    # ---- feed, progress, ask
    await g.evaluate("go({tab:'me',sheets:[]})"); await g.wait_for_timeout(100); assert await g.locator('.post >> text=Evening workout').count()+await g.locator('.post >> text=Afternoon workout').count(); await shot(g,'s19',1500,False); await g.click('.pills >> text=Workouts'); await g.wait_for_timeout(50); assert await g.locator('.swipe').count()==1; await g.click('.pills >> text=Photos'); await g.wait_for_timeout(50); assert await g.locator('.grid img').count()
    await g.evaluate("openSheet('food')"); await shot(g,'s20'); await g.click('text=30 days'); await g.click('.lk >> text=Protein'); await g.wait_for_timeout(50); await g.click('.trend button >> nth=20'); await shot(g,'s21'); await g.evaluate("go({sheets:[]});openSheet('training')"); await shot(g,'s22'); await g.evaluate("go({sheets:[]});openSheet('body')"); await shot(g,'s23'); await g.click('.plot >> nth=0'); await g.wait_for_timeout(50); assert not await g.locator('text=Tap the chart').nth(2).count()
    await g.evaluate("go({sheets:[]});onAgain()"); await g.wait_for_timeout(50); await shot(g,'ag1',900,False); n0=len((await J(g,'2026-12-28'))['meals']); await g.click('.again button >> nth=0'); await g.wait_for_timeout(50); assert await g.is_visible('text=Logged') and len((await J(g,'2026-12-28'))['meals'])==n0+1; await g.click('.undo button'); await g.wait_for_timeout(50); assert len((await J(g,'2026-12-28'))['meals'])==n0; await g.click('[aria-label="Ask about your data"]'); await g.click('text=Which lifts have stalled?'); await answer(g,dict(answer='None. Bench is up 5%.',points=['82.5 to 85 kg'],caution='Only 13 sessions.')); assert await g.is_visible('text=Bench is up 5%'); await shot(g,'s24',None,False)

    # ---- settings, AI services, export
    await g.evaluate("go({sheets:[]});openSheet('settings')"); await g.wait_for_timeout(50); await shot(g,'s25',3300); await g.click('text=Export to Excel'); c=await g.evaluate('calls.at(-1)'); assert c[1].endswith('.xlsx') and c[3].startswith('UEsD')
    await top(g).locator('.lk').first.click(); await g.wait_for_timeout(50); await shot(g,'s26'); await g.click('.choice >> text=OpenAI >> nth=0'); await g.fill('[aria-label="API key"]','nope'); await g.click('text=Connect'); assert await g.is_visible('text=OpenAI keys start with sk-'); await g.fill('[aria-label="API key"]','sk-abc'); await g.click('text=Connect'); await g.wait_for_timeout(50); assert ['setKey','openai','https://api.openai.com'] in await g.evaluate('calls')
    c=await g.evaluate('calls.at(-1)'); assert c[1]['url']=='https://api.openai.com/v1/models' and c[1]['method']=='GET'; await g.evaluate('([i,r])=>onApi(i,200,r)',[c[0],json.dumps(dict(data=[dict(id='gpt-6-astra'),dict(id='gpt-6-mini')]))]); await g.wait_for_timeout(50); await g.click('text=Photos and food ideas'); await g.wait_for_timeout(50); await g.click('text=gpt-6-mini'); await g.wait_for_timeout(50); await shot(g,'s27'); await g.click('text=Use OpenAI'); await g.wait_for_timeout(50); s=await J(g,'settings'); assert s['endpoint']=='openai' and s['endpoints']['openai']['model']=='gpt-6-mini' and 'sk-abc' not in json.dumps(await g.evaluate('F'))
    await g.evaluate('onBack()'); await g.click('text=OpenAI-compatible'); await g.fill('#su','http://evil.com/v1'); await g.click('text=Connect'); assert await g.is_visible('text=/Use https unless/'); await g.fill('#su','192.168.1.20:11434/v1'); await g.click('text=Connect'); await g.wait_for_timeout(50); s=await J(g,'settings'); own=[k for k in s['endpoints'] if k.startswith('own-')][0]; assert s['endpoints'][own]['url']=='http://192.168.1.20:11434/v1' and s['endpoints'][own]['keyless']; await shot(g,'s28',900)

    # ---- blank start: snap a sticker mid-workout, type an exercise, answer how hard it was
    x=await page({'settings':F['settings'],'profile':F['profile'],'routines':json.dumps(dict(list=[dict(id='r',name='Old push',blocks=[])]))},'train'); assert not await x.locator('.routine').count(); await shot(x,'g1')
    await x.click('text=Start an empty workout'); await x.click('text=Add exercises'); await x.wait_for_timeout(50); await shot(x,'g2'); await x.click("text=Photograph a machine's sticker"); c=await x.evaluate('calls.at(-1)'); assert c[0]=='compose' and c[5]=='Next',c
    await x.evaluate("t=>{onTab('me');queue=[{photos:['a'],note:'',at:Date.now(),tag:t}];onQueue()}",c[3]); await x.wait_for_timeout(80); assert await x.is_visible('text=Reading the sticker')
    await answer(x,dict(clear=True,name='Leg Extension',brand='Matrix',model='G3',library='Leg Extension (Machine)',equipment='Machine',logged_as='weight and reps',main_muscles=['Quads'],helping_muscles=[],weight_step_kg=5)); assert await x.is_visible('text=/Recognised as Leg Extension/'); await x.fill('#gg','Goodlife'); await shot(x,'g3',900)
    await x.click('text=Change the muscles or type'); await x.click('.pill >> text=Core'); await x.click('.pill >> text=Core'); await x.wait_for_timeout(50); await shot(x,'g4',1500); await x.click('text=Add to workout'); await x.wait_for_timeout(80); assert await x.locator('.live .block').count()==1; g0=(await J(x,'gear'))['list'][0]; assert g0['photo']=='a' and g0['start']=={'Quads':.769,'Core':.231},g0
    await x.click('text=Add exercises'); await x.click('text=Type an exercise'); await x.fill('[aria-label=Exercise]','incline db pres'); await x.wait_for_timeout(50); await shot(x,'g5'); await x.click('.sheet >> nth=-1 >> .ex >> nth=0'); await x.wait_for_timeout(50); assert not await x.locator('#gg').count(); await x.click('.sheet >> nth=-1 >> .btn.main'); await x.wait_for_timeout(50); await x.click('text=Add 1 exercise'); await x.wait_for_timeout(50); assert await x.locator('.live .block').count()==2
    await x.click('[aria-label="Log set 1"] >> nth=0'); await x.wait_for_timeout(50); assert await x.is_visible('text=How many more could you have done?'); await shot(x,'g6',1100,False); before=await x.inner_text('.adv >> nth=0 >> b'); await x.click('.left >> text="0"'); await x.wait_for_timeout(50); assert not await x.locator('.left').count(); assert await x.inner_text('.adv >> nth=0 >> b')!=before
    await x.click('.live .block header .l >> nth=0'); await x.wait_for_timeout(50); await shot(x,'g7',1300); await x.click('.sheet >> nth=-1 >> .tb'); await x.fill('#gn','Leg ext'); await x.click('.sheet >> nth=-1 >> .btn.main'); await x.wait_for_timeout(80); assert (await J(x,'active'))['blocks'][0]['ex']=='Leg ext'
    # typing something unknown, with no AI service, is set up by hand
    y=await page({'settings':F['settings']},'train',key='false'); await y.click('text=My equipment'); await y.click('text=Type an exercise'); await y.fill('[aria-label=Exercise]','zercher carry thing'); await y.click('text=Set it up yourself'); await y.wait_for_timeout(50); assert await y.is_visible('text=Pick at least one main muscle'); await y.click('.pill >> text=Core'); await y.click('.sheet >> nth=-1 >> .btn.main'); await y.wait_for_timeout(50); assert (await J(y,'gear'))['list'][0]['name']=='zercher carry thing'
    # importing from another app: the unit is asked for, then you choose
    i=await page({'settings':F['settings']},'me'); await i.click('.tile >> text=Training'); await i.click('text=Import from Hevy or another app'); await i.evaluate("onImport('date;exercise;load;reps\\n01/12/2026;Bench Press;60;8\\n03/12/2026;Lat Pulldown;50;10')"); await i.wait_for_timeout(50); assert await i.is_visible('text=Working out what each column means')
    await answer(i,dict(has_sets=True,app='GymX',date='date',time=None,end=None,workout=None,exercise='exercise',weight='load',weight_unit_column=None,weight_unit='unknown',reps='reps',sets=None,rpe=None,reps_left=None,seconds=None,distance=None,distance_unit='unknown',set_type=None,day_first=True)); await i.click('text=Kilograms'); await i.wait_for_timeout(50); await shot(i,'g8',1100); await i.click('text=Learn from these'); await i.wait_for_timeout(150); assert len((await J(i,'gear'))['list'])==2; assert (await J(i,'workouts'))['list'][0]['learn']; await shot(i,'g9',1800)
    for z in(x,): await z.set_viewport_size(dict(width=320,height=640))
    async def fit2(x,n):
      r=await x.evaluate("()=>{const s=[...document.querySelectorAll('.sheet')].pop()||document.documentElement;return [s.scrollWidth,s.clientWidth]}"); assert r[0]<=r[1],(n,r)
    for q in("'muscles'","'live'","'exercises'","'newgear'","'import'","'exercise',{name:'Leg ext'}","'editgear',{id:gear.list[0].id}"): await x.evaluate(f"go({{sheets:[]}});openSheet({q})"); await x.wait_for_timeout(60); await fit2(x,q)

    # ---- the radar stays readable with one huge value, and the muscle viewer
    r=await page(F,'me'); await r.wait_for_timeout(100)
    await r.evaluate("()=>{const v={kcal:.28,protein:.5,carbs:.01,fat:.61,fibre:0,sugar:.02,satfat:.12,sodium:.39,creatine:3},ks=Object.keys(v),el=document.createElement('div');el.id='rt';el.className='card';document.querySelector('main').prepend(el);const rows=ks.map((k,i)=>({n:{k,name:['Calories','Protein','Carbs','Fat','Fibre','Sugar','Sat fat','Sodium','Creatine'][i],kind:k==='creatine'?'reach':'x'},pct:v[k]}));render(html`<${Radar} rows=${rows} prev=${[]} names=${['Eaten so far']} frac=${.39}/>`,el)}")
    q=await r.evaluate("()=>[...document.querySelectorAll('#rt circle')].map(c=>Math.hypot(c.getAttribute('cx')-170,c.getAttribute('cy')-158))"); assert q[0]>35 and q[3]>q[1]>q[0]>q[6]>q[5]>q[4]==0 and abs(q[8]-106)<.5,q
    await r.locator('#rt').screenshot(path=R+'/test/r1.png')
    await r.evaluate("()=>{const el=document.getElementById('rt'),mk=a=>a.map((p,i)=>({n:{k:'x'+i,name:'N'+i,kind:i%2?'cap':'reach'},pct:p}));render(html`<${Radar} rows=${mk([.9,1.1,.8,1.3,.6,.95])} prev=${mk([.7,.9,1,1.1,.5,.8])} names=${['Last 7 days','Before']} frac=${null}/>`,el)}"); await r.locator('#rt').screenshot(path=R+'/test/r2.png'); await r.evaluate("()=>document.getElementById('rt').remove()")
    await r.click('.tile >> text=Muscles'); await r.wait_for_timeout(100); assert await r.locator('.sheet .bodies figure').count()==2; await shot(r,'mu1',1500)
    await r.click('[aria-label="Chest, front"] >> path >> nth=0'); await r.wait_for_timeout(50); assert await r.is_visible('text=Exercises that use it') and await r.get_attribute('[aria-label="Chest, front"]','aria-pressed')=='true'; await shot(r,'mu2',1200)
    await r.click('text=All muscles'); await r.click('.seg >> text=Last trained'); await r.wait_for_timeout(50); await shot(r,'mu3',1200); await r.click('.seg >> text=Strength'); await r.wait_for_timeout(50); await shot(r,'mu4',1200)
    u=await page({'settings':F['settings']},'me'); await u.click('.tile >> text=Muscles'); await u.click('.seg >> text=Strength'); await u.wait_for_timeout(50); assert await u.is_visible('text=/4 workouts to go/'); await u.click('[aria-label="Glutes, back"] >> path >> nth=0'); await u.wait_for_timeout(50); assert await u.is_visible('text=Nothing in your equipment trains this yet.')

    # ---- which gym
    k=await page({'settings':F['settings']},'train'); await k.click('text=Start an empty workout'); await k.click('text=Set your gym'); await k.wait_for_timeout(50); assert not await k.evaluate("calls.some(c=>c[0]==='locate')")
    await k.check('#loc'); assert await k.evaluate("calls.some(c=>c[0]==='locate')"); assert await k.is_visible('text=Finding where you are'); await k.evaluate("onPlace('ok','{\"lat\":-27.47,\"lon\":153.02,\"acc\":15}')"); await k.fill('[aria-label="New gym"]','Goodlife'); await k.click('.gadd .btn'); await k.wait_for_timeout(50); assert await k.is_visible('text=Recognised by location'); await shot(k,'gy1',900)
    await k.click('[aria-label="Edit Goodlife"]'); await k.wait_for_timeout(50); await shot(k,'gy2',800); await k.evaluate("history.length;closeSheet(2)"); await k.wait_for_timeout(50); assert await k.is_visible('text=At Goodlife'); await shot(k,'gy3',600)
    await k.set_viewport_size(dict(width=320,height=640))
    for q in("'gyms'","'gym',{id:gear.gyms[0].id}","'live'"): await k.evaluate(f"go({{sheets:[]}});openSheet({q})"); await k.wait_for_timeout(60); await fit2(k,q)

    # ---- the gym box when adding a machine: a button to locate, then it fills itself in
    v=await page({'settings':F['settings']},'train'); await v.click('text=Start an empty workout'); add="openSheet('newgear',{});"
    async def machine():
      await v.evaluate("openSheet('newgear',{})"); await v.fill('[aria-label=Exercise] >> nth=-1','seated row machine'); await v.click('.sheet >> nth=-1 >> .ex >> nth=0'); await v.wait_for_timeout(60)
    await machine(); await v.click('text=Use my location'); assert await v.evaluate("calls.filter(c=>c[0]==='locate').length")==1; await v.evaluate("onPlace('ok','{\"lat\":-27.47,\"lon\":153.02,\"acc\":15}')"); await v.wait_for_timeout(50); await shot(v,'gy4',1000); await v.fill('#gg','Goodlife'); await v.click('.sheet >> nth=-1 >> .btn.main'); await v.wait_for_timeout(60)
    assert (await J(v,'gear'))['gyms'][0]['spot']; assert await v.is_visible('text=At Goodlife'); await machine(); assert await v.input_value('#gg')=='Goodlife' and not await v.is_visible('text=Use my location')
    await v.fill('#gg',''); await v.wait_for_timeout(50); assert await v.input_value('#gg')==''

    # ---- training goal, rep ranges and what next
    o=await page(F,'train'); await o.evaluate("()=>{for(const n of ['Shoulder Press (Machine Plates)','Lateral Raise (Dumbbell)','Lat Pulldown (Cable)','Leg Press (Machine)'])addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));if(active)discardWorkout();startWorkout(null);saveActive({...active,blocks:[newBlock('Bench Press (Barbell)')]});go({sheets:[]});openSheet('live')}"); await o.wait_for_timeout(80)
    assert await o.is_visible('.rr >> text=/reps/'); await shot(o,'rp1',900); await o.click('.rr button >> nth=0'); await o.wait_for_timeout(50); assert await o.is_visible('text=/Within what the research/'); await o.click('.sheet >> nth=-1 >> .pill >> text="4 to 6"'); await o.click('[aria-label="Lower from"]'); await o.wait_for_timeout(50); assert await o.is_visible('text=Not the best fit for your goal'); await shot(o,'rp2',1500); await o.click('text=Use it anyway'); await o.wait_for_timeout(80); assert (await J(o,'gear'))['list'][0]['range']['lo']==3; assert await o.is_visible('text=Not the best fit for your goal')
    await o.evaluate("setRange('Bench Press (Barbell)',null)"); await o.fill('[aria-label^="Weight, set"] >> nth=-1','110'); await o.press('[aria-label^="Weight, set"] >> nth=-1','Tab'); await o.wait_for_timeout(80); assert await o.is_visible('.rr.off'); await shot(o,'rp3',900)
    await o.click('text=What should I do next?'); await o.click('.pill >> text="45 min"'); await o.wait_for_timeout(50); await shot(o,'rp4',1200); await o.click('.sheet >> nth=-1 >> .btn.main'); await o.wait_for_timeout(50); assert len((await J(o,'active'))['blocks'])>=3
    await o.evaluate("openSheet('traingoal')"); await o.click('.goalc >> text=Get stronger'); await o.wait_for_timeout(50); assert (await J(o,'settings'))['trainGoal']=='strength'; await shot(o,'rp5',1300)
    await o.set_viewport_size(dict(width=320,height=640))
    for q in("'live'","'next'","'traingoal'","'reps',{name:'Bench Press (Barbell)',bi:0}","'exercise',{name:'Bench Press (Barbell)'}","'wsettings'"): await o.evaluate(f"go({{sheets:[]}});openSheet({q})"); await o.wait_for_timeout(60); await fit2(o,q)

    # ---- aims: chosen in setup, changed in settings, with goals to match
    w=await page({},'me',key='false'); assert await w.is_visible('text=Gain muscle and lose weight'); await w.click('text=Gain muscle and lose weight'); await shot(w,'am1',1000); await w.click('text=Next'); await w.click('text=Male >> nth=0'); await w.click('text=Next'); await w.click('text=Next'); await w.click('text=Next'); await w.wait_for_timeout(50); assert await w.is_visible('text=/regular lifting/'); await shot(w,'am2',1500); await w.click('text=Use these goals'); await w.wait_for_timeout(80); one=(await J(w,'settings')); assert one['aim']=='recomp' and one['goals']['protein_g']>=160
    await w.evaluate("openSheet('settings')"); assert await w.is_visible('text=Gain muscle and lose weight'); await w.click('text=Work out my goals'); assert await w.locator('.sheet >> nth=-1 >> text=Your aim').count(); await w.click('.sheet >> nth=-1 >> text="Lose weight"')
    for _ in range(4): await w.click('.sheet >> nth=-1 >> text=Next')
    await w.click('text=Use these goals'); await w.wait_for_timeout(80); two=(await J(w,'settings')); assert two['goals']['energy_kcal']<one['goals']['energy_kcal'] and two['aim']=='lose'
    for a in('gain','recomp','lose','same'): await w.evaluate(f"go({{sheets:[]}});saveSettings({{aim:'{a}'}});Native.go('me')"); await w.wait_for_timeout(50)

    # ---- widgets, the glow, and things done from the lock screen
    z=await page({**F,'routines':json.dumps(dict(list=[dict(id='p',name='Push',blocks=[dict(id='b',ex='Bench Press (Barbell)',note='',rest=90,ss='',sets=[dict(type='normal',kg=None,reps=8)]*2)]),dict(id='q',name='Pull',blocks=[])]))},'me'); await z.clock.run_for(500)
    gl=json.loads(await z.evaluate('glanced')); assert gl['next']=='Push' and gl['kcal']==0 and gl['kcalGoal']>2000 and gl['takesCreatine'] and not gl['creatine'] and not gl['checked'],gl
    await z.evaluate("queue=[{photos:[],note:'',at:Date.now(),tag:'{\"creatine\":true}'}];onQueue()"); await z.clock.run_for(500); assert (await J(z,'2026-12-28'))['creatine']==5 and not (await J(z,'2026-12-28')).get('meals') and json.loads(await z.evaluate('glanced'))['creatine']
    await z.evaluate("onStart('checkin')"); await z.wait_for_timeout(50); assert await z.locator('#kg').count(); await z.evaluate("onStart('p')"); await z.wait_for_timeout(50); a=await J(z,'active'); assert a['title']=='Push' and await z.locator('.live .block').count()==1
    await z.click('[aria-label="Log set 1"]'); await z.wait_for_timeout(50); assert (await J(z,'active'))['restUntil']>0; await z.evaluate("logs=[{rest:0}];onLogged()"); assert (await J(z,'active'))['restUntil']==0; assert json.loads(await z.evaluate('wo'))['glow']
    await z.evaluate("window.gl='blocked';openSheet('wsettings')"); await z.wait_for_timeout(50); assert await z.is_visible('text=/blocking this/'); await shot(z,'gl1',1300); await z.click('text=Show me the glow'); assert (await z.evaluate('calls.at(-1)'))==['glowTry']; await z.uncheck('#gl'); assert not json.loads(await z.evaluate('wo'))['glow']

    # ---- nothing overflows, on any tab or sheet, at a narrow width
    v=await page({**F,'active':json.dumps(dict(id='x',start=1798434000000,title='A long workout name that goes on',note='',routine=None,last=1798434000000,restUntil=0,blocks=[dict(id='b',ex='Chest Supported Incline Row (Dumbbell)',note='',rest=0,ss='',lo=8,hi=12,sets=[dict(type='normal',kg=100.25,reps=12,rpe=8.5,secs=None,km=None)])])),'settings':json.dumps({**json.loads(F['settings']),'rpe':True})},'train'); assert await v.locator('.live').count(); await v.set_viewport_size(dict(width=320,height=640)); await v.wait_for_timeout(50); await shot(v,'s29',None,False)
    async def fits(x,n):
      r=await x.evaluate("()=>{const s=[...document.querySelectorAll('.sheet')].pop()||document.documentElement;return [s.scrollWidth,s.clientWidth]}"); assert r[0]<=r[1],(n,r)
    await fits(v,'live')
    for t in('me','train'):
      await v.evaluate(f"onTab('{t}')"); await v.wait_for_timeout(60); await fits(v,t)
    for q in("'food'","'training'","'body'","'again'","'settings'","'checkin',{k:today()}","'week'","'ask'","'coach'","'routine'","'exercises'","'ai'","'setup'","'workout',{id:'w1'}","'exercise',{name:'Bench Press (Barbell)'}","'meal',{k:'2026-12-27',id:'1Chicken wrap'}","'finish'","'settype',{bi:0,si:0}","'block',{bi:0}","'service',{id:'anthropic'}","'service',{id:'own-z',type:'compatible'}"):
      await v.evaluate(f"go({{sheets:[]}});openSheet({q})"); await v.wait_for_timeout(60); await fits(v,q)
    # brand new user: setup, tape, goals; under 18 is stopped
    o=await page({},'me',key='false'); assert await o.is_visible('text=Your aim'); await o.click('text=Next'); await o.click('text=Male >> nth=0'); await o.click('.seg >> text=Exact'); await o.fill('#pwt','81.5'); await o.fill('#pht','178'); await o.fill('#page','24'); await o.click('text=Next'); await o.click('text=On my feet'); await o.click('.num >> text=4'); await o.click('text=Next'); await o.click('text=Tape measure'); await o.fill('#pn','38'); await o.fill('#pw','86'); await o.wait_for_timeout(50); assert await o.is_visible('text=/About 1\\d/'); await o.click('text=Next'); await o.click('text=Use these goals'); await o.wait_for_timeout(50)
    assert (await J(o,'settings'))['goals']['fibre_g']==38; b=(await J(o,'body'))['days']['2026-12-28']; assert b['kg']==81.5 and b['fat']['method']=='tape' and b['tape']['waist']==86; assert await o.is_visible('text=Add an AI service'); await shot(o,'s30')
    # goals typed in by hand, so the app was never told sex or height: the tape method asks for them itself
    h=await page({'settings':json.dumps(dict(goals=dict(energy_kcal=2800,protein_g=150)))},'me'); await h.click('.morning'); await h.click('.part >> text=Body fat'); await h.click('text=Tape measure'); await h.wait_for_timeout(50); assert not await h.locator('#pn').count(); await h.click('.inset >> text=Male >> nth=0'); await h.fill('#pn','38'); await h.fill('#pw','86'); await h.fill('#pth','178'); await h.wait_for_timeout(50); assert await h.is_visible('text=/About 1\\d/'); assert await h.is_visible('.inset .seg'); await shot(h,'s31',1700)
    await h.click('text=Save check-in'); await h.wait_for_timeout(50); pr=await J(h,'profile'); assert pr['sex']=='m' and pr['height']==178 and pr['fat']['method']=='tape',pr; assert (await J(h,'body'))['days']['2026-12-28']['tape']=={'neck':38,'waist':86}
    await h.click('[aria-label=Settings]'); await h.wait_for_timeout(50); assert await h.is_visible('text=Work out my goals'); assert 'undefined' not in await h.inner_text('body'); await h.evaluate("go({sheets:[]});openSheet('checkin',{k:shift(today(),1)})"); await h.wait_for_timeout(50); await h.click('.part >> text=Body fat'); await h.click('text=Tape measure'); await h.wait_for_timeout(50); assert await h.locator('#pn').count() and not await h.locator('.inset .seg').count()
    y=await page({},'me',key='false'); await y.click('text=Next'); await y.click('.seg >> text=Exact'); await y.fill('#page','15'); await y.wait_for_timeout(50); assert await y.is_visible('text=These formulas are for adults'); assert await y.is_disabled('text=Next')
    n=await page({'plan':json.dumps(dict(id='x',at=1798000000000,photos=[],note='',status='working',eaten=[])),'2026-12-20':json.dumps(dict(date='2026-12-20',meals=[]))},'me'); assert (await J(n,'plan'))['status']=='failed'; await n.click('.tile >> text=Training'); await n.wait_for_timeout(50); await n.evaluate("go({sheets:[]});openSheet('body')"); await n.wait_for_timeout(50)
    print('errors',E)
try: asyncio.run(main())
except BaseException as e:
  import traceback; print('PAGE',ERR[-4:]); traceback.print_exc(limit=-1); sys.exit(1)
