# Every look of John and Jane: it draws, whole and split, says main from helping from idle muscles apart, and can be picked in Settings.
import http.server,threading,functools
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
class H(http.server.SimpleHTTPRequestHandler):
  def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=R+'/dist/web')); threading.Thread(target=srv.serve_forever,daemon=True).start(); U=f'http://127.0.0.1:{srv.server_port}/'
TELL="""async()=>{const LB=await loadPerson(),out={};
  for(const body of ['male','female'])for(const id in LOOKS){const c=document.createElement('canvas'),b=await LB.create(c,{body,palette:paletteFor(LB,id,CARD),both:false,preserve:true});b.resize(400,440,1);b.setSize(1);b.setPose(LB.poses.relaxed(0));b.setCamera({az:0,el:4,fov:20,target:[0,1,0],dist:6});
    // the mean colour of the thighs, the part that changes between idle and main, when idle, helping and main
    const see=l=>{b.setLevels({Quads:l}).draw();const p=new Uint8Array(400*440*4);b.gl.readPixels(0,0,400,440,b.gl.RGBA,b.gl.UNSIGNED_BYTE,p);return p;},all=[0,0.35,1].map(see),at=[];for(let i=0;i<all[0].length;i+=4)if([0,1,2].reduce((s,j)=>s+Math.abs(all[0][i+j]-all[2][i+j]),0)>24)at.push(i);
    const [a,h,m]=all.map(q=>[0,1,2].map(j=>at.reduce((s,i)=>s+q[i+j],0)/at.length)),d=(x,y)=>Math.hypot(...x.map((v,i)=>v-y[i]));b.setSplit(1).draw();out[body+' '+id]=[d(a,h),d(h,m),d(a,m),b.gl.getError()].map(Math.round);b.destroy();}
  return out}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); E=[]
    c=await b.new_context(viewport=dict(width=390,height=800),device_scale_factor=2,timezone_id='Australia/Brisbane',locale='en-AU',has_touch=True); g=await c.new_page()
    g.on('pageerror',lambda e:E.append(str(e))); g.on('console',lambda m:E.append(m.text) if m.type=='error' and '404' not in m.text else None)
    await g.goto(U); await g.click('text=I understand'); await g.wait_for_selector('text=Your aim'); F=sample()
    await g.evaluate('f=>tx("data","readwrite",s=>{for(const k in f)s.put(f[k],k)})',F); await g.goto(U+'?open=me'); await g.wait_for_selector('.guy canvas')
    r=await g.evaluate(TELL)
    for k,(helping,main_,both,err) in r.items(): print(k,helping,main_,both); assert min(helping,main_,both)>=14 and not err,(k,r[k])
    await g.evaluate("openSheet('settings')"); await g.click('.sheet >> text="Your look"'); await g.wait_for_selector('.looks canvas'); await g.wait_for_timeout(2500); await g.screenshot(path='test/looks.png')
    await g.click('text=Pop art'); assert await g.evaluate("settings.look")=='pop' and await g.get_attribute('.looks .on','aria-pressed')=='true'
    assert await g.evaluate("(settings.look='from a newer version',lookId())")=='classic'
    print('errors',E); assert not E
asyncio.run(main())
