"""Many arm positions of one muscle at once, on the graphics card (PyTorch). Same equations as muscle.py.

Instead of factorising one big matrix per position, each Newton step is solved by conjugate gradients, which
needs only element-by-element products, plus a small matrix for the motion of 48 clumps of points."""
import torch,numpy as np
D=torch.float64;S=torch.float32   # equations in double; the inner solve in single, which a gaming card runs far faster
SLICE=30000
STOP=.4   # a piece squeezed below this share of its volume pushes back hard. Only the points' volumes are kept otherwise, and a pinched spot could collapse
class Batch:
    look_in=25
    still=None   # metres: (almost every point, the furthest point) moving less than this in a full step counts as settled
    leap=.01   # metres: furthest any point goes in one step
    def __init__(s,m,B,sdfs=None,dev=None):
        s.dev=dev or('cuda' if torch.cuda.is_available() else 'cpu');t=lambda a,d=D:torch.as_tensor(np.asarray(a),dtype=d,device=s.dev)
        s.m,s.B,s.N,s.M=m,B,m.N,m.M;s.T=t(m.T,torch.long);s.g=t(m.g);s.vol=t(m.vol);s.a=t(m.a);s.ten=t(m.ten);s.mu=t(m.mu);s.Vn=t(m.Vn);s.kc=t(m.kc);s.off=t(m.off);s.S0,s.SL=t(m.S0),t(m.SL);s.free=t(~m.fix).view(1,-1,1)
        s.Kv=torch.full((m.N,),float(m.KAP),dtype=D,device=s.dev);s.Ke=torch.full((m.M,),.03*m.KAP,dtype=D,device=s.dev);s.push=torch.zeros(m.N,dtype=D,device=s.dev)   # how hard each point keeps its volume, and how hard it presses outwards by itself (the belly's contents)
        if sdfs is not None:   # one obstacle grid per position, padded to one size
            n=np.max([q[0].shape for q in sdfs],0);s.obs(torch.stack([torch.as_tensor(np.pad(q[0],[(0,int(a-b)) for a,b in zip(n,q[0].shape)],'edge'),dtype=S) for q in sdfs]).to(s.dev),t([q[-1] for q in sdfs]))
        s.kh=None   # hold(): off unless asked for
        s.sc=s.T.reshape(-1);I=torch.eye(3,dtype=D,device=s.dev);s.I=I;s.I9=torch.eye(9,dtype=D,device=s.dev)
        e=torch.zeros(3,3,3,dtype=D,device=s.dev);e[0,1,2]=e[1,2,0]=e[2,0,1]=1;e[0,2,1]=e[2,1,0]=e[1,0,2]=-1;s.DC=torch.einsum('ikm,jln->ijklmn',e,e);s.coarse(np.asarray(m.X),~m.fix)
    def coarse(s,X,free,n=48):
        # n clumps of neighbouring points, each able to move, turn and stretch as one: carries long-range motion that point-by-point steps need hundreds of rounds for
        from scipy.cluster.vq import kmeans2
        np.random.seed(0);c,k=kmeans2(X,X[np.random.choice(len(X),n,replace=False)],minit='matrix');h=np.array([np.abs(X[k==i]-c[i]).max() if (k==i).any() else 1 for i in range(n)])
        ph=np.c_[np.ones(len(X)),(X-c[k])/h[k][:,None]]*free[:,None];s.k=torch.as_tensor(k,device=s.dev).long();s.ph=torch.as_tensor(ph,dtype=S,device=s.dev);s.n=n
        i=s.T[:,:,None].expand(-1,4,4).reshape(-1);j=s.T[:,None,:].expand(-1,4,4).reshape(-1);u,s.pair=torch.unique(i*s.N+j,return_inverse=True);s.pi,s.pj=u//s.N,u%s.N
    def factor(s):
        g=s.g.to(S);n=s.n;K=12*n;Bc=torch.zeros(s.B,len(s.pi),3,3,dtype=S,device=s.dev)
        Bc.index_add_(1,s.pair,torch.einsum('Zeabcd,eib,ejd->Zeijac',s.H,g,g).reshape(s.B,-1,3,3));dg=s.pi==s.pj;Bc[:,dg]+=s.tD
        if s.hs: Bc[:,dg]+=s.hs[0][...,None]*s.hs[1]
        q=torch.einsum('xp,Zxac,xq->Zxapcq',s.ph[s.pi],Bc,s.ph[s.pj]).reshape(s.B,-1,12,12);A=torch.zeros(s.B,n*n,12,12,dtype=S,device=s.dev).index_add_(1,s.k[s.pi]*n+s.k[s.pj],q)
        A=A.view(s.B,n,n,12,12).permute(0,1,3,2,4).reshape(s.B,K,K)
        c=torch.einsum('Zeab,eib->Zeia',s.C,g);v=torch.einsum('Zeia,eip->Zeiap',c,s.ph[s.T]).reshape(s.B,s.M,4,12)   # squeeze: every point's volume change, seen by the clumps
        R=torch.zeros(s.B,s.N*n,12,dtype=S,device=s.dev);ix=(s.T[:,:,None]*n+s.k[s.T][:,None,:]).reshape(-1);R.index_add_(1,ix,v[:,:,None].expand(-1,-1,4,-1,-1).reshape(s.B,-1,12));R=R.view(s.B,s.N,K)*s.W.sqrt()[:,None]
        A=(A+R.mT@R).double();A=(A+A.mT)/2;d=A.diagonal(dim1=1,dim2=2);A=A+torch.diag_embed(torch.where(d>0,1e-5*d,1.));s.L=torch.cholesky_inverse(torch.linalg.cholesky(A)).to(S)
    def pre(s,r):
        z=torch.einsum('Znij,Znj->Zni',s.Mi,r);q=torch.zeros(s.B,s.n,12,dtype=S,device=s.dev).index_add_(1,s.k,torch.einsum('Zna,np->Znap',r,s.ph).flatten(2))
        q=(s.L@q.view(s.B,-1,1)).view(s.B,s.n,3,4);return (z+torch.einsum('Znap,np->Zna',q[:,s.k],s.ph))*s.fs
    def gather(s,q): return torch.zeros(s.B,s.N,*q.shape[3:],dtype=q.dtype,device=s.dev).index_add_(1,s.sc,q.reshape(s.B,-1,*q.shape[3:]))
    def hold(s,where,k):
        """The wrapping that keeps a slack muscle from flopping sideways: k newtons per metre for the whole muscle, across the upper arm only."""
        h=torch.as_tensor(s.m.HAX,dtype=D,device=s.dev);s.kh=(k*s.Vn/s.Vn.sum()*s.free[0,:,0])[None,:,None];s.at=where;s.Ph=s.I-h[:,None]*h
    def obs(s,grid,lo): s.grid,s.lo=grid,lo[:,None]   # grid: position,x,y,z distances to whatever the muscle must not enter
    def lin(s,x):
        q=s.grid.shape;n=torch.tensor(q[1:],device=s.dev);p=torch.minimum(((x-s.lo)/s.m.R).nan_to_num().clamp(min=0),(n-1).to(D)-1e-6);i=p.long();f=p-i;o=0;g=s.grid.view(q[0],-1)
        for c in range(8):
            b=[(c>>k)&1 for k in range(3)];w=1
            for k in range(3): w=w*(f[...,k] if b[k] else 1-f[...,k])
            o=o+g.gather(1,((i[...,0]+b[0])*q[2]+i[...,1]+b[1])*q[3]+i[...,2]+b[2])*w
        return o
    def slope(s,x):
        h=torch.eye(3,dtype=D,device=s.dev)*s.m.R;return torch.stack([(s.lin(x+q)-s.lin(x-q))/(2*s.m.R) for q in h],2)
    def touch(s,x,hess):
        """Pushing back off whatever is in the way: energy, force, and each point's own 3x3 stiffness."""
        gap=(s.lin(x)-s.off).clamp(max=0);E=(s.kc*gap**2/2).sum(1)
        if not hess: return E,None,None
        n=s.slope(x);k=s.kc*(gap<0);s.tn,s.tk=n.to(S),k.to(S)[...,None];return E,(s.kc*gap)[...,None]*n,k[...,None,None]*n[...,:,None]*n[...,None,:]
    def touch_mul(s,x): return s.tn*s.tk*(s.tn*x).sum(2,keepdim=True)
    def stuck(s,E,r): return len(E)>6 and (E[-6]-E[-1])<1e-7*E[-1].abs()
    def left(s,n,fx):
        """Leftover force as a share of what the attachments carry."""
        return n[:,~fx].sum(1)/n[:,fx].sum(1).clamp(min=1)
    def pieces(s,x,act,hess):
        m=s.m;act=act.view(s.B,-1);F=torch.einsum('Zeia,eib->Zeab',x[:,s.T],s.g);J=torch.linalg.det(F);ok=J.amin(1)>.02;J=J.clamp(min=1e-3)
        vn=s.gather((J*s.vol)[:,:,None].expand(-1,-1,4))/s.Vn;p=s.Kv*(vn-1)-s.push;Ic=(F*F).sum((2,3));fa=torch.einsum('Zeab,eb->Zea',F,s.a);l=fa.norm(dim=2);d=(l-1).clamp(min=0);dm=(l-s.SL).clamp(min=0);ke=s.Ke
        ex=torch.exp((5*dm).clamp(max=8));u=(l*s.S0-1)/.45;low=u<0;f_=torch.where(low,torch.exp(-u*u),1.);Fa=torch.where(low,.45*np.sqrt(np.pi)/2*torch.erf(u)/s.S0,l-1/s.S0);te=s.ten;mt=1-te
        psi=mt*(act*m.SIG*Fa+3e4*((ex-1)/5-dm))+te*m.ET*d*d/2;st=mt*(act*m.SIG*f_+3e4*(ex-1))+te*m.ET*d;lj=J.log();kb=10*m.KAP;cr=(lj-np.log(STOP)).clamp(max=0)
        tE,tG,tD=s.touch(x,hess);E=(s.vol*(s.mu/2*(J**(-2/3)*Ic-3)+ke/2*lj**2+kb/2*cr**2+psi)).sum(1)+(s.Vn/4*(s.Kv/2*(vn-1)**2-s.push*(vn-1))).sum(1)+tE;E=torch.where(ok,E,torch.inf)
        if s.kh is not None: sway=((x-s.at)[...,None,:]@s.Ph)[...,0,:];E=E+(s.kh*sway**2).sum((1,2))/2
        if not hess: return E
        c0,c1,c2=F.unbind(3);C=torch.stack([torch.linalg.cross(c1,c2),torch.linalg.cross(c2,c0),torch.linalg.cross(c0,c1)],3)
        k=s.mu*J**(-2/3);pe=p[:,s.T].sum(2)/4+(ke*lj+kb*cr)/J;v=lambda q:q[...,None,None];sl=st/l
        P=v(k)*(F-v(Ic/3/J)*C)+v(pe)*C+v(sl)*torch.einsum('Zea,eb->Zeab',fa,s.a)
        G=s.gather(torch.einsum('Zeab,eib,e->Zeia',P,s.g,s.vol))+tG
        if s.kh is not None: G=G+s.kh*sway
        s.H=torch.empty(s.B,s.M,3,3,3,3,dtype=S,device=s.dev);O=lambda q,r:q[...,:,None]*r[...,None,:]
        for i in range(0,s.M,SLICE):   # in slices: done all at once, this is what fills the card's memory
            e=slice(i,i+SLICE);k_,J_,Ic_,pe_,fa_,l_,sl_,cr_,te_,mt_,ex_,dm_,d_,low_,u_,ff=(q[:,e] if q.dim()>1 else q[e] for q in (k,J,Ic,pe,fa,l,sl,cr,te,mt,ex,dm,d,low,u,f_));A=act if act.shape[1]==1 else act[:,e];s0=s.S0[e] if torch.is_tensor(s.S0) and s.S0.dim() else s.S0;a_=s.a[e];sg=m.SIG;F_=F[:,e];c9,f9=C[:,e].flatten(2),F_.flatten(2)
            h=v(k_)*(s.I9-2/3*(O(f9,c9)+O(c9,f9))/v(J_)+v(5/9*Ic_/J_**2)*O(c9,c9))+v(pe_-k_*Ic_/3/J_)*torch.einsum('ijklmn,Zemn->Zeijkl',s.DC,F_).flatten(4).flatten(2,3)+v((ke[e]*(1-lj[:,e])+kb*((cr_<0).to(D)-cr_))/J_**2)*O(c9,c9)
            nh=fa_/l_[...,None];ds=mt_*(3e4*5*ex_*(dm_>0)+A*sg*torch.where(low_,-2*u_*ff*s0/.45,0.))+te_*m.ET*(d_>0);q=v(ds)*O(nh,nh)+v(sl_)*(s.I-O(nh,nh))
            h=h+torch.einsum('Zeac,eb,ed->Zeabcd',q,a_,a_).flatten(4).flatten(2,3);n_=h.shape[:2];w,Q=s.eig(h.reshape(-1,9,9));s.H[:,e]=(((Q*w.clamp(min=1.)[:,None])@Q.mT).to(S)).view(*n_,3,3,3,3)*s.vol[e].to(S).view(1,-1,1,1,1,1)
        s.C=C*v(s.vol)
        # preconditioner: each point's own 3x3 block
        W=s.Kv/4/s.Vn;D3=torch.zeros(s.B,s.N,3,3,dtype=D,device=s.dev);WT=W[s.T].sum(1)
        for i in range(0,s.M,SLICE):
            e=slice(i,i+SLICE);g_=s.g[e];cg=torch.einsum('Zeab,eib->Zeia',s.C[:,e],g_);q=torch.einsum('Zeabcd,eib,eid->Zeiac',s.H[:,e],g_.to(S),g_.to(S)).double()+O(cg,cg)*WT[e].view(1,-1,1,1,1);D3.index_add_(1,s.T[e].reshape(-1),q.reshape(s.B,-1,3,3))
        D3=D3+tD;s.tD=tD.to(S)
        if s.kh is not None: D3=D3+s.kh[...,None]*s.Ph
        s.Mi=torch.linalg.inv(D3+1e-9*s.I*D3.diagonal(dim1=2,dim2=3).mean(2)[...,None,None]).to(S)
        s.C,s.W,s.gs,s.fs=(q.to(S) for q in (s.C,W,s.g,s.free));s.hs=None if s.kh is None else (s.kh.to(S),s.Ph.to(S));return E,G
    def mul(s,x):
        F=torch.einsum('Zeia,eib->Zeab',x[:,s.T],s.gs);dv=(s.C*F).sum((2,3));pn=s.gather(dv[:,:,None].expand(-1,-1,4))*s.W
        h=s.hs[0]*(x[...,None,:]@s.hs[1])[...,0,:] if s.hs else 0;P=torch.einsum('Zeabcd,Zecd->Zeab',s.H,F)+pn[:,s.T].sum(2)[...,None,None]*s.C
        return (s.gather(torch.einsum('Zeab,eib->Zeia',P,s.gs))+s.touch_mul(x)+h)*s.fs
    def eig(s,q):
        try: return torch.linalg.eigh(q)
        except RuntimeError:   # now and then the card's routine gives up on a matrix the processor's handles
            assert bool(torch.isfinite(q).all()),'the shape has broken: a stiffness is not a number';w,Q=torch.linalg.eigh(q.cpu());return w.to(s.dev),Q.to(s.dev)
    def cg(s,b,tol,maxit):
        dot=lambda p,q:(p.double()*q).sum((1,2),keepdim=True).to(S);s.factor();big=b.abs().amax((1,2),keepdim=True).clamp(min=1e-30);b=(b/big).to(S);x=torch.zeros_like(b);r=b.clone();z=s.pre(r);p=z.clone();rz=dot(r,z);b0=rz.clone()
        for i in range(maxit):
            Ap=s.mul(p);al=rz/dot(p,Ap).clamp(min=1e-37);x=x+al*p;r=r-al*Ap;z=s.pre(r);n=dot(r,z)
            if i%s.look_in==0 and bool((n<=tol*tol*b0).all()): break
            p=z+n/rz.clamp(min=1e-37)*p;rz=n
        s.its=i+1;return x.double()*big
    def newton(s,x,act,tol=3e-4,maxit=60,cgtol=1e-3,cgmax=4000,verb=False):
        x=x.clone();calm=torch.zeros(s.B,dtype=torch.long,device=s.dev);done=torch.zeros(s.B,dtype=torch.bool,device=s.dev);fx=s.free[0,:,0]==0;hist,rs=[],[]
        for it in range(maxit):
            E0,G=s.pieces(x,act,True);n=G.norm(dim=2);r=s.left(n,fx);hist.append(E0);done=(r<tol)|(calm>1)
            rs.append(r);done=done|s.stuck(hist,rs)
            if verb: print(it,[round(float(q),5) for q in r],'inner',getattr(s,'its',0),flush=True)
            if bool(done.all()): break
            b=-G*s.free*(~done).view(-1,1,1);dx=s.cg(b,cgtol,cgmax);lost=~torch.isfinite(dx).all(2).all(1);dx=torch.where(lost[:,None,None],torch.einsum('Znij,Znj->Zni',s.Mi,b.to(S)).double().nan_to_num(),dx) if bool(lost.any()) else dx;t=(s.leap/dx.abs().amax((1,2)).clamp(min=1e-12)).clamp(max=1);sl=(G*dx).sum((1,2));t=torch.where(done,0.,t)
            for _ in range(20):
                E=s.pieces(x+t.view(-1,1,1)*dx,act,False);bad=~(E<=E0+1e-4*t*sl+1e-12*E0.abs())&(t>0)   # written so that a number that isn't one counts as bad
                if not bool(bad.any()): break
                t=torch.where(bad,t/2,t)
            else: t=torch.where(torch.isfinite(E),t,0.)   # never step into a broken shape
            x=x+t.view(-1,1,1)*dx
            if s.still: m=dx.norm(dim=2);q=(t==1)&(m.kthvalue(max(1,int(.999*m.shape[1])),dim=1)[0]<s.still[0])&(m.amax(1)<s.still[1]);calm=torch.where(q,calm+1,0)
        return x,G,r,it
