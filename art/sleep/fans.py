"""Every night three times over, as recorded and with two louder fans, beside how much the person moved each second.
   python fans.py OUT BID ACC REAL REALBELTS SIM SIMNIGHTS
   BID: from bid.py. ACC: sleep-accel nights as .npz, s (movement a second, mm/s2) and stage. REAL and REALBELTS: PSG-Audio as 20 pitch bands ten times a second (half dB, name.0.npy and name.stage) and its chest belts (THO, ABD). SIM and SIMNIGHTS: the same for the made-up nights of sound.py, and get.py's nights.
   Writes name.0 to 2.f32 for measure.js, name.stage and name.mv. Nights already in OUT are skipped."""
import numpy as np,glob,os,sys
from concurrent.futures import ProcessPoolExecutor
O,BID,ACC,REAL,BELTS,SIM,NIGHTS=[a.rstrip('/')+'/' for a in sys.argv[1:8]];BD=[(3,6),(6,9),(9,12),(12,15)]
def fan(P,ok,g):
    fl=np.percentile(P[ok],15,axis=0)+1e-13;T=len(P);t=np.arange(T)/10;f=10**(np.interp(t,np.linspace(0,t[-1],12),g.normal(0,.4,12))/10)
    if g.random()<.4:f*=10**(g.uniform(.3,4)*np.sin(2*np.pi*t/g.uniform(3,12))/10)
    return P+(fl*10**((g.uniform(6,26)+np.cumsum(g.normal(0,.5,20)))/10)*f[:,None]*np.clip(g.normal(1,.25,(T,20)),.2,3)).astype('f4')
def loud(Q,ok):
    lo=np.stack([10*np.log10(Q[:,a:b].sum(1)*32768**2+1e-3) for a,b in BD]).mean(0);lo=np.round(np.clip(lo+30,0,125)*2)/2;lo[~ok]=np.nan;return lo.astype('f4')
def ratio(c):
    n=len(c)//10;s=c[:n*10].astype(float).reshape(n,10).std(1);b=np.array([np.median(s[max(0,i-600):i+600]) for i in range(0,n,60)]).repeat(60)[:n];return s/(b+1e-9)
def one(a):
    kind,p=a
    if kind=='bid':
        from datetime import datetime;from zoneinfo import ZoneInfo
        k=os.path.basename(p)[:-4];z=np.load(p);l=z['lab'];t=datetime.fromisoformat(str(z['rec']).strip("[]'")).replace(tzinfo=ZoneInfo('America/New_York')).timestamp();n=min(len(l),1400);st=np.array([{0:0,1:1,2:1,3:2,4:3}.get(int(x),-1) for x in l[:n]],'i1')
        o=int(round(t-np.floor(z['first'])));s=np.full(n*30,np.nan,'f4');i=np.arange(n*30)+o;v=(i>=0)&(i<len(z['s']));s[v]=z['s'][i[v]];st[np.isnan(s).reshape(n,30).mean(1)>.5]=-1
        if (st>=0).sum()<300:print('skip',k,o,(st>=0).sum());return
        z=dict(s=s)
    if kind=='acc':
        k=os.path.basename(p)[:-4];z=np.load(p);st=z['stage'];n=len(st)
    if kind in('acc','bid'):
        for c in(0,1,2):
            g=np.random.default_rng([c,int(k.strip('b'))]);P=np.ones((n*300,20),'f4')*1e-9;loud(fan(P,np.ones(n*300,bool),g),np.ones(n*300,bool)).tofile(f'{O}a{k}.{c}.f32')
        st.tofile(f'{O}a{k}.stage');z['s'][:n*30].astype('f4').tofile(f'{O}a{k}.mv');return
    k=os.path.basename(p)[:-6];src=REAL if kind=='real' else SIM;u=np.load(f'{src}{k}.0.npy');st=np.fromfile(p,'i1');n=min(len(st),len(u)//300);u=u[:n*300];ok=u[:,10]>0;P=(10**((u/2.-130)/10)).astype('f4');tag='r' if kind=='real' else 's'
    for c in(0,1,2):
        g=np.random.default_rng([c,int(''.join(x for x in k if x.isdigit()))]);Q=fan(P,ok,g) if c else P;loud(Q,ok).tofile(f'{O}{tag}{k}.{c}.f32')
    st[:n].tofile(f'{O}{tag}{k}.stage')
    if kind=='real':z=np.load(f'{BELTS}{k}.npz');r=np.maximum(ratio(z['THO']),0);r=np.maximum(r,ratio(z['ABD']))
    else:z=np.load(f'{NIGHTS}{k}.npz');r=ratio(z['chest'])
    m=np.zeros(n*30,'f4');m[:min(len(r),n*30)]=r[:n*30];m.tofile(f'{O}{tag}{k}.mv')
if __name__=='__main__':
    J=[('bid',p) for p in glob.glob(BID+'b*.npz')]+[('acc',p) for p in glob.glob(ACC+'*.npz')]+[('real',p) for p in glob.glob(REAL+'*.stage')]+[('sim',p) for p in glob.glob(SIM+'*.stage')];J=[j for j in J if not os.path.exists(O+{'bid':'a','acc':'a','real':'r','sim':'s'}[j[0]]+os.path.basename(j[1]).rsplit('.',1)[0]+'.mv')]
    with ProcessPoolExecutor(4) as X:list(X.map(one,J,chunksize=4))
