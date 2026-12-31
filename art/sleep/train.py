"""Trains the small network that names each half minute, and scores it on people it never saw.   python train.py DIR OUT.json [passes]
Each half minute it gets the breathing measurements and the loudness itself (core/stages.js makes both), then reads the whole night forwards and backwards."""
import sys,glob,os,json,base64,numpy as np,torch,torch.nn as nn,random
D,OUT,EP=sys.argv[1],sys.argv[2],int(sys.argv[3]) if len(sys.argv)>3 else 14; F=10; H=48; NAMES=['awake','light','deep','rem']
torch.manual_seed(0); random.seed(0); np.random.seed(0); torch.set_num_threads(4)
def load(p):
    b=p[:-2]; x=np.fromfile(p,np.float32).reshape(-1,F); w=np.fromfile(b+'.w',np.int8).reshape(-1,150); s=np.fromfile(b.rsplit('.',1)[0]+'.stage',np.int8).astype(np.int64); n=min(len(x),len(w),len(s),1300)
    return torch.tensor(np.nan_to_num(x[:n])),torch.tensor(w[:n]),torch.tensor(s[:n]),np.fromfile(b+'.clear',np.float32)[:n]
# Split by person, on a hash of the record's name, so more nights never move someone from the test to training.
import hashlib
who=sorted(os.path.basename(p)[:-6] for p in glob.glob(D+'/*.stage')); part=lambda w:int(hashlib.md5(w.encode()).hexdigest(),16)%100
test,val,train=[w for w in who if part(w)<18],[w for w in who if 18<=part(w)<26],[w for w in who if part(w)>=26]
get=lambda ws:[l for l in ([load(p) for p in sorted(glob.glob(f'{D}/{w}.*.x'))] for w in ws) if l]
T,V,X=get(train),get(val),get(test); print('people',len(T),len(V),len(X),flush=True)
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.c1=nn.Conv1d(1,16,9,3,4); s.c2=nn.Conv1d(16,24,7,2,3); s.c3=nn.Conv1d(24,32,5,5,0); s.f=nn.Linear(5*32+F,H)
        s.a=nn.GRU(H,H,batch_first=True,bidirectional=True); s.b=nn.GRU(2*H,H,batch_first=True,bidirectional=True); s.o=nn.Linear(2*H,4); s.d=nn.Dropout(.3)
    def forward(s,x,w):
        b,n,_=x.shape; y=w.reshape(b*n,1,150)/24; y=torch.relu(s.c1(y)); y=torch.relu(s.c2(y)); y=torch.relu(s.c3(y)).reshape(b,n,-1)
        x=torch.relu(s.f(torch.cat([s.d(y),x],2))); x,_=s.a(s.d(x)); x,_=s.b(s.d(x)); return s.o(s.d(x))
def pad(b): n=max(len(t[0]) for t in b); q=lambda t,v=0:nn.functional.pad(t,((0,0) if t.dim()>1 else ())+(0,n-len(t)),value=v); return torch.stack([q(t[0]) for t in b]),torch.stack([q(t[1]).float() for t in b]),torch.stack([q(t[2],-1) for t in b])
def table(sets,net):
    net.eval(); per=[]
    with torch.no_grad():
        for i in range(0,len(sets),8):
            b=sets[i:i+8]; x,w,s=pad(b); P=net(x,w).softmax(2).numpy()
            for (_,_,s,c),p in zip(b,P): s=s.numpy(); ok=s>=0; per.append((s[ok],p[:len(s)][ok],c[ok]))
    return per
def cm(s,p): m=np.zeros((4,4)); np.add.at(m,(s,p),1); return m
def kappa(m): n=m.sum(); a=np.trace(m)/n; e=(m.sum(0)*m.sum(1)).sum()/n**2; return (a-e)/(1-e+1e-9)
total=lambda per:sum(cm(s,p.argmax(1)) for s,p,_ in per)
flat=lambda P:[t for l in P for t in l]
cw=torch.tensor([1.1,.8,1.3,1.2]); net=Net(); opt=torch.optim.AdamW(net.parameters(),2e-3,weight_decay=1e-2); B=8; steps=EP*((len(T)*2)//B+1); sch=torch.optim.lr_scheduler.OneCycleLR(opt,4e-3,total_steps=steps+5); best=(-1,None)
for ep in range(EP):
    net.train(); L=[t for l in T for t in random.sample(l,min(2,len(l)))]; random.shuffle(L); tot=0
    for i in range(0,len(L),B):
        x,w,s=pad(L[i:i+B]); x=x+torch.randn(len(x),1,F)*.1+torch.randn_like(x)*.1; w=w*(1+torch.randn(len(w),1,1)*.15)+torch.randn_like(w)*2
        l=nn.functional.cross_entropy(net(x,w).reshape(-1,4),s.reshape(-1),weight=cw,ignore_index=-1,label_smoothing=.05); opt.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(net.parameters(),1); opt.step(); sch.step(); tot+=l.item()
    kv=kappa(total(table(flat(V),net))); print(ep,round(tot/(len(L)/B),3),'val kappa',round(kv,3),flush=True)
    if kv>best[0]: best=(kv,{k:v.clone() for k,v in net.state_dict().items()}); torch.save(best[1],OUT+'.pt')
net.load_state_dict(best[1]); per=table(flat(X),net); m=total(per)
print('TEST kappa',round(kappa(m),3),'agree',round(np.trace(m)/m.sum(),3)); print('found (row = lab: awake light deep rem)'); print((m/m.sum(1,keepdims=True)).round(2)); print('right when named',(np.diag(m)/m.sum(0)).round(2))
ks=np.array([kappa(cm(s,p.argmax(1))) for s,p,_ in per]); print('nights, worst tenth / middle / best tenth',np.quantile(ks,[.1,.5,.9]).round(2))
sure=np.array([p.max(1).mean() for _,p,_ in per]); q=np.quantile(sure,[0,.25,.5,.75,1]); print('by how sure the network was',[(round(q[i],2),round(float(np.median(ks[(sure>=q[i])&(sure<=q[i+1])])),2)) for i in range(4)])
S,P=np.concatenate([p[0] for p in per]),np.concatenate([p[1] for p in per])
for c in (.4,.5,.6): ok=P.max(1)>=c; print('sure at',c,'covers',round(ok.mean(),2),'agree',round((S[ok]==P[ok].argmax(1)).mean(),3))
R={}
for j,nm in enumerate(NAMES):
    a=np.array([(s==j).sum()/2 for s,_,_ in per]); b=np.array([p[:,j].sum()/2 for _,p,_ in per]); h=np.array([(p.argmax(1)==j).sum()/2 for _,p,_ in per]); print(nm,'typical miss by most likely',round(np.abs(a-h).mean()),'by adding chances',round(np.abs(a-b).mean()),'bias',round((b-a).mean()),'guessing the average',round(np.abs(a-np.median(a)).mean()),'follows',round(np.corrcoef(a,b)[0,1],2))
wk=m; print('sleep found',round(wk[1:,1:].sum()/wk[1:].sum(),3),'awake found',round(wk[0,0]/wk[0].sum(),3))
json.dump({k:{'shape':list(v.shape),'by':float(np.abs(v).max()/127),'w':base64.b64encode(np.round(v/(np.abs(v).max()/127)).astype(np.int8).tobytes()).decode()} for k,v in ((k,v.numpy()) for k,v in best[1].items())},open(OUT,'w'))
# One night for test/stages.js to check the app's own arithmetic against, with the rounded weights the app gets
q={k:torch.tensor(np.round(v/(np.abs(v).max()/127))*(np.abs(v).max()/127)) for k,v in ((k,v.numpy()) for k,v in best[1].items())}; net.load_state_dict(q); net.eval(); x,w,s,_=X[0][0]; x,w=x[200:260],w[200:260]
json.dump({'x':x.numpy().ravel().round(4).tolist(),'wave':w.numpy().ravel().tolist(),'chances':net(x[None],w[None].float()).softmax(2)[0].detach().numpy().ravel().round(4).tolist()},open(OUT+'.check.json','w'))
