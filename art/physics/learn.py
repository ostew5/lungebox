"""The small model that learns from the runs: python learn.py folder [out.npz]. A folder (or several, with commas) holds jobs.json (trial.py), sets/ and results/NAME/steps/ (farm.py).
A muscle first goes along with the bones it hangs between, which needs no learning. What is left (bulging, sliding, being pushed aside) is written as a few shapes per muscle. How much of each comes from the learned positions most like this one:
where the muscle's own ends have gone, seen from the bone it starts on, the pose, the person's measurements and how hard every muscle pulls. Nothing is trained step by step, so it is done in seconds, and small enough for a phone.
It is always marked on people it has never seen: runs are held back whole, a few at a time."""
import sys,os,json,glob,time,numpy as np,torch,scipy.sparse.linalg as sl
from body import Body,split,muscle,marks,turn_axis,cross,FILLING
from belly import skin
KEEP,FOLDS=int(os.environ.get('KEEP',24)),int(os.environ.get('FOLDS',4));LIKE=dict(ends=1.,pose=.3,person=.3,own=.5,others=.2);NOISE,LINE=.01,1.   # how much each kind of likeness counts, chosen on the first 16 arm runs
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
def read(folder):
    jobs=[{**j,'at':f} for f in folder.split(',') for j in json.load(open(f+'/jobs.json')) if glob.glob(f"{f}/results/{j['name']}/steps/*.npz")];A=[];ref=None
    for r,j in enumerate(jobs):
        folder=j['at'];z=np.load(os.path.join(folder,j['set']));files=sorted(glob.glob(f"{folder}/results/{j['name']}/steps/*.npz"),key=os.path.getmtime);names=[str(n) for n in np.load(files[0])['names']];all_=[str(q) for q in z['names']]
        if ref is None:   # the same bones for everyone: palm and back count as moving if they do in any run
            b=np.array([[float(v) for v in q['bend'].split(',')] for q in jobs]);palm=bool(b[:,8].any());back=bool(b[:,[4,5,11,12,13,14]].any());s,W=rig(z,names,palm,back,True);at=np.cumsum([0]+[m.N for m in s.ms]);S=[np.unique(skin(m.T)) for m in s.ms];pick=np.concatenate([a+q for a,q in zip(at,S)]);who=np.concatenate([np.full(len(q),i) for i,q in enumerate(S)]);ms=s.ms
            w=torch.stack([W[k][pick] for k in W],1);w=torch.cat([1-w.sum(1,keepdim=True),w],1);ref=(names,[0,*W],w,S,who)   # whatever no other bone claims goes with the upper arm, which is where our frame sits
        assert names==ref[0],'every run must have the same muscles';s=rig(z,names,palm,back,False);full=[z[f'X{all_.index(n)}'] for n in names];h=ends(ms,full);X=torch.as_tensor(np.concatenate([x[q] for x,q in zip(full,S)]),dtype=D);body=[np.log(v) for v in j['body'].values()]+[np.log(j['muscle']),np.log(j['limbs'])]
        for f in files:
            d=np.load(f);now=torch.as_tensor(d['now'][:1],dtype=D);fr=s.frames(now[:,0],now[:,1:]);R=torch.stack([fr[b][0][0] for b in ref[1]]);t=torch.stack([fr[b][1][0] for b in ref[1]]);x0=torch.einsum('vb,bac,vc->va',w,R,X)+w@t;u,_,v=torch.linalg.svd(torch.einsum('vb,bac->vac',w,R));Q=u@v;x=torch.as_tensor(np.concatenate([d[f'x{i}'][0][q] for i,q in enumerate(S)]),dtype=D)
            A.append(dict(run=r,r=torch.einsum('vac,va->vc',Q,x-x0).float(),ends=[moved(q,fr) for q in h],pose=np.radians(d['now'][0]),person=np.array(body),pull=d['efforts'],left=float(d['left'])))
        print(j['name'],len(files),'states',flush=True)
    return ref,A,jobs
def scale(X):   # which columns vary, their middle and what to multiply them by, so the whole group counts as one
    d=X.std(0);k=np.where(d>1e-6)[0];return k,X.mean(0)[k],1/d[k]/np.sqrt(max(len(k),1))
def alike(A,i,sc):
    g=dict(ends=np.stack([a['ends'][i] for a in A]),pose=np.stack([a['pose'] for a in A]),person=np.stack([a['person'] for a in A]),others=np.stack([a['pull'] for a in A]));return torch.as_tensor(np.concatenate([(g[q][:,k]-m)*s*LIKE[q] for q,(k,m,s) in sc[i].items()]+[(g['others'][:,[i]]-.3)*2*LIKE['own']],1))
def kernel(a,b): return torch.exp(-torch.cdist(a,b)**2/2)+LINE*a@b.T+1
def fit(A,Y,who,nm):
    sc=[{**{q:scale(np.stack(v)) for q,v in dict(ends=[a['ends'][i] for a in A],pose=[a['pose'] for a in A],person=[a['person'] for a in A],others=[a['pull'] for a in A]).items()}} for i in range(nm)];M=[]
    for i in range(nm):
        y=Y[:,torch.as_tensor(who==i)].flatten(1).double();l,U=torch.linalg.eigh(y@y.T);n=min(KEEP,len(y)-1);U=U[:,-n:];P=(U.T@y)/l[-n:].clamp(min=1e-12).sqrt()[:,None];F=alike(A,i,sc);C=torch.linalg.solve(kernel(F,F)+NOISE*torch.eye(len(F)),y@P.T);M.append((F,C,P))   # shapes and how much of each
    return sc,M
def guess(M,A,who):
    sc,M=M;out=torch.empty(len(A),len(who),3)
    for i,(F,C,P) in enumerate(M): out[:,torch.as_tensor(who==i)]=(kernel(alike(A,i,sc),F)@C@P).view(len(A),-1,3).float()
    return out
def best(M,Y,who):   # as near as these shapes could come
    out=torch.empty_like(Y)
    for i,(_,_,P) in enumerate(M[1]): k=torch.as_tensor(who==i);out[:,k]=(Y[:,k].flatten(1).double()@P.T@P).view(len(Y),-1,3).float()
    return out
if __name__=='__main__':
    (names,bones,w,S,who),A,jobs=read(sys.argv[1]);run=np.array([a['run'] for a in A]);Y=torch.stack([a.pop('r') for a in A]);print(len(A),'states of',len(jobs),'people,',Y.shape[1],'surface points,',len(names),'muscles');E={k:np.zeros(Y.shape[:2],np.float32) for k in ('with the bones only','small model','its shapes at best')};runs=np.unique(run);some=lambda k:[A[i] for i in np.where(k)[0]]
    for f in range(min(FOLDS,len(runs))):
        te=np.isin(run,runs[f::FOLDS]);tr=~te
        if not te.any() or not tr.any(): continue
        t0=time.time();M=fit(some(tr),Y[tr],who,len(names));y=Y[te]
        for k,g in zip(E,(torch.zeros_like(y),guess(M,some(te),who),best(M,y,who))): E[k][te]=((g-y).norm(dim=2)*1e3).numpy()
        print('held back',[jobs[r]['name'] for r in runs[f::FOLDS]],round(time.time()-t0),'s',flush=True)
    for k,e in E.items(): print(f'{k:22s} mm: typical {np.median(e):.2f}, 95% within {np.percentile(e,95):.2f}, worst {e.max():.1f}')
    e=E['small model'];o=sorted(((float(np.percentile(e[:,who==i],95)),float(np.median(e[:,who==i])),n) for i,n in enumerate(names)),reverse=True)[:8];print('worst muscles (95%, typical):',[(n[:28],round(a,1),round(b,1)) for a,b,n in o]);print('by person (typical, 95%):',[(jobs[r]['name'],round(float(np.median(e[run==r])),1),round(float(np.percentile(e[run==r],95)),1)) for r in runs])
    if len(sys.argv)>2:
        sc,M=fit(A,Y,who,len(names));np.savez_compressed(sys.argv[2],names=names,bones=bones,w=w.numpy().astype(np.float32),who=who,**{f'S{i}':q for i,q in enumerate(S)},**{f'{k}{i}':v.numpy().astype(np.float32) for i,m in enumerate(M) for k,v in zip('FCP',m)},**{f'{q}{i}_{k}':v for i,c in enumerate(sc) for q,t in c.items() for k,v in zip('kms',t)});print('saved',os.path.getsize(sys.argv[2])//1024,'KB')
