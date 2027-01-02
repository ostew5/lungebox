"""How much healthy people moved in bed each second, with stages from a headband checked by an expert: BIDSleep (doi 10.13026/rees-1092, ODC-By 1.0).   python bid.py OUT
   Reads only the files it needs out of the 6 GB zip."""
import sys,io,os,re,struct,zlib,time,urllib.request,numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy.io import loadmat
Z='https://physionet.org/content/bidsleep-dataset/get-zip/1.0.1/'
def rng(a,b,t=4):
    for i in range(t):
        try:
            r=urllib.request.urlopen(urllib.request.Request(Z,headers={'Range':f'bytes={a}-{b}'}),timeout=120);assert r.status==206,r.status;return r.read()
        except Exception as e:
            if i==t-1:raise
            time.sleep(4*(i+1))
def index():
    N=6354227911;t=rng(N-200000,N-1);i=t.rfind(b'PK\x05\x06');n,sz,off=struct.unpack('<HII',t[i+10:i+20])
    if off==0xffffffff or n==0xffff:
        j=t.rfind(b'PK\x06\x06');n,=struct.unpack('<Q',t[j+32:j+40]);sz,off=struct.unpack('<QQ',t[j+40:j+56])
    c=t[len(t)-(N-off):] if N-off<=len(t) else rng(off,off+sz-1);o={};p=0
    for _ in range(n):
        m,cs,us,nl,xl,cl=struct.unpack('<H',c[p+10:p+12])[0],*struct.unpack('<II',c[p+20:p+28]),*struct.unpack('<HHH',c[p+28:p+34]);lo,=struct.unpack('<I',c[p+42:p+46]);nm=c[p+46:p+46+nl].decode();x=c[p+46+nl:p+46+nl+xl]
        k=0
        while k<len(x):
            h,s=struct.unpack('<HH',x[k:k+4])
            if h==1:
                v=list(struct.unpack('<%dQ'%(s//8),x[k+4:k+4+s//8*8]))
                if us==0xffffffff:us=v.pop(0)
                if cs==0xffffffff:cs=v.pop(0)
                if lo==0xffffffff:lo=v.pop(0)
            k+=4+s
        o[nm]=(lo,cs,us,m);p+=46+nl+xl+cl
    return o
def get(e):
    lo,cs,us,m=e;b=rng(lo,lo+30+400+cs);nl,xl=struct.unpack('<HH',b[26:30]);d=b[30+nl+xl:30+nl+xl+cs];return zlib.decompress(d,-15) if m==8 else d
from concurrent.futures import ThreadPoolExecutor
O=sys.argv[1].rstrip('/')+'/';I=index();P=sorted({k.rsplit('/',1)[0] for k in I if k.endswith('motion.csv')})
def ready(p):return int(re.search(r'/(\d+)$',p)[1])
by={}
for p in sorted(P,key=lambda p:(p.split('/')[-2],ready(p))):by.setdefault(p.split('/')[-2],[]).append(p)
J=[v[i] for i in range(4) for v in by.values() if len(v)>i]
def one(p):
    k=p.split('/')[-2][6:]+p.split('/')[-1]
    if os.path.exists(O+k+'.npz'):return
    try:
        m=loadmat(io.BytesIO(get(I[p+'/labels.mat'])));t0=m['recStart'];lab=np.asarray(m['expert_label']).ravel().astype(int)
        a=np.loadtxt(io.BytesIO(get(I[p+'/motion.csv'])),delimiter=',',skiprows=1,dtype='f8')
        sec=(a[:,0]-np.floor(a[0,0])).astype(int);n=sec[-1]+1;c=np.bincount(sec,minlength=n);s=np.zeros(n)
        for j in(1,2,3):
            u=np.bincount(sec,a[:,j],n)/np.maximum(c,1);q=np.bincount(sec,a[:,j]**2,n)/np.maximum(c,1);s=np.maximum(s,np.sqrt(np.maximum(q-u*u,0))*9810)
        s[c==0]=np.nan;np.savez(O+k+'.npz',rec=str(np.asarray(t0).ravel()),lab=lab,first=a[0,0],s=s.astype('f4'));print(k,np.asarray(t0).ravel(),a[0,0],len(lab)/120,n/3600,flush=True)
    except Exception as e:print(k,repr(e),flush=True)
with ThreadPoolExecutor(8) as X:list(X.map(one,J))
