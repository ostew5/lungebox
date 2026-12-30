import sys;sys.argv=['x','.009']
import numpy as np,matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as p
from matplotlib.collections import PolyCollection
import trimesh
from load import parts
d=np.load('out.npz');SF=d['SF'];X=d['X'];T=d['T'];get=parts()
HAX=np.array([.097,-.282,0]);HAX/=np.linalg.norm(HAX);SHO=np.array([.165,.525,-.03]);ELB=np.array([.255,.243,-.025]);AX=np.cross(HAX,[0,0,1.]);AX/=np.linalg.norm(AX)
def rot(th):
    k=AX;C=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]);return np.eye(3)+np.sin(th)*C+(1-np.cos(th))*C@C
if (rot(.5)@np.array([0,-.2,0]))[2]<0: AX=-AX
tn=np.zeros(len(X));cn=np.zeros(len(X));np.add.at(tn,T,d['ten'][:,None]);np.add.at(cn,T,1);tn/=cn
side=np.cross(HAX,[0,0,1.]);degs=[0,30,60,90,120]
fig,ax=p.subplots(2,5,figsize=(17,11),facecolor='white')
def draw(a,items):
    P=[];C=[];Z=[]
    for v,f,col in items:
        q=np.c_[(v-SHO)[:,2],-(v-SHO)@HAX]*100;n=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
        vw=side;s=n@vw;keep=s>0;sh=.35+.65*np.clip(n@(.75*vw+.5*np.array([0,0,1])+.4*np.array([0,1,0])),0,1)
        P.append(q[f][keep]);C.append((col[f].mean(1) if col.ndim==2 else np.tile(col,(len(f),1)))[keep]*sh[keep,None]);Z.append(((v@vw)[f].mean(1))[keep])
    P,C,Z=map(np.concatenate,(P,C,Z));o=np.argsort(Z);a.add_collection(PolyCollection(P[o],facecolors=np.clip(C[o],0,1),edgecolors=np.clip(C[o],0,1),lw=.3))
bone=np.array([.93,.9,.82]);red=np.array([.85,.25,.22]);wh=np.array([.95,.93,.9]);col=red+(wh-red)*tn[:,None]
for j,g in enumerate(degs):
    R=rot(np.radians(g))
    for i,k in enumerate(('relaxed','flexed')):
        a=ax[i,j];it=[(*get(339),bone)]+[((v-ELB)@R.T+ELB,f,bone) for v,f in (get(238),get(239))];draw(a,it+[(d[f'{g}_{k}'],SF,col)])
        a.set_xlim(-13,27);a.set_ylim(-54,6);a.set_aspect('equal');a.axis('off');a.set_title(f'{g}° {k}',fontsize=16)
p.tight_layout();p.savefig('biceps.png',dpi=110)
