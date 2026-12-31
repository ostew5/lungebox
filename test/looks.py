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
# The scale under the body has to be the colours the body is really drawn in: the lit half of every muscle, idle and at five levels.
KEY="""async()=>{const LB=await loadPerson(),out={},W=400,H=600;for(const body of ['male','female'])for(const id in LOOKS){const c=document.createElement('canvas'),b=await LB.create(c,{body,palette:paletteFor(LB,id,CARD),both:false,preserve:true});b.resize(W,H,1);b.setSize(1);b.setPose(LB.poses.relaxed(0));b.setCamera({az:0,el:4,fov:20,target:[0,1,0],dist:6});
  const see=l=>{b.setLevels(Object.fromEntries(GROUPS.map(g=>[g,l]))).draw();const p=new Uint8Array(W*H*4);b.gl.readPixels(0,0,W,H,b.gl.RGBA,b.gl.UNSIGNED_BYTE,p);return p},all=[0,.12,.25,.5,.75,1].map(see),at=[];for(let i=0;i<all[0].length;i+=4)if([0,1,2].reduce((s,j)=>s+Math.abs(all[0][i+j]-all[5][i+j]),0)>40)at.push(i);
  const key=LOOKS[id].key.split(' ').map(h=>[1,3,5].map(k=>parseInt(h.slice(k,k+2),16)));
  out[body+' '+id]=all.map((q,n)=>{const v=at.map(i=>[q[i],q[i+1],q[i+2]]).sort((x,y)=>(y[0]+y[1]+y[2])-(x[0]+x[1]+x[2])),k=v.slice(v.length*.1|0,v.length*.5|0);return Math.round(Math.hypot(...[0,1,2].map(j=>k.reduce((s,x)=>s+x[j],0)/k.length-key[n][j])))});b.destroy()}return out}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']); E=[]
    c=await b.new_context(viewport=dict(width=390,height=800),device_scale_factor=2,timezone_id='Australia/Brisbane',locale='en-AU',has_touch=True); g=await c.new_page()
    g.on('pageerror',lambda e:E.append(str(e))); g.on('console',lambda m:E.append(m.text) if m.type=='error' and '404' not in m.text else None)
    await g.goto(U); await g.click('text=I understand'); await g.wait_for_selector('text=Your aim'); F=sample()
    await g.evaluate('f=>tx("data","readwrite",s=>{for(const k in f)s.put(f[k],k)})',F); await g.goto(U+'?open=me'); await g.wait_for_selector('.guy canvas')
    r=await g.evaluate(TELL)
    for k,(helping,main_,both,err) in r.items(): print(k,helping,main_,both); assert min(helping,main_,both)>=14 and not err,(k,r[k])
    off=await g.evaluate(KEY); assert len(off)==2*await g.evaluate("Object.keys(LOOKS).length") and all(x<=14 for v in off.values() for x in v),off
    for id in await g.evaluate("Object.keys(LOOKS)"):
      await g.evaluate("id=>{saveSettings({look:id});go({sheets:[]});openSheet('muscles')}",id); await g.wait_for_selector('.sheet .guy canvas'); await g.wait_for_timeout(1500)
      for tab in('Sets','Last trained'):
        await g.click(f'.sheet .seg >> text="{tab}"'); await g.wait_for_timeout(120); assert await g.evaluate("id=>{const n=document.createElement('i');n.style.background=keyFill(id);return document.querySelector('.sheet .scale i').style.background===n.style.background}",id),(id,tab)
      await g.click('.sheet .seg >> text="Rank"'); await g.wait_for_timeout(120); assert not await g.query_selector('.sheet .scale') # ranks are materials, so there's no scale to read
      await g.click('.sheet .seg >> text="Sets"'); await g.wait_for_timeout(700); await g.screenshot(path=f'test/key_{id}.png')
    await g.evaluate("openSheet('settings')"); await g.click('.sheet >> text="Your look"'); await g.wait_for_selector('.looks canvas'); await g.wait_for_timeout(2500); await g.screenshot(path='test/looks.png')
    await g.click('text=Pop art'); assert await g.evaluate("settings.look")=='pop' and await g.get_attribute('.looks .on','aria-pressed')=='true'
    assert await g.evaluate("(settings.look='from a newer version',lookId())")=='classic'
    print('errors',E); assert not E
asyncio.run(main())
