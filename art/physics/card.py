"""Several muscles pressing on each other, for many arm positions at once, on the graphics card.
python card.py 0,45,90 0,1 [19,90,150]     elbow angles, efforts (0 is relaxed), how far the arm is raised (19 is hanging); every mix is one position. ONLY and WORK as in pair.py. Saves card.npz.
Same steps as pair.py: bend 7.5 degrees at a time relaxed, tense in four steps, a few rounds until the muscles agree."""
import os,sys,time,types,numpy as np,torch
os.chdir(os.path.dirname(os.path.abspath(__file__)))
from gpu import Batch,D,S
from field import field
from shoulder import pose,REST
HOLD=float(os.environ.get('HOLD',1000))   # N per metre across the arm: a guess, just enough that a slack muscle has one place to rest
NAMES=os.environ.get('ONLY','biceps,brachialis,triceps').split(',');WORK=os.environ.get('WORK','biceps,brachialis').split(',')
class Arm:
    def __init__(s,B):
        src=compile(open('muscle.py').read(),'muscle.py','exec');s.b=[];argv,sys.argv=sys.argv,['x']
        for n in NAMES: m=types.ModuleType(n);m.NAME=n;m.NEAR=tuple(NAMES);exec(src,m.__dict__);s.b.append(Batch(m,B))
        sys.argv=argv;s.B=B;s.dev=s.b[0].dev;t=lambda a,d=D:torch.as_tensor(np.array(a),dtype=d,device=s.dev);s.t=t;m=s.b[0].m;s.hum=(t(m.hum[0]).expand(B,-1,-1),t(m.hum[1],torch.long));s.ELB=t(m.ELB)
        for b in s.b: b.X=t(b.m.X);b.SF=t(b.m.SF,torch.long);b.bot=t(b.m.bot,torch.bool);b.fixed=t(b.m.fix,torch.bool);b.bone=t(b.m.bone,torch.long);b.follow=s.pull(b.m);b.w=t(b.m.vol*b.m.mus);b.w=b.w/b.w.sum()
        k=m.AX;s.C=t([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]])
        s.x=[b.X.expand(B,-1,-1).clone() for b in s.b];s.th=torch.zeros(B,dtype=D,device=s.dev);s.E=torch.full_like(s.th,REST);s.f=s.frames(s.E,s.th);s.girdle={k:(t(m.get(c)[0]),t(m.get(c)[1],torch.long)) for k,c in ((2,335),(3,337))}
        if 'deltoid' in NAMES:   # it was hollowed out, so what overlaps in the model is worked out again from the solid meshes
            for i,b in enumerate(s.b): s.near(i);b.off=b.lin(s.x[i])[0].clamp(max=0)
    def pull(s,m):   # how much each point follows each moving bone, to guess the next shape
        W={};f=~m.fix
        for b in np.unique(m.bone[m.fix]):
            if b: w=np.where(m.fix&(m.bone==b),1.,0);w[f]=m.sl.spsolve(m.L[f][:,f],-m.L[f][:,m.fix]@w[m.fix]);W[int(b)]=s.t(w**(8 if b==1 else 4))
        return W
    def frames(s,E,th):
        """Where each bone is, seen from the upper arm: 1 forearm (elbow bent by th), 2 shoulder blade, 3 collarbone (arm raised to E)."""
        q=torch.deg2rad(th)[:,None,None];R=torch.eye(3,dtype=D,device=s.dev)+torch.sin(q)*s.C+(1-torch.cos(q))*s.C@s.C;H=[pose(float(e))[1] for e in E]
        return {1:(R,s.ELB-(R@s.ELB)),**{b:(s.t([h[b][0] for h in H]),s.t([h[b][1] for h in H])) for b in (2,3)}}
    def hold(s,i,x,f):   # every attached point sits where its bone is
        b=s.b[i];x=torch.where(b.fixed[None,:,None],b.X,x)
        for k,(R,t) in f.items(): x=torch.where((b.fixed&(b.bone==k))[None,:,None],b.X@R.mT+t[:,None],x)
        return x
    def near(s,i):
        f=s.f;b=s.b[i];bones=[s.hum]+([(v@f[k][0].mT+f[k][1][:,None],c) for k,(v,c) in s.girdle.items()] if NAMES[i]=='deltoid' else [])
        b.obs(*field(s.x[i],bones+[(s.x[j],c.SF) for j,c in enumerate(s.b) if j!=i]))
    def soft(s,i,x):   # over-stretched fibres pull less
        b=s.b[i];l=torch.einsum('Zeia,eib,eb->Zea',x[:,b.T],b.g,b.a).norm(dim=2)@b.w;return torch.exp(-((l*b.m.S0-1).clamp(min=0)/.45)**2)
    def solve(s,i,x,act,**k):
        b=s.b[i]
        if HOLD and NAMES[i]!='deltoid':
            to=b.X.expand(s.B,-1,-1)
            for q,w in b.follow.items(): R,t=s.f[q];to=to+w[None,:,None]*(b.X@R.mT+t[:,None]-b.X)
            b.hold(to,HOLD)
        x,G,r,it=b.newton(s.hold(i,x,s.f),act*s.soft(i,x),cgtol=1e-2,**k);return x,G,r,it
    def move(s,E,th,tol=2e-3,step=7.5,**k):
        """One step towards arm raise E and elbow bend th. Rough on the way: rounds() settles it."""
        go=lambda a,b:a+(b-a).clamp(-step,step);E0,T0,F0=s.E,s.th,s.f;E1,T1=go(E0,E),go(T0,th);F1=s.frames(E1,T1);old=[x.clone() for x in s.x]
        for i in reversed(range(len(s.b))):
            b=s.b[i];s.f=F1;s.near(i);x=old[i];at=torch.zeros(s.B,dtype=D,device=s.dev);fa=F0
            while bool((at<1-1e-6).any()):
                st=1-at
                while True:
                    fb=s.frames(E0+(at+st)*(E1-E0),T0+(at+st)*(T1-T0));tr=x.clone()
                    for q,w in b.follow.items(): (R,t),(P,u)=fa[q],fb[q];tr=tr+w[None,:,None]*(((x-t[:,None])@R)@P.mT+u[:,None]-x)
                    tr=s.hold(i,tr,fb);bad=torch.isinf(b.pieces(tr,torch.full_like(st,.01),False))&(st>.01)
                    if not bool(bad.any()): break
                    st=torch.where(bad,st/2,st)
                at=at+st;s.f=fa=fb;x=s.solve(i,tr,torch.full_like(st,.03),tol=tol,**k)[0]
            s.x[i]=x
        s.E,s.th,s.f=E1,T1,F1
    def rounds(s,eff,n,tol=.3,**k):
        """eff: effort per position; muscles not in WORK stay relaxed."""
        out={}
        for _ in range(n):
            old=[q.clone() for q in s.x]
            for i in reversed(range(len(s.b))): s.near(i);s.x[i],G,r,it=s.solve(i,s.x[i],eff if NAMES[i] in WORK else torch.full_like(eff,.03),**k);out[i]=(G,r)
            mv=torch.stack([(p-q).abs().amax((1,2)) for p,q in zip(s.x,old)]).amax(0)*1e3
            if bool((mv<tol).all()): break
        return out,mv
if __name__=='__main__':
    degs,effs,ups=([float(q) for q in a.split(',')] for a in (*sys.argv[1:3],sys.argv[3] if len(sys.argv)>3 else str(REST)));P=[(d,e,u) for u in ups for d in degs for e in effs];t0=time.time();a=Arm(len(P));say=lambda *q:print(*q,f'{time.time()-t0:.0f} s',flush=True);say('set up on',a.dev)
    to=a.t([p[0] for p in P]);want=a.t([max(p[1],.03) for p in P])
    up=a.t([p[2] for p in P])
    while bool(((a.th-to).abs()+(a.E-up).abs()>1e-6).any()): a.move(up,to);say('elbow',a.th.max().item(),'raised',round(a.E.max().item(),1))
    a.rounds(torch.full_like(want,.03),3);say('relaxed')
    for q in (.1,.3,.6): a.rounds(torch.minimum(want,a.t(q)),1);say('effort',q)
    out,mv=a.rounds(want,4);say('done, seconds each',round((time.time()-t0)/len(P),1))
    for j,(d,e,u) in enumerate(P):
        for i,b in enumerate(a.b): b.m.report(f'raised {u:.0f} elbow {d:g} effort {e:g} {NAMES[i]}',a.x[i][j].cpu().numpy(),out[i][0][j].cpu().numpy(),float(out[i][1][j]))
        print('   still moving',round(float(mv[j]),2),'mm')
    np.savez('card.npz',poses=np.array(P),**{f'x{i}':q.cpu().numpy() for i,q in enumerate(a.x)},**{f'{k}{i}':getattr(b.m,k) for i,b in enumerate(a.b) for k in ('X','T','SF','ten')})
