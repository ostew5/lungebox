"""Draws what card.py saved, from the front and the back, arm raised as solved: python drawcard.py card.npz arm.png"""
import sys,numpy as np,matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as p
from matplotlib.collections import PolyCollection
from shoulder import pose,turn;from load import parts
src,out=(sys.argv[1:]+['card.npz','card.png'])[:2] if len(sys.argv)>2 else ('card.npz','card.png');get=parts();d=np.load(src);P=d['poses'];n=sum(k[:2]=='SF' for k in d.files)
ELB=np.array([.255,.243,-.025]);H=np.array([.097,-.282,0]);H/=np.linalg.norm(H);AX=np.cross(H,[0,0,1.]);AX=AX if (turn(AX,30)@np.array([0,-.2,0]))[2]>0 else -AX
bone=np.array([.93,.9,.82]);COL=[np.array(c) for c in ([.85,.25,.22],[.93,.55,.25],[.62,.3,.62],[.25,.5,.8],[.3,.65,.4])];wh=np.array([.95,.93,.9])
def shade(i):
    X,T=d[f'X{i}'],d[f'T{i}'];a=np.zeros(len(X));b=np.zeros(len(X));np.add.at(a,T,d[f'ten{i}'][:,None]);np.add.at(b,T,1);c=COL[i%5];return c+(wh-c)*(a/b)[:,None]
fig,ax=p.subplots(2,len(P),figsize=(3.6*len(P),9),facecolor='w',squeeze=False)
for j,(el,ef,up) in enumerate(P):
    C,_=pose(up);R,t=C[0];w=lambda v:v@R.T+t;E=turn(AX,el);S=[(w(d[f'x{i}'][j]),d[f'SF{i}'],shade(i)) for i in range(n)]
    one=lambda q:np.tile(bone,(len(q),1))
    for c in (339,238,239): v,f=get(c);S.append((w(v if c==339 else (v-ELB)@E.T+ELB),f,one(v)))
    for c,k in ((335,2),(337,3)): v,f=get(c);S.append((v@C[k][0].T+C[k][1],f,one(v)))
    A=np.concatenate([s[0] for s in S]);mid=(A.min(0)+A.max(0))/2
    for r,sg in enumerate((1,-1)):
        vw=np.array([0,0,sg*1.]);Q,K,Z=[],[],[]
        for x,f,c in S:
            nn=np.cross(x[f[:,1]]-x[f[:,0]],x[f[:,2]]-x[f[:,0]]);nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-12;q=nn@vw>0;sh=.35+.65*np.clip(nn@(.8*vw+[.3,.45,0]),0,1);Q.append(((x-mid)[:,:2]*[sg,1]*100)[f][q]);K.append((c[f].mean(1)*sh[:,None])[q]);Z.append((x@vw)[f].mean(1)[q])
        Q,K,Z=map(np.concatenate,(Q,K,Z));o=np.argsort(Z);a=ax[r,j];K=np.clip(K[o],0,1);a.add_collection(PolyCollection(Q[o],facecolors=K,edgecolors=K,lw=.3));a.set_xlim(-22,22);a.set_ylim(-36,36);a.set_aspect('equal');a.axis('off');a.set_title(('front' if r==0 else 'back')+f', arm {up:.0f}°, elbow {el:.0f}°\n'+('relaxed' if ef<.05 else 'flexed'),fontsize=12)
p.tight_layout();p.savefig(out,dpi=110)
