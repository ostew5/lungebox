# The rank card when the set behind it is doubtful: why it doesn't count in full, the way to that workout, and the question about older dumbbell sets.
import asyncio,json,sys
exec(open(__file__.rsplit('/',1)[0]+'/helpers.py').read())
ERR=[]
B='Bench Press (Barbell)'; T='Triceps Rope Pushdown'
async def main():
  async with async_playwright() as p:
    BR=await p.chromium.launch()
    async def page(set={},w=390,h=844,calm=False,blocks=((B,3),(T,2)),scale=1):
      F=sample(); F['settings']=json.dumps({**json.loads(F['settings']),'aiCardOff':True,'look':'thermal','autoRest':True,'rest':90,'rpe':True,'rpeSaid':True,'burst':True,**set})
      c=await BR.new_context(viewport=dict(width=w,height=h),device_scale_factor=scale,timezone_id='Australia/Brisbane',locale='en-AU',reduced_motion='reduce' if calm else 'no-preference'); g=await c.new_page()
      g.on('pageerror',lambda e:ERR.append(str(e))); g.on('console',lambda m:ERR.append(m.text) if m.type=='error' else None)
      async def serve(r):
        u=r.request.url.split('servings.invalid/')[1]; await r.fulfill(path=f'{R}/test/a.jpg' if u[:6] in('photo/','thumb/') else f'{R}/dist/android/assets/{u}')
      await g.route('https://servings.invalid/**',serve); await g.add_init_script(MOCK%(json.dumps(F),'false','train')); await g.goto('https://servings.invalid/index.html'); await g.wait_for_timeout(500)
      await g.evaluate("""bs=>{startWorkout();saveActive({...active,blocks:bs.map(([n,k])=>newBlock(n,{sets:Array.from({length:k},()=>newSet('normal'))}))});active.blocks.forEach((b,i)=>b.sets.forEach((s,j)=>setSet(i,j,{kg:40,reps:8})));if(!document.querySelector('.live'))openLive()}""",[list(b) for b in blocks]); await g.wait_for_timeout(600); return g
    async def card(name,ws,scale=1):
      g=await page(scale=scale); await g.evaluate('''ws=>{active=null;go({sheets:[]});for(const n of ['Lateral Raise (Dumbbell)','Overhead Press (Barbell)'])addGear(fromLibrary(LIBRARY.find(e=>e.name===n)));const N=Date.now();
        training={...training,list:ws.map(([ago,from,l],i)=>({id:'q'+i,start:N-ago*864e5,end:N-ago*864e5+3e6,from,learn:true,title:'Shoulders',type:'strength',blocks:l.map(([ex,kg,reps],k)=>({id:'b'+k,ex,ss:'',sets:[{type:'normal',kg,reps,done:1}]}))}))};openSheet('muscles',{on:'Shoulders',view:'rank'})}''',ws)
      await g.wait_for_timeout(1500); await g.evaluate("document.querySelector('.rkcard').scrollIntoView({block:'center'})"); await g.wait_for_timeout(300); await g.screenshot(path=f'test/{name}.png'); return g
    L,O='Lateral Raise (Dumbbell)','Overhead Press (Barbell)'
    g=await card('r1',[[0.01,'forkcast',[[L,30,3],[O,45,8]]]]); await g.click('.rkcard >> text=Open that set'); await g.wait_for_timeout(500); assert '30 kg' in await g.inner_text('.ds.here'); assert await g.evaluate("ui.sheets[ui.sheets.length-1].id")=='q0'; await g.context.close()
    g=await card('r2',[[5,'hevy',[[L,30,3]]]]); await g.click('.rkcard >> text=Say how it was logged'); await g.wait_for_timeout(500); await g.click('text=Both hands together'); await g.click('.btn.main >> text=/Rewrite/'); await g.wait_for_timeout(800); await g.screenshot(path='test/r3.png')
    t=await g.inner_text('.rkcard'); assert '15 kg each hand' in t and 'Say how' not in t,t; await g.context.close()
    g=await card('r4',[[0.01,'forkcast',[[L,30,3]]]])
    await g.context.close()
    # Never trained, and trained without a rank, are two different things: in words, and on the body
    g=await card('r5',[[2,'forkcast',[[B,60,8]]]],3); lv=await g.evaluate('''async()=>{const LB=await loadPerson(),mk=LB.create;window.LV=[];LB.create=async(...a)=>{const b=await mk(...a),f=b.setLevels;b.setLevels=l=>{LV.push(l);return f(l)};return b};
      const k=Object.keys(training.list[0].blocks[0]);go({sheets:[]});await new Promise(r=>setTimeout(r,300));openSheet('muscles',{view:'rank'});await new Promise(r=>setTimeout(r,2500));return LV}''')
    lv=[l for l in lv if 'Calves' in l][-1]; assert lv['Calves']==1 and 0<lv['Chest']<.98,lv
    await g.screenshot(path='test/r5.png'); assert "haven't been trained yet" in await g.inner_text('.sheet .card .hint')
    await g.evaluate("go({sheets:[]});training={...training,list:training.list.map(w=>({...w,blocks:w.blocks.map(b=>({...b,sets:b.sets.map(s=>({...s,kg:null,reps:null}))}))}))};openSheet('muscles',{on:'Chest',view:'rank'})"); await g.wait_for_timeout(1500); t=await g.inner_text('.rkcard'); print(t)
    await g.evaluate("go({sheets:[]});openSheet('muscles',{on:'Calves',view:'rank'})"); await g.wait_for_timeout(500); assert 'Not trained yet' in await g.inner_text('.rkcard')
    await g.evaluate("go({sheets:[]});openSheet('ranks')"); await g.wait_for_timeout(3000); await g.locator('.rkpics.two').scroll_into_view_if_needed(); await g.screenshot(path='test/r6.png')
    print('errors',ERR); assert not ERR
asyncio.run(main())
