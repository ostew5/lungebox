"""Carries on from further.py's network with movement beside the sound, and louder fans (fans.py, then measure.js).
   python moving.py DIR START.json OUT GROUP PASSES     GROUP 0 to 4 leaves that fifth of the people out and scores on them; -1 trains on everyone, for the app. Writes OUT.json for pack.py and OUT.json.check.json for test/stages.js."""
import sys,glob,os,json,base64,hashlib,random,time,numpy as np,torch,torch.nn as nn,torch.nn.functional as Fn
D,START,OUT,G,EP=sys.argv[1].rstrip('/')+'/',sys.argv[2],sys.argv[3],int(sys.argv[4]),int(sys.argv[5]);F=10;M=5;H=48
torch.manual_seed(0);random.seed(0);np.random.seed(0);torch.set_num_threads(4);of=lambda k,m:int(hashlib.md5(k.encode()).hexdigest(),16)%m
class Net(nn.Module):
    def __init__(s):
        super().__init__();s.c1=nn.Conv1d(1,16,9,3,4);s.c2=nn.Conv1d(16,24,7,2,3);s.c3=nn.Conv1d(24,32,5,5,0);s.f=nn.Linear(5*32+F+M,H);s.a=nn.GRU(H,H,batch_first=True,bidirectional=True);s.b=nn.GRU(2*H,H,batch_first=True,bidirectional=True);s.o=nn.Linear(2*H,4);s.d=nn.Dropout(.3)
    def forward(s,w,x):
        b,n,_=x.shape;y=w.reshape(b*n,1,150)/24
        for c in(s.c1,s.c2,s.c3):y=torch.relu(c(y))
        x=torch.relu(s.f(torch.cat([s.d(y.reshape(b,n,-1)),x],2)));x,_=s.a(s.d(x));x,_=s.b(s.d(x));return s.o(s.d(x))
def moved(r,n,thr,g=None):
    b=np.nan_to_num(r[:n*30])>thr;b=np.pad(b,(0,n*30-len(b)))
    if g is not None and g.random()<.5:b=b&(g.random(len(b))>g.uniform(0,.6))
    f=b.reshape(n,30).mean(1);o=np.zeros((n,M),'f4');o[:,0]=np.minimum(1,f*4)*2;c=np.r_[0,np.cumsum(f)];i=np.arange(n);lo,hi=np.maximum(0,i-5),np.minimum(n,i+6);o[:,1]=np.minimum(1,5*(c[hi]-c[lo])/(hi-lo))*2
    back=np.zeros(n);k=40
    for e in range(n):k=0 if f[e]>0 else k+1;back[e]=k
    k=40;fw=np.zeros(n)
    for e in range(n-1,-1,-1):k=0 if f[e]>0 else k+1;fw[e]=k
    o[:,2]=np.tanh(back/20);o[:,3]=np.tanh(fw/20);o[:,4]=1;return o
T0=dict(a=100,r=10,s=6)
def load(k):
    s=np.fromfile(f'{D}{k}.stage','i1').astype('i8');r=np.fromfile(f'{D}{k}.mv','f4');C=[]
    for c in range(3):
        f=np.nan_to_num(np.fromfile(f'{D}{k}.{c}.x','f4').reshape(-1,F));w=np.fromfile(f'{D}{k}.{c}.w','i1').reshape(-1,150);n=min(len(s),len(f),1400);C.append((w[:n],f[:n]))
    n=min(len(c[0]) for c in C);return k,C,s[:n],r
ks=sorted(os.path.basename(p)[:-6] for p in glob.glob(D+'*.stage'))
pid=lambda k:k[1:] if k[1]!='b' else k[1:-1]
te=lambda k:(of(pid(k),5)==G) if k[0]!='s' else of(k[1:],100)<18
va=lambda k:not te(k) and ((of(pid(k)+'v',8)==0) if k[0]!='s' else 18<=of(k[1:],100)<26)
A=[load(k) for k in ks];A=[a for a in A if (a[2]>=0).sum()>200];TE=[a for a in A if te(a[0])];VA=[a for a in A if va(a[0])];TR=[a for a in A if not te(a[0]) and not va(a[0])]
cut=lambda L,t,n:[a for a in L if a[0][0]==t][:n]
def item(a,c,train=False,mv=True):
    k,C,s,r=a;w,f=C[c];n=len(s);g=np.random.default_rng(random.randrange(1<<30)) if train else None
    m=moved(r,n,T0[k[0]]*(np.exp(g.normal(0,.5)) if train else 1),g) if mv else np.zeros((n,M),'f4');x=np.concatenate([f,m],1)
    if train and n>600:j=random.randrange(n-600);return w[j:j+600],x[j:j+600],s[j:j+600]
    return w,x,s
def pad(b):
    n=max(len(t[2]) for t in b);w=torch.zeros(len(b),n,150);f=torch.zeros(len(b),n,F+M);s=torch.full((len(b),n),-1)
    for i,t in enumerate(b):w[i,:len(t[0])]=torch.from_numpy(t[0]).float();f[i,:len(t[1])]=torch.from_numpy(t[1]);s[i,:len(t[2])]=torch.from_numpy(t[2])
    return w,f,s
def score(net,L,c,mv=True):
    net.eval();m=np.zeros((4,4));L=sorted(L,key=lambda a:len(a[2]))
    with torch.no_grad():
        for i in range(0,len(L),8):
            b=[item(a,c,mv=mv) for a in L[i:i+8]];w,x,s=pad(b);p=net(w,x).argmax(2).numpy();s=s.numpy();np.add.at(m,(s[s>=0],p[s>=0]),1)
    return m
def kappa(m):n=m.sum();a=np.trace(m)/n;e=(m.sum(0)*m.sum(1)).sum()/n**2;return (a-e)/(1-e+1e-9)
def show(m,t):print(f'{t:34}','kappa',round(kappa(m),3),'agree',round(np.trace(m)/m.sum(),3),'found',(np.diag(m)/m.sum(1)).round(2),'right',(np.diag(m)/m.sum(0)).round(2),flush=True)
def report(net,t):
    for ty,nm in(('r','real sound'),('s','simulated'),('a','healthy, wrist')):
        L=cut(TE,ty,80)
        if ty!='a':show(score(net,L,0),f'{t} {nm}, no fan')
        show(score(net,L,1),f'{t} {nm}, FAN')
        if t!='old':show(score(net,L,1,False),f'{t} {nm}, FAN, no movement')
J=json.load(open(START));S={k:torch.tensor(np.frombuffer(base64.b64decode(v['w']),'i1').astype('f4').reshape(v['shape'])*v['by']) for k,v in J.items()};S['f.weight']=torch.cat([S['f.weight'],torch.zeros(H,M)],1)
net=Net();net.load_state_dict(S)
if G>=0:report(net,'old')
rT,sT,aT=[cut(TR,t,9999) for t in'rsa'];NS=260;AR=1+160//len(aT);N=2*len(rT)+NS+min(160,AR*len(aT));B=8;LR=2e-3
opt=torch.optim.AdamW(net.parameters(),LR,weight_decay=2e-2);sch=torch.optim.lr_scheduler.OneCycleLR(opt,LR,total_steps=EP*(N//B+1)+5,pct_start=.15);cw=torch.tensor([1.3,.75,1.4,1.4]);best=(-1,None);t0=time.time()
for ep in range(EP):
    net.train();L=[item(a,random.randrange(3),True,random.random()>.2) for a in rT*2+random.sample(sT,NS)+(aT*AR)[:160]];random.shuffle(L);random.shuffle(aT);tot=0
    for i in range(0,len(L),B):
        w,x,s=pad(L[i:i+B]);x[:,:,:F]+=torch.randn(len(x),x.shape[1],F)*.1+torch.randn(len(x),1,F)*.1;w=w*(1+torch.randn(len(w),1,1)*.15)
        l=Fn.cross_entropy(net(w,x).reshape(-1,4),s.reshape(-1),weight=cw,ignore_index=-1,label_smoothing=.05);opt.zero_grad();l.backward();nn.utils.clip_grad_norm_(net.parameters(),1);opt.step();sch.step();tot+=l.item()
    v=[kappa(score(net,cut(VA,'r',30),0)),kappa(score(net,cut(VA,'r',30),1)),kappa(score(net,cut(VA,'s',25),0)),kappa(score(net,cut(VA,'s',25),1)),kappa(score(net,cut(VA,'a',20),1))];print(ep,round(tot*B/len(L),3),np.round(v,3),round(time.time()-t0),'s',flush=True)
    if sum(v)>best[0]:best=(sum(v),{k:q.clone() for k,q in net.state_dict().items()})
net.load_state_dict(best[1]);torch.save(best[1],OUT+'.pt')
if G>=0:report(net,'new')

# one night for test/stages.js, with the rounded weights the app gets
Q={k:(v.numpy(),float(v.abs().max()/127)) for k,v in best[1].items()};Q={k:(np.round(v/b),b) for k,(v,b) in Q.items()}
json.dump({k:{'shape':list(v.shape),'by':b,'w':base64.b64encode(v.astype('i1').tobytes()).decode()} for k,(v,b) in Q.items()},open(OUT+'.json','w'))
net.load_state_dict({k:torch.tensor((v*b).astype('f4')) for k,(v,b) in Q.items()});net.eval();w,x,_=item(cut(TE,'s',1)[0],0);w,x=w[200:260],x[200:260]
json.dump({'x':x[:,:F].ravel().round(4).tolist(),'moved':x[:,F:].ravel().round(4).tolist(),'wave':w.ravel().tolist(),'chances':net(torch.tensor(w)[None].float(),torch.tensor(x)[None]).softmax(2)[0].detach().numpy().ravel().round(4).tolist()},open(OUT+'.json.check.json','w'))
