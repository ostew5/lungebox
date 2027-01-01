import asyncio,functools,http.server,json,os,sys,threading
from playwright.async_api import async_playwright
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MOCK='''
const F=window.F=%s; window.calls=[]; window.queue=[]; window.key=%s; window.keys={}; window.tabName='%s';
window.Native={read:n=>F[n]??null,write:(n,j)=>(F[n]=j,true),list:()=>JSON.stringify(Object.keys(F).sort()),hasKey:i=>i==='anthropic'?key:!!keys[i],setKey:(i,k,o)=>{if(i==='anthropic')key=!!k;else if(k)keys[i]=o;else delete keys[i];calls.push(['setKey',i,o]);return true},compose:(...a)=>calls.push(['compose',...a]),workout:j=>{window.wo=j},exportFile:(n,t,b)=>calls.push(['file',n,t,b]),locate:()=>calls.push(['locate']),country:()=>'AU',assist:on=>{window.assisted=on},matches:j=>{window.matched=j},used:()=>calls.push(['used']),
takeQueue:()=>{const q=JSON.stringify(queue);queue=[];return q},tab:()=>tabName,tabBar:s=>{window.barShown=s},lit:t=>{window.litTab=t},go:t=>{tabName=t;window.onTab&&onTab(t)},crash:()=>null,wipe(){},hasPhoto:p=>p==='a'||p==='b',dictate:()=>onDictate('it was four'),restore:()=>{},ask:()=>calls.push(['ask']),deletePhoto:i=>calls.push(['del',i]),backup:(n,j,p)=>calls.push(['backup',n,j,p]),api:(i,b)=>calls.push([i,JSON.parse(b)])};
(()=>{const s=F.settings?JSON.parse(F.settings):{};if(!window.showNotice)F.settings=JSON.stringify({notice:1,...s})})();
window.NativeReminders={takeLogged:()=>{const q=JSON.stringify(window.logs||[]);window.logs=[];return q}};
window.NativeGlow={status:()=>window.gl||'on',ask:()=>calls.push(['glowAsk']),preview:()=>calls.push(['glowTry'])};
window.NativeWidgets={show:j=>{window.glanced=j},canAdd:()=>true,add:w=>calls.push(['addWidget',w])};
window.NativeIcon={want:n=>{window.iconWanted=n},picture:n=>'data:image/svg+xml,<svg xmlns=%%22http://www.w3.org/2000/svg%%22/>#'+n};
window.NativeSleep={status:()=>window.ss||'none',ask:()=>calls.push(['sleepAsk']),details:()=>calls.push(['sleepDetails']),strict:()=>!!window.strict,read:t=>calls.push(['sleepRead',t])};
window.NativeRecorder={status:()=>window.rs||'none',ask:()=>calls.push(['micAsk']),start:()=>{calls.push(['recStart']);window.rec={start:Date.now(),end:0,why:'',running:true,last:0,battery:window.bat||80,used:6,charging:false};return true},state:()=>JSON.stringify(window.rec||{start:0,battery:80}),stop:(end,why)=>Object.assign(window.rec,{end,why,running:false}),drop:()=>{window.rec=null},read:()=>window.heardB64||'',all:()=>window.heardB64||'',awake:on=>{window.lit=on},log:()=>JSON.stringify(window.nlog||[]),free:()=>window.free!==false,askFree:()=>calls.push(['askFree']),listen:on=>calls.push(['listen',on]),level:()=>window.lv===undefined?-1:window.lv};
window.NativeAlarm={set:j=>{calls.push(['alarm',j]);if(window.alNo&&j)return false;window.al=j?JSON.parse(j):null;return true},state:()=>JSON.stringify({at:window.al?window.al.at:0,next:window.al?window.al.at:0,ringing:false,volume:window.vol===undefined?.7:window.vol})};
window.NativeHealth={name:()=>'Health Connect',status:()=>window.hs||'none',ask:()=>calls.push(['healthAsk']),read:d=>calls.push(['healthRead',d])};
'''
# Every screen a test opens is also measured: two things that stack, where one is a box you can see, must not touch. A failure
# arrives as a console error, which the tests already refuse. The gaps themselves come from "spacing" in ui/app.css.
GAPS='''
(()=>{const BOX='.card,.btn,.pills,.text,.seg,.choice,.part,.figure,.gearpic,.tiles,.photos',TEXT='p,small,label,h2,h3',seen=new Set();let due=0;
const look=()=>{due=0;for(const e of document.querySelectorAll(BOX)){const P=e.parentElement;if(!P||getComputedStyle(P).display!=='block'||!e.offsetHeight)continue;
  for(const [a,b] of [[e.previousElementSibling,e],[e,e.nextElementSibling]]){if(!a||!b||a!==e&&a.matches(BOX)||![a,b].every(x=>x.matches(BOX+','+TEXT))||!a.offsetHeight||!b.offsetHeight||[a,b].some(x=>!/static|relative/.test(getComputedStyle(x).position)))continue;
    const A=a.getBoundingClientRect(),B=b.getBoundingClientRect(),gap=B.top-A.bottom,both=a.matches(BOX)&&b.matches(BOX);if(gap>=(both?7.5:3.5))continue;
    const name=x=>x.tagName.toLowerCase()+(x.className?'.'+String(x.className).trim().replace(/ +/g,'.'):'')+' "'+x.textContent.trim().slice(0,28)+'"',say='gap of '+Math.round(gap)+' px between '+name(a)+' and '+name(b)+' in '+P.tagName.toLowerCase()+'.'+P.className;
    if(!seen.has(say)){seen.add(say);console.error(say)}}}};
const soon=()=>{if(!due)due=requestAnimationFrame(look)};
addEventListener('DOMContentLoaded',()=>new MutationObserver(soon).observe(document.body,{childList:true,subtree:true}))})();
'''
MOCK+=GAPS.replace('%','%%')
HERE=dict(timezone_id='Australia/Brisbane',locale='en-AU')
def browser(p,*args):
    """Starts Chromium: the one already on this machine, or else Playwright's own."""
    at='/opt/pw-browsers/chromium'; return p.chromium.launch(args=list(args),executable_path=at if os.path.exists(at) else None)
def heard(g,errors,skip=None):
    """Collects what goes wrong on a page. skip: words in a console error that are fine."""
    g.on('pageerror',lambda e:errors.append(str(e))); g.on('console',lambda m:errors.append(m.text) if m.type=='error' and not(skip and skip in m.text) else None)
async def opened(b,files,tab,errors,key='true',w=390,h=844,scale=1,at='2026-12-28T15:30:00+10:00',more='',**context):
    """The Android app's page with these files saved and MOCK as the phone. at=None leaves the clock alone; more is extra script; the rest goes to the browser."""
    c=await b.new_context(viewport=dict(width=w,height=h),device_scale_factor=scale,**HERE,**context); g=await c.new_page(); heard(g,errors)
    async def serve(r):
        u=r.request.url.split('servings.invalid/')[1]; await r.fulfill(path=f"{R}/test/{u[6:] if u[6:] in('a','b') else 'a'}.jpg" if u[:6] in('photo/','thumb/') else f'{R}/dist/android/assets/{u}')
    await g.route('https://servings.invalid/**',serve)
    if at: await g.clock.install(time=at)
    await g.add_init_script(MOCK%(json.dumps(files),key,tab)+more); await g.goto('https://servings.invalid/index.html'); return g
def served(folder=R+'/dist/web',port=0):
    """A server for a folder, the web app if none is named. Its address is .url"""
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(s,*a): pass
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),functools.partial(Quiet,directory=folder)); threading.Thread(target=s.serve_forever,daemon=True).start(); s.url=f'http://127.0.0.1:{s.server_port}/'; return s
async def fill(g,files):
    """Puts these files where the web app keeps them."""
    await g.evaluate('f=>tx("data","readwrite",s=>{for(const k in f)s.put(f[k],k)})',files)
async def until(g,js):
    """Waits for something on a page to be true, through a reload too."""
    for _ in range(200):
        try:
            if await g.evaluate(js): return
        except Exception: pass  # it's between pages
        await asyncio.sleep(.1)
    raise AssertionError('never: '+js)
def it(name,q,b,kc,p,c,f,src='label',conf='high',how='2 on the plate, label serving is 1'):
    return dict(name=name,count_seen=2,how_worked_out=how,basis=b,quantity=q,energy=kc,energy_unit='kcal',protein_g=p,carbs_g=c,fat_g=f,saturated_fat_g=min(1.2,f),sugar_g=4,fibre_g=3,sodium_mg=210,source=src,source_detail='Nutrition panel in photo 2' if src=='label' else 'woolworths.com.au',confidence=conf)
def reply(items,n,cover=None): return json.dumps(dict(stop_reason='end_turn',usage={'server_tool_use':{'web_search_requests':1}},content=[dict(type='text',text=json.dumps(dict(meal_name=n,items=items,meal_photo=cover,problem='')))]))
def sample():
    """Six weeks of a made-up person."""
    import random; random.seed(4)
    F={'settings':json.dumps(dict(notice=1,burst=False,goals=dict(energy_kcal=2800,protein_g=150,carbs_g=330,fat_g=85,fibre_g=30,sodium_mg=2300),start='07:00',end='21:00',kj=False,search=True,model='claude-haiku-5-5'))}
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
    big=json.loads(F['2026-12-27']); big['meals'][3]['items'][0]['quantity']=5; F['2026-12-27']=json.dumps(big)
    for k in('24','25'): x=json.loads(F['2026-12-'+k]); x['meals'][3]['items'][0]['quantity']=2; F['2026-12-'+k]=json.dumps(x)
    W=[]
    for i in range(1,40,3):
      t=int(datetime.datetime(2026,12,28,7,30).timestamp()*1000)-(2 if i==1 else i)*86400000; W.append(dict(id=f'w{i}',start=t,end=t+3300000,title='Push',type='strength',learn=True,**{'from':'hevy'},sets=[dict(ex='Bench Press (Barbell)',kg=40,reps=10,warm=True)]+[dict(ex='Bench Press (Barbell)',kg=82.5-i//6*2.5,reps=8,warm=False)]*3+[dict(ex='Triceps Rope Pushdown',kg=25,reps=12,warm=False)]*3+[dict(ex='Plank',kg=None,reps=None,secs=60,warm=False)]))
    F['workouts']=json.dumps(dict(list=sorted(W,key=lambda w:w['start'])))
    G0=lambda name,m,e,**k:dict(id=name[:9],name=name,type=name,kind='w',equip=e,gym=None,photo=None,brand='',model='',start=m,step=2.5,added=1790000000000,by='text',**k)
    F['gear']=json.dumps(dict(since=1790000000000,gyms=[],gym=None,pending=[],list=[G0('Bench Press (Barbell)',dict(Chest=.625,Triceps=.187,Shoulders=.187),'Barbell'),G0('Bicep Curl (Dumbbell)',dict(Biceps=.77,Forearms=.23),'Dumbbell'),G0('Triceps Rope Pushdown',dict(Triceps=1),'Cable'),G0('Squat (Barbell)',dict(Quads=.625,Glutes=.187,**{'Lower back':.187}),'Barbell')]))
    return F
