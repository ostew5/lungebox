"""Every muscle in one system, for many positions at once: touching muscles push on each other with equal and opposite force inside the same solve.
python whole.py 0,45,90 0,1 [19,90,150]     elbow angles, efforts (0 is relaxed), how far the arm is raised (19 is hanging); every mix is one position.
ONLY names the muscles, WORK the ones that tense. Saves whole.npz. (card.py takes turns instead, muscle by muscle; slack muscles could then jam in the wrong place.)"""
import os,sys,time,types,numpy as np,torch
if __name__=='__main__': os.chdir(os.path.dirname(os.path.abspath(__file__)))
from gpu import Batch,D,S,SLICE
from field import far,inside,blur
from shoulder import pose,REST
HOLD=float(os.environ.get('HOLD',1000))   # N per metre across the arm, per muscle: a guess at the wrapping that keeps a slack muscle in place
PUSH,EASE=float(os.environ.get('PUSH',4e8)),1e-4   # muscle on muscle: Pa per metre of overlap, and the first tenth of a millimetre comes on gradually so points don't flicker in and out of touch
BEND=.004   # metres: how tightly surfaces are taken to curve where they touch
SINK=.0025
REACH=.004   # how close two surfaces must be to be watched during a step
LOT=12000   # points handled at once in the coarse step
DEEP=.016   # deepest overlap still pushed back, metres
NEARBY=8   # triangles looked at per point
def closest(p,a,b,c):
    """Weights of the closest point of triangle abc to p."""
    ab,ac,ap=b-a,c-a,p-a;dot=lambda u,v:(u*v).sum(-1);d1,d2=dot(ab,ap),dot(ac,ap);bp=p-b;d3,d4=dot(ab,bp),dot(ac,bp);cp=p-c;d5,d6=dot(ab,cp),dot(ac,cp)
    va,vb,vc=d3*d6-d5*d4,d5*d2-d1*d6,d1*d4-d3*d2;e=1e-30;m=1/(va+vb+vc).clamp(min=e);v,w=vb*m,vc*m
    def put(k,v_,w_):
        nonlocal v,w;v=torch.where(k,v_,v);w=torch.where(k,w_,w)
    o=torch.zeros_like(v);q=(d4-d3)/((d4-d3)+(d5-d6)).clamp(min=e);put((va<=0)&(d4>=d3)&(d5>=d6),1-q,q);put((vb<=0)&(d2>=0)&(d6<=0),o,d2/(d2-d6).clamp(min=e));put((vc<=0)&(d1>=0)&(d3<=0),d1/(d1-d3).clamp(min=e),o)
    put((d6>=0)&(d5<=d6),o,o+1);put((d3>=0)&(d4<=d3),o+1,o);put((d1<=0)&(d2<=0),o,o);return torch.stack([1-v-w,v,w],-1)
class Whole(Batch):
    leap=.003   # less than REACH, so nothing passes through a thin muscle unseen
    def __init__(s,names,B,dev=None):
        src=compile(open('muscle.py').read(),'muscle.py','exec');s.names=names;s.ms=[];argv,sys.argv=sys.argv,['x']
        for n in names: m=types.ModuleType(n);m.NAME=n;m.NEAR=();m.SPLIT=True;exec(src,m.__dict__);s.ms.append(m)
        sys.argv=argv;ms=s.ms;at=np.cumsum([0]+[m.N for m in ms]);cat=lambda k:np.concatenate([np.asarray(getattr(m,k)) for m in ms]);m=types.SimpleNamespace(N=at[-1],M=sum(q.M for q in ms),T=np.concatenate([q.T+o for q,o in zip(ms,at)]),
            S0=np.concatenate([np.full(q.M,q.S0) for q in ms]),SL=np.concatenate([np.full(q.M,q.SL) for q in ms]),**{k:cat(k) for k in ('X','g','vol','a','ten','mu','Vn','kc','fix','bone')},off=np.zeros(at[-1]),**{k:getattr(ms[0],k) for k in ('KAP','SIG','ET','HAX','R')})
        s.at0=at;s.nm=len(ms);s.who=np.concatenate([np.full(q.N,i) for i,q in enumerate(ms)]);s.loc=np.arange(m.N)-at[s.who];super().__init__(m,B,None,dev);t=s.t=lambda a,d=D:torch.as_tensor(np.array(a),dtype=d,device=s.dev);L=torch.long
        s.X=t(m.X);s.fixed=t(m.fix,torch.bool);s.bone=t(m.bone,L);s.mus=t(s.who,L);s.el=s.mus[s.T[:,0]];s.sx=t(np.concatenate([m.S0]),D);w=np.concatenate([q.vol*q.mus/(q.vol*q.mus).sum() for q in ms]);s.w=t(w);s.S0m=t([q.S0 for q in ms])
        s.kh=None;k=ms[0].AX;s.Ax=t([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);s.ELB=t(ms[0].ELB)
        # bones never change shape, so each has one grid, looked up from its own side
        get=ms[0].get;s.solid=[]
        for b,c,who in ((0,339,range(s.nm)),(2,335,[i for i,n in enumerate(names) if n=='deltoid']),(3,337,[i for i,n in enumerate(names) if n=='deltoid'])):
            if not len(who): continue
            sd,lo=ms[0].grid_sdf([get(c)],.001);i=t(np.where(np.isin(s.who,list(who))&~m.fix)[0],L);s.solid.append([b,t(sd,S)[None],t(lo)[None],i,None])
        for q in s.solid: q[4]=s.look(q[1],q[2],s.X[None,q[3]]).clamp(max=0)
        # muscle surfaces: every surface point against the triangles of every other muscle
        s.SF=t(np.concatenate([q.SF+o for q,o in zip(ms,at)]),L);s.fw=s.mus[s.SF[:,0]];s.sp=torch.unique(s.SF);fa=np.concatenate([q.ka for q in ms]);s.ks=t(fa*PUSH/2)
        s.pt,s.pj=(q.reshape(-1) for q in torch.meshgrid(s.sp,torch.arange(s.nm,device=s.dev),indexing='ij'));k=s.mus[s.pt]!=s.pj;s.pt,s.pj=s.pt[k],s.pj[k]
        x=s.X[None];s.find(x);g=s.gaps(x)[0];s.po=None;s.roff=g[0].clamp(max=0);s.x=s.X.expand(B,-1,-1).clone();s.th=torch.zeros(B,dtype=D,device=s.dev);s.E=torch.full_like(s.th,REST);s.f=s.frames(s.E,s.th);s.follow=s.pull();s.wrap()
    def look(s,grid,lo,x):
        a,b,c=s.grid if hasattr(s,'grid') else None,getattr(s,'lo',None),None;s.grid,s.lo=grid.expand(len(x),-1,-1,-1),lo[:,None].expand(len(x),1,3);r=s.lin(x);s.grid,s.lo=a,b;return r
    def tilt(s,grid,lo,x):
        h=torch.eye(3,dtype=D,device=s.dev)*s.m.R;return torch.stack([(s.look(grid,lo,x+q)-s.look(grid,lo,x-q))/(2*s.m.R) for q in h],2)
    # ---- where things are
    def frames(s,E,th):
        q=torch.deg2rad(th)[:,None,None];R=torch.eye(3,dtype=D,device=s.dev)+torch.sin(q)*s.Ax+(1-torch.cos(q))*s.Ax@s.Ax;H=[pose(float(e))[1] for e in E];I=torch.eye(3,dtype=D,device=s.dev).expand(len(th),3,3)
        return {0:(I,torch.zeros(len(th),3,dtype=D,device=s.dev)),1:(R,s.ELB-(R@s.ELB)),**{b:(s.t([h[b][0] for h in H]),s.t([h[b][1] for h in H])) for b in (2,3)}}
    def seat(s,x,f):
        for k,(R,t) in f.items(): x=torch.where((s.fixed&(s.bone==k))[None,:,None],s.X@R.mT+t[:,None],x)
        return x
    def pull(s):
        W={b:[] for b in (1,2,3)}
        for m in s.ms:
            f=~m.fix
            for b in W:
                w=np.where(m.fix&(m.bone==b),1.,0)
                if w.any(): w[f]=m.sl.spsolve(m.L[f][:,f],-m.L[f][:,m.fix]@w[m.fix])
                W[b].append(np.clip(w,0,1))
        W={b:s.t(np.concatenate(w)) for b,w in W.items()};s.stay={b:w**8 for b,w in W.items()};ex=torch.where(s.mus==(s.names.index('deltoid') if 'deltoid' in s.names else -1),1.,4.);return {b:w**ex for b,w in W.items()}   # follow: a guess at the next shape; long arm muscles stay with the arm, the deltoid spreads between its bones. stay: where the wrapping holds it, which only gives way near the attachments
    def wrap(s):
        to=s.X.expand(s.B,-1,-1);tot=torch.zeros(s.nm,dtype=D,device=s.dev).index_add_(0,s.mus,s.Vn);on=s.t([n!='deltoid' for n in s.names])
        for q,w in s.stay.items(): R,t=s.f[q];to=to+w[None,:,None]*(s.X@R.mT+t[:,None]-s.X)
        h=s.t(s.m.HAX);s.at,s.Ph=to,s.I-h[:,None]*h;s.kh=(HOLD*on[s.mus]*s.Vn/tot[s.mus]*~s.fixed)[None,:,None] if HOLD else None
    # ---- touching
    def find(s,x):
        """The few triangles nearest each surface point, on every other muscle."""
        out=[]
        for z in range(len(x)):
            c=x[z][s.SF].mean(1).float();r=torch.empty(len(s.pt),NEARBY,dtype=torch.long,device=s.dev)
            for j in range(s.nm):
                k=torch.where(s.pj==j)[0];f=torch.where(s.fw==j)[0]
                for i in range(0,len(k),4000): q=k[i:i+4000];r[q]=f[torch.cdist(x[z][s.pt[q]].float(),c[f]).topk(NEARBY,largest=False).indices]
            out.append(r)
        s.cand=torch.stack(out)
    def gaps(s,x):
        n=torch.linalg.cross(x[:,s.SF[:,1]]-x[:,s.SF[:,0]],x[:,s.SF[:,2]]-x[:,s.SF[:,0]]);vn=torch.zeros_like(x).index_add_(1,s.SF.T.reshape(-1),n.repeat(1,3,1));vn=vn/vn.norm(dim=2,keepdim=True).clamp(min=1e-30);o=[s.gap(x,vn,i) for i in range(0,len(s.pt),60000)];return tuple(torch.cat(q,1) for q in zip(*o))
    def gap(s,x,vn,i):
        Z=torch.arange(len(x),device=s.dev)[:,None];t=s.SF[s.cand[:,i:i+60000]];p=x[:,s.pt[i:i+60000]]
        v=[x[Z[...,None],t[...,i]] for i in range(3)];w=closest(p[:,:,None],*v);y=sum(w[...,i,None]*v[i] for i in range(3));d=(p[:,:,None]-y).norm(dim=3);b=d.argmin(2);g=lambda q:q.gather(2,b.view(*b.shape,*[1]*(q.dim()-2)).expand(-1,-1,1,*q.shape[3:]))[:,:,0]
        t,w,y,d=g(t),g(w),g(y),g(d);N=sum(w[...,i,None]*vn[Z,t[...,i]] for i in range(3));N=N/N.norm(dim=2,keepdim=True).clamp(min=1e-30);g=((p-y)*N).sum(2);return torch.where((d>DEEP)|((g<0)&(g>-(.5+.2*(d>.008))*d)&(d>3e-4)),d,g),t,w,N   # measured along the surface's own smoothed direction, which doesn't jump at edges. Past DEEP a minus is a misread corner, and past 8 mm it has to point nearly straight in to count. So is a minus where the nearest point lies off to the side: beside the thin edge of a muscle, not in it
    def ease(s,d):   # energy, force and stiffness for an overlap d
        i=d<EASE;return torch.where(i,d**3/(6*EASE),(d-EASE/2)**2/2+EASE**2/24),torch.where(i,d*d/(2*EASE),d-EASE/2),torch.where(i,d/EASE,1.)
    def grip(s,n,k,f):   # stiffness of a touch: k straight on, plus a little sideways where it presses with force f, so points don't skate back and forth over a curved surface. Only steers the steps, not where they end
        o=n[...,:,None]*n[...,None,:];return k[...,None,None]*o+(f/BEND)[...,None,None]*(s.I-o)
    def touch(s,x,hess):
        """Which triangle faces which point, and from which side, is looked up once per Newton step and held while the step length is chosen.
        Looked up afresh inside that search, one point slipping over an edge makes the energy jump, and the whole arm stops moving."""
        v=x.reshape(-1,3);N=x.shape[1]
        if hess:
            s.find(x);g,t,w,u=s.gaps(x);z,i=torch.where((g-s.roff<REACH)&(g>-DEEP));s.pairs=(z,i,z*N+s.pt[i],z[:,None]*N+t[z,i],w[z,i],u[z,i])
        z,i,a,t,w,n=s.pairs;g=(((v[a]-(w[...,None]*v[t]).sum(1))*n).sum(1)-s.roff[i]).clamp(max=0);kk=s.ks[s.pt[i]];e,fo,sl=s.ease(-g);E=torch.zeros(len(x),dtype=D,device=s.dev).index_add_(0,z,kk*e);G=torch.zeros_like(x) if hess else None;Dg=torch.zeros(*x.shape,3,dtype=D,device=s.dev) if hess else None;s.th_=[]
        for b,grid,lo,i,off in s.solid:
            R,o=s.f[b];q=(x[:,i]-o[:,None])@R;kb=s.kc[i]*PUSH/5e8;eb,fb,sb=s.ease((off-s.look(grid,lo,q)).clamp(min=0));E=E+(kb*eb).sum(1)
            if hess: n=s.tilt(grid,lo,q)@R.mT;G.index_add_(1,i,-(kb*fb)[...,None]*n);Dg.index_add_(1,i,s.grip(n,kb*sb,kb*fb))
        if not hess: return E,None,None
        z,i,a,t,w,n=s.pairs;q=g<0;a,t,w,n,f,k,kk=a[q],t[q],w[q],n[q],-fo[q],(kk*sl)[q],kk[q];nn=s.grip(n,k,kk*f.abs());s.bD=Dg.to(S)
        G.view(-1,3).index_add_(0,a,(kk*f)[:,None]*n);G.view(-1,3).index_add_(0,t.reshape(-1),(-(kk*f)[:,None,None]*w[...,None]*n[:,None]).reshape(-1,3))
        Dg.view(-1,3,3).index_add_(0,a,nn);Dg.view(-1,3,3).index_add_(0,t.reshape(-1),(w[...,None,None]**2*nn[:,None]).reshape(-1,3,3));s.hit=(a,t,w.to(S),nn.to(S));s.touching=len(a);return E,G,Dg
    def touch_mul(s,x):
        a,t,w,nn=s.hit;v=x.reshape(-1,3);f=(nn@(v[a]-(w[...,None]*v[t]).sum(1))[...,None])[...,0];o=torch.zeros_like(v).index_add_(0,a,f).index_add_(0,t.reshape(-1),(-w[...,None]*f[:,None]).reshape(-1,3));return o.view_as(x)+(s.bD@x[...,None])[...,0]
    patience=10;cgtol=1e-2
    def stuck(s,E,r): p=s.patience;return len(r)>p+5 and torch.stack(r[-p:]).amin(0)>.98*torch.stack(r[:-p]).amin(0)   # no better in this many steps
    def left(s,n,fx):   # the worst muscle, not the sum, so a slack one is not lost among strong ones
        q=lambda k:torch.zeros(s.B,s.nm,dtype=D,device=s.dev).index_add_(1,s.mus,n*k);return (q(~fx)/q(fx).clamp(min=5)).amax(1)
    # ---- coarse step, one small matrix per muscle
    def coarse(s,X,free,n=48):
        from scipy.cluster.vq import kmeans2
        ks,ph=[],[]
        for i in range(s.nm):
            j=s.who==i;Y=X[j];c_=min(n,max(2,len(Y)//16));np.random.seed(0);c,k=kmeans2(Y,Y[np.random.choice(len(Y),c_,replace=False)],minit='matrix');h=np.array([max(np.abs(Y[k==i_]-c[i_]).max(),1e-4) if (k==i_).any() else 1 for i_ in range(c_)]);ks.append(k);ph.append(np.c_[np.ones(len(Y)),(Y-c[k])/h[k][:,None]]*free[j][:,None])
        L=lambda a:torch.as_tensor(np.asarray(a),device=s.dev).long();s.n=n;s.kl=L(np.concatenate(ks));mu=L(s.who);s.k=s.kl+n*mu;s.ph=torch.as_tensor(np.concatenate(ph),dtype=S,device=s.dev);s.locl=L(s.loc);s.big=np.bincount(s.who)
        i=s.T[:,:,None].expand(-1,4,4).reshape(-1);j=s.T[:,None,:].expand(-1,4,4).reshape(-1);u,s.pair=torch.unique(i*s.N+j,return_inverse=True);s.pi,s.pjj=u//s.N,u%s.N;s.block=(mu[s.pi]*n+s.kl[s.pi])*n+s.kl[s.pjj]
        ce=lambda q:np.concatenate([[0],np.cumsum(np.bincount(q.cpu().numpy(),minlength=s.nm))]);ep,ee,ex=ce(mu[s.pi]),ce(mu[s.T[:,0]]),ce(mu);s.lots=[];a=0
        while a<s.nm:   # muscles are in order in every list, so each lot is one run of each
            b=a+1
            while b<s.nm and (b+1-a)*max(s.big[a:b+1])<=LOT: b+=1
            s.lots.append((a,b,*[(int(q[a]),int(q[b])) for q in (ep,ee,ex)]));a=b
    def factor(s):
        """One small matrix per muscle, a few muscles at a time so the card's memory isn't padded out to the largest."""
        n=s.n;K=12*n;s.Li=torch.empty(s.B*s.nm,K,K,dtype=S,device=s.dev).view(s.B,s.nm,K,K)
        for a,b,(p0,p1),(e0,e1),(x0,x1) in s.lots:
            c=b-a;T=s.T[e0:e1];g=s.gs[e0:e1];pi,pj=s.pi[p0:p1],s.pjj[p0:p1];k=s.pair[16*e0:16*e1]-p0;Bc=torch.zeros(s.B,p1-p0,3,3,dtype=S,device=s.dev)
            for i in range(e0,e1,SLICE): e=slice(i,min(i+SLICE,e1));Bc.index_add_(1,s.pair[16*e.start:16*e.stop]-p0,torch.einsum('Zeabcd,eib,ejd->Zeijac',s.H[:,e],s.gs[e],s.gs[e]).reshape(s.B,-1,3,3))
            dg=pi==pj;Bc[:,dg]+=s.tD[:,x0:x1]
            if s.hs: Bc[:,dg]+=s.hs[0][:,x0:x1][...,None]*(s.hs[1][:,x0:x1] if s.hs[1].dim()==4 else s.hs[1])
            A=torch.zeros(s.B,c*n*n,12,12,dtype=S,device=s.dev);bl=s.block[p0:p1]-a*n*n
            for i in range(0,p1-p0,100000): e=slice(i,i+100000);A.index_add_(1,bl[e],torch.einsum('xp,Zxac,xq->Zxapcq',s.ph[pi[e]],Bc[:,e],s.ph[pj[e]]).reshape(s.B,-1,12,12))
            A=A.view(-1,n,n,12,12).permute(0,1,3,2,4).reshape(-1,K,K);nx=int(s.big[a:b].max());sl=(s.mus[x0:x1]-a)*nx+s.locl[x0:x1];R=torch.zeros(s.B,c*nx*n,12,dtype=S,device=s.dev)
            for i in range(e0,e1,SLICE):
                e=slice(i,min(i+SLICE,e1));t=s.T[e];v=torch.einsum('Zeia,eip->Zeiap',torch.einsum('Zeab,eib->Zeia',s.C[:,e],s.gs[e]),s.ph[t]).reshape(s.B,-1,4,12);ix=(sl[t-x0][:,:,None]*n+s.kl[t][:,None,:]).reshape(-1);R.index_add_(1,ix,v[:,:,None].expand(-1,-1,4,-1,-1).reshape(s.B,-1,12))
            Ws=torch.zeros(c*nx,dtype=S,device=s.dev);Ws[sl]=s.W[x0:x1].sqrt();R=(R.view(s.B,c*nx,K)*Ws[:,None]).view(-1,nx,K)
            A=(A+R.mT@R).double();del R;A=(A+A.mT)/2;d=A.diagonal(dim1=1,dim2=2);A=A+torch.diag_embed(torch.where(d>0,1e-4*d,1.));L,bad=torch.linalg.cholesky_ex(A);h=1e-3
            while bool(bad.any()) and h<1: L,bad=torch.linalg.cholesky_ex(A+torch.diag_embed(h*A.diagonal(dim1=1,dim2=2)*(bad>0)[:,None]));h*=10   # a badly squashed muscle: a stiffer coarse step only slows the inner solve
            s.Li[:,a:b]=torch.cholesky_inverse(L).to(S).view(s.B,c,K,K)
        s.Li=s.Li.view(-1,K,K)
    def pre(s,r):
        z=torch.einsum('Znij,Znj->Zni',s.Mi,r);q=torch.zeros(s.B,s.n*s.nm,12,dtype=S,device=s.dev).index_add_(1,s.k,torch.einsum('Zna,np->Znap',r,s.ph).flatten(2));q=(s.Li@q.view(s.B*s.nm,-1,1)).view(s.B,s.n*s.nm,3,4);return (z+torch.einsum('Znap,np->Zna',q[:,s.k],s.ph))*s.fs
    # ---- moving
    def effort(s,x,eff):
        """eff: position by muscle. Over-stretched fibres pull less."""
        l=torch.einsum('Zeia,eib,eb->Zea',x[:,s.T],s.g,s.a).norm(dim=2)*s.w;l=torch.zeros(s.B,s.nm,dtype=D,device=s.dev).index_add_(1,s.el,l);return (eff*torch.exp(-((l*s.S0m-1).clamp(min=0)/.45)**2))[:,s.el]
    def settle(s,eff,**k): x=s.seat(s.x,s.f);s.wrap();s.x,G,r,it=s.newton(x,s.effort(x,eff),**{"cgtol":s.cgtol,**k});return G,r,it
    def goes(s,f):
        """How far each spot would go if it went along with each bone, from where things are now."""
        for q in f: (R,t),(P,u)=s.f[q],f[q];yield q,((s.x-t[:,None])@R)@P.mT+u[:,None]-s.x
    def guess(s,f): return s.seat(s.x+sum(s.follow[q][None,:,None]*d for q,d in s.goes(f) if q in s.follow),f)   # the next shape, before anything is solved: every muscle follows its bones
    def tick(s,at,its): pass   # a part of a step is done
    def move(s,E,th,tol=2e-3,step=7.5,eff=None,**k):
        go=lambda a,b:a+(b-a).clamp(-step,step);E0,T0=s.E,s.th;E1,T1=go(E0,E),go(T0,th);at=torch.zeros(s.B,dtype=D,device=s.dev);rest=torch.full((s.B,s.nm),.03,dtype=D,device=s.dev) if eff is None else eff;its=0
        while bool((at<1-1e-6).any()):
            st=1-at;s.find(s.x);was=(s.gaps(s.x)[0]-s.roff).amin(1).clamp(max=0)
            while True:
                f=s.frames(E0+(at+st)*(E1-E0),T0+(at+st).view(-1,*[1]*(T0.dim()-1))*(T1-T0));x=s.guess(f);bad=(torch.linalg.det(torch.einsum('Zeia,eib->Zeab',x[:,s.T],s.g)).amin(1)<=.02)&(st>.01)
                s.find(x);g,_,_,_=s.gaps(x);bad=bad|(((g-s.roff).amin(1)<was-SINK)&(st>.12))   # nor may the guess push one muscle deep into another
                if not bool(bad.any()): break
                st=torch.where(bad,st/2,st)
            at=at+st;s.f=f;s.x=x;its+=s.settle(rest,tol=tol,**k)[2]
            s.tick(at,its)
        s.E,s.th=E1,T1;return its
if __name__=='__main__':
    names=os.environ.get('ONLY','biceps,brachialis,triceps').split(',');work=os.environ.get('WORK','biceps,brachialis').split(',');out=os.environ.get('OUT','whole.npz')
    degs,effs,ups=([float(q) for q in a.split(',')] for a in (*sys.argv[1:3],sys.argv[3] if len(sys.argv)>3 else str(REST)));P=[(d,e,u) for u in ups for d in degs for e in effs];t0=time.time();a=Whole(names,len(P));say=lambda *q:print(*q,f'{time.time()-t0:.0f} s',flush=True);say('set up on',a.dev)
    to,want,up=(a.t([p[i] for p in P]) for i in range(3))
    def save(): np.savez(out,poses=np.array(P),now=np.stack([a.E.cpu().numpy(),a.th.cpu().numpy()],1),**{f'x{i}':a.x[:,a.at0[i]:a.at0[i+1]].cpu().numpy() for i in range(a.nm)},**{f'{k}{i}':getattr(m,k) for i,m in enumerate(a.ms) for k in ('X','T','SF','ten')})   # after every stage, so a run that is cut off keeps what it had
    a.settle(torch.full((len(P),a.nm),.03,dtype=D,device=a.dev),tol=2e-3);say('at rest')
    while bool(((a.th-to).abs()+(a.E-up).abs()>1e-6).any()): n=a.move(up,to);say('elbow',a.th.max().item(),'raised',round(a.E.max().item(),1),'steps',n,'touching',a.touching);save()
    on=a.t([n in work for n in names])
    for q in (0,.1,.3,.6,1): G,r,it=a.settle(torch.maximum(torch.minimum(want,a.t(q))[:,None]*on,a.t(.03)),maxit=150);say('effort',q,'steps',it,'inner',a.its,'left',[round(q,4) for q in r.tolist()]);save()
    say('done, seconds each',round((time.time()-t0)/len(P),1));cut=lambda q,i:q[a.at0[i]:a.at0[i+1]].cpu().numpy();nrm=G.norm(dim=2)
    for j,(d,e,u) in enumerate(P):
        for i,m in enumerate(a.ms): f=cut(nrm[j],i);m.report(f'raised {u:.0f} elbow {d:g} effort {e:g} {names[i]}',cut(a.x[j],i),cut(G[j],i),f[~m.fix].sum()/max(f[m.fix].sum(),5))
