# "Your training" on real screens: a lifter with easy legs, one whose ratings don't add up, and one who never logs effort.
import http.server,threading,functools,subprocess
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=R+'/dist/web')); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'
made=json.loads(subprocess.check_output(['node','-e','''const{lifter,EASY,KNOWN,LIE}=require(process.argv[1]+'/test/report.js');const one=o=>{const{a}=lifter(o);return{settings:a.run('JSON.stringify(settings)'),profile:a.run('JSON.stringify(profile)'),workouts:a.run('JSON.stringify({list:training.list})'),gear:a.run('JSON.stringify(gear)'),...(o.files||{})}};
console.log(JSON.stringify({slack:one(EASY),off:one({...KNOWN,...LIE,real:n=>4,said:(n,l)=>l-3}),locked:one({said:()=>null})}))''',R]))
SAYS=dict(slack='Your legs are getting the easy version of you.',off="aren't as hard as you say.",locked='of your sets are a mystery.')
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/opt/pw-browsers/chromium') if os.path.exists('/opt/pw-browsers/chromium') else await p.chromium.launch(); E=[]
    for name,F in made.items():
      c=await b.new_context(viewport=dict(width=390,height=844),timezone_id='Australia/Brisbane',locale='en-AU',device_scale_factor=2 if len(sys.argv)>1 else 1); g=await c.new_page()
      g.on('pageerror',lambda e:E.append(str(e))); g.on('console',lambda m:E.append(m.text) if m.type=='error' and '404' not in m.text else None)
      await g.goto(U); await g.click('text=I understand'); await g.evaluate('f=>tx("data","readwrite",s=>{for(const k in f)s.put(f[k],k)})',F); await g.goto(U); await g.click('.repcard:not(:has-text("Working"))',timeout=15000)
      t=await g.inner_text('.verdict'); assert SAYS[name] in t,(name,t)
      for w in(320,390):
        await g.set_viewport_size(dict(width=w,height=844)); await g.wait_for_timeout(150)
        over=await g.evaluate("[document.querySelector('.sheet'),...document.querySelectorAll('.rp .card')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className+e.innerText.slice(0,40))"); assert not over,(name,w,over)
      await g.wait_for_timeout(1500)
      if len(sys.argv)>1:
        await g.screenshot(path=f'{sys.argv[1]}/{name}.png'); h=await g.evaluate("(e=>e.scrollHeight)(document.querySelector('.rp'))"); await g.set_viewport_size(dict(width=390,height=h+200)); await g.wait_for_timeout(600); await g.screenshot(path=f'{sys.argv[1]}/{name}-all.png'); await g.set_viewport_size(dict(width=390,height=844))
      if name=='slack':
        await g.click('.jump >> text=Strength model'); await g.wait_for_timeout(900); y=(await g.locator('#rp-model').bounding_box())['y']; assert 0<y<500,y
      if name=='locked':
        await g.click('text=See what a full report looks like'); await g.wait_for_selector('text=An example. Nobody real'); assert await g.locator('.sheet >> visible=true').count()
      await c.close()
    print('errors',E); assert not E; await b.close()
asyncio.run(main())
