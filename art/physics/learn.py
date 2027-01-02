"""The small model that learns from the runs: python learn.py folder [out.npz]. A folder (or several, with commas) holds jobs.json (trial.py), sets/ and results/NAME/steps/ (farm.py).
A muscle first goes along with the bones it hangs between, which needs no learning. What is left (bulging, sliding, being pushed aside) is written as a few shapes per muscle. How much of each comes from the learned positions most like this one:
where the muscle's own ends have gone, seen from the bone it starts on, the pose, the person's measurements and how hard every muscle pulls. What counts as alike is found for each muscle from the runs, a few minutes in all. Small enough for a phone.
It is always marked on people it has never seen: runs are held back whole, a few at a time."""
import sys,os,json,glob,time,numpy as np,torch,scipy.sparse.linalg as sl
from body import Body,split,muscle,marks,turn_axis,cross,FILLING
from belly import skin
KEEP,FOLDS=int(os.environ.get('KEEP',24)),int(os.environ.get('FOLDS',4));LIKE=dict(ends=1.,pose=.3,person=.3,own=.5,others=.2);NOISE,LINE,SAME=.01,1.,.05   # how much each kind of likeness counts to begin with; tune() then finds it for every muscle from the runs
STEPS=int(os.environ.get('STEPS',60))
D=torch.float64
def rig(z,names,palm,back,weigh):
    """Where the bones of this person go, and, if weigh, which bones each surface spot follows."""
    all_=[str(q) for q in z['names']];s=Body.__new__(Body);s.dev='cpu';s.B=1;s.back=back;s.palm=palm;s.t=lambda a,d=D:torch.as_tensor(np.array(a),dtype=d);s.I=torch.eye(3,dtype=D);G=np.array([split(str(b),back,palm) for b in z['bones']]);s.ELB=s.t(marks(z));s.joints(z,G)
    if weigh:
        near=s.nearest(z,G) if back else None;s.names=names;s.full=[n==FILLING for n in names];s.ms=[muscle(z,all_.index(n),G,near,back or palm) for n in names]
        s.mus=s.t(np.concatenate([np.full(m.N,i) for i,m in enumerate(s.ms)]),torch.long)
        for m in s.ms: m.sl=sl
        W=s.pull()
    s.J={k:s.t(v) for k,v in s.J.items()};s.Ax=s.t(turn_axis());s.Lx=s.t(cross(np.array([1.,0,0])));return (s,W) if weigh else s
def ends(ms,X):
    """The middle of each hold of each muscle, the one it is seen from first: the trunk if it has one, then shoulder, then the largest."""
    out=[]
    for m,x in zip(ms,X):
        h=[(int(b),x[m.fix&(m.bone==b)].mean(0).astype(float),int((m.fix&(m.bone==b)).sum())) for b in np.unique(m.bone[m.fix])];out.append(sorted(h,key=lambda c:(-2 if c[0] in (4,15) else -1 if c[0] in (2,3) else 0,-c[2])))
    return out
def moved(h,fr):
    """How the other holds have moved and turned, seen from the first."""
    a,ca,_=h[0];Ra,ta=(v[0].numpy() for v in fr[a]);g=[]
    for b,c,_ in h[1:]: Rb,tb=(v[0].numpy() for v in fr[b]);y=Ra.T@(Rb@c+tb-ta);l,L=np.linalg.norm(y-ca),np.linalg.norm(c-ca);g+=[(y-c)/.1,(y-ca)/l,[4*(l/L-1)],(Ra.T@Rb).ravel()]
    return np.concatenate(g) if g else np.zeros(1)
def facing(x,f):   # which way is out at each spot of the skin, standing at rest
    c=np.cross(x[f[:,1]]-x[f[:,0]],x[f[:,2]]-x[f[:,0]]);v=np.zeros((len(x),3))
    for k in range(3): np.add.at(v,f[:,k],c)
    return v/np.linalg.norm(v,axis=1,keepdims=True).clip(1e-12)
def read(folder):
    jobs=[{**j,'at':f} for f in folder.split(',') for j in json.load(open(f+'/jobs.json')) if glob.glob(f"{f}/results/{j['name']}/steps/*.npz")];A=[];ref=None
    for r,j in enumerate(jobs):
        folder=j['at'];z=np.load(os.path.join(folder,j['set']));files=sorted(glob.glob(f"{folder}/results/{j['name']}/steps/*.npz"),key=os.path.getmtime);names=[str(n) for n in np.load(files[0])['names']];all_=[str(q) for q in z['names']]
        if ref is None:   # the same bones for everyone: palm and back count as moving if they do in any run
            b=np.array([[float(v) for v in q['bend'].split(',')] for q in jobs]);palm=bool(b[:,8].any());back=bool(b[:,[4,5,11,12,13,14]].any());s,W=rig(z,names,palm,back,True);at=np.cumsum([0]+[m.N for m in s.ms]);S=[np.unique(skin(m.T)) for m in s.ms];pick=np.concatenate([a+q for a,q in zip(at,S)]);who=np.concatenate([np.full(len(q),i) for i,q in enumerate(S)]);ms=s.ms
            w=torch.stack([W[k][pick] for k in W],1);w=torch.cat([1-w.sum(1,keepdim=True),w],1);ref=(names,[0,*W],w,S,who)   # whatever no other bone claims goes with the upper arm, which is where our frame sits
        assert names==ref[0],'every run must have the same muscles';s=rig(z,names,palm,back,False);full=[z[f'X{all_.index(n)}'] for n in names];h=ends(ms,full);X=torch.as_tensor(np.concatenate([x[q] for x,q in zip(full,S)]),dtype=D);body=[np.log(v) for v in j['body'].values()]+[np.log(j['muscle']),np.log(j['limbs'])]
        out=torch.as_tensor(np.concatenate([facing(x,skin(m.T))[q] for x,m,q in zip(full,ms,S)]))
        for f in files:
            d=np.load(f);now=torch.as_tensor(d['now'][:1],dtype=D);fr=s.frames(now[:,0],now[:,1:]);R=torch.stack([fr[b][0][0] for b in ref[1]]);t=torch.stack([fr[b][1][0] for b in ref[1]]);x0=torch.einsum('vb,bac,vc->va',w,R,X)+w@t;u,_,v=torch.linalg.svd(torch.einsum('vb,bac->vac',w,R));Q=u@v;x=torch.as_tensor(np.concatenate([d[f'x{i}'][0][q] for i,q in enumerate(S)]),dtype=D)
            A.append(dict(run=r,r=torch.einsum('vac,va->vc',Q,x-x0).float(),ends=[moved(q,fr) for q in h],pose=np.radians(d['now'][0]),person=np.array(body),pull=d['efforts'],out=out.float(),left=float(d['left'])))
        print(j['name'],len(files),'states',flush=True)
    return ref,A,jobs
def table(A,i):
    """What is known about each state, for muscle i: one row a state, and how much each column counts to begin with."""
    X,G=[],[]
    for q in ('ends','pose','person','pull'):
        v=np.stack([a['ends'][i] if q=='ends' else a[q] for a in A]).astype(float);n=v.shape[1];vary=max(int((v.std(0)>1e-6).sum()),1)
        X.append(v);G.append(np.where(np.arange(n)==i,LIKE['own'],LIKE['others']/np.sqrt(vary)) if q=='pull' else np.full(n,LIKE[q]/np.sqrt(vary)))
    return np.concatenate(X,1),np.concatenate(G)
def scale(X,G): d=X.std(0);k=np.where(d>1e-6)[0];return k,X.mean(0)[k],1/d[k],G[k]   # which columns vary, their middle, what to multiply them by
def see(A,i,sc): k,m,s=sc[:3];return torch.as_tensor((table(A,i)[0][:,k]-m)*s)
def kernel(a,b,line): d=((a**2).sum(1)[:,None]+(b**2).sum(1)[None]-2*a@b.T).clamp(min=0);return torch.exp(-d/2)+line*a@b.T+1
def tune(X,g,C,l,run):
    """How much each thing counts for this muscle, and how far to trust the runs: whatever makes the runs themselves most likely. What one person's states share that nobody else's do is put down to that person, so it isn't expected of the next."""
    g=torch.as_tensor(g).clamp(min=1e-3).log();same=(run[:,None]==run[None]).double();v=[g.clone(),*(torch.tensor(np.log(q)) for q in (LINE,SAME,NOISE))];v=[q.double().requires_grad_() for q in v];o=torch.optim.Adam(v,lr=.08);n=len(C);m=min(12,C.shape[1]);far=(l[-m:]/l[-1])**.25;I=torch.eye(n,dtype=D);C=C[:,-m:]
    def grid(): w,a,b,e=(q.exp() for q in v);x=X*w;y=kernel(x,x,a);return y+same*b*torch.exp(-((x**2).sum(1)[:,None]+(x**2).sum(1)[None]-2*x@x.T).clamp(min=0))+e*I
    for _ in range(STEPS):
        L=torch.linalg.cholesky(grid());q=(C*torch.cholesky_solve(C,L)).sum(0);loss=(far*(n/2*q.clamp(min=1e-300).log()+L.diagonal().log().sum())).sum()/n+.01*((v[0]-g)**2).sum()*m/n;o.zero_grad();loss.backward();o.step()
    with torch.no_grad(): return v[0].exp(),float(v[1].exp()),grid()
def fit(A,Y,who,nm):
    sc,M=[],[];run=torch.as_tensor([a['run'] for a in A])
    for i in range(nm):
        y=Y[:,torch.as_tensor(who==i)].flatten(1).double();l,U=torch.linalg.eigh(y@y.T);n=min(KEEP,len(y)-1);U=U[:,-n:];l=l[-n:].clamp(min=1e-12);P=(U.T@y)/l.sqrt()[:,None];c=scale(*table(A,i));X=see(A,i,c);w,line,K=tune(X,c[3],y@P.T,l,run);sc.append((*c[:2],c[2]*w.numpy(),line));M.append((X*w,torch.linalg.solve(K,y@P.T),P))   # shapes and how much of each
    return sc,M
def guess(M,A,who):
    sc,M=M;out=torch.empty(len(A),len(who),3)
    for i,(F,C,P) in enumerate(M): out[:,torch.as_tensor(who==i)]=(kernel(see(A,i,sc[i]),F,sc[i][3])@C@P).view(len(A),-1,3).float()
    return out
def best(M,Y,who):   # as near as these shapes could come
    out=torch.empty_like(Y)
    for i,(_,_,P) in enumerate(M[1]): k=torch.as_tensor(who==i);out[:,k]=(Y[:,k].flatten(1).double()@P.T@P).view(len(Y),-1,3).float()
    return out
if __name__=='__main__':
    (names,bones,w,S,who),A,jobs=read(sys.argv[1]);run=np.array([a['run'] for a in A]);Y=torch.stack([a.pop('r') for a in A]);print(len(A),'states of',len(jobs),'people,',Y.shape[1],'surface points,',len(names),'muscles');E={k:np.zeros(Y.shape[:2],np.float32) for k in ('with the bones only','small model','its shapes at best','bones, in or out only','model, in or out only')};runs=np.unique(run);some=lambda k:[A[i] for i in np.where(k)[0]]
    V=torch.stack([a.pop('out') for a in A]);away=lambda g,y,n:torch.stack([((g-y)*n).sum(2),0*n[...,0],0*n[...,0]],2)   # a spot that slid along the surface looks the same: only in or out changes the shape
    for f in range(min(FOLDS,len(runs))):
        te=np.isin(run,runs[f::FOLDS]);tr=~te
        if not te.any() or not tr.any(): continue
        t0=time.time();M=fit(some(tr),Y[tr],who,len(names));y=Y[te]
        g=guess(M,some(te),who);o=torch.zeros_like(y)
        for k,e in zip(E,(y,g-y,best(M,y,who)-y,away(o,y,V[te]),away(g,y,V[te]))): E[k][te]=(e.norm(dim=2)*1e3).numpy()
        print('held back',[jobs[r]['name'] for r in runs[f::FOLDS]],round(time.time()-t0),'s',flush=True)
    for k,e in E.items(): print(f'{k:22s} mm: typical {np.median(e):.2f}, 95% within {np.percentile(e,95):.2f}, worst {e.max():.1f}')
    e=E['small model'];o=sorted(((float(np.percentile(e[:,who==i],95)),float(np.median(e[:,who==i])),n) for i,n in enumerate(names)),reverse=True)[:8];print('worst muscles (95%, typical):',[(n[:28],round(a,1),round(b,1)) for a,b,n in o]);print('by person (typical, 95%):',[(jobs[r]['name'],round(float(np.median(e[run==r])),1),round(float(np.percentile(e[run==r],95)),1)) for r in runs])
    if len(sys.argv)>2:
        sc,M=fit(A,Y,who,len(names));np.savez_compressed(sys.argv[2],names=names,bones=bones,w=w.numpy().astype(np.float32),who=who,**{f'S{i}':q for i,q in enumerate(S)},**{f'{k}{i}':v.numpy().astype(np.float32) for i,m in enumerate(M) for k,v in zip('FCP',m)},**{f'{k}{i}':v for i,c in enumerate(sc) for k,v in zip(('k','m','s','line'),c)});print('saved',os.path.getsize(sys.argv[2])//1024,'KB')
