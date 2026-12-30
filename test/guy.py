# The figure on Me: it greets, splits, joins while held, and trains.
import http.server,threading,functools
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=R+'/dist/web')); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); E=[]
    c=await b.new_context(viewport=dict(width=390,height=800),device_scale_factor=2,timezone_id='Australia/Brisbane',locale='en-AU',has_touch=True); g=await c.new_page()
    await g.add_init_script("{const n=Date,off=new n('2026-12-28T15:30:00+10:00')-n.now();globalThis.Date=class extends n{constructor(...a){a.length?super(...a):super(n.now()+off)}static now(){return n.now()+off}}}")
    # how much swell each figure is asked for, by where it is: on Me, doing an exercise, or a still picture
    await g.add_init_script("{let lb;window.SWELL={me:[],ex:[],still:[]};Object.defineProperty(window,'LungeBody',{configurable:true,get:()=>lb,set:v=>{const make=v.create;v.create=async(cv,o)=>{const b=await make(cv,o);if(b){const f=b.setSwell;b.setSwell=x=>{window.SWELL[cv.closest('.guy')?'me':cv.closest('.figure')?'ex':'still'].push(x);return f(x)}}return b};lb=v}})}")
    g.on('pageerror',lambda e:E.append(str(e))); g.on('console',lambda m:E.append(m.text) if m.type=='error' and '404' not in m.text else None)
    await g.goto(U); await g.click('text=I understand'); await g.wait_for_selector('text=Your aim'); F=sample(); F['settings']=F['settings'][:-1]+',"weight":false}'
    await g.evaluate('f=>tx("data","readwrite",s=>{for(const k in f)s.put(f[k],k)})',F); await g.goto(U+'?open=me'); await g.wait_for_selector('.guy canvas')
    clip=lambda n:g.screenshot(path=f'test/{n}.png',clip=dict(x=0,y=0,width=390,height=800))
    for i,ms in enumerate((2500,1500,3000)): await g.wait_for_timeout(ms); await clip(f'guy{i}')
    x=await g.locator('.guy canvas').bounding_box(); await g.mouse.move(x['x']+190,x['y']+150); await g.mouse.down(); await g.wait_for_timeout(2500); await g.mouse.move(x['x']+110,x['y']+150,steps=6); await g.wait_for_timeout(1500); await clip('guy3'); await g.mouse.up(); await g.wait_for_timeout(16000); await clip('guy4')
    for i in range(12):
      if await g.locator('.hero-me .more').filter(has_text='trained this week').count()==0: break
      await g.wait_for_timeout(3000)
    await g.wait_for_timeout(5000); await clip('guy5'); print('doing',await g.locator('.hero-me .more').filter(has_text='trained this week').count()==0 and await g.inner_text('.hero-me .more'))
    await g.wait_for_timeout(9000); x=await g.locator('.guy canvas').bounding_box()
    await g.evaluate("openSheet('exercise',{name:'Bench Press (Barbell)'})"); await g.wait_for_timeout(5000); await clip('guy6')
    sw=await g.evaluate('window.SWELL'); assert sw['me'] and min(sw['me'])==0 and max(sw['me'])<=1,'on Me the muscles rest until they show an exercise'
    await g.evaluate("openSheet('exercise',{name:'Bicep Curl (Dumbbell)'})"); await g.wait_for_timeout(1500); await g.evaluate('window.SWELL.ex.length=0'); await g.wait_for_timeout(6000)
    ex=await g.evaluate('window.SWELL.ex'); assert ex and min(ex)>=0.599 and max(ex)<=1 and len(set(round(v,2) for v in ex))>3,('an exercise swells and eases with the lift',sorted(set(ex))[:5])
    await g.evaluate("openSheet('muscles',{on:'Chest'})"); await g.wait_for_timeout(6000); await clip('guy7'); await g.evaluate("openSheet('exercises')"); await g.wait_for_timeout(5000); await clip('guy8')
    sw=await g.evaluate('window.SWELL.still'); assert sw and set(sw)=={1},'stills are drawn with the swell'
    print('errors',E); assert not E
asyncio.run(main())
