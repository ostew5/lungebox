import asyncio,json,os,sys
from playwright.async_api import async_playwright
R=__import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
MOCK='''
const F=window.F=%s; window.calls=[]; window.queue=[]; window.key=%s; window.keys={}; window.tabName='%s';
window.Native={read:n=>F[n]??null,write:(n,j)=>(F[n]=j,true),list:()=>JSON.stringify(Object.keys(F).sort()),hasKey:i=>i==='anthropic'?key:!!keys[i],setKey:(i,k,o)=>{if(i==='anthropic')key=!!k;else if(k)keys[i]=o;else delete keys[i];calls.push(['setKey',i,o]);return true},compose:(...a)=>calls.push(['compose',...a]),workout:j=>{window.wo=j},exportFile:(n,t,b)=>calls.push(['file',n,t,b]),locate:()=>calls.push(['locate']),country:()=>'AU',
takeQueue:()=>{const q=JSON.stringify(queue);queue=[];return q},tab:()=>tabName,go:t=>{tabName=t;window.onTab&&onTab(t)},crash:()=>null,hasPhoto:p=>p==='a'||p==='b',dictate:()=>onDictate('it was four'),restore:()=>{},ask:()=>calls.push(['ask']),deletePhoto:i=>calls.push(['del',i]),export:(n,j)=>calls.push(['export',n,j]),api:(i,b)=>calls.push([i,JSON.parse(b)])};
window.NativeReminders={takeLogged:()=>{const q=JSON.stringify(window.logs||[]);window.logs=[];return q}};
window.NativeGlow={status:()=>window.gl||'on',ask:()=>calls.push(['glowAsk']),preview:()=>calls.push(['glowTry'])};
window.NativeWidgets={show:j=>{window.glanced=j},canAdd:()=>true,add:w=>calls.push(['addWidget',w])};
window.NativeHealth={name:()=>'Health Connect',status:()=>window.hs||'none',ask:()=>calls.push(['healthAsk']),read:d=>calls.push(['healthRead',d])};
'''
def it(name,q,b,kc,p,c,f,src='label',conf='high',how='2 on the plate, label serving is 1'):
    return dict(name=name,count_seen=2,how_worked_out=how,basis=b,quantity=q,energy=kc,energy_unit='kcal',protein_g=p,carbs_g=c,fat_g=f,saturated_fat_g=min(1.2,f),sugar_g=4,fibre_g=3,sodium_mg=210,source=src,source_detail='Nutrition panel in photo 2' if src=='label' else 'woolworths.com.au',confidence=conf)
def reply(items,n,cover=None): return json.dumps(dict(stop_reason='end_turn',usage={'server_tool_use':{'web_search_requests':1}},content=[dict(type='text',text=json.dumps(dict(meal_name=n,items=items,meal_photo=cover,problem='')))]))
