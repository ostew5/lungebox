"""Several muscles pressing on each other, for many arm positions at once, on the graphics card.
python card.py 0,45,90 0,1      elbow angles, efforts (0 is relaxed); every pairing is one position. ONLY and WORK as in pair.py. Saves card.npz.
Same steps as pair.py: bend 7.5 degrees at a time relaxed, tense in four steps, a few rounds until the muscles agree."""
import os,sys,time,types,numpy as np,torch
os.chdir(os.path.dirname(os.path.abspath(__file__)))
from gpu import Batch,D,S
from field import field
NAMES=os.environ.get('ONLY','biceps,brachialis,triceps').split(',');WORK=os.environ.get('WORK','biceps,brachialis').split(',')
class Arm:
    def __init__(s,B):
        src=compile(open('muscle.py').read(),'muscle.py','exec');s.b=[];argv,sys.argv=sys.argv,['x']
        for n in NAMES: m=types.ModuleType(n);m.NAME=n;m.NEAR=tuple(NAMES);exec(src,m.__dict__);s.b.append(Batch(m,B))
        sys.argv=argv;s.B=B;s.dev=s.b[0].dev;t=lambda a,d=D:torch.as_tensor(np.array(a),dtype=d,device=s.dev);s.t=t;m=s.b[0].m;s.hum=(t(m.hum[0]).expand(B,-1,-1),t(m.hum[1],torch.long));s.ELB=t(m.ELB)
        for b in s.b: b.X=t(b.m.X);b.SF=t(b.m.SF,torch.long);b.bot=t(b.m.bot,torch.bool);b.fixed=t(b.m.fix,torch.bool);b.phi=t(b.m.phi);b.w=t(b.m.vol*b.m.mus);b.w=b.w/b.w.sum()
        s.x=[b.X.expand(B,-1,-1).clone() for b in s.b];s.th=torch.zeros(B,dtype=D,device=s.dev);k=t(m.AX);s.C=t([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]])
    def rot(s,q): q=torch.deg2rad(q)[:,None,None];return torch.eye(3,dtype=D,device=s.dev)+torch.sin(q)*s.C+(1-torch.cos(q))*s.C@s.C
    def turn(s,x,q): return (x-s.ELB)@s.rot(q).mT+s.ELB
    def near(s,i): s.b[i].obs(*field(s.x[i],[s.hum]+[(s.x[j],c.SF) for j,c in enumerate(s.b) if j!=i]))
    def soft(s,i,x):   # over-stretched fibres pull less
        b=s.b[i];l=torch.einsum('Zeia,eib,eb->Zea',x[:,b.T],b.g,b.a).norm(dim=2)@b.w;return torch.exp(-((l*b.m.S0-1).clamp(min=0)/.45)**2)
    def solve(s,i,x,act,**k):
        b=s.b[i];x=torch.where(b.bot[None,:,None],s.turn(b.X.expand(s.B,-1,-1),s.th),x);x,G,r,it=b.newton(x,act*s.soft(i,x),cgtol=1e-2,**k);return x,G,r,it
    def bend(s,to,tol=2e-3,**k):   # rough on the way: rounds() settles it
        full=s.th.clone();new=torch.minimum(full+7.5,to)
        for i in reversed(range(len(s.b))):
            s.near(i);b=s.b[i];s.th=full.clone()
            while bool((s.th<new-1e-6).any()):
                st=new-s.th
                while True:
                    y=s.turn(s.x[i],st);tr=torch.where(b.bot[None,:,None],y,s.x[i]+b.phi[None,:,None]**8*(y-s.x[i]));bad=torch.isinf(b.pieces(tr,torch.full_like(st,.01),False))&(st>.05)
                    if not bool(bad.any()): break
                    st=torch.where(bad,st/2,st)
                s.th=s.th+st;s.x[i]=s.solve(i,tr,torch.full_like(st,.03),tol=tol,**k)[0]
        s.th=new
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
    degs,effs=([float(q) for q in a.split(',')] for a in sys.argv[1:3]);P=[(d,e) for d in degs for e in effs];t0=time.time();a=Arm(len(P));say=lambda *q:print(*q,f'{time.time()-t0:.0f} s',flush=True);say('set up on',a.dev)
    to=a.t([p[0] for p in P]);want=a.t([max(p[1],.03) for p in P])
    while bool((a.th<to).any()): a.bend(to);say('bent to',a.th.max().item())
    a.rounds(torch.full_like(want,.03),3);say('relaxed')
    for q in (.1,.3,.6): a.rounds(torch.minimum(want,a.t(q)),1);say('effort',q)
    out,mv=a.rounds(want,4);say('done, seconds each',round((time.time()-t0)/len(P),1))
    for j,(d,e) in enumerate(P):
        for i,b in enumerate(a.b): b.m.report(f'{d:g} {e:g} {NAMES[i]}',a.x[i][j].cpu().numpy(),out[i][0][j].cpu().numpy(),float(out[i][1][j]))
        print('   still moving',round(float(mv[j]),2),'mm')
    np.savez('card.npz',poses=np.array(P),**{f'x{i}':q.cpu().numpy() for i,q in enumerate(a.x)},**{f'{k}{i}':getattr(b.m,k) for i,b in enumerate(a.b) for k in ('X','T','SF','ten')})
