# The bar speed test's screens, with a made-up phone that films a made-up set. Run test/bar.js first for the maths.
import asyncio,base64,json,struct,subprocess,sys
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
ERR=[]
# The pictures come from test/bar.js itself, so both tests look at the same lifter.
JS=f'''const fs=require('fs'),path=require('path'),B=require({json.dumps(R+"/core/bar.js")}),{{BAR}}=B;const s=fs.readFileSync({json.dumps(R+"/test/bar.js")},'utf8');
const pics=[];const real=B.barWatcher;B.barWatcher=()=>({{add:(t,p)=>pics.push([t,p])}});B.sharedSpeed=()=>null;
const S=new Function('B','BAR',s.slice(s.indexOf('const rng'),s.indexOf('/** What the phone keeps'))+';return film(7,{{}}).s')(B,BAR);
const out=Buffer.alloc(pics.length*(4+BAR.W*BAR.H));pics.forEach(([t,p],i)=>{{const o=i*(4+BAR.W*BAR.H);out.writeUInt32BE(Math.round(t*1000),o);Buffer.from(p).copy(out,o+4)}});
const n=Math.floor(S.end*4800),iq=new Int16Array(n*2);for(let i=0;i<n;i++){{const t=i/4800,h=S.at(t)*.45;let x=0,y=0;BAR.tones.forEach((f,k)=>{{const w=2*Math.PI*(f-19800)*t,p=w-4*Math.PI*f*(1.3+h)/343+k;x+=1500*Math.cos(w)+30*Math.cos(p);y+=1500*Math.sin(w)+30*Math.sin(p)}});iq[2*i]=x+4*(Math.random()-.5);iq[2*i+1]=y+4*(Math.random()-.5)}}
process.stdout.write(JSON.stringify({{pics:out.toString('base64'),iq:Buffer.from(iq.buffer).toString('base64'),secs:S.end}}))'''
d=json.loads(subprocess.run(['node','-e',JS],capture_output=True,text=True,check=True).stdout)
PHONE='''window.T=%s;window.recs=[];window.may=false;(()=>{const raw=atob(T.pics),one=4+96*128;let at=0,on=null;
window.NativeBar={may:()=>may,ask:()=>{may=true;onBar()},start:(f,t)=>{at=0;window.toneOn=t;on={id:String(Date.now())};recs.push({id:on.id,mb:8.4,video:true,echo:true,whole:true,label:null});window.front=f;return on.id},stop:()=>{on=null},
state:()=>JSON.stringify({on:!!on,volume:.4,free:9000,secs:at/30,tone:31,cameraWrong:'',soundWrong:''}),take:()=>{if(!on)return'';const s=raw.slice(at*one,(at+45)*one);at+=s.length/one;window.played=!s.length;return btoa(s)},
sound:()=>toneOn?T.iq:'',info:()=>JSON.stringify({soundAt:0,toneOn}),label:(i,j)=>{recs.find(r=>r.id===i).label=JSON.parse(j);return true},list:()=>JSON.stringify(recs),drop:i=>{recs=recs.filter(r=>r.id!==i)},save:n=>calls.push(['saveBars',n])}})();'''%json.dumps(d)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(); c=await b.new_context(viewport=dict(width=390,height=844),device_scale_factor=2); g=await c.new_page(); g.on('pageerror',lambda e:ERR.append(str(e)))
    async def serve(r):
      u=r.request.url.split('servings.invalid/')[1]; await r.fulfill(path=f"{R}/test/{u[6:]}.jpg" if u[:6] in('photo/','thumb/') else f'{R}/dist/android/assets/{u}')
    await g.route('https://servings.invalid/**',serve); await g.add_init_script(MOCK%(json.dumps(sample()),'true','train')+PHONE); await g.goto('https://servings.invalid/index.html'); await g.wait_for_timeout(600)
    await g.click('text=Bar speed test'); await g.click('text=Allow camera and microphone'); await g.fill('#bk','60'); await g.wait_for_timeout(300); await g.screenshot(path='test/bar1.png')
    await g.click('text=Start recording'); await g.wait_for_timeout(3000); await g.screenshot(path='test/bar2.png'); [await g.wait_for_timeout(500) for _ in range(80) if not await g.evaluate('!!window.played')]; await g.wait_for_timeout(3500)
    live=await g.inner_text('.barlive'); assert '8 reps seen' in live,live
    await g.click('text="Stop"'); await g.wait_for_selector('.bart',timeout=30000); t=await g.inner_text('.sheet:last-of-type'); assert t.count('8 reps')==2,t
    await g.click("text=That's the way down"); await g.wait_for_timeout(300); l=await g.evaluate('recs[0].label'); assert l['turned'] and max(x['secs'] for x in l['read']['seen'])<1.2,l; await g.click("text=That's the way down"); await g.wait_for_timeout(300); await g.fill('#br','8'); await g.click('.pill:text-is("1")'); await g.wait_for_timeout(200); await g.screenshot(path='test/bar3.png',full_page=True); l=await g.evaluate('recs[0].label'); assert l['reps']==8 and l['left']=='1' and l['ex']=='Squat (Barbell)' and l['kg']==60 and len(l['read']['seen'])==8 and len(l['read']['heard'])==8,l
    await g.click('text="Done"'); await g.wait_for_timeout(300); await g.screenshot(path='test/bar4.png',full_page=True); await g.click('text=Save all'); assert (await g.evaluate('calls.pop()'))[0]=='saveBars'
    await g.click('label[for=bt]'); await g.wait_for_timeout(200); assert 'Off, so this only films' in await g.inner_text('.sheet:last-of-type'); await g.screenshot(path='test/bar5.png')
    await g.click('text=Start recording'); await g.wait_for_timeout(2500); assert 'Filming only' in await g.inner_text('.barlive') and await g.evaluate('toneOn')==False; await g.click('text="Stop"'); await g.wait_for_selector('text=Tone was off',timeout=20000); await g.click('text="Done"')
    for w in(320,): await g.set_viewport_size(dict(width=w,height=700)); assert await g.evaluate('document.documentElement.scrollWidth')<=w
    assert not ERR,ERR; print('bar screens ok'); await b.close()
asyncio.run(main())
