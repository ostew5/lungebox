"""The small model that learns from the runs: python learn.py folder [out.pt]. The folder holds jobs.json (trial.py), sets/ and results/NAME/steps/ (farm.py).
A muscle first goes along with the bones it hangs between, which needs no learning. What is left (bulging, sliding, being pushed aside) is written as a few shapes per muscle, and a small network says how much of each, from the pose, the person's measurements and how hard every muscle pulls.
It is always marked on people it has never seen: runs are held back whole, a few at a time."""
import sys,os,json,glob,types,time,numpy as np,torch,scipy.sparse.linalg as sl
from body import Body,split,muscle,marks,turn_axis,cross,group,FILLING
from belly import skin
KEEP,FOLDS=int(os.environ.get('KEEP',16)),int(os.environ.get('FOLDS',4));STEPS=int(os.environ.get('STEPS',3000))
D=torch.float64;dev='cuda' if torch.cuda.is_available() else 'cpu'
def rig(z,names,palm,back,weigh):
    """Where the bones of this person go, and, if weigh, which bones each surface spot follows."""
    all_=[str(q) for q in z['names']];s=Body.__new__(Body);s.dev='cpu';s.B=1;s.back=back;s.palm=palm;s.t=lambda a,d=D:torch.as_tensor(np.array(a),dtype=d);s.I=torch.eye(3,dtype=D);G=np.array([split(str(b),back,palm) for b in z['bones']]);s.ELB=s.t(marks(z));s.joints(z,G)
    if weigh:
        near=s.nearest(z,G) if back else None;s.names=names;s.full=[n==FILLING for n in names];s.ms=[muscle(z,all_.index(n),G,near,back or palm) for n in names]
        s.mus=s.t(np.concatenate([np.full(m.N,i) for i,m in enumerate(s.ms)]),torch.long)
        for m in s.ms: m.sl=sl
        W=s.pull()
    s.J={k:s.t(v) for k,v in s.J.items()};s.Ax=s.t(turn_axis());s.Lx=s.t(cross(np.array([1.,0,0])));return (s,W) if weigh else s
def read(folder):
    jobs=[j for j in json.load(open(folder+'/jobs.json')) if glob.glob(f"{folder}/results/{j['name']}/steps/*.npz")];A=[];ref=None
    for r,j in enumerate(jobs):
        z=np.load(os.path.join(folder,j['set']));files=sorted(glob.glob(f"{folder}/results/{j['name']}/steps/*.npz"),key=os.path.getmtime);d0=np.load(files[0]);names=[str(n) for n in d0['names']];all_=[str(q) for q in z['names']]
        if ref is None:   # the same bones for everyone: palm and back count as moving if they do in any run
            b=np.array([[float(v) for v in q['bend'].split(',')] for q in jobs]);palm=bool(b[:,8].any());back=bool(b[:,[4,5,11,12,13,14]].any());s,W=rig(z,names,palm,back,True);at=np.cumsum([0]+[m.N for m in s.ms]);S=[np.unique(skin(m.T)) for m in s.ms];pick=np.concatenate([a+q for a,q in zip(at,S)]);who=np.concatenate([np.full(len(q),i) for i,q in enumerate(S)]);w=torch.stack([W[k][pick] for k in W],1);w=torch.cat([1-w.sum(1,keepdim=True),w],1);ref=(names,[0,*W],w,S,who)   # whatever no other bone claims goes with the upper arm, which is where our frame sits
        assert names==ref[0],'every run must have the same muscles';s=rig(z,names,palm,back,False);X=torch.as_tensor(np.concatenate([z[f'X{all_.index(n)}'][q] for n,q in zip(names,S)]),dtype=D);body=[np.log(v) for v in j['body'].values()]+[np.log(j['muscle']),np.log(j['limbs'])]
        for f in files:
            d=np.load(f);now=torch.as_tensor(d['now'][:1],dtype=D);fr=s.frames(now[:,0],now[:,1:]);R=torch.stack([fr[b][0][0] for b in ref[1]]);t=torch.stack([fr[b][1][0] for b in ref[1]]);x0=torch.einsum('vb,bac,vc->va',w,R,X)+w@t;u,_,v=torch.linalg.svd(torch.einsum('vb,bac->vac',w,R));Q=u@v;x=torch.as_tensor(np.concatenate([d[f'x{i}'][0][q] for i,q in enumerate(S)]),dtype=D);home=lambda y:((y-fr[4][1][0])@fr[4][0][0])
            A.append(dict(run=r,r=torch.einsum('vac,va->vc',Q,x-x0).float(),q=np.r_[np.radians(d['now'][0]),np.sin(np.radians(d['now'][0])),body,d['efforts']],left=float(d['left'])))
        print(j['name'],len(files),'states',flush=True)
    return ref,A,jobs
class Net(torch.nn.Module):
    def __init__(s,a,b,h=96): super().__init__();s.f=torch.nn.Sequential(torch.nn.Linear(a,h),torch.nn.SiLU(),torch.nn.Dropout(.1),torch.nn.Linear(h,h),torch.nn.SiLU(),torch.nn.Linear(h,b));s.g=torch.nn.Linear(a,b)
    def forward(s,x): return s.f(x)+s.g(x)
def fit(Y,q,who,nm):
    """Shapes per muscle, then the network. Y: state by spot by 3."""
    mean=Y.mean(0);P,C,col=[],[],[]
    for i in range(nm):
        k=torch.as_tensor(who==i,device=Y.device);y=(Y-mean)[:,k].flatten(1);u,e,v=torch.linalg.svd(y,full_matrices=False);n=min(KEEP,len(Y)-1);P.append(v[:n]);C.append(y@v[:n].T);col+=[i]*n
    C=torch.cat(C,1);far=C.pow(2).mean(0).sqrt().clamp(min=1e-6);m,d=q.mean(0),q.std(0);d=torch.where(d>1e-4,d,torch.inf);torch.manual_seed(0);net=Net(q.shape[1],C.shape[1]).to(Y.device);o=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=.05);l=torch.optim.lr_scheduler.CosineAnnealingLR(o,STEPS);a=(q-m)/d;scale=far.pow(2).sum().sqrt()
    for _ in range(STEPS): i=torch.randint(len(a),(min(64,len(a)),),device=a.device);loss=(((net(a[i]+.03*torch.randn_like(a[i]))*far-C[i])/scale)**2).sum(1).mean();o.zero_grad();loss.backward();o.step();l.step()
    net.eval();return dict(mean=mean,P=P,far=far,m=m,d=d,net=net)
def guess(M,q,who):
    with torch.no_grad(): c=M['net']((q-M['m'])/M['d'])*M['far']
    out=M['mean'].expand(len(q),-1,-1).clone();a=0
    for i,p in enumerate(M['P']): k=torch.as_tensor(who==i,device=q.device);out[:,k]+=(c[:,a:a+len(p)]@p).view(len(q),-1,3);a+=len(p)
    return out
def best(M,Y,who):   # as near as these shapes could come, with a perfect network
    out=M['mean'].expand(len(Y),-1,-1).clone()
    for i,p in enumerate(M['P']): k=torch.as_tensor(who==i,device=Y.device);out[:,k]+=((Y-M['mean'])[:,k].flatten(1)@p.T@p).view(len(Y),-1,3)
    return out
if __name__=='__main__':
    (names,bones,w,S,who),A,jobs=read(sys.argv[1]);run=np.array([a['run'] for a in A]);Y=torch.stack([a['r'] for a in A]).to(dev);q=torch.as_tensor(np.stack([a['q'] for a in A]),dtype=torch.float32,device=dev);print(len(A),'states of',len(jobs),'people,',Y.shape[1],'surface points,',len(names),'muscles');E={k:torch.zeros(Y.shape[:2]) for k in ('with the bones only','small model','its shapes at best')};runs=np.unique(run)
    for f in range(min(FOLDS,len(runs))):
        te=np.isin(run,runs[f::FOLDS]);tr=~te
        if not te.any() or not tr.any(): continue
        t0=time.time();M=fit(Y[tr],q[tr],who,len(names));y=Y[te]
        for k,g in zip(E,(torch.zeros_like(y),guess(M,q[te],who),best(M,y,who))): E[k][te]=((g-y).norm(dim=2)*1e3).cpu()
        print('held back',[jobs[r]['name'] for r in runs[f::FOLDS]],round(time.time()-t0),'s',flush=True)
    for k,e in E.items(): e=e.numpy();print(f'{k:22s} mm: typical {np.median(e):.2f}, 95% within {np.percentile(e,95):.2f}, worst {e.max():.1f}')
    e=E['small model'].numpy();o=sorted(((float(np.percentile(e[:,who==i],95)),float(np.median(e[:,who==i])),n) for i,n in enumerate(names)),reverse=True)[:8];print('worst muscles (95%, typical):',[(n[:28],round(a,1),round(b,1)) for a,b,n in o]);print('by person (typical, 95%):',[(jobs[r]['name'],round(float(np.median(e[run==r])),1),round(float(np.percentile(e[run==r],95)),1)) for r in runs])
    if len(sys.argv)>2: M=fit(Y,q,who,len(names));torch.save(dict(names=names,bones=bones,w=w.float(),S=S,mean=M['mean'].cpu(),P=[p.cpu() for p in M['P']],far=M['far'].cpu(),m=M['m'].cpu(),d=M['d'].cpu(),net=M['net'].cpu().state_dict(),runs=[j['name'] for j in jobs]),sys.argv[2]);print('saved',os.path.getsize(sys.argv[2])//1024,'KB')
