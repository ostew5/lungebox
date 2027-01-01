"""Carries on from train.py's network with real bedroom-like sound (real.py) mixed into the simulated nights, so it gets better at real rooms without forgetting people who sleep well.
   python further.py REAL SIM START.pt OUT.json GROUP     GROUP 0 to 4 leaves that fifth of the real people out and scores on them; 9 trains on everyone, for the app. REAL and SIM have been through measure.js."""
import sys,glob,os,json,base64,hashlib,random,numpy as np,torch,torch.nn as nn,torch.nn.functional as Fn
REAL,SIM,START,OUT,G=sys.argv[1]+'/',sys.argv[2]+'/',sys.argv[3],sys.argv[4],int(sys.argv[5]);F=10;H=48;EP,NS,LR=8,300,1.5e-3
torch.manual_seed(0);random.seed(0);np.random.seed(0);torch.set_num_threads(4);of=lambda k,m:int(hashlib.md5(k.encode()).hexdigest(),16)%m
class Net(nn.Module):   # as in train.py
    def __init__(s):
        super().__init__();s.c1=nn.Conv1d(1,16,9,3,4);s.c2=nn.Conv1d(16,24,7,2,3);s.c3=nn.Conv1d(24,32,5,5,0);s.f=nn.Linear(5*32+F,H);s.a=nn.GRU(H,H,batch_first=True,bidirectional=True);s.b=nn.GRU(2*H,H,batch_first=True,bidirectional=True);s.o=nn.Linear(2*H,4);s.d=nn.Dropout(.3)
    def forward(s,w,x):
        b,n,_=x.shape;y=w.reshape(b*n,1,150)/24
        for c in (s.c1,s.c2,s.c3): y=torch.relu(c(y))
        x=torch.relu(s.f(torch.cat([s.d(y.reshape(b,n,-1)),x],2)));x,_=s.a(s.d(x));x,_=s.b(s.d(x));return s.o(s.d(x))
def load(d,k,c):
    f=np.nan_to_num(np.fromfile(f'{d}{k}.{c}.x','f4').reshape(-1,F));s=np.fromfile(f'{d}{k}.stage','i1').astype('i8');w=np.fromfile(f'{d}{k}.{c}.w','i1').reshape(-1,150);n=min(len(f),len(s),len(w),1400);s=s[:n];s[(f[:n]==0).all(1)]=-1;return w[:n],f[:n],s
def pad(b):
    n=max(len(t[2]) for t in b);w=torch.zeros(len(b),n,150);f=torch.zeros(len(b),n,F);s=torch.full((len(b),n),-1)
    for i,t in enumerate(b): w[i,:len(t[0])]=torch.from_numpy(t[0]).float();f[i,:len(t[1])]=torch.from_numpy(t[1]);s[i,:len(t[2])]=torch.from_numpy(t[2])
    return w,f,s
def score(net,S):
    net.eval();m=np.zeros((4,4))
    with torch.no_grad():
        for t in S: p=net(*pad([t])[:2])[0].argmax(1).numpy();ok=t[2]>=0;np.add.at(m,(t[2][ok],p[ok]),1)
    return m
def kappa(m): n=m.sum();a=np.trace(m)/n;e=(m.sum(0)*m.sum(1)).sum()/n**2;return (a-e)/(1-e+1e-9)
def show(m,t): print(t,'kappa',round(kappa(m),3),'agree',round(np.trace(m)/m.sum(),3),'found (awake light deep rem)',(np.diag(m)/m.sum(1)).round(2),'right when named',(np.diag(m)/m.sum(0)).round(2),flush=True)
names=lambda d:sorted(os.path.basename(p)[:-6] for p in glob.glob(d+'*.stage'));copies=lambda k:sorted(int(p.split('.')[-2]) for p in glob.glob(f'{SIM}{k}.*.x'))
A={k:[load(REAL,k,c) for c in range(3)] for k in names(REAL)};A={k:v for k,v in A.items() if (v[0][2]>=0).sum()>200}
rest=[k for k in A if of(k,5)!=G];va=[k for k in rest if of(k+'v',8)==0];tr=[k for k in rest if k not in va];te=[k for k in A if of(k,5)==G]
# the same people held out of the simulated nights as in train.py
T=[[load(SIM,k,c) for c in copies(k)[:2]] for k in names(SIM) if of(k,100)>=26];V=[load(SIM,k,copies(k)[0]) for k in names(SIM) if 18<=of(k,100)<26][:50];X=[load(SIM,k,copies(k)[0]) for k in names(SIM) if of(k,100)<18][:100]
net=Net();net.load_state_dict(torch.load(START));opt=torch.optim.AdamW(net.parameters(),LR,weight_decay=2e-2);N=NS+2*len(tr);sch=torch.optim.lr_scheduler.OneCycleLR(opt,LR,total_steps=EP*(N//6+1)+5,pct_start=.15);best=(-1,None);cw=torch.tensor([1.3,.75,1.4,1.4])
if te: show(score(net,[A[k][0] for k in te]),'before')
for ep in range(EP):
    net.train();L=[random.choice(A[k]) for k in tr for _ in range(2)]+[random.choice(t) for t in random.sample(T,NS)];random.shuffle(L)
    for i in range(0,len(L),6):
        w,f,s=pad(L[i:i+6]);f=f+torch.randn_like(f)*.1+torch.randn(len(f),1,F)*.1;w=w*(1+torch.randn(len(w),1,1)*.15)
        l=Fn.cross_entropy(net(w,f).reshape(-1,4),s.reshape(-1),weight=cw,ignore_index=-1,label_smoothing=.05);opt.zero_grad();l.backward();nn.utils.clip_grad_norm_(net.parameters(),1);opt.step();sch.step()
    a,b=kappa(score(net,[A[k][0] for k in va])),kappa(score(net,V));print(ep,'real',round(a,3),'simulated',round(b,3),flush=True)
    if a+b>best[0]: best=(a+b,{k:v.clone() for k,v in net.state_dict().items()})
net.load_state_dict(best[1])
if te: show(score(net,[A[k][0] for k in te]),'after, real');show(score(net,[A[k][1] for k in te]),'after, noisier')
show(score(net,X),'after, simulated')
by={k:float(v.abs().max()/127) for k,v in best[1].items()};whole={k:np.round(v.numpy()/by[k]) for k,v in best[1].items()}
json.dump({k:{'shape':list(v.shape),'by':by[k],'w':base64.b64encode(v.astype(np.int8).tobytes()).decode()} for k,v in whole.items()},open(OUT,'w'))
# one night for test/stages.js, with the rounded weights the app gets
net.load_state_dict({k:torch.tensor(v*by[k]) for k,v in whole.items()});net.eval();w,x,_=X[0];w,x=w[200:260],x[200:260]
json.dump({'x':x.ravel().round(4).tolist(),'wave':w.ravel().tolist(),'chances':net(torch.tensor(w)[None].float(),torch.tensor(x)[None]).softmax(2)[0].detach().numpy().ravel().round(4).tolist()},open(OUT+'.check.json','w'))
