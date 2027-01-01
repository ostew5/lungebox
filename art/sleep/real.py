"""Real sound from a room microphone with a technician's stages: PSG-Audio (Korompili et al. 2021, CC BY 4.0), 191 people, about 600 GB.
Streams each recording and keeps only band levels, never the sound. Then writes the loudness the app would have kept, in the same files sound.py makes, as recorded (.0) and with room noise and fans added (.1, .2).
   python real.py DIR [how many people]"""
import json,re,os,sys,glob,hashlib,urllib.request,urllib.parse,collections,numpy as np,datetime as D
from concurrent.futures import ProcessPoolExecutor
H='https://huggingface.co/';S='datasets/dust-systems/psg-audio';U=H+S+'/resolve/main/';O=sys.argv[1]+'/';RATE,W,STEP,B=48000,3072,2400,40
mel=lambda f:2595*np.log10(1+f/700)
edge=700*(10**(np.linspace(mel(50),mel(7600),B+2)/2595)-1);mid=edge[1:-1];E=[200,450,900,1800,3500];BANDS=[np.where((mid>=a)&(mid<b))[0] for a,b in zip(E,E[1:])]
STAGE={'Wake':0,'NonREM1':1,'NonREM2':1,'NonREM3':2,'NonREM4':2,'REM':3}
get=lambda p:urllib.request.urlopen(U+urllib.parse.quote(p),timeout=90)
def levels(p):
    """Forty band levels, ten a second, from one part of a night, and when it started."""
    r=get(p);b=r.read(256);ns=int(b[252:256]);h=r.read(256*ns);at=lambda s,w:[h[ns*s+i*w:ns*s+(i+1)*w].decode('latin1').strip() for i in range(ns)]
    n=[int(x) for x in at(216,8)];m=at(0,16).index('Mic');assert n[m]==RATE;a0=sum(n[:m]);rec=sum(n);f=np.arange(520)*RATE/W
    M=np.array([np.clip(np.minimum((f-edge[i])/(edge[i+1]-edge[i]),(edge[i+2]-f)/(edge[i+2]-edge[i+1])),0,None) for i in range(B)],'f4');win=np.hanning(W).astype('f4');win/=np.sqrt((win**2).sum()*W/2);left=np.zeros(0,'f4');out=[]
    while 1:
        d=r.read(rec*60);k=len(d)//(rec*2)
        if not k:break
        x=np.concatenate([left,np.frombuffer(d[:k*rec*2],'<i2').reshape(k,rec)[:,a0:a0+RATE].reshape(-1)/np.float32(32768)]);c=(len(x)-W)//STEP+1
        out.append(np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x,W)[:c*STEP:STEP]*win,axis=1)[:,:520])**2@M.T);left=x[c*STEP:]
    P=np.concatenate(out);P=P[:len(P)//2*2];t=b[168:184].decode();return (P[::2]+P[1::2])/2,D.datetime.strptime(t[:8]+' '+t[8:],'%d.%m.%y %H.%M.%S')
def worse(P,ok,g):
    tilt=lambda:(lambda y:y-y.mean())(g.uniform(-15,5)*np.linspace(0,1,B)+g.normal(0,1.5,B).cumsum()*.5);low=np.percentile(P[ok],10,axis=0)+1e-12;T=len(P);t=np.arange(T)/10;f=10**(np.interp(t,np.linspace(0,t[-1],15),g.normal(0,.6,15))/10)
    if g.random()<.3: a,b=sorted(g.uniform(0,1,2));f*=10**(g.uniform(.5,4)*np.sin(2*np.pi*t/g.uniform(3,12))*((t/t[-1]>=a)&(t/t[-1]<=b))/10)  # a turning fan
    lift=low*10**((g.uniform(0,10)+tilt())/10);Q=P+lift*f[:,None]*np.clip(g.normal(1,.12,(T,B)),.3,2)
    for _ in range(g.poisson(T/36000*g.uniform(0,6))): i=g.integers(T);Q[i:i+int(g.uniform(5,300))]+=lift*10**((g.uniform(5,25)+tilt())/10)*g.uniform(.3,1)
    return Q
def night(a):
    k,parts,rml=a
    if os.path.exists(O+k+'.stage'):return
    t=get(rml).read().decode('utf8','replace');start=D.datetime.fromisoformat(re.search(r'<RecordingStart>(.*?)<',t)[1]);long=float(re.search(r'<RecordingStart>.*?<Duration>([\d.]+)',t,re.S)[1]);n=int(long//30);st=np.full(n,-1,'i1')
    q=[(x,float(y)) for x,y in re.findall(r'<Stage Type="(\w+)" Start="([\d.]+)"',re.search(r'<UserStaging>.*?<NeuroAdultAASMStaging>(.*?)</NeuroAdultAASMStaging>',t,re.S)[1])]+[('',long)]
    for (x,a),(_,b) in zip(q,q[1:]): st[round(a/30):round(b/30)]=STAGE.get(x,-1)
    P=np.zeros((n*300,B),'f4')
    for p in parts:
        try: x,at=levels(p)
        except Exception as e: print(p,repr(e),flush=True);continue   # one file in the mirror is broken
        o=int((at-start).total_seconds());o=o if 0<=o<long else (int(re.search(r'(?:%5B|\[)(\d+)',p)[1])-1)*3600;x=x[:max(0,n*300-o*10)];P[o*10:o*10+len(x)]=x
    ok=P.max(1)>0
    for c in range(3):
        Q=worse(P,ok,np.random.default_rng([c,int(k)])) if c else P;l=np.stack([10*np.log10(Q[:,i].sum(1)*32768**2+1e-3) for i in BANDS]).mean(0);l=np.round(np.clip(l+30,0,125)*2)/2;l[~ok]=np.nan;l.astype('f4').tofile(f'{O}{k}.{c}.f32')
    st.tofile(O+k+'.stage')
if __name__=='__main__':
    os.makedirs(O,exist_ok=True);F=[x['rfilename'] for x in json.load(urllib.request.urlopen(H+'api/'+S))['siblings']];people=collections.defaultdict(list)
    for x in F:
        if x.endswith('.edf'): people[x.split('/')[-1][:8]].append(x)
    with ProcessPoolExecutor(4) as X: list(X.map(night,[(k,v,next(x for x in F if x.startswith('V3/APNEA_RML/') and x.split('/')[-1].startswith(k))) for k,v in sorted(people.items())][:int(sys.argv[2]) if len(sys.argv)>2 else None]))
